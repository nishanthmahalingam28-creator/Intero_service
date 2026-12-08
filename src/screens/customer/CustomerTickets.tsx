import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, Search, Plus, ChevronRight, Package } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, Input, Select, Textarea } from '@/components/ui/Input';
import { StatusBadge, PriorityBadge } from '@/components/ui/Badge';
import { Modal, EmptyState, LoadingScreen } from '@/components/ui/Feedback';
import { useToast } from '@/hooks/useToast';
import { getMyTickets, getMyProducts, raiseComplaint } from '@/services/customerPortalService';
import { formatDateTime, formatDate } from '@/utils/format';
import type { TicketWithRelations, Product, TicketStatus } from '@/types';
import { useRealtime } from '@/contexts/RealtimeProvider';

const CATEGORIES = ['Cooling', 'Electronics', 'Mechanical', 'Calibration', 'Software', 'General'];
const STATUS_OPTIONS: TicketStatus[] = ['pending', 'active', 'intermediate', 'waiting', 'completed', 'closed', 'cancelled'];

export default function CustomerTickets() {
  const { toast } = useToast();
  const [tickets, setTickets] = useState<TicketWithRelations[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<TicketStatus | ''>('');

  const [complaintOpen, setComplaintOpen] = useState(false);
  const [form, setForm] = useState({ warehouseId: '', productId: '', complaint: '', category: '', preferredVisitDate: '' });
  const [selectedImages, setSelectedImages] = useState<File[]>([]);
  const [saving, setSaving] = useState(false);
  const { refreshKey } = useRealtime();
  useEffect(() => {
    (async () => {
      try {
        const [tix, prods] = await Promise.all([getMyTickets(), getMyProducts()]);
        setTickets(tix);
        setProducts(prods);
      } catch {
        // non-fatal
      } finally {
        setLoading(false);
      }
    })();
  }, [refreshKey]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tickets.filter((t) => {
      if (statusFilter && t.status !== statusFilter) return false;
      if (!q) return true;
      return t.ticket_code.toLowerCase().includes(q) || t.complaint.toLowerCase().includes(q);
    });
  }, [tickets, search, statusFilter]);

  const warehouseOptions = useMemo(() => {
    const seen = new Map<string, { id: string; name: string; code: string }>();
    products.forEach((product) => {
      const warehouse = product.warehouse;
      const warehouseId = warehouse?.id ?? product.warehouse_id ?? 'unknown';
      if (!seen.has(warehouseId)) {
        seen.set(warehouseId, {
          id: warehouseId,
          name: warehouse?.name ?? 'Unassigned warehouse',
          code: warehouse?.code ?? '—',
        });
      }
    });
    return Array.from(seen.values());
  }, [products]);

  const visibleProducts = useMemo(() => {
    return products.filter((product) => {
      if (!form.warehouseId) return true;
      const warehouseId = product.warehouse?.id ?? product.warehouse_id ?? 'unknown';
      return warehouseId === form.warehouseId;
    });
  }, [form.warehouseId, products]);

  const handleSubmit = async () => {
    if (!form.warehouseId || !form.productId || !form.complaint.trim() || !form.category) {
      toast('Select a warehouse, a product, category, and describe the problem.', 'error');
      return;
    }
    setSaving(true);
    try {
      await raiseComplaint({
        productId: form.productId,
        complaint: form.complaint.trim(),
        category: form.category,
        preferredVisitDate: form.preferredVisitDate || undefined,
        imageFiles: selectedImages,
      });
      toast('Complaint submitted. Our service team will assign an engineer soon.', 'success');
      setComplaintOpen(false);
      setForm({ warehouseId: '', productId: '', complaint: '', category: '', preferredVisitDate: '' });
      setSelectedImages([]);
      const refreshed = await getMyTickets();
      setTickets(refreshed);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <AppShell role="customer"><LoadingScreen label="Loading your tickets…" /></AppShell>;

  return (
    <AppShell role="customer">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">My Tickets</h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Your service complaints and their status.</p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => setComplaintOpen(true)} disabled={products.length === 0}>Raise complaint</Button>
      </div>

      <Card className="mb-4">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by ticket or complaint…" className="pl-9" />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as TicketStatus | '')} className="sm:w-40">
            <option value="">All statuses</option>
            {STATUS_OPTIONS.map((s) => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}
          </Select>
        </div>
      </Card>

      <Card>
        {filtered.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-6 w-6" />}
            title="No tickets"
            description={products.length === 0 ? 'You need a registered product to raise a complaint.' : 'Raise your first complaint to get started.'}
            action={products.length > 0 ? <Button onClick={() => setComplaintOpen(true)} leftIcon={<Plus className="h-4 w-4" />}>Raise complaint</Button> : undefined}
          />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((t) => (
              <Link key={t.id} to={`/portal/tickets/${t.id}`} className="flex items-center justify-between px-5 py-4 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">{t.ticket_code}</span>
                    <StatusBadge status={t.status} />
                    <PriorityBadge priority={t.priority} />
                  </div>
                  <p className="mt-1 truncate text-sm text-slate-600 dark:text-slate-300">{t.complaint}</p>
                  <p className="mt-0.5 text-xs text-slate-400">{t.product?.product_name} · {formatDateTime(t.updated_date)}</p>
                </div>
                <ChevronRight className="ml-3 h-5 w-5 shrink-0 text-slate-300 dark:text-slate-600" />
              </Link>
            ))}
          </div>
        )}
      </Card>

      {/* Raise complaint modal */}
      <Modal
        open={complaintOpen}
        onClose={() => setComplaintOpen(false)}
        title="Raise a complaint"
        size="lg"
        footer={<><Button variant="outline" onClick={() => setComplaintOpen(false)}>Cancel</Button><Button onClick={handleSubmit} loading={saving} disabled={!form.warehouseId || !form.productId || !form.complaint.trim() || !form.category}>Submit complaint</Button></>}
      >
        <div className="space-y-4">
          <Field label="Select warehouse" required>
            <Select value={form.warehouseId} onChange={(e) => setForm({ ...form, warehouseId: e.target.value, productId: '' })}>
              <option value="">Choose a warehouse…</option>
              {warehouseOptions.map((warehouse) => (
                <option key={warehouse.id} value={warehouse.id}>{warehouse.name} ({warehouse.code})</option>
              ))}
            </Select>
          </Field>
          <Field label="Select product" required>
            <Select value={form.productId} onChange={(e) => setForm({ ...form, productId: e.target.value })} disabled={!form.warehouseId}>
              <option value="">Choose a product…</option>
              {visibleProducts.map((p) => (
                <option key={p.id} value={p.id}>{p.product_name} — {p.model ?? 'N/A'} ({p.serial_number ?? 'no serial'})</option>
              ))}
            </Select>
          </Field>
          <Field label="Complaint category" required>
            <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option value="">Select category…</option>
              {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </Select>
          </Field>
          <Field label="Problem description" required>
            <Textarea rows={4} value={form.complaint} onChange={(e) => setForm({ ...form, complaint: e.target.value })} placeholder="Describe the issue you're experiencing…" />
          </Field>
          <Field label="Attach images" hint="Optional photos to describe the issue">
            <input
              type="file"
              multiple
              accept="image/*"
              onChange={(e) => setSelectedImages(Array.from(e.target.files ?? []))}
              className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border-0 file:bg-teal-600 file:px-3 file:py-2 file:text-sm file:font-medium file:text-white hover:file:bg-teal-700 dark:text-slate-300"
            />
            {selectedImages.length > 0 && (
              <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                {selectedImages.length} file{selectedImages.length > 1 ? 's' : ''} selected
              </p>
            )}
          </Field>
          <Field label="Preferred visit date" hint="When would you like the engineer to visit?">
            <Input type="date" value={form.preferredVisitDate} onChange={(e) => setForm({ ...form, preferredVisitDate: e.target.value })} />
          </Field>
        </div>
      </Modal>
    </AppShell>
  );
}
