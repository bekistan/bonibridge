import type { SupabaseClient } from "@supabase/supabase-js";
import type { MaterialRental, Profile } from "./types";

// ─── Form Types ──────────────────────────────────────────────────────────────

export interface RentalFormData {
  storeName: string;
  itemName: string;
  category: string;
  quantity: string;
  rentalCost: string;
  purpose: string;
  rentedBy: string;
  rentalDate: string;
  returnDate: string;
  rentalDurationDays: string;
  status: "rented" | "returned";
  notes: string;
}

export interface RentalFormErrors {
  storeName?: string;
  itemName?: string;
  category?: string;
  quantity?: string;
  rentalCost?: string;
  purpose?: string;
  rentedBy?: string;
}

export interface RentalFetchParams {
  currentPage: number;
  search: string;
  statusFilter: "all" | "rented" | "returned";
  categoryFilter: string;
  sortOrder: "newest" | "oldest";
  pageSize: number;
}

export interface RentalSummary {
  totalRented: number;
  totalReturned: number;
  totalCost: number;
  activeRentals: number;
}

export interface FetchRentalsResult {
  data: (MaterialRental & { renter?: Profile })[];
  totalCount: number;
}

// ─── Form Validation (Pure) ──────────────────────────────────────────────────

export function validateRentalForm(formData: RentalFormData): RentalFormErrors {
  const errors: RentalFormErrors = {};

  if (!formData.storeName.trim()) {
    errors.storeName = "Store name is required";
  }
  if (!formData.itemName.trim()) {
    errors.itemName = "Item name is required";
  }
  if (!formData.category.trim()) {
    errors.category = "Category is required";
  }
  if (!formData.quantity) {
    errors.quantity = "Quantity is required";
  } else if (
    isNaN(parseFloat(formData.quantity)) ||
    parseFloat(formData.quantity) <= 0
  ) {
    errors.quantity = "Enter a valid positive number";
  }
  if (!formData.rentalCost) {
    errors.rentalCost = "Rental cost is required";
  } else if (
    isNaN(parseFloat(formData.rentalCost)) ||
    parseFloat(formData.rentalCost) < 0
  ) {
    errors.rentalCost = "Enter a valid non-negative number";
  }
  if (!formData.purpose.trim()) {
    errors.purpose = "Purpose is required";
  }
  if (!formData.rentedBy) {
    errors.rentedBy = "Please select who rented it";
  }

  return errors;
}

// ─── Data Builders (Pure) ────────────────────────────────────────────────────

export function calculateTotalCost(quantity: number, rentalCost: number): number {
  return quantity * rentalCost;
}

export function buildRentalInsertData(
  formData: RentalFormData
): Record<string, unknown> {
  const quantity = parseFloat(formData.quantity);
  const rentalCost = parseFloat(formData.rentalCost);
  const totalCost = calculateTotalCost(quantity, rentalCost);

  return {
    store_name: formData.storeName.trim(),
    item_name: formData.itemName.trim(),
    category: formData.category.trim(),
    quantity,
    rental_cost: rentalCost,
    total_cost: totalCost,
    purpose: formData.purpose.trim(),
    rented_by: formData.rentedBy,
    rental_date: formData.rentalDate,
    rental_duration_days: parseInt(formData.rentalDurationDays, 10) || 1,
    return_date:
      formData.status === "returned"
        ? formData.returnDate || formData.rentalDate
        : null,
    status: formData.status,
    notes: formData.notes,
  };
}

// ─── Summary Computation (Pure) ──────────────────────────────────────────────

export function computeRentalSummary(
  items: Array<{ total_cost: number; status: string }>
): RentalSummary {
  const totalCost = items.reduce(
    (sum, item) => sum + Number(item.total_cost),
    0
  );
  const rented = items.filter((item) => item.status === "rented");
  const returned = items.filter((item) => item.status === "returned");

  return {
    totalRented: rented.length,
    totalReturned: returned.length,
    totalCost,
    activeRentals: rented.length,
  };
}

// ─── CSV Export (Pure) ───────────────────────────────────────────────────────

interface CSVExportItem {
  item_name?: string;
  store_name?: string;
  category?: string;
  renter?: { full_name?: string };
  rental_date: string;
  return_date?: string | null;
  quantity: number;
  rental_cost: number;
  total_cost: number;
  status: string;
  purpose?: string;
  notes?: string;
}

function escapeCSV(value: string | number | null | undefined): string {
  if (value == null) return "";
  const str = String(value);
  return `"${str.replace(/"/g, '""')}"`;
}

export function generateRentalCSV(
  data: CSVExportItem[]
): { csvContent: string; filename: string } {
  const headers = [
    "Item",
    "Store",
    "Category",
    "Rented By",
    "Rental Date",
    "Return Date",
    "Quantity",
    "Unit Cost",
    "Total Cost",
    "Status",
    "Purpose",
    "Notes",
  ];

  const rows = data.map((item) => [
    escapeCSV(item.item_name),
    escapeCSV(item.store_name),
    escapeCSV(item.category),
    escapeCSV(item.renter?.full_name),
    item.rental_date || "",
    item.return_date || "",
    String(Number(item.quantity)),
    String(Number(item.rental_cost)),
    String(Number(item.total_cost)),
    item.status,
    escapeCSV(item.purpose),
    escapeCSV(item.notes),
  ]);

  const totalCost = data.reduce(
    (sum, item) => sum + Number(item.total_cost),
    0
  );
  const rentedCount = data.filter((item) => item.status === "rented").length;
  const returnedCount = data.filter(
    (item) => item.status === "returned"
  ).length;

  const summaryRows = [
    [],
    ["Summary", "", "", "", "", "", "", "", "", "", "", ""],
    [`"Total Rentals"`, `"${data.length}"`, "", "", "", "", "", "", "", "", "", ""],
    [`"Active (Rented)"`, `"${rentedCount}"`, "", "", "", "", "", "", "", "", "", ""],
    [`"Returned"`, `"${returnedCount}"`, "", "", "", "", "", "", "", "", "", ""],
    [`"Total Cost"`, `"${totalCost.toFixed(2)}"`, "", "", "", "", "", "", "", "", "", ""],
  ];

  const csvContent =
    "\uFEFF" +
    [
      headers.join(","),
      ...rows.map((r) => r.join(",")),
      ...summaryRows.map((r) => r.join(",")),
    ].join("\n");

  const date = new Date().toISOString().split("T")[0];
  const filename = `material-rentals-${date}.csv`;

  return { csvContent, filename };
}

// ─── Database Operations (require Supabase client) ───────────────────────────

export async function fetchRentals(
  supabase: SupabaseClient,
  params: RentalFetchParams
): Promise<FetchRentalsResult> {
  const from = (params.currentPage - 1) * params.pageSize;
  const to = from + params.pageSize - 1;

  let query = supabase
    .from("material_rentals")
    .select("*, renter:profiles!material_rentals_rented_by_fkey(*)", {
      count: "exact",
    })
    .order("rental_date", {
      ascending: params.sortOrder === "newest" ? false : true,
    })
    .range(from, to);

  if (params.statusFilter !== "all") {
    query = query.eq("status", params.statusFilter);
  }

  if (params.categoryFilter) {
    query = query.eq("category", params.categoryFilter);
  }

  if (params.search) {
    query = query.or(
      `item_name.ilike.%${params.search}%,store_name.ilike.%${params.search}%,purpose.ilike.%${params.search}%,category.ilike.%${params.search}%`
    );
  }

  const { data, count, error } = await query;
  if (error) throw error;

  return {
    data: (data as FetchRentalsResult["data"]) || [],
    totalCount: count || 0,
  };
}

export async function fetchRentalSummary(
  supabase: SupabaseClient,
  statusFilter: "all" | "rented" | "returned"
): Promise<RentalSummary> {
  let query = supabase
    .from("material_rentals")
    .select("total_cost, status");

  if (statusFilter !== "all") {
    query = query.eq("status", statusFilter);
  }

  const { data, error } = await query;
  if (error) throw error;

  return computeRentalSummary(data || []);
}

export async function createRental(
  supabase: SupabaseClient,
  formData: RentalFormData
): Promise<void> {
  const insertData = buildRentalInsertData(formData);
  const { error } = await supabase.from("material_rentals").insert(insertData);
  if (error) throw error;
}

export async function updateRental(
  supabase: SupabaseClient,
  id: string,
  formData: RentalFormData
): Promise<void> {
  const insertData = buildRentalInsertData(formData);
  const { error } = await supabase
    .from("material_rentals")
    .update(insertData)
    .eq("id", id);
  if (error) throw error;
}

export async function deleteRental(
  supabase: SupabaseClient,
  id: string
): Promise<void> {
  const { error } = await supabase
    .from("material_rentals")
    .delete()
    .eq("id", id);
  if (error) throw error;
}

export async function fetchProfiles(
  supabase: SupabaseClient
): Promise<Profile[]> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .order("full_name");
  if (error) throw error;
  return data || [];
}

export async function fetchRentalCategories(
  supabase: SupabaseClient
): Promise<string[]> {
  const { data, error } = await supabase
    .from("material_rentals")
    .select("category")
    .order("category");
  if (error) throw error;
  // Get unique, non-empty categories
  const categories = [...new Set((data || []).map((r: any) => r.category).filter(Boolean))];
  return categories.sort();
}
