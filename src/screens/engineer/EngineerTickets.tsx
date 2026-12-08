import { useEffect, useMemo, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { ClipboardList, Search, ChevronRight } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";
import { StatusBadge, PriorityBadge } from "@/components/ui/Badge";
import { EmptyState, LoadingScreen } from "@/components/ui/Feedback";
import { useAuth } from "@/contexts/AuthContext";
import { listTickets } from "@/services/ticketService";
import { formatDateTime } from "@/utils/format";
import type { TicketStatus, TicketWithRelations } from "@/types";
import { useRealtime } from "@/contexts/RealtimeProvider";

const STATUS_OPTIONS: TicketStatus[] = [
  "active",
  "intermediate",
  "waiting",
  "completed",
  "closed",
];

export default function EngineerTickets() {
  const { profile } = useAuth();
  const [params, setParams] = useSearchParams();
  const dashboardFilter = params.get("dashboardFilter");
  const waitingStatusFilter = params.get("waitingStatus");
  const [tickets, setTickets] = useState<TicketWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<TicketStatus | "">(
    (params.get("status") as TicketStatus) || "",
  );
  const { refreshKey } = useRealtime();

  useEffect(() => {
    if (!profile) return;
    (async () => {
      setLoading(true);
      try {
        const list = await listTickets({
          engineerId: profile.id,
          status: statusFilter || undefined,
        });
        const sortedList = [...list].sort(
          (a, b) =>
            new Date(a.created_date).getTime() -
            new Date(b.created_date).getTime(),
        );

        setTickets(sortedList);
      } catch {
        setTickets([]);
      } finally {
        setLoading(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile, statusFilter, refreshKey]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    const now = new Date();

    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

    return tickets.filter((t) => {
      if (dashboardFilter === "today") {
        const AssignedDate = t.assigned_at?.slice(0, 10);

        const isCreatedToday = AssignedDate === todayStr;

        const isExcludedStatus =
          t.status === "completed" ||
          t.status === "closed" ||
          t.status === "cancelled";

        if (!isCreatedToday || isExcludedStatus) {
          return false;
        }
      }

      if (dashboardFilter === "pending-task") {
        const AssignedDate = t.assigned_at?.slice(0, 10);

        const isCreatedBeforeToday = !!AssignedDate && AssignedDate < todayStr;
        const isExcludedStatus =
          t.status === "completed" || t.status === "closed";

        if (!isCreatedBeforeToday || isExcludedStatus) {
          return false;
        }
      }

      // Search
      if (
        q &&
        !(
          t.ticket_code.toLowerCase().includes(q) ||
          t.complaint.toLowerCase().includes(q) ||
          (t.customer?.customer_name?.toLowerCase().includes(q) ?? false) ||
          (t.product?.serial_number?.toLowerCase().includes(q) ?? false)
        )
      ) {
        return false;
      }

      // Status filter
      if (statusFilter && t.status !== statusFilter) {
        return false;
      }
      // Waiting status filter
      if (waitingStatusFilter) {
        if (t.status !== "waiting") {
          return false;
        }

        if (t.waiting_status !== waitingStatusFilter) {
          return false;
        }
      }

      return true;
    });
  }, [tickets, search, dashboardFilter, statusFilter, waitingStatusFilter]);

  const applyStatus = (s: TicketStatus | "") => {
    setStatusFilter(s);
    const next = new URLSearchParams(params);
    if (s) next.set("status", s);
    else next.delete("status");
    setParams(next, { replace: true });
  };

  return (
    <AppShell role="engineer">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          My Tickets
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          All service tickets assigned to you.
        </p>
      </div>

      <Card className="mb-4">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by ticket ID, customer, or serial…"
              className="pl-9"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => applyStatus(e.target.value as TicketStatus | "")}
            className="sm:w-44"
          >
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s[0].toUpperCase() + s.slice(1)}
              </option>
            ))}
          </Select>
        </div>
      </Card>

      <Card>
        {loading ? (
          <LoadingScreen label="Loading your tickets…" />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-6 w-6" />}
            title="No tickets"
            description={
              search || statusFilter
                ? "Try adjusting your search or filter."
                : "No tickets are assigned to you yet."
            }
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((t) => (
              <Link
                key={t.id}
                to={`/engineer/tickets/${t.id}`}
                className="flex items-center justify-between px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.ticket_code}
                    </span>
                    <StatusBadge status={t.status} />
                    <PriorityBadge priority={t.priority} />
                    {t.status === "waiting" &&
                      (t.waiting_status ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-cyan-200 bg-cyan-50 px-2 py-1 text-xs font-medium text-cyan-700 dark:border-cyan-800 dark:bg-cyan-950/30 dark:text-cyan-300">
                          <span className="h-1.5 w-1.5 rounded-full bg-cyan-500" />
                          {t.waiting_status === "ready_to_dispatch"
                            ? "Ready to dispatch"
                            : t.waiting_status === "spares_ready"
                              ? "Spares ready"
                              : t.waiting_status}
                        </span>
                      ) : t.waiting_reasons ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-violet-200 bg-violet-50 px-2 py-1 text-xs font-medium text-violet-700 dark:border-violet-800 dark:bg-violet-950/30 dark:text-violet-300">
                          <span className="h-1.5 w-1.5 rounded-full bg-slate-400" />
                          {t.waiting_reasons === "customer_approval"
                            ? "Customer Approval"
                            : t.waiting_reasons === "intero_office"
                              ? "INTERO OFFICE"
                              : t.waiting_reasons === "waiting_for_spares"
                                ? "Waiting for Spares"
                                : t.waiting_reasons}
                        </span>
                      ) : null)}
                  </div>

                  <p className="mt-1 truncate text-sm text-slate-600 dark:text-slate-300">
                    {t.complaint}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {t.customer?.customer_name} · {t.product?.product_name} ·{" "}
                    {formatDateTime(t.created_date)}
                  </p>

                  {t.preferred_visit_date && (
                    <p className="mt-1 text-xs font-medium text-teal-600 dark:text-teal-400">
                      Preferred visit: {t.preferred_visit_date}
                    </p>
                  )}
                </div>
                <ChevronRight className="ml-3 h-5 w-5 shrink-0 text-slate-300 dark:text-slate-600" />
              </Link>
            ))}
          </div>
        )}
      </Card>
    </AppShell>
  );
}
