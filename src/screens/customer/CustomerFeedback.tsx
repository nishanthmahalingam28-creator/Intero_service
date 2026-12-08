import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Star, MessageSquare, ChevronRight } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Field, Textarea } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { Modal, EmptyState, LoadingScreen } from '@/components/ui/Feedback';
import { useToast } from '@/hooks/useToast';
import { getMyTickets, getMyFeedback, submitMyFeedback } from '@/services/customerPortalService';
import { formatDate } from '@/utils/format';
import type { TicketWithRelations, TicketFeedback } from '@/types';

export default function CustomerFeedback() {
  const { toast } = useToast();
  const [tickets, setTickets] = useState<TicketWithRelations[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedbackByTicket, setFeedbackByTicket] = useState<Record<string, TicketFeedback | null>>({});

  const [target, setTarget] = useState<TicketWithRelations | null>(null);
  const [rating, setRating] = useState(0);
  const [hover, setHover] = useState(0);
  const [comments, setComments] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const tix = await getMyTickets();
        setTickets(tix);
        const closed = tix.filter((t) => t.status === 'closed');
        const entries = await Promise.all(closed.map(async (t) => [t.id, await getMyFeedback(t.id)] as const));
        setFeedbackByTicket(Object.fromEntries(entries));
      } catch {
        // non-fatal
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const openFeedback = (t: TicketWithRelations) => {
    setTarget(t);
    setRating(0); setHover(0); setComments('');
  };

  const handleSubmit = async () => {
    if (!target) return;
    if (rating < 1) { toast('Select a star rating.', 'error'); return; }
    setSaving(true);
    try {
      const f = await submitMyFeedback({ ticketId: target.id, rating, comments: comments.trim() });
      setFeedbackByTicket((prev) => ({ ...prev, [target.id]: f }));
      toast('Thank you for your feedback!', 'success');
      setTarget(null);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <AppShell role="customer"><LoadingScreen label="Loading feedback…" /></AppShell>;

  const closedTickets = tickets.filter((t) => t.status === 'closed');

  return (
    <AppShell role="customer">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Feedback</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Rate your service experience on closed tickets.</p>
      </div>

      {closedTickets.length === 0 ? (
        <Card>
          <EmptyState icon={<Star className="h-6 w-6" />} title="No closed tickets" description="Once a ticket is closed, you can leave feedback here." />
        </Card>
      ) : (
        <div className="space-y-3">
          {closedTickets.map((t) => {
            const fb = feedbackByTicket[t.id];
            return (
              <Card key={t.id} className="p-5">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <Link to={`/portal/tickets/${t.id}`} className="font-mono text-sm font-semibold text-teal-600 hover:underline dark:text-teal-400">{t.ticket_code}</Link>
                      <Badge className="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">{t.product?.product_name}</Badge>
                    </div>
                    <p className="mt-1 truncate text-sm text-slate-600 dark:text-slate-300">{t.complaint}</p>
                    <p className="mt-1 text-xs text-slate-400">Closed {formatDate(t.completion_date ?? t.updated_date)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    {fb ? (
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-0.5">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star key={i} className={`h-4 w-4 ${i < fb.rating ? 'text-amber-400' : 'text-slate-300 dark:text-slate-700'}`} fill={i < fb.rating ? 'currentColor' : 'none'} />
                          ))}
                        </div>
                        <span className="text-xs text-emerald-600 dark:text-emerald-400">Submitted</span>
                      </div>
                    ) : (
                      <Button size="sm" onClick={() => openFeedback(t)} leftIcon={<Star className="h-4 w-4" />}>Rate service</Button>
                    )}
                  </div>
                </div>
                {fb?.comments && (
                  <div className="mt-3 flex items-start gap-2 rounded-xl bg-slate-50 p-3 text-sm text-slate-600 dark:bg-slate-800/50 dark:text-slate-300">
                    <MessageSquare className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                    <span>{fb.comments}</span>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      <Modal
        open={!!target}
        onClose={() => setTarget(null)}
        title="Rate your service"
        size="md"
        footer={<><Button variant="outline" onClick={() => setTarget(null)}>Cancel</Button><Button onClick={handleSubmit} loading={saving} disabled={rating < 1}>Submit feedback</Button></>}
      >
        {target && (
          <div className="space-y-4">
            <div className="rounded-xl bg-slate-50 p-3 text-sm dark:bg-slate-800/50">
              <p className="font-mono font-semibold text-slate-900 dark:text-slate-100">{target.ticket_code}</p>
              <p className="text-slate-500 dark:text-slate-400">{target.product?.product_name} · {target.engineer?.name ?? 'Engineer unassigned'}</p>
            </div>
            <Field label="Your rating" required>
              <div className="flex items-center gap-1">
                {Array.from({ length: 5 }).map((_, i) => {
                  const idx = i + 1;
                  return (
                    <button
                      key={i}
                      type="button"
                      onMouseEnter={() => setHover(idx)}
                      onMouseLeave={() => setHover(0)}
                      onClick={() => setRating(idx)}
                      className="p-1"
                    >
                      <Star
                        className={`h-8 w-8 transition-colors ${(hover || rating) >= idx ? 'text-amber-400' : 'text-slate-300 dark:text-slate-700'}`}
                        fill={(hover || rating) >= idx ? 'currentColor' : 'none'}
                      />
                    </button>
                  );
                })}
              </div>
            </Field>
            <Field label="Comments" hint="Tell us about your service experience (optional)">
              <Textarea rows={4} value={comments} onChange={(e) => setComments(e.target.value)} placeholder="How was the service? Was the engineer professional?" />
            </Field>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
