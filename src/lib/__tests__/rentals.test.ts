import { describe, it, expect, vi, beforeEach } from "vitest";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  validateRentalForm,
  calculateTotalCost,
  buildRentalInsertData,
  computeRentalSummary,
  generateRentalCSV,
  fetchRentals,
  fetchRentalSummary,
  createRental,
  updateRental,
  deleteRental,
  fetchProfiles,
  fetchRentalCategories,
} from "@/lib/rentals";
import type { RentalFormData } from "@/lib/rentals";

// ─── Pure Function Tests ─────────────────────────────────────────────────────

describe("validateRentalForm", () => {
  const validForm: RentalFormData = {
    storeName: "ABC Rentals",
    itemName: "Projector",
    category: "Electronics",
    quantity: "2",
    rentalCost: "50",
    purpose: "Event setup",
    rentedBy: "user-123",
    rentalDate: "2026-07-10",
    returnDate: "",
    rentalDurationDays: "1",
    status: "rented",
    notes: "",
  };

  it("returns empty errors for valid form data", () => {
    const errors = validateRentalForm(validForm);
    expect(errors).toEqual({});
  });

  it("requires store name", () => {
    const errors = validateRentalForm({ ...validForm, storeName: "" });
    expect(errors.storeName).toBe("Store name is required");
  });

  it("requires store name (whitespace only)", () => {
    const errors = validateRentalForm({ ...validForm, storeName: "   " });
    expect(errors.storeName).toBe("Store name is required");
  });

  it("requires item name", () => {
    const errors = validateRentalForm({ ...validForm, itemName: "" });
    expect(errors.itemName).toBe("Item name is required");
  });

  it("requires category", () => {
    const errors = validateRentalForm({ ...validForm, category: "" });
    expect(errors.category).toBe("Category is required");
  });

  it("requires category (whitespace only)", () => {
    const errors = validateRentalForm({ ...validForm, category: "   " });
    expect(errors.category).toBe("Category is required");
  });

  it("requires quantity", () => {
    const errors = validateRentalForm({ ...validForm, quantity: "" });
    expect(errors.quantity).toBe("Quantity is required");
  });

  it("rejects zero quantity", () => {
    const errors = validateRentalForm({ ...validForm, quantity: "0" });
    expect(errors.quantity).toBe("Enter a valid positive number");
  });

  it("rejects negative quantity", () => {
    const errors = validateRentalForm({ ...validForm, quantity: "-5" });
    expect(errors.quantity).toBe("Enter a valid positive number");
  });

  it("rejects non-numeric quantity", () => {
    const errors = validateRentalForm({ ...validForm, quantity: "abc" });
    expect(errors.quantity).toBe("Enter a valid positive number");
  });

  it("accepts decimal quantity", () => {
    const errors = validateRentalForm({ ...validForm, quantity: "2.5" });
    expect(errors.quantity).toBeUndefined();
  });

  it("requires rental cost", () => {
    const errors = validateRentalForm({ ...validForm, rentalCost: "" });
    expect(errors.rentalCost).toBe("Rental cost is required");
  });

  it("rejects negative rental cost", () => {
    const errors = validateRentalForm({ ...validForm, rentalCost: "-10" });
    expect(errors.rentalCost).toBe("Enter a valid non-negative number");
  });

  it("accepts zero rental cost", () => {
    const errors = validateRentalForm({ ...validForm, rentalCost: "0" });
    expect(errors.rentalCost).toBeUndefined();
  });

  it("requires purpose", () => {
    const errors = validateRentalForm({ ...validForm, purpose: "" });
    expect(errors.purpose).toBe("Purpose is required");
  });

  it("requires rented by", () => {
    const errors = validateRentalForm({ ...validForm, rentedBy: "" });
    expect(errors.rentedBy).toBe("Please select who rented it");
  });

  it("returns all errors when multiple fields are invalid", () => {
    const errors = validateRentalForm({
      storeName: "",
      itemName: "",
      category: "",
      quantity: "",
      rentalCost: "",
      purpose: "",
      rentedBy: "",
      rentalDate: "",
      returnDate: "",
      rentalDurationDays: "1",
      status: "rented",
      notes: "",
    });
    expect(Object.keys(errors).length).toBe(7);
    expect(errors.storeName).toBeDefined();
    expect(errors.itemName).toBeDefined();
    expect(errors.category).toBeDefined();
    expect(errors.quantity).toBeDefined();
    expect(errors.rentalCost).toBeDefined();
    expect(errors.purpose).toBeDefined();
    expect(errors.rentedBy).toBeDefined();
  });
});

describe("calculateTotalCost", () => {
  it("calculates total for positive values", () => {
    expect(calculateTotalCost(2, 50)).toBe(100);
  });

  it("handles decimal values", () => {
    expect(calculateTotalCost(2.5, 10.5)).toBe(26.25);
  });

  it("returns zero when quantity is zero", () => {
    expect(calculateTotalCost(0, 50)).toBe(0);
  });

  it("returns zero when cost is zero", () => {
    expect(calculateTotalCost(5, 0)).toBe(0);
  });

  it("handles large numbers", () => {
    expect(calculateTotalCost(1000, 100)).toBe(100000);
  });
});

describe("buildRentalInsertData", () => {
  const formData: RentalFormData = {
    storeName: "  ABC Rentals  ",
    itemName: "Projector",
    category: "  Electronics  ",
    quantity: "3",
    rentalCost: "25.50",
    purpose: "Conference",
    rentedBy: "user-123",
    rentalDate: "2026-07-10",
    returnDate: "",
    rentalDurationDays: "3",
    status: "rented",
    notes: "Handle with care",
  };

  it("builds insert data with trimmed strings", () => {
    const data = buildRentalInsertData(formData);
    expect(data.store_name).toBe("ABC Rentals");
    expect(data.item_name).toBe("Projector");
    expect(data.category).toBe("Electronics");
  });

  it("computes total_cost correctly", () => {
    const data = buildRentalInsertData(formData);
    expect(data.total_cost).toBe(76.5);
  });

  it("sets return_date to null when status is rented", () => {
    const data = buildRentalInsertData({ ...formData, status: "rented" });
    expect(data.return_date).toBeNull();
  });

  it("sets return_date when status is returned", () => {
    const data = buildRentalInsertData({
      ...formData,
      status: "returned",
      returnDate: "2026-07-15",
    });
    expect(data.return_date).toBe("2026-07-15");
  });

  it("uses rental_date as fallback return_date when returned but no return date", () => {
    const data = buildRentalInsertData({
      ...formData,
      status: "returned",
      returnDate: "",
    });
    expect(data.return_date).toBe("2026-07-10");
  });

  it("parses numeric fields correctly", () => {
    const data = buildRentalInsertData(formData);
    expect(data.quantity).toBe(3);
    expect(data.rental_cost).toBe(25.5);
    expect(data.total_cost).toBe(76.5);
  });
});

describe("computeRentalSummary", () => {
  it("computes summary correctly for mixed data", () => {
    const items = [
      { total_cost: 100, status: "rented" },
      { total_cost: 200, status: "returned" },
      { total_cost: 50, status: "rented" },
    ];

    const summary = computeRentalSummary(items);
    expect(summary.totalRented).toBe(2);
    expect(summary.totalReturned).toBe(1);
    expect(summary.totalCost).toBe(350);
    expect(summary.activeRentals).toBe(2);
  });

  it("handles empty data", () => {
    const summary = computeRentalSummary([]);
    expect(summary.totalRented).toBe(0);
    expect(summary.totalReturned).toBe(0);
    expect(summary.totalCost).toBe(0);
    expect(summary.activeRentals).toBe(0);
  });

  it("handles all rented", () => {
    const items = [
      { total_cost: 100, status: "rented" },
      { total_cost: 50, status: "rented" },
    ];
    const summary = computeRentalSummary(items);
    expect(summary.totalRented).toBe(2);
    expect(summary.totalReturned).toBe(0);
  });

  it("handles all returned", () => {
    const items = [
      { total_cost: 100, status: "returned" },
      { total_cost: 50, status: "returned" },
    ];
    const summary = computeRentalSummary(items);
    expect(summary.totalRented).toBe(0);
    expect(summary.totalReturned).toBe(2);
  });
});

describe("generateRentalCSV", () => {
  const rentalData = [
    {
      item_name: 'Projector "Pro"',
      store_name: "ABC Rentals",
      category: "Electronics",
      renter: { full_name: "John Doe" },
      rental_date: "2026-07-10",
      return_date: null,
      quantity: 2,
      rental_cost: 50,
      total_cost: 100,
      status: "rented",
      purpose: "Conference",
      notes: "",
    },
    {
      item_name: "Tent",
      store_name: "XYZ Supplies",
      category: "Camping",
      renter: { full_name: "Jane Smith" },
      rental_date: "2026-07-08",
      return_date: "2026-07-12",
      quantity: 1,
      rental_cost: 75,
      total_cost: 75,
      status: "returned",
      purpose: "Camping event",
      notes: 'Handle with "care"',
    },
  ];

  it("generates CSV content with BOM", () => {
    const result = generateRentalCSV(rentalData);
    expect(result.csvContent.startsWith("\uFEFF")).toBe(true);
  });

  it("includes headers in CSV", () => {
    const result = generateRentalCSV(rentalData);
    expect(result.csvContent).toContain("Item");
    expect(result.csvContent).toContain("Store");
    expect(result.csvContent).toContain("Category");
    expect(result.csvContent).toContain("Rented By");
    expect(result.csvContent).toContain("Total Cost");
  });

  it("escapes double quotes in CSV values", () => {
    const result = generateRentalCSV(rentalData);
    expect(result.csvContent).toContain('"Projector ""Pro"""');
    expect(result.csvContent).toContain('"Handle with ""care"""');
  });

  it("includes summary rows at the end", () => {
    const result = generateRentalCSV(rentalData);
    expect(result.csvContent).toContain("Total Rentals");
    expect(result.csvContent).toContain("Active (Rented)");
    expect(result.csvContent).toContain("Returned");
    expect(result.csvContent).toContain("Total Cost");
    expect(result.csvContent).toContain('"2"');
  });

  it("generates filename with current date", () => {
    const result = generateRentalCSV(rentalData);
    const today = new Date().toISOString().split("T")[0];
    expect(result.filename).toBe(`material-rentals-${today}.csv`);
  });

  it("handles empty data", () => {
    const result = generateRentalCSV([]);
    expect(result.csvContent).toContain('"0"');
    expect(result.csvContent).toContain("Total Rentals");
  });

  it("handles null renter name and notes", () => {
    const data = [
      {
        item_name: "Item",
        store_name: "Store",
        category: "",
        renter: undefined,
        rental_date: "2026-07-10",
        return_date: null,
        quantity: 1,
        rental_cost: 10,
        total_cost: 10,
        status: "rented",
        purpose: "Test",
      notes: undefined,
    },
  ];
  const result = generateRentalCSV(data);
    expect(result.csvContent).toContain(",,");
  });
});

// ─── Supabase Mock ───────────────────────────────────────────────────────────

/**
 * Creates a mock Supabase client with fluent chaining and thenable support.
 *
 * All query-building methods (from, select, order, eq, or, range, etc.)
 * return the chain itself for fluent API support.
 *
 * The chain object has then/catch/finally so `await chain` works, resolving
 * with the defaultResolve value (or custom if provided).
 *
 * For tests that need different response data, override `chain.then`:
 *
 *   const p = Promise.resolve({ data: myData, count: 5, error: null });
 *   chain.then = p.then.bind(p);
 */
function createMockSupabase() {
  const defaultResolve = { data: [], count: 0, error: null };
  const promise = Promise.resolve(defaultResolve);

  // Each chain method returns `chain` itself (for method chaining).
  // This is a regular function so `this` = caller context, but since we
  // return a reference to the outer `chain` variable, chaining works.
  const chain: Record<string, any> = {};

  const returnChain = () => chain;

  chain.from = vi.fn(returnChain);
  chain.select = vi.fn(returnChain);
  chain.insert = vi.fn(() => promise);
  chain.update = vi.fn(returnChain);
  chain.delete = vi.fn(returnChain);
  chain.eq = vi.fn(returnChain);
  chain.or = vi.fn(returnChain);
  chain.order = vi.fn(returnChain);
  chain.range = vi.fn(returnChain);
  chain.gte = vi.fn(returnChain);
  chain.lte = vi.fn(returnChain);
  chain.then = promise.then.bind(promise);
  chain.catch = promise.catch.bind(promise);
  chain.finally = promise.finally.bind(promise);

  return chain as unknown as SupabaseClient;
}

/**
 * Override the chain's then/catch/finally to resolve with custom data.
 */
function setChainResolve(chain: any, resolveValue: any) {
  const p = Promise.resolve(resolveValue);
  chain.then = p.then.bind(p);
  chain.catch = p.catch.bind(p);
  chain.finally = p.finally.bind(p);
}

// ─── Database Operation Tests ────────────────────────────────────────────────

describe("fetchRentals", () => {
  let mockSupabase: SupabaseClient;
  const mockRentals = [
    { id: "1", item_name: "Projector", store_name: "ABC", status: "rented" },
    { id: "2", item_name: "Tent", store_name: "XYZ", status: "returned" },
  ];

  beforeEach(() => {
    mockSupabase = createMockSupabase();
  });

  it("fetches rentals with default params", async () => {
    const chain = mockSupabase as any;
    setChainResolve(chain, { data: mockRentals, count: 2, error: null });

    const result = await fetchRentals(mockSupabase, {
      currentPage: 1,
      search: "",
      statusFilter: "all",
      categoryFilter: "all",
      sortOrder: "newest",
      pageSize: 10,
    });

    expect(chain.from).toHaveBeenCalledWith("material_rentals");
    expect(chain.select).toHaveBeenCalledWith(
      "*, renter:profiles!material_rentals_rented_by_fkey(*)",
      { count: "exact" }
    );
    expect(chain.order).toHaveBeenCalledWith("rental_date", { ascending: false });
    expect(chain.range).toHaveBeenCalledWith(0, 9);
    expect(result.data).toEqual(mockRentals);
    expect(result.totalCount).toBe(2);
  });

  it("applies status filter when not 'all'", async () => {
    const chain = mockSupabase as any;
    setChainResolve(chain, { data: mockRentals, count: 2, error: null });

    await fetchRentals(mockSupabase, {
      currentPage: 1,
      search: "",
      statusFilter: "rented",
      categoryFilter: "all",
      sortOrder: "newest",
      pageSize: 10,
    });

    expect(chain.eq).toHaveBeenCalledWith("status", "rented");
  });

  it("applies search term when provided", async () => {
    const chain = mockSupabase as any;
    setChainResolve(chain, { data: mockRentals, count: 2, error: null });

    await fetchRentals(mockSupabase, {
      currentPage: 1,
      search: "projector",
      statusFilter: "all",
      categoryFilter: "all",
      sortOrder: "newest",
      pageSize: 10,
    });

    expect(chain.or).toHaveBeenCalledWith(
      "item_name.ilike.%projector%,store_name.ilike.%projector%,purpose.ilike.%projector%,category.ilike.%projector%"
    );
  });

  it("applies category filter", async () => {
    const chain = mockSupabase as any;
    setChainResolve(chain, { data: mockRentals, count: 2, error: null });

    await fetchRentals(mockSupabase, {
      currentPage: 1,
      search: "",
      statusFilter: "all",
      categoryFilter: "Electronics",
      sortOrder: "newest",
      pageSize: 10,
    });

    expect(chain.eq).toHaveBeenCalledWith("category", "Electronics");
  });

  it("applies both status filter and search together", async () => {
    const chain = mockSupabase as any;
    setChainResolve(chain, { data: [], count: 0, error: null });

    await fetchRentals(mockSupabase, {
      currentPage: 1,
      search: "tent",
      statusFilter: "returned",
      categoryFilter: "all",
      sortOrder: "newest",
      pageSize: 10,
    });

    expect(chain.eq).toHaveBeenCalledWith("status", "returned");
    expect(chain.or).toHaveBeenCalledWith(
      "item_name.ilike.%tent%,store_name.ilike.%tent%,purpose.ilike.%tent%,category.ilike.%tent%"
    );
  });

  it("throws on error", async () => {
    const chain = mockSupabase as any;
    setChainResolve(chain, { data: null, count: null, error: new Error("DB error") });

    await expect(
      fetchRentals(mockSupabase, {
        currentPage: 1,
        search: "",
        statusFilter: "all",
        categoryFilter: "all",
        sortOrder: "newest",
        pageSize: 10,
      })
    ).rejects.toThrow("DB error");
  });

  it("computes range correctly for page 3", async () => {
    const chain = mockSupabase as any;
    setChainResolve(chain, { data: [], count: 0, error: null });

    await fetchRentals(mockSupabase, {
      currentPage: 3,
      search: "",
      statusFilter: "all",
      categoryFilter: "all",
      sortOrder: "oldest",
      pageSize: 10,
    });

    expect(chain.range).toHaveBeenCalledWith(20, 29);
    expect(chain.order).toHaveBeenCalledWith("rental_date", { ascending: true });
  });

  it("sorts newest first when sortOrder is newest", async () => {
    const chain = mockSupabase as any;
    setChainResolve(chain, { data: [], count: 0, error: null });

    await fetchRentals(mockSupabase, {
      currentPage: 1,
      search: "",
      statusFilter: "all",
      categoryFilter: "all",
      sortOrder: "newest",
      pageSize: 10,
    });

    expect(chain.order).toHaveBeenCalledWith("rental_date", { ascending: false });
  });
});

describe("fetchRentalSummary", () => {
  let mockSupabase: SupabaseClient;

  beforeEach(() => {
    mockSupabase = createMockSupabase();
  });

  it("fetches and computes summary", async () => {
    const chain = mockSupabase as any;
    // fetchRentalSummary chains: from -> select
    // Since select is the terminal call, override its return to be a Promise
    chain.select.mockResolvedValue({
      data: [
        { total_cost: 100, status: "rented" },
        { total_cost: 200, status: "returned" },
        { total_cost: 50, status: "rented" },
      ],
      error: null,
    });

    const summary = await fetchRentalSummary(mockSupabase, "all");
    expect(summary.totalRented).toBe(2);
    expect(summary.totalReturned).toBe(1);
    expect(summary.totalCost).toBe(350);
  });

  it("applies status filter", async () => {
    const chain = mockSupabase as any;
    chain.select.mockReturnValue(chain);
    // After .eq(), chain is returned. Then await chain -> use setChainResolve
    setChainResolve(chain, {
      data: [{ total_cost: 100, status: "rented" }],
      error: null,
    });

    await fetchRentalSummary(mockSupabase, "rented");
    expect(chain.eq).toHaveBeenCalledWith("status", "rented");
  });

  it("throws on error", async () => {
    const chain = mockSupabase as any;
    chain.select.mockResolvedValue({ data: null, error: new Error("DB error") });

    await expect(fetchRentalSummary(mockSupabase, "all")).rejects.toThrow("DB error");
  });

  it("handles empty data", async () => {
    const chain = mockSupabase as any;
    chain.select.mockResolvedValue({ data: [], error: null });

    const summary = await fetchRentalSummary(mockSupabase, "all");
    expect(summary.totalRented).toBe(0);
    expect(summary.totalReturned).toBe(0);
    expect(summary.totalCost).toBe(0);
  });
});

describe("createRental", () => {
  let mockSupabase: SupabaseClient;

  beforeEach(() => {
    mockSupabase = createMockSupabase();
  });

  it("inserts rental data correctly", async () => {
    const chain = mockSupabase as any;
    // insert returns a promise with { error: null } by default from createMockSupabase
    // Override it with mockResolvedValue to be explicit
    chain.insert.mockResolvedValue({ error: null });

    const formData: RentalFormData = {
      storeName: "ABC Rentals",
      itemName: "Projector",
      category: "Electronics",
      quantity: "2",
      rentalCost: "50",
      purpose: "Event",
      rentedBy: "user-123",
      rentalDate: "2026-07-10",
      returnDate: "",
      rentalDurationDays: "1",
      status: "rented",
      notes: "",
    };

    await createRental(mockSupabase, formData);

    expect(chain.from).toHaveBeenCalledWith("material_rentals");
    expect(chain.insert).toHaveBeenCalledWith({
      store_name: "ABC Rentals",
      item_name: "Projector",
      category: "Electronics",
      quantity: 2,
      rental_cost: 50,
      total_cost: 100,
      purpose: "Event",
      rented_by: "user-123",
      rental_date: "2026-07-10",
      rental_duration_days: 1,
      return_date: null,
      status: "rented",
      notes: "",
    });
  });

  it("throws on error", async () => {
    const chain = mockSupabase as any;
    chain.insert.mockResolvedValue({ error: new Error("Insert failed") });

    const formData: RentalFormData = {
      storeName: "Test",
      itemName: "Item",
      category: "Tools",
      quantity: "1",
      rentalCost: "10",
      purpose: "Test",
      rentedBy: "user-1",
      rentalDate: "2026-07-10",
      returnDate: "",
      rentalDurationDays: "1",
      status: "rented",
      notes: "",
    };

    await expect(createRental(mockSupabase, formData)).rejects.toThrow("Insert failed");
  });
});

describe("updateRental", () => {
  let mockSupabase: SupabaseClient;

  beforeEach(() => {
    mockSupabase = createMockSupabase();
  });

  it("updates rental with correct id and data", async () => {
    const chain = mockSupabase as any;
    // update returns chain, eq returns chain (via mockReturnThis/returnChain)
    setChainResolve(chain, { error: null });

    const formData: RentalFormData = {
      storeName: "Updated Store",
      itemName: "Updated Item",
      category: "Furniture",
      quantity: "5",
      rentalCost: "20",
      purpose: "Updated purpose",
      rentedBy: "user-123",
      rentalDate: "2026-07-10",
      returnDate: "2026-07-15",
      rentalDurationDays: "5",
      status: "returned",
      notes: "Updated notes",
    };

    await updateRental(mockSupabase, "rental-1", formData);

    expect(chain.from).toHaveBeenCalledWith("material_rentals");
    expect(chain.update).toHaveBeenCalled();
    expect(chain.eq).toHaveBeenCalledWith("id", "rental-1");
  });

  it("throws on error", async () => {
    const chain = mockSupabase as any;
    setChainResolve(chain, { error: new Error("Update failed") });

    const formData: RentalFormData = {
      storeName: "Test",
      itemName: "Item",
      category: "Tools",
      quantity: "1",
      rentalCost: "10",
      purpose: "Test",
      rentedBy: "user-1",
      rentalDate: "2026-07-10",
      returnDate: "",
      rentalDurationDays: "1",
      status: "rented",
      notes: "",
    };

    await expect(updateRental(mockSupabase, "rental-1", formData)).rejects.toThrow("Update failed");
  });
});

describe("deleteRental", () => {
  let mockSupabase: SupabaseClient;

  beforeEach(() => {
    mockSupabase = createMockSupabase();
  });

  it("deletes rental by id", async () => {
    const chain = mockSupabase as any;
    setChainResolve(chain, { error: null });

    await deleteRental(mockSupabase, "rental-1");

    expect(chain.from).toHaveBeenCalledWith("material_rentals");
    expect(chain.delete).toHaveBeenCalled();
    expect(chain.eq).toHaveBeenCalledWith("id", "rental-1");
  });

  it("throws on error", async () => {
    const chain = mockSupabase as any;
    setChainResolve(chain, { error: new Error("Delete failed") });

    await expect(deleteRental(mockSupabase, "rental-1")).rejects.toThrow("Delete failed");
  });
});

describe("fetchProfiles", () => {
  let mockSupabase: SupabaseClient;

  beforeEach(() => {
    mockSupabase = createMockSupabase();
  });

  it("fetches profiles ordered by full_name", async () => {
    const mockProfiles = [
      { id: "1", full_name: "Alice", email: "alice@test.com" },
      { id: "2", full_name: "Bob", email: "bob@test.com" },
    ];
    const chain = mockSupabase as any;
    chain.select.mockReturnValue(chain);
    chain.order.mockResolvedValue({ data: mockProfiles, error: null });

    const result = await fetchProfiles(mockSupabase);

    expect(chain.from).toHaveBeenCalledWith("profiles");
    expect(chain.select).toHaveBeenCalledWith("*");
    expect(chain.order).toHaveBeenCalledWith("full_name");
    expect(result).toEqual(mockProfiles);
  });

  it("throws on error", async () => {
    const chain = mockSupabase as any;
    chain.select.mockReturnValue(chain);
    chain.order.mockResolvedValue({ data: null, error: new Error("DB error") });

    await expect(fetchProfiles(mockSupabase)).rejects.toThrow("DB error");
  });

  it("returns empty array when data is null", async () => {
    const chain = mockSupabase as any;
    chain.select.mockReturnValue(chain);
    chain.order.mockResolvedValue({ data: null, error: null });

    const result = await fetchProfiles(mockSupabase);
    expect(result).toEqual([]);
  });
});

describe("fetchRentalCategories", () => {
  let mockSupabase: SupabaseClient;

  beforeEach(() => {
    mockSupabase = createMockSupabase();
  });

  it("fetches unique sorted categories", async () => {
    const chain = mockSupabase as any;
    chain.select.mockReturnValue(chain);
    chain.order.mockResolvedValue({
      data: [
        { category: "Electronics" },
        { category: "Camping" },
        { category: "Electronics" },
        { category: "" },
        { category: "Furniture" },
      ],
      error: null,
    });

    const result = await fetchRentalCategories(mockSupabase);
    // Should be sorted and unique, empty strings filtered out
    expect(result).toEqual(["Camping", "Electronics", "Furniture"]);
  });

  it("handles empty result", async () => {
    const chain = mockSupabase as any;
    chain.select.mockReturnValue(chain);
    chain.order.mockResolvedValue({ data: [], error: null });

    const result = await fetchRentalCategories(mockSupabase);
    expect(result).toEqual([]);
  });

  it("throws on error", async () => {
    const chain = mockSupabase as any;
    chain.select.mockReturnValue(chain);
    chain.order.mockResolvedValue({ data: null, error: new Error("DB error") });

    await expect(fetchRentalCategories(mockSupabase)).rejects.toThrow("DB error");
  });
});
