import * as XLSX from "xlsx";
import { saveAs } from "file-saver";
import type { TicketWithRelations } from "@/types";

const WAITING_REASON_LABELS: Record<string, string> = {
  customer_approval: "Customer Approval",
  intero_office: "INTERO OFFICE",
  waiting_for_spares: "Waiting for Spares",
};

const WAITING_STATUS_LABELS: Record<string, string> = {
  ready_to_dispatch: "Ready to dispatch",
  spares_ready: "Spares ready",
  customer_approved: "Customer approved",
};

const cap = (s?: string | null) =>
  s ? s.charAt(0).toUpperCase() + s.slice(1) : "";

const dt = (v?: string | null) => {
  if (!v) return "";
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-IN");
};

export function exportTicketsToExcel(
  tickets: TicketWithRelations[],
  options?: {
    filenamePrefix?: string;
    getWarehouseName?: (id: string | null) => string;
  },
) {
  if (tickets.length === 0) return;

  const rows = tickets.map((t) => {
    const row: Record<string, string | number> = {
      "Ticket ID": t.ticket_code,
      "Created Date": dt(t.created_date),
      "Customer Name": t.customer?.customer_name ?? "",
      Mobile: t.customer?.mobile ?? "",
    };

    if (options?.getWarehouseName) {
      row["Branch"] = options.getWarehouseName(t.warehouse_id);
    }

    Object.assign(row, {
      Product: t.product?.product_name ?? "",
      Model: t.product?.model ?? "",
      "Serial Number": t.product?.serial_number ?? "",
      Zone: t.zone ?? "",
      Category: t.category ?? "",
      Complaint: t.complaint ?? "",
      Priority: cap(t.priority),
      Status: cap(t.status),
      "Waiting Reason": t.waiting_reasons
        ? (WAITING_REASON_LABELS[t.waiting_reasons] ?? t.waiting_reasons)
        : "",
      "Waiting Update": t.waiting_status
        ? (WAITING_STATUS_LABELS[t.waiting_status] ?? t.waiting_status)
        : "",
      "Payment Status":
        t.payment_status === "paid"
          ? "Paid"
          : t.payment_status === "not_paid"
            ? "Partial/Not Paid"
            : "",
      "Amount Paid": t.amount_paid != null ? Number(t.amount_paid) : "",
      AMC: t.amc_status === "yes" ? "Under AMC" : t.amc_status === "no" ? "AMC N/A" : "",
      Engineer: t.engineer?.name ?? "Unassigned",
      "Assigned At": dt(t.assigned_at),
      "Updated Date": dt(t.updated_date),
      "Completion Date": dt(t.completion_date),
    });

    return row;
  });

  const worksheet = XLSX.utils.json_to_sheet(rows);

  // auto column widths
  const headers = Object.keys(rows[0]);
  worksheet["!cols"] = headers.map((h) => ({
    wch: Math.min(
      40,
      Math.max(h.length, ...rows.map((r) => String(r[h] ?? "").length)) + 2,
    ),
  }));

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Tickets");

  const buffer = XLSX.write(workbook, { bookType: "xlsx", type: "array" });
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });

  const stamp = new Date().toISOString().slice(0, 10);
  saveAs(blob, `${options?.filenamePrefix ?? "tickets"}-${stamp}.xlsx`);
}