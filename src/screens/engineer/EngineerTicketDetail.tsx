import { useEffect, useRef, useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  User,
  Phone,
  Mail,
  Package,
  Hash,
  X,
  AlertCircle,
  ShieldCheck,
  ArrowRightLeft,
  Check,
  Lock,
  ImagePlus,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Input";
import { StatusBadge, PriorityBadge } from "@/components/ui/Badge";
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
import { useToast } from "@/hooks/useToast";
import { useAuth } from "@/contexts/AuthContext";
import {
  getTicket,
  listHistory,
  updateTicketStatus,
  
  closeTicket,
  uploadTicketImage,
  createTransferRequest,
  updateTicketPayment,
  sendTicketOtp,
  verifyTicketOtp,
} from "@/services/ticketService";
import { listEngineers } from "@/services/engineerService";
import { getFeedbackForTicket } from "@/services/feedbackService";
import { formatDateTime, formatDate } from "@/utils/format";
import type {
  TicketWithRelations,
  TicketStatus,
  TicketHistory,
  Profile,
  TicketFeedback,
} from "@/types";
import { useRealtime } from "@/contexts/RealtimeProvider";

type HistoryRow = TicketHistory & { updater?: { name: string } | null };

// Allowed next statuses by current status, per spec.
const nextStatuses: Record<TicketStatus, TicketStatus[]> = {
  pending: ["active"],
  active: ["intermediate", "waiting", "completed"],
  intermediate: ["waiting", "completed"],
  waiting: ["completed"],
  completed: ["closed"],
  closed: [],
  cancelled: [],
};
export default function EngineerTicketDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { profile } = useAuth();

  const [ticket, setTicket] = useState<TicketWithRelations | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [feedback, setFeedback] = useState<TicketFeedback | null>(null);
  const [loading, setLoading] = useState(true);

  // Update form
  const [comments, setComments] = useState("");
  const [nextStatus, setNextStatus] = useState<TicketStatus | "">("");
  const [pendingImages, setPendingImages] = useState<File[]>([]);
  const [pendingPreviews, setPendingPreviews] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [waitingReason, setWaitingReason] = useState<string>("");
  const [amcStatus, setAmcStatus] = useState<"yes" | "no" | "">("");
  const [paymentStatus, setPaymentStatus] = useState<"paid" | "not_paid" | "">(
    "",
  );
  const [paymentDetails, setPaymentDetails] = useState<number | null>(null);

  const waitingReasonOptions = [
    { value: "customer_approval", label: "Customer Approval" },
    { value: "intero_office", label: "INTERO OFFICE" },
    { value: "waiting_for_spares", label: "Waiting for Spares" },
  ] as const;
  const waitingReasonLabel = (value: string) =>
    waitingReasonOptions.find((option) => option.value === value)?.label ??
    value;

  // OTP
  const [otpSent, setOtpSent] = useState(false);
  const [otpInput, setOtpInput] = useState("");
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpGenerating, setOtpGenerating] = useState(false);

  // Transfer
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferReason, setTransferReason] = useState("");
  const [transferTo, setTransferTo] = useState("");
  const [engineers, setEngineers] = useState<Profile[]>([]);
  const [transferSaving, setTransferSaving] = useState(false);

  // Close confirm
  const [closeOpen, setCloseOpen] = useState(false);
  const [closing, setClosing] = useState(false);

  // Payment before closing
  const [paymentOpen, setPaymentOpen] = useState(false);
  const [paymentSaving, setPaymentSaving] = useState(false);
  const [closePaymentStatus, setClosePaymentStatus] = useState<
    "paid" | "not_paid"
  >("paid");
  const [closePaymentAmount, setClosePaymentAmount] = useState<number | null>(
    null,
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const { refreshKey } = useRealtime();

  useEffect(() => {
    if (!id) return;
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, refreshKey]);

  const refresh = async () => {
    if (!id) return;
    setLoading(true);
    try {
      const [t, h, f] = await Promise.all([
        getTicket(id),
        listHistory(id),
        getFeedbackForTicket(id),
      ]);
      setTicket(t);
      setHistory(h);
      setFeedback(f);
      setWaitingReason(t.status === "waiting" ? (t.waiting_reasons ?? "") : "");
    } catch (err) {
      setTicket(null);
      setHistory([]);
      setFeedback(null);

      toast((err as Error).message, "error");
    } finally {
      setLoading(false);
    }
  };

  const allowedNext = ticket ? nextStatuses[ticket.status] : [];
  const isReadOnly =
    ticket?.status === "completed" ||
    ticket?.status === "closed" ||
    ticket?.status === "cancelled";
  const canComplete = allowedNext.includes("completed");

  const onPickFiles = (files: FileList | null) => {
    if (!files) return;
    const arr = Array.from(files).slice(0, 6 - pendingImages.length);
    setPendingImages((prev) => [...prev, ...arr]);
    setPendingPreviews((prev) => [
      ...prev,
      ...arr.map((f) => URL.createObjectURL(f)),
    ]);
  };

  const removePending = (idx: number) => {
    setPendingImages((prev) => prev.filter((_, i) => i !== idx));
    setPendingPreviews((prev) => {
      URL.revokeObjectURL(prev[idx]);
      return prev.filter((_, i) => i !== idx);
    });
  };

  const handleSaveUpdate = async () => {
    if (!id || !profile || !ticket) return;
    if (nextStatus === "waiting" && !waitingReason) {
      toast("Please select a waiting reason.", "error");
      return;
    }
    if (!nextStatus) {
      toast("Select a status to update.", "error");
      return;
    }
    if (!comments.trim()) {
      toast("Remarks / comments are required.", "error");
      return;
    }
    if (
      (nextStatus === "intermediate" || nextStatus === "completed") &&
      pendingImages.length === 0
    ) {
      toast(
        "Please upload at least one image before updating the ticket.",
        "error",
      );
      return;
    }

    if (nextStatus === "completed") {
      if (!ticket.otp_verified) {
        toast("Generate and verify the OTP before completing.", "error");
        return;
      }

      if (!paymentStatus) {
        toast("Select Paid or Partial/Not Paid.", "error");
        return;
      }

      if (paymentDetails === null || paymentDetails < 0) {
        toast("Enter a valid payment amount.", "error");
        return;
      }
      if (!amcStatus) {
        toast("Select AMC Status.", "error");
        return;
      }
    }
    setSaving(true);
    try {
      const urls: string[] = [];
      for (const file of pendingImages) {
        urls.push(await uploadTicketImage(file, id));
      }
      await updateTicketStatus(
        id,
        nextStatus as TicketStatus,
        comments.trim(),
        urls,
        profile.id,
        waitingReason,
        paymentStatus,
        paymentDetails,
        amcStatus,
      );
      toast("Ticket updated.", "success");
      setComments("");
      setNextStatus("");
      setPendingImages([]);
      setPendingPreviews([]);
      setWaitingReason("");
      setPaymentStatus("");
      setPaymentDetails(null);
      setAmcStatus("");
      await refresh();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleGenerateOtp = async () => {
    if (!id) return;

    setOtpGenerating(true);

    try {
      await sendTicketOtp(id);

      setOtpSent(true);

      toast("OTP sent successfully to the customer email.", "success");
    } catch (err) {
      toast((err as Error).message || "Failed to send OTP.", "error");
    } finally {
      setOtpGenerating(false);
    }
  };

  const handleVerifyOtp = async () => {
    if (!id) return;

    if (otpInput.length !== 6) {
      toast("Enter the 6-digit OTP.", "error");
      return;
    }

    setOtpVerifying(true);

    try {
      await verifyTicketOtp(id, otpInput);

      toast("OTP verified. You can now complete the ticket.", "success");

      setOtpInput("");
      setOtpSent(false);

      await refresh();
    } catch (err) {
      toast((err as Error).message || "OTP verification failed.", "error");
    } finally {
      setOtpVerifying(false);
    }
  };

  const openTransfer = async () => {
    try {
      const list = (await listEngineers()).filter(
        (e) =>
          e.id !== profile?.id &&
          e.warehouse_id === ticket?.warehouse_id &&
          e.status === "active",
      );
      setEngineers(list);
      setTransferReason("");
      setTransferTo("");
      setTransferOpen(true);
    } catch (err) {
      toast((err as Error).message, "error");
    }
  };

  const handleTransfer = async () => {
    if (!id || !profile) return;
    if (!transferReason.trim()) {
      toast("A reason is required.", "error");
      return;
    }
    setTransferSaving(true);
    try {
      await createTransferRequest({
        ticketId: id,
        fromEngineer: profile.id,
        toEngineer: transferTo || undefined,
        reason: transferReason.trim(),
      });
      toast(
        "Transfer request submitted. The ticket will be hidden until the admin makes a decision.",
        "success",
      );

      setTransferOpen(false);
      setTicket(null);

      navigate("/engineer/tickets", {
        replace: true,
      });
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setTransferSaving(false);
    }
  };

  const handleCloseClick = () => {
    if (!ticket) return;

    // Payment already completed
    if (ticket.payment_status === "paid") {
      setCloseOpen(true);
      return;
    }

    // Payment not completed
    setClosePaymentStatus("not_paid");

    setClosePaymentAmount(ticket.amount_paid ?? null);

    setPaymentOpen(true);
  };
  const handleClose = async () => {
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
  const handleSaveClosingPayment = async () => {
    if (!id || !profile) return;

    if (closePaymentStatus !== "paid") {
      toast("Payment must be marked as Paid before closing.", "error");
      return;
    }

    if (closePaymentAmount === null || closePaymentAmount < 0) {
      toast("Enter a valid payment amount.", "error");
      return;
    }

    setPaymentSaving(true);

    try {
      await updateTicketPayment(id, "paid", closePaymentAmount, profile.id);

      toast("Payment updated successfully.", "success");

      setPaymentOpen(false);

      // Get the updated payment status/amount
      await refresh();

      // Show the normal close confirmation
      setCloseOpen(true);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setPaymentSaving(false);
    }
  };

  if (loading)
    return (
      <AppShell role="engineer">
        <LoadingScreen label="Loading ticket…" />
      </AppShell>
    );
  if (!ticket) {
    return (
      <AppShell role="engineer">
        <EmptyState
          icon={<AlertCircle className="h-6 w-6" />}
          title="Ticket not found"
          action={
            <Button onClick={() => navigate("/engineer/tickets")}>
              Back to tickets
            </Button>
          }
        />
      </AppShell>
    );
  }

  const allImages = history.flatMap((h) => h.image_urls ?? []);

  return (
    <AppShell role="engineer">
      <div className="mb-4">
        <Link
          to="/engineer/tickets"
          className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
        >
          <ArrowLeft className="h-4 w-4" /> Back to tickets
        </Link>
      </div>

      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              {ticket.ticket_code}
            </h1>

            {/* Priority */}
            <PriorityBadge priority={ticket.priority} />

            {/* Status */}
            <StatusBadge status={ticket.status} />

            {/* Waiting reason */}
            {ticket.status === "waiting" &&
              (ticket.waiting_status ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-cyan-200 bg-cyan-50 px-2 py-1 text-xs font-medium text-cyan-700 dark:border-cyan-800 dark:bg-cyan-950/30 dark:text-cyan-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-cyan-500" />
                  {ticket.waiting_status === "ready_to_dispatch"
                    ? "Ready to dispatch"
                    : ticket.waiting_status === "spares_ready"
                      ? "Spares ready"
                      : ticket.waiting_status}
                </span>
              ) : ticket.waiting_reasons ? (
                <span className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-1 text-xs font-medium text-violet-700 dark:border-violet-800 dark:bg-violet-950/30 dark:text-violet-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                  {waitingReasonLabel(ticket.waiting_reasons)}
                </span>
              ) : null)}
          </div>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Created {formatDateTime(ticket.created_date)}
          </p>
        </div>

        {!isReadOnly && (
          <Button
            variant="outline"
            leftIcon={<ArrowRightLeft className="h-4 w-4" />}
            onClick={openTransfer}
          >
            Request transfer
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Main column */}
        <div className="space-y-4 lg:col-span-2">
          {/* Complaint */}
          <Card>
            <CardHeader title="Complaint" />

            <CardBody>
              {ticket.category && (
                <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">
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
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    Preferred visit:
                  </span>{" "}
                  {formatDate(ticket.preferred_visit_date)}
                </p>
              )}
            </CardBody>
          </Card>

          {/* OTP section — only relevant when completion is reachable */}
          {(canComplete || ticket.otp_verified) && (
            <Card>
              <CardHeader
                title="OTP verification"
                subtitle={
                  ticket.otp_verified ? "Verified" : "Required to complete"
                }
                action={
                  ticket.otp_verified ? (
                    <span className="inline-flex items-center gap-1 text-sm font-medium text-emerald-600 dark:text-emerald-400">
                      <ShieldCheck className="h-4 w-4" />
                      Verified
                    </span>
                  ) : undefined
                }
              />
              <CardBody>
                {ticket.otp_verified ? (
                  <p className="text-sm text-emerald-600 dark:text-emerald-400">
                    Customer identity verified via OTP.
                  </p>
                ) : (
                  <div className="flex flex-col gap-3">
                    {!otpSent && (
                      <Button
                        onClick={handleGenerateOtp}
                        loading={otpGenerating}
                      >
                        Send OTP to Customer
                      </Button>
                    )}

                    {otpSent && (
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                        <div className="flex-1">
                          <Field label="Enter OTP received from customer">
                            <Input
                              value={otpInput}
                              onChange={(e) =>
                                setOtpInput(
                                  e.target.value.replace(/\D/g, "").slice(0, 6),
                                )
                              }
                              placeholder="6-digit code"
                              inputMode="numeric"
                              maxLength={6}
                              className="font-mono tracking-widest"
                            />
                          </Field>
                        </div>

                        <Button
                          onClick={handleVerifyOtp}
                          loading={otpVerifying}
                          leftIcon={<Check className="h-4 w-4" />}
                        >
                          Verify OTP
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </CardBody>
            </Card>
          )}

          {/* Update form — hidden when read-only */}
          {!isReadOnly && (
            <Card>
              <CardHeader
                title="Add update"
                subtitle="Add remarks, attach photos, and change status."
              />
              <CardBody className="space-y-4">
                <Field label="Remarks / comments" required>
                  <Textarea
                    rows={3}
                    value={comments}
                    onChange={(e) => setComments(e.target.value)}
                    placeholder="Describe what was done, what's needed, etc."
                  />
                </Field>

                <div>
                  <span className="mb-1.5 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Images
                    {(nextStatus === "intermediate" ||
                      nextStatus === "completed") && (
                      <span className="text-rose-500"> *</span>
                    )}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {pendingPreviews.map((src, idx) => (
                      <div key={idx} className="relative">
                        <img
                          src={src}
                          alt={`Pending ${idx + 1}`}
                          className="h-20 w-20 rounded-lg border border-slate-200 object-cover dark:border-slate-800"
                        />
                        <button
                          onClick={() => removePending(idx)}
                          className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-500 text-white shadow"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                    {pendingImages.length < 6 && (
                      <button
                        onClick={() => fileInputRef.current?.click()}
                        className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-slate-300 text-slate-400 hover:border-teal-400 hover:text-teal-500 dark:border-slate-700"
                      >
                        <ImagePlus className="h-5 w-5" />
                        <span className="text-xs">Add</span>
                      </button>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      className="hidden"
                      onChange={(e) => onPickFiles(e.target.files)}
                    />
                  </div>
                </div>
                {nextStatus === "waiting" && (
                  <div>
                    <span className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                      Waiting Reason <span className="text-rose-500">*</span>
                    </span>

                    <div className="space-y-2">
                      {waitingReasonOptions.map((option) => (
                        <label
                          key={option.value}
                          className="flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300"
                        >
                          <input
                            type="radio"
                            name="waitingReason"
                            value={option.value}
                            checked={waitingReason === option.value}
                            onChange={() => setWaitingReason(option.value)}
                            className="h-4 w-4 accent-teal-600"
                          />

                          {option.label}
                        </label>
                      ))}
                    </div>
                  </div>
                )}
                {nextStatus === "completed" && (
                  <div className="space-y-4 rounded-xl border border-slate-200 p-4 dark:border-slate-700">
                    <div>
                      <span className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                        Payment Status <span className="text-rose-500">*</span>
                      </span>

                      <div className="flex gap-6">
                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="radio"
                            name="paymentStatus"
                            value="paid"
                            checked={paymentStatus === "paid"}
                            onChange={() => setPaymentStatus("paid")}
                          />
                          Paid
                        </label>

                        <label className="flex items-center gap-2 text-sm">
                          <input
                            type="radio"
                            name="paymentStatus"
                            value="not_paid"
                            checked={paymentStatus === "not_paid"}
                            onChange={() => setPaymentStatus("not_paid")}
                          />
                          Partial/Not Paid
                        </label>
                      </div>
                    </div>

                    <Field label="Amount Paid" required>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={paymentDetails ?? ""}
                        onChange={(e) => {
                          const value = e.target.value;
                          setPaymentDetails(
                            value === "" ? null : Number(value),
                          );
                        }}
                        placeholder="Enter amount paid"
                      />
                    </Field>
                    <Field label="AMC Status" required>
                      <Select
                        value={amcStatus}
                        onChange={(e) =>
                          setAmcStatus(e.target.value as "yes" | "no" | "")
                        }
                      >
                        <option value="">Select AMC Status</option>
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </Select>
                    </Field>
                  </div>
                )}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Field label="Change status to">
                    <Select
                      value={nextStatus}
                      onChange={(e) =>
                        setNextStatus(e.target.value as TicketStatus)
                      }
                    >
                      <option value="">Keep current…</option>
                      {allowedNext.map((s) => (
                        <option key={s} value={s}>
                          {s === "intermediate"
                            ? "In Progress"
                            : s[0].toUpperCase() + s.slice(1)}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <div className="flex items-end">
                    <Button
                      fullWidth
                      onClick={handleSaveUpdate}
                      loading={saving}
                      disabled={!nextStatus}
                    >
                      Save update
                    </Button>
                  </div>
                </div>

                {canComplete && !ticket.otp_verified && (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                    Complete requires OTP verification. Generate and verify the
                    OTP above first.
                  </p>
                )}
              </CardBody>
            </Card>
          )}

          {/* All attached images */}
          <Card>
            <CardHeader
              title="Attached images"
              subtitle={`${allImages.length} image${allImages.length === 1 ? "" : "s"}`}
            />
            <CardBody>
              <ImageGallery
                urls={allImages}
                emptyText="No images attached yet."
              />
            </CardBody>
          </Card>

          {/* Timeline */}
          <TicketTimeline history={history} feedback={feedback} />
        </div>

        {/* Sidebar */}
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

          {/* Read-only banner */}
          {isReadOnly && (
            <Card className="border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40">
              <CardBody className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400">
                <Lock className="h-4 w-4" /> This ticket is read-only.
                {ticket.status === "completed" &&
                  profile?.role === "engineer" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="ml-auto"
                      onClick={handleCloseClick}
                    >
                      Close ticket
                    </Button>
                  )}
              </CardBody>
            </Card>
          )}
        </div>
      </div>

      {/* Transfer modal */}
      <Modal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title="Request transfer"
        footer={
          <>
            <Button variant="outline" onClick={() => setTransferOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleTransfer} loading={transferSaving}>
              Submit request
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Reason" required>
            <Textarea
              rows={3}
              value={transferReason}
              onChange={(e) => setTransferReason(e.target.value)}
              placeholder="Why should this ticket be transferred?"
            />
          </Field>
          <Field label="Suggested engineer (optional)">
            <Select
              value={transferTo}
              onChange={(e) => setTransferTo(e.target.value)}
            >
              <option value="">No suggestion</option>
              {engineers.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.name}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </Modal>
      <Modal
        open={paymentOpen}
        onClose={() => setPaymentOpen(false)}
        title="Payment Required Before Closing"
        footer={
          <>
            <Button variant="outline" onClick={() => setPaymentOpen(false)}>
              Cancel
            </Button>

            <Button
              onClick={handleSaveClosingPayment}
              loading={paymentSaving}
              disabled={closePaymentStatus !== "paid"}
            >
              Save Payment & Continue
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
            <p className="font-medium">Payment is not completed.</p>

            <p className="mt-1">
              The ticket cannot be closed until the payment status is changed to
              Paid.
            </p>
          </div>

          <Field label="Payment Status" required>
            <Select
              value={closePaymentStatus}
              onChange={(e) =>
                setClosePaymentStatus(e.target.value as "paid" | "not_paid")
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
              value={closePaymentAmount ?? ""}
              onChange={(e) => {
                const value = e.target.value;

                setClosePaymentAmount(value === "" ? null : Number(value));
              }}
              placeholder="Enter amount paid"
            />
          </Field>
        </div>
      </Modal>
      <ConfirmDialog
        open={closeOpen}
        title="Close this ticket?"
        message="Closing locks the ticket. This action cannot be undone."
        confirmLabel="Close ticket"
        onConfirm={handleClose}
        onCancel={() => setCloseOpen(false)}
        loading={closing}
      />
    </AppShell>
  );
}
