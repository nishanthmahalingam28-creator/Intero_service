import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Package, Hash, Wrench, Star, AlertCircle, CheckCircle2, ShieldCheck, KeyRound } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { StatusBadge, PriorityBadge } from '@/components/ui/Badge';
import { LoadingScreen, EmptyState } from '@/components/ui/Feedback';
import { TicketTimeline, ImageGallery } from '@/components/tickets/TicketTimeline';
import { useToast } from '@/hooks/useToast';
import { getMyTicketDetail, getMyFeedback } from '@/services/customerPortalService';
import { listHistory } from '@/services/ticketService';
import { formatDateTime, formatDate } from '@/utils/format';
import type { TicketWithRelations, TicketHistory, TicketFeedback } from '@/types';
import {
  getTicket, updateTicketStatus, generateAndStoreOtp,
  verifyOtp, closeTicket, uploadTicketImage, createTransferRequest,
} from '@/services/ticketService';
import { useRealtime } from '@/contexts/RealtimeProvider';

type HistoryRow = TicketHistory & { updater?: { name: string } | null };

export default function CustomerTicketDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { toast } = useToast();

  const [ticket, setTicket] = useState<TicketWithRelations | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [feedback, setFeedback] = useState<TicketFeedback | null>(null);
  const [loading, setLoading] = useState(true);
  
  // OTP
  const [generatedOtp, setGeneratedOtp] = useState<string | null>(null);
  const [otpInput, setOtpInput] = useState('');
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpGenerating, setOtpGenerating] = useState(false);
  const { refreshKey } = useRealtime();
  const handleGenerateOtp = async () => {
      if (!id) return;
      setOtpGenerating(true);
      try {
        const otp = await generateAndStoreOtp(id);
        setGeneratedOtp(otp);
        toast('OTP generated. Share it with the engineer for verification.', 'success');
      } catch (err) {
        toast((err as Error).message, 'error');
      } finally {
        setOtpGenerating(false);
      }
    };
  useEffect(() => {
    if (!id) return;
    (async () => {
      try {
        const [t, h, f] = await Promise.all([
          getMyTicketDetail(id),
          listHistory(id),
          getMyFeedback(id),
        ]);
        setTicket(t);
        setHistory(h);
        setFeedback(f);
      } catch (err) {
        toast((err as Error).message, 'error');
      } finally {
        setLoading(false);
      }
    })();
  }, [id, refreshKey]);

  if (loading) return <AppShell role="customer"><LoadingScreen label="Loading ticket…" /></AppShell>;
  if (!ticket) {
    return (
      <AppShell role="customer">
        <EmptyState icon={<AlertCircle className="h-6 w-6" />} title="Ticket not found" action={<Button onClick={() => navigate('/portal/tickets')}>Back to tickets</Button>} />
      </AppShell>
    );
  }

  const allImages = history.flatMap((h) => h.image_urls ?? []);
  const isClosed = ticket.status === 'closed';
  const canLeaveFeedback = isClosed && !feedback;
  const isCompleted = ticket.status === 'completed';

  return (
    <AppShell role="customer">
      <div className="mb-4">
        <Link to="/portal/tickets" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200">
          <ArrowLeft className="h-4 w-4" /> Back to my tickets
        </Link>
      </div>

      <div className="mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="font-mono text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{ticket.ticket_code}</h1>
          <StatusBadge status={ticket.status} />
          <PriorityBadge priority={ticket.priority} />
        </div>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Created {formatDateTime(ticket.created_date)}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader title="Your complaint" />
            <CardBody>
              <p className="text-sm text-slate-700 dark:text-slate-300">{ticket.complaint}</p>
              {ticket.category && <p className="mt-2 text-xs text-slate-400">Category: {ticket.category}</p>}
              {ticket.preferred_visit_date && <p className="text-xs text-slate-400">Preferred visit: {formatDate(ticket.preferred_visit_date)}</p>}
            </CardBody>
          </Card>

            {/*<Card>
              <CardHeader 
                title="OTP verification" 
                subtitle="Generate dynamic passcodes" 
              />
               <CardBody>
                <div className="flex flex-wrap items-center gap-3">
                  <Button 
                    variant="outline" 
                    onClick={handleGenerateOtp} 
                    loading={otpGenerating}
                    disabled={isCompleted || isClosed || otpGenerating} 
                    leftIcon={<KeyRound className="h-4 w-4" />}
                  >
                    Generate OTP
                    {isCompleted && (
                    <p className="text-xs text-slate-500 mt-2">
                      OTP generation is disabled because this ticket has been completed.
                    </p>
                  )}
                  {isClosed && (
                    <p className="text-xs text-slate-500 mt-2">
                      OTP generation is disabled because this ticket has been completed.
                    </p>
                  )}
                  </Button>

                  {generatedOtp && (
                    <div className="rounded-xl bg-slate-900 px-4 py-2 font-mono text-lg font-bold tracking-widest text-white dark:bg-slate-800">
                      {generatedOtp}
                    </div>
                  )}
                </div>
              </CardBody>
          </Card> */}

          <Card>
            <CardHeader title="Attached images" subtitle={`${allImages.length} image${allImages.length === 1 ? '' : 's'}`} />
            <CardBody><ImageGallery urls={allImages} emptyText="No images attached to this ticket." /></CardBody>
          </Card>

          <TicketTimeline history={history} feedback={feedback} hideComments />

          {isClosed && (
            <Card>
              <CardHeader title="Completion report" subtitle={ticket.completion_date ? `Closed ${formatDateTime(ticket.completion_date)}` : undefined} />
              <CardBody>
                {feedback ? (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <Star key={i} className={`h-5 w-5 ${i < feedback.rating ? 'text-amber-400' : 'text-slate-300 dark:text-slate-700'}`} fill={i < feedback.rating ? 'currentColor' : 'none'} />
                      ))}
                    </div>
                    <p className="text-sm text-slate-600 dark:text-slate-300">{feedback.comments || 'No comments provided.'}</p>
                  </div>
                ) : canLeaveFeedback ? (
                  <div className="flex items-center gap-3">
                    <CheckCircle2 className="h-5 w-5 text-emerald-500" />
                    <p className="text-sm text-slate-600 dark:text-slate-300">This ticket is closed. Share your feedback.</p>
                    <Link to="/portal/feedback"><Button size="sm" leftIcon={<Star className="h-4 w-4" />}>Leave feedback</Button></Link>
                  </div>
                ) : null}
              </CardBody>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader title="Product" />
            <CardBody className="space-y-2.5 text-sm">
              <p className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100"><Package className="h-4 w-4 text-slate-400" />{ticket.product?.product_name ?? '—'}</p>
              <p className="flex items-center gap-2 text-slate-600 dark:text-slate-300"><Hash className="h-4 w-4 text-slate-400" />{ticket.product?.serial_number ?? '—'}</p>
              <p className="flex items-center gap-2 text-slate-600 dark:text-slate-300"><Package className="h-4 w-4 text-slate-400" />Model: {ticket.product?.model ?? '—'}</p>
            </CardBody>
          </Card>

          <Card>
            <CardHeader title="Assigned engineer" />
            <CardBody className="space-y-2.5 text-sm">
              {ticket.engineer ? (
                <>
                  <p className="flex items-center gap-2 font-medium text-slate-900 dark:text-slate-100">
                    <Wrench className="h-4 w-4 text-slate-400" />
                    {ticket.engineer.name}
                  </p>

                  <p className="text-slate-600 dark:text-slate-300">
                    {ticket.engineer.designation ?? '—'}
                  </p>

                  <p className="text-slate-600 dark:text-slate-300">
                    Mobile: {ticket.engineer.mobile ?? '—'}
                  </p>
                </>
              ) : (
                <p className="text-amber-600 dark:text-amber-400">
                  No engineer assigned yet. Your service team will assign one shortly.
                </p>
              )}
            </CardBody>
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
