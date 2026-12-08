import { useEffect, useState } from "react";
import {
  Warehouse as WarehouseIcon,
  Plus,
  Pencil,
  Trash2,
  Power,
  MapPin,
  Phone,
  Mail,
  Building2,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Input";
import {
  Modal,
  EmptyState,
  LoadingScreen,
  ConfirmDialog,
} from "@/components/ui/Feedback";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/hooks/useToast";
import {
  listWarehouses,
  createWarehouse,
  updateWarehouse,
  softDeleteWarehouse,
} from "@/services/warehouseService";
import { logAudit } from "@/services/auditService";
import type { Warehouse } from "@/types";

const emptyForm = {
  name: "",
  code: "",
  address: "",
  city: "",
  state: "",
  country: "",
  phone: "",
  email: "",
};

export default function SuperAdminWarehouses() {
  const { toast } = useToast();
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Warehouse | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<Warehouse | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [toggleTarget, setToggleTarget] = useState<Warehouse | null>(null);
  const [toggling, setToggling] = useState(false);

  useEffect(() => {
    refresh();
  }, []);

  const refresh = async () => {
    setLoading(true);
    try {
      const list = await listWarehouses(true);
      setWarehouses(list);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setLoading(false);
    }
  };

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormOpen(true);
  };

  const openEdit = (w: Warehouse) => {
    setEditing(w);
    setForm({
      name: w.name,
      code: w.code,
      address: w.address,
      city: w.city,
      state: w.state,
      country: w.country,
      phone: w.phone,
      email: w.email,
    });
    setFormOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim() || !form.code.trim()) {
      toast("Branch name and code are required.", "error");
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        await updateWarehouse(editing.id, form);
        await logAudit({
          action: "warehouse.update",
          entityType: "warehouse",
          entityId: editing.id,
          metadata: { code: form.code },
        });
        toast("Branch updated.", "success");
      } else {
        const w = await createWarehouse(form);
        await logAudit({
          action: "warehouse.create",
          entityType: "warehouse",
          entityId: w.id,
          metadata: { code: w.code },
        });
        toast("Branch created.", "success");
      }
      setFormOpen(false);
      await refresh();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    const next = toggleTarget.status === "active" ? "inactive" : "active";
    try {
      await updateWarehouse(toggleTarget.id, { status: next });
      await logAudit({
        action: `warehouse.${next === "active" ? "activate" : "deactivate"}`,
        entityType: "warehouse",
        entityId: toggleTarget.id,
        metadata: {},
      });
      toast(`${toggleTarget.name} is now ${next}.`, "success");
      setToggleTarget(null);
      await refresh();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setToggling(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await softDeleteWarehouse(deleteTarget.id);
      await logAudit({
        action: "warehouse.delete",
        entityType: "warehouse",
        entityId: deleteTarget.id,
        metadata: { code: deleteTarget.code },
      });
      toast("Branch deleted.", "success");
      setDeleteTarget(null);
      await refresh();
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setDeleting(false);
    }
  };

  if (loading)
    return (
      <AppShell role="super_admin">
        <LoadingScreen label="Loading branches…" />
      </AppShell>
    );

  return (
    <AppShell role="super_admin">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Branch management
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Create and manage service branches.
          </p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
          Add branch
        </Button>
      </div>

      {warehouses.length === 0 ? (
        <Card>
          <EmptyState
            icon={<WarehouseIcon className="h-6 w-6" />}
            title="No branches"
            description="Create your first branch to start organizing operations."
            action={
              <Button
                onClick={openCreate}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Add branch
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {warehouses.map((w) => (
            <Card key={w.id} className="flex h-full flex-col overflow-hidden">
              <div className="flex h-full flex-col p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950/40 dark:text-teal-300">
                      <Building2 className="h-5 w-5" />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p
                        className="truncate text-xl font-semibold text-slate-900 dark:text-slate-100"
                        title={w.name}
                      >
                        {w.name}
                      </p>

                      <p className="text-sm text-slate-400">{w.code}</p>
                    </div>
                  </div>

                  <Badge
                    className={`flex-shrink-0 ${
                      w.status === "active"
                        ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                        : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                    }`}
                    dot
                    dotClass={
                      w.status === "active" ? "bg-emerald-500" : "bg-slate-400"
                    }
                  >
                    {w.status === "active" ? "Active" : "Inactive"}
                  </Badge>
                </div>

                <div className="mt-4 space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
                  <p className="flex items-start gap-2 leading-6">
                    <MapPin className="h-4 w-4 text-slate-400" />
                    {[w.address, w.city, w.state, w.country]
                      .filter(Boolean)
                      .join(", ") || "—"}
                  </p>
                  <p className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-slate-400" />
                    {w.phone || "—"}
                  </p>
                  <p className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-slate-400" />
                    {w.email || "—"}
                  </p>
                </div>

                <div className="mt-auto pt-5 flex items-center justify-between border-t border-slate-100 dark:border-slate-800">
                  <button
                    onClick={() => openEdit(w)}
                    className="flex items-center gap-1 text-sm text-slate-600 hover:text-teal-600"
                  >
                    <Pencil className="h-4 w-4" />
                    Edit
                  </button>

                  <button
                    onClick={() => setToggleTarget(w)}
                    className="flex items-center gap-1 text-sm text-slate-600 hover:text-amber-600"
                  >
                    <Power className="h-4 w-4" />
                    {w.status === "active" ? "Deactivate" : "Activate"}
                  </button>

                  {/* <button
                        onClick={() => setDeleteTarget(w)}
                        className="flex items-center gap-1 text-sm text-rose-600 hover:text-rose-700"
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete
                      </button> */}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? "Edit branch" : "Add branch"}
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} loading={saving}>
              {editing ? "Save changes" : "Create branch"}
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Branch name" required>
            <Input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="e.g. Main Branch"
            />
          </Field>
          <Field label="Code" required hint="Unique identifier e.g. BR-NY">
            <Input
              value={form.code}
              onChange={(e) => setForm({ ...form, code: e.target.value })}
              placeholder="BR-NY"
            />
          </Field>
          <Field label="Address">
            <Input
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
            />
          </Field>
          <Field label="City">
            <Input
              value={form.city}
              onChange={(e) => setForm({ ...form, city: e.target.value })}
            />
          </Field>
          <Field label="State">
            <Input
              value={form.state}
              onChange={(e) => setForm({ ...form, state: e.target.value })}
            />
          </Field>
          <Field label="Country">
            <Input
              value={form.country}
              onChange={(e) => setForm({ ...form, country: e.target.value })}
            />
          </Field>
          <Field label="Phone">
            <Input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </Field>
          <Field label="Email">
            <Input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
            />
          </Field>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!toggleTarget}
        title={
          toggleTarget?.status === "active"
            ? "Deactivate branch?"
            : "Activate branch?"
        }
        message={
          toggleTarget
            ? `${toggleTarget.status === "active" ? "Deactivating" : "Activating"} ${toggleTarget.name}.`
            : ""
        }
        confirmLabel={
          toggleTarget?.status === "active" ? "Deactivate" : "Activate"
        }
        variant={toggleTarget?.status === "active" ? "danger" : "primary"}
        loading={toggling}
        onConfirm={handleToggle}
        onCancel={() => setToggleTarget(null)}
      />

      <ConfirmDialog
        open={!!deleteTarget}
        title="Delete branch?"
        message={
          deleteTarget
            ? `Deleting ${deleteTarget.name} will remove it from active lists. Existing records keep their branch reference. This can be undone in the database.`
            : ""
        }
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AppShell>
  );
}
