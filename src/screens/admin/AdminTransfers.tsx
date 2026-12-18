import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRightLeft, Check, X, ArrowRight } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, Select } from '@/components/ui/Input';
import { Modal, EmptyState, LoadingScreen } from '@/components/ui/Feedback';
import { Badge } from '@/components/ui/Badge';
import { useToast } from '@/hooks/useToast';
import { useAuth } from '@/contexts/AuthContext';
import { listTransferRequests, decideTransferRequest } from '@/services/ticketService';
import { listEngineers } from '@/services/engineerService';
import { formatDateTime } from '@/utils/format';
import type { TransferRequestWithRelations, TransferStatus, Profile } from '@/types';

export default function AdminTransfers() {
  const { toast } = useToast();
  const { profile } = useAuth();
  const [requests, setRequests] = useState<TransferRequestWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<TransferStatus | 'all'>('all');
  const [busy, setBusy] = useState<string | null>(null);

  // Approve modal state
  const [approveTarget, setApproveTarget] = useState<TransferRequestWithRelations | null>(null);
  const [engineers, setEngineers] = useState<Profile[]>([]);
  const [selectedEngineer, setSelectedEngineer] = useState('');
  const [loadingEngineers, setLoadingEngineers] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listTransferRequests();
      setRequests(list);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const openApprove = async (req: TransferRequestWithRelations) => {
    setApproveTarget(req);
    setSelectedEngineer(req.to_engineer ?? '');
    setLoadingEngineers(true);
    try {
      const list = await listEngineers(profile?.warehouse_id ?? undefined);
      setEngineers(list.filter((e) => e.id !== req.from_engineer));
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setLoadingEngineers(false);
    }
  };

  const confirmApprove = async () => {
    if (!approveTarget || !profile) return;
    if (!selectedEngineer) { toast('Select an engineer to assign the ticket to.', 'error'); return; }
    setBusy(approveTarget.id);
    try {
      await decideTransferRequest(approveTarget.id, 'approved', profile.id, selectedEngineer);
      toast('Transfer approved and ticket reassigned.', 'success');
      setApproveTarget(null);
      await refresh();
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const reject = async (id: string) => {
    if (!profile) return;
    setBusy(id);
    try {
      await decideTransferRequest(id, 'rejected', profile.id);
      toast('Transfer request rejected.', 'success');
      await refresh();
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(null);
    }
  };

  const filtered = filter === 'all' ? requests : requests.filter((r) => r.status === filter);

  if (loading) return <AppShell role="admin"><LoadingScreen label="Loading transfer requests…" /></AppShell>;

  const statusBadge = (s: TransferStatus) => {
    const map = { pending: 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300', approved: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300', rejected: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300' };
    return <Badge className={map[s]}>{s[0].toUpperCase() + s.slice(1)}</Badge>;
  };

  return (
    <AppShell role="admin">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Transfer Requests</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Review and approve engineer requests to hand off tickets. You can override the suggested engineer when approving.</p>
      </div>

      <div className="mb-4 flex flex-wrap gap-2">
        {(['all', 'pending', 'approved', 'rejected'] as const).map((f) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-full px-3.5 py-1.5 text-sm font-medium capitalize transition-colors ${
              filter === f
                ? 'bg-teal-600 text-white'
                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800 dark:hover:bg-slate-800'
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <Card>
          <EmptyState icon={<ArrowRightLeft className="h-6 w-6" />} title="No transfer requests" description="When engineers request to hand off a ticket, those requests appear here for your approval." />
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((r) => (
            <Card key={r.id} className="p-5">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {r.ticket && (
                      <Link to={`/admin/tickets/${r.ticket.id}`} className="font-mono text-sm font-semibold text-teal-600 hover:underline dark:text-teal-400">
                        {r.ticket.ticket_code}
                      </Link>
                    )}
                    {statusBadge(r.status)}
                  </div>
                  <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">{r.ticket?.complaint}</p>
                  <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">
                    <span className="font-medium text-slate-700 dark:text-slate-300">{r.from_engineer_profile?.name ?? '—'}</span>
                    <ArrowRight className="mx-1.5 inline h-3.5 w-3.5 text-slate-400" />
                    <span className="font-medium text-slate-700 dark:text-slate-300">{r.to_engineer_profile?.name ?? 'Any engineer'}</span>
                  </p>
                  <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Reason: {r.reason}</p>
                  <p className="mt-1 text-xs text-slate-400">Requested {formatDateTime(r.request_date)}</p>
                </div>

                {r.status === 'pending' && (
                  <div className="flex shrink-0 gap-2">
                    <Button size="sm" variant="outline" onClick={() => reject(r.id)} loading={busy === r.id} leftIcon={<X className="h-4 w-4" />}>Reject</Button>
                    <Button size="sm" onClick={() => openApprove(r)} loading={busy === r.id} leftIcon={<Check className="h-4 w-4" />}>Approve</Button>
                  </div>
                )}
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Approve modal with engineer override */}
      <Modal
        open={!!approveTarget}
        onClose={() => setApproveTarget(null)}
        title="Approve transfer request"
        footer={
          <>
            <Button variant="outline" onClick={() => setApproveTarget(null)}>Cancel</Button>
            <Button onClick={confirmApprove} loading={busy === approveTarget?.id} leftIcon={<Check className="h-4 w-4" />}>Approve & assign</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl bg-slate-50 px-4 py-3 text-sm dark:bg-slate-800/50">
            <p className="text-slate-700 dark:text-slate-300">
              <span className="font-medium">{approveTarget?.from_engineer_profile?.name}</span> requested to transfer
              {' '}
              <Link to={`/admin/tickets/${approveTarget?.ticket?.id}`} className="font-mono font-semibold text-teal-600 hover:underline dark:text-teal-400">{approveTarget?.ticket?.ticket_code}</Link>
            </p>
            <p className="mt-1 text-slate-500 dark:text-slate-400">Suggested: {approveTarget?.to_engineer_profile?.name ?? 'No suggestion'}</p>
          </div>
          <Field label="Assign ticket to" required hint="Override the suggested engineer or confirm the request.">
            <Select value={selectedEngineer} onChange={(e) => setSelectedEngineer(e.target.value)} disabled={loadingEngineers}>
              <option value="">{loadingEngineers ? 'Loading engineers…' : 'Select an engineer'}</option>
              {engineers.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </Select>
          </Field>
        </div>
      </Modal>
    </AppShell>
  );
}
