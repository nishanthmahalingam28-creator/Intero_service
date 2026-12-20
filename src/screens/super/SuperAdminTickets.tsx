import { useEffect, useMemo, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  ClipboardList,
  Search,
  Building2,
  ChevronRight,
  Download,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";
import { StatusBadge, PriorityBadge } from "@/components/ui/Badge";
import { EmptyState, LoadingScreen } from "@/components/ui/Feedback";
import { Button } from "@/components/ui/Button";
import { useToast } from "@/hooks/useToast";
import {
  listTickets,
  updateWaitingStatus,
  type TicketFilters,
  type WaitingStatus,
} from "@/services/ticketService";
import { listWarehouses } from "@/services/warehouseService";
import { listZones, type ZoneOption } from "@/services/zoneService";
import { formatDateTime, formatDate } from "@/utils/format";
import { exportTicketsToExcel } from "@/utils/exportTickets";
import type { TicketStatus, TicketWithRelations, Warehouse } from "@/types";

const STATUS_OPTIONS: TicketStatus[] = [
  "active",
  "intermediate",
  "waiting",
  "completed",
  "closed",
  "cancelled",
];

const WAITING_REASON_OPTIONS = [
  {
    value: "customer_approval",
    label: "Customer Approval",
  },
  {
    value: "intero_office",
    label: "INTERO OFFICE",
  },
  {
    value: "waiting_for_spares",
    label: "Waiting for Spares",
  },
];

const WAITING_REASON_LABELS: Record<string, string> = {
  customer_approval: "Customer Approval",
  intero_office: "INTERO OFFICE",
  waiting_for_spares: "Waiting for Spares",
  customer_approved: "Customer approved",
};

const WAITING_REASON_STYLES: Record<string, string> = {
  customer_approval:
    "border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/30 dark:text-blue-300",

  intero_office:
    "border-purple-200 bg-purple-50 text-purple-700 dark:border-purple-800 dark:bg-purple-950/30 dark:text-purple-300",

  waiting_for_spares:
    "border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-800 dark:bg-orange-950/30 dark:text-orange-300",
};
const WAITING_STATUS_LABELS: Record<string, string> = {
  ready_to_dispatch: "Ready to dispatch",
  spares_ready: "Spares ready",
  customer_approved: "Customer approved",
};

export default function SuperAdminTickets() {
  const [params] = useSearchParams();
  const dashboardFilter = params.get("dashboardFilter");
  const { toast } = useToast();
  const [tickets, setTickets] = useState<TicketWithRelations[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  const [statusFilter, setStatusFilter] = useState<TicketStatus | "">(
    (params.get("status") as TicketStatus) || "",
  );
  const [stateFilter, setStateFilter] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [zoneFilter, setZoneFilter] = useState("");
  const [engineerFilter] = useState(params.get("engineer") || "");
  const [whFilter, setWhFilter] = useState("");
  const [zones, setZones] = useState<ZoneOption[]>([]);

  const [waitingReasonFilter, setWaitingReasonFilter] = useState("");
  const [waitingStatusFilter, setWaitingStatusFilter] = useState(
    params.get("waitingStatus") ?? "",
  );
  const [createdDateFilter, setCreatedDateFilter] = useState("");

  const [paymentFilter, setPaymentFilter] = useState<"paid" | "not_paid" | "">(
    "",
  );
  

  const [waitingUpdating, setWaitingUpdating] = useState(false);
    useEffect(() => {
    (async () => {
      try {
        setWarehouses(await listWarehouses());
      } catch {
        /* non-fatal */
      }
    })();
  }, []);

  useEffect(() => {
    let cancelled = false;

    const loadZones = async () => {
      try {
        const data = await listZones();

        if (!cancelled) {
          setZones(data);
        }
      } catch (error) {
        if (!cancelled) {
          toast((error as Error).message, "error");
        }
      }
    };

    void loadZones();

    return () => {
      cancelled = true;
    };
  }, [toast]);

  useEffect(() => {
    (async () => {
      setLoading(true);

      try {
        const filters: TicketFilters = {};

        if (statusFilter) {
          filters.status = statusFilter;
        }
        if (engineerFilter) {
          filters.engineerId = engineerFilter;
        }
        if (whFilter) {
          filters.warehouseId = whFilter;
        }

        const list = await listTickets(filters);

        setTickets(list);
      } finally {
        setLoading(false);
      }
    })();
  }, [statusFilter, engineerFilter, whFilter]);

  const stateOptions = useMemo(() => {
    const values = [
      stateFilter,
      ...tickets.map((t) => t.customer?.state?.trim() ?? ""),
    ];

    return Array.from(new Set(values.filter(Boolean))).sort(
      (a, b) => a.localeCompare(b),
    );
  }, [tickets, stateFilter]);

  const districtOptions = useMemo(() => {
    const matchingTickets = stateFilter
      ? tickets.filter(
          (t) => t.customer?.state?.trim() === stateFilter,
        )
      : tickets;

    const values = [
      districtFilter,
      ...matchingTickets.map(
        (t) => t.customer?.district?.trim() ?? "",
      ),
    ];

    return Array.from(new Set(values.filter(Boolean))).sort(
      (a, b) => a.localeCompare(b),
    );
  }, [tickets, stateFilter, districtFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();

    return tickets
      .filter((t) => {
        // Dashboard filter: Today's Task
        // if (dashboardFilter === "today") {
        //   const todayStr = `${new Date().getFullYear()}-${String(
        //     new Date().getMonth() + 1,
        //   ).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`;

        //   const createdToday = t.created_date?.slice(0, 10) === todayStr;

        //   const allowedTodayStatus =
        //     t.status === "active" ||
        //     t.status === "intermediate" ||
        //     t.status === "waiting";

        //   if (!createdToday || !allowedTodayStatus) {
        //     return false;
        //   }
        // }
        // -----------------------------
        // Zone filter
        // -----------------------------
        if (zoneFilter) {
          if (t.zone !== zoneFilter) {
            return false;
          }
        }


        
        // -----------------------------
        // State filter
        // -----------------------------
        if (stateFilter) {
          if (t.customer?.state?.trim() !== stateFilter) {
            return false;
          }
        }

        // -----------------------------
        // District filter
        // -----------------------------
        if (districtFilter) {
          if (t.customer?.district?.trim() !== districtFilter) {
            return false;
          }
        }

        // -----------------------------
        // Search
        // -----------------------------
        if (
          q &&
          !(
            t.ticket_code.toLowerCase().includes(q) ||
            (t.customer?.customer_name?.toLowerCase().includes(q) ?? false) ||
            (t.customer?.mobile?.toLowerCase().includes(q) ?? false) ||
            (t.product?.serial_number?.toLowerCase().includes(q) ?? false) ||
            (t.complaint?.toLowerCase().includes(q) ?? false)
          )
        ) {
          return false;
        }
        // Dashboard card filters
        if (dashboardFilter === "today" || dashboardFilter === "pending-task") {
          const now = new Date();

          const todayStr = `${now.getFullYear()}-${String(
            now.getMonth() + 1,
          ).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

          if (!t.assigned_at) {
            return false;
          }

          const assignedDate = new Date(t.assigned_at);

          const assignedDateStr = `${assignedDate.getFullYear()}-${String(
            assignedDate.getMonth() + 1,
          ).padStart(2, "0")}-${String(assignedDate.getDate()).padStart(
            2,
            "0",
          )}`;

          const activeTask =
            t.status === "active" ||
            t.status === "intermediate" ||
            t.status === "waiting";

          if (!activeTask) {
            return false;
          }

          if (dashboardFilter === "today" && assignedDateStr !== todayStr) {
            return false;
          }

          if (
            dashboardFilter === "pending-task" &&
            assignedDateStr >= todayStr
          ) {
            return false;
          }
        }
        if (dashboardFilter === "engineer-not-assigned") {
          if (t.assigned_at !== null) {
            return false;
          }

          if (
            t.status === "completed" ||
            t.status === "closed" ||
            t.status === "cancelled"
          ) {
            return false;
          }
        }

        // Waiting status
        if (waitingStatusFilter) {
          if (t.status !== "waiting") {
            return false;
          }

          if (t.waiting_status !== waitingStatusFilter) {
            return false;
          }
        }
        if (waitingReasonFilter) {
          if (t.status !== "waiting") {
            return false;
          }

          if (t.waiting_status) {
            return false;
          }

          if (t.waiting_reasons !== waitingReasonFilter) {
            return false;
          }
        }
        // -----------------------------
        // Payment status filter
        // -----------------------------
        if (paymentFilter) {
          if (t.payment_status !== paymentFilter) {
            return false;
          }
        }
        // -----------------------------
        // Created date
        // -----------------------------
        if (createdDateFilter) {
          const ticketCreatedDate = new Date(t.created_date);

          const startOfDay = new Date(`${createdDateFilter}T00:00:00`);

          const endOfDay = new Date(`${createdDateFilter}T23:59:59.999`);

          if (ticketCreatedDate < startOfDay || ticketCreatedDate > endOfDay) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        const dateA = new Date(a.assigned_at ?? a.created_date).getTime();
        const dateB = new Date(b.assigned_at ?? b.created_date).getTime();

        return dateB - dateA;
      });
  }, [
    tickets,
    search,
    stateFilter,
    districtFilter,
    zoneFilter,
    waitingReasonFilter,
    waitingStatusFilter,
    createdDateFilter,
    paymentFilter,
    dashboardFilter,
  ]);
  const getWarehouseName = (warehouseId: string | null) => {
    if (!warehouseId) return "—";

    const warehouse = warehouses.find((w) => w.id === warehouseId);

    return warehouse ? warehouse.name : "—";
  };

  // ---- export (exports exactly what the table shows, i.e. with filters applied) ----
  const handleExport = () => {
    if (filtered.length === 0) {
      toast("No tickets to export.", "error");
      return;
    }
    exportTicketsToExcel(filtered, {
      filenamePrefix: "all-tickets",
      getWarehouseName,
    });
    toast(`Exported ${filtered.length} ticket(s).`, "success");
  };
  
  const handleWaitingUpdateDirect = async (ticket: TicketWithRelations) => {
    let nextStatus: WaitingStatus | null = null;

    if (ticket.waiting_reasons === "intero_office") {
    nextStatus = "ready_to_dispatch";
  } else if (ticket.waiting_reasons === "waiting_for_spares") {
    nextStatus = "spares_ready";
  } else if (ticket.waiting_reasons === "customer_approval") {
    nextStatus = "customer_approved";
  }

    if (!nextStatus) return;

    setWaitingUpdating(true);

    try {
      await updateWaitingStatus(ticket.id, nextStatus);

      toast(
        nextStatus === "ready_to_dispatch"
          ? "Waiting status updated to Ready to dispatch."
          : nextStatus === "spares_ready"
            ? "Waiting status updated to Spares ready."
            : "Waiting status updated to Customer approved.",
        "success",
      );

      const list = await listTickets({
        status: statusFilter || undefined,
        engineerId: engineerFilter || undefined,
        warehouseId: whFilter || undefined,
      });

      setTickets(list);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setWaitingUpdating(false);
    }
  };
  
  return (
    <AppShell role="super_admin">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            All Tickets
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            View and search tickets across all branches.
          </p>
        </div>

        
      </div>

      <Card className="mb-4">
        <div className="flex flex-col gap-4 p-4">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by ticket, customer, mobile, serial, or complaint…"
              className="pl-9"
            />
          </div>

          {/* Filters */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {/* Status */}
            <Select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as TicketStatus | "")
              }
              className="w-44"
            >
              <option value="">All statuses</option>

              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s[0].toUpperCase() + s.slice(1)}
                </option>
              ))}
            </Select>
            {/* State */}
            <Select
              value={stateFilter}
              onChange={(e) => {
                setStateFilter(e.target.value);
                setDistrictFilter("");
              }}
              aria-label="Filter by state"
              className="w-full"
            >
              <option value="">All states</option>

              {stateOptions.map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </Select>

            {/* District */}
            <Select
              value={districtFilter}
              onChange={(e) => setDistrictFilter(e.target.value)}
              aria-label="Filter by district"
              className="w-full"
            >
              <option value="">All districts</option>

              {districtOptions.map((district) => (
                <option key={district} value={district}>
                  {district}
                </option>
              ))}
            </Select>
                        {/* Zone */}
            <Select
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value)}
              className="w-44"
            >
              <option value="">All zones</option>

              {zones.map((zone) => (
                <option key={zone.value} value={zone.value}>
                  {zone.label}
                </option>
              ))}
            </Select>
            {/* Waiting Status */}
            <Select
              value={waitingStatusFilter}
              onChange={(e) => setWaitingStatusFilter(e.target.value)}
              className="w-52"
            >
              <option value="">All waiting updates</option>
              <option value="ready_to_dispatch">Ready to dispatch</option>
              <option value="spares_ready">Spares ready</option>
              <option value="customer_approved">Customer approved</option>
            </Select>

            {/* Branch */}
            <Select
              value={whFilter}
              onChange={(e) => setWhFilter(e.target.value)}
              className="w-48"
            >
              <option value="">All branches</option>

              {warehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </Select>

            {/* Waiting Reason */}
            <Select
              value={waitingReasonFilter}
              onChange={(e) => setWaitingReasonFilter(e.target.value)}
              className="w-52"
            >
              <option value="">All waiting reasons</option>

              {WAITING_REASON_OPTIONS.map((reason) => (
                <option key={reason.value} value={reason.value}>
                  {reason.label}
                </option>
              ))}
            </Select>

            {/* Payment Status */}
            <select
              value={paymentFilter}
              onChange={(e) =>
                setPaymentFilter(e.target.value as "paid" | "not_paid" | "")
              }
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-700 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="">All payment statuses</option>
              <option value="paid">Paid</option>
              <option value="not_paid">Partial/Not Paid</option>
            </select>

            {/* Created Date */}
            <Input
              type="date"
              value={createdDateFilter}
              onChange={(e) => setCreatedDateFilter(e.target.value)}
              className="w-48"
              aria-label="Ticket created date"
            />

            {/* Clear */}
            {(search ||
              statusFilter ||
              stateFilter ||
              districtFilter ||
              zoneFilter ||
              whFilter ||
              waitingReasonFilter ||
              waitingStatusFilter ||
              paymentFilter ||
              createdDateFilter) && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setStatusFilter("");
                  setStateFilter("");
                  setDistrictFilter("");
                  setZoneFilter("");
                  setWhFilter("");
                  setWaitingReasonFilter("");
                  setWaitingStatusFilter("");
                  setCreatedDateFilter("");
                  setPaymentFilter("");
                }}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Clear filters
              </button>
            )}
                        {/* Export — under All payment statuses */}
            <Button
              className="w-full xl:col-start-4"
              variant="outline"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={handleExport}
              disabled={loading || filtered.length === 0}
            >
              Export ({filtered.length})
            </Button>
          </div>


          {/* Active filter summary */}
          {(stateFilter ||
            districtFilter ||
            zoneFilter ||
            waitingReasonFilter ||
            paymentFilter ||
            createdDateFilter) && (
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 dark:text-slate-400">

              {stateFilter && <span>State: {stateFilter}</span>}

              {districtFilter && (
                <span>District: {districtFilter}</span>
              )}

              {zoneFilter && <span>Zone: {zoneFilter}</span>}
              {waitingReasonFilter && (
                <span>
                  Waiting reason:{" "}
                  {WAITING_REASON_LABELS[waitingReasonFilter] ??
                    waitingReasonFilter}
                </span>
              )}
              {paymentFilter && (
                <span>
                  Payment:{" "}
                  {paymentFilter === "paid" ? "Paid" : "Partial/Not Paid"}
                </span>
              )}
              {createdDateFilter && (
                <span>Created date: {createdDateFilter}</span>
              )}
            </div>
          )}
        </div>
      </Card>

      <Card>
        {loading ? (
          <LoadingScreen label="Loading tickets…" />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-6 w-6" />}
            title="No tickets found"
            description="Adjust your filters."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1250px] table-fixed text-sm">
              <colgroup>
                <col className="w-[125px]" /> {/* Ticket */}
                <col className="w-[180px]" /> {/* Customer */}
                <col className="w-[150px]" /> {/* Warehouse */}
                <col className="w-[120px]" /> {/* Priority */}
                <col className="w-[230px]" /> {/* Status */}
                <col className="w-[140px]" /> {/* Payment */}
                <col className="w-[150px]" /> {/* Engineer */}
                <col className="w-[110px]" /> {/* Updated */}
                <col className="w-[90px]" /> {/* Open */}
              </colgroup>
              <thead className="border-b border-slate-100 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-5 py-3 font-medium">Ticket</th>
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium">Branch</th>
                  <th className="px-5 py-3 font-medium">Priority</th>
                  <th className="w-[210px] px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Payment</th>
                  <th className="px-5 py-3 font-medium">Engineer</th>
                  <th className="px-5 py-3 font-medium">Updated</th>
                  <th className="px-5 py-3 font-medium text-right"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((t) => (
                  <tr
                    key={t.id}
                    className="text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-5 py-3 align-top">
                      <p className="whitespace-nowrap font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {t.ticket_code}
                      </p>

                      <p className="mt-1 whitespace-nowrap text-xs text-slate-400">
                        {formatDateTime(t.created_date)}
                      </p>
                    </td>
                    <td className="px-5 py-3 align-top">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {t.customer?.customer_name ?? "—"}
                      </p>
                      <p className="mt-1 whitespace-nowrap text-xs text-slate-400">
                        {t.customer?.mobile}
                      </p>
                    </td>
                    <td className="px-5 py-3 align-top">
                      <span className="inline-flex whitespace-nowrap items-center gap-1.5 text-sm">
                        <Building2 className="h-4 w-4 shrink-0 text-slate-400" />
                        {getWarehouseName(t.warehouse_id)}
                      </span>
                    </td>
                    <td className="px-5 py-3 align-top whitespace-nowrap">
                      <PriorityBadge priority={t.priority} />
                    </td>
                    <td className="w-[210px] min-w-[210px] px-5 py-3 align-top">
                      <div className="whitespace-nowrap">
                        <StatusBadge status={t.status} />
                      </div>
                      {t.status === "waiting" && (
                        <div className="mt-1.5 space-y-1">
                          {t.waiting_status ? (
                            <div className="flex items-center gap-1 whitespace-nowrap">
                              <span className="text-slate-400">•</span>

                              <span className="inline-flex whitespace-nowrap rounded-md border border-cyan-200 bg-cyan-50 px-1.5 py-0.5 text-[11px] font-medium text-cyan-700 dark:border-cyan-800 dark:bg-cyan-950/30 dark:text-cyan-300">
                                {WAITING_STATUS_LABELS[t.waiting_status] ??
                                  t.waiting_status}
                              </span>
                            </div>
                          ) : t.waiting_reasons ? (
                            <div className="flex items-center gap-1 whitespace-nowrap">
                              <span className="text-slate-400">•</span>

                              <span
                                className={`inline-flex whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${
                                  WAITING_REASON_STYLES[t.waiting_reasons] ??
                                  "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                }`}
                              >
                                {WAITING_REASON_LABELS[t.waiting_reasons] ??
                                  t.waiting_reasons}
                              </span>
                            </div>
                          ) : null}
                        </div>
                      )}
                    </td>

                    <td className="px-5 py-3 align-top">
                      {t.payment_status ? (
                        <div className="space-y-1">
                          <span
                            className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${
                              t.payment_status === "paid"
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"
                                : "bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-300"
                            }`}
                          >
                            {t.payment_status === "paid"
                              ? "Paid"
                              : "Partial/Not Paid"}
                          </span>

                          {t.amount_paid != null && (
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              ₹{Number(t.amount_paid).toLocaleString("en-IN")}
                            </p>
                          )}
                          {t.amc_status !== null && (
                            <span
                              className={`inline-flex whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium ${
                                t.amc_status === "yes"
                                  ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300"
                                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                              }`}
                            >
                              {t.amc_status === "yes" ? "Under AMC" : "AMC N/A"}
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3 align-top">
                      <span className="whitespace-nowrap">
                        {t.engineer?.name ?? (
                          <span className="text-amber-600 dark:text-amber-400">
                            Unassigned
                          </span>
                        )}
                      </span>
                    </td>
                    <td className="px-5 py-3 align-top">
                      <span className="whitespace-nowrap text-xs text-slate-400">
                        {formatDate(t.updated_date)}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-right align-top">
                      <div className="flex flex-col items-end gap-2">
                        <Link
                      to={`/super/tickets/${t.id}`}
                      className="inline-flex items-center gap-1 text-sm font-medium text-teal-600 hover:text-teal-700 dark:text-teal-400"
                    >
                      Open <ChevronRight className="h-4 w-4" />
                    </Link>

                    {t.status === "waiting" &&
                      !t.waiting_status &&
                      (t.waiting_reasons === "intero_office" ||
                        t.waiting_reasons === "waiting_for_spares" ||
                        t.waiting_reasons === "customer_approval") && (
                        <button
                          type="button"
                          onClick={() => handleWaitingUpdateDirect(t)}
                          disabled={waitingUpdating}
                          className="inline-flex items-center justify-center rounded-md border border-cyan-300 bg-cyan-50 px-3 py-1.5 text-sm font-medium text-cyan-700 hover:bg-cyan-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-cyan-700 dark:bg-cyan-950/30 dark:text-cyan-300"
                        >
                          Update
                        </button>
                      )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </AppShell>
  );
}