import { supabase } from "@/lib/supabase";
import { generateTicketCode } from "@/utils/codes";
import { logAudit } from "@/services/auditService";
import type {
  Priority,
  Ticket,
  TicketHistory,
  TicketStatus,
  TicketWithRelations,
  TransferRequest,
  TransferRequestWithRelations,
  TransferStatus,
} from "@/types";

export interface TicketFilters {
  status?: TicketStatus;
  engineerId?: string;
  priority?: Priority;
  warehouseId?: string;
  customerId?: string;
  productId?: string;
  search?: string;
}

async function getCurrentWarehouseScope(): Promise<{
  role: string | null;
  warehouseId: string | null;
}> {
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user?.id;
  if (!userId) return { role: null, warehouseId: null };

  const { data, error } = await supabase
    .from("profiles")
    .select("role, warehouse_id")
    .eq("id", userId)
    .maybeSingle();

  if (error) throw new Error(error.message);

  return {
    role: (data?.role as string | null) ?? null,
    warehouseId: (data?.warehouse_id as string | null) ?? null,
  };
}

const relationsSelect = `
  *,
  customer:customers(id, customer_name, mobile, email, state, district, address, warehouse_id),
  product:products(id, product_name, brand, model, serial_number),
  engineer:profiles!tickets_engineer_id_fkey(id, name, designation, mobile),
  feedback:ticket_feedback(id, rating, comments, created_at)
`;

export async function listTickets(
  filters: TicketFilters = {},
): Promise<TicketWithRelations[]> {
  const scope = await getCurrentWarehouseScope();
  const effectiveWarehouseId =
    scope.role === "admin" ? scope.warehouseId : filters.warehouseId;

  let query = supabase
    .from("tickets")
    .select(relationsSelect)
    .eq("is_deleted", false);

  if (filters.status) query = query.eq("status", filters.status);
  if (filters.engineerId) query = query.eq("engineer_id", filters.engineerId);
  if (filters.priority) query = query.eq("priority", filters.priority);
  if (effectiveWarehouseId)
    query = query.eq("warehouse_id", effectiveWarehouseId);
  if (filters.customerId) query = query.eq("customer_id", filters.customerId);
  if (filters.productId) query = query.eq("product_id", filters.productId);
  if (filters.search) {
    const q = filters.search.trim();
    if (q) {
      query = query.or(`ticket_code.ilike.%${q}%,complaint.ilike.%${q}%`);
    }
  }

  const { data, error } = await query.order("updated_date", {
    ascending: false,
  });
  if (error) throw new Error(error.message);

  let rows = (data ?? []) as unknown as TicketWithRelations[];

  if (filters.search) {
    const q = filters.search.trim().toLowerCase();
    if (q) {
      rows = rows.filter(
        (t) =>
          t.ticket_code.toLowerCase().includes(q) ||
          t.complaint.toLowerCase().includes(q) ||
          (t.customer?.customer_name?.toLowerCase().includes(q) ?? false) ||
          (t.customer?.mobile?.toLowerCase().includes(q) ?? false) ||
          (t.product?.serial_number?.toLowerCase().includes(q) ?? false),
      );
    }
  }
  return rows;
}
export type WaitingStatus =
  | "ready_to_dispatch"
  | "spares_ready"
  | "customer_approved";

export async function updateWaitingStatus(
  ticketId: string,
  waitingStatus: WaitingStatus,
): Promise<Ticket> {
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from("tickets")
    .update({
      waiting_status: waitingStatus,
      updated_date: now,
    })
    .eq("id", ticketId)
    .eq("status", "waiting")
    .select()
    .single();

  if (error) {
    throw new Error(error.message);
  }

  return data as Ticket;
}
export async function cancelTicket(
  ticketId: string,
  cancelledBy: string,
  reason: string,
) {
  if (!reason.trim()) {
    throw new Error("Cancellation reason is required.");
  }

  // Get current ticket status
  const { data: currentTicket, error: fetchError } = await supabase
    .from("tickets")
    .select("status")
    .eq("id", ticketId)
    .maybeSingle();

  if (fetchError) {
    throw fetchError;
  }

  if (!currentTicket) {
    throw new Error("Ticket not found.");
  }

  // Ticket can be cancelled only before completed
  const cancellableStatuses = ["pending", "active", "intermediate", "waiting"];

  if (!cancellableStatuses.includes(currentTicket.status)) {
    throw new Error(
      "This ticket cannot be cancelled because it has already reached completed status.",
    );
  }

  const now = new Date().toISOString();

  // Update ticket
  const { data: ticket, error: ticketError } = await supabase
    .from("tickets")
    .update({
      status: "cancelled",
      cancelled_at: now,
      cancelled_by: cancelledBy,
      cancellation_reason: reason.trim(),
      updated_date: now,
    })
    .eq("id", ticketId)
    .select()
    .single();

  if (ticketError) {
    throw ticketError;
  }

  // Add cancellation to ticket history
  const { error: historyError } = await supabase.from("ticket_history").insert({
    ticket_id: ticketId,
    status: "cancelled",
    comments: reason.trim(),
    image_urls: [],
    updated_by: cancelledBy,
    updated_date: now,
    waiting_reasons: [],
    payment_status: null,
    amount_paid: null,
  });

  if (historyError) {
    throw historyError;
  }

  return ticket;
}

export async function getTicket(id: string): Promise<TicketWithRelations> {
  const scope = await getCurrentWarehouseScope();
  let query = supabase.from("tickets").select(relationsSelect).eq("id", id);

  if (scope.role === "admin" && scope.warehouseId) {
    query = query.eq("warehouse_id", scope.warehouseId);
  }

  const { data, error } = await query.maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Ticket not found");
  return data as unknown as TicketWithRelations;
}

export async function updateTicketPayment(
  ticketId: string,
  paymentStatus: "paid" | "not_paid",
  paymentDetails: number | null,
  updatedBy: string,
) {
  const now = new Date().toISOString();

  const { data, error } = await supabase
    .from("tickets")
    .update({
      payment_status: paymentStatus,
      amount_paid: paymentDetails,
      updated_date: now,
    })
    .eq("id", ticketId)
    .select()
    .single();

  if (error) {
    throw error;
  }

  // Add history
  const { error: historyError } = await supabase.from("ticket_history").insert({
    ticket_id: ticketId,
    status: data.status,
    comments: `Payment updated. Status: ${
      paymentStatus === "paid" ? "Paid" : "Partial/Not Paid"
    }, Amount: ₹${paymentDetails ?? "0"}`,
    updated_date: now,
    updated_by: updatedBy,
    payment_status: paymentStatus,
    amount_paid: paymentDetails,
  });

  if (historyError) {
    throw historyError;
  }

  return data;
}

export async function createTicket(input: {
  customerId: string;
  productId: string;
  engineerId?: string;
  complaint: string;
  priority: Priority;
  category?: string;
  preferredVisitDate?: string;
  warehouseId?: string | null;
  assignedBy?: string;
  createdBy?: string;
}): Promise<Ticket> {
  if (!input.warehouseId) {
    throw new Error("Warehouse ID is missing.");
  }

  const { data: warehouse, error: warehouseError } = await supabase
    .from("warehouses")
    .select("code")
    .eq("id", input.warehouseId)
    .single();

  if (warehouseError || !warehouse) {
    throw new Error("Warehouse not found.");
  }
  const ticket_code = await generateTicketCode(warehouse.code);
  const status: TicketStatus = "active";
  const { data: customer, error: customerError } = await supabase
    .from("customers")
    .select("zone")
    .eq("id", input.customerId)
    .single();

  if (customerError) {
    throw new Error(customerError.message);
  }

  const customerZone = customer?.zone ?? null;
  const { data, error } = await supabase
    .from("tickets")
    .insert({
      ticket_code,
      customer_id: input.customerId,
      product_id: input.productId,
      engineer_id: input.engineerId ?? null,
      complaint: input.complaint,
      priority: input.priority,
      category: input.category ?? null,
      preferred_visit_date: input.preferredVisitDate ?? null,
      warehouse_id: input.warehouseId ?? null,
      zone: customerZone,
      status,
      assigned_at: input.engineerId ? new Date().toISOString() : null,
      assigned_by: input.engineerId ? (input.assignedBy ?? null) : null,
      created_by: input.createdBy ?? null,
    })
    .select()
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!data) throw new Error("Failed to create ticket");
  const ticket = data as Ticket;

  await addHistory({
    ticketId: ticket.id,
    status,
    comments: "Ticket created.",
    imageUrls: [],
    updatedBy: input.createdBy,
  });

  await logAudit({
    action: "ticket.create",
    entityType: "ticket",
    entityId: ticket.id,
    warehouseId: input.warehouseId ?? null,
    metadata: {
      ticket_code: ticket.ticket_code,
      customer_id: input.customerId,
    },
  });

  return ticket;
}

export async function assignEngineer(
  ticketId: string,
  engineerId: string,
  assignedBy?: string,
): Promise<Ticket> {
  const { data, error } = await supabase
    .from("tickets")
    .update({
      engineer_id: engineerId,
      assigned_at: new Date().toISOString(),
      assigned_by: assignedBy ?? null,
      status: "active",
    })
    .eq("id", ticketId)
    .select()
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Ticket not found");
  const ticket = data as Ticket;

  await addHistory({
    ticketId,
    status: "active",
    comments: "Engineer assigned.",
    imageUrls: [],
    updatedBy: assignedBy,
  });
  await logAudit({
    action: "ticket.assign",
    entityType: "ticket",
    entityId: ticketId,
    metadata: { engineer_id: engineerId },
  });
  return ticket;
}

export async function reassignEngineer(
  ticketId: string,
  newEngineerId: string,
  reason: string,
  actorId: string,
): Promise<void> {
  // Get current ticket information
  const { data: current, error: curErr } = await supabase
    .from("tickets")
    .select("engineer_id, warehouse_id, status")
    .eq("id", ticketId)
    .maybeSingle();

  if (curErr) throw new Error(curErr.message);

  if (!current) {
    throw new Error("Ticket not found");
  }

  const prevEngineerId = current.engineer_id ?? null;
  const whId = current.warehouse_id ?? null;
  const currentStatus = current.status as TicketStatus;

  // Only pending tickets move to active when an engineer
  // is assigned for the first time.
  const newStatus: TicketStatus =
    currentStatus === "pending" ? "active" : currentStatus;

  // Update ticket
  const { error } = await supabase
    .from("tickets")
    .update({
      engineer_id: newEngineerId,
      assigned_at: new Date().toISOString(),
      assigned_by: actorId,
      status: newStatus,
    })
    .eq("id", ticketId);

  if (error) throw new Error(error.message);

  // Add reassignment history
  const label = `Reassigned engineer. Reason: ${reason}`;

  await addHistory({
    ticketId,
    status: newStatus,
    comments: label,
    imageUrls: [],
    updatedBy: actorId,
  });

  // Keep existing transfer request functionality
  if (prevEngineerId && prevEngineerId !== newEngineerId) {
    await supabase.from("transfer_requests").insert({
      ticket_id: ticketId,
      from_engineer: prevEngineerId,
      to_engineer: newEngineerId,
      reason,
      status: "approved",
      decided_at: new Date().toISOString(),
      decided_by: actorId,
      warehouse_id: whId,
      created_by: actorId,
    });
  }

  // Keep existing audit functionality
  await logAudit({
    action: "ticket.reassign",
    entityType: "ticket",
    entityId: ticketId,
    warehouseId: whId,
    metadata: {
      from: prevEngineerId,
      to: newEngineerId,
      previous_status: currentStatus,
      new_status: newStatus,
    },
  });
}

export async function updateTicketStatus(
  ticketId: string,
  nextStatus: TicketStatus,
  comments: string,
  imageUrls: string[],
  actorId: string,
  waitingReason: string | null = null,
  paymentStatus: "paid" | "not_paid" | "" = "",
  paymentDetails: number | null = null,
  amcStatus: "yes" | "no" | "" = "",
): Promise<Ticket> {
  // Get the current ticket status before allowing a transition.
  const { data: current, error: currentError } = await supabase
    .from("tickets")
    .select("status")
    .eq("id", ticketId)
    .maybeSingle();

  if (currentError) {
    throw new Error(currentError.message);
  }

  if (!current) {
    throw new Error("Ticket not found");
  }

  const currentStatus = current.status as TicketStatus;

  // Engineer ticket status flow:
  // pending -> active
  // active -> intermediate
  // intermediate -> waiting OR completed
  // waiting -> completed
  // completed -> closed is handled by closeTicket()
  const allowedTransitions: Record<TicketStatus, TicketStatus[]> = {
    pending: ["active"],
    active: ["intermediate", "waiting", "completed"],
    intermediate: ["waiting", "completed"],
    waiting: ["completed"],
    completed: [],
    closed: [],
    cancelled: [],
  };

  const allowedNextStatuses = allowedTransitions[currentStatus] ?? [];

  if (!allowedNextStatuses.includes(nextStatus)) {
    throw new Error(
      `Invalid status transition: ${currentStatus} → ${nextStatus}`,
    );
  }

  const patch: Partial<Ticket> = {
    status: nextStatus,
  };

  if (nextStatus === "waiting") {
    patch.waiting_reasons = waitingReason;
  } else {
    patch.waiting_reasons = null;
  }

  if (nextStatus === "completed") {
    patch.completion_date = new Date().toISOString();
    patch.payment_status = paymentStatus || null;
    patch.amount_paid = paymentDetails || null;
    patch.amc_status = amcStatus || null;
  }

  const { data, error } = await supabase
    .from("tickets")
    .update(patch)
    .eq("id", ticketId)
    .select()
    .maybeSingle();

  if (error) {
    throw new Error(error.message);
  }

  if (!data) {
    throw new Error("Ticket not found");
  }

  const ticket = data as Ticket;

  await addHistory({
    ticketId,
    status: nextStatus,
    comments,
    imageUrls,
    updatedBy: actorId,
    waitingReasons:
      nextStatus === "waiting" && waitingReason ? [waitingReason] : null,
    paymentStatus: nextStatus === "completed" ? paymentStatus || null : null,
    paymentDetails: nextStatus === "completed" ? paymentDetails || null : null,
  });

  await logAudit({
    action: `ticket.status_${nextStatus}`,
    entityType: "ticket",
    entityId: ticketId,
    metadata: {
      status: nextStatus,
      waiting_reasons: nextStatus === "waiting" ? waitingReason : undefined,
      payment_status: nextStatus === "completed" ? paymentStatus : undefined,
    },
  });

  return ticket;
}
export async function generateAndStoreOtp(ticketId: string): Promise<string> {
  const { data, error } = await supabase.rpc("generate_and_store_otp", {
    p_ticket_id: ticketId,
  });

  if (error) throw new Error(error.message);
  return data as string;
}

export async function verifyOtp(
  ticketId: string,
  enteredOtp: string,
): Promise<boolean> {
  const { data, error } = await supabase
    .from("tickets")
    .select("otp")
    .eq("id", ticketId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  const stored = (data as { otp: string | null })?.otp ?? null;
  if (!stored || stored !== enteredOtp) return false;

  const { error: updErr } = await supabase
    .from("tickets")
    .update({ otp_verified: true })
    .eq("id", ticketId);
  if (updErr) throw new Error(updErr.message);
  return true;
}

export async function closeTicket(
  ticketId: string,
  actorId: string,
): Promise<Ticket> {
  const { data: ticket, error: fetchErr } = await supabase
    .from("tickets")
    .select("warehouse_id")
    .eq("id", ticketId)
    .maybeSingle();
  if (fetchErr) throw new Error(fetchErr.message);
  const whId =
    (ticket as { warehouse_id: string | null })?.warehouse_id ?? null;

  const { data, error } = await supabase
    .from("tickets")
    .update({
      status: "closed",
      closed_by: actorId,
      completion_date: new Date().toISOString(),
    })
    .eq("id", ticketId)
    .select()
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Ticket not found");
  const updated = data as Ticket;

  await addHistory({
    ticketId,
    status: "closed",
    comments: "Ticket closed after OTP verification.",
    imageUrls: [],
    updatedBy: actorId,
  });
  await logAudit({
    action: "ticket.close",
    entityType: "ticket",
    entityId: ticketId,
    warehouseId: whId,
    metadata: {},
  });
  return updated;
}

// -------- history --------

export async function listHistory(ticketId: string): Promise<TicketHistory[]> {
  const scope = await getCurrentWarehouseScope();
  let ticketQuery = supabase.from("tickets").select("id").eq("id", ticketId);

  if (scope.role === "admin" && scope.warehouseId) {
    ticketQuery = ticketQuery.eq("warehouse_id", scope.warehouseId);
  }

  const { data: ticket, error: ticketError } = await ticketQuery.maybeSingle();
  if (ticketError) throw new Error(ticketError.message);
  if (!ticket) return [];

  const { data, error } = await supabase
    .from("ticket_history")
    .select(
      "*, updater:profiles!ticket_history_updated_by_fkey(id, name, role)",
    )
    .eq("ticket_id", ticketId)
    .order("updated_date", { ascending: true });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as TicketHistory[];
}

export async function addHistory(input: {
  ticketId: string;
  status: TicketStatus | null;
  comments: string;
  imageUrls: string[];
  updatedBy?: string;
  waitingReasons?: string[] | null;
  paymentStatus?: "paid" | "not_paid" | null;
  paymentDetails?: number | null;
}): Promise<void> {
  const { error } = await supabase.from("ticket_history").insert({
    ticket_id: input.ticketId,
    status: input.status,
    comments: input.comments || null,
    image_urls: input.imageUrls,
    updated_by: input.updatedBy ?? null,

    waiting_reasons: input.waitingReasons ?? null,
    payment_status: input.paymentStatus ?? null,
    amount_paid: input.paymentDetails ?? null,
  });

  if (error) throw new Error(error.message);
}

// -------- transfer requests --------

export async function listTransferRequestsForTicket(
  ticketId: string,
): Promise<TransferRequestWithRelations[]> {
  const scope = await getCurrentWarehouseScope();
  let ticketQuery = supabase.from("tickets").select("id").eq("id", ticketId);

  if (scope.role === "admin" && scope.warehouseId) {
    ticketQuery = ticketQuery.eq("warehouse_id", scope.warehouseId);
  }

  const { data: ticket, error: ticketError } = await ticketQuery.maybeSingle();
  if (ticketError) throw new Error(ticketError.message);
  if (!ticket) return [];

  const { data, error } = await supabase
    .from("transfer_requests")
    .select(
      `
      *,
      ticket:tickets(id, ticket_code, complaint),
      from_engineer_profile:profiles!transfer_requests_from_engineer_fkey(id, name),
      to_engineer_profile:profiles!transfer_requests_to_engineer_fkey(id, name),
      decided_by_profile:profiles!transfer_requests_decided_by_fkey(id, name, role)
    `,
    )
    .eq("ticket_id", ticketId)
    .order("request_date", { ascending: false });

  if (error) throw new Error(error.message);

  const requests = (data ?? []) as unknown as TransferRequestWithRelations[];

  return requests.map((request) => ({
    ...request,
    decided_by_profile:
      request.decided_by_profile && request.decided_by_profile.name
        ? request.decided_by_profile
        : {
            id: "super-admin",
            name: "Super Admin",
            role: "super_admin",
          },
  }));
}

export async function listTransferRequests(
  status?: TransferStatus,
  warehouseId?: string,
): Promise<TransferRequestWithRelations[]> {
  const scope = await getCurrentWarehouseScope();
  const effectiveWarehouseId =
    scope.role === "admin" ? scope.warehouseId : warehouseId;

  let query = supabase.from("transfer_requests").select(`
      *,
      ticket:tickets(id, ticket_code, complaint),
      from_engineer_profile:profiles!transfer_requests_from_engineer_fkey(id, name),
      to_engineer_profile:profiles!transfer_requests_to_engineer_fkey(id, name),
      decided_by_profile:profiles!transfer_requests_decided_by_fkey(id, name, role),
      warehouse:warehouses(id, name, code)
    `);
  if (status) query = query.eq("status", status);
  if (effectiveWarehouseId)
    query = query.eq("warehouse_id", effectiveWarehouseId);
  const { data, error } = await query.order("request_date", {
    ascending: false,
  });
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as TransferRequestWithRelations[];
}

export async function createTransferRequest(input: {
  ticketId: string;
  fromEngineer: string;
  toEngineer?: string;
  reason: string;
  warehouseId?: string | null;
}): Promise<TransferRequest> {
  let warehouseId = input.warehouseId ?? null;
  if (!warehouseId) {
    const { data: t, error: tErr } = await supabase
      .from("tickets")
      .select("warehouse_id")
      .eq("id", input.ticketId)
      .maybeSingle();
    if (tErr) throw new Error(tErr.message);
    warehouseId =
      (t as { warehouse_id: string | null } | null)?.warehouse_id ?? null;
  }

  const { data, error } = await supabase
    .from("transfer_requests")
    .insert({
      ticket_id: input.ticketId,
      from_engineer: input.fromEngineer,
      to_engineer: input.toEngineer ?? null,
      reason: input.reason,
      status: "pending",
      warehouse_id: warehouseId,
      created_by: input.fromEngineer,
    })
    .select()
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Failed to create transfer request");
  return data as TransferRequest;
}

// -------Send and verify OTP using gmail API

export async function sendTicketOtp(ticketId: string) {
  const { data, error } = await supabase.functions.invoke("send-ticket-otp", {
    body: {
      ticketId,
    },
  });

  if (error) {
    let message = error.message;

    // Extract the actual error message returned by
    // the Supabase Edge Function.
    if (error.context instanceof Response) {
      try {
        const responseBody = await error.context.clone().json();

        if (responseBody?.message) {
          message = responseBody.message;
        }
      } catch {
        // Retain the original error message
      }
    }

    throw new Error(message);
  }

  if (!data?.success) {
    throw new Error(data?.message || "Unable to send OTP.");
  }

  return data;
}

export async function verifyTicketOtp(ticketId: string, otp: string) {
  const { data, error } = await supabase.functions.invoke("verify-ticket-otp", {
    body: {
      ticketId,
      otp: otp.trim(),
    },
  });

  if (error) {
    throw new Error(error.message);
  }

  if (!data?.success || !data?.verified) {
    throw new Error(data?.message || "Invalid OTP.");
  }

  return data;
}

export async function decideTransferRequest(
  requestId: string,
  decision: "approved" | "rejected",
  actorId: string,
  overrideEngineerId?: string,
): Promise<void> {
  const { data: req, error: fetchErr } = await supabase
    .from("transfer_requests")
    .select("ticket_id, to_engineer, warehouse_id")
    .eq("id", requestId)
    .maybeSingle();
  if (fetchErr) throw new Error(fetchErr.message);
  if (!req) throw new Error("Transfer request not found");
  const r = req as {
    ticket_id: string;
    to_engineer: string | null;
    warehouse_id: string | null;
  };

  const finalEngineerId = overrideEngineerId || r.to_engineer;

  const { error: updErr } = await supabase
    .from("transfer_requests")
    .update({
      status: decision,
      decided_at: new Date().toISOString(),
      decided_by: actorId,
      to_engineer: finalEngineerId,
    })
    .eq("id", requestId);
  if (updErr) throw new Error(updErr.message);

  if (decision === "approved" && finalEngineerId) {
    const { error: tErr } = await supabase
      .from("tickets")
      .update({
        engineer_id: finalEngineerId,
        assigned_at: new Date().toISOString(),
        assigned_by: actorId,
      })
      .eq("id", r.ticket_id);
    if (tErr) throw new Error(tErr.message);
  }
  await logAudit({
    action: `transfer.${decision}`,
    entityType: "transfer_request",
    entityId: requestId,
    warehouseId: r.warehouse_id,
    metadata: { override: !!overrideEngineerId },
  });
}

// -------- storage --------

export async function uploadTicketImage(
  file: File,
  ticketId: string,
): Promise<string> {
  const ext = file.name.split(".").pop() ?? "jpg";
  const path = `${ticketId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage
    .from("ticket-images")
    .upload(path, file, {
      cacheControl: "3600",
      upsert: false,
    });
  if (error) throw new Error(error.message);

  const { data } = supabase.storage.from("ticket-images").getPublicUrl(path);
  return data.publicUrl;
}
