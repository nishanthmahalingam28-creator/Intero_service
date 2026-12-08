import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, Users, ClipboardList, Wrench, Package, Hash, Phone } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { EmptyState, LoadingScreen } from '@/components/ui/Feedback';
import { Badge } from '@/components/ui/Badge';
import { supabase } from '@/lib/supabase';
import { useToast } from '@/hooks/useToast';
import type { Customer, Ticket, Profile, Product } from '@/types';

interface SearchResult {
  type: 'customer' | 'ticket' | 'engineer' | 'product';
  id: string;
  label: string;
  sub: string;
  to: string;
}

export default function GlobalSearch() {
  const { toast } = useToast();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);

  const runSearch = async () => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) {
      toast('Enter at least 2 characters.', 'info');
      return;
    }
    setLoading(true);
    setSearched(false);
    try {
      const [customers, tickets, engineers, products] = await Promise.all([
        supabase.from('customers').select('id, customer_name, mobile, customer_code').ilike('customer_name', `%${q}%`).limit(5),
        supabase.from('tickets').select('id, ticket_code, complaint').ilike('ticket_code', `%${q}%`).limit(5),
        supabase.from('profiles').select('id, name, email').eq('role', 'engineer').ilike('name', `%${q}%`).limit(5),
        supabase.from('products').select('id, product_name, serial_number, model').or(`serial_number.ilike.%${q}%,product_name.ilike.%${q}%`).limit(5),
      ]);

      const out: SearchResult[] = [];
      for (const c of (customers.data ?? []) as Customer[]) {
        out.push({ type: 'customer', id: c.id, label: c.customer_name, sub: `${c.customer_code} · ${c.mobile}`, to: `/super/customers` });
      }
      for (const t of (tickets.data ?? []) as Ticket[]) {
        out.push({ type: 'ticket', id: t.id, label: t.ticket_code, sub: t.complaint.slice(0, 60), to: `/super/tickets/${t.id}` });
      }
      for (const e of (engineers.data ?? []) as Profile[]) {
        out.push({ type: 'engineer', id: e.id, label: e.name, sub: e.username, to: `/super/engineers` });
      }
      for (const p of (products.data ?? []) as Product[]) {
        out.push({ type: 'product', id: p.id, label: p.product_name, sub: `Serial: ${p.serial_number ?? '—'} · Model: ${p.model ?? '—'}`, to: `/super/customers` });
      }
      setResults(out);
      setSearched(true);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const iconFor = (type: SearchResult['type']) => {
    const map = {
      customer: <Users className="h-4 w-4 text-violet-500" />,
      ticket: <ClipboardList className="h-4 w-4 text-blue-500" />,
      engineer: <Wrench className="h-4 w-4 text-indigo-500" />,
      product: <Package className="h-4 w-4 text-teal-500" />,
    };
    return map[type];
  };

  const grouped = results.reduce<Record<string, SearchResult[]>>((acc, r) => {
    (acc[r.type] ??= []).push(r);
    return acc;
  }, {});
  const groupLabels: Record<string, string> = { customer: 'Customers', ticket: 'Tickets', engineer: 'Engineers', product: 'Products' };

  return (
    <AppShell role="super_admin">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Global Search</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Search across customers, tickets, engineers, and products.</p>
      </div>

      <Card className="mb-4">
        <CardBody>
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && runSearch()}
              placeholder="Search by name, phone, ticket, engineer, product, or serial number…"
              className="pl-10 text-base"
            />
          </div>
        </CardBody>
      </Card>

      {loading ? (
        <LoadingScreen label="Searching…" />
      ) : searched && results.length === 0 ? (
        <Card><EmptyState icon={<Search className="h-6 w-6" />} title="No matches" description={`No results for "${query}".`} /></Card>
      ) : (
        <div className="space-y-4">
          {Object.entries(grouped).map(([type, items]) => (
            <Card key={type}>
              <CardHeader title={groupLabels[type]} subtitle={`${items.length} match${items.length === 1 ? '' : 'es'}`} />
              <CardBody className="space-y-2">
                {items.map((r) => (
                  <Link key={`${r.type}-${r.id}`} to={r.to} className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 hover:border-teal-300 hover:bg-teal-50/50 dark:border-slate-800 dark:hover:bg-teal-950/20">
                    {iconFor(r.type)}
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-slate-900 dark:text-slate-100">{r.label}</p>
                      <p className="truncate text-xs text-slate-500 dark:text-slate-400">{r.sub}</p>
                    </div>
                    <Badge className="bg-slate-100 capitalize text-slate-600 dark:bg-slate-800 dark:text-slate-300">{r.type}</Badge>
                  </Link>
                ))}
              </CardBody>
            </Card>
          ))}
        </div>
      )}
    </AppShell>
  );
}
