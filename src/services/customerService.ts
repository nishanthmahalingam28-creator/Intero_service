import { supabase } from "@/lib/supabase";
import { generateCustomerCode, generateProductCode } from "@/utils/codes";
import type {
  Customer,
  Product,
  CustomerWithProducts,
  ProductCategory,
  ProductBrand,
  ProductModel,
  Warranty,
} from "@/types";

type WarrantyRow = Warranty & {
  created_at?: string | null;
};

type ProductRow = Omit<Product, "warranty"> & {
  warranty?: WarrantyRow | WarrantyRow[] | null;
};

type CustomerRow = Omit<CustomerWithProducts, "products"> & {
  products?: ProductRow[] | null;
};

async function getCurrentWarehouseScope(): Promise<{
  role: string | null;
  warehouseId: string | null;
}> {
  const { data: sessionData } = await supabase.auth.getSession();
  const userId = sessionData.session?.user?.id;
  if (!userId) return { role: null, warehouseId: null };

  const { data, error } = await supabase
    .from("profiles")
    .select("role, warehouse_id")
    .eq("id", userId)
    .maybeSingle();

  if (error) throw new Error(error.message);

  return {
    role: (data?.role as string | null) ?? null,
    warehouseId: (data?.warehouse_id as string | null) ?? null,
  };
}

export async function listCustomers(): Promise<Customer[]> {
  const scope = await getCurrentWarehouseScope();
  let query = supabase
    .from("customers")
    .select("*, warehouse:warehouses(id,name,code)")
    .eq("is_deleted", false);

  if (scope.role === "admin" && scope.warehouseId) {
    query = query.eq("warehouse_id", scope.warehouseId);
  }

  const { data, error } = await query.order("created_at", { ascending: false });
  if (error) throw new Error(error.message);
  return (data ?? []) as Customer[];
}

export async function getCustomer(id: string): Promise<Customer> {
  const scope = await getCurrentWarehouseScope();
  let query = supabase
    .from("customers")
    .select("*, warehouse:warehouses(id,name,code)")
    .eq("id", id);

  if (scope.role === "admin" && scope.warehouseId) {
    query = query.eq("warehouse_id", scope.warehouseId);
  }

  const { data, error } = await query.maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Customer not found");
  return data as Customer;
}

export async function findCustomersByMobile(
  mobile: string,
): Promise<Customer[]> {
  const scope = await getCurrentWarehouseScope();
  let query = supabase
    .from("customers")
    .select("*, warehouse:warehouses(id,name,code)")
    .eq("mobile", mobile)
    .eq("is_deleted", false);

  if (scope.role === "admin" && scope.warehouseId) {
    query = query.eq("warehouse_id", scope.warehouseId);
  }

  const { data, error } = await query;
  if (error) throw new Error(error.message);
  return (data ?? []) as Customer[];
}

export async function findCustomerByMobile(
  mobile: string,
): Promise<Customer | null> {
  const matches = await findCustomersByMobile(mobile);
  return matches[0] ?? null;
}

export async function createCustomer(input: {
  customerName: string;
  mobile: string;
  email?: string;
  state?: string;
  district?: string;
  address?: string;
  zone?: string;
  warehouseId?: string | null;
  authUserId?: string | null;
}): Promise<Customer> {
  if (!input.warehouseId) {
    throw new Error("Warehouse ID is missing.");
  }

  const { data: warehouse, error: warehouseError } = await supabase
    .from("warehouses")
    .select("code")
    .eq("id", input.warehouseId)
    .single();
  if (warehouseError || !warehouse) {
    throw new Error("Warehouse not found.");
  }

  const customer_code = await generateCustomerCode(warehouse.code);
  const { data, error } = await supabase
    .from("customers")
    .insert({
      customer_code,
      customer_name: input.customerName,
      mobile: input.mobile,
      email: input.email,
      state: input.state ?? null,
      district: input.district ?? null,
      address: input.address ?? null,
      zone: input.zone ?? null,
      warehouse_id: input.warehouseId ?? null,
      auth_user_id: input.authUserId ?? null,
    })
    .select("*, warehouse:warehouses(id,name,code)")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Failed to create customer");
  return data as Customer;
}

export async function updateCustomer(
  id: string,
  input: Partial<{
    customerName: string;
    mobile: string;
    email: string;
    state: string;
    district: string;
    address: string;
    zone: string;
    warehouseId: string;
  }>,
): Promise<Customer> {
  const patch: Record<string, unknown> = {};
  if (input.customerName !== undefined)
    patch.customer_name = input.customerName;
  if (input.mobile !== undefined) patch.mobile = input.mobile;
  if (input.email !== undefined) patch.email = input.email;
  if (input.state !== undefined) patch.state = input.state;
  if (input.district !== undefined) patch.district = input.district;
  if (input.address !== undefined) patch.address = input.address;
  if (input.zone !== undefined) patch.zone = input.zone;
  if (input.warehouseId !== undefined) patch.warehouse_id = input.warehouseId;
  const { data, error } = await supabase
    .from("customers")
    .update(patch)
    .eq("id", id)
    .select("*, warehouse:warehouses(id,name,code)")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Customer not found");
  return data as Customer;
}

export async function listProductsForCustomer(
  customerId: string,
): Promise<Product[]> {
  const scope = await getCurrentWarehouseScope();

  if (scope.role === "admin" && scope.warehouseId) {
    const { data: customer, error: customerError } = await supabase
      .from("customers")
      .select("id, warehouse_id")
      .eq("id", customerId)
      .maybeSingle();

    if (customerError) throw new Error(customerError.message);
    if (!customer || customer.warehouse_id !== scope.warehouseId) return [];
  }

  const { data, error } = await supabase
    .from("products")
    .select(
      `
    *,
    warehouse:warehouses(id,name,code),
    warranty:warranties(
      id,
      product_id,
      customer_id,
      warranty_months,
      start_date,
      end_date,
      created_at
    )
  `,
    )
    .eq("customer_id", customerId)
    .eq("is_deleted", false)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  const products = ((data ?? []) as ProductRow[]).map((product) => {
    const warranties = Array.isArray(product.warranty)
      ? product.warranty
      : product.warranty
        ? [product.warranty]
        : [];

    

    const latestWarranty =
      warranties.length > 0
        ? [...warranties].sort((a, b) => {
            return (
              new Date(b.created_at ?? "1900-01-01").getTime() -
              new Date(a.created_at ?? "1900-01-01").getTime()
            );
          })[0]
        : null;

    return {
      ...product,
      warranty: latestWarranty,
    };
  });

  return products as Product[];
}

// -----------------------------------------------------
// Product catalog
// -----------------------------------------------------

export async function listProductCategories(): Promise<ProductCategory[]> {
  const { data, error } = await supabase
    .from("product_categories")
    .select("id,name")
    .eq("status", "active")
    .order("name");

  if (error) throw new Error(error.message);
  return (data ?? []) as ProductCategory[];
}

export async function listProductBrands(
  categoryId: string,
): Promise<ProductBrand[]> {
  const { data, error } = await supabase
    .from("product_brands")
    .select("id,category_id,name")
    .eq("category_id", categoryId)
    .eq("status", "active")
    .order("name");

  if (error) throw new Error(error.message);
  return (data ?? []) as ProductBrand[];
}

export async function listProductModels(
  brandId: string,
): Promise<ProductModel[]> {
  const { data, error } = await supabase
    .from("product_models")
    .select("id,brand_id,name")
    .eq("brand_id", brandId)
    .eq("status", "active")
    .order("name");

  if (error) throw new Error(error.message);
  return (data ?? []) as ProductModel[];
}

export async function ensureProductCatalog(input: {
  productName: string;
  brand: string;
  model: string;
}): Promise<{
  categoryId: string;
  brandId: string;
  modelId: string;
}> {
  const productName = input.productName.trim();
  const brandName = input.brand.trim();
  const modelName = input.model.trim();

  // Category
  let { data: category } = await supabase
    .from("product_categories")
    .select("id")
    .eq("name", productName)
    .maybeSingle();

  if (!category) {
    const { data, error } = await supabase
      .from("product_categories")
      .insert({ name: productName })
      .select("id")
      .single();

    if (error) throw new Error(error.message);
    category = data;
  }

  // Brand
  let { data: brand } = await supabase
    .from("product_brands")
    .select("id")
    .eq("category_id", category.id)
    .eq("name", brandName)
    .maybeSingle();

  if (!brand) {
    const { data, error } = await supabase
      .from("product_brands")
      .insert({
        category_id: category.id,
        name: brandName,
      })
      .select("id")
      .single();

    if (error) throw new Error(error.message);
    brand = data;
  }

  // Model
  let { data: model } = await supabase
    .from("product_models")
    .select("id")
    .eq("brand_id", brand.id)
    .eq("name", modelName)
    .maybeSingle();

  if (!model) {
    const { data, error } = await supabase
      .from("product_models")
      .insert({
        brand_id: brand.id,
        name: modelName,
      })
      .select("id")
      .single();

    if (error) throw new Error(error.message);
    model = data;
  }

  return {
    categoryId: category.id,
    brandId: brand.id,
    modelId: model.id,
  };
}





async function checkSerialViaEdgeFunction(input: {
  serialNumber: string;
  productName: string;
  brand: string;
  model: string;
  excludeProductId?: string;
}): Promise<boolean | null> {
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  if (!token) return null;

  const apiUrl = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/check-product-serial`;
  try {
    const res = await fetch(apiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY as string,
      },
      body: JSON.stringify({
        serialNumber: input.serialNumber.trim(),
        productName: input.productName.trim(),
        brand: input.brand.trim(),
        model: input.model.trim(),
        excludeProductId: input.excludeProductId ?? null,
      }),
    });
    const json = await res.json();
    if (!res.ok) return null;
    return Boolean(json.exists);
  } catch {
    return null;
  }
}

/** True when a non-deleted product with the same serial number exists (any warehouse). */
export async function productSerialNumberExists(input: {
  serialNumber: string;
  productName: string;
  brand: string;
  model: string;
  excludeProductId?: string;
}): Promise<boolean> {
  const serial = input.serialNumber.trim();
  if (!serial) return false;

  const edgeResult = await checkSerialViaEdgeFunction(input);
  if (edgeResult !== null) return edgeResult;

  const { data: rpcData, error: rpcError } = await supabase.rpc(
    "product_serial_number_exists",
    {
      p_serial_number: serial,
      p_exclude_product_id: input.excludeProductId ?? null,
    },
  );

  if (!rpcError) {
    return Boolean(rpcData);
  }

  //const target = normalizeSerial(serial);
  const { data, error } = await supabase
    .from("products")
    .select("id")
    .eq("is_deleted", false)
    .eq("serial_number", input.serialNumber.trim())
    .eq("product_name", input.productName.trim())
    .eq("brand", input.brand.trim())
    .eq("model", input.model.trim());

  if (error) throw new Error(error.message);

  return (data ?? []).some((row) => {
    if (input.excludeProductId && row.id === input.excludeProductId)
      return false;
    return true;
  });
}

export async function createProduct(input: {
  customerId: string;
  productName: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  warrantyPeriod?: number;
  purchaseDate?: string;
  installationDate?: string;
  installationStatus?: "pending" | "completed";
  warehouseId?: string | null;
  categoryId?: string | null;
  brandId?: string | null;
  modelId?: string | null;
  createdBy?: string | null;
}): Promise<Product> {
  if (input.serialNumber?.trim()) {
    const exists = await productSerialNumberExists({
      serialNumber: input.serialNumber,
      productName: input.productName,
      brand: input.brand ?? "",
      model: input.model ?? "",
    });
    if (exists) {
      throw new Error("This serial number is already registered.");
    }
  }

  if (!input.warehouseId) {
    throw new Error("Warehouse ID is missing.");
  }

  const { data: warehouse, error: warehouseError } = await supabase
    .from("warehouses")
    .select("code")
    .eq("id", input.warehouseId)
    .single();

  if (warehouseError || !warehouse) {
    throw new Error("Warehouse not found.");
  }

  const product_code = await generateProductCode(warehouse.code);
  const { data, error } = await supabase
    .from("products")
    .insert({
      product_code,
      customer_id: input.customerId,
      product_name: input.productName,
      brand: input.brand ?? null,
      model: input.model ?? null,
      category_id: input.categoryId ?? null,
      brand_id: input.brandId ?? null,
      model_id: input.modelId ?? null,
      serial_number: input.serialNumber ?? null,
      warranty_period: input.warrantyPeriod ?? null,
      purchase_date: input.purchaseDate ?? null,
      installation_date: input.installationDate ?? null,
      installation_status: input.installationStatus ?? "pending",
      warehouse_id: input.warehouseId ?? null,
    })
    .select("*, warehouse:warehouses(id,name,code)")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Failed to create product");
  const product = data as Product;

  // Create warranty only when warranty period is greater than 0
  if (
    input.purchaseDate &&
    input.warrantyPeriod !== undefined &&
    input.warrantyPeriod > 0
  ) {
    const startDate = new Date(`${input.purchaseDate}T00:00:00`);

    const endDate = new Date(startDate);
    endDate.setMonth(endDate.getMonth() + input.warrantyPeriod);

    // Format as YYYY-MM-DD for PostgreSQL DATE column
    const endDateString = `${endDate.getFullYear()}-${String(
      endDate.getMonth() + 1,
    ).padStart(2, "0")}-${String(endDate.getDate()).padStart(2, "0")}`;

    const { error: warrantyError } = await supabase.from("warranties").insert({
      product_id: product.id,
      customer_id: input.customerId,
      warranty_months: input.warrantyPeriod,
      start_date: input.purchaseDate,
      end_date: endDateString,
      reason: null,
      created_by: input.createdBy,
    });

    if (warrantyError) {
      throw new Error(
        `Product created, but warranty could not be saved: ${warrantyError.message}`,
      );
    }
  }

  return product;
}

export async function updateProduct(
  id: string,
  input: {
    productName: string;
    brand?: string;
    model?: string;
    serialNumber?: string;
    warrantyPeriod?: number;
    purchaseDate?: string;
    installationDate?: string;
    installationStatus?: "pending" | "completed";
    categoryId?: string | null;
    brandId?: string | null;
    modelId?: string | null;
  },
): Promise<Product> {
  if (input.serialNumber?.trim()) {
    const exists = await productSerialNumberExists({
      serialNumber: input.serialNumber,
      productName: input.productName,
      brand: input.brand ?? "",
      model: input.model ?? "",
      excludeProductId: id,
    });
    if (exists) {
      throw new Error("This serial number is already registered.");
    }
  }
  const { data, error } = await supabase
    .from("products")
    .update({
      product_name: input.productName,
      brand: input.brand ?? null,
      model: input.model ?? null,
      category_id: input.categoryId ?? null,
      brand_id: input.brandId ?? null,
      model_id: input.modelId ?? null,
      serial_number: input.serialNumber ?? null,
      warranty_period: input.warrantyPeriod ?? null,
      purchase_date: input.purchaseDate ?? null,
      installation_date: input.installationDate ?? null,
      installation_status: input.installationStatus ?? "pending",
    })
    .eq("id", id)
    .select("*, warehouse:warehouses(id,name,code)")
    .maybeSingle();
  if (error) {
    if (error.code === "23505") {
      throw new Error("A product with this serial number already exists.");
    }

    throw new Error(error.message);
  }
  if (!data) throw new Error("Product not found");
  // Synchronize the current warranty record
  if (input.purchaseDate && input.warrantyPeriod !== undefined) {
    const { data: warranties, error: warrantyFetchError } = await supabase
      .from("warranties")
      .select("id")
      .eq("product_id", id)
      .order("created_at", { ascending: false })
      .limit(1);

    if (warrantyFetchError) {
      throw new Error(warrantyFetchError.message);
    }

    if (input.warrantyPeriod > 0) {
      const startDate = new Date(`${input.purchaseDate}T00:00:00`);

      const endDate = new Date(startDate);

      endDate.setMonth(endDate.getMonth() + input.warrantyPeriod);

      const endDateString = `${endDate.getFullYear()}-${String(
        endDate.getMonth() + 1,
      ).padStart(2, "0")}-${String(endDate.getDate()).padStart(2, "0")}`;

      const warrantyPatch = {
        warranty_months: input.warrantyPeriod,
        start_date: input.purchaseDate,
        end_date: endDateString,
      };

      if (warranties && warranties.length > 0) {
        const { error: warrantyUpdateError } = await supabase
          .from("warranties")
          .update(warrantyPatch)
          .eq("id", warranties[0].id);

        if (warrantyUpdateError) {
          throw new Error(warrantyUpdateError.message);
        }
      } else {
        const { error: warrantyInsertError } = await supabase
          .from("warranties")
          .insert({
            product_id: id,
            customer_id: data.customer_id,
            warranty_months: input.warrantyPeriod,
            start_date: input.purchaseDate,
            end_date: endDateString,
            reason: null,
            created_by: null,
          });

        if (warrantyInsertError) {
          throw new Error(warrantyInsertError.message);
        }
      }
    }
  }
  return data as Product;
}

export async function extendProductWarranty(
  productId: string,
  input: {
    extraMonths: number;
    reason?: string;
    createdBy?: string | null;
  },
): Promise<void> {
  if (!input.extraMonths || input.extraMonths <= 0) {
    throw new Error("Extension months must be greater than 0.");
  }

  // ---------------------------------------------------------
  // 1. Get the latest warranty record for this product
  // ---------------------------------------------------------
  const { data: latestWarranty, error: warrantyError } = await supabase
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
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (warrantyError) {
    throw new Error(warrantyError.message);
  }

  // ---------------------------------------------------------
  // 2. Get today's date
  // ---------------------------------------------------------
  const today = new Date();

  const todayString = `${today.getFullYear()}-${String(
    today.getMonth() + 1,
  ).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;

  let customerId: string;
  let newStartDate: string;

  // ---------------------------------------------------------
  // 3. PRODUCT HAS NO WARRANTY RECORD
  // ---------------------------------------------------------
  if (!latestWarranty) {
    /*
     * This happens when the product was originally created
     * with warrantyPeriod = 0.
     *
     * In this case:
     * - Start the new warranty from TODAY
     * - Create the first record in warranties table
     */

    const { data: product, error: productError } = await supabase
      .from("products")
      .select("id, customer_id")
      .eq("id", productId)
      .maybeSingle();

    if (productError) {
      throw new Error(productError.message);
    }

    if (!product) {
      throw new Error("Product not found.");
    }

    if (!product.customer_id) {
      throw new Error("Customer information is missing for this product.");
    }

    customerId = product.customer_id;
    newStartDate = todayString;
  } else {
    // -------------------------------------------------------
    // 4. PRODUCT ALREADY HAS WARRANTY
    // -------------------------------------------------------

    customerId = latestWarranty.customer_id;

    /*
     * If the current/latest warranty is still valid:
     *   extension starts from the existing end date.
     *
     * If it has already expired:
     *   extension starts from today.
     */
    newStartDate =
      todayString <= latestWarranty.end_date
        ? latestWarranty.end_date
        : todayString;
  }

  // ---------------------------------------------------------
  // 5. Calculate the new warranty end date
  // ---------------------------------------------------------
  const [year, month, day] = newStartDate.split("-").map(Number);

  const newEnd = new Date(year, month - 1, day);

  newEnd.setMonth(newEnd.getMonth() + input.extraMonths);

  const newEndDate = `${newEnd.getFullYear()}-${String(
    newEnd.getMonth() + 1,
  ).padStart(2, "0")}-${String(newEnd.getDate()).padStart(2, "0")}`;

  // ---------------------------------------------------------
  // 6. ALWAYS create a new warranty record
  // ---------------------------------------------------------
  const { error: insertError } = await supabase.from("warranties").insert({
    product_id: productId,
    customer_id: customerId,
    warranty_months: input.extraMonths,
    start_date: newStartDate,
    end_date: newEndDate,
    reason: input.reason ?? null,
    created_by: input.createdBy ?? null,
    notification_kind: "extended",
  });

  if (insertError) {
    throw new Error(
      `Warranty extension could not be saved: ${insertError.message}`,
    );
  }
  // ---------------------------------------------------------
  // 7. Reset warranty willingness after extension
  // ---------------------------------------------------------

  const { error: willingnessUpdateError } = await supabase
    .from("products")
    .update({
      warranty_willigness: null,
    })
    .eq("id", productId)
    .eq("warranty_willigness", "No");

  if (willingnessUpdateError) {
    throw new Error(
      `Warranty was extended, but warranty willingness could not be reset: ${willingnessUpdateError.message}`,
    );
  }
}

export async function listCustomersWithProducts(): Promise<
  CustomerWithProducts[]
> {
  const scope = await getCurrentWarehouseScope();
  let query = supabase
    .from("customers")
    .select(
      `
      *,
      warehouse:warehouses(id,name,code),
      products!products_customer_id_fkey (
  *,
  warranty:warranties(
    id,
    product_id,
    customer_id,
    warranty_months,
    start_date,
    end_date,
    created_at
  )
)
    `,
    )
    .eq("is_deleted", false);

  if (scope.role === "admin" && scope.warehouseId) {
    query = query.eq("warehouse_id", scope.warehouseId);
  }

  const { data, error } = await query.order("created_at", {
    ascending: false,
  });

  if (error) throw new Error(error.message);

  const customers = ((data ?? []) as CustomerRow[]).map((customer) => ({
    ...customer,

    products: (customer.products ?? []).map((product) => {
      // Only warranties belonging to THIS product
      const warranties = Array.isArray(product.warranty)
        ? product.warranty.filter(
            (w) => String(w.product_id) === String(product.id),
          )
        : [];

      // Latest warranty = greatest created_at for THIS product
      const latestWarranty =
        warranties.length > 0
          ? warranties.reduce<WarrantyRow | null>((latest, current) => {
              if (!latest) return current;

              const latestCreated = latest.created_at
                ? new Date(latest.created_at).getTime()
                : 0;

              const currentCreated = current.created_at
                ? new Date(current.created_at).getTime()
                : 0;

              return currentCreated > latestCreated ? current : latest;
            }, null)
          : null;

      return {
        ...product,

        // IMPORTANT:
        // Only the latest warranty record is exposed to AdminCustomers.
        warranty: latestWarranty,
      };
    }),
  }));

  return customers as CustomerWithProducts[];
}

// -------- customer self-service --------

async function hydrateWarehouseInfo<
  T extends {
    warehouse_id: string | null;
    warehouse?: { id: string; name: string; code: string } | null;
  },
>(items: T[]): Promise<T[]> {
  const warehouseIds = Array.from(
    new Set(
      items
        .map((item) => item.warehouse_id)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  if (warehouseIds.length === 0) return items;

  const { data: warehouses, error } = await supabase
    .from("warehouses")
    .select("id,name,code")
    .in("id", warehouseIds);

  if (error || !warehouses) return items;

  const warehouseMap = new Map(
    (warehouses as Array<{ id: string; name: string; code: string }>).map(
      (warehouse) => [warehouse.id, warehouse],
    ),
  );
  return items.map((item) => ({
    ...item,
    warehouse:
      item.warehouse ??
      (item.warehouse_id
        ? (warehouseMap.get(item.warehouse_id) ?? null)
        : null),
  }));
}

export async function getMyCustomerRecords(): Promise<Customer[]> {
  const { data: session } = await supabase.auth.getSession();
  const userId = session.session?.user?.id;

  if (!userId) return [];

  // Get the customer portal profile to retrieve the registered mobile number
  const { data: profile, error: profileError } = await supabase
    .from("profilecust")
    .select("mobile")
    .eq("auth_user_id", userId)
    .maybeSingle();

  if (profileError) throw new Error(profileError.message);

  if (!profile?.mobile) return [];

  // Fetch ALL customer records across all warehouses with the same mobile number
  const { data: customers, error } = await supabase
    .from("customers")
    .select("*")
    .eq("mobile", profile.mobile)
    .eq("is_deleted", false)
    .order("created_at", { ascending: true });

  if (error) throw new Error(error.message);

  return hydrateWarehouseInfo((customers ?? []) as Customer[]);
}
export async function listAllProductBrands() {
  const { data, error } = await supabase
    .from("product_brands")
    .select("id, name")
    .order("name");

  if (error) throw error;

  // Remove duplicate brand names
  const unique = Array.from(
    new Map((data ?? []).map((b) => [b.name.toLowerCase(), b])).values(),
  );

  return unique;
}
export async function listAllModelsForBrand(brandId: string) {
  const { data, error } = await supabase
    .from("product_models")
    .select("id, name")
    .eq("brand_id", brandId)
    .order("name");

  if (error) throw error;

  return data ?? [];
}
export async function getMyCustomerRecord(): Promise<Customer | null> {
  const records = await getMyCustomerRecords();
  return records[0] ?? null;
}

export async function findOrCreateCustomerByMobileForSelfService(
  mobile: string,
  name: string,
  email: string,
  address?: string,
): Promise<Customer> {
  const existing = await findCustomerByMobile(mobile);
  if (existing) {
    // link auth account if not already linked
    if (!existing.auth_user_id) {
      const { data: session } = await supabase.auth.getSession();
      if (session.session?.user?.id) {
        const updated = await updateCustomer(existing.id, {
          warehouseId: existing.warehouse_id ?? "",
        });
        await supabase
          .from("customers")
          .update({ auth_user_id: session.session.user.id })
          .eq("id", existing.id);
        return updated;
      }
    }
    return existing;
  }
  const { data: session } = await supabase.auth.getSession();
  return createCustomer({
    customerName: name,
    mobile,
    email,
    address,
    authUserId: session.session?.user?.id,
  });
}

export async function listMyProducts(): Promise<Product[]> {
  const records = await getMyCustomerRecords();

  if (records.length === 0) return [];

  const customerIds = records.map((r) => r.id);

  // Load products
  const { data: products, error } = await supabase
    .from("products")
    .select("*")
    .in("customer_id", customerIds)
    .eq("is_deleted", false)
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  const productList = (products ?? []) as Product[];

  // Get all warehouse IDs used by these products
  const warehouseIds = Array.from(
    new Set(
      productList
        .map((p) => p.warehouse_id)
        .filter((id): id is string => Boolean(id)),
    ),
  );

  if (warehouseIds.length === 0) return productList;

  // Load warehouse details
  const { data: warehouses, error: warehouseError } = await supabase
    .from("warehouses")
    .select("id, name, code")
    .in("id", warehouseIds);

  if (warehouseError) throw new Error(warehouseError.message);

  const warehouseMap = new Map(
    (warehouses ?? []).map((w) => [String(w.id), w]),
  );

  // Attach warehouse object
  return productList.map((product) => ({
    ...product,
    warehouse: product.warehouse_id
      ? (warehouseMap.get(String(product.warehouse_id)) ?? null)
      : null,
  }));
}
