import { useEffect, useMemo, useState } from "react";
import TicketStatusDonut from "@/components/TicketStatusDonut";
import { Link } from "react-router-dom";
import {
  Warehouse as WarehouseIcon,
  Users,
  Wrench,
  ClipboardList,
  Activity,
  Hourglass,
  CheckCircle2,
  Archive,
  TrendingUp,
  ArrowRight,
  Clock3,
  RefreshCw,
  PauseCircle,
  ShieldCheck,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Textarea } from "@/components/ui/Input";
import { Modal, LoadingScreen } from "@/components/ui/Feedback";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { supabase } from "@/lib/supabase";
import { extendProductWarranty } from "@/services/customerService";
import { useAuth } from "@/contexts/AuthContext";
import {
  listWarehousesWithCounts,
  type WarehouseWithCounts,
} from "@/services/engineerService";
import { formatDate } from "@/utils/format";

interface TicketCounts {
  finished: number;
  pendingTotal: number;
  total: number;
  pending: number;
  active: number;
  intermediate: number;
  waiting: number;
  completed: number;
  closed: number;
  cancelled: number;
  installationPending: number;
  today: number;
  pendingTask: number;
  readyToDispatch: number;
  sparesReady: number;
  engineerNotAssigned: number;
}

export default function SuperAdminDashboard() {
  const [warehouses, setWarehouses] = useState<WarehouseWithCounts[]>([]);
  const [ticketCounts, setTicketCounts] = useState<TicketCounts | null>(null);
  const [adminCount, setAdminCount] = useState(0);
  const [engineerCount, setEngineerCount] = useState(0);
  const [todayTaskCount, setTodayTaskCount] = useState(0);
  const [pendingTaskCount, setPendingTaskCount] = useState(0);
  const [warrantyExpiringCount, setWarrantyExpiringCount] = useState(0);
  const [customerCount, setCustomerCount] = useState(0);
  const { profile } = useAuth();
  const [topEngineers, setTopEngineers] = useState<
    { name: string; closed: number }[]
  >([]);
  const [monthly, setMonthly] = useState<{ month: string; count: number }[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const [installationPendingOpen, setInstallationPendingOpen] = useState(false);
  const [warrantyExpiringOpen, setWarrantyExpiringOpen] = useState(false);
  const [warrantyNotWillingCount, setWarrantyNotWillingCount] = useState(0);

  const [warrantyNotWillingOpen, setWarrantyNotWillingOpen] = useState(false);

  const [warrantyNotWillingProducts, setWarrantyNotWillingProducts] = useState<
    any[]
  >([]);
  const [warrantyExpiringProducts, setWarrantyExpiringProducts] = useState<
    any[]
  >([]);

  const [warrantyExtendingProduct, setWarrantyExtendingProduct] = useState<
    any | null
  >(null);

  const [warrantyExtendForm, setWarrantyExtendForm] = useState({
    extraMonths: "",
    reason: "",
  });

  const [warrantyExtending, setWarrantyExtending] = useState(false);
  const [installationPendingCustomers, setInstallationPendingCustomers] =
    useState<any[]>([]);
  const [installationPendingEditOpen, setInstallationPendingEditOpen] =
    useState(false);
  const [installationPendingEdit, setInstallationPendingEdit] = useState<
    any | null
  >(null);
  const [installationPendingEditErrors, setInstallationPendingEditErrors] =
    useState<{
      customer_name?: string;
      mobile?: string;
      product_name?: string;
      purchase_date?: string;
      installation_date?: string;
    }>({});
  useEffect(() => {
    (async () => {
      try {
        const whs = await listWarehousesWithCounts();
        setWarehouses(whs);

        const { data: tickets, error: ticketsError } = await supabase
          .from("tickets")
          .select(
            "status, created_date, assigned_at, preferred_visit_date, engineer_id, waiting_status",
          )
          .or("is_deleted.eq.false,is_deleted.is.null");

        if (ticketsError) {
          throw ticketsError;
        }

        const rows = (tickets ?? []) as {
          status: string;
          created_date: string;
          assigned_at: string | null;
          preferred_visit_date?: string | null;
          engineer_id?: string | null;
          waiting_status?: string | null;
        }[];

        /*
         * Today Task
         * = tickets created today based on created_date
         */
        const now = new Date();

        const todayStr = `${now.getFullYear()}-${String(
          now.getMonth() + 1,
        ).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

        const today = rows.filter((ticket) => {
          if (!ticket.assigned_at) return false;

          const assignedDate = new Date(ticket.assigned_at);

          const assignedDateStr = `${assignedDate.getFullYear()}-${String(
            assignedDate.getMonth() + 1,
          ).padStart(2, "0")}-${String(assignedDate.getDate()).padStart(
            2,
            "0",
          )}`;

          return (
            assignedDateStr === todayStr &&
            ["active", "intermediate", "waiting"].includes(ticket.status)
          );
        }).length;

        /*
         * Pending Task
         * = older tickets that are still active work
         *   (active / intermediate / waiting)
         */
        const pendingTask = rows.filter((ticket) => {
          if (!ticket.assigned_at) return false;

          const assignedDate = new Date(ticket.assigned_at);

          const assignedDateStr = `${assignedDate.getFullYear()}-${String(
            assignedDate.getMonth() + 1,
          ).padStart(2, "0")}-${String(assignedDate.getDate()).padStart(
            2,
            "0",
          )}`;

          return (
            assignedDateStr < todayStr &&
            ["active", "intermediate", "waiting"].includes(ticket.status)
          );
        }).length;
        const readyToDispatch = rows.filter(
          (ticket) =>
            ticket.status === "waiting" &&
            ticket.waiting_status === "ready_to_dispatch",
        ).length;

        const sparesReady = rows.filter(
          (ticket) =>
            ticket.status === "waiting" &&
            ticket.waiting_status === "spares_ready",
        ).length;

        setTodayTaskCount(today);
        setPendingTaskCount(pendingTask);

        const by = (status: string) =>
          rows.filter((ticket) => ticket.status === status).length;
        const finished = rows.filter(
          (ticket) =>
            ticket.status === "closed" || ticket.status === "cancelled",
        ).length;

        const pendingTotal = rows.filter(
          (ticket) =>
            ticket.status !== "closed" && ticket.status !== "cancelled",
        ).length;
        const { count: engineerNotAssigned } = await supabase
          .from("tickets")
          .select("id", { count: "exact", head: true })
          .eq("is_deleted", false)
          .is("assigned_at", null)
          .not("status", "in", '("completed","closed","cancelled")');

        const { count: installationPending, error: installationError } =
          await supabase
            .from("products")
            .select("id", { count: "exact", head: true })
            .eq("installation_status", "pending");

        if (installationError) {
          throw installationError;
        }

        setTicketCounts({
          total: rows.length,
          finished,
          pendingTotal,
          pending: by("pending"),
          active: by("active"),
          intermediate: by("intermediate"),
          waiting: by("waiting"),
          completed: by("completed"),
          closed: by("closed"),
          cancelled: by("cancelled"),
          today,
          pendingTask,
          installationPending: installationPending ?? 0,
          readyToDispatch,
          sparesReady,
          engineerNotAssigned: engineerNotAssigned ?? 0,
        });
        const expiringWarrantyProducts = await loadWarrantyExpiringProducts();

        setWarrantyExpiringCount(expiringWarrantyProducts.length);
        const notWillingProducts = await loadWarrantyNotWillingProducts();

        setWarrantyNotWillingCount(notWillingProducts.length);
        // Admin count
        const { count: admin } = await supabase
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("role", "admin")
          .eq("is_deleted", false);

        setAdminCount(admin ?? 0);

        // Engineer count
        const { count: eng } = await supabase
          .from("profiles")
          .select("id", { count: "exact", head: true })
          .eq("role", "engineer")
          .eq("is_deleted", false);

        setEngineerCount(eng ?? 0);

        // Customer count
        const { count: cust } = await supabase
          .from("customers")
          .select("id", { count: "exact", head: true })
          .eq("is_deleted", false);

        setCustomerCount(cust ?? 0);

        // Top engineers by closed count
        const { data: engRows } = await supabase
          .from("profiles")
          .select("id, name")
          .eq("role", "engineer")
          .eq("is_deleted", false);

        const engList = (engRows ?? []) as {
          id: string;
          name: string;
        }[];

        const { data: tix } = await supabase
          .from("tickets")
          .select("engineer_id, status")
          .not("engineer_id", "is", null);

        const closedBy: Record<string, number> = {};

        for (const t of (tix ?? []) as {
          engineer_id: string;
          status: string;
        }[]) {
          if (t.status === "closed") {
            closedBy[t.engineer_id] = (closedBy[t.engineer_id] ?? 0) + 1;
          }
        }

        setTopEngineers(
          engList
            .map((e) => ({
              name: e.name,
              closed: closedBy[e.id] ?? 0,
            }))
            .sort((a, b) => b.closed - a.closed)
            .slice(0, 5),
        );

        const groupedTaskLabels = [
          "Today's Task",
          "Pending Task",
          "Engineer Not Assigned",
        ];

        const groupedTaskCards = overviewCards.filter((c) =>
          groupedTaskLabels.includes(c.label),
        );

        const remainingCards = overviewCards.filter(
          (c) => !groupedTaskLabels.includes(c.label),
        );
        // Monthly graph — last 6 months
        const months: { month: string; count: number }[] = [];

        for (let i = 5; i >= 0; i--) {
          const d = new Date(now.getFullYear(), now.getMonth() - i, 1);

          const label = d.toLocaleString("default", {
            month: "short",
          });

          const count = rows.filter((ticket) => {
            const created = new Date(ticket.created_date);

            return (
              created.getFullYear() === d.getFullYear() &&
              created.getMonth() === d.getMonth()
            );
          }).length;

          months.push({
            month: label,
            count,
          });
        }

        setMonthly(months);
      } finally {
        setLoading(false);
      }
    })();
  }, []);
  const openWarrantyNotWilling = async () => {
    const products = await loadWarrantyNotWillingProducts();

    setWarrantyNotWillingProducts(products);
    setWarrantyNotWillingCount(products.length);
    setWarrantyNotWillingOpen(true);
  };
  const loadWarrantyNotWillingProducts = async () => {
    const { data, error } = await supabase
      .from("products")
      .select(
        `
      id,
      product_name,
      purchase_date,
      warranty_willigness,
      customer:customers(
        id,
        customer_code,
        customer_name,
        mobile
      ),
      warehouse:warehouses(
        id,
        name,
        code
      ),
      warranties(
        id,
        product_id,
        end_date,
        created_at
      )
    `,
      )
      .eq("warranty_willigness", "No")
      .eq("is_deleted", false)
      .order("purchase_date", { ascending: false });

    if (error) {
      console.error("Error loading warranty not willing products:", error);
      return [];
    }

    return (data ?? []).map((product: any) => {
      const warranties = Array.isArray(product.warranties)
        ? product.warranties
        : [];

      // Most recent warranty end date
      const latestWarranty =
        [...warranties].sort((a, b) => {
          const aCreated = a.created_at ? new Date(a.created_at).getTime() : 0;

          const bCreated = b.created_at ? new Date(b.created_at).getTime() : 0;

          return bCreated - aCreated;
        })[0] ?? null;

      return {
        ...product,
        last_installed_date: latestWarranty?.end_date ?? null,
      };
    });
  };
  const openWarrantyExpiring = async () => {
    const products = await loadWarrantyExpiringProducts();

    setWarrantyExpiringProducts(products);
    setWarrantyExpiringCount(products.length);
    setWarrantyExpiringOpen(true);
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

    const months = parseInt(warrantyExtendForm.extraMonths, 10);

    if (!months || months <= 0) {
      alert("Enter a valid number of extension months.");
      return;
    }

    setWarrantyExtending(true);

    try {
      await extendProductWarranty(warrantyExtendingProduct.product_id, {
        extraMonths: months,
        reason: warrantyExtendForm.reason.trim() || undefined,
        createdBy: profile?.id ?? null,
      });

      setWarrantyExtendingProduct(null);

      setWarrantyExtendForm({
        extraMonths: "",
        reason: "",
      });
      // Refresh Warranty Expiring Soon
      const expiringProducts = await loadWarrantyExpiringProducts();

      setWarrantyExpiringProducts(expiringProducts);
      setWarrantyExpiringCount(expiringProducts.length);

      // Refresh Warranty Not Willing
      const notWillingProducts = await loadWarrantyNotWillingProducts();

      setWarrantyNotWillingProducts(notWillingProducts);
      setWarrantyNotWillingCount(notWillingProducts.length);
      /*
       * Reload the expiring list.
       * If the new expiry is outside one month,
       * the product automatically disappears.
       */
      const products = await loadWarrantyExpiringProducts();

      setWarrantyExpiringProducts(products);
      setWarrantyExpiringCount(products.length);
    } catch (err) {
      alert((err as Error).message);
    } finally {
      setWarrantyExtending(false);
    }
  };
  const loadWarrantyExpiringProducts = async () => {
    const today = new Date();

    const todayString = `${today.getFullYear()}-${String(
      today.getMonth() + 1,
    ).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

    const oneMonthLater = new Date(today);
    oneMonthLater.setMonth(oneMonthLater.getMonth() + 1);

    const oneMonthLaterString = `${oneMonthLater.getFullYear()}-${String(
      oneMonthLater.getMonth() + 1,
    ).padStart(2, "0")}-${String(oneMonthLater.getDate()).padStart(2, "0")}`;

    const { data, error } = await supabase
      .from("warranties")
      .select(
        `
      id,
      product_id,
      customer_id,
      warranty_months,
      start_date,
      end_date,
      created_at,
      product:products(
        id,
        product_name,
        warranty_willigness,
        warehouse_id,
        warehouse:warehouses(
          id,
          name,
          code
        )
      ),
      customer:customers(
        id,
        customer_code,
        customer_name,
        mobile
      )
    `,
      )
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Error loading warranties:", error);
      return [];
    }

    const rows = (data ?? []) as any[];

    /*
     * STEP 1:
     * Remove records whose product/customer information
     * could not be loaded.
     */
    const validRows = rows.filter((row) => row.product && row.customer);

    /*
     * STEP 2:
     * If warranty_willigness is "No", don't show the product.
     *
     * trim + lowercase makes this work for:
     * "No", "NO", "no", " No "
     */
    const eligibleRows = validRows.filter((row) => {
      const willingness = String(row.product?.warranty_willigness ?? "")
        .trim()
        .toLowerCase();

      return willingness !== "no";
    });

    /*
     * STEP 3:
     * For the same product + customer code,
     * keep ONLY the latest warranty entry.
     *
     * Query is ordered by created_at DESC,
     * therefore the first record is the latest.
     */
    const latestMap = new Map<string, any>();

    for (const row of eligibleRows) {
      const productId = row.product_id;
      const customerCode = row.customer?.customer_code?.trim() ?? "";

      const key = `${productId}__${customerCode}`;

      if (!latestMap.has(key)) {
        latestMap.set(key, row);
      }
    }

    /*
     * STEP 4:
     * Now check the latest warranty's expiry date.
     */
    const expiringProducts = Array.from(latestMap.values()).filter((row) => {
      if (!row.end_date) return false;

      return row.end_date <= oneMonthLaterString;
    });

    // console.log("Warranty Expiring Debug:", {
    //   todayString,
    //   oneMonthLaterString,
    //   totalWarrantyRows: rows.length,
    //   eligibleRows: eligibleRows.length,
    //   latestWarrantyRows: latestMap.size,
    //   expiringProducts: expiringProducts.length,
    //   products: expiringProducts,
    // });

    return expiringProducts;
  };

  const openInstallationPending = async () => {
    const { data, error } = await supabase
      .from("products")
      .select(
        `
        id,
        product_name,
        purchase_date,
        installation_status,
        installation_date,
        customer_id,
        customer:customers (
          customer_name,
          mobile
        )
      `,
      )
      .eq("installation_status", "pending");

    if (error) {
      console.error("Error loading pending installations:", error);
      return;
    }

    setInstallationPendingCustomers(data ?? []);
    setInstallationPendingOpen(true);
  };
  const maxMonthly = useMemo(
    () => Math.max(1, ...monthly.map((m) => m.count)),
    [monthly],
  );

  if (loading) {
    return (
      <AppShell role="super_admin">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      </AppShell>
    );
  }

  const openInstallationPendingEdit = (product: any) => {
    setInstallationPendingEdit(product);
    setInstallationPendingEditErrors({});
    setInstallationPendingEditOpen(true);
  };
  const saveInstallationPendingEdit = async () => {
    if (!installationPendingEdit) return;

    const errors: {
      customer_name?: string;
      mobile?: string;
      product_name?: string;
      purchase_date?: string;
      installation_date?: string;
    } = {};

    if (!installationPendingEdit.customer?.customer_name?.trim()) {
      errors.customer_name = "Customer name is required";
    }

    if (!installationPendingEdit.customer?.mobile?.trim()) {
      errors.mobile = "Mobile number is required";
    }

    if (!installationPendingEdit.product_name?.trim()) {
      errors.product_name = "Product name is required";
    }

    if (!installationPendingEdit.purchase_date) {
      errors.purchase_date = "Purchase date is required";
    }

    if (
      installationPendingEdit.installation_status === "completed" &&
      !installationPendingEdit.installation_date
    ) {
      errors.installation_date =
        "Installation date is required when status is Completed";
    }

    setInstallationPendingEditErrors(errors);

    if (Object.keys(errors).length > 0) {
      return;
    }

    // IMPORTANT
    const updateData = {
      installation_status: installationPendingEdit.installation_status,
      installation_date:
        installationPendingEdit.installation_status === "completed"
          ? installationPendingEdit.installation_date
          : null,
    };

    // console.log("PRODUCT ID:", installationPendingEdit.id);
    // console.log("UPDATE DATA:", updateData);

    const { data, error } = await supabase
      .from("products")
      .update(updateData)
      .eq("id", installationPendingEdit.id)
      .select("id, installation_status, installation_date")
      .single();

    if (error) {
      console.error("SUPABASE UPDATE ERROR:", error);

      alert(`Failed to save installation details:\n${error.message}`);

      return;
    }

    // console.log("DATABASE RESPONSE:", data);

    alert(
      `Saved successfully!\nStatus: ${data.installation_status}\nInstallation Date: ${data.installation_date}`,
    );

    setInstallationPendingEditOpen(false);
    setInstallationPendingEdit(null);
    setInstallationPendingEditErrors({});

    const { count } = await supabase
      .from("products")
      .select("id", {
        count: "exact",
        head: true,
      })
      .eq("installation_status", "pending");

    setTicketCounts((current) =>
      current
        ? {
            ...current,
            installationPending: count ?? 0,
          }
        : current,
    );

    await openInstallationPending();
  };
  const rejectWarranty = async (productId: string) => {
    const { error } = await supabase
      .from("products")
      .update({
        warranty_willigness: "No",
      })
      .eq("id", productId);

    if (error) {
      console.error("Error rejecting warranty:", error);
      alert(`Failed to reject warranty: ${error.message}`);
      return;
    }

    /*
     * Reload from warranties + products.
     * Because warranty_willigness is now "No",
     * the rejected product will automatically disappear.
     */
    const products = await loadWarrantyExpiringProducts();

    setWarrantyExpiringProducts(products);
    setWarrantyExpiringCount(products.length);
  };
  const overviewCards = [
    {
      label: "Branch",
      value: warehouses.length,
      to: "/super/warehouses",
      icon: <WarehouseIcon className="h-5 w-5" />,
      accent: "text-teal-600 bg-teal-50 dark:bg-teal-950/40 dark:text-teal-300",
    },
    {
      label: "Admins",
      value: adminCount,
      to: "/super/admins",
      icon: <ShieldCheck className="h-5 w-5" />,
      accent:
        "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 dark:text-indigo-300",
    },
    {
      label: "Engineers",
      value: engineerCount,
      to: "/super/engineers",
      icon: <Wrench className="h-5 w-5" />,
      accent:
        "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 dark:text-indigo-300",
    },
    {
      label: "Customers",
      value: customerCount,
      to: "/super/customers",
      icon: <Users className="h-5 w-5" />,
      accent:
        "text-violet-600 bg-violet-50 dark:bg-violet-950/40 dark:text-violet-300",
    },

    {
      label: "Total Tickets",
      value: ticketCounts?.total ?? 0,
      to: "/super/tickets",
      icon: <ClipboardList className="h-5 w-5" />,
      accent: "text-blue-600 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-300",
    },
    {
      label: "Today's Task",
      value: todayTaskCount,
      to: "/super/tickets?dashboardFilter=today",
      icon: <Clock3 className="h-5 w-5" />,
      accent: "text-teal-600 bg-teal-50 dark:bg-teal-950/40 dark:text-teal-300",
    },
    {
      label: "Pending Task",
      value: pendingTaskCount,
      to: "/super/tickets?dashboardFilter=pending-task",
      icon: <Hourglass className="h-5 w-5" />,
      accent:
        "text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300",
    },
    {
      label: "Engineer Not Assigned",
      value: ticketCounts?.engineerNotAssigned ?? 0,
      to: "/super/tickets?dashboardFilter=engineer-not-assigned",
      icon: <Clock3 className="h-5 w-5" />,
      accent:
        "text-yellow-600 bg-yellow-50 dark:bg-yellow-950/40 dark:text-yellow-300",
    },
    {
      label: "New service",
      value: ticketCounts?.active ?? 0,
      to: "/super/tickets?status=active",
      icon: <Wrench className="h-5 w-5" />,
      accent: "text-blue-600 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-300",
    },
    {
      label: "In Progress",
      value: ticketCounts?.intermediate ?? 0,
      to: "/super/tickets?status=intermediate",
      icon: <RefreshCw className="h-5 w-5" />,
      accent:
        "text-purple-600 bg-purple-50 dark:bg-purple-950/40 dark:text-purple-300",
    },
    {
      label: "Waiting",
      value: ticketCounts?.waiting ?? 0,
      to: "/super/tickets?status=waiting",
      icon: <PauseCircle className="h-5 w-5" />,
      accent:
        "text-orange-600 bg-orange-50 dark:bg-orange-950/40 dark:text-orange-300",
    },
    {
      label: "Ready to dispatch",
      value: ticketCounts?.readyToDispatch ?? 0,
      to: "/super/tickets?status=waiting&waitingStatus=ready_to_dispatch",
      icon: <ClipboardList className="h-5 w-5" />,
      accent: "text-cyan-600 bg-cyan-50 dark:bg-cyan-950/40 dark:text-cyan-300",
    },
    {
      label: "Spares ready",
      value: ticketCounts?.sparesReady ?? 0,
      to: "/super/tickets?status=waiting&waitingStatus=spares_ready",
      icon: <Wrench className="h-5 w-5" />,
      accent:
        "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300",
    },

    {
      label: "Completed",
      value: ticketCounts?.completed ?? 0,
      to: "/super/tickets?status=completed",
      icon: <CheckCircle2 className="h-5 w-5" />,
      accent:
        "text-green-600 bg-green-50 dark:bg-green-950/40 dark:text-green-300",
    },
    {
      label: "Closed",
      value: ticketCounts?.closed ?? 0,
      to: "/super/tickets?status=closed",
      icon: <Archive className="h-5 w-5" />,
      accent:
        "text-slate-600 bg-slate-100 dark:bg-slate-800 dark:text-slate-300",
    },
    {
      label: "Cancelled",
      value: ticketCounts?.cancelled ?? 0,
      to: "/super/tickets?status=cancelled",
      icon: <Archive className="h-5 w-5" />,
      accent: "text-red-600 bg-red-50 dark:bg-red-950/40 dark:text-red-300",
    },
    {
      label: "Product Installation Pending",
      value: ticketCounts?.installationPending ?? 0,
      onClick: openInstallationPending,
      icon: <Hourglass className="h-5 w-5" />,
      accent:
        "text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300",
    },
    {
      label: "Warranty Expiring Soon",
      value: warrantyExpiringCount,
      onClick: openWarrantyExpiring,
      icon: <ShieldCheck className="h-5 w-5" />,
      accent:
        "text-orange-600 bg-orange-50 dark:bg-orange-950/40 dark:text-orange-300",
    },
    {
      label: "Warranty Not Willing",
      value: warrantyNotWillingCount,
      onClick: openWarrantyNotWilling,
      icon: <ShieldCheck className="h-5 w-5" />,
      accent: "text-rose-600 bg-rose-50 dark:bg-rose-950/40 dark:text-rose-300",
    },
  ];
  const groupedTaskLabels = [
    "Today's Task",
    "Pending Task",
    "Engineer Not Assigned",
  ];

  const topCards = overviewCards.filter((c) =>
    ["Branch", "Admins", "Engineers", "Customers"].includes(c.label),
  );

  const totalTicketsCard = overviewCards.find(
    (c) => c.label === "Total Tickets",
  );

  const groupedTaskCards = overviewCards.filter((c) =>
    groupedTaskLabels.includes(c.label),
  );

  const serviceStatusLabels = ["New service", "In Progress", "Waiting"];

  const serviceStatusCards = overviewCards.filter((c) =>
    serviceStatusLabels.includes(c.label),
  );

  const remainingCards = overviewCards.filter(
    (c) =>
      ![
        "Branch",
        "Admins",
        "Engineers",
        "Customers",
        "Total Tickets",
        ...groupedTaskLabels,
        ...serviceStatusLabels,
      ].includes(c.label),
  );

  const nextCard = remainingCards[0];

  const laterCards = remainingCards.slice(1);
  return (
    <AppShell role="super_admin">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Super Admin Dashboard
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Overview across all branches and operations.
        </p>
      </div>

      {/* Top summary cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {topCards.map((c) =>
          c.onClick ? (
            <button
              key={c.label}
              type="button"
              onClick={c.onClick}
              className="group text-left"
            >
              <Card className="h-full transition-shadow group-hover:shadow-md">
                <div className="flex flex-col gap-3 p-4">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${c.accent}`}
                  >
                    {c.icon}
                  </div>

                  <div>
                    <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                      {c.value}
                    </p>

                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {c.label}
                    </p>
                  </div>
                </div>
              </Card>
            </button>
          ) : (
            <Link key={c.label} to={c.to} className="group">
              <Card className="h-full transition-shadow group-hover:shadow-md">
                <div className="flex flex-col gap-3 p-4">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${c.accent}`}
                  >
                    {c.icon}
                  </div>

                  <div>
                    <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                      {c.value}
                    </p>

                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {c.label}
                    </p>
                  </div>
                </div>
              </Card>
            </Link>
          ),
        )}
      </div>

      {/* Total Tickets + Task Group */}
      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-4">
        {/* Total Tickets */}
        {/* Total Tickets */}
        {totalTicketsCard &&
          (totalTicketsCard.onClick ? (
            <button
              type="button"
              onClick={totalTicketsCard.onClick}
              className="group text-left"
            >
              <Card className="h-full transition-shadow group-hover:shadow-md">
                <div className="flex items-center justify-between gap-2 p-4">
                  {/* Ticket total */}
                  <div className="min-w-0 flex-1">
                    <div
                      className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${totalTicketsCard.accent}`}
                    >
                      {totalTicketsCard.icon}
                    </div>

                    <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                      {totalTicketsCard.value}
                    </p>

                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {totalTicketsCard.label}
                    </p>
                  </div>

                  {/* Chart and counts: stay on the same row */}
                  <div className="ml-auto shrink-0">
                    <TicketStatusDonut
                      finished={ticketCounts?.finished ?? 0}
                      pending={ticketCounts?.pendingTotal ?? 0}
                      compact
                    />
                  </div>
                </div>
              </Card>
            </button>
          ) : (
            <Link to={totalTicketsCard.to} className="group">
              <Card className="h-full transition-shadow group-hover:shadow-md">
                <div className="flex items-center justify-between gap-2 p-4">
                  {/* Ticket total */}
                  <div className="min-w-0 flex-1">
                    <div
                      className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${totalTicketsCard.accent}`}
                    >
                      {totalTicketsCard.icon}
                    </div>

                    <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                      {totalTicketsCard.value}
                    </p>

                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {totalTicketsCard.label}
                    </p>
                  </div>

                  {/* Ticket status donut chart */}
                  <div className="ml-auto shrink-0">
                    <TicketStatusDonut
                      finished={ticketCounts?.finished ?? 0}
                      pending={ticketCounts?.pendingTotal ?? 0}
                      compact
                    />
                  </div>
                </div>
              </Card>
            </Link>
          ))}
        {/* Grouped Task Cards */}
        <div className="rounded-2xl border border-dashed border-green-400 bg-green-50 p-4 dark:border-amber-500/60 dark:bg-amber-950/10 lg:col-span-3">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {groupedTaskCards.map((c) =>
              c.onClick ? (
                <button
                  key={c.label}
                  type="button"
                  onClick={c.onClick}
                  className="group text-left"
                >
                  <Card className="h-full transition-shadow group-hover:shadow-md">
                    <div className="flex flex-col gap-3 p-4">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${c.accent}`}
                      >
                        {c.icon}
                      </div>

                      <div>
                        <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                          {c.value}
                        </p>

                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {c.label}
                        </p>
                      </div>
                    </div>
                  </Card>
                </button>
              ) : (
                <Link key={c.label} to={c.to} className="group">
                  <Card className="h-full transition-shadow group-hover:shadow-md">
                    <div className="flex flex-col gap-3 p-4">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${c.accent}`}
                      >
                        {c.icon}
                      </div>

                      <div>
                        <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                          {c.value}
                        </p>

                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {c.label}
                        </p>
                      </div>
                    </div>
                  </Card>
                </Link>
              ),
            )}
          </div>
        </div>
      </div>

      {/* Service Status + Next Card */}
      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-4">
        {/* Service Status Group - 3 columns */}
        <div className="rounded-2xl border border-dashed border-blue-400 bg-blue-50 p-4 dark:border-blue-500/60 dark:bg-blue-950/10 lg:col-span-3">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {serviceStatusCards.map((c) =>
              c.onClick ? (
                <button
                  key={c.label}
                  type="button"
                  onClick={c.onClick}
                  className="group text-left"
                >
                  <Card className="h-full transition-shadow group-hover:shadow-md">
                    <div className="flex flex-col gap-3 p-4">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${c.accent}`}
                      >
                        {c.icon}
                      </div>

                      <div>
                        <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                          {c.value}
                        </p>

                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {c.label}
                        </p>
                      </div>
                    </div>
                  </Card>
                </button>
              ) : (
                <Link key={c.label} to={c.to} className="group">
                  <Card className="h-full transition-shadow group-hover:shadow-md">
                    <div className="flex flex-col gap-3 p-4">
                      <div
                        className={`flex h-10 w-10 items-center justify-center rounded-xl ${c.accent}`}
                      >
                        {c.icon}
                      </div>

                      <div>
                        <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                          {c.value}
                        </p>

                        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                          {c.label}
                        </p>
                      </div>
                    </div>
                  </Card>
                </Link>
              ),
            )}
          </div>
        </div>

        {/* Next Card - 4th column */}
        {nextCard &&
          (nextCard.onClick ? (
            <button
              type="button"
              onClick={nextCard.onClick}
              className="group text-left"
            >
              <Card className="h-full transition-shadow group-hover:shadow-md">
                <div className="flex flex-col gap-3 p-4">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${nextCard.accent}`}
                  >
                    {nextCard.icon}
                  </div>

                  <div>
                    <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                      {nextCard.value}
                    </p>

                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {nextCard.label}
                    </p>
                  </div>
                </div>
              </Card>
            </button>
          ) : (
            <Link to={nextCard.to} className="group">
              <Card className="h-full transition-shadow group-hover:shadow-md">
                <div className="flex flex-col gap-3 p-4">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${nextCard.accent}`}
                  >
                    {nextCard.icon}
                  </div>

                  <div>
                    <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                      {nextCard.value}
                    </p>

                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {nextCard.label}
                    </p>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
      </div>

      {/* Remaining Cards */}
      <div className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {laterCards.map((c) =>
          c.onClick ? (
            <button
              key={c.label}
              type="button"
              onClick={c.onClick}
              className="group text-left"
            >
              <Card className="h-full transition-shadow group-hover:shadow-md">
                <div className="flex flex-col gap-3 p-4">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${c.accent}`}
                  >
                    {c.icon}
                  </div>

                  <div>
                    <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                      {c.value}
                    </p>

                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {c.label}
                    </p>
                  </div>
                </div>
              </Card>
            </button>
          ) : (
            <Link key={c.label} to={c.to} className="group">
              <Card className="h-full transition-shadow group-hover:shadow-md">
                <div className="flex flex-col gap-3 p-4">
                  <div
                    className={`flex h-10 w-10 items-center justify-center rounded-xl ${c.accent}`}
                  >
                    {c.icon}
                  </div>

                  <div>
                    <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                      {c.value}
                    </p>

                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {c.label}
                    </p>
                  </div>
                </div>
              </Card>
            </Link>
          ),
        )}
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Monthly graph */}
        <Card>
          <CardHeader
            title="Tickets — last 6 months"
            subtitle="Created tickets per month"
          />
          <CardBody>
            <div className="flex h-48 items-end justify-between gap-2 sm:gap-4">
              {monthly.map((m) => (
                <div
                  key={m.month}
                  className="flex flex-1 flex-col items-center gap-2"
                >
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className="w-full rounded-t-lg bg-gradient-to-t from-teal-500 to-teal-400 transition-all"
                      style={{
                        height: `${(m.count / maxMonthly) * 100}%`,
                        minHeight: "4px",
                      }}
                      title={`${m.count} tickets`}
                    />
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {m.month}
                  </span>
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {m.count}
                  </span>
                </div>
              ))}
            </div>
          </CardBody>
        </Card>

        {/* Top engineers */}
        <Card>
          <CardHeader title="Top engineers" subtitle="By closed tickets" />
          <CardBody>
            {topEngineers.length === 0 ? (
              <p className="py-8 text-center text-sm text-slate-400">
                No data yet.
              </p>
            ) : (
              <div className="space-y-3">
                {topEngineers.map((e, idx) => (
                  <div key={e.name} className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                      {idx + 1}
                    </span>
                    <span className="flex-1 text-sm font-medium text-slate-700 dark:text-slate-300">
                      {e.name}
                    </span>
                    <div className="flex items-center gap-2">
                      <div className="h-2 w-24 rounded-full bg-slate-100 dark:bg-slate-800">
                        <div
                          className="h-full rounded-full bg-teal-500"
                          style={{
                            width: `${topEngineers[0].closed ? (e.closed / topEngineers[0].closed) * 100 : 0}%`,
                          }}
                        />
                      </div>
                      <span className="w-8 text-right text-sm font-semibold text-slate-700 dark:text-slate-300">
                        {e.closed}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardBody>
        </Card>
      </div>

      {/* Warehouse comparison */}
      <Card className="mt-8">
        <CardHeader
          title="Branch comparison"
          subtitle={`${warehouses.length} branch${warehouses.length === 1 ? "" : "es"}`}
          action={
            <Link
              to="/super/warehouses"
              className="inline-flex items-center gap-1 text-sm font-medium text-teal-600 hover:text-teal-700 dark:text-teal-400"
            >
              Manage <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
        {warehouses.length === 0 ? (
          <CardBody>
            <p className="text-sm text-slate-400">
              No branches yet. Create one to get started.
            </p>
          </CardBody>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-5 py-3 font-medium">Branch</th>
                  <th className="px-5 py-3 font-medium">Engineers</th>
                  <th className="px-5 py-3 font-medium">Customers</th>
                  <th className="px-5 py-3 font-medium">Tickets</th>
                  <th className="px-5 py-3 font-medium">Open</th>
                  <th className="px-5 py-3 font-medium">Cancelled</th>
                  <th className="px-5 py-3 font-medium">Closed</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {warehouses.map((w) => (
                  <tr
                    key={w.id}
                    className="text-slate-700 hover:bg-slate-50 dark:text-slate-300 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-5 py-3">
                      <p className="font-medium text-slate-900 dark:text-slate-100">
                        {w.name}
                      </p>
                      <p className="text-xs text-slate-400">{w.code}</p>
                    </td>
                    <td className="px-5 py-3">{w.engineer_count}</td>
                    <td className="px-5 py-3">{w.customer_count}</td>
                    <td className="px-5 py-3">{w.ticket_count}</td>
                    <td className="px-5 py-3">
                      <span className="text-emerald-600 dark:text-emerald-400">
                        {w.open_tickets}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="text-amber-600 dark:text-amber-400">
                        {w.cancelled_tickets}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span className="text-green-600 dark:text-green-400">
                        {w.closed_tickets}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${w.status === "active" ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"}`}
                      >
                        {w.status === "active" ? "Active" : "Inactive"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      {/* Installation Pending List */}
      {installationPendingOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-5xl rounded-xl bg-white shadow-xl dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-700">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Installation Pending
                </h2>

                <p className="text-sm text-slate-500">
                  Products waiting for installation
                </p>
              </div>

              <button
                type="button"
                onClick={() => setInstallationPendingOpen(false)}
                className="rounded-lg px-3 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                ✕
              </button>
            </div>

            <div className="max-h-[70vh] overflow-auto p-6">
              {installationPendingCustomers.length === 0 ? (
                <div className="py-12 text-center">
                  <Hourglass className="mx-auto h-10 w-10 text-slate-400" />

                  <p className="mt-3 text-sm text-slate-500">
                    No pending installations.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-slate-200 dark:border-slate-700">
                      <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                        <th className="px-4 py-3">Customer</th>

                        <th className="px-4 py-3">Mobile</th>

                        <th className="px-4 py-3">Product</th>

                        <th className="px-4 py-3">Purchase Date</th>

                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {installationPendingCustomers.map((product) => (
                        <tr
                          key={product.id}
                          className="text-slate-700 dark:text-slate-300"
                        >
                          <td className="px-4 py-3">
                            {product.customer?.customer_name || "-"}
                          </td>

                          <td className="px-4 py-3">
                            {product.customer?.mobile || "-"}
                          </td>

                          <td className="px-4 py-3 font-medium">
                            {product.product_name || "-"}
                          </td>

                          <td className="px-4 py-3">
                            {product.purchase_date || "-"}
                          </td>

                          <td className="px-4 py-3 text-right">
                            <button
                              type="button"
                              onClick={() =>
                                openInstallationPendingEdit(product)
                              }
                              className="inline-flex items-center gap-1 text-sm font-medium text-teal-600 transition-colors hover:text-teal-700 dark:text-teal-400 dark:hover:text-teal-300"
                            >
                              Edit
                              <span
                                aria-hidden="true"
                                className="text-lg leading-none"
                              >
                                ›
                              </span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {warrantyExpiringOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-6xl rounded-xl bg-white shadow-xl dark:bg-slate-900">
            <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4 dark:border-slate-700">
              <div>
                <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Warranty Expiring Soon
                </h2>

                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Products whose warranty expires within one month
                </p>
              </div>

              <button
                type="button"
                onClick={() => setWarrantyExpiringOpen(false)}
                className="rounded-lg px-3 py-2 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                ✕
              </button>
            </div>

            <div className="max-h-[70vh] overflow-auto p-6">
              {warrantyExpiringProducts.length === 0 ? (
                <div className="py-12 text-center">
                  <ShieldCheck className="mx-auto h-10 w-10 text-slate-400" />

                  <p className="mt-3 text-sm text-slate-500">
                    No warranties are expiring within one month.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-slate-200 dark:border-slate-700">
                      <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                        <th className="px-4 py-3">Warehouse</th>

                        <th className="px-4 py-3">Customer</th>

                        <th className="px-4 py-3">Product</th>

                        <th className="px-4 py-3">Mobile</th>

                        <th className="px-4 py-3">Warranty Expiry</th>

                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {warrantyExpiringProducts.map((row) => (
                        <tr
                          key={row.id}
                          className="text-slate-700 dark:text-slate-300"
                        >
                          <td className="px-4 py-3">
                            {row.product?.warehouse?.name ?? "-"}
                          </td>

                          <td className="px-4 py-3">
                            <div>
                              <p className="font-medium">
                                {row.customer?.customer_name ?? "-"}
                              </p>

                              <p className="text-xs text-slate-400">
                                {row.customer?.customer_code ?? "-"}
                              </p>
                            </div>
                          </td>

                          <td className="px-4 py-3 font-medium">
                            {row.product?.product_name ?? "-"}
                          </td>

                          <td className="px-4 py-3">
                            {row.customer?.mobile ?? "-"}
                          </td>

                          <td className="px-4 py-3">{row.end_date ?? "-"}</td>

                          <td className="px-4 py-3">
                            <div className="flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => openWarrantyExtend(row)}
                                className="rounded-lg bg-teal-600 px-3 py-2 text-xs font-medium text-white hover:bg-teal-700"
                              >
                                Extend
                              </button>

                              <button
                                type="button"
                                onClick={() => rejectWarranty(row.product_id)}
                                className="rounded-lg border border-red-200 px-3 py-2 text-xs font-medium text-red-600 hover:bg-red-50"
                              >
                                Reject
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
      {warrantyExtendingProduct && (
        <Modal
          open={!!warrantyExtendingProduct}
          onClose={() => setWarrantyExtendingProduct(null)}
          title="Extend warranty"
          size="md"
          footer={
            <>
              <Button
                variant="outline"
                onClick={() => setWarrantyExtendingProduct(null)}
              >
                Cancel
              </Button>

              <Button
                onClick={handleWarrantyExtend}
                loading={warrantyExtending}
              >
                Extend warranty
              </Button>
            </>
          }
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {warrantyExtendingProduct.product?.product_name}
              </p>

              <p className="mt-1 text-xs text-slate-500">
                Customer: {warrantyExtendingProduct.customer?.customer_name}
              </p>

              <p className="text-xs text-slate-500">
                Current expiry: {warrantyExtendingProduct.end_date}
              </p>
            </div>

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

            <Field
              label="Reason"
              hint="Optional note for why the warranty is being extended."
            >
              <Textarea
                rows={2}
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
      <Modal
        open={warrantyNotWillingOpen}
        onClose={() => setWarrantyNotWillingOpen(false)}
        title="Warranty Not Willing"
        size="lg"
        footer={
          <Button
            variant="outline"
            onClick={() => setWarrantyNotWillingOpen(false)}
          >
            Close
          </Button>
        }
      >
        {warrantyNotWillingProducts.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500">
            No products found.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 dark:bg-slate-800/50">
                <tr className="text-left text-xs uppercase tracking-wide text-slate-400">
                  <th className="px-4 py-3">Warehouse</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3">Purchase Date</th>
                  <th className="px-4 py-3">Warranty Expired Date</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {warrantyNotWillingProducts.map((row) => (
                  <tr
                    key={row.id}
                    className="text-slate-700 dark:text-slate-300"
                  >
                    <td className="px-4 py-3">{row.warehouse?.name ?? "—"}</td>

                    <td className="px-4 py-3">
                      <div>
                        <p className="font-medium">
                          {row.customer?.customer_name ?? "—"}
                        </p>

                        {row.customer?.customer_code && (
                          <p className="text-xs text-slate-400">
                            {row.customer.customer_code}
                          </p>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3">{row.product_name ?? "—"}</td>

                    <td className="px-4 py-3">
                      {row.purchase_date ? formatDate(row.purchase_date) : "—"}
                    </td>
                    <td className="px-4 py-3">
                      {row.last_installed_date
                        ? formatDate(row.last_installed_date)
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Button
                        size="sm"
                        onClick={() => {
                          openWarrantyExtend({
                            product_id: row.id,
                            product: {
                              id: row.id,
                              product_name: row.product_name,
                            },
                            product_name: row.product_name,
                            customer_id: row.customer?.id,
                            customer: row.customer,
                            warehouse: row.warehouse,

                            // Latest warranty expiry selected using created_at
                            end_date: row.last_installed_date,
                          });

                          setWarrantyNotWillingOpen(false);
                        }}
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
      {/* Edit Product Installation Pending */}
      {installationPendingEditOpen && installationPendingEdit && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/60 p-4">
          <div className="flex max-h-[90vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl dark:bg-slate-900">
            {/* Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-slate-700">
              <h2 className="text-lg font-semibold text-slate-800 dark:text-slate-100">
                Edit Product Installation Pending
              </h2>

              <button
                type="button"
                onClick={() => {
                  setInstallationPendingEditOpen(false);
                  setInstallationPendingEdit(null);
                }}
                className="text-2xl font-light text-slate-400 transition hover:text-slate-600 dark:hover:text-slate-200"
              >
                ×
              </button>
            </div>

            {/* Form */}
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
              <div className="space-y-5">
                {/* Customer name */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Customer name
                  </label>

                  <input
                    type="text"
                    value={
                      installationPendingEdit.customer?.customer_name ?? ""
                    }
                    disabled
                    className="h-12 w-full cursor-not-allowed rounded-xl border border-slate-300 bg-slate-100 px-4 text-sm text-slate-500 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                  />

                  {installationPendingEditErrors.customer_name && (
                    <p className="mt-1 text-xs text-red-500">
                      {installationPendingEditErrors.customer_name}
                    </p>
                  )}
                </div>

                {/* Mobile number */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Mobile number
                  </label>

                  <input
                    type="text"
                    value={installationPendingEdit.customer?.mobile ?? ""}
                    disabled
                    className="h-12 w-full cursor-not-allowed rounded-xl border border-slate-300 bg-slate-100 px-4 text-sm text-slate-500 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                  />

                  {installationPendingEditErrors.mobile && (
                    <p className="mt-1 text-xs text-red-500">
                      {installationPendingEditErrors.mobile}
                    </p>
                  )}
                </div>

                {/* Product name */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Product name
                  </label>

                  <input
                    type="text"
                    value={installationPendingEdit.product_name ?? ""}
                    disabled
                    className="h-12 w-full cursor-not-allowed rounded-xl border border-slate-300 bg-slate-100 px-4 text-sm text-slate-500 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                  />

                  {installationPendingEditErrors.product_name && (
                    <p className="mt-1 text-xs text-red-500">
                      {installationPendingEditErrors.product_name}
                    </p>
                  )}
                </div>

                {/* Purchase date */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Purchase date
                  </label>

                  <input
                    type="text"
                    value={
                      installationPendingEdit.purchase_date
                        ? (() => {
                            const parts =
                              installationPendingEdit.purchase_date.split("-");

                            if (parts.length === 3 && parts[0].length === 4) {
                              return `${parts[2]}-${parts[1]}-${parts[0]}`;
                            }

                            return installationPendingEdit.purchase_date;
                          })()
                        : ""
                    }
                    disabled
                    className="h-12 w-full cursor-not-allowed rounded-xl border border-slate-300 bg-slate-100 px-4 text-sm text-slate-500 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400"
                  />

                  {installationPendingEditErrors.purchase_date && (
                    <p className="mt-1 text-xs text-red-500">
                      {installationPendingEditErrors.purchase_date}
                    </p>
                  )}
                </div>

                {/* Installation status */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Installation status
                  </label>

                  <select
                    value={
                      installationPendingEdit.installation_status ?? "pending"
                    }
                    onChange={(e) =>
                      setInstallationPendingEdit((current: any) => ({
                        ...current,
                        installation_status: e.target.value,
                      }))
                    }
                    className="h-12 w-full rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-800 outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                  >
                    <option value="pending">Pending</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
                {/* Installation date */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-300">
                    Installation date
                  </label>

                  <input
                    type="date"
                    value={installationPendingEdit.installation_date ?? ""}
                    disabled={
                      installationPendingEdit.installation_status !==
                      "completed"
                    }
                    onChange={(e) => {
                      setInstallationPendingEdit((current: any) => ({
                        ...current,
                        installation_date: e.target.value || null,
                      }));
                    }}
                    className={`h-12 w-full rounded-xl border px-4 text-sm outline-none transition ${
                      installationPendingEdit.installation_status ===
                      "completed"
                        ? "border-slate-300 bg-white text-slate-800 focus:border-teal-500 focus:ring-1 focus:ring-teal-500 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        : "cursor-not-allowed border-slate-300 bg-slate-200 text-slate-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-500"
                    }`}
                  />

                  {installationPendingEditErrors.installation_date && (
                    <p className="mt-1 text-xs text-red-500">
                      {installationPendingEditErrors.installation_date}
                    </p>
                  )}
                </div>
              </div>
              {/* Footer */}
              <div className="flex justify-end gap-3 border-t border-slate-200 px-5 py-4 dark:border-slate-700">
                <button
                  type="button"
                  onClick={() => {
                    setInstallationPendingEditOpen(false);
                    setInstallationPendingEdit(null);
                    setInstallationPendingEditErrors({});
                  }}
                  className="rounded-xl border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={saveInstallationPendingEdit}
                  className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-700"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
