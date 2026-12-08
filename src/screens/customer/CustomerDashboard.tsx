import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Package, ClipboardList, CheckCircle2, Star, ArrowRight, Plus, Hourglass } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { LoadingScreen } from '@/components/ui/Feedback';
import { StatusBadge, PriorityBadge } from '@/components/ui/Badge';
import {
  getMyProfile, getMyProducts, getMyTickets,
} from '@/services/customerPortalService';
import { getMyCustomerRecords } from '@/services/customerService';
import { formatDate } from '@/utils/format';
import type { Customer, Product, TicketWithRelations } from '@/types';
import { useRealtime } from '@/contexts/RealtimeProvider';

export default function CustomerDashboard() {
  const [profile, setProfile] = useState<Customer | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [tickets, setTickets] = useState<TicketWithRelations[]>([]);
  const [customerRecords, setCustomerRecords] = useState<Customer[]>([]);
  const [feedbackCount, setFeedbackCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const { refreshKey } = useRealtime();
  useEffect(() => {
    let active = true;

    (async () => {
      try {
        const [profileResult, productsResult, ticketsResult, recordsResult] = await Promise.allSettled([
          getMyProfile(),
          getMyProducts(),
          getMyTickets(),
          getMyCustomerRecords(),
        ]);

        let feedbackTotal = 0;
        if (recordsResult.status === 'fulfilled' && recordsResult.value.length > 0) {
          const customerIds = recordsResult.value.map((record) => record.id);
          const { count, error } = await supabase
            .from('ticket_feedback')
            .select('*', { count: 'exact', head: true })
            .in('customer_id', customerIds);
          if (!error) feedbackTotal = count ?? 0;
        }

        if (!active) return;

        setProfile(profileResult.status === 'fulfilled' ? profileResult.value : null);
        const loadedProducts =
          productsResult.status === 'fulfilled' ? productsResult.value : [];

        setProducts(loadedProducts);

        setProducts(productsResult.status === 'fulfilled' ? productsResult.value : []);
        setTickets(ticketsResult.status === 'fulfilled' ? ticketsResult.value : []);
        setCustomerRecords(recordsResult.status === 'fulfilled' ? recordsResult.value : []);
        setFeedbackCount(feedbackTotal);

        const failures = [profileResult, productsResult, ticketsResult, recordsResult].filter((result) => result.status === 'rejected');
        if (failures.length > 0) {
          console.error('Customer dashboard data load failed', failures);
        }
      } catch (error) {
        console.error('Customer dashboard data load failed', error);
      } finally {
        if (active) setLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [refreshKey]);

  if (loading) return <AppShell role="customer"><LoadingScreen label="Loading your dashboard…" /></AppShell>;

  const openTickets = tickets.filter((t) => t.status !== 'closed');
  const closedTickets = tickets.filter((t) => t.status === 'closed');
  const recent = tickets.slice(0, 5);

  const warehouseStats = Array.from(
  products.reduce((map, product) => {
    const warehouseId = product.warehouse?.id ?? product.warehouse_id ?? 'unknown';
    const warehouseName = product.warehouse?.name ?? 'Unassigned warehouse';
    const warehouseCode = product.warehouse?.code ?? '—';

    if (map.has(warehouseId)) {
      map.get(warehouseId)!.count += 1;
    } else {
      map.set(warehouseId, {
        id: warehouseId,
        name: warehouseName,
        code: warehouseCode,
        count: 1,
      });
    }

    return map;
  }, new Map())
).map(([_, value]) => value);
  
  const cards = [
    { label: 'Registered Products', value: products.length, to: '/portal/products', icon: <Package className="h-5 w-5" />, accent: 'text-teal-600 bg-teal-50 dark:bg-teal-950/40 dark:text-teal-300' },
    { label: 'Open Tickets', value: openTickets.length, to: '/portal/tickets', icon: <ClipboardList className="h-5 w-5" />, accent: 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300' },
    { label: 'Closed Tickets', value: closedTickets.length, to: '/portal/tickets', icon: <CheckCircle2 className="h-5 w-5" />, accent: 'text-slate-600 bg-slate-100 dark:bg-slate-800 dark:text-slate-300' },
    { label: 'Feedback Given', value: feedbackCount, to: '/portal/feedback', icon: <Star className="h-5 w-5" />, accent: 'text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300' },
  ];

  return (
    <AppShell role="customer">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">Hello, {profile?.customer_name?.split(' ')[0] ?? 'there'}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Track your products and service requests.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((c) => (
          <Link key={c.label} to={c.to} className="group">
            <Card className="transition-shadow group-hover:shadow-md">
              <div className="flex flex-col gap-3 p-4">
                <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${c.accent}`}>{c.icon}</div>
                <div>
                  <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">{c.value}</p>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{c.label}</p>
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title="Raise a complaint" subtitle="Report an issue with your product" />
          <CardBody>
            {products.length === 0 ? (
              <p className="text-sm text-slate-400">You have no registered products yet. Contact your service center.</p>
            ) : (
              <Link to="/portal/tickets">
                <Button leftIcon={<Plus className="h-4 w-4" />}>New complaint</Button>
              </Link>
            )}
          </CardBody>
        </Card>

        <Card>
  <CardHeader
    title="Your Warehouses"
    subtitle="Products registered across warehouses"
  />

  <CardBody>
    {warehouseStats.length === 0 ? (
      <p className="text-sm text-slate-400">
        No warehouses found.
      </p>
    ) : (
      <div className="space-y-3">
        {warehouseStats.map((warehouse) => (
          <div
            key={warehouse.id}
            className="flex items-center justify-between rounded-xl border border-slate-200 px-4 py-3 dark:border-slate-700"
          >
            <div>
              <p className="font-medium text-slate-900 dark:text-slate-100">
                {warehouse.name}
              </p>

              <p className="text-xs text-slate-500">
                {warehouse.code}
              </p>
            </div>

            <div className="text-right">
              <p className="text-xl font-bold text-teal-600">
                {warehouse.count}
              </p>

              <p className="text-xs text-slate-400">
                Product{warehouse.count !== 1 ? "s" : ""}
              </p>
            </div>
          </div>
        ))}
      </div>
    )}
  </CardBody>
</Card>
      </div>

      <Card className="mt-8">
        <CardHeader
          title="Recent tickets"
          action={<Link to="/portal/tickets" className="inline-flex items-center gap-1 text-sm font-medium text-teal-600 hover:text-teal-700 dark:text-teal-400">View all <ArrowRight className="h-4 w-4" /></Link>}
        />
        {recent.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <Hourglass className="mx-auto h-8 w-8 text-slate-300 dark:text-slate-700" />
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">No tickets yet.</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {recent.map((t) => (
              <Link key={t.id} to={`/portal/tickets/${t.id}`} className="flex items-center justify-between px-5 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-sm font-semibold text-slate-900 dark:text-slate-100">{t.ticket_code}</span>
                    <StatusBadge status={t.status} />
                    <PriorityBadge priority={t.priority} />
                  </div>
                  <p className="mt-0.5 truncate text-sm text-slate-500 dark:text-slate-400">{t.complaint}</p>
                  <p className="mt-0.5 text-xs text-slate-400">{t.product?.product_name} · {formatDate(t.updated_date)}</p>
                </div>
                <ArrowRight className="ml-3 h-4 w-4 shrink-0 text-slate-300 dark:text-slate-600" />
              </Link>
            ))}
          </div>
        )}
      </Card>
    </AppShell>
  );
}
