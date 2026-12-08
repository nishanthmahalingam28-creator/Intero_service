import { ImageOff, ArrowRight, Star } from 'lucide-react';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { StatusBadge } from '@/components/ui/Badge';
import { formatDateTime } from '@/utils/format';
import type { TicketFeedback, TicketHistory } from '@/types';

interface HistoryRow extends TicketHistory {
  updater?: { name: string } | null;
}

export interface AssignmentEntry {
  id: string;
  request_date: string;
  reason: string | null;
  from_engineer_profile?: { name: string } | null;
  to_engineer_profile?: { name: string } | null;
  decided_by_profile?: {
  name: string;
  role: string;
} | null;
}

const REASSIGN_PREFIX = 'Reassigned engineer.';
const isReassignHistory = (row: HistoryRow) =>
  !!row.comments && row.comments.startsWith(REASSIGN_PREFIX);

type MergedEntry =
  | { kind: 'history'; date: string; row: HistoryRow }
  | { kind: 'assignment'; date: string; row: AssignmentEntry }
  | { kind: 'feedback'; date: string; row: TicketFeedback };

interface TicketTimelineProps {
  history: HistoryRow[];
  assignments?: AssignmentEntry[];
  feedback?: TicketFeedback | null;
  hideComments?: boolean;
}

export function TicketTimeline({ history, assignments = [], feedback = null, hideComments = false }: TicketTimelineProps) {
  const hasAssignments = assignments.length > 0;
  const filteredHistory = hasAssignments
    ? history.filter((h) => !isReassignHistory(h))
    : history;

  const entries: MergedEntry[] = [
    ...filteredHistory.map((h) => ({ kind: 'history' as const, date: h.updated_date, row: h })),
    ...assignments.map((a) => ({ kind: 'assignment' as const, date: a.request_date, row: a })),
    ...(feedback ? [{ kind: 'feedback' as const, date: feedback.created_at, row: feedback }] : []),
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const count = entries.length;

  if (count === 0) {
    return (
      <Card>
        <CardHeader title="Ticket timeline" />
        <CardBody>
          <p className="text-sm text-slate-400">No history yet.</p>
        </CardBody>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader title="Ticket timeline" subtitle={`${count} update${count === 1 ? '' : 's'}`} />
      <CardBody>
        <ol className="relative space-y-5 border-l border-slate-200 pl-6 dark:border-slate-800">
          {entries.map((e) =>
            e.kind === 'history' ? (
              <li key={`h-${e.row.id}`} className="relative">
                <span className="absolute -left-[1.65rem] flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-white bg-teal-500 dark:border-slate-900" />
                <div className="flex flex-wrap items-center gap-2">
                  {e.row.status && <StatusBadge status={e.row.status} />}
                  <span className="text-xs text-slate-400">{formatDateTime(e.row.updated_date)}</span>
                </div>
                {!hideComments && e.row.comments && (
                  <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300">{e.row.comments}</p>
                )}
                {e.row.updater && (
                  <p className="mt-1 text-xs text-slate-400">by {e.row.updater.name}</p>
                )}
                {e.row.image_urls && e.row.image_urls.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {e.row.image_urls.map((url, idx) => (
                      <a key={idx} href={url} target="_blank" rel="noopener noreferrer" className="block">
                        <img
                          src={url}
                          alt={`Attachment ${idx + 1}`}
                          className="h-20 w-20 rounded-lg border border-slate-200 object-cover dark:border-slate-800"
                          onError={(ev) => {
                            (ev.currentTarget as HTMLImageElement).style.display = 'none';
                          }}
                        />
                      </a>
                    ))}
                  </div>
                )}
              </li>
            ) : e.kind === 'feedback' ? (
              <li key={`f-${e.row.id}`} className="relative">
                <span className="absolute -left-[1.65rem] flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-white bg-amber-500 dark:border-slate-900" />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
                    Customer feedback
                  </span>
                  <span className="text-xs text-slate-400">{formatDateTime(e.row.created_at)}</span>
                </div>
                <div className="mt-2 flex items-center gap-1">
                  {Array.from({ length: 5 }).map((_, index) => (
                    <Star key={index} className={`h-4 w-4 ${index < e.row.rating ? 'text-amber-400' : 'text-slate-300 dark:text-slate-700'}`} fill={index < e.row.rating ? 'currentColor' : 'none'} />
                  ))}
                </div>
                {e.row.comments && (
                  <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">{e.row.comments}</p>
                )}
              </li>
            ) : (
              <li key={`a-${e.row.id}`} className="relative">
                <span className="absolute -left-[1.65rem] flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-white bg-indigo-500 dark:border-slate-900" />
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300">
                    Reassigned
                  </span>
                  <span className="text-xs text-slate-400">{formatDateTime(e.row.request_date)}</span>
                </div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-sm">
                  <span className="font-medium text-slate-900 dark:text-slate-100">{e.row.from_engineer_profile?.name ?? 'Unassigned'}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                  <span className="font-medium text-slate-900 dark:text-slate-100">{e.row.to_engineer_profile?.name ?? 'Any engineer'}</span>
                </div>
                {e.row.reason && (
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{e.row.reason}</p>
                )}
                {e.row.decided_by_profile && (
                 <p className="mt-0.5 text-xs text-slate-400">
  by {e.row.decided_by_profile?.name}
</p>
                )}
              </li>
            )
          )}
        </ol>
      </CardBody>
    </Card>
  );
}

export function ImageGallery({ urls, emptyText = 'No images.' }: { urls: string[]; emptyText?: string }) {
  if (!urls || urls.length === 0) {
    return (
      <div className="flex items-center gap-2 rounded-xl border border-dashed border-slate-200 px-4 py-6 text-sm text-slate-400 dark:border-slate-800">
        <ImageOff className="h-4 w-4" /> {emptyText}
      </div>
    );
  }
  return (
    <div className="flex flex-wrap gap-2">
      {urls.map((url, idx) => (
        <a key={idx} href={url} target="_blank" rel="noopener noreferrer">
          <img
            src={url}
            alt={`Image ${idx + 1}`}
            className="h-24 w-24 rounded-lg border border-slate-200 object-cover dark:border-slate-800"
            onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; }}
          />
        </a>
      ))}
    </div>
  );
}
