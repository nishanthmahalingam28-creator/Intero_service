import { useEffect, useMemo, useState } from "react";
import {
  Search,
  Wrench,
  Building2,
  Phone,
  Briefcase,
  Activity,
  Hourglass,
  CheckCircle2,
  LockKeyhole,
  Clock,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card } from "@/components/ui/Card";
import { Input, Select } from "@/components/ui/Input";
import { Badge, RoleBadge } from "@/components/ui/Badge";
import { EmptyState, LoadingScreen } from "@/components/ui/Feedback";
import {
  listEngineersWithStats,
  type EngineerStats,
} from "@/services/engineerService";
import { listWarehouses } from "@/services/warehouseService";
import { formatDate } from "@/utils/format";
import type { Warehouse } from "@/types";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";

export default function SuperAdminEngineers() {
  const [engineers, setEngineers] = useState<EngineerStats[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [whFilter, setWhFilter] = useState("");
  const [taskCounts, setTaskCounts] = useState<
    Record<string, { today: number; pending: number }>
  >({});

  useEffect(() => {
    (async () => {
      try {
        const [whs] = await Promise.all([listWarehouses()]);
        setWarehouses(whs);
      } catch {
        // non-fatal
      }
    })();
  }, []);

  useEffect(() => {
    (async () => {
      setLoading(true);

      try {
        const list = await listEngineersWithStats(whFilter || undefined);

        setEngineers(list);

        /*
         * Get unfinished tickets assigned to engineers.
         *
         * Today/Pending is based on task_assigned_date,
         * NOT created_date.
         */
        let ticketQuery = supabase
          .from("tickets")
          .select("id, engineer_id, status, assigned_at, warehouse_id")
          .eq("is_deleted", false)
          .in("status", ["active", "intermediate", "waiting"]);

        // If a warehouse is selected, restrict tickets to that warehouse.
        if (whFilter) {
          ticketQuery = ticketQuery.eq("warehouse_id", whFilter);
        }

        const { data: tickets, error: ticketError } = await ticketQuery;

        if (ticketError) throw ticketError;

        const now = new Date();

        const todayStr = `${now.getFullYear()}-${String(
          now.getMonth() + 1,
        ).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

        const counts: Record<string, { today: number; pending: number }> = {};

        // Initialize every engineer with zero counts.
        list.forEach((engineer) => {
          counts[engineer.profile.id] = {
            today: 0,
            pending: 0,
          };
        });

        (tickets ?? []).forEach((ticket) => {
          if (!ticket.engineer_id || !ticket.assigned_at) {
            return;
          }

          if (!counts[ticket.engineer_id]) {
            counts[ticket.engineer_id] = {
              today: 0,
              pending: 0,
            };
          }

          const assignedDate = ticket.assigned_at.slice(0, 10);

          // Assigned today
          if (assignedDate === todayStr) {
            counts[ticket.engineer_id].today++;
          }

          // Assigned before today
          else if (assignedDate < todayStr) {
            counts[ticket.engineer_id].pending++;
          }
        });

        setTaskCounts(counts);
      } catch {
        // non-fatal
      } finally {
        setLoading(false);
      }
    })();
  }, [whFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return engineers;
    return engineers.filter(
      (e) =>
        e.profile.name.toLowerCase().includes(q) ||
        e.profile.username.toLowerCase().includes(q) ||
        (e.profile.mobile?.toLowerCase().includes(q) ?? false),
    );
  }, [engineers, search]);

  if (loading)
    return (
      <AppShell role="super_admin">
        <LoadingScreen label="Loading engineers…" />
      </AppShell>
    );

  return (
    <AppShell role="super_admin">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          All Engineers
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          View engineers across all branches.
        </p>
      </div>

      <Card className="mb-4">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search engineers…"
              className="pl-9"
            />
          </div>
          <Select
            value={whFilter}
            onChange={(e) => setWhFilter(e.target.value)}
            className="sm:w-56"
          >
            <option value="">All branches</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.code})
              </option>
            ))}
          </Select>
        </div>
      </Card>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Wrench className="h-6 w-6" />}
            title="No engineers found"
            description="Adjust your search or filters."
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((e) => (
            <Card key={e.profile.id} className="overflow-hidden">
              <div className="p-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-indigo-100 text-base font-semibold text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300">
                      {e.profile.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-slate-100">
                        {e.profile.name}
                      </p>
                      <p className="text-xs text-slate-400">
                        {e.profile.username}
                      </p>
                    </div>
                  </div>
                  <RoleBadge role={e.profile.role} />
                </div>

                <div className="mt-4 space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
                  <p className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-slate-400" />
                    {e.profile.mobile ?? "—"}
                  </p>
                  <p className="flex items-center gap-2">
                    <Briefcase className="h-4 w-4 text-slate-400" />
                    {e.profile.designation ?? "—"}
                  </p>
                  <p className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-slate-400" />
                    {e.profile.warehouse?.name ?? "—"}
                  </p>
                </div>

                <div className="mt-4 grid grid-cols-4 gap-2">
                  {/* Today Task */}
                  <Link
                    to={`/super/tickets?engineer=${e.profile.id}&dashboardFilter=today`}
                    className="rounded-xl bg-sky-50 p-2 text-center transition hover:scale-[1.02] hover:bg-sky-100 dark:bg-sky-950/40 dark:hover:bg-sky-950/70"
                  >
                    <Activity className="mx-auto h-4 w-4 text-sky-600 dark:text-sky-400" />

                    <p className="mt-1 text-base font-bold text-sky-700 dark:text-sky-300">
                      {taskCounts[e.profile.id]?.today ?? 0}
                    </p>

                    <p className="text-[10px] text-sky-600/70 dark:text-sky-400/70">
                      Today Task
                    </p>
                  </Link>

                  {/* Pending Task */}
                  <Link
                    to={`/super/tickets?engineer=${e.profile.id}&dashboardFilter=pending-task`}
                    className="rounded-xl bg-yellow-50 p-2 text-center transition hover:scale-[1.02] hover:bg-yellow-100 dark:bg-yellow-950/40 dark:hover:bg-yellow-950/70"
                  >
                    <Hourglass className="mx-auto h-4 w-4 text-yellow-600 dark:text-yellow-400" />

                    <p className="mt-1 text-base font-bold text-yellow-700 dark:text-yellow-300">
                      {taskCounts[e.profile.id]?.pending ?? 0}
                    </p>

                    <p className="text-[10px] text-yellow-600/70 dark:text-yellow-400/70">
                      Pending Task
                    </p>
                  </Link>
                  {/* Active */}
                  <Link
                    to={`/super/tickets?engineer=${e.profile.id}&status=active`}
                    className="rounded-xl bg-emerald-50 p-2 text-center transition hover:scale-[1.02] hover:bg-emerald-100 dark:bg-emerald-950/40 dark:hover:bg-emerald-950/70"
                  >
                    <Activity className="mx-auto h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                    <p className="mt-1 text-base font-bold text-emerald-700 dark:text-emerald-300">
                      {e.active}
                    </p>
                    <p className="text-[10px] text-emerald-600/70 dark:text-emerald-400/70">
                      Active
                    </p>
                  </Link>

                  {/* In Progress */}
                  <Link
                    to={`/super/tickets?engineer=${e.profile.id}&status=intermediate`}
                    className="rounded-xl bg-blue-50 p-2 text-center transition hover:scale-[1.02] hover:bg-blue-100 dark:bg-blue-950/40 dark:hover:bg-blue-950/70"
                  >
                    <Clock className="mx-auto h-4 w-4 text-blue-600 dark:text-blue-400" />
                    <p className="mt-1 text-base font-bold text-blue-700 dark:text-blue-300">
                      {e.intermediate}
                    </p>
                    <p className="text-[10px] text-blue-600/70 dark:text-blue-400/70">
                      In Progress
                    </p>
                  </Link>

                  {/* Waiting */}
                  <Link
                    to={`/super/tickets?engineer=${e.profile.id}&status=waiting`}
                    className="rounded-xl bg-amber-50 p-2 text-center transition hover:scale-[1.02] hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-950/70"
                  >
                    <Hourglass className="mx-auto h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <p className="mt-1 text-base font-bold text-amber-700 dark:text-amber-300">
                      {e.waiting}
                    </p>
                    <p className="text-[10px] text-amber-600/70 dark:text-amber-400/70">
                      Waiting
                    </p>
                  </Link>

                  {/* Completed */}
                  <Link
                    to={`/super/tickets?engineer=${e.profile.id}&status=completed`}
                    className="rounded-xl bg-teal-50 p-2 text-center transition hover:scale-[1.02] hover:bg-teal-100 dark:bg-teal-950/40 dark:hover:bg-teal-950/70"
                  >
                    <CheckCircle2 className="mx-auto h-4 w-4 text-teal-600 dark:text-teal-400" />
                    <p className="mt-1 text-base font-bold text-teal-700 dark:text-teal-300">
                      {e.completed}
                    </p>
                    <p className="text-[10px] text-teal-600/70 dark:text-teal-400/70">
                      Completed
                    </p>
                  </Link>

                  {/* Closed */}
                  <Link
                    to={`/super/tickets?engineer=${e.profile.id}&status=closed`}
                    className="rounded-xl bg-slate-100 p-2 text-center transition hover:scale-[1.02] hover:bg-slate-200 dark:bg-slate-800/60 dark:hover:bg-slate-800"
                  >
                    <LockKeyhole className="mx-auto h-4 w-4 text-slate-600 dark:text-slate-400" />
                    <p className="mt-1 text-base font-bold text-slate-700 dark:text-slate-300">
                      {e.closed}
                    </p>
                    <p className="text-[10px] text-slate-600/70 dark:text-slate-400/70">
                      Closed
                    </p>
                  </Link>
                </div>

                <div className="mt-4 flex items-center justify-between">
                  <Badge
                    className={
                      e.profile.status === "active"
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                        : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                    }
                    dot
                    dotClass={
                      e.profile.status === "active"
                        ? "bg-emerald-500"
                        : "bg-slate-400"
                    }
                  >
                    {e.profile.status === "active" ? "Active" : "Inactive"}
                  </Badge>
                  <span className="text-xs text-slate-400">
                    Joined {formatDate(e.profile.created_at)}
                  </span>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
