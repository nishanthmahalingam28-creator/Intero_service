import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { supabase } from "@/lib/supabase";
import {
  getStates,
  getDistricts,
  type LocationOption,
} from "@/services/locationService";
import {
  Users,
  Search,
  Phone,
  Mail,
  MapPin,
  Package,
  Plus,
  X,
  ChevronRight,
  Pencil,
  ShieldCheck,
  Filter,
  RotateCcw,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Card, CardHeader, CardBody } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Field, Input, Select, Textarea } from "@/components/ui/Input";
import { Modal, EmptyState, LoadingScreen } from "@/components/ui/Feedback";
import { Badge } from "@/components/ui/Badge";
import { useToast } from "@/hooks/useToast";
import { useAuth } from "@/contexts/AuthContext";
import {
  listCustomersWithProducts,
  findCustomersByMobile,
  updateCustomer,
  createCustomer,
  createProduct,
  updateProduct,
  extendProductWarranty,
  listProductsForCustomer,
  productSerialNumberExists,
  listProductCategories,
  listProductBrands,
  listProductModels,
  ensureProductCatalog,
  listAllModelsForBrand,
  listAllProductBrands,
} from "@/services/customerService";
import {
  listZones,
  createZone,
  type ZoneOption,
} from "@/services/zoneService";

import type {
  Customer,
  Product,
  ProductCategory,
  

} from "@/types";
import { formatDate } from "@/utils/format";

import {
  getWarrantyEndDate,
  getWarrantyStatus,
  WARRANTY_STATUS_LABEL,
  type WarrantyStatus,
} from "@/utils/warranty";

type CustomerWithProducts = Customer & { products: Product[] };

interface BrandOption {
  id: string;
  name: string;
}

interface ModelOption {
  id: string;
  name: string;
}

const WARRANTY_FILTER_OPTIONS: Array<{
  value: "all" | WarrantyStatus;
  label: string;
}> = [
  { value: "all", label: "All warranty" },
  { value: "active", label: "Under warranty" },
  { value: "expiring", label: "Expiring soon" },
  { value: "expired", label: "Out of warranty" },
  { value: "none", label: "No warranty" },
];
function getWarrantyStatusFromWarranty(
  warranty: Product["warranty"] | null,
): WarrantyStatus {
  if (!warranty?.end_date) {
    return "none";
  }

  const today = new Date();
  const end = new Date(`${warranty.end_date}T23:59:59`);

  // Warranty already expired
  if (today > end) {
    return "expired";
  }

  // Warranty expires within 30 days
  const daysRemaining =
    (end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24);

  if (daysRemaining <= 30) {
    return "expiring";
  }

  // Warranty is valid
  return "active";
}

function WarrantyBadge({ warranty }: { warranty: Product["warranty"] | null }) {
  const status = getWarrantyStatusFromWarranty(warranty);

  const map: Record<WarrantyStatus, { bg: string; text: string }> = {
    active: {
      bg: "bg-emerald-50 dark:bg-emerald-950/40",
      text: "text-emerald-700 dark:text-emerald-300",
    },

    expiring: {
      bg: "bg-amber-50 dark:bg-amber-950/40",
      text: "text-amber-700 dark:text-amber-300",
    },

    expired: {
      bg: "bg-rose-50 dark:bg-rose-950/40",
      text: "text-rose-700 dark:text-rose-300",
    },

    none: {
      bg: "bg-slate-100 dark:bg-slate-800/60",
      text: "text-slate-500 dark:text-slate-400",
    },
  };

  const s = map[status];

  return (
    <Badge className={`${s.bg} ${s.text}`}>
      {WARRANTY_STATUS_LABEL[status]}
    </Badge>
  );
}

export default function AdminCustomers() {
  const { toast } = useToast();
  const { profile } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [customers, setCustomers] = useState<CustomerWithProducts[]>([]);
  const [loading, setLoading] = useState(true);

  // mobile lookup
  const [searchMobile, setSearchMobile] = useState("");
  const [found, setFound] = useState<Customer | null | undefined>(undefined);
  const [foundProducts, setFoundProducts] = useState<Product[]>([]);
  const [searching, setSearching] = useState(false);
  const [showCustomerSuggestions, setShowCustomerSuggestions] = useState(false);

  // all-customers text search + filters
  const [search, setSearch] = useState("");
  const [warrantyFilter, setWarrantyFilter] = useState<"all" | WarrantyStatus>(
    "all",
  );
  const [zoneFilter, setZoneFilter] = useState("");
  const [zones, setZones] = useState<ZoneOption[]>([]);
  const [customZone, setCustomZone] = useState("");
  const [loadingZones, setLoadingZones] = useState(false);
  const [productNameFilter, setProductNameFilter] = useState("");
  const [purchaseDateFilter, setPurchaseDateFilter] = useState("");
  const [installDateFilter, setInstallDateFilter] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  // register / edit product modal
  const [formOpen, setFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [formContextCustomer, setFormContextCustomer] =
    useState<Customer | null>(null);
  const [regForm, setRegForm] = useState({
    customerName: "",
    mobile: "",
    email: "",
    state: "",
    district: "",
    address: "",
    zone: "",
    productName: "",
    brand: "",
    model: "",
    serialNumber: "",
    warrantyPeriod: "",
    purchaseDate: "",
    installationStatus: "Pending",
    installationDate: "",
  });
  const [states, setStates] = useState<LocationOption[]>([]);

const [districts, setDistricts] =
  useState<LocationOption[]>([]);

  const [loadingStates, setLoadingStates] = useState(false);

  const [loadingDistricts, setLoadingDistricts] =
    useState(false);

  


useEffect(() => {
  let cancelled = false;

  const load = async () => {
    setLoadingZones(true);

    try {
      const data = await listZones();

      if (!cancelled) {
        setZones(data);
      }
    } catch (error) {
      if (!cancelled) {
        toast((error as Error).message, "error");
      }
    } finally {
      if (!cancelled) {
        setLoadingZones(false);
      }
    }
  };

  void load();

  return () => {
    cancelled = true;
  };
}, [toast]);
const selectedStateCode = states.find(
  (state) => state.name === regForm.state,
)?.code;

useEffect(() => {
  if (!formOpen || editingProduct) return;

  let cancelled = false;

  setLoadingStates(true);

  getStates()
    .then((data) => {
      if (!cancelled) setStates(data);
    })
    .catch(() => {
      if (!cancelled) {
        setStates([]);
        toast("Unable to load states. Reopen the form.", "error");
      }
    })
    .finally(() => {
      if (!cancelled) setLoadingStates(false);
    });

  return () => {
    cancelled = true;
  };
}, [formOpen, editingProduct,toast]);

useEffect(() => {
  setDistricts([]);

  if (!formOpen || editingProduct || !selectedStateCode) {
    setLoadingDistricts(false);
    return;
  }

  let cancelled = false;

  setLoadingDistricts(true);

  getDistricts(selectedStateCode)
    .then((data) => {
      if (!cancelled) setDistricts(data);
    })
    .catch(() => {
      if (!cancelled) {
        toast("Unable to load districts. Re-select the state.", "error");
      }
    })
    .finally(() => {
      if (!cancelled) setLoadingDistricts(false);
    });

  return () => {
    cancelled = true;
  };
}, [formOpen, editingProduct, selectedStateCode, toast]);
  const patchRegForm = (
    changes: Partial<typeof regForm>,
  ) => {
    setRegForm((prev) => ({
      ...prev,
      ...changes,
    }));
  };

  const [saving, setSaving] = useState(false);
  const [productAddedOpen, setProductAddedOpen] = useState(false);
  const [serialExists, setSerialExists] = useState(false);
  const [checkingSerial, setCheckingSerial] = useState(false);

  // Product catalog dropdowns
  const [categories, setCategories] = useState<ProductCategory[]>([]);
  const [brands, setBrands] = useState<BrandOption[]>([]);
  const [models, setModels] = useState<ModelOption[]>([]);

  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [selectedBrandId, setSelectedBrandId] = useState("");
  const [selectedModelId, setSelectedModelId] = useState("");

  const [customProductName, setCustomProductName] = useState("");
  const [customBrand, setCustomBrand] = useState("");
  const [customModel, setCustomModel] = useState("");

  // warranty extension modal
  const [extendProduct, setExtendProduct] = useState<Product | null>(null);
  const [extendForm, setExtendForm] = useState({ extraMonths: "", reason: "" });
  const [extending, setExtending] = useState(false);

  // products viewer modal
  const [showProducts, setShowProducts] = useState<Customer | null>(null);
  const [showProductsList, setShowProductsList] = useState<Product[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);

  const validationRequestRef = useRef(0);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const editingProductRef = useRef<Product | null>(null);

  const customerSuggestions = useMemo(() => {
    const q = searchMobile.trim().toLowerCase();

    if (!q) return [];

    return customers
      .filter((customer) => {
        const name = customer.customer_name?.toLowerCase() ?? "";
        const mobile = customer.mobile?.toLowerCase() ?? "";

        return name.includes(q) || mobile.includes(q);
      })
      .slice(0, 8);
  }, [customers, searchMobile]);

  useEffect(() => {
    editingProductRef.current = editingProduct;
  }, [editingProduct]);

  const runSerialValidation = useCallback(
    async (
      serial: string,
      immediate = false,
      productName = regForm.productName,
      brand = regForm.brand,
      model = regForm.model,
    ) => {
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
        debounceRef.current = null;
      }

      const execute = async () => {
        const trimmed = serial.trim();

        if (!trimmed) {
          validationRequestRef.current += 1;
          setCheckingSerial(false);
          setSerialExists(false);
          return;
        }

        const requestId = ++validationRequestRef.current;
        setCheckingSerial(true);

        try {
          const exists = await productSerialNumberExists({
            serialNumber: trimmed,
            productName,
            brand,
            model,
            excludeProductId: editingProductRef.current?.id,
          });

          if (requestId === validationRequestRef.current) {
            setSerialExists(exists);
          }
        } catch {
          if (requestId === validationRequestRef.current) {
            setSerialExists(false);
          }
        } finally {
          if (requestId === validationRequestRef.current) {
            setCheckingSerial(false);
          }
        }
      };

      if (immediate) {
        await execute();
      } else {
        debounceRef.current = setTimeout(() => {
          void execute();
        }, 350);
      }
    },
    [regForm.productName, regForm.brand, regForm.model],
  );

  useEffect(() => {
    if (!formOpen) {
      validationRequestRef.current += 1;
      if (debounceRef.current) clearTimeout(debounceRef.current);
      setCheckingSerial(false);
      setSerialExists(false);
    }
  }, [formOpen]);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const list = await listCustomersWithProducts();
      setCustomers(list);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    refresh();
    loadProductCatalog();
  }, [refresh]);

  const loadProductCatalog = async () => {
    const data: ProductCategory[] = await listProductCategories();
    setCategories(data);
  };

  useEffect(() => {
    if (!selectedCategoryId) {
      setBrands([]);
      return;
    }

    if (selectedCategoryId === "other") {
      // Load ALL brands
      listAllProductBrands().then(setBrands);
      return;
    }

    // Existing behavior
    listProductBrands(selectedCategoryId).then(setBrands);
  }, [selectedCategoryId]);

  useEffect(() => {
    if (!selectedBrandId) {
      setModels([]);
      return;
    }

    if (selectedCategoryId === "other") {
      // Load ALL models for the selected brand
      listAllModelsForBrand(selectedBrandId).then(setModels);
      return;
    }

    // Existing behavior
    listProductModels(selectedBrandId).then(setModels);
  }, [selectedBrandId, selectedCategoryId]);

  

  const hasActiveFilters =
    warrantyFilter !== "all" ||
    zoneFilter !== "" ||
    productNameFilter.trim() !== "" ||
    purchaseDateFilter !== "" ||
    installDateFilter !== "";

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const pName = productNameFilter.trim().toLowerCase();
    return customers.filter((c) => {
      // Zone filter
      if (zoneFilter && c.zone !== zoneFilter) {
        return false;
      }
      if (q) {
        const matches =
          c.customer_name.toLowerCase().includes(q) ||
          c.mobile.toLowerCase().includes(q) ||
          c.customer_code.toLowerCase().includes(q) ||
          (c.email?.toLowerCase().includes(q) ?? false);
        if (!matches) return false;
      }
      if (!hasActiveFilters) return true;

      const products = c.products ?? [];
      if (products.length === 0) return false;

      return products.some((p) => {
        if (
          warrantyFilter !== "all" &&
          getWarrantyStatusFromWarranty(p.warranty ?? null) !== warrantyFilter
        ) {
          return false;
        }
        if (pName && !p.product_name.toLowerCase().includes(pName))
          return false;
        if (purchaseDateFilter && p.purchase_date !== purchaseDateFilter)
          return false;
        if (installDateFilter && p.installation_date !== installDateFilter)
          return false;
        return true;
      });
    });
  }, [
    customers,
    search,
    zoneFilter,
    warrantyFilter,
    productNameFilter,
    purchaseDateFilter,
    installDateFilter,
    hasActiveFilters,
  ]);

  const clearFilters = () => {
    setWarrantyFilter("all");
    setZoneFilter("");
    setProductNameFilter("");
    setPurchaseDateFilter("");
    setInstallDateFilter("");
  };

  const handleMobileSearch = async () => {
    const searchValue = searchMobile.trim().toLowerCase();

    if (!searchValue) return;

    setSearching(true);
    setFound(undefined);
    setFoundProducts([]);
    setShowCustomerSuggestions(false);

    try {
      const customer = customers.find((c) => {
        const name = c.customer_name?.toLowerCase() ?? "";
        const mobile = c.mobile?.toLowerCase() ?? "";

        return name === searchValue || mobile === searchValue;
      });

      if (!customer) {
        setFound(null);
        return;
      }

      setFound(customer);

      const products = await listProductsForCustomer(customer.id);
      setFoundProducts(products);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setSearching(false);
    }
  };

  const handleCustomerSelect = async (customer: Customer) => {
    setSearchMobile(`${customer.customer_name} - ${customer.mobile}`);
    setShowCustomerSuggestions(false);

    setSearching(true);
    setFound(undefined);
    setFoundProducts([]);

    try {
      setFound(customer);

      const products = await listProductsForCustomer(customer.id);
      setFoundProducts(products);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setSearching(false);
    }
  };
  const openRegister = useCallback((customer?: Customer) => {
    setEditingProduct(null);
    setFormContextCustomer(customer ?? null);
    setRegForm({
      customerName: customer?.customer_name ?? "",
      mobile: customer?.mobile ?? searchMobile ?? "",
      email: customer?.email ?? "",
      state: customer?.state ?? "",
      district: customer?.district ?? "",
      address: customer?.address ?? "",
      zone: customer?.zone ?? "",
      productName: "",
      brand: "",
      model: "",
      serialNumber: "",
      warrantyPeriod: "0",
      purchaseDate: "",
      installationStatus: "Pending",
      installationDate: "",
    });
    setSerialExists(false);
    setCheckingSerial(false);
    setSelectedCategoryId("");
    setSelectedBrandId("");
    setSelectedModelId("");
    setCustomProductName("");
    setCustomBrand("");
    setCustomModel("");
setCustomZone("");
setFormOpen(true);
    }, [searchMobile]);
  
  useEffect(() => {
    if (searchParams.get("registerProduct") === "true") {
      openRegister();

      const nextParams = new URLSearchParams(searchParams);
      nextParams.delete("registerProduct");
      setSearchParams(nextParams, { replace: true });
    }
  }, [searchParams, setSearchParams, openRegister]);

  const openEdit = async (product: Product, customer?: Customer) => {
    setEditingProduct(product);
    setFormContextCustomer(customer ?? null);
    setRegForm({
      customerName: customer?.customer_name ?? "",
      mobile: customer?.mobile ?? "",
      email: customer?.email ?? "",
      state: customer?.state ?? "",
      district: customer?.district ?? "",
      address: customer?.address ?? "",
      zone: customer?.zone ?? "",
      productName: product.product_name,
      brand: product.brand ?? "",
      model: product.model ?? "",
      serialNumber: product.serial_number ?? "",
      warrantyPeriod: product.warranty?.warranty_months
        ? String(product.warranty.warranty_months)
        : "0",
      purchaseDate: product.purchase_date ?? "",
      installationStatus:
        product.installation_status === "completed" ? "Completed" : "Pending",
      installationDate: product.installation_date ?? "",
    });
    setSerialExists(false);
    setCheckingSerial(false);
    // Get catalog IDs for existing products
    try {
      const catalog = await ensureProductCatalog({
        productName: product.product_name,
        brand: product.brand ?? "",
        model: product.model ?? "",
      });

      setSelectedCategoryId(catalog.categoryId);
      setSelectedBrandId(catalog.brandId);
      setSelectedModelId(catalog.modelId);
    } catch (error) {
      console.error("Unable to load product catalog:", error);

      setSelectedCategoryId("");
      setSelectedBrandId("");
      setSelectedModelId("");
    }

    setCustomProductName("");
    setCustomBrand("");
    setCustomModel("");
    setCustomZone("");
    setFormOpen(true);
  };
  const isLocationValid =
  !!editingProduct ||
  (!loadingStates &&
    !loadingDistricts &&
    states.some((s) => s.name === regForm.state) &&
    districts.some((d) => d.name === regForm.district));

const isProductFormValid =
  regForm.customerName.trim() !== "" &&
  regForm.mobile.trim() !== "" &&
  regForm.email.trim() !== "" &&
  isLocationValid &&
  regForm.address.trim() !== "" &&
    regForm.zone !== "" &&
  (regForm.zone !== "__other__" || customZone.trim() !== "") &&
    regForm.productName.trim() !== "" &&
    regForm.brand.trim() !== "" &&
    regForm.model.trim() !== "" &&
    regForm.serialNumber.trim() !== "" &&
    regForm.purchaseDate !== "" &&
    (regForm.installationStatus !== "Completed" ||
      regForm.installationDate !== "");
    const handleSaveProduct = async () => {
  if (!regForm.customerName.trim()) {
    toast("Customer name is required.", "error");
    return;
  }

  if (!regForm.mobile.trim()) {
    toast("Mobile number is required.", "error");
    return;
  }

  if (!regForm.email.trim()) {
    toast("Email is required.", "error");
    return;
  }

  if (!isLocationValid) {
    toast("Please select a valid state and district.", "error");
    return;
  }

  if (!regForm.address.trim()) {
    toast("Address is required.", "error");
    return;
  }

  if (
    !regForm.zone ||
    (regForm.zone === "__other__" && !customZone.trim())
  ) {
    toast("Please select or enter a valid zone.", "error");
    return;
  }

  if (!regForm.productName.trim()) {
    toast("Product name is required.", "error");
    return;
  }

  if (!regForm.brand.trim()) {
    toast("Brand is required.", "error");
    return;
  }

  if (!regForm.model.trim()) {
    toast("Model is required.", "error");
    return;
  }

  if (!regForm.serialNumber.trim()) {
    toast("Serial number is required.", "error");
    return;
  }

  if (!regForm.purchaseDate) {
    toast("Purchase date is required.", "error");
    return;
  }

  if (
    regForm.installationStatus === "Completed" &&
    !regForm.installationDate
  ) {
    toast(
      "Installation date is required when installation is completed.",
      "error",
    );
    return;
  }

  const exists = await productSerialNumberExists({
    serialNumber: regForm.serialNumber.trim(),
    productName: regForm.productName,
    brand: regForm.brand,
    model: regForm.model,
    excludeProductId: editingProduct?.id,
  });

  setSerialExists(exists);

  if (exists) {
    toast("This serial number is already registered.", "error");
    return;
  }

  setSaving(true);

  try {
    if (editingProduct) {
      await updateProduct(editingProduct.id, {
        productName: regForm.productName,
        brand: regForm.brand,
        model: regForm.model,
        serialNumber: regForm.serialNumber,
        warrantyPeriod: regForm.warrantyPeriod
          ? parseInt(regForm.warrantyPeriod, 10)
          : undefined,
        purchaseDate: regForm.purchaseDate || undefined,
        installationDate: regForm.installationDate || undefined,
        installationStatus:
          regForm.installationStatus === "Completed"
            ? "completed"
            : "pending",
        categoryId: selectedCategoryId || null,
        brandId: selectedBrandId || null,
        modelId: selectedModelId || null,
      });

      toast("Product updated successfully.", "success");
    } else {
      let customer =
        formContextCustomer?.mobile === regForm.mobile
          ? formContextCustomer
          : null;

      if (!customer) {
        const matches = await findCustomersByMobile(regForm.mobile);

        if (matches.length > 1) {
          throw new Error(
            "Multiple customers have this mobile number. Select the customer first.",
          );
        }

        customer = matches[0] ?? null;
      }

      let selectedZone = regForm.zone;

      if (regForm.zone === "__other__") {
        const newZone = await createZone(customZone.trim());

        selectedZone = newZone.value;

        setZones((current) => {
          if (current.some((zone) => zone.value === newZone.value)) {
            return current;
          }

          return [...current, newZone].sort((a, b) =>
            a.label.localeCompare(b.label),
          );
        });
      }

      if (!customer) {
        customer = await createCustomer({
          customerName: regForm.customerName,
          mobile: regForm.mobile,
          email: regForm.email,
          state: regForm.state,
          district: regForm.district,
          address: regForm.address,
          zone: selectedZone,
          warehouseId: profile?.warehouse_id,
        });
      } else if (
        customer.state !== regForm.state ||
        customer.district !== regForm.district ||
        customer.zone !== selectedZone
      ) {
        customer = await updateCustomer(customer.id, {
          state: regForm.state,
          district: regForm.district,
          zone: selectedZone,
        });
      }

      const productName =
        selectedCategoryId === "other"
          ? customProductName.trim()
          : regForm.productName;

      const brand =
        selectedBrandId === "other"
          ? customBrand.trim()
          : regForm.brand;

      const model =
        selectedModelId === "other"
          ? customModel.trim()
          : regForm.model;

      const catalog = await ensureProductCatalog({
        productName,
        brand,
        model,
      });

      await createProduct({
        customerId: customer.id,
        productName,
        brand: brand || undefined,
        model: model || undefined,
        categoryId: catalog.categoryId,
        brandId: catalog.brandId,
        modelId: catalog.modelId,
        serialNumber: regForm.serialNumber || undefined,
        warrantyPeriod: regForm.warrantyPeriod
          ? parseInt(regForm.warrantyPeriod, 10)
          : undefined,
        purchaseDate: regForm.purchaseDate || undefined,
        installationDate: regForm.installationDate || undefined,
        installationStatus:
          regForm.installationStatus === "Completed"
            ? "completed"
            : "pending",
        warehouseId: profile?.warehouse_id,
        createdBy: profile?.id,
      });

      setProductAddedOpen(true);
    }

    setFormOpen(false);
    setSerialExists(false);
    await refresh();

    if (found) {
      const products = await listProductsForCustomer(found.id);
      setFoundProducts(products);
    }
  } catch (err) {
    toast((err as Error).message, "error");
  } finally {
    setSaving(false);
  }
};
  const getLatestWarrantyForProduct = async (productId: string) => {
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
      created_at
    `,
      )
      .eq("product_id", productId)
      .not("end_date", "is", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }

    return data;
  };
  const openExtend = async (product: Product) => {
    try {
      const latestWarranty = await getLatestWarrantyForProduct(product.id);

      const productWithLatestWarranty = {
        ...product,
        warranty: latestWarranty,
      };

      setExtendProduct(productWithLatestWarranty);

      setExtendForm({
        extraMonths: "",
        reason: "",
      });
    } catch (err) {
      toast(
        (err as Error).message || "Unable to load the latest warranty.",
        "error",
      );
    }
  };

  const handleExtendWarranty = async () => {
    if (!extendProduct) return;
    const months = parseInt(extendForm.extraMonths, 10);
    if (!months || months <= 0) {
      toast("Enter a valid number of extension months.", "error");
      return;
    }
    setExtending(true);
    try {
      await extendProductWarranty(extendProduct.id, {
        extraMonths: months,
        reason: extendForm.reason || undefined,
        createdBy: profile?.id ?? null,
      });
      toast(`Warranty extended by ${months} months.`, "success");
      setExtendProduct(null);
      await refresh();
      if (found) {
        const products = await listProductsForCustomer(found.id);
        setFoundProducts(products);
      }
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setExtending(false);
    }
  };

  const viewProducts = async (c: Customer) => {
    setShowProducts(c);
    setLoadingProducts(true);
    try {
      const list = await listProductsForCustomer(c.id);
      setShowProductsList(list);
    } catch (err) {
      toast((err as Error).message, "error");
    } finally {
      setLoadingProducts(false);
    }
  };

  if (loading)
    return (
      <AppShell role="admin">
        <LoadingScreen label="Loading customers…" />
      </AppShell>
    );

  const productTableCols = (showActions = false) => (
    <>
      <th className="px-3 py-2 font-medium">Product</th>
      <th className="px-3 py-2 font-medium">Model</th>
      <th className="px-3 py-2 font-medium">Serial</th>
      <th className="px-3 py-2 font-medium">Purchased</th>
      <th className="px-3 py-2 font-medium">Installed</th>
      <th className="px-3 py-2 font-medium">Warranty</th>
      {showActions && (
        <th className="px-3 py-2 font-medium text-right">Actions</th>
      )}
    </>
  );

  const productRow = (p: Product, showActions = false, customer?: Customer) => {
    const warranty = p.warranty ?? null;

    return (
      <tr key={p.id} className="text-slate-700 dark:text-slate-300">
        <td className="px-3 py-2 font-medium">{p.product_name}</td>
        <td className="px-3 py-2">{p.model ?? "—"}</td>
        <td className="px-3 py-2">{p.serial_number ?? "—"}</td>
        <td className="px-3 py-2">{formatDate(p.purchase_date)}</td>
        <td className="px-3 py-2">{formatDate(p.installation_date)}</td>
        <td className="px-3 py-2">
          <div className="flex flex-col gap-1">
            {/* <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Warranty: {warranty?.warranty_months ?? 0} months
            </span> */}

            <WarrantyBadge warranty={warranty} />

            {warranty?.end_date && (
              <span className="text-xs text-slate-400">
                until {formatDate(warranty.end_date)}
              </span>
            )}
          </div>
        </td>
        {showActions && (
          <td className="px-3 py-2">
            <div className="flex items-center justify-end gap-1">
              <button
                onClick={() => {
                  setShowProducts(null);
                  openEdit(p, customer);
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <Pencil className="h-3.5 w-3.5" /> Edit
              </button>
              <button
                onClick={() => {
                  setShowProducts(null);
                  openExtend(p);
                }}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-teal-600 transition-colors hover:bg-teal-50 dark:text-teal-400 dark:hover:bg-teal-950/40"
              >
                <ShieldCheck className="h-3.5 w-3.5" /> Extend
              </button>
            </div>
          </td>
        )}
      </tr>
    );
  };

  return (
    <AppShell role="admin">
      <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Customers
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Search customers, view their products, edit registrations, and
            manage warranties.
          </p>
        </div>
        <Button
          leftIcon={<Plus className="h-4 w-4" />}
          onClick={() => openRegister()}
        >
          Register product
        </Button>
      </div>

      {/* Customer search by mobile */}
      <Card className="mb-6">
        <CardHeader
          title="Find customer"
          subtitle="Search by customer name or mobile number."
        />
        <CardBody>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />

                <Input
                  value={searchMobile}
                  onChange={(e) => {
                    setSearchMobile(e.target.value);
                    setShowCustomerSuggestions(true);
                    setFound(undefined);
                    setFoundProducts([]);
                  }}
                  onFocus={() => {
                    if (searchMobile.trim()) {
                      setShowCustomerSuggestions(true);
                    }
                  }}
                  placeholder="Enter customer name or mobile number"
                  className="pl-9"
                />

                {/* Customer suggestions */}
                {showCustomerSuggestions && customerSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg dark:border-slate-700 dark:bg-slate-900">
                    {customerSuggestions.map((customer) => (
                      <button
                        key={customer.id}
                        type="button"
                        onMouseDown={(e) => {
                          e.preventDefault();
                          handleCustomerSelect(customer);
                        }}
                        className="block w-full border-b border-slate-100 px-4 py-3 text-left last:border-b-0 hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800"
                      >
                        <div className="font-medium text-slate-900 dark:text-slate-100">
                          {customer.customer_name}
                        </div>

                        <div className="mt-1 text-sm text-slate-500 dark:text-slate-400">
                          {customer.mobile}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <Button
              onClick={handleMobileSearch}
              loading={searching}
              leftIcon={<Search className="h-4 w-4" />}
            >
              Search
            </Button>
            {found && (
              <Button
                variant="outline"
                onClick={() => openRegister(found)}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Add product
              </Button>
            )}
          </div>

          {found === null && (
            <div className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:bg-amber-950/40 dark:text-amber-300">
              No customer found for that name or mobile number. Use{" "}
              <strong>Register product</strong> to create one.
            </div>
          )}

          {found && (
            <div className="mt-4 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-base font-semibold text-slate-900 dark:text-slate-100">
                    {found.customer_name}
                  </p>
                  <p className="text-xs text-slate-400">
                    {found.customer_code}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setFound(undefined);
                    setSearchMobile("");
                  }}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3">
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <Phone className="h-4 w-4 text-slate-400" />
                  {found.mobile}
                </span>
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <Mail className="h-4 w-4 text-slate-400" />
                  {found.email ?? "—"}
                </span>
                <span className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                  <MapPin className="h-4 w-4 text-slate-400" />
                  {found.address ?? "—"}
                </span>
              </div>

              <div className="mt-4">
                <p className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-400">
                  Registered products ({foundProducts.length})
                </p>
                {foundProducts.length === 0 ? (
                  <p className="text-sm text-slate-400">
                    No products registered yet.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-400 dark:bg-slate-800/50">
                        <tr>{productTableCols(true)}</tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                        {foundProducts.map((p) => productRow(p, true, found))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      {/* All customers */}
      <Card>
        <CardHeader
          title="All customers"
          subtitle={`${filtered.length} customer${filtered.length === 1 ? "" : "s"}`}
          action={
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search…"
                  className="w-40 pl-9 sm:w-56"
                />
              </div>
              <Button
                variant={hasActiveFilters ? "primary" : "outline"}
                size="sm"
                onClick={() => setFiltersOpen((v) => !v)}
                leftIcon={<Filter className="h-4 w-4" />}
              >
                Filters
              </Button>
            </div>
          }
        />

        {filtersOpen && (
          <div className="border-b border-slate-100 px-5 py-4 dark:border-slate-800">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Field label="Warranty status">
                <Select
                  value={warrantyFilter}
                  onChange={(e) =>
                    setWarrantyFilter(e.target.value as "all" | WarrantyStatus)
                  }
                >
                  {WARRANTY_FILTER_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </Select>
              </Field>
                                        <Field label="Zone">
                <Select
                  value={zoneFilter}
                  onChange={(e) => setZoneFilter(e.target.value)}
                >
                  <option value="">All zones</option>
                  {zones.map((zone) => (
                    <option key={zone.value} value={zone.value}>
                      {zone.label}
                    </option>
                  ))}
                </Select>
              </Field>

              <Field label="Product name">
                <Input
                  value={productNameFilter}
                  onChange={(e) => setProductNameFilter(e.target.value)}
                  placeholder="e.g. AC, Fridge"
                />
              </Field>
              <Field label="Purchase date">
                <Input
                  type="date"
                  value={purchaseDateFilter}
                  onChange={(e) => setPurchaseDateFilter(e.target.value)}
                />
              </Field>
              <Field label="Installation date">
                <Input
                  type="date"
                  value={installDateFilter}
                  onChange={(e) => setInstallDateFilter(e.target.value)}
                />
              </Field>
            </div>
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="mt-3 inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Clear filters
              </button>
            )}
          </div>
        )}

        {filtered.length === 0 ? (
          <EmptyState
            icon={<Users className="h-6 w-6" />}
            title="No customers found"
            description="Adjust your filters or register a new product."
            action={
              <Button
                onClick={() => openRegister()}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Register product
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-slate-100 bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-400 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-5 py-3 font-medium">Customer</th>
                  <th className="px-5 py-3 font-medium">Mobile</th>
                  <th className="px-5 py-3 font-medium">Products</th>
                  <th className="px-5 py-3 font-medium">Created</th>
                  <th className="px-5 py-3 font-medium text-right">Action</th>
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
                      {c.products && c.products.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {c.products.slice(0, 3).map((p) => (
                            <span
                              key={p.id}
                              className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                            >
                              <Package className="h-3 w-3" />
                              {p.product_name}
                            </span>
                          ))}
                          {c.products.length > 3 && (
                            <span className="inline-flex items-center rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                              +{c.products.length - 3} more
                            </span>
                          )}
                        </div>
                      ) : (
                        <span className="text-xs text-slate-400">
                          No products
                        </span>
                      )}
                    </td>
                    <td className="px-5 py-3">{formatDate(c.created_at)}</td>
                    <td className="px-5 py-3 text-right">
                      <button
                        onClick={() => viewProducts(c)}
                        className="inline-flex items-center gap-1 text-sm font-medium text-teal-600 hover:text-teal-700 dark:text-teal-400"
                      >
                        View products <ChevronRight className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Register / Edit product modal */}
      <Modal
        open={formOpen}
        onClose={() => {
          setSerialExists(false);
          setFormOpen(false);
        }}
        title={editingProduct ? "Edit product" : "Register product"}
        size="lg"
        footer={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setSerialExists(false);
                setFormOpen(false);
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveProduct}
              loading={saving}
              disabled={
                saving || checkingSerial || serialExists || !isProductFormValid
              }
            >
              {editingProduct ? "Save changes" : "Save product"}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          <div>
            <h4 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Customer details
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Customer name" required>
                <Input
                  value={regForm.customerName}
                  onChange={(e) =>
                    setRegForm({ ...regForm, customerName: e.target.value })
                  }
                  disabled={!!editingProduct}
                />
              </Field>
              <Field label="Mobile number" required>
                <Input
                  value={regForm.mobile}
                  onChange={(e) =>
                    setRegForm({ ...regForm, mobile: e.target.value })
                  }
                  disabled={!!editingProduct}
                />
              </Field>
              <Field label="Email" required>
                <Input
                  value={regForm.email}
                  onChange={(e) =>
                    setRegForm({ ...regForm, email: e.target.value })
                  }
                  disabled={!!editingProduct}
                />
              </Field>
              <Field label="State" required={!editingProduct}>
                {editingProduct ? (
                  <Input value={regForm.state} disabled />
                ) : (
                  <Select
                    value={regForm.state}
                    disabled={loadingStates}
                    onChange={(e) => {
                      setDistricts([]);

                      setRegForm((prev) => ({
                        ...prev,
                        state: e.target.value,
                        district: "",
                      }));
                    }}
                  >
                    <option value="">
                      {loadingStates ? "Loading states..." : "Select state"}
                    </option>

                    {states.map((state) => (
                      <option key={state.code} value={state.name}>
                        {state.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>

              <Field label="District" required={!editingProduct}>
                {editingProduct ? (
                  <Input value={regForm.district} disabled />
                ) : (
                  <Select
                    value={regForm.district}
                    disabled={!selectedStateCode || loadingDistricts}
                    onChange={(e) =>
                      setRegForm((prev) => ({
                        ...prev,
                        district: e.target.value,
                      }))
                    }
                  >
                    <option value="">
                      {loadingDistricts
                        ? "Loading districts..."
                        : "Select district"}
                    </option>

                    {districts.map((district) => (
                      <option key={district.code} value={district.name}>
                        {district.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Address" required>
                <Input
                  value={regForm.address}
                  onChange={(e) =>
                    setRegForm({ ...regForm, address: e.target.value })
                  }
                  disabled={!!editingProduct}
                />
              </Field>
                            <Field label="Zone" required>
                <Select
                  value={regForm.zone}
                  onChange={(e) => {
                    const value = e.target.value;

                    setRegForm((prev) => ({
                      ...prev,
                      zone: value,
                    }));

                    if (value !== "__other__") {
                      setCustomZone("");
                    }
                  }}
                  disabled={!!editingProduct || loadingZones}
                >
                  <option value="">
                    {loadingZones ? "Loading zones..." : "Select zone"}
                  </option>

                  {zones.map((zone) => (
                    <option key={zone.value} value={zone.value}>
                      {zone.label}
                    </option>
                  ))}

                  <option value="__other__">Others</option>
                </Select>
              </Field>

              {regForm.zone === "__other__" && (
                <Field label="Enter new zone name" required>
                  <Input
                    value={customZone}
                    onChange={(e) => setCustomZone(e.target.value)}
                    placeholder="Enter new zone name"
                    disabled={!!editingProduct}
                  />
                </Field>
              )}
              </div>
            {editingProduct && (
              <p className="mt-2 text-xs text-slate-400">
                Customer details can't be changed when editing a product.
              </p>
            )}
          </div>
          <div>
            <h4 className="mb-3 text-sm font-semibold text-slate-900 dark:text-slate-100">
              Product details
            </h4>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Product name" required>
                <Select
                  value={selectedCategoryId}
                  onChange={(e) => {
                    const value = e.target.value;
                    setSelectedCategoryId(value);

                    if (value === "other") {
                      setRegForm({
                        ...regForm,
                        productName: "",
                      });
                    } else {
                      const item = categories.find((c) => c.id === value);

                      setRegForm({
                        ...regForm,
                        productName: item?.name ?? "",
                      });
                    }
                  }}
                >
                  <option value="">Select product</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                  <option value="other">Other</option>
                </Select>

                {selectedCategoryId === "other" && (
                  <Input
                    className="mt-2"
                    value={customProductName}
                    onChange={(e) => {
                      const value = e.target.value;
                      setCustomProductName(value);

                      setRegForm({
                        ...regForm,
                        productName: value,
                      });
                    }}
                    placeholder="Enter product name"
                  />
                )}
              </Field>

              <Field label="Brand" required>
                <Select
                  value={selectedBrandId}
                  onChange={(e) => {
                    const value = e.target.value;
                    setSelectedBrandId(value);

                    if (value === "other") {
                      patchRegForm({ brand: "" },);
                    } else {
                      const item = brands.find((b) => b.id === value);
                      patchRegForm({ brand: item?.name ?? "" }, );
                    }
                  }}
                  disabled={
                    !selectedCategoryId && selectedCategoryId !== "other"
                  }
                >
                  <option value="">Select brand</option>
                  {brands.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                  <option value="other">Other</option>
                </Select>

                {selectedBrandId === "other" && (
                  <Input
                    className="mt-2"
                    value={customBrand}
                    onChange={(e) => {
                      setCustomBrand(e.target.value);
                      patchRegForm({ brand: e.target.value }, );
                    }}
                    placeholder="Enter brand"
                  />
                )}
              </Field>

              <Field label="Model" required>
                <Select
                  value={selectedModelId}
                  onChange={(e) => {
                    const value = e.target.value;
                    setSelectedModelId(value);

                    if (value === "other") {
                      patchRegForm({ model: "" }, );
                    } else {
                      const item = models.find((m) => m.id === value);
                      patchRegForm({ model: item?.name ?? "" }, );
                    }
                  }}
                  disabled={!selectedBrandId && selectedBrandId !== "other"}
                >
                  <option value="">Select model</option>
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name}
                    </option>
                  ))}
                  <option value="other">Other</option>
                </Select>

                {selectedModelId === "other" && (
                  <Input
                    className="mt-2"
                    value={customModel}
                    onChange={(e) => {
                      setCustomModel(e.target.value);
                      patchRegForm({ model: e.target.value }, );
                    }}
                    placeholder="Enter model"
                  />
                )}
              </Field>
              <Field label="Serial number" required>
                <Input
                  value={regForm.serialNumber}
                  onChange={(e) => {
                    const value = e.target.value;
                    const next = { ...regForm, serialNumber: value };
                    setRegForm(next);

                    void runSerialValidation(
                      value,
                      false,
                      next.productName,
                      next.brand,
                      next.model,
                    );
                  }}
                  onBlur={() =>
                    void runSerialValidation(regForm.serialNumber, true)
                  }
                />
                {checkingSerial && (
                  <p className="mt-1 text-sm text-slate-500">
                    Checking serial number…
                  </p>
                )}
              </Field>
              <Field
                label="Warranty period (months)"
                hint={
                  editingProduct
                    ? "Warranty period cannot be changed while editing. Use Extend Warranty to add warranty."
                    : "Warranty runs from the purchase date."
                }
              >
                <Input
                  type="number"
                  min="0"
                  step="1"
                  value={regForm.warrantyPeriod}
                  disabled={!!editingProduct}
                  onChange={(e) =>
                    setRegForm({
                      ...regForm,
                      warrantyPeriod:
                        e.target.value === ""
                          ? "0"
                          : String(
                              Math.max(0, parseInt(e.target.value, 10) || 0),
                            ),
                    })
                  }
                />
              </Field>
              <Field label="Purchase date" required>
                <Input
                  type="date"
                  value={regForm.purchaseDate}
                  disabled={!!editingProduct}
                  onChange={(e) =>
                    setRegForm({
                      ...regForm,
                      purchaseDate: e.target.value,
                    })
                  }
                />
              </Field>
              <div className="space-y-3">
                <Field label="Installation status">
                  <Select
                    className="w-[40%]"
                    value={regForm.installationStatus}
                    onChange={(e) => {
                      const status = e.target.value;

                      setRegForm({
                        ...regForm,
                        installationStatus: status,
                        installationDate:
                          status === "Pending" ? "" : regForm.installationDate,
                      });
                    }}
                  >
                    <option value="Completed">Completed</option>
                    <option value="Pending">Pending</option>
                  </Select>
                </Field>

                <Field label="Installation date">
                  <div
                    title={
                      regForm.installationStatus === "Pending"
                        ? "Installation date is disabled because the installation status is Pending."
                        : undefined
                    }
                    className={
                      regForm.installationStatus === "Pending"
                        ? "cursor-not-allowed"
                        : ""
                    }
                  >
                    <Input
                      className="w-[40%]"
                      type="date"
                      value={regForm.installationDate}
                      onChange={(e) =>
                        setRegForm({
                          ...regForm,
                          installationDate: e.target.value,
                        })
                      }
                      disabled={regForm.installationStatus === "Pending"}
                    />
                  </div>
                </Field>
              </div>
            </div>

            {editingProduct &&
              (() => {
                const end = getWarrantyEndDate(editingProduct);
                const status = getWarrantyStatus(editingProduct);
                const extended =
                  (editingProduct.warranty_extended_months ?? 0) > 0;
                return (
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="h-4 w-4 text-slate-400" />
                        <span className="text-sm font-medium text-slate-700 dark:text-slate-300">
                          Current warranty
                        </span>
                        <WarrantyBadge
                          warranty={editingProduct?.warranty ?? null}
                        />
                      </div>
                      {status === "expired" && (
                        <Button
                          size="sm"
                          onClick={() => {
                            setFormOpen(false);
                            openExtend(editingProduct);
                          }}
                          leftIcon={<ShieldCheck className="h-4 w-4" />}
                        >
                          Extend warranty
                        </Button>
                      )}
                    </div>
                    {end && (
                      <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                        Coverage until {formatDate(end.toISOString())}
                        {extended && (
                          <span className="ml-1 text-teal-600 dark:text-teal-400">
                            (already extended by{" "}
                            {editingProduct.warranty_extended_months} months)
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                );
              })()}
          </div>
        </div>
      </Modal>
      <Modal
        open={productAddedOpen}
        onClose={() => setProductAddedOpen(false)}
        title="Product Added"
        size="sm"
        footer={<Button onClick={() => setProductAddedOpen(false)}>OK</Button>}
      >
        <div className="py-4 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 dark:bg-emerald-950/40">
            <Package className="h-7 w-7 text-emerald-600 dark:text-emerald-400" />
          </div>

          <p className="mt-4 text-base font-semibold text-slate-900 dark:text-slate-100">
            Product has been added successfully.
          </p>

          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            The product has been registered for the customer.
          </p>
        </div>
      </Modal>
      {/* Extend warranty modal */}
      <Modal
        open={!!extendProduct}
        onClose={() => setExtendProduct(null)}
        title="Extend warranty"
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setExtendProduct(null)}>
              Cancel
            </Button>
            <Button onClick={handleExtendWarranty} loading={extending}>
              Extend warranty
            </Button>
          </>
        }
      >
        {extendProduct &&
          (() => {
            const warranty = extendProduct.warranty ?? null;

            const end = warranty?.end_date
              ? new Date(`${warranty.end_date}T23:59:59`)
              : null;

            const status = getWarrantyStatusFromWarranty(warranty);
            return (
              <div className="space-y-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-800/40">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                    {extendProduct.product_name}
                  </p>
                  <p className="text-xs text-slate-400">
                    {extendProduct.serial_number ?? "No serial"}
                  </p>
                  <div className="mt-2 flex items-center gap-2">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Current status:
                    </span>
                    <WarrantyBadge warranty={extendProduct?.warranty ?? null} />
                  </div>
                  {end && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      {status === "expired"
                        ? `Warranty ended on ${formatDate(end.toISOString())}.`
                        : `Coverage ends ${formatDate(end.toISOString())}.`}
                    </p>
                  )}
                </div>
                <Field
                  label="Extension months"
                  required
                  hint="Extra months added beyond the original warranty period."
                >
                  <Input
                    type="number"
                    min="1"
                    value={extendForm.extraMonths}
                    onChange={(e) =>
                      setExtendForm({
                        ...extendForm,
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
                    value={extendForm.reason}
                    onChange={(e) =>
                      setExtendForm({ ...extendForm, reason: e.target.value })
                    }
                    placeholder="e.g. Customer purchased extended care plan"
                  />
                </Field>
              </div>
            );
          })()}
      </Modal>

      {/* View products modal */}
      <Modal
        open={!!showProducts}
        onClose={() => setShowProducts(null)}
        title={
          showProducts ? `Products — ${showProducts.customer_name}` : "Products"
        }
        size="lg"
        footer={
          <Button variant="outline" onClick={() => setShowProducts(null)}>
            Close
          </Button>
        }
      >
        {loadingProducts ? (
          <LoadingScreen label="Loading products…" />
        ) : showProductsList.length === 0 ? (
          <EmptyState
            icon={<Package className="h-6 w-6" />}
            title="No products"
            description="This customer has no registered products yet."
            action={
              <Button
                onClick={() => {
                  const c = showProducts;
                  setShowProducts(null);
                  if (c) openRegister(c);
                }}
                leftIcon={<Plus className="h-4 w-4" />}
              >
                Register product
              </Button>
            }
          />
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs uppercase tracking-wide text-slate-400 dark:bg-slate-800/50">
                <tr>{productTableCols(true)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {showProductsList.map((p) =>
                  productRow(p, true, showProducts ?? undefined),
                )}
              </tbody>
            </table>
          </div>
        )}
      </Modal>
    </AppShell>
  );
}
