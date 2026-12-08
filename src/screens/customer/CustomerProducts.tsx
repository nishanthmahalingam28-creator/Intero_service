import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Package, Plus } from 'lucide-react';
import { AppShell } from '@/components/layout/AppShell';
import { Card, CardHeader, CardBody } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { EmptyState, LoadingScreen } from '@/components/ui/Feedback';
import { getMyProducts } from '@/services/customerPortalService';
import { formatDate } from '@/utils/format';
import { getWarrantyEndDate, getWarrantyStatus, WARRANTY_STATUS_LABEL, type WarrantyStatus } from '@/utils/warranty';
import type { Product } from '@/types';

function WarrantyBadge({ product }: { product: Product }) {
  const status = getWarrantyStatus(product);
  const map: Record<WarrantyStatus, { bg: string; text: string }> = {
    active:   { bg: 'bg-emerald-50 dark:bg-emerald-950/40', text: 'text-emerald-700 dark:text-emerald-300' },
    expiring: { bg: 'bg-amber-50 dark:bg-amber-950/40',     text: 'text-amber-700 dark:text-amber-300' },
    expired:  { bg: 'bg-rose-50 dark:bg-rose-950/40',       text: 'text-rose-700 dark:text-rose-300' },
    none:     { bg: 'bg-slate-100 dark:bg-slate-800/60',    text: 'text-slate-500 dark:text-slate-400' },
  };
  const s = map[status];
  return <Badge className={`${s.bg} ${s.text}`}>{WARRANTY_STATUS_LABEL[status]}</Badge>;
}

export default function CustomerProducts() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        setProducts(await getMyProducts());
      } catch {
        // non-fatal
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const groupedProducts = useMemo(() => {
    return products.reduce<Record<string, { id: string; name: string; code: string; items: Product[] }>>((acc, product) => {
      const warehouse = product.warehouse ?? null;
      const warehouseId = warehouse?.id ?? product.warehouse_id ?? 'unknown';
      const warehouseName = warehouse?.name ?? 'Unassigned warehouse';
      const warehouseCode = warehouse?.code ?? '—';

      if (!acc[warehouseId]) {
        acc[warehouseId] = {
          id: warehouseId,
          name: warehouseName,
          code: warehouseCode,
          items: [],
        };
      }

      acc[warehouseId].items.push(product);
      return acc;
    }, {});
  }, [products]);

  if (loading) return <AppShell role="customer"><LoadingScreen label="Loading your products…" /></AppShell>;

  return (
    <AppShell role="customer">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">My Products</h1>
          {/* <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Products registered under your phone number.</p> */}
        </div>
        <Link to="/portal/tickets">
          <Button leftIcon={<Plus className="h-4 w-4" />}>Raise complaint</Button>
        </Link>
      </div>

      {products.length === 0 ? (
        <Card>
          <EmptyState icon={<Package className="h-6 w-6" />} title="No products yet" description="Products registered under your phone number will appear here. Contact your service center if you expect to see products." />
        </Card>
      ) : (
        <div className="space-y-6">
          {Object.values(groupedProducts).map((group) => (
            <div key={group.id}>
              <div className="mb-3 flex items-center gap-2">
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{group.name}</h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500 dark:bg-slate-800 dark:text-slate-400">{group.code}</span>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {group.items.map((p) => (
                  <Card key={p.id}>
                    <CardBody>
                      <div className="flex items-start justify-between">
                        <div className="flex items-center gap-3">
                          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-600 dark:bg-teal-950/40 dark:text-teal-300">
                            <Package className="h-5 w-5" />
                          </div>
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-slate-100">{p.product_name}</p>
                            <p className="text-xs text-slate-400">{p.product_code}</p>
                          </div>
                        </div>
                        <WarrantyBadge product={p} />
                      </div>
                      <div className="mt-4 space-y-1.5 text-sm text-slate-600 dark:text-slate-300">
                        <p className="flex items-center justify-between"><span className="text-slate-400">Brand</span><span>{p.brand ?? '—'}</span></p>
                        <p className="flex items-center justify-between"><span className="text-slate-400">Model</span><span>{p.model ?? '—'}</span></p>
                        <p className="flex items-center justify-between"><span className="text-slate-400">Serial</span><span className="font-mono text-xs">{p.serial_number ?? '—'}</span></p>
                        <p className="flex items-center justify-between"><span className="text-slate-400">Purchased</span><span>{formatDate(p.purchase_date)}</span></p>
                        <p className="flex items-center justify-between"><span className="text-slate-400">Installed</span><span>{formatDate(p.installation_date)}</span></p>
                        <p className="flex items-center justify-between"><span className="text-slate-400">Warranty expiry</span><span>{(() => {const end = getWarrantyEndDate(p); return end ? formatDate(end.toISOString()) : '—';})()}</span></p>
                      </div>
                    </CardBody>
                  </Card>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
