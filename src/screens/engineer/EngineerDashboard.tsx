import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Activity,
  Hourglass,
  TrendingUp,
  CheckCircle2,
  Archive,
  ClipboardList,
  ArrowRight,
  Wrench,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card } from "@/components/ui/Card";
import { LoadingScreen } from "@/components/ui/Feedback";
import { StatusBadge, PriorityBadge } from "@/components/ui/Badge";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { formatDate } from "@/utils/format";
import type { TicketWithRelations } from "@/types";
import { useRealtime } from "@/contexts/RealtimeProvider";

interface Counts {
  today: number;
  pendingTask: number;
  active: number;
  intermediate: number;
  waiting: number;
  completed: number;
  closed: number;
  readyToDispatch: number;
  sparesReady: number;
}

export default function EngineerDashboard() {
  const { profile } = useAuth();
  const [counts, setCounts] = useState<Counts | null>(null);
  const [recent, setRecent] = useState<TicketWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const { refreshKey } = useRealtime();

  useEffect(() => {
    if (!profile) return;

    const engineerId = profile.id;
    let active = true;
    let requestId = 0;

    const loadDashboard = async () => {
      const currentRequest = ++requestId;

      try {
        const { data, error } = await supabase
          .from("tickets")
          .select(
            `*, customer:customers(id, customer_name, mobile), product:products(id, product_name, model, serial_number)`,
          )
          .eq("engineer_id", engineerId)
          .eq("is_deleted", false)
          .order("updated_date", { ascending: false });

          if (error) throw error;

          if (!active || currentRequest !== requestId) return;

          const rows = (data ?? []) as unknown as TicketWithRelations[];
          const by = (s: string) => rows.filter((r) => r.status === s).length;

        const now = new Date();

        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

        /*
         * Today's Task
         * = tickets assigned to this engineer
         *   and task_assigned_date is today
         */
        const today = rows.filter((ticket) => {
          const assignedDate = ticket.assigned_at?.slice(0, 10);

          const isAssignedToday = assignedDate === todayStr;

          const isExcludedStatus =
            ticket.status === "completed" ||
            ticket.status === "closed" ||
            ticket.status === "cancelled";

          return isAssignedToday && !isExcludedStatus;
        }).length;

        /*
         * Pending Task
         * = tickets assigned to this engineer
         *   and task_assigned_date is before today
         */
        const pendingTask = rows.filter((ticket) => {
          const assignedDate = ticket.assigned_at?.slice(0, 10);

          const isAssignedBeforeToday =
            !!assignedDate && assignedDate < todayStr;

          const isExcludedStatus =
            ticket.status === "completed" ||
            ticket.status === "closed" ||
            ticket.status === "cancelled";

          return isAssignedBeforeToday && !isExcludedStatus;
        }).length;

        const readyToDispatch = rows.filter(
          (ticket) =>
            ticket.status === "waiting" &&
            ticket.waiting_status === "ready_to_dispatch",
        ).length;

        const sparesReady = rows.filter(
          (ticket) =>
            ticket.status === "waiting" &&
            ticket.waiting_status === "spares_ready",
        ).length;
        setCounts({
          today,
          pendingTask,
          active: by("active"),
          intermediate: by("intermediate"),
          waiting: by("waiting"),
          completed: by("completed"),
          closed: by("closed"),
          readyToDispatch,
          sparesReady,
        });

            setRecent(rows.slice(0, 5));
      } catch (err) {
        console.error("Failed to refresh engineer dashboard:", err);
      } finally {
        if (active && currentRequest === requestId) {
          setLoading(false);
        }
      }
    };

    void loadDashboard();

    // Automatic refresh fallback every 20 seconds
    const interval = window.setInterval(() => {
      void loadDashboard();
    }, 20000);

    // Refresh when returning to the browser tab
    const handleFocus = () => {
      void loadDashboard();
    };

    window.addEventListener("focus", handleFocus);

    return () => {
      active = false;
      window.clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
    };
    }, [profile, refreshKey]);
  

  if (loading || !counts)
    return (
      <AppShell role="engineer">
        <LoadingScreen label="Loading your dashboard…" />
      </AppShell>
    );

  const cards = [
    {
      label: "Today's task",
      value: counts.today,
      to: "/engineer/tickets?dashboardFilter=today",
      icon: <ClipboardList className="h-5 w-5" />,
      accent: "text-sky-600 bg-sky-50 dark:bg-sky-950/40 dark:text-sky-300",
    },
    {
      label: "Pending task",
      value: counts.pendingTask,
      to: "/engineer/tickets?dashboardFilter=pending-task",
      icon: <Hourglass className="h-5 w-5" />,
      accent:
        "text-yellow-600 bg-yellow-50 dark:bg-yellow-950/40 dark:text-yellow-300",
    },
    {
      label: "New service",
      value: counts.active,
      to: "/engineer/tickets?status=active",
      icon: <Activity className="h-5 w-5" />,
      accent:
        "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300",
    },
    {
      label: "In Progress",
      value: counts.intermediate,
      to: "/engineer/tickets?status=intermediate",
      icon: <TrendingUp className="h-5 w-5" />,
      accent: "text-blue-600 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-300",
    },
    {
      label: "Waiting",
      value: counts.waiting,
      to: "/engineer/tickets?status=waiting",
      icon: <Hourglass className="h-5 w-5" />,
      accent:
        "text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300",
    },
    {
      label: "Ready to dispatch",
      value: counts.readyToDispatch,
      to: "/engineer/tickets?status=waiting&waitingStatus=ready_to_dispatch",
      icon: <ClipboardList className="h-5 w-5" />,
      accent: "text-cyan-600 bg-cyan-50 dark:bg-cyan-950/40 dark:text-cyan-300",
    },

    {
      label: "Spares ready",
      value: counts.sparesReady,
      to: "/engineer/tickets?status=waiting&waitingStatus=spares_ready",
      icon: <Wrench className="h-5 w-5" />,
      accent:
        "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300",
    },

    {
      label: "Completed",
      value: counts.completed,
      to: "/engineer/tickets?status=completed",
      icon: <CheckCircle2 className="h-5 w-5" />,
      accent: "text-teal-600 bg-teal-50 dark:bg-teal-950/40 dark:text-teal-300",
    },
    {
      label: "Closed",
      value: counts.closed,
      to: "/engineer/tickets?status=closed",
      icon: <Archive className="h-5 w-5" />,
      accent:
        "text-slate-600 bg-slate-100 dark:bg-slate-800 dark:text-slate-300",
    },
  ];

  return (
    <AppShell role="engineer">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Hello, {profile?.name.split(" ")[0]}
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Here's your service workload at a glance.
        </p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-7">
        {cards.map((c) => (
          <Link key={c.label} to={c.to}>
            <Card className="transition-shadow hover:shadow-md">
              <div className="p-4 sm:p-5">
                <div
                  className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${c.accent}`}
                >
                  {c.icon}
                </div>
                <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  {c.value}
                </p>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {c.label}
                </p>
              </div>
            </Card>
          </Link>
        ))}
      </div>

      <Card className="mt-8">
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4 dark:border-slate-800">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Recent tickets
          </h3>
          <Link
            to="/engineer/tickets"
            className="inline-flex items-center gap-1 text-sm font-medium text-teal-600 hover:text-teal-700 dark:text-teal-400"
          >
            View all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        {recent.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <ClipboardList className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-700" />
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
              No tickets assigned to you yet.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recent.map((t) => (
              <Link
                key={t.id}
                to={`/engineer/tickets/${t.id}`}
                className="flex items-center justify-between px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {t.ticket_code}
                    </span>
                    <StatusBadge status={t.status} />
                    <PriorityBadge priority={t.priority} />
                  </div>
                  <p className="mt-0.5 truncate text-sm text-slate-500 dark:text-slate-400">
                    {t.complaint}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {t.customer?.customer_name} · {formatDate(t.updated_date)}
                  </p>
                </div>
                <ArrowRight className="ml-3 h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600" />
              </Link>
            ))}
          </div>
        )}
      </Card>
    </AppShell>
  );
}
