import { useEffect, useMemo, useState } from "react";
import {
  Search,
  Users,
  Building2,
  ChevronRight,
  Pencil,
  Eye,
  ShieldCheck,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { EmptyState, LoadingScreen } from "@/components/ui/Feedback";
import { Modal } from "@/components/ui/Feedback";
import { listWarehousesWithCounts } from "@/services/engineerService";
import {
  updateCustomer,
  extendProductWarranty,
} from "@/services/customerService";
import { supabase } from "@/lib/supabase";
import { formatDate } from "@/utils/format";
import { useToast } from "@/hooks/useToast";
import type { Warehouse, CustomerWithProducts } from "@/types";

interface CustomerRow extends CustomerWithProducts {
  warehouse_name?: string;
  warehouse_code?: string;
}

export default function SuperAdminCustomers() {
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [whFilter, setWhFilter] = useState("");

  const { toast } = useToast();

  const [editCustomer, setEditCustomer] = useState<CustomerRow | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editSaving, setEditSaving] = useState(false);
  const [viewCustomer, setViewCustomer] = useState<CustomerRow | null>(null);
  const [viewProductsOpen, setViewProductsOpen] = useState(false);
  const [viewProductsLoading, setViewProductsLoading] = useState(false);
  const [viewProducts, setViewProducts] = useState<any[]>([]);

  const [warrantyExtendingProduct, setWarrantyExtendingProduct] = useState<
    any | null
  >(null);

  const [warrantyExtendForm, setWarrantyExtendForm] = useState({
    extraMonths: "",
    reason: "",
  });

  const [warrantyExtending, setWarrantyExtending] = useState(false);
  const [editForm, setEditForm] = useState({
    name: "",
    mobile: "",
    email: "",
    address: "",
  });

  useEffect(() => {
    (async () => {
      try {
        const [whs] = await Promise.all([listWarehousesWithCounts()]);
        setWarehouses(whs);
        const { data, error } = await supabase
          .from("customers")
          .select(
            "*, warehouse:warehouses(id,name,code), products:products!products_customer_id_fkey(*)",
          )
          .eq("is_deleted", false)
          .order("created_at", { ascending: false });
        if (error) throw new Error(error.message);
        setCustomers((data ?? []) as unknown as CustomerRow[]);
      } catch {
        // non-fatal
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return customers.filter((c) => {
      if (whFilter && c.warehouse_id !== whFilter) return false;
      if (!q) return true;
      return (
        c.customer_name.toLowerCase().includes(q) ||
        c.mobile.toLowerCase().includes(q) ||
        c.customer_code.toLowerCase().includes(q) ||
        (c.email?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [customers, search, whFilter]);
  const openEditCustomer = (customer: CustomerRow) => {
    setEditCustomer(customer);

    setEditForm({
      name: customer.customer_name,
      mobile: customer.mobile,
      email: customer.email ?? "",
      address: customer.address ?? "",
    });

    setEditOpen(true);
  };
  const openViewProducts = async (customer: CustomerRow) => {
    setViewCustomer(customer);
    setViewProductsOpen(true);
    setViewProductsLoading(true);

    try {
      const { data, error } = await supabase
        .from("products")
        .select(
          `
        id,
        customer_id,
        product_name,
        purchase_date,
        installation_date,
        installation_status,
        warehouse_id,
        warehouse:warehouses(
          id,
          name,
          code
        ),
        warranties(
          id,
          product_id,
          end_date
        )
      `,
        )
        .eq("customer_id", customer.id)
        .eq("is_deleted", false)
        .order("created_at", { ascending: false });

      if (error) {
        throw new Error(error.message);
      }

      const products = (data ?? []).map((product: any) => {
        const warranties = Array.isArray(product.warranties)
          ? product.warranties
          : [];

        // Take the latest / maximum warranty end date
        const latestWarrantyEnd =
          warranties.length > 0
            ? ([...warranties]
                .filter((w) => w.end_date)
                .sort(
                  (a, b) =>
                    new Date(b.end_date).getTime() -
                    new Date(a.end_date).getTime(),
                )[0]?.end_date ?? null)
            : null;

        return {
          ...product,
          warranty_expiry_date: latestWarrantyEnd,
        };
      });

      setViewProducts(products);
    } catch (err) {
      toast(
        (err as Error).message || "Failed to load customer products.",
        "error",
      );
      setViewProducts([]);
    } finally {
      setViewProductsLoading(false);
    }
  };
  const openWarrantyExtend = (product: any) => {
    setWarrantyExtendingProduct(product);

    setWarrantyExtendForm({
      extraMonths: "",
      reason: "",
    });
  };
  const handleWarrantyExtend = async () => {
    if (!warrantyExtendingProduct) return;

    const months = Number(warrantyExtendForm.extraMonths);

    if (!months || months <= 0) {
      toast("Extension months must be greater than 0.", "error");
      return;
    }

    setWarrantyExtending(true);

    try {
      await extendProductWarranty(warrantyExtendingProduct.id, {
        extraMonths: months,
        reason: warrantyExtendForm.reason.trim() || undefined,
        createdBy: null,
      });

      toast("Warranty extended successfully.", "success");

      setWarrantyExtendingProduct(null);

      // Refresh the products shown in the View popup
      if (viewCustomer) {
        await openViewProducts(viewCustomer);
      }
    } catch (err) {
      toast((err as Error).message || "Failed to extend warranty.", "error");
    } finally {
      setWarrantyExtending(false);
    }
  };
  const handleEditCustomer = async () => {
    if (!editCustomer) return;

    if (
      !editForm.name.trim() ||
      !editForm.mobile.trim() ||
      !editForm.email.trim() ||
      !editForm.address.trim()
    ) {
      toast("Customer name, mobile, email, and address are required.", "error");
    }

    setEditSaving(true);

    try {
      const updated = await updateCustomer(editCustomer.id, {
        customerName: editForm.name.trim(),
        mobile: editForm.mobile.trim(),
        email: editForm.email.trim(),
        address: editForm.address.trim(),
      });

      setCustomers((current) =>
        current.map((customer) =>
          customer.id === updated.id ? { ...customer, ...updated } : customer,
        ),
      );

      toast("Customer details updated successfully.", "success");

      setEditOpen(false);
      setEditCustomer(null);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setEditSaving(false);
    }
  };

  if (loading)
    return (
      <AppShell role="super_admin">
        <LoadingScreen label="Loading customers…" />
      </AppShell>
    );

  return (
    <AppShell role="super_admin">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          All Customers
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          View customers across all branches.
        </p>
      </div>

      <Card className="mb-4">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by name, mobile, code, email…"
              className="pl-9"
            />
          </div>
          <Select
            value={whFilter}
            onChange={(e) => setWhFilter(e.target.value)}
            className="sm:w-56"
          >
            <option value="">All branches</option>
            {warehouses.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name} ({w.code})
              </option>
            ))}
          </Select>
        </div>
      </Card>

      <Card>
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="No customers found"
            description="Adjust your search or filters."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium">Mobile</th>
                  <th className="px-5 py-3 font-medium">Branch</th>
                  <th className="px-5 py-3 font-medium">Products</th>
                  <th className="px-5 py-3 font-medium">Created</th>
                  <th className="px-5 py-3 font-medium">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((c) => (
                  <tr
                    key={c.id}
                    className="text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {c.customer_name}
                      </p>
                      <p className="text-xs text-slate-400">
                        {c.customer_code}
                      </p>
                    </td>
                    <td className="px-5 py-3">{c.mobile}</td>
                    <td className="px-5 py-3">
                      <span className="inline-flex items-center gap-1.5 text-xs">
                        <Building2 className="h-3.5 w-3.5 text-slate-400" />
                        {c.warehouse?.name ?? "—"}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <Badge className="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                        {c.products?.length ?? 0}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-xs text-slate-400">
                      {formatDate(c.created_at)}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-4">
                        {/* View */}
                        <button
                          type="button"
                          onClick={() => openViewProducts(c)}
                          className="inline-flex items-center gap-1 font-medium text-blue-600 hover:text-blue-700"
                        >
                          <Eye className="h-4 w-4" />
                          View
                        </button>

                        {/* Edit */}
                        <button
                          type="button"
                          onClick={() => openEditCustomer(c)}
                          className="inline-flex items-center gap-1 font-medium text-teal-600 hover:text-teal-700"
                        >
                          Edit
                          <ChevronRight className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal
        open={editOpen}
        onClose={() => {
          if (!editSaving) {
            setEditOpen(false);
            setEditCustomer(null);
          }
        }}
        title="Edit Customer"
        size="lg"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setEditOpen(false);
                setEditCustomer(null);
              }}
              disabled={editSaving}
            >
              Cancel
            </Button>

            <Button onClick={handleEditCustomer} loading={editSaving}>
              Save changes
            </Button>
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Customer name" required>
            <Input
              value={editForm.name}
              onChange={(e) =>
                setEditForm({
                  ...editForm,
                  name: e.target.value,
                })
              }
            />
          </Field>

          <Field label="Mobile" required>
            <Input
              value={editForm.mobile}
              onChange={(e) =>
                setEditForm({
                  ...editForm,
                  mobile: e.target.value,
                })
              }
            />
          </Field>

          <Field label="Email" required>
            <Input
              type="email"
              value={editForm.email}
              onChange={(e) =>
                setEditForm({
                  ...editForm,
                  email: e.target.value,
                })
              }
            />
          </Field>

          <Field label="Branch">
            <Input
              value={editCustomer?.warehouse?.name ?? "Not assigned"}
              disabled
              className="w-full !border-slate-300 !bg-slate-200 !text-slate-500 !opacity-100 cursor-not-allowed dark:!border-slate-700 dark:!bg-slate-700 dark:!text-slate-400"
            />
          </Field>
        </div>

        <div className="mt-3">
          <Field label="Address" required>
            <Input
              value={editForm.address}
              onChange={(e) =>
                setEditForm({
                  ...editForm,
                  address: e.target.value,
                })
              }
            />
          </Field>
        </div>
      </Modal>
      {/* View Customer Products */}
      <Modal
        open={viewProductsOpen}
        onClose={() => {
          if (!warrantyExtendingProduct) {
            setViewProductsOpen(false);
            setViewCustomer(null);
            setViewProducts([]);
          }
        }}
        title={
          viewCustomer
            ? `Products — ${viewCustomer.customer_name}`
            : "Customer Products"
        }
        size="lg"
        footer={
          <Button
            variant="outline"
            onClick={() => {
              setViewProductsOpen(false);
              setViewCustomer(null);
              setViewProducts([]);
            }}
          >
            Close
          </Button>
        }
      >
        {viewProductsLoading ? (
          <LoadingScreen label="Loading products…" />
        ) : viewProducts.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            This customer has no registered products.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50">
                <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-3">Warehouse Name</th>

                  <th className="px-4 py-3">Product Name</th>

                  <th className="px-4 py-3">Purchase Date</th>

                  <th className="px-4 py-3">Installed Date</th>

                  <th className="px-4 py-3">Warranty Expiry</th>

                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {viewProducts.map((product) => (
                  <tr
                    key={product.id}
                    className="text-slate-700 dark:text-slate-300"
                  >
                    {/* Warehouse */}
                    <td className="px-4 py-3">
                      {product.warehouse?.name ?? "—"}
                    </td>

                    {/* Product */}
                    <td className="px-4 py-3">
                      <span className="font-medium text-slate-900 dark:text-slate-100">
                        {product.product_name ?? "—"}
                      </span>
                    </td>

                    {/* Purchase Date */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      {product.purchase_date
                        ? formatDate(product.purchase_date)
                        : "—"}
                    </td>

                    {/* Installed Date */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      {product.installation_date
                        ? formatDate(product.installation_date)
                        : "—"}
                    </td>

                    {/* Warranty Expiry */}
                    <td className="px-4 py-3 whitespace-nowrap">
                      {product.warranty_expiry_date
                        ? formatDate(product.warranty_expiry_date)
                        : "—"}
                    </td>

                    {/* Action */}
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="sm"
                        onClick={() => openWarrantyExtend(product)}
                        leftIcon={<ShieldCheck className="h-4 w-4" />}
                      >
                        Extend
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
      {/* Extend Warranty */}
      {warrantyExtendingProduct && (
        <Modal
          open={!!warrantyExtendingProduct}
          onClose={() => {
            if (!warrantyExtending) {
              setWarrantyExtendingProduct(null);
            }
          }}
          title="Extend Warranty"
          size="md"
          footer={
            <>
              <Button
                variant="outline"
                onClick={() => setWarrantyExtendingProduct(null)}
                disabled={warrantyExtending}
              >
                Cancel
              </Button>

              <Button
                onClick={handleWarrantyExtend}
                loading={warrantyExtending}
              >
                Extend Warranty
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            {/* Product information */}
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {warrantyExtendingProduct.product_name}
              </p>

              <p className="mt-1 text-xs text-slate-500">
                Warehouse: {warrantyExtendingProduct.warehouse?.name ?? "—"}
              </p>

              <p className="text-xs text-slate-500">
                Current expiry:{" "}
                {warrantyExtendingProduct.warranty_expiry_date
                  ? formatDate(warrantyExtendingProduct.warranty_expiry_date)
                  : "No warranty"}
              </p>
            </div>

            {/* Extension months */}
            <Field
              label="Extension months"
              required
              hint="Extra months added beyond the current warranty."
            >
              <Input
                type="number"
                min="1"
                value={warrantyExtendForm.extraMonths}
                onChange={(e) =>
                  setWarrantyExtendForm({
                    ...warrantyExtendForm,
                    extraMonths: e.target.value,
                  })
                }
                placeholder="e.g. 6"
              />
            </Field>

            {/* Reason */}
            <Field
              label="Reason"
              hint="Optional note for why the warranty is being extended."
            >
              <Input
                value={warrantyExtendForm.reason}
                onChange={(e) =>
                  setWarrantyExtendForm({
                    ...warrantyExtendForm,
                    reason: e.target.value,
                  })
                }
                placeholder="e.g. Customer purchased extended care plan"
              />
            </Field>
          </div>
        </Modal>
      )}
    </AppShell>
  );
}
