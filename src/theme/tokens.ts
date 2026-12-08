// Centralized design tokens for the Intero app. Material-3-inspired palette
// with a professional teal/slate primary and supporting ramps.

export const statusColorMap: Record<string, { bg: string; text: string; dot: string; label: string }> = {
  active:       { bg: 'bg-emerald-50 dark:bg-emerald-950/40', text: 'text-emerald-700 dark:text-emerald-300', dot: 'bg-emerald-500', label: 'Active' },
  intermediate: { bg: 'bg-blue-50 dark:bg-blue-950/40',       text: 'text-blue-700 dark:text-blue-300',       dot: 'bg-blue-500',    label: 'Intermediate' },
  waiting:      { bg: 'bg-amber-50 dark:bg-amber-950/40',     text: 'text-amber-700 dark:text-amber-300',     dot: 'bg-amber-500',   label: 'Waiting' },
  completed:    { bg: 'bg-teal-50 dark:bg-teal-950/40',       text: 'text-teal-700 dark:text-teal-300',       dot: 'bg-teal-500',    label: 'Completed' },
  closed:       { bg: 'bg-slate-100 dark:bg-slate-800/60',    text: 'text-slate-600 dark:text-slate-300',     dot: 'bg-slate-400',   label: 'Closed' },
};

export const priorityColorMap: Record<string, { bg: string; text: string; label: string }> = {
  low:    { bg: 'bg-slate-100 dark:bg-slate-800', text: 'text-slate-600 dark:text-slate-300', label: 'Low' },
  medium: { bg: 'bg-amber-100 dark:bg-amber-950/50', text: 'text-amber-700 dark:text-amber-300', label: 'Medium' },
  high:   { bg: 'bg-rose-100 dark:bg-rose-950/50', text: 'text-rose-700 dark:text-rose-300', label: 'High' },
};

export const roleColorMap: Record<string, { bg: string; text: string; label: string }> = {
  admin:    { bg: 'bg-teal-100 dark:bg-teal-950/50', text: 'text-teal-700 dark:text-teal-300', label: 'Admin' },
  engineer: { bg: 'bg-indigo-100 dark:bg-indigo-950/50', text: 'text-indigo-700 dark:text-indigo-300', label: 'Engineer' },
};

export const transferColorMap: Record<string, { bg: string; text: string; label: string }> = {
  pending:  { bg: 'bg-amber-100 dark:bg-amber-950/50', text: 'text-amber-700 dark:text-amber-300', label: 'Pending' },
  approved: { bg: 'bg-emerald-100 dark:bg-emerald-950/50', text: 'text-emerald-700 dark:text-emerald-300', label: 'Approved' },
  rejected: { bg: 'bg-rose-100 dark:bg-rose-950/50', text: 'text-rose-700 dark:text-rose-300', label: 'Rejected' },
};
