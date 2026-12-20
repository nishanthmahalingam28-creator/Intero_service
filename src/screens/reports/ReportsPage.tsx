import { useEffect, useMemo, useState } from "react";
import {
  FileBarChart,
  Users,
  ClipboardList,
  Wrench,
  
  FileText,
  FileSpreadsheet,
  File as FileCsv,
  Star,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select } from "@/components/ui/Input";
import { Badge } from "@/components/ui/Badge";
import { EmptyState, LoadingScreen } from "@/components/ui/Feedback";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/useToast";
import {
  runCustomerReport,
  runTicketReport,
  runEngineerPerformance,
  runInstallationReport,
  exportRowsToCsv,
  exportRowsToExcel,
  exportRowsToPdf,
  type CustomerReportFilters,
  type TicketReportFilters,
  type EngineerPerformanceFilters,
  type InstallationReportFilters,
} from "@/services/reportsService";
import { listWarehouses } from "@/services/warehouseService";
import { listEngineers } from "@/services/engineerService";
import { listCustomers } from "@/services/customerService";
import { listZones, type ZoneOption } from "@/services/zoneService";
import { supabase } from "@/lib/supabase";
import type {
  Priority,
  TicketStatus,
  Warehouse,
  Profile,
  Customer,
  Product,
  
} from "@/types";

type ReportType = "customer" | "ticket" | "engineer" | "installation";

const STATUS_OPTIONS: TicketStatus[] = [
  "active",
  "intermediate",
  "waiting",
  "completed",
  "closed",
  "cancelled",
];

type MultiSelectOption = {
  id: string;
  label: string;
  secondary?: string;
};

function MultiSelectAutocomplete({
  options,
  selectedIds,
  onChange,
  placeholder,
}: {
  options: MultiSelectOption[];
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  placeholder: string;
}) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);

  const selectedOptions = options.filter((option) =>
    selectedIds.includes(option.id),
  );

  const filteredOptions = options.filter((option) => {
    if (selectedIds.includes(option.id)) {
      return false;
    }

    const q = query.trim().toLowerCase();

    if (!q) return true;

    return (
      option.label.toLowerCase().includes(q) ||
      (option.secondary?.toLowerCase().includes(q) ?? false)
    );
  });

  const selectOption = (id: string) => {
    onChange([...selectedIds, id]);
    setQuery("");
    setOpen(true);
  };

  const removeOption = (id: string) => {
    onChange(selectedIds.filter((selectedId) => selectedId !== id));
  };

  return (
    <div className={`relative ${open ? "z-50" : "z-30"}`}>
      <div
        className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
        onClick={() => setOpen(true)}
      >
        <div className="flex flex-wrap items-center gap-2">
          {selectedOptions.map((option) => (
            <span
              key={option.id}
              className="inline-flex items-center gap-1 rounded-lg bg-teal-50 px-2 py-1 text-xs font-medium text-teal-700 dark:bg-teal-950/40 dark:text-teal-300"
            >
              {option.label}

              {option.secondary && (
                <span className="text-teal-500 dark:text-teal-400">
                  ({option.secondary})
                </span>
              )}

              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  removeOption(option.id);
                }}
                className="ml-1 text-teal-600 hover:text-red-600 dark:text-teal-300 dark:hover:text-red-400"
              >
                ×
              </button>
            </span>
          ))}

          <input
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            placeholder={
              selectedOptions.length === 0 ? placeholder : "Search another…"
            }
            className="min-w-[120px] flex-1 border-0 bg-transparent p-0 text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-slate-100"
          />
        </div>
      </div>

      {open && (
        <>
          <button
            type="button"
            aria-label="Close suggestions"
            className="fixed inset-0 z-10 cursor-default"
            onClick={() => setOpen(false)}
          />

          <div className="absolute left-0 right-0 z-50 mt-1 max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-3 text-sm text-slate-500 dark:text-slate-400">
                No matches found.
              </div>
            ) : (
              filteredOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => selectOption(option.id)}
                  className="flex w-full items-center justify-between px-3 py-2.5 text-left text-sm hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  <span className="font-medium text-slate-700 dark:text-slate-200">
                    {option.label}
                  </span>

                  {option.secondary && (
                    <span className="ml-3 text-xs text-slate-400">
                      {option.secondary}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default function ReportsPage() {
  const { profile } = useAuth();
  const { toast } = useToast();
  const isSuperAdmin = profile?.role === "super_admin";
  const isEngineer = profile?.role === "engineer";
  const [reportType, setReportType] = useState<ReportType>(
    profile?.role === "engineer" ? "ticket" : "customer",
  );

  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [engineers, setEngineers] = useState<Profile[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<Record<string, unknown>[]>([]);
  const [hasRun, setHasRun] = useState(false);

  // shared filters
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [whFilter, setWhFilter] = useState("");
  const [stateFilter, setStateFilter] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [zoneFilter, setZoneFilter] = useState("");
  const [zones, setZones] = useState<ZoneOption[]>([]);
  // Load shared zones for all report types and roles
  useEffect(() => {
    let cancelled = false;

    const loadZones = async () => {
      try {
        const data = await listZones();

        if (!cancelled) {
          setZones(data);
        }
      } catch (error) {
        if (!cancelled) {
          toast((error as Error).message, "error");
        }
      }
    };

    void loadZones();

    return () => {
      cancelled = true;
    };
  }, [toast]);
  const stateOptions = useMemo(() => {
    return Array.from(
      new Set(
        customers
          .map((c) => c.state)
          .filter((value): value is string =>
            Boolean(value?.trim()),
          ),
      ),
    ).sort((a, b) => a.localeCompare(b));
  }, [customers]);

  const districtOptions = useMemo(() => {
    const matchingCustomers = stateFilter
      ? customers.filter((c) => c.state === stateFilter)
      : customers;

    return Array.from(
      new Set(
        matchingCustomers
          .map((c) => c.district)
          .filter((value): value is string =>
            Boolean(value?.trim()),
          ),
      ),
    ).sort((a, b) => a.localeCompare(b));
  }, [customers, stateFilter]);

  // customer report filters
  const [selectedCustomerNames, setSelectedCustomerNames] = useState<string[]>(
    [],
  );
  const [selectedCustomerPhones, setSelectedCustomerPhones] = useState<
    string[]
  >([]);
  
  const [selectedCustomerProductKeys, setSelectedCustomerProductKeys] =
    useState<string[]>([]);
  const [
    selectedCustomerReportCustomerIds,
    setSelectedCustomerReportCustomerIds,
  ] = useState<string[]>([]);
  

  // ticket report filters
  
  const [selectedTicketStatuses, setSelectedTicketStatuses] = useState<
    TicketStatus[]
  >([]);

  const [selectedTicketEngineerIds, setSelectedTicketEngineerIds] = useState<
    string[]
  >([]);
  const [priority] = useState<Priority | "">("");
  const [selectedCustomerIds, setSelectedCustomerIds] = useState<string[]>([]);
  
  const [selectedTicketProductKeys, setSelectedTicketProductKeys] = useState<
    string[]
  >([]);
  const [installationStatus, setInstallationStatus] = useState<
    "pending" | "completed" | ""
  >("");
  const [selectedInstallationCustomerIds, setSelectedInstallationCustomerIds] =
    useState<string[]>([]);
  const [selectedInstallationProductKeys, setSelectedInstallationProductKeys] =
    useState<string[]>([]);
  // engineer performance filters
  const [selectedEngineerIds, setSelectedEngineerIds] = useState<string[]>([]);

  const effectiveWhId = isSuperAdmin
    ? whFilter || undefined
    : (profile?.warehouse_id ?? undefined);

  // Load warehouses (super admin only) and customers for the effective warehouse
  useEffect(() => {
    (async () => {
      try {
        if (isSuperAdmin) {
          setWarehouses(await listWarehouses(false));
        }
      } catch {
        /* non-fatal */
      }
    })();
  }, [isSuperAdmin]);

  // Load engineers for the effective warehouse (refreshes when warehouse filter changes)
  useEffect(() => {
    (async () => {
      try {
        setEngineers(await listEngineers(effectiveWhId));
      } catch {
        /* non-fatal */
      }
    })();
  }, [effectiveWhId]);

  // Load customers and products for the effective warehouse
  useEffect(() => {
    const loadReportOptions = async () => {
      try {
        // Engineers: load options from their assigned tickets only.
        if (isEngineer) {
          if (!profile?.id) {
            setCustomers([]);
            setProducts([]);
            return;
          }

          const { data: tickets, error: ticketError } = await supabase
            .from("tickets")
            .select("customer_id, product_id")
            .eq("engineer_id", profile.id)
            .eq("is_deleted", false);

          if (ticketError) throw ticketError;

          const customerIds = [
            ...new Set(
              (tickets ?? [])
                .map((t) => t.customer_id)
                .filter((id): id is string => Boolean(id)),
            ),
          ];

          const productIds = [
            ...new Set(
              (tickets ?? [])
                .map((t) => t.product_id)
                .filter((id): id is string => Boolean(id)),
            ),
          ];

          // Load only customers linked to assigned tickets.
          if (customerIds.length === 0) {
            setCustomers([]);
          } else {
            const { data, error } = await supabase
              .from("customers")
              .select("*")
              .in("id", customerIds)
              .eq("is_deleted", false)
              .order("customer_name");

            if (error) throw error;
            setCustomers((data ?? []) as Customer[]);
          }

          // Load only products linked to assigned tickets.
          if (productIds.length === 0) {
            setProducts([]);
          } else {
            const { data, error } = await supabase
              .from("products")
              .select("*")
              .in("id", productIds)
              .eq("is_deleted", false)
              .order("product_name");

            if (error) throw error;
            setProducts((data ?? []) as Product[]);
          }

          return;
        }

        // Existing behavior for admins.
        let custList: Customer[];

        if (effectiveWhId) {
          const { data, error } = await supabase
            .from("customers")
            .select("*")
            .eq("is_deleted", false)
            .eq("warehouse_id", effectiveWhId)
            .order("customer_name", { ascending: true });

          if (error) throw error;
          custList = (data ?? []) as Customer[];
        } else {
          custList = await listCustomers();
        }

        setCustomers(custList);

        let prodList: Product[];

        if (effectiveWhId) {
          const { data, error } = await supabase
            .from("products")
            .select("*")
            .eq("is_deleted", false)
            .eq("warehouse_id", effectiveWhId)
            .order("product_name", { ascending: true });

          if (error) throw error;
          prodList = (data ?? []) as Product[];
        } else {
          const { data, error } = await supabase
            .from("products")
            .select("*")
            .eq("is_deleted", false)
            .order("product_name", { ascending: true });

          if (error) throw error;
          prodList = (data ?? []) as Product[];
        }

        setProducts(prodList);
      } catch (error) {
        console.error("Failed to load report options:", error);
        toast("Failed to load report filters.", "error");
      }
    };

    loadReportOptions();
  }, [isEngineer, profile?.id, effectiveWhId, toast]);



  // Reset dependent filters when warehouse changes
  useEffect(() => {
    setStateFilter("");
    setDistrictFilter("");
    
    setSelectedTicketEngineerIds([]);
    setSelectedTicketStatuses([]);
    setSelectedEngineerIds([]);
    setSelectedCustomerIds([]);
    
    setSelectedTicketProductKeys([]);
    setSelectedCustomerNames([]);
    setSelectedCustomerPhones([]);
    setSelectedInstallationCustomerIds([]);
    setSelectedInstallationProductKeys([]);
    setSelectedCustomerReportCustomerIds([]);
    setSelectedCustomerProductKeys([]);
    setInstallationStatus("");
  }, [whFilter]);

  const resetResults = () => {
    setResults([]);
    setHasRun(false);
  };

  const runReport = async () => {
    setLoading(true);
    try {
      if (reportType === "customer") {
        const f: CustomerReportFilters = {
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          customerNames:
            selectedCustomerNames.length > 0
              ? selectedCustomerNames
              : undefined,
          phoneNumbers:
            selectedCustomerPhones.length > 0
              ? selectedCustomerPhones
              : undefined,
          productIds:
            selectedCustomerProductKeys.length > 0
              ? products
                  .filter((p) => {
                    const productKey = [
                      p.product_name?.trim().toLowerCase(),
                      p.model?.trim().toLowerCase() ?? "",
                    ].join("|||");

                    return selectedCustomerProductKeys.includes(productKey);
                  })
                  .map((p) => p.id)
              : undefined,
          warehouseId: effectiveWhId,
          state: stateFilter || undefined,
          district: districtFilter || undefined,
          zone: zoneFilter || undefined,
        };
        const rows = await runCustomerReport(f);
        setResults(rows as unknown as Record<string, unknown>[]);
      } else if (reportType === "ticket") {
        const f: TicketReportFilters = {
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          statuses:
            selectedTicketStatuses.length > 0
              ? selectedTicketStatuses
              : undefined,

          engineerIds: isEngineer
            ? profile?.id
              ? [profile.id]
              : undefined
            : selectedTicketEngineerIds.length > 0
              ? selectedTicketEngineerIds
              : undefined,

          // Priority is available only to admins.
          priority: isEngineer ? undefined : priority || undefined,
          customerIds:
            selectedCustomerIds.length > 0 ? selectedCustomerIds : undefined,
          productIds:
            selectedTicketProductKeys.length > 0
              ? products
                  .filter((p) => {
                    const productKey = [
                      p.product_name?.trim().toLowerCase(),
                      p.model?.trim().toLowerCase() ?? "",
                    ].join("|||");

                    return selectedTicketProductKeys.includes(productKey);
                  })
                  .map((p) => p.id)
              : undefined,
          warehouseId: effectiveWhId,
          state: stateFilter || undefined,
          district: districtFilter || undefined,
          zone: zoneFilter || undefined,
        };
        const rows = await runTicketReport(f);
        setResults(rows as unknown as Record<string, unknown>[]);
      } else if (reportType === "engineer") {
        const f: EngineerPerformanceFilters = {
          warehouseId: effectiveWhId,
          engineerIds:
            selectedEngineerIds.length > 0 ? selectedEngineerIds : undefined,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          state: stateFilter || undefined,
district: districtFilter || undefined,
          zone: zoneFilter || undefined,
        };

        const rows = await runEngineerPerformance(f);

        setResults(rows as unknown as Record<string, unknown>[]);
      } else if (reportType === "installation") {
        const f: InstallationReportFilters = {
          warehouseId: effectiveWhId,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          installationStatus: installationStatus || undefined,
          customerIds:
            selectedInstallationCustomerIds.length > 0
              ? selectedInstallationCustomerIds
              : undefined,
          productIds:
            selectedInstallationProductKeys.length > 0
              ? products
                  .filter((p) => {
                    const productKey = [
                      p.product_name?.trim().toLowerCase(),
                      p.model?.trim().toLowerCase() ?? "",
                    ].join("|||");

                    return selectedInstallationProductKeys.includes(productKey);
                  })
                  .map((p) => p.id)
              : undefined,
          state: isSuperAdmin ? stateFilter || undefined : undefined,
          district: isSuperAdmin ? districtFilter || undefined : undefined,
          zone: zoneFilter || undefined,
        };

        const rows = await runInstallationReport(f);

        setResults(rows as unknown as Record<string, unknown>[]);
      }
      setHasRun(true);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setLoading(false);
    }
  };

  const exportData = (format: "csv" | "excel" | "pdf") => {
    if (results.length === 0) {
      toast("Run a report first to export results.", "error");
      return;
    }
    const name = `${reportType}-report-${new Date().toISOString().slice(0, 10)}`;
    if (format === "csv") exportRowsToCsv(results, `${name}.csv`);
    else if (format === "excel") exportRowsToExcel(results, `${name}.xlsx`);
    else
      exportRowsToPdf(
        results,
        `${name}.pdf`,
        `${reportType[0].toUpperCase() + reportType.slice(1)} Report`,
      );
    toast(`Exported as ${format.toUpperCase()}.`, "success");
  };

  const role = isEngineer ? "engineer" : isSuperAdmin ? "super_admin" : "admin";

  const tabs: { id: ReportType; label: string; icon: React.ReactNode }[] = [
    {
      id: "customer",
      label: "Customer Report",
      icon: <Users className="h-4 w-4" />,
    },
    {
      id: "ticket",
      label: "Ticket Report",
      icon: <ClipboardList className="h-4 w-4" />,
    },
    {
      id: "engineer",
      label: "Engineer Performance",
      icon: <Wrench className="h-4 w-4" />,
    },
    {
      id: "installation",
      label: "Installation Report",
      icon: <Wrench className="h-4 w-4" />,
    },
  ];
  const visibleTabs = isEngineer
    ? tabs.filter((tab) => tab.id === "ticket")
    : tabs.filter((tab) => tab.id !== "installation" || isSuperAdmin);

  // Ticket report products.
  // Filter by selected customers first, then display each
  // Product Name + Model only once.
  const ticketProductSource =
    selectedCustomerIds.length > 0
      ? products.filter((p) => selectedCustomerIds.includes(p.customer_id))
      : products;

  const uniqueTicketProducts = Array.from(
    new Map(
      ticketProductSource
        .filter((p) => p.product_name)
        .map((p) => {
          const productKey = [
            p.product_name?.trim().toLowerCase(),
            p.model?.trim().toLowerCase() ?? "",
          ].join("|||");

          return [productKey, p];
        }),
    ).values(),
  );

  const customerReportProductSource =
    selectedCustomerReportCustomerIds.length > 0
      ? products.filter((p) =>
          selectedCustomerReportCustomerIds.includes(p.customer_id),
        )
      : products;

  const uniqueCustomerReportProducts = Array.from(
    new Map(
      customerReportProductSource
        .filter((p) => p.product_name)
        .map((p) => {
          const productKey = [
            p.product_name?.trim().toLowerCase(),
            p.model?.trim().toLowerCase() ?? "",
          ].join("|||");

          return [productKey, p];
        }),
    ).values(),
  );
  // Installation report products:
  // Display each Product Name + Model only once.
  // The underlying product records are still retained for report retrieval.
  const installationProductSource =
    selectedInstallationCustomerIds.length > 0
      ? products.filter((p) =>
          selectedInstallationCustomerIds.includes(p.customer_id),
        )
      : products;

  const uniqueInstallationProducts = Array.from(
    new Map(
      installationProductSource
        .filter((p) => p.product_name)
        .map((p) => {
          const productKey = [
            p.product_name?.trim().toLowerCase(),
            p.model?.trim().toLowerCase() ?? "",
          ].join("|||");

          return [productKey, p];
        }),
    ).values(),
  );
  return (
    <AppShell role={role}>
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          Reports
        </h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {isSuperAdmin
            ? "Generate reports across all branches."
            : "Generate reports for your branch."}
        </p>
      </div>

      {/* Report type tabs */}
      <div className="mb-4 flex flex-wrap gap-2">
        {visibleTabs.map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setReportType(t.id);
              resetResults();
            }}
            className={`flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition-colors ${
              reportType === t.id
                ? "bg-teal-600 text-white"
                : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-800 dark:hover:bg-slate-800"
            }`}
          >
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Filters */}
        <Card className="lg:col-span-1">
          <CardHeader title="Filters" subtitle="Combine any filters" />
          <CardBody className="space-y-3">
            {/* Branch filter — always visible for super admin */}
            {isSuperAdmin && (
              <Field label="Branch">
                <Select
                  value={whFilter}
                  onChange={(e) => setWhFilter(e.target.value)}
                >
                  <option value="">All branches</option>
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({w.code})
                    </option>
                  ))}
                </Select>
              </Field>
            )}

            {/* State and District — All service roles */}
            {(isSuperAdmin || profile?.role === "admin" || isEngineer) && (
              <>
                <Field label="State">
                  <Select
                    value={stateFilter}
                    onChange={(e) => {
                      setStateFilter(e.target.value);
                      setDistrictFilter("");
                      resetResults();
                    }}
                  >
                    <option value="">All states</option>

                    {stateOptions.map((state) => (
                      <option key={state} value={state}>
                        {state}
                      </option>
                    ))}
                  </Select>
                </Field>

                <Field label="District">
                  <Select
                    value={districtFilter}
                    onChange={(e) => {
                      setDistrictFilter(e.target.value);
                      resetResults();
                    }}
                  >
                    <option value="">All districts</option>

                    {districtOptions.map((district) => (
                      <option key={district} value={district}>
                        {district}
                      </option>
                    ))}
                  </Select>
                </Field>
              </>
            )}

            {/* Zone — shared across all report types and all roles */}
            <Field label="Zone">
              <Select
                value={zoneFilter}
                onChange={(e) => {
                  setZoneFilter(e.target.value);
                  resetResults();
                }}
              >
                <option value="">All zones</option>
                {zones.map((zone) => (
                  <option key={zone.value} value={zone.value}>
                    {zone.label}
                  </option>
                ))}
              </Select>
            </Field>
            
            {/* Date range — shared across all report types */}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Date from">
                <Input
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                />
              </Field>
              <Field label="Date to">
                <Input
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                />
              </Field>
            </div>

            

            {reportType === "customer" && (
              <>
                <Field label="Customer name / Mobile Number">
                  <MultiSelectAutocomplete
                    options={customers
                      .filter((c) => c.customer_name)
                      .map((c) => ({
                        id: c.id,
                        label: c.customer_name,
                        secondary: c.mobile ?? "",
                      }))}
                    selectedIds={selectedCustomerNames
                      .map(
                        (name) =>
                          customers.find((c) => c.customer_name === name)?.id ??
                          "",
                      )
                      .filter(Boolean)}
                    onChange={(ids) => {
                      setSelectedCustomerReportCustomerIds(ids);

                      setSelectedCustomerNames(
                        ids
                          .map(
                            (id) =>
                              customers.find((c) => c.id === id)
                                ?.customer_name ?? "",
                          )
                          .filter(Boolean),
                      );

                      // Clear previously selected products when customer selection changes
                      setSelectedCustomerProductKeys([]);
                    }}
                    placeholder="Search customer name…"
                  />
                </Field>
                <Field label="Product">
                  <MultiSelectAutocomplete
                    options={uniqueCustomerReportProducts.map((p) => ({
                      id: [
                        p.product_name?.trim().toLowerCase(),
                        p.model?.trim().toLowerCase() ?? "",
                      ].join("|||"),

                      label: `${p.product_name}${p.model ? ` — ${p.model}` : ""}`,
                    }))}
                    selectedIds={selectedCustomerProductKeys}
                    onChange={setSelectedCustomerProductKeys}
                    placeholder="Search product name or model…"
                  />
                </Field>
                {/* <Field label="Phone number">
                  <MultiSelectAutocomplete
                    options={customers
                      .filter((c) => c.mobile)
                      .map((c) => ({
                        id: c.id,
                        label: c.mobile,
                        secondary: c.customer_name,
                      }))}
                    selectedIds={selectedCustomerPhones
                      .map(
                        (phone) =>
                          customers.find((c) => c.mobile === phone)?.id ?? "",
                      )
                      .filter(Boolean)}
                    onChange={(ids) => {
                      setSelectedCustomerPhones(
                        ids
                          .map(
                            (id) =>
                              customers.find((c) => c.id === id)?.mobile ?? "",
                          )
                          .filter(Boolean),
                      );
                    }}
                    placeholder="Search phone number…"
                  />
                </Field>
                <Field label="Product">
                  <Select
                    value={selectedCategoryId}
                    onChange={(e) => {
                      const value = e.target.value;

                      setSelectedCategoryId(value);
                      setSelectedBrandId("");
                      setSelectedModelId("");

                      setBrand("");
                      setModel("");

                      const item = productCategories.find(
                        (c) => c.id === value,
                      );
                      setProductName(item?.name ?? "");
                    }}
                  >
                    <option value="">All products</option>

                    {productCategories.map((product) => (
                      <option key={product.id} value={product.id}>
                        {product.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Brand">
                  <Select
                    value={selectedBrandId}
                    onChange={(e) => {
                      const value = e.target.value;

                      setSelectedBrandId(value);
                      setSelectedModelId("");
                      setModel("");

                      const item = productBrands.find((b) => b.id === value);
                      setBrand(item?.name ?? "");
                    }}
                    disabled={!selectedCategoryId}
                  >
                    <option value="">All brands</option>

                    {productBrands.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </Select>
                </Field>
                <Field label="Model">
                  <Select
                    value={selectedModelId}
                    onChange={(e) => {
                      const value = e.target.value;

                      setSelectedModelId(value);

                      const item = productModels.find((m) => m.id === value);
                      setModel(item?.name ?? "");
                    }}
                    disabled={!selectedBrandId}
                  >
                    <option value="">All models</option>

                    {productModels.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </Select>
                </Field> */}
              </>
            )}

            {reportType === "ticket" && (
              <>
                <Field label="Customer">
                  <MultiSelectAutocomplete
                    options={customers.map((c) => ({
                      id: c.id,
                      label: c.customer_name,
                      secondary: c.mobile ?? c.customer_code,
                    }))}
                    selectedIds={selectedCustomerIds}
                    onChange={(ids) => {
                      setSelectedCustomerIds(ids);
                      setSelectedTicketProductKeys([]);
                    }}
                    placeholder="Search customer name or phone…"
                  />
                </Field>
                <Field label="Product">
                  <MultiSelectAutocomplete
                    options={uniqueTicketProducts.map((p) => ({
                      id: [
                        p.product_name?.trim().toLowerCase(),
                        p.model?.trim().toLowerCase() ?? "",
                      ].join("|||"),
                      label: `${p.product_name}${p.model ? ` — ${p.model}` : ""}`,
                    }))}
                    selectedIds={selectedTicketProductKeys}
                    onChange={setSelectedTicketProductKeys}
                    placeholder="Search product name or model…"
                  />
                </Field>
                {!isEngineer && (
                  <Field label="Engineer">
                    <MultiSelectAutocomplete
                      options={engineers.map(
                        (e): MultiSelectOption => ({
                          id: e.id,
                          label: e.name,
                          secondary: e.email ?? "",
                        }),
                      )}
                      selectedIds={selectedTicketEngineerIds}
                      onChange={setSelectedTicketEngineerIds}
                      placeholder="Search engineer…"
                    />
                  </Field>
                )}
                <Field label="Status">
                  <MultiSelectAutocomplete
                    options={STATUS_OPTIONS.map(
                      (s): MultiSelectOption => ({
                        id: s,
                        label: s[0].toUpperCase() + s.slice(1),
                      }),
                    )}
                    selectedIds={selectedTicketStatuses}
                    onChange={(ids) =>
                      setSelectedTicketStatuses(ids as TicketStatus[])
                    }
                    placeholder="Search or select status…"
                  />
                </Field>
                {/* {!isEngineer && (
                  <Field label="Priority">
                    <Select
                      value={priority}
                      onChange={(e) =>
                        setPriority(e.target.value as Priority | "")
                      }
                    >
                      <option value="">All priorities</option>
                      <option value="low">Low</option>
                      <option value="medium">Medium</option>
                      <option value="high">High</option>
                    </Select>
                  </Field>
                )} */}
              </>
            )}

            {reportType === "engineer" && (
              <Field label="Engineer">
                <MultiSelectAutocomplete
                  options={engineers.map(
                    (e): MultiSelectOption => ({
                      id: e.id,
                      label: e.name,
                      secondary: e.email ?? "",
                    }),
                  )}
                  selectedIds={selectedEngineerIds}
                  onChange={setSelectedEngineerIds}
                  placeholder="Search engineer…"
                />
              </Field>
            )}
            {reportType === "installation" && (
              <>
                <Field label="Customer Name">
                  <MultiSelectAutocomplete
                    options={customers
                      .filter((c) => c.customer_name)
                      .map((c) => ({
                        id: c.id,
                        label: c.customer_name,
                        secondary: c.mobile ?? "",
                      }))}
                    selectedIds={selectedInstallationCustomerIds}
                    onChange={setSelectedInstallationCustomerIds}
                    placeholder="Search customer name…"
                  />
                </Field>
                <Field label="Product">
                  <MultiSelectAutocomplete
                    options={uniqueInstallationProducts.map((p) => ({
                      id: [
                        p.product_name?.trim().toLowerCase(),
                        p.model?.trim().toLowerCase() ?? "",
                      ].join("|||"),
                      label: `${p.product_name}${p.model ? ` — ${p.model}` : ""}`,
                    }))}
                    selectedIds={selectedInstallationProductKeys}
                    onChange={setSelectedInstallationProductKeys}
                    placeholder="Search product name or model…"
                  />
                </Field>
                <Field label="Installation Status">
                  <Select
                    value={installationStatus}
                    onChange={(e) =>
                      setInstallationStatus(
                        e.target.value as "pending" | "completed" | "",
                      )
                    }
                  >
                    <option value="">All installation statuses</option>
                    <option value="pending">Pending</option>
                    <option value="completed">Completed</option>
                  </Select>
                </Field>
              </>
            )}
            <Button
              fullWidth
              onClick={runReport}
              loading={loading}
              leftIcon={<FileBarChart className="h-4 w-4" />}
            >
              Generate report
            </Button>
          </CardBody>
        </Card>

        {/* Results */}
        <Card className="lg:col-span-2">
          <CardHeader
            title="Results"
            subtitle={
              hasRun
                ? `${results.length} record${results.length === 1 ? "" : "s"}`
                : "Run a report to see results"
            }
            action={
              <div className="flex items-center gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => exportData("csv")}
                  leftIcon={<FileCsv className="h-3.5 w-3.5" />}
                >
                  CSV
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => exportData("excel")}
                  leftIcon={<FileSpreadsheet className="h-3.5 w-3.5" />}
                >
                  Excel
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => exportData("pdf")}
                  leftIcon={<FileText className="h-3.5 w-3.5" />}
                >
                  PDF
                </Button>
              </div>
            }
          />
          {loading ? (
            <LoadingScreen label="Generating report…" />
          ) : results.length === 0 ? (
            <EmptyState
              icon={<FileBarChart className="h-6 w-6" />}
              title={
                hasRun ? "No records match your filters" : "No results yet"
              }
              description={
                hasRun
                  ? "Try adjusting filters and re-run."
                  : "Configure filters and click Generate report."
              }
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="border-b border-slate-100 bg-slate-50 text-left text-slate-400 dark:border-slate-800 dark:bg-slate-800/50">
                  <tr>
                    {Object.keys(results[0]).map((h) => (
                      <th
                        key={h}
                        className="whitespace-nowrap px-3 py-2 font-medium capitalize"
                      >
                        {h.replace(/_/g, " ")}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {results.slice(0, 100).map((row, i) => (
                    <tr key={i} className="text-slate-700 dark:text-slate-300">
                      {Object.keys(results[0]).map((h) => (
                        <td key={h} className="whitespace-nowrap px-3 py-2">
                          {h === "avg_rating" && row[h] != null ? (
                            <span className="inline-flex items-center gap-1">
                              <Star className="h-3 w-3 text-amber-400" />
                              {String(row[h])}
                            </span>
                          ) : h === "status" ? (
                            <Badge className="bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                              {String(row[h] ?? "—")}
                            </Badge>
                          ) : (
                            String(row[h] ?? "—")
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
              {results.length > 100 && (
                <p className="px-3 py-2 text-xs text-slate-400">
                  Showing first 100 of {results.length} records. Export for the
                  full dataset.
                </p>
              )}
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}