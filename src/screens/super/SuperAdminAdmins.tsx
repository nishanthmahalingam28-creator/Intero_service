import { useEffect, useState } from 'react';
import {
   UserCog, Plus, Mail, Phone, Building2, KeyRound, Power, Pencil, MoreVertical,
} from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardHeader } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select } from '@/components/ui/Input';
import { Modal, EmptyState, LoadingScreen, ConfirmDialog } from '@/components/ui/Feedback';
import { Badge, RoleBadge } from '@/components/ui/Badge';
import { useToast } from '@/hooks/useToast';
import { listAdmins } from '@/services/engineerService';
import { createUserAccount, resetUserPassword, resetPasswordByIdentity, findUsernameByMobile, updateProfile as updateProfileSvc } from '@/services/authService';
import { listWarehouses } from '@/services/warehouseService';
import { logAudit } from '@/services/auditService';
import { formatDate } from '@/utils/format';
import type { Profile, Warehouse } from '@/types';
import {Dropdown, DropdownItem } from '@/components/ui/Dropdown';
import { useAuth } from "@/contexts/AuthContext";

export default function SuperAdminAdmins() {
  const { toast } = useToast();
  const [admins, setAdmins] = useState<Profile[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const { profile } = useAuth();
  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState({ name: '', username: '', password: '', mobile: '', designation: '', warehouseId: '' });
  const [saving, setSaving] = useState(false);

  const [editTarget, setEditTarget] = useState<Profile | null>(null);
  const [editForm, setEditForm] = useState({ name: '', mobile: '', designation: '', warehouseId: '' });
  const [editOpen, setEditOpen] = useState(false);
  const [editSaving, setEditSaving] = useState(false);

  const [toggleTarget, setToggleTarget] = useState<Profile | null>(null);
  const [toggling, setToggling] = useState(false);

  const [resetTarget, setResetTarget] = useState<Profile | null>(null);
  const [resetPassword, setResetPassword] = useState('');
  const [resetOpen, setResetOpen] = useState(false);
  const [resetSaving, setResetSaving] = useState(false);

  const [manualResetOpen, setManualResetOpen] = useState(false);
  const [manualResetForm, setManualResetForm] = useState({ username: '', mobile: '', role: 'admin' as 'admin' | 'engineer' | 'customer', password: '' });
  const [manualResetSaving, setManualResetSaving] = useState(false);

  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupMobile, setLookupMobile] = useState('');
  const [lookupRole, setLookupRole] = useState<'admin' | 'engineer' | 'customer'>('admin');
  const [lookupResult, setLookupResult] = useState<string | null>(null);
  const [lookupSaving, setLookupSaving] = useState(false);

  useEffect(() => { refresh(); }, []);

  const refresh = async () => {
    setLoading(true);
    try {
      const [list, whs] = await Promise.all([listAdmins(), listWarehouses(false)]);
      setAdmins(list);
      setWarehouses(whs);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleCreate = async () => {
    if (!form.name || !form.username || !form.password || !form.warehouseId) {
      toast('Name, username, password, mobile, and branch are required.', 'error');
      return;
    }
    if (form.password.length < 6) {
      toast('Password must be at least 6 characters.', 'error');
      return;
    }
    setSaving(true);
    try {
      await createUserAccount({
        name: form.name,
        username: form.username.trim(),
        password: form.password,
        mobile: form.mobile || undefined,
        role: 'admin',
        designation: form.designation || undefined,
        warehouseId: form.warehouseId,
        createdBy: profile?.id,
      });
      await logAudit({ action: 'admin.create', entityType: 'profile', metadata: { username: form.username, warehouseId: form.warehouseId } });
      toast('Service Administrator created.', 'success');
      setCreateOpen(false);
      setForm({ name: '', username: '', password: '', mobile: '', designation: '', warehouseId: '' });
      await refresh();
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (p: Profile) => {
    setEditTarget(p);
    setEditForm({ name: p.name, mobile: p.mobile ?? '', designation: p.designation ?? '', warehouseId: p.warehouse_id ?? '' });
    setEditOpen(true);
  };

  const handleEdit = async () => {
    if (!editTarget) return;
    setEditSaving(true);
    try {
      await updateProfileSvc(editTarget.id, {
        name: editForm.name,
        mobile: editForm.mobile || undefined,
        designation: editForm.designation || undefined,
        warehouse_id: editForm.warehouseId || null,
      });
      await logAudit({ action: 'admin.update', entityType: 'profile', entityId: editTarget.id, metadata: {} });
      toast('Profile updated.', 'success');
      setEditOpen(false);
      await refresh();
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setEditSaving(false);
    }
  };

  const handleToggle = async () => {
    if (!toggleTarget) return;
    setToggling(true);
    const next = toggleTarget.status === 'active' ? 'inactive' : 'active';
    try {
      await updateProfileSvc(toggleTarget.id, { status: next });
      await logAudit({ action: `admin.${next === 'active' ? 'activate' : 'deactivate'}`, entityType: 'profile', entityId: toggleTarget.id, metadata: {} });
      toast(`${toggleTarget.name} is now ${next}.`, 'success');
      setToggleTarget(null);
      await refresh();
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setToggling(false);
    }
  };

  const handleResetPassword = async () => {
    if (!resetTarget) return;
    if (!resetPassword) {
      toast('Enter a new password.', 'error');
      return;
    }
    setResetSaving(true);
    try {
      await resetUserPassword(resetTarget.id, resetPassword);
      await logAudit({ action: 'admin.reset_password', entityType: 'profile', entityId: resetTarget.id, metadata: {} });
      toast('Password reset.', 'success');
      setResetOpen(false);
      setResetPassword('');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setResetSaving(false);
    }
  };

  const handleManualResetPassword = async () => {
    if (!manualResetForm.username || !manualResetForm.mobile || !manualResetForm.password) {
      toast('Username, mobile number, and new password are required.', 'error');
      return;
    }
    if (manualResetForm.password.length < 6) {
      toast('Password must be at least 6 characters.', 'error');
      return;
    }
    setManualResetSaving(true);
    try {
      await resetPasswordByIdentity({
        username: manualResetForm.username,
        mobile: manualResetForm.mobile,
        role: manualResetForm.role,
        newPassword: manualResetForm.password,
      });
      await logAudit({ action: 'super_admin.manual_reset_password', entityType: 'user', metadata: { role: manualResetForm.role, username: manualResetForm.username } });
      toast('Password updated successfully.', 'success');
      setManualResetOpen(false);
      setManualResetForm({ username: '', mobile: '', role: 'admin', password: '' });
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setManualResetSaving(false);
    }
  };

  const handleFindUsername = async () => {
    if (!lookupMobile.trim()) {
      toast('Enter a mobile number to find the username.', 'error');
      return;
    }
    setLookupSaving(true);
    try {
      const username = await findUsernameByMobile(lookupMobile, lookupRole);
      setLookupResult(username ?? 'No matching username found.');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setLookupSaving(false);
    }
  };

  if (loading) return <AppShell role="super_admin"><LoadingScreen label="Loading service admins…" /></AppShell>;

  return (
    <AppShell role="super_admin">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Service Administrators</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Each branch has exactly one service admin.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setLookupOpen(true)}>Find username</Button>
          <Button variant="outline" onClick={() => setManualResetOpen(true)}>Manual reset</Button>
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setCreateOpen(true)}>Add service admin</Button>
        </div>
      </div>

      {admins.length === 0 ? (
        <Card>
          <EmptyState icon={<UserCog className="h-6 w-6" />} title="No service admins" description="Create a service admin and assign them to a branch." action={<Button onClick={() => setCreateOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>Add service admin</Button>} />
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {admins.map((a) => (
            <Card key={a.id} className="overflow-visible">
              <div className="p-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-teal-100 text-base font-semibold text-teal-700 dark:bg-teal-950/50 dark:text-teal-300">
                      {a.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="font-semibold text-slate-900 dark:text-slate-100">{a.name}</p>
                      <p className="text-xs text-slate-400">{a.username}</p>
                    </div>
                  </div>
                  <RoleBadge role={a.role} />
                </div>

                <div className="mt-4 space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
                  <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-slate-400" />{a.mobile ?? '—'}</p>
                  <p className="flex items-center gap-2"><Building2 className="h-4 w-4 text-slate-400" />{a.warehouse?.name ?? '—'}</p>
                  <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-slate-400" />Joined {formatDate(a.created_at)}</p>
                </div>

                <div className="mt-4 flex items-center justify-between">
                  <Badge className={a.status === 'active' ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300' : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'} dot dotClass={a.status === 'active' ? 'bg-emerald-500' : 'bg-slate-400'}>
                    {a.status === 'active' ? 'Active' : 'Inactive'}
                  </Badge>
                 <div className="flex items-center gap-2">

  <Button
    size="sm"
    variant="ghost"
    onClick={() => openEdit(a)}
    leftIcon={<Pencil className="h-3.5 w-3.5" />}
  >
    Edit
  </Button>

  <Dropdown
    trigger={
      <Button size="icon" variant="ghost">
        <MoreVertical className="h-4 w-4" />
      </Button>
    }
  >
    {/* <DropdownItem
      icon={<KeyRound className="h-4 w-4" />}
      onClick={() => {
        setResetTarget(a);
        setResetOpen(true);
      }}
    >
      Reset Password
    </DropdownItem> */}

    <DropdownItem
      icon={<Power className="h-4 w-4" />}
      danger={a.status === "active"}
      onClick={() => setToggleTarget(a)}
    >
      {a.status === "active"
        ? "Deactivate"
        : "Activate"}
    </DropdownItem>

  </Dropdown>

</div>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Add service admin"
        size="lg"
        footer={<><Button variant="outline" onClick={() => setCreateOpen(false)}>Cancel</Button><Button onClick={handleCreate} loading={saving}>Create admin</Button></>}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Full name" required><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Branch" required>
            <Select value={form.warehouseId} onChange={(e) => setForm({ ...form, warehouseId: e.target.value })}>
              <option value="">Select branch…</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.code})</option>)}
            </Select>
          </Field>
          <Field label="Username" required><Input type="text" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></Field>
          <Field label="Password" required hint="Min 6 characters"><Input type="text" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>
          <Field label="Mobile" required><Input value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} /></Field>
          <Field label="Designation" required><Input value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} /></Field>
        </div>
      </Modal>

      <Modal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        title="Edit profile"
        size="lg"
        footer={<><Button variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button><Button onClick={handleEdit} loading={editSaving}>Save</Button></>}
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Full name"><Input value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} /></Field>
          <Field label="Branch">
            <Select value={editForm.warehouseId} onChange={(e) => setEditForm({ ...editForm, warehouseId: e.target.value })}>
              <option value="">Select branch</option>
              {warehouses.map((w) => <option key={w.id} value={w.id}>{w.name} ({w.code})</option>)}
            </Select>
          </Field>
          <Field label="Mobile"><Input value={editForm.mobile} onChange={(e) => setEditForm({ ...editForm, mobile: e.target.value })} /></Field>
          <Field label="Designation"><Input value={editForm.designation} onChange={(e) => setEditForm({ ...editForm, designation: e.target.value })} /></Field>
        </div>
      </Modal>

      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title="Reset password"
        size="sm"
        footer={<><Button variant="outline" onClick={() => setResetOpen(false)}>Cancel</Button><Button onClick={handleResetPassword} loading={resetSaving}>Reset password</Button></>}
      >
        <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">Set a new password for {resetTarget?.name}.</p>
        <Field label="New password" required>
          <Input type="text" value={resetPassword} onChange={(e) => setResetPassword(e.target.value)} />
        </Field>
      </Modal>

      <Modal
        open={manualResetOpen}
        onClose={() => setManualResetOpen(false)}
        title="Manually reset password"
        size="md"
        footer={<><Button variant="outline" onClick={() => setManualResetOpen(false)}>Cancel</Button><Button onClick={handleManualResetPassword} loading={manualResetSaving}>Update password</Button></>}
      >
        <div className="space-y-3">
          <Field label="Username" required>
            <Input value={manualResetForm.username} onChange={(e) => setManualResetForm({ ...manualResetForm, username: e.target.value })} />
          </Field>
          <Field label="Mobile number" required>
            <Input value={manualResetForm.mobile} onChange={(e) => setManualResetForm({ ...manualResetForm, mobile: e.target.value })} />
          </Field>
          <Field label="Role" required>
            <Select value={manualResetForm.role} onChange={(e) => setManualResetForm({ ...manualResetForm, role: e.target.value as 'admin' | 'engineer' | 'customer' })}>
              <option value="admin">Admin</option>
              <option value="engineer">Engineer</option>
              <option value="customer">Customer</option>
            </Select>
          </Field>
          <Field label="New password" required>
            <Input type="text" value={manualResetForm.password} onChange={(e) => setManualResetForm({ ...manualResetForm, password: e.target.value })} />
          </Field>
        </div>
      </Modal>

      <Modal
        open={lookupOpen}
        onClose={() => setLookupOpen(false)}
        title="Find username"
        size="md"
        footer={<><Button variant="outline" onClick={() => setLookupOpen(false)}>Close</Button><Button onClick={handleFindUsername} loading={lookupSaving}>Find</Button></>}
      >
        <div className="space-y-3">
          <Field label="Mobile number" required>
            <Input value={lookupMobile} onChange={(e) => setLookupMobile(e.target.value)} />
          </Field>
          <Field label="Role" required>
            <Select value={lookupRole} onChange={(e) => setLookupRole(e.target.value as 'admin' | 'engineer' | 'customer')}>
              <option value="admin">Admin</option>
              <option value="engineer">Engineer</option>
              <option value="customer">Customer</option>
            </Select>
          </Field>
          {lookupResult && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-slate-800/50 dark:text-slate-300">
              <p className="text-xs uppercase tracking-wide text-slate-400">Result</p>
              <p className="mt-1 font-medium">{lookupResult}</p>
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={!!toggleTarget}
        title={toggleTarget?.status === 'active' ? 'Deactivate admin?' : 'Activate admin?'}
        message={toggleTarget ? `${toggleTarget.status === 'active' ? 'Deactivating' : 'Activating'} ${toggleTarget.name}.` : ''}
        confirmLabel={toggleTarget?.status === 'active' ? 'Deactivate' : 'Activate'}
        variant={toggleTarget?.status === 'active' ? 'danger' : 'primary'}
        loading={toggling}
        onConfirm={handleToggle}
        onCancel={() => setToggleTarget(null)}
      />
    </AppShell>
  );
}
