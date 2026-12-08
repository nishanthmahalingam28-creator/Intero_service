import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ClipboardList,
  Users,
  Wrench,
  ArrowRightLeft,
  Activity,
  Clock,
  Hourglass,
  CheckCircle2,
  Archive,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card } from "@/components/ui/Card";
import { LoadingScreen, Modal } from "@/components/ui/Feedback";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/contexts/AuthContext";
import { useRealtime } from "@/contexts/RealtimeProvider";
import TicketStatusDonut from "@/components/TicketStatusDonut";

interface Counts {
  total: number;
  totalTasks: number;
  active: number;
  intermediate: number;
  waiting: number;
  completed: number;
  closed: number;
  cancelled: number;
  engineers: number;
  customers: number;
  installationPending: number;
  today: number;
  pendingTask: number;
  readyToDispatch: number;
  sparesReady: number;
  engineerNotAssigned: number;
}

export default function AdminDashboard() {
  const { profile } = useAuth();
  const { refreshKey } = useRealtime();
  const [counts, setCounts] = useState<Counts | null>(null);
  const [loading, setLoading] = useState(true);
  const [installationPendingOpen, setInstallationPendingOpen] = useState(false);
  const [installationPendingCustomers, setInstallationPendingCustomers] =
    useState<any[]>([]);
  const [installationPendingEditOpen, setInstallationPendingEditOpen] =
    useState(false);
  const [installationPendingEdit, setInstallationPendingEdit] = useState<
    any | null
  >(null);
  const [installationPendingEditErrors, setInstallationPendingEditErrors] =
    useState<{
      customerName?: string;
      mobile?: string;
      productName?: string;
      purchaseDate?: string;
      installationDate?: string;
      general?: string;
    }>({});
  const [todayTaskCount, setTodayTaskCount] = useState(0);
  const [pendingTaskCount, setPendingTaskCount] = useState(0);

  useEffect(() => {
    if (!profile?.warehouse_id) {
      setLoading(false);
      return;
    }

    const whId = profile.warehouse_id;

    const loadDashboard = async () => {
      try {
        const [
          totalTasksResult,
          engineerNotAssignedResult,
          activeResult,
          intermediateResult,
          waitingResult,
          completedResult,
          closedResult,
          cancelledResult,
          todayResult,
          pendingTaskResult,
          readyToDispatchResult,
          sparesReadyResult,
          engineersResult,
          customersResult,
          installationPendingResult,
        ] = await Promise.all([
          // Total Tasks - all tickets created in this warehouse
          supabase
            .from("tickets")
            .select("id", { count: "exact", head: true })
            .eq("warehouse_id", whId)
            .eq("is_deleted", false),

          supabase
            .from("tickets")
            .select("id", { count: "exact", head: true })
            .eq("warehouse_id", whId)
            .eq("is_deleted", false)
            .is("assigned_at", null)
            .not("status", "in", '("completed","closed","cancelled")'),

          supabase
            .from("tickets")
            .select("id", { count: "exact", head: true })
            .eq("warehouse_id", whId)
            .eq("is_deleted", false)
            .eq("status", "active"),

          supabase
            .from("tickets")
            .select("id", { count: "exact", head: true })
            .eq("warehouse_id", whId)
            .eq("is_deleted", false)
            .eq("status", "intermediate"),

          supabase
            .from("tickets")
            .select("id", { count: "exact", head: true })
            .eq("warehouse_id", whId)
            .eq("is_deleted", false)
            .eq("status", "waiting"),

          supabase
            .from("tickets")
            .select("id", { count: "exact", head: true })
            .eq("warehouse_id", whId)
            .eq("is_deleted", false)
            .eq("status", "completed"),

          supabase
            .from("tickets")
            .select("id", { count: "exact", head: true })
            .eq("warehouse_id", whId)
            .eq("is_deleted", false)
            .eq("status", "closed"),

          supabase
            .from("tickets")
            .select("id", { count: "exact", head: true })
            .eq("warehouse_id", whId)
            .eq("is_deleted", false)
            .eq("status", "cancelled"),

          // Today Task:
          // only active + intermediate + waiting created today
          (() => {
            const now = new Date();

            const startOfToday = new Date(
              now.getFullYear(),
              now.getMonth(),
              now.getDate(),
            );

            const startOfTomorrow = new Date(
              now.getFullYear(),
              now.getMonth(),
              now.getDate() + 1,
            );

            return supabase
              .from("tickets")
              .select("id", { count: "exact", head: true })
              .eq("warehouse_id", whId)
              .eq("is_deleted", false)
              .in("status", ["active", "intermediate", "waiting"])
              .gte("assigned_at", startOfToday.toISOString())
              .lt("assigned_at", startOfTomorrow.toISOString());
          })(),

          // Pending Task:
          // active + intermediate + waiting created before today
          (() => {
            const now = new Date();

            const startOfToday = new Date(
              now.getFullYear(),
              now.getMonth(),
              now.getDate(),
            );

            return supabase
              .from("tickets")
              .select("id", { count: "exact", head: true })
              .eq("warehouse_id", whId)
              .eq("is_deleted", false)
              .in("status", ["active", "intermediate", "waiting"])
              .lt("assigned_at", startOfToday.toISOString());
          })(),

          // Ready to dispatch
          supabase
            .from("tickets")
            .select("id", { count: "exact", head: true })
            .eq("warehouse_id", whId)
            .eq("is_deleted", false)
            .eq("status", "waiting")
            .eq("waiting_status", "ready_to_dispatch"),

          // Spares ready
          supabase
            .from("tickets")
            .select("id", { count: "exact", head: true })
            .eq("warehouse_id", whId)
            .eq("is_deleted", false)
            .eq("status", "waiting")
            .eq("waiting_status", "spares_ready"),

          // Engineers
          supabase
            .from("profiles")
            .select("id", { count: "exact", head: true })
            .eq("role", "engineer")
            .eq("warehouse_id", whId)
            .eq("is_deleted", false),

          // Customers
          supabase
            .from("customers")
            .select("id", { count: "exact", head: true })
            .eq("warehouse_id", whId)
            .eq("is_deleted", false),

          // Installation pending
          supabase
            .from("products")
            .select("id", { count: "exact", head: true })
            .eq("warehouse_id", whId)
            .eq("installation_status", "pending"),
        ]);

        if (totalTasksResult.error) throw totalTasksResult.error;
        if (activeResult.error) throw activeResult.error;
        if (intermediateResult.error) throw intermediateResult.error;
        if (waitingResult.error) throw waitingResult.error;
        if (completedResult.error) throw completedResult.error;
        if (closedResult.error) throw closedResult.error;
        if (cancelledResult.error) throw cancelledResult.error;
        if (todayResult.error) throw todayResult.error;
        if (pendingTaskResult.error) throw pendingTaskResult.error;
        if (readyToDispatchResult.error) throw readyToDispatchResult.error;
        if (sparesReadyResult.error) throw sparesReadyResult.error;
        if (engineersResult.error) throw engineersResult.error;
        if (customersResult.error) throw customersResult.error;
        if (installationPendingResult.error) {
          throw installationPendingResult.error;
        }

        const active = activeResult.count ?? 0;
        const intermediate = intermediateResult.count ?? 0;
        const waiting = waitingResult.count ?? 0;
        const completed = completedResult.count ?? 0;
        const closed = closedResult.count ?? 0;
        const cancelled = cancelledResult.count ?? 0;

        const total =
          active + intermediate + waiting + completed + closed + cancelled;

        setCounts({
          total,
          totalTasks: totalTasksResult.count ?? 0,
          active,
          intermediate,
          waiting,
          completed,
          closed,
          cancelled,
          engineers: engineersResult.count ?? 0,
          customers: customersResult.count ?? 0,
          installationPending: installationPendingResult.count ?? 0,
          today: todayResult.count ?? 0,
          pendingTask: pendingTaskResult.count ?? 0,
          readyToDispatch: readyToDispatchResult.count ?? 0,
          sparesReady: sparesReadyResult.count ?? 0,
          engineerNotAssigned: engineerNotAssignedResult.count ?? 0,
        });
      } catch (error) {
        console.error("Failed to load admin dashboard:", error);
      } finally {
        setLoading(false);
      }
    };

    loadDashboard();
  }, [profile?.warehouse_id, refreshKey]);

  const openInstallationPending = async () => {
    setInstallationPendingOpen(true);

    if (!profile?.warehouse_id) return;

    try {
      // 1. Get only products whose installation is pending
      const { data: products, error: productsError } = await supabase
        .from("products")
        .select(
          `
            id,
            customer_id,
            product_name,
            purchase_date,
            installation_status,
            installation_date
          `,
        )
        .eq("warehouse_id", profile.warehouse_id)
        .eq("installation_status", "pending");

      if (productsError) {
        throw productsError;
      }

      if (!products || products.length === 0) {
        setInstallationPendingCustomers([]);
        return;
      }

      // 2. Get the customer IDs from those pending products
      const customerIds = [
        ...new Set(
          products.map((product) => product.customer_id).filter(Boolean),
        ),
      ];

      if (customerIds.length === 0) {
        setInstallationPendingCustomers(
          products.map((product) => ({
            ...product,
            customer: null,
          })),
        );
        return;
      }

      // 3. Get customer information
      const { data: customers, error: customersError } = await supabase
        .from("customers")
        .select(
          `
            id,
            customer_name,
            mobile
          `,
        )
        .in("id", customerIds);

      if (customersError) {
        throw customersError;
      }

      // 4. Combine product + customer information
      const customerMap = new Map(
        (customers ?? []).map((customer) => [customer.id, customer]),
      );

      const combinedData = products.map((product) => ({
        ...product,
        customer: customerMap.get(product.customer_id) ?? null,
      }));

      setInstallationPendingCustomers(combinedData);
    } catch (error) {
      console.error("Failed to load pending installations:", error);

      setInstallationPendingCustomers([]);
    }
  };
  const openInstallationPendingEdit = (product: any) => {
    setInstallationPendingEdit(product);
    setInstallationPendingEditErrors({});
    setInstallationPendingEditOpen(true);
  };
  const validateInstallationPendingEdit = () => {
    const errors: {
      customerName?: string;
      mobile?: string;
      productName?: string;
      purchaseDate?: string;
      installationDate?: string;
    } = {};

    const customerName =
      installationPendingEdit?.customer?.customer_name?.trim() ?? "";

    const mobile = installationPendingEdit?.customer?.mobile?.trim() ?? "";

    const productName = installationPendingEdit?.product_name?.trim() ?? "";

    const purchaseDate = installationPendingEdit?.purchase_date?.trim() ?? "";

    const installationStatus =
      installationPendingEdit?.installation_status ?? "pending";

    const installationDate =
      installationPendingEdit?.installation_date?.trim() ?? "";

    if (installationStatus === "completed") {
      if (!installationDate) {
        errors.installationDate = "Installation date is required.";
      } else if (!/^\d{4}-\d{2}-\d{2}$/.test(installationDate)) {
        errors.installationDate = "Please enter a valid installation date.";
      }
    }

    // Customer name
    if (!customerName) {
      errors.customerName = "Customer name is required.";
    }

    // Mobile number
    if (!mobile) {
      errors.mobile = "Mobile number is required.";
    } else {
      const digitsOnly = mobile.replace(/\D/g, "");

      if (!/^[0-9+\s()-]+$/.test(mobile)) {
        errors.mobile = "Please enter a valid mobile number.";
      } else if (digitsOnly.length < 10 || digitsOnly.length > 15) {
        errors.mobile = "Mobile number must contain 10 to 15 digits.";
      }
    }

    // Product name
    if (!productName) {
      errors.productName = "Product name is required.";
    } else if (productName.length < 2) {
      errors.productName = "Product name must be at least 2 characters.";
    }

    // Purchase date
    if (!purchaseDate) {
      errors.purchaseDate = "Purchase date is required.";
    } else if (!/^\d{4}-\d{2}-\d{2}$/.test(purchaseDate)) {
      errors.purchaseDate = "Please enter a valid purchase date.";
    } else {
      const selectedDate = new Date(`${purchaseDate}T00:00:00`);

      if (Number.isNaN(selectedDate.getTime())) {
        errors.purchaseDate = "Please enter a valid purchase date.";
      }
    }

    setInstallationPendingEditErrors(errors);

    return Object.keys(errors).length === 0;
  };
  const handleSaveInstallationPendingEdit = async () => {
    const isValid = validateInstallationPendingEdit();

    if (!isValid) {
      setInstallationPendingEditErrors((current) => ({
        ...current,
        general: "Please fix the highlighted fields before saving.",
      }));
      return;
    }

    if (!installationPendingEdit) return;

    try {
      const installationStatus =
        installationPendingEdit.installation_status ?? "pending";

      const installationDate =
        installationStatus === "completed"
          ? installationPendingEdit.installation_date?.trim() || null
          : null;

      // Update customer
      const { error: customerError } = await supabase
        .from("customers")
        .update({
          customer_name:
            installationPendingEdit.customer?.customer_name?.trim(),
          mobile: installationPendingEdit.customer?.mobile?.trim(),
        })
        .eq("id", installationPendingEdit.customer_id);

      if (customerError) {
        throw customerError;
      }

      // console.log("ADMIN INSTALLATION SAVE:", {
      //   productId: installationPendingEdit.id,
      //   installationStatus,
      //   installationDate,
      //   installationDateType: typeof installationDate,
      // });

      // Update product
      const { data: updatedProduct, error: productError } = await supabase
        .from("products")
        .update({
          product_name: installationPendingEdit.product_name?.trim(),
          purchase_date: installationPendingEdit.purchase_date,
          installation_status: installationStatus,
          installation_date:
            installationStatus === "completed" ? installationDate : null,
        })
        .eq("id", installationPendingEdit.id)
        .select("id, installation_status, installation_date")
        .single();

      // console.log("ADMIN PRODUCT UPDATE RESULT:", {
      //   updatedProduct,
      //   productError,
      // });

      if (productError) {
        throw productError;
      }

      if (!updatedProduct) {
        throw new Error("Product update returned no row.");
      }

      if (
        installationStatus === "completed" &&
        updatedProduct.installation_date !== installationDate
      ) {
        console.error("INSTALLATION DATE WAS NOT PERSISTED:", {
          sent: installationDate,
          received: updatedProduct.installation_date,
        });

        throw new Error(
          `Installation date was not persisted. Sent: ${installationDate}, Received: ${updatedProduct.installation_date}`,
        );
      }

      setInstallationPendingEditOpen(false);
      setInstallationPendingEdit(null);
      setInstallationPendingEditErrors({});

      await openInstallationPending();
    } catch (error) {
      console.error("Failed to save installation pending edit:", error);

      setInstallationPendingEditErrors({
        general: "Failed to save changes. Please try again.",
      });
    }
  };

  if (loading || !counts) {
    return (
      <AppShell role="admin">
        <LoadingScreen label="Loading dashboard…" />
      </AppShell>
    );
  }

  const ticketStatusCards: {
    label: string;
    value: number;
    to: string;
    icon: React.ReactNode;
    accent: string;
  }[] = [
    {
      label: "Total Tickets",
      value: counts.totalTasks,
      to: "/admin/tickets",
      icon: <ClipboardList className="h-5 w-5" />,
      accent:
        "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 dark:text-indigo-300",
    },
    {
      label: "Today task",
      value: counts.today,
      to: "/admin/tickets?dashboardFilter=today",
      icon: <Clock className="h-5 w-5" />,
      accent: "text-sky-600 bg-sky-50 dark:bg-sky-950/40 dark:text-sky-300",
    },
    {
      label: "Pending Task",
      value: counts.pendingTask,
      to: "/admin/tickets?dashboardFilter=pending-task",
      icon: <Clock className="h-5 w-5" />,
      accent: "text-sky-600 bg-sky-50 dark:bg-sky-950/40 dark:text-sky-300",
    },
    {
      label: "Engineer Not Assigned",
      value: counts.engineerNotAssigned,
      to: "/admin/tickets?dashboardFilter=engineer-not-assigned",
      icon: <Hourglass className="h-5 w-5" />,
      accent:
        "text-slate-600 bg-slate-100 dark:bg-slate-800 dark:text-slate-300",
    },

    {
      label: "New Service",
      value: counts.active,
      to: "/admin/tickets?status=active",
      icon: <Activity className="h-5 w-5" />,
      accent:
        "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300",
    },
    {
      label: "In Progress",
      value: counts.intermediate,
      to: "/admin/tickets?status=intermediate",
      icon: <TrendingUp className="h-5 w-5" />,
      accent: "text-blue-600 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-300",
    },
    {
      label: "Waiting",
      value: counts.waiting,
      to: "/admin/tickets?status=waiting",
      icon: <Hourglass className="h-5 w-5" />,
      accent:
        "text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300",
    },
    {
      label: "Ready to dispatch",
      value: counts.readyToDispatch,
      to: "/admin/tickets?status=waiting&waitingStatus=ready_to_dispatch",
      icon: <ClipboardList className="h-5 w-5" />,
      accent: "text-cyan-600 bg-cyan-50 dark:bg-cyan-950/40 dark:text-cyan-300",
    },
    {
      label: "Spares ready",
      value: counts.sparesReady,
      to: "/admin/tickets?status=waiting&waitingStatus=spares_ready",
      icon: <Wrench className="h-5 w-5" />,
      accent:
        "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300",
    },
    {
      label: "Completed",
      value: counts.completed,
      to: "/admin/tickets?status=completed",
      icon: <CheckCircle2 className="h-5 w-5" />,
      accent: "text-teal-600 bg-teal-50 dark:bg-teal-950/40 dark:text-teal-300",
    },
    {
      label: "Closed",
      value: counts.closed,
      to: "/admin/tickets?status=closed",
      icon: <Archive className="h-5 w-5" />,
      accent:
        "text-slate-600 bg-slate-100 dark:bg-slate-800 dark:text-slate-300",
    },
    {
      label: "Cancelled",
      value: counts.cancelled,
      to: "/admin/tickets?status=cancelled",
      icon: <Archive className="h-5 w-5" />,
      accent: "text-red-600 bg-red-50 dark:bg-red-950/40 dark:text-red-300",
    },
    {
      label: "Product Installation Pending",
      value: counts.installationPending,
      to: "",
      icon: <Hourglass className="h-5 w-5" />,
      accent:
        "text-amber-600 bg-amber-50 dark:bg-amber-950/40 dark:text-amber-300",
    },
  ];
  const groupedTaskLabels = [
    "Today task",
    "Pending Task",
    "Engineer Not Assigned",
  ];

  const groupedTaskCards = ticketStatusCards.filter((c) =>
    groupedTaskLabels.includes(c.label),
  );

  const totalTasksCard = ticketStatusCards.find(
    (c) => c.label === "Total Tickets",
  );

  const serviceStatusLabels = ["New Service", "In Progress", "Waiting"];

  const serviceStatusCards = ticketStatusCards.filter((c) =>
    serviceStatusLabels.includes(c.label),
  );

  const remainingCards = ticketStatusCards.filter(
    (c) =>
      !["Total Tickets", ...groupedTaskLabels, ...serviceStatusLabels].includes(
        c.label,
      ),
  );
  const peopleCards: {
    label: string;
    value: number;
    to: string;
    icon: React.ReactNode;
    accent: string;
  }[] = [
    {
      label: "Engineers",
      value: counts.engineers,
      to: "/admin/engineers",
      icon: <Wrench className="h-5 w-5" />,
      accent:
        "text-indigo-600 bg-indigo-50 dark:bg-indigo-950/40 dark:text-indigo-300",
    },
    {
      label: "Customers",
      value: counts.customers,
      to: "/admin/customers",
      icon: <Users className="h-5 w-5" />,
      accent:
        "text-violet-600 bg-violet-50 dark:bg-violet-950/40 dark:text-violet-300",
    },
  ];

  return (
    <AppShell role="admin">
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Dashboard
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {profile?.warehouse?.name
            ? `${profile.warehouse.name}overview`
            : "Your branch overview"}
          .
        </p>
      </div>

      {/* Tickets section */}
      <div className="mb-2 flex items-center gap-2">
        <ClipboardList className="h-5 w-5 text-teal-600 dark:text-teal-400" />
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Tickets
        </h2>
      </div>

      {/* Total Tickets — featured card with inline breakdown */}
      <Link to="/admin/tickets" className="group mb-4 block">
        <Card className="overflow-hidden transition-shadow group-hover:shadow-md">
          <div className="flex flex-col gap-5 bg-gradient-to-r from-teal-50 to-teal-50/30 p-6 dark:from-teal-950/30 dark:to-transparent sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-sm font-medium text-teal-700 dark:text-teal-300">
                Total Tickets
              </p>
              <p className="mt-2 text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                {counts.total}
              </p>
            </div>
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-600 text-white shadow-lg shadow-teal-600/20">
              <ClipboardList className="h-7 w-7" />
            </div>
          </div>
          {/* mini breakdown bars */}
          <div className="space-y-2.5 px-6 py-4">
            {[
              {
                label: "Active",
                value: counts.active,
                color: "bg-emerald-500",
              },
              {
                label: "Intermediate",
                value: counts.intermediate,
                color: "bg-blue-500",
              },
              {
                label: "Waiting",
                value: counts.waiting,
                color: "bg-amber-500",
              },
              {
                label: "Completed",
                value: counts.completed,
                color: "bg-teal-500",
              },
              { label: "Closed", value: counts.closed, color: "bg-slate-400" },
              {
                label: "Cancelled",
                value: counts.cancelled,
                color: "bg-red-500",
              },
            ].map((row) => (
              <div key={row.label}>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400">
                    {row.label}
                  </span>
                  <span className="font-medium text-slate-700 dark:text-slate-300">
                    {row.value}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className={`h-full rounded-full ${row.color} transition-all`}
                    style={{
                      width: `${counts.total ? (row.value / counts.total) * 100 : 0}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </Card>
      </Link>

      {/* Task Group + remaining first card */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-4">
        {/* Total Tickets — featured card with inline donut chart */}
        {totalTasksCard && (
          <Link to={totalTasksCard.to} className="group mb-4 block">
            <Card className="transition-shadow group-hover:shadow-md">
              <div className="flex items-center justify-between gap-2 p-4">
                <div className="min-w-0 flex-1">
                  <div
                    className={`mb-3 flex h-10 w-10 items-center justify-center rounded-xl ${totalTasksCard.accent}`}
                  >
                    {totalTasksCard.icon}
                  </div>
                  <p className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    {counts.total}
                  </p>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {totalTasksCard.label}
                  </p>
                </div>
                <div className="ml-auto shrink-0">
                  <TicketStatusDonut
                    finished={counts.closed + counts.cancelled}
                    pending={counts.total - (counts.closed + counts.cancelled)}
                    compact
                  />
                </div>
              </div>
            </Card>
          </Link>
        )}
        <div className="rounded-2xl border border-dashed border-green-400 bg-green-50 p-4 dark:border-amber-500/60 dark:bg-amber-950/10 lg:col-span-3">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {groupedTaskCards.map((c) => (
              <Link key={c.label} to={c.to} className="group">
                <Card className="transition-shadow group-hover:shadow-md">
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
                        {c.label === "Today task" ? "Today's Task" : c.label}
                      </p>
                    </div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </div>

        {/* Empty fourth column - preserves existing interface width */}
        <div />
      </div>

      {/* Service Status Group + Ready to Dispatch */}
      <div className="mt-8 grid grid-cols-1 gap-4 lg:grid-cols-4">
        {/* Service Status Group */}
        <div className="rounded-2xl border border-dashed border-blue-400 bg-blue-50 p-4 dark:border-blue-500/60 dark:bg-blue-950/10 lg:col-span-3">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {serviceStatusCards.map((c) => (
              <Link key={c.label} to={c.to} className="group">
                <Card className="transition-shadow group-hover:shadow-md">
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
                        {c.label === "New Service" ? "New service" : c.label}
                      </p>
                    </div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>
        </div>

        {/* Ready to dispatch — existing card */}
        {remainingCards
          .filter((c) => c.label === "Ready to dispatch")
          .map((c) => (
            <Link key={c.label} to={c.to} className="group">
              <Card className="h-full transition-shadow group-hover:shadow-md">
                <div className="flex h-full flex-col gap-3 p-4">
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
          ))}
      </div>

      {/* Remaining existing cards */}
      <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
        {remainingCards
          .filter((c) => c.label !== "Ready to dispatch")
          .map((c) =>
            c.label === "Product Installation Pending" ? (
              <button
                key={c.label}
                type="button"
                onClick={openInstallationPending}
                className="group block w-full text-left"
              >
                <Card className="transition-shadow group-hover:shadow-md">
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
                <Card className="transition-shadow group-hover:shadow-md">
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

      {/* Team & Customers section */}
      <div className="mb-2 mt-10 flex items-center gap-2">
        <Users className="h-5 w-5 text-teal-600 dark:text-teal-400" />
        <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">
          Team & Customers
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {peopleCards.map((c) => (
          <Link key={c.label} to={c.to} className="group">
            <Card className="transition-shadow group-hover:shadow-md">
              <div className="flex items-center justify-between p-5">
                <div>
                  <p className="text-sm font-medium text-slate-500 dark:text-slate-400">
                    {c.label}
                  </p>
                  <p className="mt-2 text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                    {c.value}
                  </p>
                </div>
                <div
                  className={`flex h-11 w-11 items-center justify-center rounded-xl ${c.accent}`}
                >
                  {c.icon}
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>

      <div className="mt-8 grid grid-cols-1 gap-4">
        <Card className="p-5">
          <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Quick actions
          </h3>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Link
              to="/admin/customers"
              className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm font-medium text-slate-700 hover:border-teal-300 hover:bg-teal-50/50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-teal-950/20"
            >
              <Users className="h-5 w-5 text-teal-600" /> Register product
            </Link>
            <Link
              to="/admin/tickets"
              className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm font-medium text-slate-700 hover:border-teal-300 hover:bg-teal-50/50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-teal-950/20"
            >
              <ClipboardList className="h-5 w-5 text-teal-600" /> Generate
              ticket
            </Link>
            <Link
              to="/admin/transfers"
              className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm font-medium text-slate-700 hover:border-teal-300 hover:bg-teal-50/50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-teal-950/20"
            >
              <ArrowRightLeft className="h-5 w-5 text-teal-600" /> Transfer
              requests
            </Link>
            <Link
              to="/admin/engineers"
              className="flex items-center gap-3 rounded-xl border border-slate-200 p-3 text-sm font-medium text-slate-700 hover:border-teal-300 hover:bg-teal-50/50 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-teal-950/20"
            >
              <Wrench className="h-5 w-5 text-teal-600" /> Manage engineers
            </Link>
          </div>
        </Card>
      </div>
      <Modal
        open={installationPendingOpen}
        onClose={() => setInstallationPendingOpen(false)}
        title="Product Installation Pending"
        size="lg"
      >
        <div className="w-full">
          <div className="max-h-[520px] overflow-y-auto overflow-x-hidden rounded-xl border border-slate-200 dark:border-slate-700">
            <table className="w-full table-fixed text-left text-sm">
              <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800">
                <tr>
                  <th className="w-[23%] px-4 py-3 text-left font-semibold text-slate-700 dark:text-slate-200">
                    Customer name
                  </th>

                  <th className="w-[18%] px-4 py-3 text-left font-semibold text-slate-700 dark:text-slate-200">
                    Mobile number
                  </th>

                  <th className="w-[27%] px-4 py-3 text-left font-semibold text-slate-700 dark:text-slate-200">
                    Product name
                  </th>

                  <th className="w-[17%] px-4 py-3 text-left font-semibold text-slate-700 dark:text-slate-200">
                    Purchase date
                  </th>

                  <th className="w-[15%] px-4 py-3 text-center font-semibold text-slate-700 dark:text-slate-200">
                    Action
                  </th>
                </tr>
              </thead>

              <tbody>
                {installationPendingCustomers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-10 text-center text-slate-500 dark:text-slate-400"
                    >
                      No product installation pending customers.
                    </td>
                  </tr>
                ) : (
                  installationPendingCustomers.map((product) => (
                    <tr
                      key={product.id}
                      className="border-t border-slate-200 dark:border-slate-700"
                    >
                      <td className="break-words px-4 py-4 text-slate-700 dark:text-slate-200">
                        {product.customer?.customer_name ?? "—"}
                      </td>

                      <td className="break-words px-4 py-4 text-slate-700 dark:text-slate-200">
                        {product.customer?.mobile ?? "—"}
                      </td>

                      <td className="break-words px-4 py-4 text-slate-700 dark:text-slate-200">
                        {product.product_name ?? "—"}
                      </td>

                      <td className="break-words px-4 py-4 text-slate-700 dark:text-slate-200">
                        {product.purchase_date ?? "—"}
                      </td>

                      <td className="px-4 py-4 text-center">
                        <button
                          type="button"
                          onClick={() => openInstallationPendingEdit(product)}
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
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={() => setInstallationPendingOpen(false)}
              className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Close
            </button>
          </div>
        </div>
      </Modal>
      <Modal
        open={installationPendingEditOpen}
        onClose={() => {
          setInstallationPendingEditOpen(false);
          setInstallationPendingEdit(null);
        }}
        title="Edit Product Installation Pending"
        size="lg"
      >
        {installationPendingEdit && (
          <div className="flex max-h-[70vh] flex-col">
            {/* Scrollable form content */}
            <div className="min-h-0 flex-1 overflow-y-auto pr-2">
              <div className="space-y-5">
                {/* Customer Name */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Customer name
                  </label>

                  <input
                    type="text"
                    value={
                      installationPendingEdit.customer?.customer_name ?? ""
                    }
                    readOnly
                    onChange={(e) => {
                      setInstallationPendingEdit({
                        ...installationPendingEdit,
                        customer: {
                          ...installationPendingEdit.customer,
                          customer_name: e.target.value,
                        },
                      });

                      setInstallationPendingEditErrors((current) => ({
                        ...current,
                        customerName: undefined,
                        general: undefined,
                      }));
                    }}
                    className="w-full cursor-not-allowed rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-600 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                  />

                  {installationPendingEditErrors.customerName && (
                    <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">
                      {installationPendingEditErrors.customerName}
                    </p>
                  )}
                </div>

                {/* Mobile Number */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Mobile number
                  </label>

                  <input
                    type="text"
                    value={installationPendingEdit.customer?.mobile ?? ""}
                    readOnly
                    onChange={(e) => {
                      setInstallationPendingEdit({
                        ...installationPendingEdit,
                        customer: {
                          ...installationPendingEdit.customer,
                          mobile: e.target.value,
                        },
                      });

                      setInstallationPendingEditErrors((current) => ({
                        ...current,
                        mobile: undefined,
                        general: undefined,
                      }));
                    }}
                    className="w-full cursor-not-allowed rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-600 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                  />

                  {installationPendingEditErrors.mobile && (
                    <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">
                      {installationPendingEditErrors.mobile}
                    </p>
                  )}
                </div>

                {/* Product Name */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Product name
                  </label>

                  <input
                    type="text"
                    value={installationPendingEdit.product_name ?? ""}
                    readOnly
                    onChange={(e) => {
                      setInstallationPendingEdit({
                        ...installationPendingEdit,
                        product_name: e.target.value,
                      });

                      setInstallationPendingEditErrors((current) => ({
                        ...current,
                        productName: undefined,
                        general: undefined,
                      }));
                    }}
                    className="w-full cursor-not-allowed rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-600 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                  />

                  {installationPendingEditErrors.productName && (
                    <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">
                      {installationPendingEditErrors.productName}
                    </p>
                  )}
                </div>

                {/* Purchase Date */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Purchase date
                  </label>

                  <input
                    type="date"
                    value={installationPendingEdit.purchase_date ?? ""}
                    readOnly
                    onChange={(e) => {
                      setInstallationPendingEdit({
                        ...installationPendingEdit,
                        purchase_date: e.target.value,
                      });

                      setInstallationPendingEditErrors((current) => ({
                        ...current,
                        purchaseDate: undefined,
                        general: undefined,
                      }));
                    }}
                    className="w-full cursor-not-allowed rounded-xl border border-slate-300 bg-slate-100 px-4 py-3 text-sm text-slate-600 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400"
                  />

                  {installationPendingEditErrors.purchaseDate && (
                    <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">
                      {installationPendingEditErrors.purchaseDate}
                    </p>
                  )}
                </div>

                {/* Installation Status */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                    Installation status
                  </label>

                  <select
                    value={
                      installationPendingEdit.installation_status ?? "pending"
                    }
                    onChange={(e) => {
                      const status = e.target.value;

                      setInstallationPendingEdit({
                        ...installationPendingEdit,
                        installation_status: status,
                        installation_date:
                          status === "pending"
                            ? null
                            : (installationPendingEdit.installation_date ?? ""),
                      });

                      setInstallationPendingEditErrors((current) => ({
                        ...current,
                        general: undefined,
                        installationDate: undefined,
                      }));
                    }}
                    className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                  >
                    <option value="pending">Pending</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>

                {/* Installation Date */}
                <div>
                  <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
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
                      setInstallationPendingEdit({
                        ...installationPendingEdit,
                        installation_date: e.target.value,
                      });

                      setInstallationPendingEditErrors((current) => ({
                        ...current,
                        installationDate: undefined,
                        general: undefined,
                      }));
                    }}
                    className="w-full rounded-xl border border-slate-300 px-4 py-3 text-sm outline-none focus:border-teal-500 focus:ring-2 focus:ring-teal-500/20 disabled:cursor-not-allowed disabled:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:disabled:bg-slate-900"
                  />

                  {installationPendingEditErrors.installationDate && (
                    <p className="mt-1.5 text-sm text-red-600 dark:text-red-400">
                      {installationPendingEditErrors.installationDate}
                    </p>
                  )}
                </div>

                {/* General Error */}
                {installationPendingEditErrors.general && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
                    {installationPendingEditErrors.general}
                  </div>
                )}
              </div>
            </div>

            {/* Fixed footer buttons */}
            <div className="mt-4 flex shrink-0 justify-end gap-3 border-t border-slate-200 pt-4 dark:border-slate-700">
              <button
                type="button"
                onClick={() => {
                  setInstallationPendingEditOpen(false);
                  setInstallationPendingEdit(null);
                }}
                className="rounded-xl border border-slate-200 px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleSaveInstallationPendingEdit}
                className="rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-teal-700"
              >
                Save Changes
              </button>
            </div>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
