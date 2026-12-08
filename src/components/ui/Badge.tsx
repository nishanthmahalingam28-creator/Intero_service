import type { ReactNode } from 'react';

interface BadgeProps {
  children: ReactNode;
  className?: string;
  dot?: boolean;
  dotClass?: string;
}

export function Badge({ children, className = '', dot = false, dotClass = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${dotClass}`} />}
      {children}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, { bg: string; text: string; dot: string; label: string }> = {
    pending:      { bg: 'bg-slate-100 dark:bg-slate-800/60',    text: 'text-slate-600 dark:text-slate-300',     dot: 'bg-slate-400',   label: 'Pending' },
    active:       { bg: 'bg-emerald-50 dark:bg-emerald-950/40', text: 'text-emerald-700 dark:text-emerald-300', dot: 'bg-emerald-500', label: 'Active' },
    intermediate: { bg: 'bg-blue-50 dark:bg-blue-950/40',       text: 'text-blue-700 dark:text-blue-300',       dot: 'bg-blue-500',    label: 'In Progress' },
    waiting:      { bg: 'bg-amber-50 dark:bg-amber-950/40',     text: 'text-amber-700 dark:text-amber-300',     dot: 'bg-amber-500',   label: 'Waiting' },
    completed:    { bg: 'bg-teal-50 dark:bg-teal-950/40',       text: 'text-teal-700 dark:text-teal-300',       dot: 'bg-teal-500',    label: 'Completed' },
    closed:       { bg: 'bg-slate-100 dark:bg-slate-800/60',    text: 'text-slate-600 dark:text-slate-300',     dot: 'bg-slate-400',   label: 'Closed' },
    cancelled:    { bg: 'bg-red-50 dark:bg-rose-950/40',       text: 'text-red-700 dark:text-rose-300',       dot: 'bg-red-500',    label: 'Cancelled' },
  };
  const s = map[status] ?? map.active;
  return (
    <Badge className={`${s.bg} ${s.text}`} dot dotClass={s.dot}>
      {s.label}
    </Badge>
  );
}

export function PriorityBadge({ priority }: { priority: string }) {
  const map: Record<string, { bg: string; text: string; label: string }> = {
    low:    { bg: 'bg-slate-100 dark:bg-slate-800', text: 'text-slate-600 dark:text-slate-300', label: 'Low' },
    medium: { bg: 'bg-amber-100 dark:bg-amber-950/50', text: 'text-amber-700 dark:text-amber-300', label: 'Medium' },
    high:   { bg: 'bg-rose-100 dark:bg-rose-950/50', text: 'text-rose-700 dark:text-rose-300', label: 'High' },
  };
  const p = map[priority] ?? map.low;
  return <Badge className={`${p.bg} ${p.text}`}>{p.label}</Badge>;
}

export function RoleBadge({ role }: { role: string }) {
  const map: Record<string, { bg: string; text: string; label: string }> = {
    super_admin: { bg: 'bg-violet-100 dark:bg-violet-950/50', text: 'text-violet-700 dark:text-violet-300', label: 'Super Admin' },
    admin:       { bg: 'bg-teal-100 dark:bg-teal-950/50',     text: 'text-teal-700 dark:text-teal-300',     label: 'Admin' },
    engineer:    { bg: 'bg-indigo-100 dark:bg-indigo-950/50', text: 'text-indigo-700 dark:text-indigo-300', label: 'Engineer' },
    customer:    { bg: 'bg-sky-100 dark:bg-sky-950/50',       text: 'text-sky-700 dark:text-sky-300',       label: 'Customer' },
  };
  const r = map[role] ?? map.engineer;
  return <Badge className={`${r.bg} ${r.text}`}>{r.label}</Badge>;
}
