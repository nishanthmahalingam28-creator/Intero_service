import { useEffect, useMemo, useRef, useState } from "react";


import { useSearchParams, Link, useNavigate } from "react-router-dom";
import {
  ClipboardList,
  Search,
  Plus,
  Filter,
  ChevronRight,
  Download,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Input";
import { StatusBadge, PriorityBadge } from "@/components/ui/Badge";
import { EmptyState, LoadingScreen, Modal } from "@/components/ui/Feedback";
import { useToast } from "@/hooks/useToast";
import { useAuth } from "@/contexts/AuthContext";
import {
  listTickets,
  createTicket,
  assignEngineer,
  updateWaitingStatus,
  type TicketFilters,
  type WaitingStatus,
} from "@/services/ticketService";
import {
  listCustomers,
  findCustomerByMobile,
  
  listProductsForCustomer,
} from "@/services/customerService";
import { listEngineersWithStats } from "@/services/engineerService";
import { listZones, type ZoneOption } from "@/services/zoneService";
import { formatDateTime, formatDate } from "@/utils/format";
import { exportTicketsToExcel } from "@/utils/exportTickets";
import type {
  TicketStatus,
  TicketWithRelations,
  Customer,
  Product,
  Priority,
  Profile,
} from "@/types";
import { useRealtime } from "@/contexts/RealtimeProvider";

const STATUS_OPTIONS: TicketStatus[] = [
  "active",
  "intermediate",
  "waiting",
  "completed",
  "closed",
  "cancelled",
];
const WAITING_REASON_OPTIONS = [
  { value: "customer_approval", label: "Customer Approval" },
  { value: "intero_office", label: "INTERO OFFICE" },
  { value: "waiting_for_spares", label: "Waiting for Spares" },
];
const CATEGORIES = [
  "Cooling",
  "Electronics",
  "Mechanical",
  "Calibration",
  "Software",
  "General",
];
const WAITING_STATUS_LABELS: Record<string, string> = {
  ready_to_dispatch: "Ready to dispatch",
  spares_ready: "Spares ready",
  customer_approved: "Customer approved",
};
const WAITING_REASON_LABELS: Record<string, string> = {
  customer_approval: "Customer Approval",
  intero_office: "INTERO OFFICE",
  waiting_for_spares: "Waiting for Spares",
};
// const getAllowedWaitingStatus = (
//   ticket: TicketWithRelations
// ): WaitingStatus | null => {
//   if (ticket.waiting_status) {
//     return ticket.waiting_status as WaitingStatus;
//   }

//   for (const reason of ticket.waiting_reasons ?? []) {
//     const mapped = WAITING_REASON_TO_STATUS[reason];
//     if (mapped) return mapped;
//   }

//   return null;
// };
const WAITING_REASON_STYLES: Record<string, string> = {
  customer_approval:
    "bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/30 dark:text-blue-300 dark:border-blue-800",

  intero_office:
    "bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/30 dark:text-purple-300 dark:border-purple-800",

  waiting_for_spares:
    "bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/30 dark:text-orange-300 dark:border-orange-800",
};
export default function AdminTickets() {
  const { toast } = useToast();
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const dashboardFilter = params.get("dashboardFilter");

  const [tickets, setTickets] = useState<TicketWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<TicketStatus | "">(
    (params.get("status") as TicketStatus) || "",
  );
  const [stateFilter, setStateFilter] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [zoneFilter, setZoneFilter] = useState("");
  const [zones, setZones] = useState<ZoneOption[]>([]);
  const [engineerFilter, setEngineerFilter] = useState(
    params.get("engineer") || "",
  );
  const [waitingReasonFilter, setWaitingReasonFilter] = useState("");
  const [waitingStatusFilter, setWaitingStatusFilter] = useState(
    params.get("waitingStatus") ?? "",
  );
  const [createdDateFilter, setCreatedDateFilter] = useState("");
  const [paymentFilter, setPaymentFilter] = useState<
    "paid" | "not_paid" | ""
  >();
  const clearFilters = () => {
    applyStatus("");
    setStateFilter("");
    setDistrictFilter("");
    setZoneFilter("");
    setEngineerFilter("");
    setWaitingReasonFilter("");
    setWaitingStatusFilter("");
    setCreatedDateFilter("");
    setSearch("");
    setPaymentFilter("");
    const next = new URLSearchParams(params);
    next.delete("dashboardFilter");
    setParams(next, { replace: true });
  };
  //const [engineers, setEngineers] = useState<{ profile: { id: string; name: string } }[]>([]);
  const [engineers, setEngineers] = useState<
    {
      profile: Profile;
      active: number;
      waiting: number;
      intermediate: number;
    }[]
  >([]);
  // Generate ticket modal state
  const [genOpen, setGenOpen] = useState(false);
  const [genMobile, setGenMobile] = useState("");
  const genSearchRef = useRef<HTMLDivElement>(null);

  const [, setSuggestionPosition] = useState({
    top: 0,
    left: 0,
    width: 0,
  });
  const [customerSuggestions, setCustomerSuggestions] = useState<Customer[]>(
    [],
  );
  const [allCustomers, setAllCustomers] = useState<Customer[]>([]);
  const [genCustomer, setGenCustomer] = useState<Customer | null>(null);
  const [genProducts, setGenProducts] = useState<Product[]>([]);
  const [genProductId, setGenProductId] = useState("");
  const [genComplaint, setGenComplaint] = useState("");
  const [genComplaintCat, setComplaintCat] = useState("");
  const [genPreferredVisitDate, setGenPreferredVisitDate] = useState("");
  const [genPriority, setGenPriority] = useState<Priority>("medium");
  const [genEngineerId, setGenEngineerId] = useState("");
  const [genSearching, setGenSearching] = useState(false);
  const [genSaving, setGenSaving] = useState(false);
  const [editingTicket, setEditingTicket] =
    useState<TicketWithRelations | null>(null);

  

  const [waitingUpdating, setWaitingUpdating] = useState(false);

  const { refreshKey } = useRealtime();

  useEffect(() => {
    (async () => {
      try {
        const list = await listEngineersWithStats(
          profile?.warehouse_id ?? undefined,
        );
        setEngineers(list);
      } catch {
        // non-fatal
      }
    })();
  }, [profile?.warehouse_id, refreshKey]);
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
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, engineerFilter, waitingStatusFilter]);

  const refresh = async () => {
    setLoading(true);
    try {
      const filters: TicketFilters = {};
      if (statusFilter) filters.status = statusFilter;
      if (engineerFilter) filters.engineerId = engineerFilter;
      const list = await listTickets(filters);
      setTickets(list);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const value = genMobile.trim().toLowerCase();

    if (!value || genCustomer) {
      setCustomerSuggestions([]);
      return;
    }

    const matches = allCustomers
      .filter((customer) => {
        const name = customer.customer_name?.toLowerCase() ?? "";
        const mobile = customer.mobile?.toLowerCase() ?? "";

        return name.includes(value) || mobile.includes(value);
      })
      .slice(0, 8);

    setCustomerSuggestions(matches);
  }, [genMobile, allCustomers, genCustomer]);

  useEffect(() => {
    if (
      customerSuggestions.length === 0 ||
      genCustomer ||
      !genSearchRef.current
    ) {
      return;
    }

    const updateSuggestionPosition = () => {
      if (!genSearchRef.current) return;

      const rect = genSearchRef.current.getBoundingClientRect();

      setSuggestionPosition({
        top: rect.bottom + 4,
        left: rect.left,
        width: rect.width,
      });
    };

    updateSuggestionPosition();

    window.addEventListener("resize", updateSuggestionPosition);
    window.addEventListener("scroll", updateSuggestionPosition, true);

    return () => {
      window.removeEventListener("resize", updateSuggestionPosition);
      window.removeEventListener("scroll", updateSuggestionPosition, true);
    };
  }, [customerSuggestions.length, genCustomer]);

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
        // -----------------------------
        // Dashboard task filter
        // -----------------------------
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
        // -----------------------------
        // Search
        // -----------------------------
        if (
          q &&
          !(
            t.ticket_code.toLowerCase().includes(q) ||
            t.complaint.toLowerCase().includes(q) ||
            (t.customer?.customer_name?.toLowerCase().includes(q) ?? false) ||
            (t.customer?.mobile?.toLowerCase().includes(q) ?? false) ||
            (t.product?.serial_number?.toLowerCase().includes(q) ?? false)
          )
        ) {
          return false;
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
        // Zone filter
        // -----------------------------
        if (zoneFilter) {
          if (t.zone !== zoneFilter) {
            return false;
          }
        }

        // -----------------------------
        // Waiting status / reason filter
        // -----------------------------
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
        // Created date filter
        // -----------------------------
        if (createdDateFilter) {
          const ticketCreatedDate = new Date(t.created_date);

          const selectedDate = new Date(`${createdDateFilter}T00:00:00`);

          const nextDate = new Date(`${createdDateFilter}T23:59:59.999`);

          if (
            ticketCreatedDate < selectedDate ||
            ticketCreatedDate > nextDate
          ) {
            return false;
          }
        }

        return true;
      })
      .sort(
        (a, b) =>
          new Date(a.created_date).getTime() -
          new Date(b.created_date).getTime(),
      );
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

  const applyStatus = (s: TicketStatus | "") => {
    setStatusFilter(s);
    const next = new URLSearchParams(params);
    if (s) next.set("status", s);
    else next.delete("status");
    setParams(next, { replace: true });
  };

  // ---- export (exports exactly what the table shows, i.e. with filters applied) ----
  const handleExport = () => {
    if (filtered.length === 0) {
      toast("No tickets to export.", "error");
      return;
    }
    exportTicketsToExcel(filtered, { filenamePrefix: "admin-tickets" });
    toast(`Exported ${filtered.length} ticket(s).`, "success");
  };

  // ---- generate ticket workflow ----
  const resetGen = () => {
    setEditingTicket(null);
    setGenMobile("");
    setGenCustomer(null);
    setGenProducts([]);
    setGenProductId("");
    setGenComplaint("");
    setComplaintCat("");
    setGenPriority("medium");
    setGenPreferredVisitDate("");
    setGenEngineerId("");
  };
  const openGenerateTicket = async () => {
    resetGen();

    try {
      setGenSearching(true);

      const customers = await listCustomers();

      setAllCustomers(customers);
    } catch (error) {
      toast(
        error instanceof Error ? error.message : "Failed to load customers.",
        "error",
      );
    } finally {
      setGenSearching(false);
    }

    setGenOpen(true);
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

      await refresh();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setWaitingUpdating(false);
    }
  };

  useEffect(() => {
    const value = genMobile.trim().toLowerCase();

    if (value.length < 1 || genCustomer) {
      setCustomerSuggestions([]);
      return;
    }

    const matches = allCustomers
      .filter((customer) => {
        const name = customer.customer_name?.toLowerCase() ?? "";
        const mobile = customer.mobile?.toLowerCase() ?? "";

        return name.includes(value) || mobile.includes(value);
      })
      .slice(0, 8);

    setCustomerSuggestions(matches);
  }, [genMobile, allCustomers, genCustomer]);
  const searchCustomer = async () => {
    if (!genMobile.trim()) return;
    setGenSearching(true);
    setGenCustomer(null);
    setGenProducts([]);
    setGenProductId("");
    try {
      const c = await findCustomerByMobile(genMobile.trim());
      if (!c) {
        toast("No customer found with that mobile number.", "error");
        return;
      }
      setGenCustomer(c);
      const products = await listProductsForCustomer(c.id);
      setGenProducts(products);
      if (products.length === 0)
        toast("This customer has no registered products.", "info");
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setGenSearching(false);
    }
  };

  const handleGenerate = async () => {
    if (
      !genCustomer ||
      !genProductId ||
      !genComplaintCat ||
      !genComplaint.trim()
    ) {
      toast(
        "Search a customer, select a product, and enter a complaint.",
        "error",
      );
      return;
    }
    setGenSaving(true);
    try {
      if (editingTicket) {
        await assignEngineer(editingTicket.id, genEngineerId, profile?.id);

        toast("Engineer assigned successfully.", "success");
      } else {
        const ticket = await createTicket({
          customerId: genCustomer.id,

          productId: genProductId,

          engineerId: genEngineerId || undefined,

          complaint: genComplaint.trim(),

          priority: genPriority,
          category: genComplaintCat,
          preferredVisitDate: genPreferredVisitDate || undefined,

          warehouseId: profile?.warehouse_id,

          assignedBy: profile?.id,

          createdBy: profile?.id,
        });

        toast(`Ticket ${ticket.ticket_code} generated.`, "success");
      }

      setGenOpen(false);

      resetGen();

      await refresh();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setGenSaving(false);
    }
  };

  return (
    <AppShell role="admin">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Tickets
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            View, filter, search, and generate service tickets.
          </p>
        </div>
        <div className="flex gap-2">
          

          <Button
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => navigate("/admin/customers?registerProduct=true")}
          >
            Register product
          </Button>

          <Button
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openGenerateTicket}
          >
            Generate ticket
          </Button>
        </div>
      </div>

      <Card className="mb-4">
        <div className="space-y-4 p-4">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by ticket ID, customer, mobile, serial, or complaint…"
              className="pl-9"
            />
          </div>

          {/* Filters */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {/* Status */}
            <Select
              value={statusFilter}
              onChange={(e) => applyStatus(e.target.value as TicketStatus | "")}
            >
              <option value="">All statuses</option>

              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s[0].toUpperCase() + s.slice(1)}
                </option>
              ))}
            </Select>
            {/* Zone */}
            {/* State */}
            <Select
              value={stateFilter}
              onChange={(e) => {
                setStateFilter(e.target.value);
                setDistrictFilter("");
              }}
              aria-label="Filter by state"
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
            >
              <option value="">All zones</option>

              {zones.map((zone) => (
                <option key={zone.value} value={zone.value}>
                  {zone.label}
                </option>
              ))}
            </Select>
            {/* Engineer */}
            <Select
              value={engineerFilter}
              onChange={(e) => setEngineerFilter(e.target.value)}
            >
              <option value="">All engineers</option>

              {engineers.map((e) => (
                <option key={e.profile.id} value={e.profile.id}>
                  {e.profile.name}
                </option>
              ))}
            </Select>

            {/* Waiting Reason */}
            <select
              value={waitingReasonFilter}
              onChange={(e) => setWaitingReasonFilter(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-700 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="">All waiting reasons</option>

              {WAITING_REASON_OPTIONS.map((reason) => (
                <option key={reason.value} value={reason.value}>
                  {reason.label}
                </option>
              ))}
            </select>
            {/* Updated Waiting Status */}
            <select
              value={waitingStatusFilter}
              onChange={(e) => {
                const value = e.target.value;
                setWaitingStatusFilter(value);

                const next = new URLSearchParams(params);

                if (value) {
                  next.set("waitingStatus", value);
                  next.set("status", "waiting");
                  setStatusFilter("waiting");
                } else {
                  next.delete("waitingStatus");
                }

                setParams(next, { replace: true });
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm text-slate-700 outline-none focus:border-teal-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <option value="">All updated waiting statuses</option>
              <option value="ready_to_dispatch">Ready to dispatch</option>
              <option value="spares_ready">Spares ready</option>
              <option value="customer_approved">Customer approved</option>
            </select>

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

                        {/* From Date — third row, column 1 */}
            <Input
              type="date"
              value={createdDateFilter}
              onChange={(e) => setCreatedDateFilter(e.target.value)}
              aria-label="Ticket created date"
            />

            {/* Clear filters — under All waiting reasons */}
            <div className="flex items-center">
              {(statusFilter ||
                stateFilter ||
                districtFilter ||
                zoneFilter ||
                engineerFilter ||
                waitingReasonFilter ||
                waitingStatusFilter ||
                createdDateFilter ||
                paymentFilter ||
                search ||
                dashboardFilter) && (
                <Button
                  variant="outline"
                  size="md"
                  onClick={clearFilters}
                >
                  Clear filters
                </Button>
              )}
            </div>

            {/* Empty third column to keep Export under Payment Status */}
            <div />

            {/* Export — under All payment statuses */}
            <Button
              fullWidth
              size="md"
              variant="outline"
              leftIcon={<Download className="h-4 w-4" />}
              onClick={handleExport}
              disabled={loading || filtered.length === 0}
            >
              Export ({filtered.length})
            </Button>

          </div>


          {/* Filter information / reset */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Filter className="h-4 w-4" />
              {dashboardFilter === "today" && <span>Today Task</span>}

              {dashboardFilter === "pending-task" && <span>Pending Task</span>}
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
              {waitingStatusFilter && (
                <span>
                  Updated status:{" "}
                  {WAITING_STATUS_LABELS[waitingStatusFilter] ??
                    waitingStatusFilter}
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


          </div>
        </div>
      </Card>

      <Card>
        {loading ? (
          <LoadingScreen label="Loading tickets…" />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-6 w-6" />}
            title="No tickets found"
            description={
              search ||
              statusFilter ||
              engineerFilter ||
              waitingReasonFilter.length > 0 ||
              createdDateFilter
                ? "Try adjusting your search or filters."
                : "Generate your first service ticket to get started."
            }
            action={
              !search &&
              !statusFilter &&
              !engineerFilter &&
              waitingReasonFilter.length === 0 &&
              !createdDateFilter ? (
                <Button
                  onClick={openGenerateTicket}
                  leftIcon={<Plus className="h-4 w-4" />}
                >
                  Generate ticket
                </Button>
              ) : undefined
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1250px] table-fixed text-sm">
              <colgroup>
                <col className="w-[125px]" /> {/* Ticket */}
                <col className="w-[180px]" /> {/* Customer */}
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

                              <span
                                className={`inline-flex whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[11px] font-medium ${
                                  t.waiting_status === "ready_to_dispatch"
                                    ? "border-cyan-200 bg-cyan-50 text-cyan-700 dark:border-cyan-800 dark:bg-cyan-950/30 dark:text-cyan-300"
                                    : t.waiting_status === "spares_ready"
                                      ? "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-300"
                                      : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                }`}
                              >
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
                        {t.status === "active" && !t.engineer_id && (
                          <Link
                            to={`/admin/tickets/${t.id}?action=update`}
                            className="inline-flex items-center justify-center rounded-md border border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-medium text-amber-600 hover:bg-amber-100 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-400"
                          >
                            Update
                          </Link>
                        )}
                        <Link
                          to={`/admin/tickets/${t.id}`}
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

      {/* Generate ticket modal */}
      <Modal
        open={genOpen}
        onClose={() => {
          setGenOpen(false);
          resetGen();
        }}
        title={editingTicket ? "Assign Engineer" : "Generate Service Ticket"}
        size="lg"
        footer={
          <>
            <Button
              onClick={() => navigate("/admin/customers?registerProduct=true")}
            >
              Register product
            </Button>
            <Button variant="outline" onClick={() => setGenOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleGenerate}
              loading={genSaving}
              disabled={
                !genCustomer ||
                !genProductId ||
                !genComplaintCat ||
                !genComplaint.trim()
              }
            >
              {editingTicket ? "Update Ticket" : "Generate Ticket"}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div className="relative">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Step 1 — Find customer
            </p>

            <div className="flex gap-2">
              {/* Customer search input */}
              <div ref={genSearchRef} className="flex-1">
                <Input
                  value={genMobile}
                  onChange={(e) => {
                    setGenMobile(e.target.value);

                    // Clear previous selected customer
                    setGenCustomer(null);
                    setGenProducts([]);
                    setGenProductId("");
                  }}
                  placeholder="Search customer by name or mobile"
                  disabled={editingTicket !== null}
                />
              </div>
              {customerSuggestions.length > 0 && !genCustomer && (
                <div className="absolute left-0 right-[110px] top-full z-[9999] mt-1 rounded-lg border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                  {customerSuggestions.map((customer) => (
                    <button
                      key={customer.id}
                      type="button"
                      className="flex w-full items-center justify-between gap-4 border-b border-slate-100 px-4 py-2.5 text-left last:border-b-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
                      onClick={async () => {
                        setGenCustomer(customer);
                        setGenMobile(customer.mobile ?? "");
                        setCustomerSuggestions([]);
                        setGenProductId("");
                        setGenProducts([]);

                        try {
                          setGenSearching(true);

                          const products = await listProductsForCustomer(
                            customer.id,
                          );

                          setGenProducts(products);

                          if (products.length === 0) {
                            toast(
                              "This customer has no registered products.",
                              "info",
                            );
                          }
                        } catch (error) {
                          toast(
                            error instanceof Error
                              ? error.message
                              : "Failed to load customer products.",
                            "error",
                          );
                        } finally {
                          setGenSearching(false);
                        }
                      }}
                    >
                      <span className="font-medium text-slate-800 dark:text-slate-100">
                        {customer.customer_name}
                      </span>

                      <span className="shrink-0 text-sm text-slate-500 dark:text-slate-400">
                        {customer.mobile}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <Button
                variant="outline"
                onClick={searchCustomer}
                disabled={editingTicket !== null}
                loading={genSearching}
                leftIcon={<Search className="h-4 w-4" />}
              >
                Search
              </Button>
            </div>
          </div>

          {genCustomer && (
            <>
              <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {genCustomer.customer_name}
                </p>
                <p className="text-xs text-slate-400">
                  {genCustomer.customer_code} · {genCustomer.mobile}
                </p>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Step 2 — Select product
                </p>
                {genProducts.length === 0 ? (
                  <p className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                    This customer has no registered products.
                  </p>
                ) : (
                  <Select
                    value={genProductId}
                    disabled={editingTicket !== null}
                    onChange={(e) => setGenProductId(e.target.value)}
                  >
                    <option value="">Select a product…</option>
                    {genProducts.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.product_name} — {p.model ?? "N/A"} (
                        {p.serial_number ?? "no serial"})
                      </option>
                    ))}
                  </Select>
                )}
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Step 3 — Complaint & priority
                </p>
                <div className="space-y-3">
                  <Field label="Complaint category" required>
                    <Select
                      value={genComplaintCat}
                      disabled={editingTicket !== null}
                      onChange={(e) => setComplaintCat(e.target.value)}
                    >
                      <option value="">Select category…</option>
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Input
                    value={genComplaint}
                    disabled={editingTicket !== null}
                    onChange={(e) => setGenComplaint(e.target.value)}
                    placeholder="Describe the complaint…"
                  />
                  <Select
                    value={genPriority}
                    disabled={editingTicket !== null}
                    onChange={(e) => setGenPriority(e.target.value as Priority)}
                  >
                    <option value="low">Low priority</option>
                    <option value="medium">Medium priority</option>
                    <option value="high">High priority</option>
                  </Select>
                  <Field
                    label="Preferred visit date"
                    hint="When would you like the engineer to visit?"
                  >
                    <Input
                      type="date"
                      value={genPreferredVisitDate}
                      disabled={editingTicket !== null}
                      onChange={(e) => setGenPreferredVisitDate(e.target.value)}
                      min={new Date().toISOString().split("T")[0]}
                    />
                  </Field>
                </div>
              </div>

              {/* <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">Step 4 — Assign engineer (optional)</p>
                <Select value={genEngineerId} onChange={(e) => setGenEngineerId(e.target.value)}>
                  <option value="">Leave unassigned</option>

                  {engineers.map((e) => (
                    <option key={e.profile.id} value={e.profile.id}>
                      {e.profile.name} — Active: {e.active} · Intermediate: {e.intermediate} · Waiting: {e.waiting}
                    </option>
                  ))}
                </Select>
              </div> */}
            </>
          )}
        </div>
      </Modal>
    </AppShell>
  );
}