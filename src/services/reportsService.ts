import { supabase } from "@/lib/supabase";
import type { Priority, TicketStatus } from "@/types";
import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { toast } from "@/components/ui/Feedback";

const labels: Record<string, string> = {
  customer_code: "Customer ID",
  customer_name: "Customer Name",
  customer_mobile: "Mobile",
  warehouse_code: "WH Code",
  warehouse_name: "Warehouse",
  zone: "Zone",
  engineer_name: "Engineer Name",
  ticket_code: "Ticket ID",
  serial_number: "Serial No",
  product_name: "Product Name",
  product_model: "Product Model",
  purchase_date: "Purchased",
  installation_date: "Installed",
  created_at: "Created",
  created_date: "Created",
  updated_date: "Updated",
  completion_date: "Completed",
  mobile: "Mobile",
  email: "Email",
  address: "Address",
  complaint: "Complaint",
  priority: "Priority",
  status: "Status",
  waiting_reason: "Waiting Reason",
  waiting_status: "Waiting Status",
  total: "Total",
  active: "Active",
  waiting: "Waiting",
  completed: "Completed",
  closed: "Closed",
  avg_rating: "Avg Rating",
};

export interface CustomerReportRow {
  customer_code: string;
  customer_name: string;
  mobile: string;
  email: string | null;
  address: string | null;
  zone: string | null;
  product_name: string;
  brand: string | null;
  model: string | null;
  serial_number: string | null;
  purchase_date: string | null;
  installation_date: string | null;
}

export interface CustomerReportFilters {
  dateFrom?: string;
  dateTo?: string;
  customerNames?: string[];
  phoneNumbers?: string[];
  productIds?: string[];
  warehouseId?: string;
  state?: string;
  district?: string;
  zone?: string;
}

export async function runCustomerReport(
  filters: CustomerReportFilters,
): Promise<CustomerReportRow[]> {
  let q = supabase
    .from("customers")
    .select(
      `
      id, customer_code, customer_name, mobile, email, address, zone, created_at, warehouse_id,
      warehouse:warehouses(id, name, code),
      products!products_customer_id_fkey (id, product_name, brand, model, serial_number, purchase_date, installation_date)
    `,
    )
    .eq("is_deleted", false);

  if (filters.dateFrom) q = q.gte("created_at", `${filters.dateFrom}T00:00:00`);
  if (filters.dateTo) q = q.lte("created_at", `${filters.dateTo}T23:59:59`);
  if (filters.customerNames && filters.customerNames.length > 0) {
    q = q.in("customer_name", filters.customerNames);
  }

  if (filters.phoneNumbers && filters.phoneNumbers.length > 0) {
    q = q.in("mobile", filters.phoneNumbers);
  }
  if (filters.warehouseId) {
    q = q.eq("warehouse_id", filters.warehouseId);
  }

  if (filters.state) {
    q = q.eq("state", filters.state);
  }

  if (filters.district) {
    q = q.eq("district", filters.district);
  }

  if (filters.zone) {
    q = q.eq("zone", filters.zone);
  }

  const { data, error } = await q.order("created_at", { ascending: false });
  if (error) throw new Error(error.message);

  const rows: CustomerReportRow[] = [];
  for (const c of (data ?? []) as unknown as Array<{
    customer_code: string;
    customer_name: string;
    mobile: string;
    email: string | null;
    address: string | null;
    zone: string | null;
    created_at: string;
    warehouse_id: string | null;
    warehouse: { name: string; code: string } | null;
    products: Array<{
      id: string;
      product_name: string;
      brand: string | null;
      model: string | null;
      serial_number: string | null;
      purchase_date: string | null;
      installation_date: string | null;
    }>;
  }>) {
    const base = {
      customer_code: c.customer_code,
      customer_name: c.customer_name,
      mobile: c.mobile,
      email: c.email,
      address: c.address,
      zone: c.zone,
    };
    if (!c.products || c.products.length === 0) {
      if (filters.productIds && filters.productIds.length > 0) {
        continue;
      }
      rows.push({
        ...base,
        product_name: "—",
        brand: null,
        model: null,
        serial_number: null,
        purchase_date: null,
        installation_date: null,
      });
    } else {
      for (const p of c.products) {
        if (
          filters.productIds &&
          filters.productIds.length > 0 &&
          !filters.productIds.includes(p.id)
        ) {
          continue;
        }
        rows.push({
          ...base,
          product_name: p.product_name,
          brand: p.brand,
          model: p.model,
          serial_number: p.serial_number,
          purchase_date: p.purchase_date,
          installation_date: p.installation_date,
        });
      }
    }
  }
  return rows;
}
export interface InstallationReportRow {
  warehouse_name: string | null;
  zone: string | null;
  customer_name: string;
  product_name: string;
  Mobile: string;
  purchase_date: string | null;
  installation_date: string | null;
  installation_status: "pending" | "completed";
}

export interface InstallationReportFilters {
  dateFrom?: string;
  dateTo?: string;
  installationStatus?: "pending" | "completed";
  warehouseId?: string;
  customerIds?: string[];
  productIds?: string[];
  state?: string;
  district?: string;
  zone?: string;
}

export async function runInstallationReport(
  filters: InstallationReportFilters,
): Promise<InstallationReportRow[]> {
  let q = supabase
    .from("products")
    .select(
      `
      id,
      product_name,
      model,
      purchase_date,
      installation_date,
      installation_status,
      warehouse_id,
      customer_id,

      warehouse:warehouses(
        id,
        name,
        code
      ),

      customer:customers${filters.state || filters.district ? "!inner" : ""}(
        id,
        customer_name,
        mobile,
        state,
        district,
        zone
)
    `,
    )
    .eq("is_deleted", false);

  // --------------------------------
  // Purchase date range
  // --------------------------------
  if (filters.dateFrom) {
    q = q.gte("installation_date", filters.dateFrom);
  }

  if (filters.dateTo) {
    q = q.lte("installation_date", filters.dateTo);
  }

  // --------------------------------
  // Installation status
  // --------------------------------
  if (filters.installationStatus === "completed") {
    q = q.eq("installation_status", "completed");
  }

  if (filters.installationStatus === "pending") {
    q = q.or("installation_status.eq.pending,installation_status.is.null");
  }

  // --------------------------------
  // Warehouse
  // --------------------------------
  if (filters.warehouseId) {
    q = q.eq("warehouse_id", filters.warehouseId);
  }

  // --------------------------------
  // Customer
  // --------------------------------
  if (filters.customerIds && filters.customerIds.length > 0) {
    q = q.in("customer_id", filters.customerIds);
  }

  // --------------------------------
  // Product
  // --------------------------------
  if (filters.productIds && filters.productIds.length > 0) {
    q = q.in("id", filters.productIds);
  }
  // State filter
  if (filters.state) {
    q = q.eq("customer.state", filters.state);
  }

  // District filter
  if (filters.district) {
    q = q.eq("customer.district", filters.district);
  }

  // --------------------------------
  // Order by installation date
  // --------------------------------
  const { data, error } = await q.order("installation_date", {
    ascending: false,
  });

  if (error) {
    throw new Error(error.message);
  }

  return (
    (data ?? []) as unknown as Array<{
      installation_date: string | null;
      purchase_date: string | null;
      product_name: string;
      installation_status: "pending" | "completed" | null;

      warehouse: {
        name: string;
        code: string;
      } | null;

      customer: {
        customer_name: string;
        mobile: string;
        zone: string | null;
      } | null;
    }>
  )
    // Zone lives on the customer, so filter after fetching
    .filter((r) => !filters.zone || r.customer?.zone === filters.zone)
    .map((r) => ({
    warehouse_name: r.warehouse?.name ?? "—",
    zone: r.customer?.zone ?? null,
    customer_name: r.customer?.customer_name ?? "—",
    product_name: r.product_name ?? "—",
    Mobile: r.customer?.mobile ?? "—",
    purchase_date: r.purchase_date ?? null,
    installation_date: r.installation_date ?? null,

    // NULL and pending are treated as Pending
    installation_status:
      r.installation_status === "completed" ? "completed" : "pending",
  }));
}
export interface TicketReportRow {
  ticket_code: string;
  status: TicketStatus;
  waiting_reason: string | null;
  waiting_status: string | null;
  category: string | null;
  complaint: string;
  customer_name: string;
  customer_mobile: string;
  product_name: string;
  product_model: string | null;
  engineer_name: string | null;
  warehouse_name: string | null;
  zone: string | null;
}

export interface TicketReportFilters {
  dateFrom?: string;
  dateTo?: string;
  statuses?: TicketStatus[];
  engineerIds?: string[];
  priority?: Priority;
  productIds?: string[];
  customerIds?: string[];
  warehouseId?: string;
  state?: string;
  district?: string;
  zone?: string;
}

export async function runTicketReport(
  filters: TicketReportFilters,
): Promise<TicketReportRow[]> {
  let q = supabase
    .from("tickets")
    .select(
      `
      ticket_code,
      status,
      waiting_reasons,
      waiting_status,
      category,
      complaint,
      zone,

      warehouse:warehouses(
        id,
        name,
        code
      ),

      customer:customers${filters.state || filters.district ? "!inner" : ""}(
        customer_name,
        mobile,
        state,
        district
      ),

      product:products(
        product_name,
        model
      ),

      engineer:profiles!tickets_engineer_id_fkey(
        name
      )
    `,
    )
    .eq("is_deleted", false);

  // --------------------------------
  // Date filter
  // --------------------------------
  if (filters.dateFrom) {
    q = q.gte("created_date", `${filters.dateFrom}T00:00:00`);
  }

  if (filters.dateTo) {
    q = q.lte("created_date", `${filters.dateTo}T23:59:59`);
  }

  // --------------------------------
  // Multi-select Status filter
  // --------------------------------
  if (filters.statuses && filters.statuses.length > 0) {
    q = q.in("status", filters.statuses);
  }

  // --------------------------------
  // Multi-select Engineer filter
  // --------------------------------
  if (filters.engineerIds && filters.engineerIds.length > 0) {
    q = q.in("engineer_id", filters.engineerIds);
  }

  // --------------------------------
  // Priority filter
  // Priority is only a FILTER.
  // It is NOT part of TicketReportRow.
  // --------------------------------
  if (filters.priority) {
    q = q.eq("priority", filters.priority);
  }

  // --------------------------------
  // Customer filter
  // --------------------------------
  if (filters.customerIds && filters.customerIds.length > 0) {
    q = q.in("customer_id", filters.customerIds);
  }

  // --------------------------------
  // Product filter
  // --------------------------------
  if (filters.productIds && filters.productIds.length > 0) {
    q = q.in("product_id", filters.productIds);
  }

  // --------------------------------
  // Warehouse filter
  // --------------------------------
  if (filters.warehouseId) {
    q = q.eq("warehouse_id", filters.warehouseId);
  }

  // --------------------------------
  // State filter
  // --------------------------------
  if (filters.state) {
    q = q.eq("customer.state", filters.state);
  }

  // --------------------------------
  // District filter
  // --------------------------------
  if (filters.district) {
    q = q.eq("customer.district", filters.district);
  }

  // --------------------------------
  // Zone filter
  // --------------------------------
  if (filters.zone) {
    q = q.eq("zone", filters.zone);
  }

  const { data, error } = await q.order("created_date", { ascending: false });

  if (error) {
    throw new Error(error.message);
  }

  return (
    (data ?? []) as unknown as Array<{
      ticket_code: string;
      status: TicketStatus;
      waiting_reasons: string | null;
      waiting_status: string | null;
      category: string | null;
      complaint: string;
      zone: string | null;

      warehouse: {
        name: string;
        code: string;
      } | null;

      customer: {
        customer_name: string;
        mobile: string;
      } | null;

      product: {
        product_name: string;
        model: string | null;
      } | null;

      engineer: {
        name: string;
      } | null;
    }>
  ).map((r) => ({
    ticket_code: r.ticket_code,
    status: r.status,
    // Show waiting details only when ticket status is waiting
    waiting_reason: r.status === "waiting" ? (r.waiting_reasons ?? "-") : "-",
    waiting_status: r.status === "waiting" ? (r.waiting_status ?? "-") : "-",
    category: r.category ?? "—",
    complaint: r.complaint,
    customer_name: r.customer?.customer_name ?? "—",
    customer_mobile: r.customer?.mobile ?? "—",
    product_name: r.product?.product_name ?? "—",
    product_model: r.product?.model ?? null,
    engineer_name: r.engineer?.name ?? null,
    warehouse_name: r.warehouse?.name ?? null,
    zone: r.zone ?? null,
  }));
}

export interface EngineerPerformanceRow {
  engineer_id: string;
  engineer_name: string;
  email: string;
  warehouse_name: string | null;
  total: number;
  active: number;
  waiting: number;
  completed: number;
  closed: number;
  cancelled: number;
  avg_rating: number | null;
}

export interface EngineerPerformanceFilters {
  warehouseId?: string;
  engineerIds?: string[];
  dateFrom?: string;
  dateTo?: string;
  state?: string;
  district?: string;
  zone?: string;
}

export async function runEngineerPerformance(
  filters: EngineerPerformanceFilters = {},
): Promise<EngineerPerformanceRow[]> {
 const {
    warehouseId,
    engineerIds,
    dateFrom,
    dateTo,
    state,
    district,
    zone,
  } = filters;

  let engQ = supabase
    .from("profiles")
    .select("id, name, email, warehouse_id, warehouse:warehouses(id,name,code)")
    .eq("role", "engineer")
    .eq("is_deleted", false);
  if (warehouseId) engQ = engQ.eq("warehouse_id", warehouseId);
  if (engineerIds && engineerIds.length > 0) {
    engQ = engQ.in("id", engineerIds);
  }
  const { data: engineers, error: eErr } = await engQ.order("name", {
    ascending: true,
  });
  if (eErr) throw new Error(eErr.message);

  let ticketQ = (
    state || district
      ? supabase
          .from("tickets")
          .select(
            "id, engineer_id, status, created_date, customer:customers!inner(state,district)",
          )
      : supabase
          .from("tickets")
          .select("id, engineer_id, status, created_date")
  )
  .not("engineer_id", "is", null)
  .eq("is_deleted", false);
  if (warehouseId) {
    ticketQ = ticketQ.eq("warehouse_id", warehouseId);
  }
  if (state) {
    ticketQ = ticketQ.eq("customer.state", state);
  }

  if (district) {
    ticketQ = ticketQ.eq("customer.district", district);
  }

  if (zone) ticketQ = ticketQ.eq("zone", zone);
  if (dateFrom) ticketQ = ticketQ.gte("created_date", `${dateFrom}T00:00:00`);
  if (dateTo) ticketQ = ticketQ.lte("created_date", `${dateTo}T23:59:59`);
  const { data: tickets, error: tErr } = await ticketQ;
  if (tErr) throw new Error(tErr.message);

  const { data: feedback } = await supabase
    .from("ticket_feedback")
    .select("rating, ticket_id");

  const ticketEngineerByTicket: Record<string, string> = {};

  for (const t of (tickets ?? []) as {
    id: string;
    engineer_id: string | null;
  }[]) {
    if (t.engineer_id) {
      ticketEngineerByTicket[t.id] = t.engineer_id;
    }
  }
  const ratingSums: Record<string, { total: number; count: number }> = {};
  for (const f of (feedback ?? []) as { rating: number; ticket_id: string }[]) {
    const eng = ticketEngineerByTicket[f.ticket_id];
    if (!eng) continue;
    if (!ratingSums[eng]) ratingSums[eng] = { total: 0, count: 0 };
    ratingSums[eng].total += f.rating;
    ratingSums[eng].count += 1;
  }

  const counts: Record<
    string,
    {
      total: number;
      active: number;
      waiting: number;
      completed: number;
      closed: number;
      cancelled: number;
    }
  > = {};
  for (const t of (tickets ?? []) as {
    engineer_id: string;
    status: string;
  }[]) {
    const e = t.engineer_id;
    if (!counts[e])
      counts[e] = {
        total: 0,
        active: 0,
        waiting: 0,
        completed: 0,
        closed: 0,
        cancelled: 0,
      };
    counts[e].total += 1;
    if (t.status === "active" || t.status === "intermediate")
      counts[e].active += 1;
    else if (t.status === "waiting") counts[e].waiting += 1;
    else if (t.status === "completed") counts[e].completed += 1;
    else if (t.status === "closed") counts[e].closed += 1;
    else if (t.status === "cancelled") counts[e].cancelled += 1;
  }

  const matchingEngineerIds = new Set(
  (tickets ?? [])
    .map((ticket) => ticket.engineer_id)
    .filter((id): id is string => Boolean(id)),
);

return (engineers ?? [])
  .filter(
    (engineer) =>
      (!state && !district) || matchingEngineerIds.has(engineer.id),
  )
  .map((e) => {
    const p = e as unknown as {
      id: string;
      name: string;
      email: string;
      warehouse: { name: string } | null;
    };
    const c = counts[p.id] ?? {
      total: 0,
      active: 0,
      waiting: 0,
      completed: 0,
      closed: 0,
      cancelled: 0,
    };
    const r = ratingSums[p.id];
    return {
      engineer_id: p.id,
      engineer_name: p.name,
      email: p.email,
      warehouse_name: p.warehouse?.name ?? null,
      total: c.total,
      active: c.active,
      waiting: c.waiting,
      completed: c.completed,
      closed: c.closed,
      cancelled: c.cancelled,
      avg_rating: r ? Math.round((r.total / r.count) * 10) / 10 : null,
    };
  });
}

// -------- export helpers --------

function downloadBlob(content: BlobPart, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function formatValue(value: unknown): unknown {
  if (value === null || value === undefined) {
    return "-";
  }

  if (typeof value !== "string") {
    return value;
  }

  // Match ISO timestamps like:
  // 2026-08-05T08:09:37.896613+00:00
  const isoRegex = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/;

  if (!isoRegex.test(value)) {
    return value;
  }

  const date = new Date(value);

  if (isNaN(date.getTime())) {
    return value;
  }

  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

function formatRows(rows: Record<string, unknown>[]) {
  return rows.map((row) => {
    const formatted: Record<string, unknown> = {};

    Object.entries(row).forEach(([key, value]) => {
      formatted[key] = formatValue(value);
    });

    return formatted;
  });
}

function escapeCsv(value: string): string {
  if (value == null) return "";
  const needsQuotes = /[",\n]/.test(value);
  const escaped = value.replace(/"/g, '""');
  return needsQuotes ? `"${escaped}"` : escaped;
}

export function exportRowsToCsv(
  rows: Record<string, unknown>[],
  filename: string,
) {
  if (rows.length === 0) {
    downloadBlob("No data\n", filename, "text/csv;charset=utf-8;");
    return;
  }
  const headers = Object.keys(rows[0]);
  const lines = [headers.join(",")];
  for (const row of rows) {
    lines.push(headers.map((h) => escapeCsv(String(row[h] ?? ""))).join(","));
  }
  downloadBlob(lines.join("\n"), filename, "text/csv;charset=utf-8;");
}

export function exportRowsToExcel(
  rows: Record<string, unknown>[],
  filename: string,
) {
  if (rows.length === 0) {
    return;
  }

  const formattedRows = formatRows(rows);

  const worksheet = XLSX.utils.json_to_sheet(formattedRows);

  const workbook = XLSX.utils.book_new();

  XLSX.utils.book_append_sheet(workbook, worksheet, "Report");

  const excelBuffer = XLSX.write(workbook, {
    bookType: "xlsx",
    type: "array",
  });

  const file = new Blob([excelBuffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  saveAs(file, filename);
}

export function exportRowsToPdf(
  rows: Record<string, unknown>[],
  filename: string,
  title: string,
) {
  if (rows.length === 0) return;

  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });

  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.setTextColor(0, 90, 70);
  doc.text("INTERO PACTEC PVT. LTD.", 14, 15);

  doc.setFontSize(14);
  doc.setTextColor(0, 0, 0);
  doc.text(title.toUpperCase(), 14, 24);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);

  doc.text(`Generated On : ${new Date().toLocaleString("en-GB")}`, 14, 31);

  doc.text(`Total Records : ${rows.length}`, 230, 31);

  doc.setDrawColor(180);
  doc.line(14, 35, 285, 35);

  const formattedRows = formatRows(rows);
  if (formattedRows.length === 0) {
    toast("No data available to export.", "error");
    return;
  }
  const headers = [Object.keys(formattedRows[0]).map((h) => labels[h] ?? h)];

  const body = formattedRows.map((row) =>
    Object.values(row).map((v) => String(v ?? "")),
  );

  autoTable(doc, {
    head: headers,
    body,
    startY: 40,
    styles: {
      fontSize: 8,
      lineColor: [220, 220, 220],
      lineWidth: 0.1,
      halign: "center",
      valign: "middle",
      cellPadding: 2,
    },
    headStyles: {
      fillColor: [0, 121, 107],
      textColor: 255,
      fontStyle: "bold",
      fontSize: 8,
      halign: "center",
      valign: "middle",
    },
    alternateRowStyles: {
      fillColor: [245, 245, 245],
    },
    margin: {
      top: 35,
      left: 10,
      right: 10,
    },
  });

  doc.save(filename);
}