"use client";

import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { Select } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/components/ui/toast";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Building2,
  User,
  ChevronLeft,
  ChevronRight,
  DollarSign,
  TrendingUp,
  AlertTriangle,
  ShoppingCart,
  Download,
  ChevronRight as ChevronRightIcon,
  List,
  X,
} from "lucide-react";
import { useEffect, useState, useMemo } from "react";
import type { Order, Restaurant, Profile } from "@/lib/types";
import {
  startOfDay,
  endOfDay,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  format,
  addDays,
  addWeeks,
  addMonths,
} from "date-fns";

type Period = "daily" | "weekly" | "monthly" | "custom";
type DrillView = "restaurants" | "orders";

interface OrdersClientProps {
  userId: string;
  role: string;
  userName: string;
}

interface FormErrors {
  restaurant?: string;
  item?: string;
  itemAmount?: string;
  itemCostPerAmount?: string;
  salesPerson?: string;
}

export function OrdersClient({ userId, role, userName }: OrdersClientProps) {
  const [orders, setOrders] = useState<
    (Order & { restaurant?: Restaurant; sales_person?: Profile })[]
  >([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [salesPeople, setSalesPeople] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOrder, setEditingOrder] = useState<Order | null>(null);
  const [saving, setSaving] = useState(false);
  const [formErrors, setFormErrors] = useState<FormErrors>({});

  // Drill-down state
  const [view, setView] = useState<DrillView>("restaurants");
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string | null>(null);

  // Period filter state (lazily initialized from localStorage)
  const [period, setPeriod] = useState<Period>(() => {
    if (typeof window === "undefined") return "daily";
    try {
      const saved = localStorage.getItem("orders-filters");
      if (saved) return JSON.parse(saved).period || "daily";
    } catch {}
    return "daily";
  });
  const [dateAnchor, setDateAnchor] = useState<Date>(() => {
    if (typeof window === "undefined") return new Date();
    try {
      const saved = localStorage.getItem("orders-filters");
      if (saved) {
        const d = JSON.parse(saved).dateAnchor;
        return d ? new Date(d) : new Date();
      }
    } catch {}
    return new Date();
  });
  const [customStart, setCustomStart] = useState(() => {
    if (typeof window === "undefined") return format(new Date(Date.now() - 7 * 86400000), "yyyy-MM-dd");
    try {
      const saved = localStorage.getItem("orders-filters");
      if (saved) return JSON.parse(saved).customStart || format(new Date(Date.now() - 7 * 86400000), "yyyy-MM-dd");
    } catch {}
    return format(new Date(Date.now() - 7 * 86400000), "yyyy-MM-dd");
  });
  const [customEnd, setCustomEnd] = useState(() => {
    if (typeof window === "undefined") return format(new Date(), "yyyy-MM-dd");
    try {
      const saved = localStorage.getItem("orders-filters");
      if (saved) return JSON.parse(saved).customEnd || format(new Date(), "yyyy-MM-dd");
    } catch {}
    return format(new Date(), "yyyy-MM-dd");
  });
  const [purchaseType, setPurchaseType] = useState<"all" | "restaurant" | "catering">(() => {
    if (typeof window === "undefined") return "all";
    try {
      const saved = localStorage.getItem("orders-filters");
      if (saved) return JSON.parse(saved).purchaseType || "all";
    } catch {}
    return "all";
  });
  const [dateError, setDateError] = useState("");

  // Summary state (totals for the full filtered period)
  const [summary, setSummary] = useState({ totalPaid: 0, totalUnpaid: 0, total: 0, paidCount: 0, unpaidCount: 0 });

  // Type count state (order counts per purchase type, unfiltered by purchaseType)
  const [typeCounts, setTypeCounts] = useState({ all: 0, restaurant: 0, catering: 0 });

  // Bulk order state
  const [bulkModalOpen, setBulkModalOpen] = useState(false);
  const [bulkSaving, setBulkSaving] = useState(false);
  const [bulkFormRestaurant, setBulkFormRestaurant] = useState("");
  const [bulkFormSalesPerson, setBulkFormSalesPerson] = useState("");
  const [bulkFormPurchaseType, setBulkFormPurchaseType] = useState<"restaurant" | "catering">("restaurant");
  const [bulkFormDate, setBulkFormDate] = useState(new Date().toISOString().split("T")[0]);
  const [bulkRows, setBulkRows] = useState<{ itemName: string; itemAmount: string; itemCostPerAmount: string; status: "paid" | "unpaid" }[]>([
    { itemName: "", itemAmount: "", itemCostPerAmount: "", status: "unpaid" },
  ]);

  // Form state
  const [formRestaurant, setFormRestaurant] = useState("");
  const [formItem, setFormItem] = useState("");
  const [formItemAmount, setFormItemAmount] = useState("");
  const [formItemCostPerAmount, setFormItemCostPerAmount] = useState("");
  const [formStatus, setFormStatus] = useState<"paid" | "unpaid">("unpaid");
  const [formDate, setFormDate] = useState(new Date().toISOString().split("T")[0]);
  const [formNotes, setFormNotes] = useState("");
  const [formSalesPerson, setFormSalesPerson] = useState("");
  const [formPurchaseType, setFormPurchaseType] = useState<"restaurant" | "catering">("restaurant");

  const calculatedTotal =
    parseFloat(formItemAmount || "0") * parseFloat(formItemCostPerAmount || "0");

  const supabase = createClient();
  const { toast } = useToast();

  const getDateRange = (): { start: string; end: string } => {
    switch (period) {
      case "daily":
        return {
          start: format(startOfDay(dateAnchor), "yyyy-MM-dd"),
          end: format(endOfDay(dateAnchor), "yyyy-MM-dd"),
        };
      case "weekly":
        return {
          start: format(startOfWeek(dateAnchor, { weekStartsOn: 1 }), "yyyy-MM-dd"),
          end: format(endOfWeek(dateAnchor, { weekStartsOn: 1 }), "yyyy-MM-dd"),
        };
      case "monthly":
        return {
          start: format(startOfMonth(dateAnchor), "yyyy-MM-dd"),
          end: format(endOfMonth(dateAnchor), "yyyy-MM-dd"),
        };
      case "custom":
        return { start: customStart, end: customEnd };
    }
  };

  const navigate = (direction: "prev" | "next") => {
    const delta = direction === "prev" ? -1 : 1;
    let newDate: Date;
    switch (period) {
      case "daily":
        newDate = addDays(dateAnchor, delta);
        break;
      case "weekly":
        newDate = addWeeks(dateAnchor, delta);
        break;
      case "monthly":
        newDate = addMonths(dateAnchor, delta);
        break;
      default:
        return;
    }
    if (direction === "next" && newDate > new Date()) return;
    setDateAnchor(newDate);
  };

  const getPeriodLabel = () => {
    const { start, end } = getDateRange();
    if (period === "daily") return format(dateAnchor, "EEEE, MMMM d, yyyy");
    if (period === "weekly")
      return `${format(startOfWeek(dateAnchor, { weekStartsOn: 1 }), "MMM d")} – ${format(endOfWeek(dateAnchor, { weekStartsOn: 1 }), "MMM d, yyyy")}`;
    if (period === "monthly") return format(dateAnchor, "MMMM yyyy");
    return `${customStart} – ${customEnd}`;
  };

  // ─── Derived Data ──────────────────────────────────────────────────────

  // Apply filters to orders
  const filteredOrders = useMemo(() => {
    let result = [...orders];

    if (purchaseType !== "all") {
      result = result.filter((o) => o.purchase_type === purchaseType);
    }
    if (search) {
      const term = search.toLowerCase();
      result = result.filter(
        (o) =>
          o.item_name.toLowerCase().includes(term) ||
          (o.restaurant?.name || "").toLowerCase().includes(term)
      );
    }

    // Sort by date descending
    result.sort((a, b) => new Date(b.order_date).getTime() - new Date(a.order_date).getTime());

    return result;
  }, [orders, purchaseType, search]);

  // Group by restaurant
  const restaurantGroups = useMemo(() => {
    const map = new Map<string, (Order & { restaurant?: Restaurant; sales_person?: Profile })[]>();
    for (const o of filteredOrders) {
      const rid = o.restaurant_id;
      const existing = map.get(rid) || [];
      existing.push(o);
      map.set(rid, existing);
    }
    return map;
  }, [filteredOrders]);

  // Orders for selected restaurant
  const selectedRestaurantOrders = useMemo(() => {
    if (!selectedRestaurantId) return [];
    return restaurantGroups.get(selectedRestaurantId) || [];
  }, [restaurantGroups, selectedRestaurantId]);

  // Get restaurant name from id
  const getRestaurantName = (id: string): string => {
    const r = restaurants.find((r) => r.id === id);
    return r?.name || "Unknown";
  };

  // ─── Data Fetching ─────────────────────────────────────────────────────

  const fetchAllOrders = async () => {
    const { start, end } = getDateRange();

    let query = supabase
      .from("orders")
      .select(
        "*, restaurant:restaurants(*), sales_person:profiles!orders_sales_person_id_fkey(*)"
      )
      .gte("order_date", start)
      .lte("order_date", end)
      .order("order_date", { ascending: false });

    const { data, error } = await query;
    if (error) {
      toast(`Failed to load orders: ${error.message}`, "error");
      return [];
    }
    return (data || []) as (Order & { restaurant?: Restaurant; sales_person?: Profile })[];
  };

  const fetchRestaurants = async () => {
    const { data, error } = await supabase
      .from("restaurants")
      .select("*")
      .order("name");
    if (error) {
      toast(`Failed to load restaurants: ${error.message}`, "error");
      return;
    }
    if (data) setRestaurants(data);
  };

  const fetchSalesPeople = async () => {
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .order("full_name");
    if (error) {
      toast(`Failed to load sales people: ${error.message}`, "error");
      return;
    }
    if (data) setSalesPeople(data);
  };

  // Load restaurants & sales people once on mount
  useEffect(() => {
    fetchRestaurants();
    fetchSalesPeople();
  }, []);

  // Persist filter preferences to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        "orders-filters",
        JSON.stringify({
          period,
          dateAnchor: dateAnchor.toISOString(),
          customStart,
          customEnd,
          purchaseType,
        })
      );
    } catch {}
  }, [period, dateAnchor, customStart, customEnd, purchaseType]);

  // Fetch orders and summary whenever period/date/type filters change
  useEffect(() => {
    setLoading(true);
    setSummary({ totalPaid: 0, totalUnpaid: 0, total: 0, paidCount: 0, unpaidCount: 0 });
    const { start, end } = getDateRange();

    // Fetch summary totals for the full period
    let summaryQuery = supabase
      .from("orders")
      .select("amount, status, purchase_type")
      .gte("order_date", start)
      .lte("order_date", end);

    if (purchaseType !== "all") {
      summaryQuery = summaryQuery.eq("purchase_type", purchaseType);
    }

    summaryQuery.then(({ data, error }) => {
      if (!error && data) {
        const totalPaid = data
          .filter((o) => o.status === "paid")
          .reduce((sum, o) => sum + Number(o.amount), 0);
        const totalUnpaid = data
          .filter((o) => o.status === "unpaid")
          .reduce((sum, o) => sum + Number(o.amount), 0);
        setSummary({
          totalPaid,
          totalUnpaid,
          total: totalPaid + totalUnpaid,
          paidCount: data.filter((o) => o.status === "paid").length,
          unpaidCount: data.filter((o) => o.status === "unpaid").length,
        });

        // Compute type counts
        const restaurant = data.filter((t) => t.purchase_type === "restaurant").length;
        const catering = data.filter((t) => t.purchase_type === "catering").length;
        setTypeCounts({ all: restaurant + catering, restaurant, catering });
      }
    });

    fetchAllOrders().then((data) => {
      setOrders(data);
      setLoading(false);
    });
  }, [period, dateAnchor, customStart, customEnd, purchaseType]);

  // Reset drill-down when period/date/type changes
  useEffect(() => {
    setView("restaurants");
    setSelectedRestaurantId(null);
  }, [period, dateAnchor, customStart, customEnd, purchaseType]);

  // ─── Form Validation ───────────────────────────────────────────────────

  const validateForm = (): boolean => {
    const errors: FormErrors = {};

    if (!formRestaurant) {
      errors.restaurant = "Please select a restaurant";
    }
    if (!formItem.trim()) {
      errors.item = "Item name is required";
    }
    if (!formItemAmount) {
      errors.itemAmount = "Item amount is required";
    } else {
      const parsed = parseFloat(formItemAmount);
      if (isNaN(parsed) || parsed <= 0) {
        errors.itemAmount = "Please enter a valid positive number";
      }
    }
    if (!formItemCostPerAmount) {
      errors.itemCostPerAmount = "Cost per amount is required";
    } else {
      const parsed = parseFloat(formItemCostPerAmount);
      if (isNaN(parsed) || parsed < 0) {
        errors.itemCostPerAmount = "Please enter a valid non-negative number";
      }
    }
    if (!formSalesPerson) {
      errors.salesPerson = "Please select a sales person";
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const clearFormErrors = () => setFormErrors({});

  const resetForm = () => {
    setFormRestaurant(selectedRestaurantId || "");
    setFormItem("");
    setFormItemAmount("");
    setFormItemCostPerAmount("");
    setFormStatus("unpaid");
    setFormDate(new Date().toISOString().split("T")[0]);
    setFormNotes("");
    setFormSalesPerson(userId);
    setFormPurchaseType("restaurant");
    setEditingOrder(null);
    clearFormErrors();
  };

  const openEditModal = (order: Order) => {
    setEditingOrder(order);
    setFormRestaurant(order.restaurant_id);
    setFormItem(order.item_name);
    setFormItemAmount(order.item_amount.toString());
    setFormItemCostPerAmount(order.item_cost_per_amount.toString());
    setFormStatus(order.status);
    setFormPurchaseType(order.purchase_type);
    setFormDate(order.order_date);
    setFormNotes(order.notes || "");
    setFormSalesPerson(order.sales_person_id);
    clearFormErrors();
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!validateForm()) return;

    setSaving(true);
    const itemAmount = parseFloat(formItemAmount);
    const itemCostPerAmount = parseFloat(formItemCostPerAmount);
    const totalAmount = itemAmount * itemCostPerAmount;

    const orderData = {
      restaurant_id: formRestaurant,
      item_name: formItem.trim(),
      item_amount: itemAmount,
      item_cost_per_amount: itemCostPerAmount,
      amount: totalAmount,
      status: formStatus,
      order_date: formDate,
      notes: formNotes,
      sales_person_id: formSalesPerson,
      purchase_type: formPurchaseType,
    };

    if (editingOrder) {
      const { error } = await supabase
        .from("orders")
        .update(orderData)
        .eq("id", editingOrder.id);

      if (error) {
        toast(`Failed to update order: ${error.message}`, "error");
        setSaving(false);
        return;
      }

      toast("Order updated successfully", "success");
    } else {
      const { error } = await supabase.from("orders").insert(orderData);

      if (error) {
        toast(`Failed to create order: ${error.message}`, "error");
        setSaving(false);
        return;
      }

      toast("Order created successfully", "success");
    }

    setSaving(false);
    setModalOpen(false);
    resetForm();

    // Refresh data
    const freshData = await fetchAllOrders();
    setOrders(freshData);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this order?")) return;

    const { error } = await supabase.from("orders").delete().eq("id", id);
    if (error) {
      toast(`Failed to delete order: ${error.message}`, "error");
      return;
    }

    toast("Order deleted successfully", "success");

    const freshData = await fetchAllOrders();
    setOrders(freshData);
  };

  const handleResetFilters = () => {
    try {
      localStorage.removeItem("orders-filters");
    } catch {}
    setPeriod("daily");
    setDateAnchor(new Date());
    setCustomStart(format(new Date(Date.now() - 7 * 86400000), "yyyy-MM-dd"));
    setCustomEnd(format(new Date(), "yyyy-MM-dd"));
    setPurchaseType("all");
    setDateError("");
  };

  const handleExportCSV = async () => {
    try {
      toast("Preparing export...", "info");
      const { start, end } = getDateRange();

      let query = supabase
        .from("orders")
        .select("*, restaurant:restaurants(*), sales_person:profiles!orders_sales_person_id_fkey(*)")
        .gte("order_date", start)
        .lte("order_date", end)
        .order("order_date", { ascending: false });

      if (purchaseType !== "all") {
        query = query.eq("purchase_type", purchaseType);
      }

      const { data, error } = await query;

      if (error) {
        toast(`Failed to export: ${error.message}`, "error");
        return;
      }

      if (!data || data.length === 0) {
        toast("No data to export for this period.", "error");
        return;
      }

      // Build CSV
      const headers = ["Item", "Restaurant", "Sales Person", "Date", "Qty", "Unit Price", "Total", "Status", "Type", "Notes"];
      const rows = data.map((o: any) => [
        `"${(o.item_name || "").replace(/"/g, '""')}"`,
        `"${(o.restaurant?.name || "").replace(/"/g, '""')}"`,
        `"${(o.sales_person?.full_name || "").replace(/"/g, '""')}"`,
        o.order_date,
        Number(o.item_amount),
        Number(o.item_cost_per_amount),
        Number(o.amount),
        o.status,
        o.purchase_type,
        `"${(o.notes || "").replace(/"/g, '""')}"`,
      ]);

      const totalCost = data.reduce((sum: number, o: any) => sum + Number(o.amount), 0);
      const totalPaid = data.filter((o: any) => o.status === "paid").reduce((sum: number, o: any) => sum + Number(o.amount), 0);
      const totalUnpaid = data.filter((o: any) => o.status === "unpaid").reduce((sum: number, o: any) => sum + Number(o.amount), 0);
      const restaurantTotal = data.filter((o: any) => o.purchase_type === "restaurant").reduce((sum: number, o: any) => sum + Number(o.amount), 0);
      const cateringTotal = data.filter((o: any) => o.purchase_type === "catering").reduce((sum: number, o: any) => sum + Number(o.amount), 0);

      const summaryRows = [
        [],
        ["Summary", "", "", "", "", "", "", "", "", ""],
        [`"Total Cost"`, `"${formatCurrency(totalCost)}"`, "", "", "", "", "", "", "", ""],
        [`"Total Paid"`, `"${formatCurrency(totalPaid)}"`, "", "", "", "", "", "", "", ""],
        [`"Total Unpaid"`, `"${formatCurrency(totalUnpaid)}"`, "", "", "", "", "", "", "", ""],
        [`"Restaurant Purchases"`, `"${formatCurrency(restaurantTotal)}"`, "", "", "", "", "", "", "", ""],
        [`"Catering Services"`, `"${formatCurrency(cateringTotal)}"`, "", "", "", "", "", "", "", ""],
      ];

      const csvContent = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(",")), ...summaryRows.map((r) => r.join(","))].join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `orders-${getPeriodLabel().replace(/[\s,–]+/g, "-")}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast(`Exported ${data.length} orders to CSV.`, "success");
    } catch (err) {
      toast(`Export failed: ${(err as Error).message}`, "error");
    }
  };

  const handleBulkSave = async () => {
    // Validate at least one row has data
    const validRows = bulkRows.filter((r) => r.itemName.trim() && r.itemAmount && r.itemCostPerAmount);
    if (validRows.length === 0) {
      toast("Add at least one item with name, qty, and price.", "error");
      return;
    }
    if (!bulkFormRestaurant) {
      toast("Please select a restaurant.", "error");
      return;
    }
    if (!bulkFormSalesPerson) {
      toast("Please select a sales person.", "error");
      return;
    }

    setBulkSaving(true);
    const orderRows = validRows.map((r) => ({
      restaurant_id: bulkFormRestaurant,
      item_name: r.itemName.trim(),
      item_amount: parseFloat(r.itemAmount),
      item_cost_per_amount: parseFloat(r.itemCostPerAmount),
      amount: parseFloat(r.itemAmount || "0") * parseFloat(r.itemCostPerAmount || "0"),
      status: r.status,
      order_date: bulkFormDate,
      notes: "",
      sales_person_id: bulkFormSalesPerson,
      purchase_type: bulkFormPurchaseType,
    }));

    const { error } = await supabase.from("orders").insert(orderRows);
    setBulkSaving(false);

    if (error) {
      toast(`Failed to save orders: ${error.message}`, "error");
      return;
    }

    toast(`${orderRows.length} purchase${orderRows.length !== 1 ? "s" : ""} created successfully!`, "success");
    setBulkModalOpen(false);
    setBulkRows([{ itemName: "", itemAmount: "", itemCostPerAmount: "", status: "unpaid" }]);

    const freshData = await fetchAllOrders();
    setOrders(freshData);
  };

  const resetBulkForm = () => {
    setBulkFormRestaurant(selectedRestaurantId || "");
    setBulkFormSalesPerson(userId);
    setBulkFormPurchaseType("restaurant");
    setBulkFormDate(new Date().toISOString().split("T")[0]);
    setBulkRows([{ itemName: "", itemAmount: "", itemCostPerAmount: "", status: "unpaid" }]);
  };

  const addBulkRow = () => {
    setBulkRows([...bulkRows, { itemName: "", itemAmount: "", itemCostPerAmount: "", status: "unpaid" }]);
  };

  const removeBulkRow = (index: number) => {
    if (bulkRows.length <= 1) return;
    setBulkRows(bulkRows.filter((_, i) => i !== index));
  };

  const updateBulkRow = (index: number, field: keyof typeof bulkRows[0], value: string) => {
    setBulkRows((prev) =>
      prev.map((row, i) =>
        i === index ? { ...row, [field]: field === "status" ? (value as "paid" | "unpaid") : value } : row
      )
    );
  };

  const restaurantOptions = restaurants.map((r) => ({
    value: r.id,
    label: r.name,
  }));

  const salesPersonOptions = salesPeople.map((p) => ({
    value: p.id,
    label: `${p.full_name || p.email} (${p.role})`,
  }));

  // ─── Breadcrumb ────────────────────────────────────────────────────────

  const Breadcrumb = () => (
    <nav className="flex items-center gap-1.5 text-sm text-black mb-4">
      <button
        onClick={() => { setView("restaurants"); setSelectedRestaurantId(null); }}
        className="flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-gray-100 transition-colors font-medium"
      >
        <Building2 className="h-4 w-4" />
        All Restaurants
      </button>
      {selectedRestaurantId && (
        <>
          <ChevronRightIcon className="h-4 w-4 text-gray-400" />
          <span className="rounded-lg px-2 py-1 font-medium text-indigo-600">
            {getRestaurantName(selectedRestaurantId)}
          </span>
        </>
      )}
    </nav>
  );

  // ─── Render: Restaurants Level ─────────────────────────────────────────

  const renderRestaurantsView = () => {
    const restaurantEntries = Array.from(restaurantGroups.entries());
    if (restaurantEntries.length === 0) {
      return (
        <div className="py-16 text-center text-black">
          <Building2 className="mx-auto mb-3 h-12 w-12 text-gray-300" />
          <p className="text-lg font-medium">
            {search
              ? "No restaurants match your search."
              : `No purchases found for ${getPeriodLabel().toLowerCase()}.`}
          </p>
          <p className="mt-1 text-sm text-gray-500">
            Create your first purchase to get started.
          </p>
        </div>
      );
    }

    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {restaurantEntries.map(([restaurantId, items]) => {
          const restaurant = items[0]?.restaurant;
          const totalAmount = items.reduce((sum, o) => sum + Number(o.amount), 0);
          const paid = items.filter((o) => o.status === "paid");
          const unpaid = items.filter((o) => o.status === "unpaid");
          const restaurantItems = items.filter((o) => o.purchase_type === "restaurant");
          const cateringItems = items.filter((o) => o.purchase_type === "catering");
          const salesPeople = [...new Set(items.map((o) => o.sales_person?.full_name).filter(Boolean))];

          return (
            <button
              key={restaurantId}
              onClick={() => {
                setSelectedRestaurantId(restaurantId);
                setView("orders");
              }}
              className="group text-left w-full rounded-xl border-2 border-gray-200 bg-white p-5 transition-all hover:border-indigo-300 hover:shadow-lg hover:-translate-y-0.5"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="rounded-xl bg-indigo-50 p-3 transition-colors group-hover:bg-indigo-100 shrink-0">
                    <Building2 className="h-6 w-6 text-indigo-600" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-lg font-bold text-black truncate">{restaurant?.name || "Unknown"}</h3>
                    <p className="text-sm text-gray-500">{items.length} order{items.length !== 1 ? "s" : ""}</p>
                  </div>
                </div>
                <ChevronRightIcon className="h-5 w-5 text-gray-300 transition-colors group-hover:text-indigo-500 shrink-0" />
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1">
                  <div className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-xs font-semibold text-emerald-700">{paid.length} Paid</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1">
                  <div className="h-2 w-2 rounded-full bg-amber-500" />
                  <span className="text-xs font-semibold text-amber-700">{unpaid.length} Unpaid</span>
                </div>
                {restaurantItems.length > 0 && (
                  <div className="flex items-center gap-1.5 rounded-lg bg-blue-50 px-2.5 py-1">
                    <span className="text-xs font-semibold text-blue-700">{restaurantItems.length} Restaurant</span>
                  </div>
                )}
                {cateringItems.length > 0 && (
                  <div className="flex items-center gap-1.5 rounded-lg bg-purple-50 px-2.5 py-1">
                    <span className="text-xs font-semibold text-purple-700">{cateringItems.length} Catering</span>
                  </div>
                )}
              </div>

              {salesPeople.length > 0 && (
                <div className="mt-2 flex flex-wrap items-center gap-1">
                  {salesPeople.slice(0, 2).map((name, i) => (
                    <span key={i} className="inline-flex items-center gap-1 rounded-md bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                      <User className="h-3 w-3" />
                      {name}
                    </span>
                  ))}
                  {salesPeople.length > 2 && (
                    <span className="text-xs text-gray-400">+{salesPeople.length - 2} more</span>
                  )}
                </div>
              )}

              <div className="mt-3 flex items-center justify-between text-sm">
                <span className="font-semibold text-black">{formatCurrency(totalAmount)}</span>
                <span className="text-gray-400 group-hover:text-indigo-500 text-xs font-medium">
                  View orders →
                </span>
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  // ─── Render: Orders Level (Table) ──────────────────────────────────────

  const renderOrdersView = () => {
    if (selectedRestaurantOrders.length === 0) {
      return (
        <div className="py-12 text-center text-black">
          <ShoppingCart className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p>No orders found for this restaurant.</p>
        </div>
      );
    }

    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <ShoppingCart className="h-5 w-5" />
            Orders — {getRestaurantName(selectedRestaurantId!)}
          </CardTitle>
          <span className="text-sm text-black">
            {selectedRestaurantOrders.length} order{selectedRestaurantOrders.length !== 1 ? "s" : ""}
          </span>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>Sales Person</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Qty</TableHead>
                <TableHead>Unit Price</TableHead>
                <TableHead>Total</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-center">Type</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {selectedRestaurantOrders.map((order) => (
                <TableRow key={order.id}>
                  <TableCell className="font-medium text-black">
                    {order.item_name}
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1.5">
                      <User className="h-3.5 w-3.5 text-black shrink-0" />
                      <span className="text-black">{order.sales_person?.full_name || "—"}</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-black whitespace-nowrap">
                    {formatDate(order.order_date)}
                  </TableCell>
                  <TableCell className="text-black">{Number(order.item_amount)}</TableCell>
                  <TableCell className="text-black">{formatCurrency(Number(order.item_cost_per_amount))}</TableCell>
                  <TableCell className="font-semibold text-black">{formatCurrency(Number(order.amount))}</TableCell>
                  <TableCell>
                    <Badge variant={order.status === "paid" ? "success" : "warning"}>
                      {order.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-center">
                    <Badge variant={order.purchase_type === "catering" ? "info" : "default"}>
                      {order.purchase_type === "catering" ? "Catering" : "Restaurant"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right text-black">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => openEditModal(order)}
                      >
                        <Edit2 className="h-4 w-4" />
                      </Button>
                      {(role === "admin" || order.sales_person_id === userId) && (
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => handleDelete(order.id)}
                          className="text-red-500 hover:text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    );
  };

  // ─── Main Render ───────────────────────────────────────────────────────

  return (
    <AppShell userRole={role} userName={userName}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-black" />
            <input
              placeholder="Search purchases..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-11 w-full rounded-lg border-2 border-gray-300 bg-white pl-10 pr-4 text-base font-medium text-black placeholder:text-black focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={handleExportCSV}>
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
            <Button variant="outline" onClick={() => { resetBulkForm(); setBulkModalOpen(true); }}>
              <List className="h-4 w-4" />
              Bulk Purchase
            </Button>
            <Button onClick={() => { resetForm(); setModalOpen(true); }}>
              <Plus className="h-4 w-4" />
              New Purchase
            </Button>
          </div>
        </div>

        {/* Purchase Type Tabs */}
        <div className="flex gap-2 border-b-2 border-gray-200 pb-px">
          {([
            { value: "all" as const, label: "All Purchases" },
            { value: "restaurant" as const, label: "Restaurant" },
            { value: "catering" as const, label: "Catering" },
          ]).map((tab) => (
            <button
              key={tab.value}
              onClick={() => setPurchaseType(tab.value)}
              className={`flex items-center gap-1.5 border-b-2 px-4 py-3 text-sm font-medium transition-colors -mb-[2px] ${
                purchaseType === tab.value
                  ? "border-indigo-600 text-black"
                  : "border-transparent text-black hover:text-black"
              }`}
            >
              {tab.label}
              <span className={`rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none ${
                purchaseType === tab.value
                  ? "bg-indigo-100 text-indigo-700"
                  : "bg-gray-200 text-gray-600"
              }`}>
                {tab.value === "all" ? typeCounts.all : tab.value === "restaurant" ? typeCounts.restaurant : typeCounts.catering}
              </span>
            </button>
          ))}
        </div>

        {/* Period Filter */}
        <Card>
          <CardContent className="p-4 sm:p-6">
            <div className="flex flex-col gap-4">
              {/* Period Tabs */}
              <div className="flex flex-wrap gap-2">
                {([
                  { value: "daily" as Period, label: "Daily" },
                  { value: "weekly" as Period, label: "Weekly" },
                  { value: "monthly" as Period, label: "Monthly" },
                  { value: "custom" as Period, label: "Custom" },
                ]).map((tab) => (
                  <button
                    key={tab.value}
                    onClick={() => { setPeriod(tab.value); setDateError(""); }}
                    className={`rounded-lg px-4 py-2 text-sm font-medium transition-all ${
                      period === tab.value
                        ? "bg-indigo-600 text-black shadow-sm"
                        : "bg-gray-100 text-black hover:bg-gray-200"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {/* Date Navigation */}
              <div className="flex flex-wrap items-center gap-3">
                {period !== "custom" ? (
                  <>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => navigate("prev")}
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </Button>
                    <span className="text-sm font-semibold text-black min-w-[200px] text-center">
                      {getPeriodLabel()}
                    </span>
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={() => navigate("next")}
                    >
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setDateAnchor(new Date())}
                    >
                      Today
                    </Button>
                  </>
                ) : (
                  <div className="flex flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Input
                        type="date"
                        value={customStart}
                        onChange={(e) => {
                          setCustomStart(e.target.value);
                          if (e.target.value && customEnd && e.target.value > customEnd) {
                            setDateError("Start date must be before end date");
                          } else {
                            setDateError("");
                          }
                        }}
                        max={customEnd || format(new Date(), "yyyy-MM-dd")}
                        className="w-40"
                      />
                      <span className="text-black">to</span>
                      <Input
                        type="date"
                        value={customEnd}
                        onChange={(e) => {
                          setCustomEnd(e.target.value);
                          if (customStart && e.target.value && customStart > e.target.value) {
                            setDateError("End date must be after start date");
                          } else {
                            setDateError("");
                          }
                        }}
                        min={customStart}
                        max={format(new Date(), "yyyy-MM-dd")}
                        className="w-40"
                      />
                    </div>
                    {dateError && (
                      <p className="text-sm text-red-600">{dateError}</p>
                    )}
                  </div>
                )}

                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleResetFilters}
                >
                  Reset Filters
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Summary Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-black">Total Cost</p>
                  <p className="mt-1 text-3xl font-bold text-black">{formatCurrency(summary.total)}</p>
                </div>
                <div className="rounded-xl bg-indigo-50 p-3">
                  <DollarSign className="h-6 w-6 text-black" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-black">Paid</p>
                  <p className="mt-1 text-3xl font-bold text-black">{formatCurrency(summary.totalPaid)}</p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3">
                  <TrendingUp className="h-6 w-6 text-black" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-black">Unpaid</p>
                  <p className="mt-1 text-3xl font-bold text-black">{formatCurrency(summary.totalUnpaid)}</p>
                </div>
                <div className="rounded-xl bg-amber-50 p-3">
                  <AlertTriangle className="h-6 w-6 text-black" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-black">Orders</p>
                  <p className="mt-1 text-3xl font-bold text-black">{summary.paidCount + summary.unpaidCount}</p>
                </div>
                <div className="rounded-xl bg-blue-50 p-3">
                  <ShoppingCart className="h-6 w-6 text-black" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Drill-down Content */}
        {loading ? (
          <Card>
            <CardContent>
              <div className="space-y-3 py-6">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="h-12 animate-pulse rounded-lg bg-gray-100" />
                ))}
              </div>
            </CardContent>
          </Card>
        ) : orders.length === 0 ? (
          <Card>
            <CardContent>
              <div className="py-16 text-center text-black">
                <ShoppingCart className="mx-auto mb-3 h-12 w-12 text-gray-300" />
                <p className="text-lg font-medium">No purchases found.</p>
                <p className="mt-1 text-sm text-gray-500">
                  No purchases were made for {getPeriodLabel().toLowerCase()}.
                </p>
                <Button
                  className="mt-4"
                  onClick={() => { resetForm(); setModalOpen(true); }}
                >
                  <Plus className="h-4 w-4" />
                  New Purchase
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            <Breadcrumb />
            {view === "restaurants" && renderRestaurantsView()}
            {view === "orders" && renderOrdersView()}
          </>
        )}

        {/* Order Modal */}
        <Modal
          isOpen={modalOpen}
          onClose={() => { setModalOpen(false); resetForm(); }}
          title={editingOrder ? "Edit Purchase" : "New Purchase"}
          size="lg"
        >
          <div className="space-y-4">
            {/* Purchase Type Toggle */}
            <div className="flex items-center gap-3 rounded-xl border-2 border-gray-200 bg-gray-50 p-3">
              <span className="text-sm font-medium text-black">Purchase Type:</span>
              <div className="flex gap-1">
                {([
                  { value: "restaurant" as const, label: "Restaurant Purchase" },
                  { value: "catering" as const, label: "Catering Service" },
                ]).map((tab) => (
                  <button
                    key={tab.value}
                    onClick={() => setFormPurchaseType(tab.value)}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-all ${
                      formPurchaseType === tab.value
                        ? "bg-indigo-600 text-black shadow-sm"
                        : "bg-white text-black hover:bg-gray-100"
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                id="restaurant"
                label="Restaurant"
                placeholder="Select restaurant"
                options={restaurantOptions}
                value={formRestaurant}
                onChange={(e) => {
                  setFormRestaurant(e.target.value);
                  if (formErrors.restaurant) setFormErrors((prev) => ({ ...prev, restaurant: undefined }));
                }}
                required
                error={formErrors.restaurant}
              />
              <Select
                id="sales-person"
                label="Sales Person"
                options={salesPersonOptions}
                value={formSalesPerson}
                onChange={(e) => {
                  setFormSalesPerson(e.target.value);
                  if (formErrors.salesPerson) setFormErrors((prev) => ({ ...prev, salesPerson: undefined }));
                }}
                required
                error={formErrors.salesPerson}
              />
            </div>

            <Input
              id="item-name"
              label="Item Name"
              placeholder="e.g. Large Pepperoni Pizza"
              value={formItem}
              onChange={(e) => {
                setFormItem(e.target.value);
                if (formErrors.item) setFormErrors((prev) => ({ ...prev, item: undefined }));
              }}
              required
              error={formErrors.item}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="item-amount"
                label="Item Amount (Qty)"
                type="number"
                step="1"
                min="0.01"
                placeholder="e.g. 5"
                value={formItemAmount}
                onChange={(e) => {
                  setFormItemAmount(e.target.value);
                  if (formErrors.itemAmount) setFormErrors((prev) => ({ ...prev, itemAmount: undefined }));
                }}
                required
                error={formErrors.itemAmount}
              />
              <Input
                id="item-cost-per-amount"
                label="Cost Per Amount ($)"
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={formItemCostPerAmount}
                onChange={(e) => {
                  setFormItemCostPerAmount(e.target.value);
                  if (formErrors.itemCostPerAmount) setFormErrors((prev) => ({ ...prev, itemCostPerAmount: undefined }));
                }}
                required
                error={formErrors.itemCostPerAmount}
              />
            </div>

            {/* Calculated total */}
            <div className="rounded-xl border-2 border-gray-200 bg-gray-50 p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-medium text-black">Total Item Cost</span>
                <span className="text-xl font-bold text-black">
                  {formatCurrency(calculatedTotal)}
                </span>
              </div>
              <p className="mt-1 text-xs text-black">
                {formItemAmount || "0"} × ${formItemCostPerAmount || "0.00"} per unit
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Select
                id="status"
                label="Payment Status"
                options={[
                  { value: "paid", label: "Paid" },
                  { value: "unpaid", label: "Unpaid" },
                ]}
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as "paid" | "unpaid")}
                required
              />
              <Input
                id="order-date"
                label="Order Date"
                type="date"
                value={formDate}
                onChange={(e) => setFormDate(e.target.value)}
                required
              />
            </div>

            <Input
              id="notes"
              label="Notes (optional)"
              placeholder="Any additional details..."
              value={formNotes}
              onChange={(e) => setFormNotes(e.target.value)}
            />

            {Object.keys(formErrors).length > 0 && (
              <div className="rounded-lg bg-red-50 p-3 text-sm text-red-600">
                Please fix the highlighted fields before saving.
              </div>
            )}

            <div className="flex justify-end gap-3 pt-4">
              <Button
                variant="outline"
                onClick={() => { setModalOpen(false); resetForm(); }}
              >
                Cancel
              </Button>
              <Button onClick={handleSave} loading={saving}>
                {editingOrder ? "Update Purchase" : "Create Purchase"}
              </Button>
            </div>
          </div>
        </Modal>

        {/* Bulk Order Modal */}
        <Modal
          isOpen={bulkModalOpen}
          onClose={() => { setBulkModalOpen(false); resetBulkForm(); }}
          title="Bulk Purchase"
          size="lg"
        >
          <div className="space-y-5">
            {/* Fixed Fields */}
            <div className="rounded-xl border-2 border-gray-200 bg-gray-50 p-4 space-y-4">
              <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Order Details (applied to all items)</p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Select
                  id="bulk-restaurant"
                  label="Restaurant"
                  placeholder="Select restaurant"
                  options={restaurantOptions}
                  value={bulkFormRestaurant}
                  onChange={(e) => setBulkFormRestaurant(e.target.value)}
                  required
                />
                <Select
                  id="bulk-sales-person"
                  label="Sales Person"
                  options={salesPersonOptions}
                  value={bulkFormSalesPerson}
                  onChange={(e) => setBulkFormSalesPerson(e.target.value)}
                  required
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="flex items-center gap-3">
                  <span className="text-sm font-medium text-black whitespace-nowrap">Type:</span>
                  <div className="flex gap-1">
                    {([
                      { value: "restaurant" as const, label: "Restaurant" },
                      { value: "catering" as const, label: "Catering" },
                    ]).map((tab) => (
                      <button
                        key={tab.value}
                        onClick={() => setBulkFormPurchaseType(tab.value)}
                        className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-all ${
                          bulkFormPurchaseType === tab.value
                            ? "bg-indigo-600 text-black shadow-sm"
                            : "bg-white text-black hover:bg-gray-100"
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
                <Input
                  id="bulk-date"
                  label="Order Date"
                  type="date"
                  value={bulkFormDate}
                  onChange={(e) => setBulkFormDate(e.target.value)}
                  required
                />
              </div>
            </div>

            {/* Item Rows */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Items</p>
                <span className="text-xs text-gray-400">{bulkRows.length} item{bulkRows.length !== 1 ? "s" : ""}</span>
              </div>

              {bulkRows.map((row, index) => (
                <div key={index} className="flex items-end gap-2 rounded-xl border-2 border-gray-200 bg-white p-3 transition-all hover:border-indigo-200">
                  <div className="flex-1 min-w-0">
                    <label className="mb-1 block text-xs font-medium text-gray-500">Item</label>
                    <input
                      placeholder="e.g. Pizza"
                      value={row.itemName}
                      onChange={(e) => updateBulkRow(index, "itemName", e.target.value)}
                      className="h-10 w-full rounded-lg border-2 border-gray-300 bg-white px-3 text-sm font-medium text-black placeholder:text-black focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="w-20">
                    <label className="mb-1 block text-xs font-medium text-gray-500">Qty</label>
                    <input
                      type="number"
                      step="1"
                      min="0.01"
                      placeholder="5"
                      value={row.itemAmount}
                      onChange={(e) => updateBulkRow(index, "itemAmount", e.target.value)}
                      className="h-10 w-full rounded-lg border-2 border-gray-300 bg-white px-3 text-sm font-medium text-black placeholder:text-black focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="w-24">
                    <label className="mb-1 block text-xs font-medium text-gray-500">Price</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="10.00"
                      value={row.itemCostPerAmount}
                      onChange={(e) => updateBulkRow(index, "itemCostPerAmount", e.target.value)}
                      className="h-10 w-full rounded-lg border-2 border-gray-300 bg-white px-3 text-sm font-medium text-black placeholder:text-black focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div className="w-24">
                    <label className="mb-1 block text-xs font-medium text-gray-500">Status</label>
                    <select
                      value={row.status}
                      onChange={(e) => updateBulkRow(index, "status", e.target.value)}
                      className="h-10 w-full rounded-lg border-2 border-gray-300 bg-white px-2 text-sm font-medium text-black focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    >
                      <option value="unpaid">Unpaid</option>
                      <option value="paid">Paid</option>
                    </select>
                  </div>
                  <button
                    onClick={() => removeBulkRow(index)}
                    disabled={bulkRows.length <= 1}
                    className="mb-0.5 flex h-10 w-10 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-500 disabled:opacity-30 transition-colors"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}

              <Button variant="outline" size="sm" onClick={addBulkRow} className="w-full">
                <Plus className="h-4 w-4" />
                Add Another Item
              </Button>
            </div>

            {/* Totals & Save */}
            <div className="rounded-xl border-2 border-gray-200 bg-gray-50 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-500">
                  {bulkRows.filter((r) => r.itemName.trim() && r.itemAmount && r.itemCostPerAmount).length} valid item{bulkRows.filter((r) => r.itemName.trim() && r.itemAmount && r.itemCostPerAmount).length !== 1 ? "s" : ""}
                </span>
                <span className="font-semibold text-black">
                  {formatCurrency(
                    bulkRows.reduce((sum, r) => {
                      const qty = parseFloat(r.itemAmount || "0");
                      const price = parseFloat(r.itemCostPerAmount || "0");
                      return sum + qty * price;
                    }, 0)
                  )}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => { setBulkModalOpen(false); resetBulkForm(); }}
              >
                Cancel
              </Button>
              <Button onClick={handleBulkSave} loading={bulkSaving}>
                <Plus className="h-4 w-4" />
                Save All ({bulkRows.filter((r) => r.itemName.trim() && r.itemAmount && r.itemCostPerAmount).length})
              </Button>
            </div>
          </div>
        </Modal>
      </div>
    </AppShell>
  );
}
