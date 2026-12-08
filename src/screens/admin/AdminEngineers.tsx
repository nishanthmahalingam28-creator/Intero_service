import { useEffect, useState } from "react";
import {
  Wrench,
  Plus,
  Mail,
  Phone,
  Briefcase,
  Activity,
  Hourglass,
  CheckCircle2,
  LockKeyhole,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Input";
import {
  Modal,
  EmptyState,
  LoadingScreen,
  ConfirmDialog,
} from "@/components/ui/Feedback";
import { RoleBadge, Badge } from "@/components/ui/Badge";
import { useToast } from "@/hooks/useToast";
import { useAuth } from "@/contexts/AuthContext";
import {
  listEngineersWithStats,
  type EngineerStats,
} from "@/services/engineerService";
import { createUserAccount, updateProfile } from "@/services/authService";
import { listWarehouses } from "@/services/warehouseService";
import { logAudit } from "@/services/auditService";
import { formatDate } from "@/utils/format";
import type { UserStatus } from "@/types";
import { Link } from "react-router-dom";
import { supabase } from "@/lib/supabase";

export default function AdminEngineers() {
  const { toast } = useToast();
  const { profile } = useAuth();
  const [engineers, setEngineers] = useState<EngineerStats[]>([]);
  const [loading, setLoading] = useState(true);
  const [taskCounts, setTaskCounts] = useState<
    Record<string, { today: number; pending: number }>
  >({});

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({
    name: "",
    username: "",
    password: "",
    mobile: "",
    designation: "",
  });
  const [saving, setSaving] = useState(false);

  const [toggleTarget, setToggleTarget] = useState<EngineerStats | null>(null);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    refresh();
  }, []);

  const refresh = async () => {
    setLoading(true);

    try {
      const list = await listEngineersWithStats(
        profile?.warehouse_id ?? undefined,
      );

      setEngineers(list);

      /*
       * Get all currently active engineer tasks for this warehouse.
       * Today/Pending is based on task_assigned_date,
       * NOT created_date.
       */
      if (profile?.warehouse_id) {
        const { data: tickets, error: ticketError } = await supabase
          .from("tickets")
          .select("id, engineer_id, status, assigned_at")
          .eq("warehouse_id", profile.warehouse_id)
          .eq("is_deleted", false)
          .in("status", ["active", "intermediate", "waiting"]);

        if (ticketError) throw ticketError;

        const now = new Date();

        const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

        const counts: Record<string, { today: number; pending: number }> = {};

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

          if (assignedDate === todayStr) {
            counts[ticket.engineer_id].today++;
          } else if (assignedDate < todayStr) {
            counts[ticket.engineer_id].pending++;
          }
        });

        setTaskCounts(counts);
      } else {
        setTaskCounts({});
      }
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!form.name || !form.username || !form.password || !form.mobile) {
      toast(
        "Name, username, password, and mobile number are required.",
        "error",
      );
      return;
    }
    if (form.password.length < 6) {
      toast("Password must be at least 6 characters.", "error");
      return;
    }
    setSaving(true);
    try {
      await createUserAccount({
        name: form.name,
        username: form.username.trim(),
        password: form.password,
        mobile: form.mobile,
        role: "engineer",
        designation: form.designation || undefined,
        warehouseId: profile?.warehouse_id,
        createdBy: profile?.id,
      });
      await logAudit({
        action: "engineer.create",
        entityType: "profile",
        warehouseId: profile?.warehouse_id,
        metadata: { username: form.username },
      });
      toast("Engineer account created.", "success");
      setCreateOpen(false);
      setForm({
        name: "",
        username: "",
        password: "",
        mobile: "",
        designation: "",
      });
      await refresh();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    const next: UserStatus =
      toggleTarget.profile.status === "active" ? "inactive" : "active";
    try {
      await updateProfile(toggleTarget.profile.id, { status: next });
      toast(`${toggleTarget.profile.name} is now ${next}.`, "success");
      setToggleTarget(null);
      await refresh();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setToggling(false);
    }
  };

  if (loading)
    return (
      <AppShell role="admin">
        <LoadingScreen label="Loading engineers…" />
      </AppShell>
    );

  return (
    <AppShell role="admin">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Engineers
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Manage service engineers and their current workload.
          </p>
        </div>
        <Button
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => setCreateOpen(true)}
        >
          Add engineer
        </Button>
      </div>

      {engineers.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Wrench className="h-6 w-6" />}
            title="No engineers yet"
            description="Create an engineer account so tickets can be assigned."
            action={
              <Button
                onClick={() => setCreateOpen(true)}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Add engineer
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {engineers.map((e) => (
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
                    <Mail className="h-4 w-4 text-slate-400" />
                    Joined {formatDate(e.profile.created_at)}
                  </p>
                </div>

                <div className="mt-4 grid grid-cols-4 gap-2">
                  {/* Today Task */}
                  <Link
                    to={`/admin/tickets?engineer=${e.profile.id}&dashboardFilter=today`}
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
                    to={`/admin/tickets?engineer=${e.profile.id}&dashboardFilter=pending-task`}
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
                    to={`/admin/tickets?engineer=${e.profile.id}&status=active`}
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
                    to={`/admin/tickets?engineer=${e.profile.id}&status=intermediate`}
                    className="rounded-xl bg-amber-50 p-2 text-center transition hover:scale-[1.02] hover:bg-amber-100 dark:bg-amber-950/40 dark:hover:bg-amber-950/70"
                  >
                    <Hourglass className="mx-auto h-4 w-4 text-amber-600 dark:text-amber-400" />
                    <p className="mt-1 text-base font-bold text-amber-700 dark:text-amber-300">
                      {e.intermediate}
                    </p>
                    <p className="text-[10px] text-amber-600/70 dark:text-amber-400/70">
                      In Progress
                    </p>
                  </Link>

                  {/* Waiting */}
                  <Link
                    to={`/admin/tickets?engineer=${e.profile.id}&status=waiting`}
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
                    to={`/admin/tickets?engineer=${e.profile.id}&status=completed`}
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
                    to={`/admin/tickets?engineer=${e.profile.id}&status=closed`}
                    className="rounded-xl bg-slate-100 p-2 text-center dark:bg-slate-800/60 hover:bg-slate-200 dark:hover:bg-slate-800 transition hover:scale-[1.02]"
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
                  {profile?.role === "admin" && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => setToggleTarget(e)}
                    >
                      {e.profile.status === "active"
                        ? "Deactivate"
                        : "Activate"}
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add engineer"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreate} loading={saving}>
              Create account
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Full name" required>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
            />
          </Field>
          <Field label="Username" required hint="Used for sign-in">
            <Input
              type="text"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
            />
          </Field>
          <Field label="Password" required hint="Minimum 6 characters">
            <Input
              type="text"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </Field>
          <Field label="Mobile" required>
            <Input
              value={form.mobile}
              onChange={(e) => setForm({ ...form, mobile: e.target.value })}
            />
          </Field>
          <Field label="Designation">
            <Input
              value={form.designation}
              onChange={(e) =>
                setForm({ ...form, designation: e.target.value })
              }
            />
          </Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!toggleTarget}
        title={
          toggleTarget?.profile.status === "active"
            ? "Deactivate account?"
            : "Activate account?"
        }
        message={
          toggleTarget
            ? `${toggleTarget.profile.status === "active" ? "Deactivating" : "Activating"} ${toggleTarget.profile.name}. They will ${toggleTarget.profile.status === "active" ? "no longer be able to sign in" : "be able to sign in again"}.`
            : ""
        }
        confirmLabel={
          toggleTarget?.profile.status === "active" ? "Deactivate" : "Activate"
        }
        variant={
          toggleTarget?.profile.status === "active" ? "danger" : "primary"
        }
        loading={toggling}
        onConfirm={handleToggleStatus}
        onCancel={() => setToggleTarget(null)}
      />
    </AppShell>
  );
}
