export type UserRole = "admin" | "sales-man";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  created_at: string;
}

export interface Restaurant {
  id: string;
  name: string;
  address: string | null;
  owner_id: string;
  created_at: string;
}

export interface Order {
  id: string;
  restaurant_id: string;
  sales_person_id: string;
  item_name: string;
  item_amount: number;
  item_cost_per_amount: number;
  amount: number;
  status: "paid" | "unpaid";
  purchase_type: "restaurant" | "catering";
  order_date: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  // Joined fields
  restaurant?: Restaurant;
  sales_person?: Profile;
}

export interface OrderSummary {
  totalPaid: number;
  totalUnpaid: number;
  totalOrders: number;
  paidCount: number;
  unpaidCount: number;
}

export interface MaterialRental {
  id: string;
  store_name: string;
  item_name: string;
  category: string;
  quantity: number;
  rental_cost: number;
  total_cost: number;
  purpose: string;
  rented_by: string;
  rental_duration_days: number;
  rental_date: string;
  return_date: string | null;
  status: "rented" | "returned";
  notes: string | null;
  created_at: string;
  updated_at: string;
  // Joined fields
  renter?: Profile;
}

export interface RentalCostAuditLog {
  id: string;
  rental_id: string;
  changed_by: string;
  old_rental_cost: number;
  new_rental_cost: number;
  old_total_cost: number;
  new_total_cost: number;
  changed_at: string;
  action: string;
  // Joined fields
  changer?: Profile;
}

export interface ReportFilters {
  restaurant_id?: string;
  start_date?: string;
  end_date?: string;
  period?: "daily" | "weekly" | "monthly" | "custom";
}
