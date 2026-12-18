BEGIN;

-- New notification storage. Existing application records are not backfilled.
CREATE TABLE IF NOT EXISTS public.service_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  recipient_role text NOT NULL CHECK (recipient_role IN ('super_admin','admin','engineer','customer')),
  warehouse_id uuid,
  warehouse_name text NOT NULL DEFAULT '',
  category text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  record_code text NOT NULL DEFAULT '',
  target_path text NOT NULL,
  event_key text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  read_at timestamptz,
  cleared_at timestamptz,
  UNIQUE (recipient_id, event_key)
);
CREATE INDEX IF NOT EXISTS service_notifications_visible_idx
  ON public.service_notifications (recipient_id, created_at DESC) WHERE cleared_at IS NULL;
CREATE INDEX IF NOT EXISTS service_notifications_unread_idx
  ON public.service_notifications (recipient_id) WHERE cleared_at IS NULL AND read_at IS NULL;

ALTER TABLE public.service_notifications ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.service_notifications FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.service_notifications TO authenticated;
GRANT UPDATE (read_at, cleared_at) ON public.service_notifications TO authenticated;

-- Scope is verified by the database, including current role and branch.
CREATE OR REPLACE FUNCTION public.service_notification_can_access(
  p_recipient uuid, p_role text, p_branch uuid
) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
  SELECT p_recipient = auth.uid() AND (
    EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = auth.uid() AND p.role = p_role AND p.status = 'active'
        AND NOT p.is_deleted
        AND (p.role IN ('super_admin','engineer')
          OR (p.role = 'admin' AND p.warehouse_id = p_branch))
    )
    OR (p_role = 'customer' AND EXISTS (
      SELECT 1 FROM public.profilecust pc
      WHERE pc.auth_user_id = auth.uid() AND pc.status = 'active'
    ))
  );
$$;
REVOKE ALL ON FUNCTION public.service_notification_can_access(uuid,text,uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.service_notification_can_access(uuid,text,uuid) TO authenticated;

DROP POLICY IF EXISTS service_notification_select ON public.service_notifications;
CREATE POLICY service_notification_select ON public.service_notifications
  FOR SELECT TO authenticated USING (
    public.service_notification_can_access(recipient_id, recipient_role, warehouse_id)
  );
DROP POLICY IF EXISTS service_notification_update ON public.service_notifications;
CREATE POLICY service_notification_update ON public.service_notifications
  FOR UPDATE TO authenticated USING (
    public.service_notification_can_access(recipient_id, recipient_role, warehouse_id)
    AND cleared_at IS NULL
  ) WITH CHECK (
    public.service_notification_can_access(recipient_id, recipient_role, warehouse_id)
  );

-- One server-created event, separate rows per recipient. No client can invoke this helper.
CREATE OR REPLACE FUNCTION public.service_notification_emit(
  p_key text, p_category text, p_title text, p_message text, p_record text,
  p_branch uuid, p_customer uuid, p_ticket uuid, p_engineers uuid[],
  p_include_customer boolean, p_kind text
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_branch_name text;
BEGIN
  SELECT w.name INTO v_branch_name FROM public.warehouses w WHERE w.id = p_branch;

  INSERT INTO public.service_notifications (
    recipient_id, recipient_role, warehouse_id, warehouse_name, category,
    title, message, record_code, target_path, event_key
  )
  SELECT p.id, p.role, p_branch, coalesce(v_branch_name,''), p_category,
         p_title, p_message, coalesce(p_record,''),
         CASE
           WHEN p.role = 'super_admin' THEN
             CASE WHEN p_kind = 'transfer' THEN '/super/transfers'
                  WHEN p_ticket IS NOT NULL THEN '/super/tickets/' || p_ticket
                  ELSE '/super/customers' END
           WHEN p.role = 'admin' THEN
             CASE WHEN p_kind = 'transfer' THEN '/admin/transfers'
                  WHEN p_ticket IS NOT NULL THEN '/admin/tickets/' || p_ticket
                  ELSE '/admin/customers' END
           ELSE CASE WHEN p_kind = 'transfer' THEN '/engineer/tickets'
                     WHEN p_ticket IS NOT NULL AND EXISTS (
                       SELECT 1 FROM public.tickets t WHERE t.id = p_ticket
                         AND t.engineer_id = p.id AND NOT t.is_deleted
                     ) THEN '/engineer/tickets/' || p_ticket
                     ELSE '/engineer/tickets' END
         END,
         p_key
  FROM public.profiles p
  WHERE p.status = 'active' AND NOT p.is_deleted
    AND (p.role = 'super_admin'
      OR (p.role = 'admin' AND p.warehouse_id = p_branch)
      OR (p.role = 'engineer' AND p.id = ANY(coalesce(p_engineers, ARRAY[]::uuid[]))))
  ON CONFLICT (recipient_id, event_key) DO NOTHING;

  IF p_include_customer AND p_customer IS NOT NULL THEN
    -- Only explicit customer account links; never broadcast by unverified mobile number.
    INSERT INTO public.service_notifications (
      recipient_id, recipient_role, warehouse_id, warehouse_name, category,
      title, message, record_code, target_path, event_key
    )
    SELECT DISTINCT pc.auth_user_id, 'customer', p_branch, coalesce(v_branch_name,''),
           p_category, p_title, p_message, coalesce(p_record,''),
           CASE WHEN p_ticket IS NOT NULL THEN '/portal/tickets/' || p_ticket
                ELSE '/portal/products' END, p_key
    FROM public.customers c
    JOIN public.profilecust pc ON (
      pc.customer_id = c.id OR pc.auth_user_id = c.auth_user_id
    )
    JOIN auth.users u ON u.id = pc.auth_user_id
    WHERE c.id = p_customer AND NOT c.is_deleted AND pc.status = 'active'
    ON CONFLICT (recipient_id, event_key) DO NOTHING;
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.service_notification_emit(text,text,text,text,text,uuid,uuid,uuid,uuid[],boolean,text) FROM PUBLIC, anon, authenticated;

-- Database triggers see actual committed business changes, including those from Edge Functions.
CREATE OR REPLACE FUNCTION public.service_notification_ticket_trigger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_prefix text := 'ticket:' || NEW.id || ':' || txid_current() || ':';
  v_new jsonb := to_jsonb(NEW);
  v_old jsonb;
  v_title text;
  v_reason text;
  v_payment text;
BEGIN
  IF NEW.is_deleted THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    PERFORM public.service_notification_emit(v_prefix || 'created', 'ticket',
      'New service ticket', 'A new service request has been registered.',
      NEW.ticket_code, NEW.warehouse_id, NEW.customer_id, NEW.id,
      ARRAY[NEW.engineer_id], true, 'ticket');
    RETURN NEW;
  END IF;
  v_old := to_jsonb(OLD);

  IF NEW.engineer_id IS DISTINCT FROM OLD.engineer_id THEN
    v_title := CASE WHEN NEW.engineer_id IS NULL THEN 'Engineer unassigned'
                    WHEN OLD.engineer_id IS NULL THEN 'Engineer assigned'
                    ELSE 'Engineer reassigned' END;
    PERFORM public.service_notification_emit(v_prefix || 'assignment', 'ticket',
      v_title, 'The engineer assignment for this ticket has changed.',
      NEW.ticket_code, NEW.warehouse_id, NEW.customer_id, NEW.id,
      ARRAY[NEW.engineer_id, OLD.engineer_id], true, 'ticket');
  END IF;

  IF NEW.status IS DISTINCT FROM OLD.status AND NOT (
    NEW.status = 'waiting' AND coalesce(
      nullif(v_new->>'waiting_status',''), v_new->>'waiting_reasons', ''
    ) IN ('waiting_for_spares','spares_ready','customer_approval',
          'customer_approved','intero_office','ready_to_dispatch')
  ) THEN
    v_title := CASE NEW.status
      WHEN 'completed' THEN 'Ticket completed'
      WHEN 'closed' THEN 'Ticket closed'
      WHEN 'cancelled' THEN 'Ticket cancelled'
      WHEN 'waiting' THEN 'Ticket waiting'
      ELSE 'Ticket status changed' END;
    PERFORM public.service_notification_emit(v_prefix || 'status', 'ticket',
      v_title, 'Service ticket status: ' || initcap(NEW.status) || '.',
      NEW.ticket_code, NEW.warehouse_id, NEW.customer_id, NEW.id,
      ARRAY[NEW.engineer_id], true, 'ticket');
  END IF;

  -- Read supplemental columns safely even on an older service schema.
  IF NEW.status = 'waiting' AND (
    (v_new->>'waiting_reasons') IS DISTINCT FROM (v_old->>'waiting_reasons')
    OR (v_new->>'waiting_status') IS DISTINCT FROM (v_old->>'waiting_status')
    OR NEW.status IS DISTINCT FROM OLD.status
  ) THEN
    v_reason := coalesce(nullif(v_new->>'waiting_status',''), v_new->>'waiting_reasons');
    v_title := CASE v_reason
      WHEN 'waiting_for_spares' THEN 'Waiting for Spares'
      WHEN 'spares_ready' THEN 'Spares ready'
      WHEN 'customer_approval' THEN 'Customer Approval'
      WHEN 'customer_approved' THEN 'Customer approved'
      WHEN 'intero_office' THEN 'Intero office'
      WHEN 'ready_to_dispatch' THEN 'Ready to dispatch'
      ELSE NULL END;
    IF v_title IS NOT NULL THEN
      PERFORM public.service_notification_emit(v_prefix || 'waiting', 'ticket',
        v_title, 'Waiting update: ' || v_title || '.',
        NEW.ticket_code, NEW.warehouse_id, NEW.customer_id, NEW.id,
        ARRAY[NEW.engineer_id], true, 'ticket');
    END IF;
  END IF;

  IF (v_new->>'payment_status') IS DISTINCT FROM (v_old->>'payment_status') THEN
    v_payment := CASE v_new->>'payment_status' WHEN 'paid' THEN 'Paid'
      WHEN 'not_paid' THEN 'Not paid' ELSE 'Not recorded' END;
    PERFORM public.service_notification_emit(v_prefix || 'payment', 'payment',
      'Payment status changed', 'Payment status: ' || v_payment || '.',
      NEW.ticket_code, NEW.warehouse_id, NEW.customer_id, NEW.id,
      ARRAY[]::uuid[], true, 'ticket');
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.service_notification_ticket_trigger() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS service_notify_ticket ON public.tickets;
CREATE TRIGGER service_notify_ticket AFTER INSERT OR UPDATE ON public.tickets
  FOR EACH ROW EXECUTE FUNCTION public.service_notification_ticket_trigger();

CREATE OR REPLACE FUNCTION public.service_notification_transfer_trigger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_ticket public.tickets%ROWTYPE;
  v_title text;
  v_engineers uuid[];
BEGIN
  SELECT * INTO v_ticket FROM public.tickets WHERE id = NEW.ticket_id AND NOT is_deleted;
  IF NOT FOUND THEN RETURN NEW; END IF;
  IF TG_OP = 'INSERT' THEN
    v_title := 'Transfer requested';
    v_engineers := ARRAY[NEW.from_engineer];
  ELSIF NEW.status IS DISTINCT FROM OLD.status AND NEW.status IN ('approved','rejected') THEN
    v_title := 'Transfer ' || NEW.status;
    v_engineers := ARRAY[NEW.from_engineer, CASE WHEN NEW.status = 'approved' THEN NEW.to_engineer ELSE NULL END];
  ELSE
    RETURN NEW;
  END IF;
  PERFORM public.service_notification_emit(
    'transfer:' || NEW.id || ':' || NEW.status, 'transfer', v_title,
    v_title || ' for this service ticket.', v_ticket.ticket_code,
    v_ticket.warehouse_id, NULL, v_ticket.id, v_engineers, false, 'transfer');
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.service_notification_transfer_trigger() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS service_notify_transfer ON public.transfer_requests;
CREATE TRIGGER service_notify_transfer AFTER INSERT OR UPDATE ON public.transfer_requests
  FOR EACH ROW EXECUTE FUNCTION public.service_notification_transfer_trigger();

CREATE OR REPLACE FUNCTION public.service_notification_product_trigger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF NOT NEW.is_deleted THEN
    PERFORM public.service_notification_emit('product:' || NEW.id || ':created', 'product',
      'Product registered', 'A new product has been registered.',
      NEW.product_code, NEW.warehouse_id, NEW.customer_id, NULL, ARRAY[]::uuid[], true, 'product');
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.service_notification_product_trigger() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS service_notify_product ON public.products;
CREATE TRIGGER service_notify_product AFTER INSERT ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.service_notification_product_trigger();

-- Explicit marker distinguishes a warranty extension from an initial warranty.
-- The existing extendProductWarranty service must set this marker on its INSERT.
ALTER TABLE public.warranties ADD COLUMN IF NOT EXISTS notification_kind text;

CREATE OR REPLACE FUNCTION public.service_notification_warranty_trigger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_product public.products%ROWTYPE;
BEGIN
  IF NEW.notification_kind IS DISTINCT FROM 'extended' THEN RETURN NEW; END IF;
  SELECT * INTO v_product FROM public.products WHERE id = NEW.product_id AND NOT is_deleted;
  IF FOUND THEN
    PERFORM public.service_notification_emit('warranty:' || NEW.id || ':extended', 'warranty',
      'Warranty extended', 'Your product warranty has been extended.',
      v_product.product_code, v_product.warehouse_id, v_product.customer_id,
      NULL, ARRAY[]::uuid[], true, 'product');
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.service_notification_warranty_trigger() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS service_notify_warranty ON public.warranties;
CREATE TRIGGER service_notify_warranty AFTER INSERT ON public.warranties
  FOR EACH ROW EXECUTE FUNCTION public.service_notification_warranty_trigger();

CREATE OR REPLACE FUNCTION public.service_notification_feedback_trigger()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_ticket public.tickets%ROWTYPE;
BEGIN
  SELECT * INTO v_ticket FROM public.tickets WHERE id = NEW.ticket_id AND NOT is_deleted;
  IF FOUND THEN
    PERFORM public.service_notification_emit('feedback:' || NEW.id || ':created', 'feedback',
      'Customer feedback submitted', 'New feedback was submitted for this ticket.',
      v_ticket.ticket_code, v_ticket.warehouse_id, NULL, v_ticket.id,
      ARRAY[]::uuid[], false, 'ticket');
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.service_notification_feedback_trigger() FROM PUBLIC, anon, authenticated;
DROP TRIGGER IF EXISTS service_notify_feedback ON public.ticket_feedback;
CREATE TRIGGER service_notify_feedback AFTER INSERT ON public.ticket_feedback
  FOR EACH ROW EXECUTE FUNCTION public.service_notification_feedback_trigger();

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime')
     AND NOT EXISTS (
       SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime'
         AND schemaname = 'public' AND tablename = 'service_notifications'
     ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.service_notifications;
  END IF;
END;
$$;
COMMIT;
