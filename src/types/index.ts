export type Role = "super_admin" | "admin" | "engineer" | "customer";
export type UserStatus = "active" | "inactive";
export type WarehouseStatus = "active" | "inactive";
export type TicketStatus =
  | "pending"
  | "active"
  | "intermediate"
  | "waiting"
  | "completed"
  | "closed"
  | "cancelled";
export type Priority = "low" | "medium" | "high";
export type TransferStatus = "pending" | "approved" | "rejected";

export const ROLE_LABELS: Record<Role, string> = {
  super_admin: "Super Admin",
  admin: "Service Administrator",
  engineer: "Service Engineer",
  customer: "Customer",
};
export interface Warranty {
  id: string;
  product_id: string;
  customer_id: string;
  warranty_months: number | null;
  start_date: string | null;
  end_date: string | null;
}
export interface Warehouse {
  id: string;
  name: string;
  code: string;
  address: string;
  city: string;
  state: string;
  country: string;
  phone: string;
  email: string;
  status: WarehouseStatus;
  is_deleted: boolean;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
  created_by: string | null;
}

export interface Profile {
  id: string;
  name: string;
  username: string;
  email: string | null;
  mobile: string | null;
  role: Role;
  designation: string | null;
  status: UserStatus;
  warehouse_id: string | null;
  warehouse?: Pick<Warehouse, "id" | "name" | "code"> | null;
  updated_at: string;
  created_by: string | null;
  is_deleted: boolean;
  deleted_at: string | null;
  created_at: string;
}

export interface Customer {
  id: string;
  customer_code: string;
  customer_name: string;
  mobile: string;
  email: string | null;
  state: string | null;
  district: string | null;
  address: string | null;
  zone: string | null;
  warehouse_id: string | null;
  warehouse?: Pick<Warehouse, "id" | "name" | "code"> | null;
  auth_user_id: string | null;
  updated_at: string;
  created_by: string | null;
  is_deleted: boolean;
  deleted_at: string | null;
  created_at: string;
}

export interface ProfileCust {
  id: string;
  auth_user_id: string | null;
  customer_id: string | null;
  customer_name: string;
  username: string;
  mobile: string;
  email: string;
  status: UserStatus;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  product_code: string;
  customer_id: string;
  product_name: string;
  brand: string | null;
  model: string | null;
  warranty?: Warranty | null;
  category_id: string | null;
  brand_id: string | null;
  model_id: string | null;
  serial_number: string | null;
  warranty_period: number | null;
  purchase_date: string | null;
  installation_date: string | null;
  installation_status: "pending" | "completed";
  warranty_extended_at: string | null;
  warranty_extended_months: number | null;
  warranty_extended_reason: string | null;
  warehouse_id: string | null;
  warehouse?: Pick<Warehouse, "id" | "name" | "code"> | null;
  updated_at: string;
  created_by: string | null;
  is_deleted: boolean;
  deleted_at: string | null;
  created_at: string;
}

export interface ProductCategory {
  id: string;
  name: string;
  status: UserStatus;
  created_at: string;
  updated_at: string;
}

export interface ProductBrand {
  id: string;
  category_id: string;
  name: string;
  status: UserStatus;
  created_at: string;
  updated_at: string;
}

export interface ProductModel {
  id: string;
  brand_id: string;
  name: string;
  status: UserStatus;
  created_at: string;
  updated_at: string;
}
export interface Ticket {
  id: string;
  ticket_code: string;
  customer_id: string;
  zone: string | null;
  product_id: string;
  engineer_id: string | null;
  complaint: string;
  category: string | null;
  priority: Priority;
  status: TicketStatus;
  preferred_visit_date: string | null;
  warehouse_id: string | null;
  warehouse?: Pick<Warehouse, "id" | "name" | "code"> | null;
  created_date: string;
  updated_date: string;
  assigned_at: string | null;
  assigned_by: string | null;
  otp: string | null;
  otp_verified: boolean;
  completion_date: string | null;
  closed_by: string | null;
  created_by: string | null;
  is_deleted: boolean;
  deleted_at: string | null;
  waiting_reasons?: string | null;
  waiting_status?: string | null;
  payment_status?: "paid" | "not_paid" | null;
  amc_status?: "yes" | "no" | null;
  amount_paid?: number | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancellation_reason: string | null;
}

export interface TicketHistory {
  id: string;
  ticket_id: string;
  status: TicketStatus | null;
  comments: string | null;
  image_urls: string[];
  updated_by: string | null;
  updated_by_profile?: Pick<Profile, "id" | "name" | "role"> | null;
  updated_date: string;
  waiting_reasons?: string[] | null;
  payment_status?: "paid" | "not_paid" | null;
  amount_paid?: number | null;
}

export interface TransferRequest {
  id: string;
  ticket_id: string;
  from_engineer: string;
  to_engineer: string | null;
  reason: string;
  status: TransferStatus;
  request_date: string;
  decided_at: string | null;
  decided_by: string | null;
  warehouse_id: string | null;
  created_by: string | null;
  updated_at: string;
}

export interface TicketFeedback {
  id: string;
  ticket_id: string;
  customer_id: string;
  warehouse_id: string | null;
  rating: number;
  comments: string;
  created_at: string;
  updated_at: string;
  created_by: string | null;
}

export interface AuditLog {
  id: string;
  actor_id: string | null;
  actor?: Pick<Profile, "id" | "name" | "role"> | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  warehouse_id: string | null;
  warehouse?: Pick<Warehouse, "id" | "name" | "code"> | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

// Joined/expanded shapes for convenience in the UI.
export interface TicketWithRelations extends Ticket {
  customer?: Pick<
    Customer,
    "id" | "customer_name" | "mobile" | "email" | "address" | "warehouse_id"
  > & Partial<Pick<Customer, "state" | "district">>;
  product?: Pick<
    Product,
    "id" | "product_name" | "brand" | "model" | "serial_number"
  >;
  engineer?: Pick<Profile, "id" | "name" | "designation" | "mobile">;
  feedback?: TicketFeedback | null;
  waiting_reasons?: string | null;
  payment_status?: "paid" | "not_paid" | null;
  amount_paid?: number | null;
}

export interface TransferRequestWithRelations extends TransferRequest {
  ticket?: Pick<Ticket, "id" | "ticket_code" | "complaint">;
  from_engineer_profile?: Pick<Profile, "id" | "name">;
  to_engineer_profile?: Pick<Profile, "id" | "name">;
  decided_by_profile?: Pick<Profile, "id" | "name" | "role"> | null;
  warehouse?: Pick<Warehouse, "id" | "name" | "code"> | null;
}

export interface CustomerWithProducts extends Customer {
  products: Product[];
}
