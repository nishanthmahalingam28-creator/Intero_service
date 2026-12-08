import { useEffect, useState } from "react";
import {
  useParams,
  Link,
  useNavigate,
  useSearchParams,
} from "react-router-dom";
import {
  ArrowLeft,
  User,
  Phone,
  Mail,
  MapPin,
  Package,
  Wrench,
  Calendar,
  Hash,
  RefreshCw,
  AlertCircle,
  Shield,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Input";
import { StatusBadge, PriorityBadge, RoleBadge } from "@/components/ui/Badge";
import {
  Modal,
  LoadingScreen,
  EmptyState,
  ConfirmDialog,
} from "@/components/ui/Feedback";
import {
  TicketTimeline,
  ImageGallery,
} from "@/components/tickets/TicketTimeline";
import type { TicketFeedback } from "@/types";
import { useToast } from "@/hooks/useToast";
import { useAuth } from "@/contexts/AuthContext";
import {
  getTicket,
  listHistory,
  reassignEngineer,
  listTransferRequestsForTicket,
  closeTicket,
  cancelTicket,
  updateTicketPayment,
  updateWaitingStatus,
  type WaitingStatus,
} from "@/services/ticketService";
import { getFeedbackForTicket } from "@/services/feedbackService";
import { listEngineersWithStats } from "@/services/engineerService";
import { formatDateTime, formatDate } from "@/utils/format";
import type {
  TicketWithRelations,
  Profile,
  TicketHistory,
  TransferRequestWithRelations,
} from "@/types";
import { useRealtime } from "@/contexts/RealtimeProvider";

type HistoryRow = TicketHistory & { updater?: { name: string } | null };
const WAITING_REASON_LABELS: Record<string, string> = {
  customer_approval: "Customer Approval",
  intero_office: "INTERO OFFICE",
  waiting_for_spares: "Waiting for Spares",
};

const waitingReasonLabel = (value: string) =>
  WAITING_REASON_LABELS[value] ?? value;

export default function AdminTicketDetail() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { profile } = useAuth();

  const [ticket, setTicket] = useState<TicketWithRelations | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [assignments, setAssignments] = useState<
    TransferRequestWithRelations[]
  >([]);
  const [feedback, setFeedback] = useState<TicketFeedback | null>(null);
  const [loading, setLoading] = useState(true);
  const [engineers, setEngineers] = useState<
    {
      profile: Profile;
      active: number;
      waiting: number;
      intermediate: number;
    }[]
  >([]);
  const [waitingUpdateOpen, setWaitingUpdateOpen] = useState(false);
  const [waitingUpdateStatus, setWaitingUpdateStatus] =
    useState<WaitingStatus>("ready_to_dispatch");
  const [waitingUpdating, setWaitingUpdating] = useState(false);

  const [reassignOpen, setReassignOpen] = useState(false);
  const [newEngineerId, setNewEngineerId] = useState("");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [closing, setClosing] = useState(false);

  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentStatus, setPaymentStatus] = useState<"paid" | "not_paid">(
    "not_paid",
  );
  const [savingPayment, setSavingPayment] = useState(false);

  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);
  const { refreshKey } = useRealtime();

  useEffect(() => {
    if (!id) return;
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, refreshKey]);

  useEffect(() => {
    if (
      ticket &&
      ticket.status === "active" &&
      searchParams.get("action") === "update"
    ) {
      openReassign();

      const params = new URLSearchParams(searchParams);
      params.delete("action");

      navigate(
        {
          search: params.toString() ? `?${params.toString()}` : "",
        },
        { replace: true },
      );
    }
  }, [ticket]);

  const refresh = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [t, h, a, f] = await Promise.all([
        getTicket(id),
        listHistory(id),
        listTransferRequestsForTicket(id),
        getFeedbackForTicket(id),
      ]);
      setTicket(t);
      setHistory(h);
      setAssignments(a);
      setFeedback(f);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setLoading(false);
    }
  };

  const openReassign = async () => {
    try {
      const list = await listEngineersWithStats(
        ticket?.warehouse_id ?? undefined,
      );
      setEngineers(list);
      setNewEngineerId(ticket?.engineer_id ?? "");
      setReason("");
      setReassignOpen(true);
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  const handleReassign = async () => {
    if (!id || !profile) return;
    if (!newEngineerId) {
      toast("Select an engineer.", "error");
      return;
    }
    if (!reason.trim()) {
      toast("A reason is required for reassignment.", "error");
      return;
    }
    if (newEngineerId === ticket?.engineer_id) {
      toast("Select a different engineer.", "error");
      return;
    }
    setSaving(true);
    try {
      await reassignEngineer(id, newEngineerId, reason.trim(), profile.id);
      toast("Ticket reassigned.", "success");
      setReassignOpen(false);
      await refresh();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleClose = async () => {
    if (!id || !profile || !ticket) return;

    // Payment already completed
    if (ticket.payment_status === "paid") {
      setCloseOpen(true);
      return;
    }

    // Payment not completed
    setPaymentStatus(ticket.payment_status ?? "not_paid");
    setPaymentAmount(
      ticket.amount_paid !== null && ticket.amount_paid !== undefined
        ? String(ticket.amount_paid)
        : "",
    );

    setPaymentOpen(true);
  };
  const handlePaymentAndClose = async () => {
    if (!id || !profile || !ticket) return;

    if (paymentStatus !== "paid") {
      toast(
        "Payment must be marked as Paid before closing the ticket.",
        "error",
      );
      return;
    }

    const amount = Number(paymentAmount);

    if (isNaN(amount) || amount < 0) {
      toast("Enter a valid payment amount.", "error");
      return;
    }

    setSavingPayment(true);

    try {
      await updateTicketPayment(id, "paid", amount, profile.id);

      toast("Payment updated successfully.", "success");

      setPaymentOpen(false);

      // Refresh ticket so the latest payment information is available
      await refresh();

      // Now open the final close confirmation
      setCloseOpen(true);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setSavingPayment(false);
    }
  };
  const confirmCloseTicket = async () => {
    if (!id || !profile) return;

    setClosing(true);

    try {
      await closeTicket(id, profile.id);

      toast("Ticket closed.", "success");

      setCloseOpen(false);

      await refresh();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setClosing(false);
    }
  };
  const handleCancel = async () => {
    if (!id || !profile) return;

    if (!cancelReason.trim()) {
      toast("Cancellation reason is required.", "error");
      return;
    }

    setCancelling(true);

    try {
      await cancelTicket(id, profile.id, cancelReason.trim());

      toast("Ticket cancelled.", "success");

      setCancelOpen(false);
      setCancelReason("");

      await refresh();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setCancelling(false);
    }
  };
  if (loading)
    return (
      <AppShell role="admin">
        <LoadingScreen label="Loading ticket…" />
      </AppShell>
    );
  if (!ticket) {
    return (
      <AppShell role="admin">
        <EmptyState
          icon={<AlertCircle className="h-6 w-6" />}
          title="Ticket not found"
          action={
            <Button
              onClick={() =>
                navigate(
                  profile?.role === "super_admin"
                    ? "/super/tickets"
                    : "/admin/tickets",
                )
              }
            >
              Back to tickets
            </Button>
          }
        />
      </AppShell>
    );
  }

  const allImages = history.flatMap((h) => h.image_urls ?? []);

  const canReassign =
    ticket.status !== "completed" &&
    ticket.status !== "closed" &&
    ticket.status !== "cancelled";

  const canCancel =
    ticket.status === "pending" ||
    ticket.status === "active" ||
    ticket.status === "intermediate" ||
    ticket.status === "waiting";

  const canClose = ticket.status === "completed";

  const canUpdateWaiting =
    ticket.status === "waiting" &&
    !ticket.waiting_status &&
    (ticket.waiting_reasons === "intero_office" ||
      ticket.waiting_reasons === "waiting_for_spares");

  const handleWaitingUpdate = async () => {
    if (!id || !ticket) return;

    let nextStatus: WaitingStatus | null = null;

    if (ticket.waiting_reasons === "intero_office") {
      nextStatus = "ready_to_dispatch";
    } else if (ticket.waiting_reasons === "waiting_for_spares") {
      nextStatus = "spares_ready";
    }

    if (!nextStatus) return;

    setWaitingUpdating(true);

    try {
      await updateWaitingStatus(id, nextStatus);

      toast(
        nextStatus === "ready_to_dispatch"
          ? "Waiting status updated to Ready to dispatch."
          : "Waiting status updated to Spares ready.",
        "success",
      );

      await refresh();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setWaitingUpdating(false);
    }
  };

  return (
    <AppShell role="admin">
      <div className="mb-4">
        <Link
          to={
            profile?.role === "super_admin"
              ? "/super/tickets"
              : "/admin/tickets"
          }
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
        >
          <ArrowLeft className="h-4 w-4" /> Back to tickets
        </Link>
      </div>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            {ticket.ticket_code}
          </h1>

          <StatusBadge status={ticket.status} />

          <PriorityBadge priority={ticket.priority} />

          {ticket.status === "waiting" &&
            (ticket.waiting_status ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-cyan-200 bg-cyan-50 px-2 py-1 text-xs font-medium text-cyan-700 dark:border-cyan-800 dark:bg-cyan-950/30 dark:text-cyan-300">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-500" />
                {ticket.waiting_status === "ready_to_dispatch"
                  ? "Ready to dispatch"
                  : ticket.waiting_status === "spares_ready"
                    ? "Spares ready"
                    : ticket.waiting_status === "customer_approved"
                      ? "Customer approved"
                      : ticket.waiting_status}
              </span>
            ) : ticket.waiting_reasons ? (
              <span className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-1 text-xs font-medium text-violet-700 dark:border-violet-800 dark:bg-violet-950/30 dark:text-violet-300">
                <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                {waitingReasonLabel(ticket.waiting_reasons)}
              </span>
            ) : null)}
        </div>
        <div className="flex flex-wrap gap-2">
          {canUpdateWaiting && (
            <Button
              variant="outline"
              onClick={handleWaitingUpdate}
              disabled={waitingUpdating}
            >
              Update
            </Button>
          )}

          {canCancel && (
            <Button variant="outline" onClick={() => setCancelOpen(true)}>
              Cancel Ticket
            </Button>
          )}

          {canClose && (
            <Button variant="outline" onClick={handleClose}>
              Close Ticket
            </Button>
          )}

          {canReassign && (
            <Button
              variant="outline"
              leftIcon={<RefreshCw className="h-4 w-4" />}
              onClick={openReassign}
            >
              Reassign engineer
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {/* Complaint */}
          <Card>
            <CardHeader title="Complaint" />
            <CardBody>
              {ticket.category && (
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Complaint category:
                  </span>{" "}
                  {ticket.category}
                </p>
              )}
              <p className="text-sm text-slate-700 dark:text-slate-300">
                {ticket.complaint}
              </p>

              {ticket.preferred_visit_date && (
                <p className="mt-2 text-xs text-slate-400">
                  Preferred visit: {formatDate(ticket.preferred_visit_date)}
                </p>
              )}
            </CardBody>
          </Card>

          {/* Images */}
          <Card>
            <CardHeader
              title="Attached images"
              subtitle={`${allImages.length} image${allImages.length === 1 ? "" : "s"}`}
            />
            <CardBody>
              <ImageGallery
                urls={allImages}
                emptyText="No images attached to this ticket."
              />
            </CardBody>
          </Card>

          {/* Timeline */}
          <TicketTimeline
            history={history}
            assignments={assignments}
            feedback={feedback}
          />
        </div>

        {/* Sidebar: details */}
        <div className="space-y-4">
          <Card>
            <CardHeader title="Customer" />
            <CardBody className="space-y-2.5 text-sm">
              <p className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                <User className="h-4 w-4 text-slate-400" />
                {ticket.customer?.customer_name ?? "—"}
              </p>
              <p className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <Phone className="h-4 w-4 text-slate-400" />
                {ticket.customer?.mobile ?? "—"}
              </p>
              <p className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <Mail className="h-4 w-4 text-slate-400" />
                {ticket.customer?.email ?? "—"}
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Product" />
            <CardBody className="space-y-2.5 text-sm">
              <p className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                <Package className="h-4 w-4 text-slate-400" />
                {ticket.product?.product_name ?? "—"}
              </p>
              <p className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <Hash className="h-4 w-4 text-slate-400" />
                {ticket.product?.serial_number ?? "—"}
              </p>
              <p className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <Package className="h-4 w-4 text-slate-400" />
                Model: {ticket.product?.model ?? "—"}
              </p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader
              title="Engineer"
              action={
                ticket.engineer ? <RoleBadge role="engineer" /> : undefined
              }
            />
            <CardBody className="space-y-2.5 text-sm">
              {ticket.engineer ? (
                <>
                  <p className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                    <Wrench className="h-4 w-4 text-slate-400" />
                    {ticket.engineer.name}
                  </p>
                  <p className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <Shield className="h-4 w-4 text-slate-400" />
                    {ticket.engineer.designation ?? "—"}
                  </p>
                  <p className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                    <Calendar className="h-4 w-4 text-slate-400" />
                    Assigned {formatDate(ticket.assigned_at)}
                  </p>
                </>
              ) : (
                <p className="text-amber-600 dark:text-amber-400">
                  No engineer assigned yet.
                </p>
              )}
            </CardBody>
          </Card>

          {ticket.completion_date && (
            <Card>
              <CardHeader title="Completion" />
              <CardBody>
                <p className="text-sm text-slate-700 dark:text-slate-300">
                  Completed on {formatDateTime(ticket.completion_date)}
                </p>
                {ticket.otp_verified && (
                  <p className="mt-1 text-xs text-emerald-600 dark:text-emerald-400">
                    OTP verified
                  </p>
                )}
              </CardBody>
            </Card>
          )}
        </div>
      </div>

      {/* Reassign modal */}
      <Modal
        open={reassignOpen}
        onClose={() => setReassignOpen(false)}
        title="Assign engineer"
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setReassignOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleReassign} loading={saving}>
              Assign
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
            <p className="text-slate-500 dark:text-slate-400">
              Current engineer
            </p>
            <p className="font-medium text-slate-900 dark:text-slate-100">
              {ticket.engineer?.name ?? "Unassigned"}
            </p>
          </div>

          <Field label="New engineer" required>
            <Select
              value={newEngineerId}
              onChange={(e) => setNewEngineerId(e.target.value)}
            >
              <option value="">Select engineer…</option>
              {engineers.map((e) => (
                <option key={e.profile.id} value={e.profile.id}>
                  {e.profile.name} — Active: {e.active} · Intermediate:{" "}
                  {e.intermediate} · Waiting: {e.waiting}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Reason" required>
            <Textarea
              rows={3}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Reason for reassignment…"
            />
          </Field>
        </div>
      </Modal>
      <Modal
        open={paymentOpen}
        onClose={() => {
          if (!savingPayment) {
            setPaymentOpen(false);
          }
        }}
        title="Payment Required Before Closing"
        size="lg"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setPaymentOpen(false)}
              disabled={savingPayment}
            >
              Cancel
            </Button>

            <Button
              onClick={handlePaymentAndClose}
              loading={savingPayment}
              disabled={paymentStatus !== "paid" || !paymentAmount.trim()}
            >
              Save Payment & Continue
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl bg-amber-50 p-4 text-sm text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
            <p className="font-medium">Payment is not completed.</p>

            <p className="mt-1">
              The ticket cannot be closed until the payment status is changed to
              Paid.
            </p>
          </div>

          <Field label="Payment Status" required>
            <Select
              value={paymentStatus}
              onChange={(e) =>
                setPaymentStatus(e.target.value as "paid" | "not_paid")
              }
            >
              <option value="not_paid">Partial/Not Paid</option>
              <option value="paid">Paid</option>
            </Select>
          </Field>

          <Field label="Amount Paid" required>
            <Input
              type="number"
              min="0"
              step="0.01"
              value={paymentAmount}
              onChange={(e) => setPaymentAmount(e.target.value)}
              placeholder="Enter amount paid"
            />
          </Field>
        </div>
      </Modal>
      <ConfirmDialog
        open={closeOpen}
        title="Close this ticket?"
        message="Closing the ticket is a final action and cannot be undone."
        confirmLabel="Close Ticket"
        onConfirm={confirmCloseTicket}
        onCancel={() => setCloseOpen(false)}
        loading={closing}
      />
      <Modal
        open={cancelOpen}
        onClose={() => {
          if (!cancelling) {
            setCancelOpen(false);
          }
        }}
        title="Cancel Ticket"
        size="lg"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => setCancelOpen(false)}
              disabled={cancelling}
            >
              Keep Ticket
            </Button>

            <Button
              onClick={handleCancel}
              loading={cancelling}
              disabled={!cancelReason.trim()}
            >
              Cancel Ticket
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            This ticket will be marked as cancelled. Please provide the reason
            for cancellation.
          </p>

          <Field label="Cancellation reason" required>
            <Textarea
              rows={4}
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              placeholder="Enter the reason for cancelling this ticket..."
            />
          </Field>
        </div>
      </Modal>
    </AppShell>
  );
}
