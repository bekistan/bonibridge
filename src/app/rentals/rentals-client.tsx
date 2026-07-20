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
  Package,
  User,
  Store,
  ArrowLeftRight,
  DollarSign,
  Download,
  Calendar,
  RotateCcw,
  Clock,
  Target,
  ChevronRight,
  Building2,
} from "lucide-react";
import { useEffect, useState, useMemo } from "react";
import type { MaterialRental, Profile, RentalCostAuditLog } from "@/lib/types";

interface RentalsClientProps {
  userId: string;
  role: string;
  userName: string;
}

interface FormErrors {
  storeName?: string;
  itemName?: string;
  category?: string;
  quantity?: string;
  rentalCost?: string;
  purpose?: string;
  rentedBy?: string;
  rentalDurationDays?: string;
}

type DrillView = "stores" | "purposes" | "items";

export function RentalsClient({ userId, role, userName }: RentalsClientProps) {
  const [rentals, setRentals] = useState<
    (MaterialRental & { renter?: Profile })[]
  >([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingRental, setEditingRental] = useState<MaterialRental | null>(null);
  const [saving, setSaving] = useState(false);
  const [returningId, setReturningId] = useState<string | null>(null);
  const [formErrors, setFormErrors] = useState<FormErrors>({});

  // Audit log state
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyRental, setHistoryRental] = useState<MaterialRental | null>(null);
  const [historyEntries, setHistoryEntries] = useState<(RentalCostAuditLog & { changer?: Profile })[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // Drill-down state
  const [view, setView] = useState<DrillView>("stores");
  const [selectedStore, setSelectedStore] = useState<string | null>(null);
  const [selectedPurpose, setSelectedPurpose] = useState<string | null>(null);

  // Filter state
  const [statusFilter, setStatusFilter] = useState<"all" | "rented" | "returned">("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [categories, setCategories] = useState<string[]>([]);

  // Summary state
  const [summary, setSummary] = useState({ totalRented: 0, totalReturned: 0, totalCost: 0, activeRentals: 0 });

  // Form state
  const [formStoreName, setFormStoreName] = useState("");
  const [formItemName, setFormItemName] = useState("");
  const [formCategory, setFormCategory] = useState("");
  const [formQuantity, setFormQuantity] = useState("");
  const [formRentalCost, setFormRentalCost] = useState("");
  const [formPurpose, setFormPurpose] = useState("");
  const [formRentedBy, setFormRentedBy] = useState("");
  const [formRentalDate, setFormRentalDate] = useState(new Date().toISOString().split("T")[0]);
  const [formReturnDate, setFormReturnDate] = useState("");
  const [formRentalDurationDays, setFormRentalDurationDays] = useState("1");
  const [formStatus, setFormStatus] = useState<"rented" | "returned">("rented");
  const [formNotes, setFormNotes] = useState("");

  const calculatedTotal = parseFloat(formQuantity || "0") * parseFloat(formRentalCost || "0");

  const supabase = createClient();
  const { toast } = useToast();
  const isAdmin = role === "admin";

  // ─── Derived Data ──────────────────────────────────────────────────────

  // Apply filters to rentals
  const filteredRentals = useMemo(() => {
    let result = [...rentals];

    if (statusFilter !== "all") {
      result = result.filter((r) => r.status === statusFilter);
    }
    if (categoryFilter !== "all") {
      result = result.filter((r) => r.category === categoryFilter);
    }
    if (search) {
      const term = search.toLowerCase();
      result = result.filter(
        (r) =>
          r.item_name.toLowerCase().includes(term) ||
          r.store_name.toLowerCase().includes(term) ||
          r.purpose.toLowerCase().includes(term) ||
          (r.category || "").toLowerCase().includes(term)
      );
    }

    if (sortOrder === "newest") {
      result.sort((a, b) => new Date(b.rental_date).getTime() - new Date(a.rental_date).getTime());
    } else {
      result.sort((a, b) => new Date(a.rental_date).getTime() - new Date(b.rental_date).getTime());
    }

    return result;
  }, [rentals, statusFilter, categoryFilter, search, sortOrder]);

  // Group by store
  const storeGroups = useMemo(() => {
    const map = new Map<string, (MaterialRental & { renter?: Profile })[]>();
    for (const r of filteredRentals) {
      const existing = map.get(r.store_name) || [];
      existing.push(r);
      map.set(r.store_name, existing);
    }
    return map;
  }, [filteredRentals]);

  // Within selected store, group by purpose
  const purposeGroups = useMemo(() => {
    const storeRentals = selectedStore ? (storeGroups.get(selectedStore) || []) : [];
    const map = new Map<string, (MaterialRental & { renter?: Profile })[]>();
    for (const r of storeRentals) {
      const existing = map.get(r.purpose) || [];
      existing.push(r);
      map.set(r.purpose, existing);
    }
    return map;
  }, [storeGroups, selectedStore]);

  // Items for selected store + purpose
  const purposeItems = useMemo(() => {
    if (!selectedPurpose) return [];
    return purposeGroups.get(selectedPurpose) || [];
  }, [purposeGroups, selectedPurpose]);

  // ─── Data Fetching ─────────────────────────────────────────────────────

  const fetchAllRentals = async () => {
    let query = supabase
      .from("material_rentals")
      .select("*, renter:profiles!material_rentals_rented_by_fkey(*)")
      .order("rental_date", { ascending: false });

    const { data, error } = await query;
    if (error) {
      toast(`Failed to load rentals: ${error.message}`, "error");
      return [];
    }
    return (data || []) as (MaterialRental & { renter?: Profile })[];
  };

  const fetchProfiles = async () => {
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .order("full_name");
    if (error) {
      toast(`Failed to load profiles: ${error.message}`, "error");
      return;
    }
    if (data) setProfiles(data);
  };

  const fetchCategories = async () => {
    const { data, error } = await supabase
      .from("material_rentals")
      .select("category")
      .order("category");
    if (error) return;
    if (data) {
      const unique = [...new Set(data.map((r: any) => r.category).filter(Boolean))].sort() as string[];
      setCategories(unique);
    }
  };

  useEffect(() => {
    fetchProfiles();
    fetchCategories();
  }, []);

  useEffect(() => {
    setLoading(true);

    // Fetch summary totals (from ALL rentals, unfiltered for the summary cards)
    supabase
      .from("material_rentals")
      .select("total_cost, status")
      .then(({ data, error }) => {
        if (!error && data) {
          const totalCost = data.reduce((sum, r) => sum + Number(r.total_cost), 0);
          setSummary({
            totalRented: data.filter((r) => r.status === "rented").length,
            totalReturned: data.filter((r) => r.status === "returned").length,
            totalCost,
            activeRentals: data.filter((r) => r.status === "rented").length,
          });
        }
      });

    fetchAllRentals().then((data) => {
      setRentals(data);
      setLoading(false);
    });
  }, []);

  // Reset drill-down when filters change
  useEffect(() => {
    setView("stores");
    setSelectedStore(null);
    setSelectedPurpose(null);
  }, [statusFilter, categoryFilter, search]);

  // ─── Form Validation ───────────────────────────────────────────────────

  const validateForm = (): boolean => {
    const errors: FormErrors = {};

    if (!formStoreName.trim()) errors.storeName = "Store name is required";
    if (!formItemName.trim()) errors.itemName = "Item name is required";
    if (!formCategory.trim()) errors.category = "Category is required";
    if (!formQuantity) {
      errors.quantity = "Quantity is required";
    } else if (isNaN(parseFloat(formQuantity)) || parseFloat(formQuantity) <= 0) {
      errors.quantity = "Enter a valid positive number";
    }
    if (isAdmin && !formRentalCost) {
      errors.rentalCost = "Rental cost is required";
    } else if (formRentalCost && (isNaN(parseFloat(formRentalCost)) || parseFloat(formRentalCost) < 0)) {
      errors.rentalCost = "Enter a valid non-negative number";
    }
    if (!formPurpose.trim()) errors.purpose = "Purpose is required";
    if (!formRentedBy) errors.rentedBy = "Please select who rented it";
    if (!formRentalDurationDays) {
      errors.rentalDurationDays = "Rental duration is required";
    } else if (isNaN(parseInt(formRentalDurationDays, 10)) || parseInt(formRentalDurationDays, 10) < 1) {
      errors.rentalDurationDays = "Enter a valid number of days (minimum 1)";
    }

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const clearFormErrors = () => setFormErrors({});

  const resetForm = () => {
    setFormStoreName(selectedStore || "");
    setFormItemName("");
    setFormCategory("");
    setFormQuantity("");
    setFormRentalCost("");
    setFormPurpose(selectedPurpose || "");
    setFormRentedBy(userId);
    setFormRentalDate(new Date().toISOString().split("T")[0]);
    setFormReturnDate("");
    setFormRentalDurationDays("1");
    setFormStatus("rented");
    setFormNotes("");
    setEditingRental(null);
    clearFormErrors();
  };

  const openEditModal = (rental: MaterialRental) => {
    setEditingRental(rental);
    setFormStoreName(rental.store_name);
    setFormItemName(rental.item_name);
    setFormCategory(rental.category || "");
    setFormQuantity(rental.quantity.toString());
    setFormRentalCost(rental.rental_cost.toString());
    setFormPurpose(rental.purpose);
    setFormRentedBy(rental.rented_by);
    setFormRentalDate(rental.rental_date);
    setFormReturnDate(rental.return_date || "");
    setFormRentalDurationDays(rental.rental_duration_days?.toString() || "1");
    setFormStatus(rental.status);
    setFormNotes(rental.notes || "");
    clearFormErrors();
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!validateForm()) return;

    setSaving(true);
    const quantity = parseFloat(formQuantity);
    const rentalCost = formRentalCost ? parseFloat(formRentalCost) : 0;
    const totalCost = quantity * rentalCost;
    const rentalDurationDays = parseInt(formRentalDurationDays, 10) || 1;

    const rentalData = {
      store_name: formStoreName.trim(),
      item_name: formItemName.trim(),
      category: formCategory.trim(),
      quantity,
      rental_cost: rentalCost,
      total_cost: totalCost,
      purpose: formPurpose.trim(),
      rented_by: formRentedBy,
      rental_date: formRentalDate,
      return_date: formStatus === "returned" ? (formReturnDate || formRentalDate) : null,
      rental_duration_days: rentalDurationDays,
      status: formStatus,
      notes: formNotes,
    };

    if (editingRental) {
      // Audit cost changes (admin only)
      if (isAdmin) {
        const oldCost = Number(editingRental.rental_cost);
        const oldTotal = Number(editingRental.total_cost);
        if (oldCost !== rentalCost || oldTotal !== totalCost) {
          await supabase.from("rental_cost_audit_log").insert({
            rental_id: editingRental.id,
            changed_by: userId,
            old_rental_cost: oldCost,
            new_rental_cost: rentalCost,
            old_total_cost: oldTotal,
            new_total_cost: totalCost,
            action: "cost_update",
          });
        }
      }

      const { error } = await supabase
        .from("material_rentals")
        .update(rentalData)
        .eq("id", editingRental.id);

      if (error) {
        toast(`Failed to update rental: ${error.message}`, "error");
        setSaving(false);
        return;
      }

      toast("Rental updated successfully", "success");
    } else {
      const { error } = await supabase.from("material_rentals").insert(rentalData);

      if (error) {
        toast(`Failed to create rental: ${error.message}`, "error");
        setSaving(false);
        return;
      }

      toast("Rental created successfully", "success");
    }

    setSaving(false);
    setModalOpen(false);
    resetForm();
    fetchCategories();

    // Refresh data
    const freshData = await fetchAllRentals();
    setRentals(freshData);
  };

  const handleMarkReturned = async (rental: MaterialRental) => {
    const today = new Date().toISOString().split("T")[0];
    setReturningId(rental.id);

    const { error } = await supabase
      .from("material_rentals")
      .update({ status: "returned", return_date: today })
      .eq("id", rental.id);

    setReturningId(null);

    if (error) {
      toast(`Failed to mark as returned: ${error.message}`, "error");
      return;
    }

    toast(`"${rental.item_name}" marked as returned.`, "success");
    fetchCategories();

    const freshData = await fetchAllRentals();
    setRentals(freshData);
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this rental record?")) return;

    const { error } = await supabase.from("material_rentals").delete().eq("id", id);
    if (error) {
      toast(`Failed to delete rental: ${error.message}`, "error");
      return;
    }

    toast("Rental deleted successfully", "success");
    fetchCategories();

    const freshData = await fetchAllRentals();
    setRentals(freshData);
  };

  const handleExportCSV = async () => {
    try {
      toast("Preparing export...", "info");

      // Use data from current drill-down level
      let exportData: (MaterialRental & { renter?: Profile })[];
      let label: string;

      if (view === "items" && selectedPurpose) {
        exportData = purposeItems;
        label = `${selectedStore} - ${selectedPurpose}`;
      } else if (view === "purposes" && selectedStore) {
        exportData = storeGroups.get(selectedStore) || [];
        label = selectedStore;
      } else {
        exportData = filteredRentals;
        label = "All Stores";
      }

      if (exportData.length === 0) {
        toast("No data to export at this level.", "error");
        return;
      }

      const headers = ["Item", "Store", "Category", "Rented By", "Rental Date", "Return Date", "Duration (Days)", "Quantity", "Unit Cost", "Total Cost", "Status", "Purpose", "Notes"];
      const rows = exportData.map((o) => [
        `"${(o.item_name || "").replace(/"/g, '""')}"`,
        `"${(o.store_name || "").replace(/"/g, '""')}"`,
        `"${(o.category || "").replace(/"/g, '""')}"`,
        `"${(o.renter?.full_name || "").replace(/"/g, '""')}"`,
        o.rental_date,
        o.return_date || "",
        o.rental_duration_days || 1,
        Number(o.quantity),
        Number(o.rental_cost),
        Number(o.total_cost),
        o.status,
        `"${(o.purpose || "").replace(/"/g, '""')}"`,
        `"${(o.notes || "").replace(/"/g, '""')}"`,
      ]);

      const totalCost = exportData.reduce((sum, o) => sum + Number(o.total_cost), 0);
      const rentedCount = exportData.filter((o) => o.status === "rented").length;
      const returnedCount = exportData.filter((o) => o.status === "returned").length;

      const summaryRows = [
        [],
        ["Summary", "", "", "", "", "", "", "", "", "", "", "", ""],
        [`"Total Rentals"`, `"${exportData.length}"`, "", "", "", "", "", "", "", "", "", "", ""],
        [`"Active (Rented)"`, `"${rentedCount}"`, "", "", "", "", "", "", "", "", "", "", ""],
        [`"Returned"`, `"${returnedCount}"`, "", "", "", "", "", "", "", "", "", "", ""],
        [`"Total Cost"`, `"${formatCurrency(totalCost)}"`, "", "", "", "", "", "", "", "", "", "", ""],
      ];

      const safeName = label.replace(/[^a-zA-Z0-9]/g, "-").toLowerCase();
      const csvContent = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(",")), ...summaryRows.map((r) => r.join(","))].join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `rentals-${safeName}-${new Date().toISOString().split("T")[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast(`Exported ${exportData.length} rental records to CSV.`, "success");
    } catch (err) {
      toast(`Export failed: ${(err as Error).message}`, "error");
    }
  };

  const fetchAuditLog = async (rentalId: string) => {
    setHistoryLoading(true);
    const { data, error } = await supabase
      .from("rental_cost_audit_log")
      .select("*, changer:profiles!rental_cost_audit_log_changed_by_fkey(*)")
      .eq("rental_id", rentalId)
      .order("changed_at", { ascending: false });

    if (error) {
      toast(`Failed to load audit history: ${error.message}`, "error");
    } else if (data) {
      setHistoryEntries((data || []) as (RentalCostAuditLog & { changer?: Profile })[]);
    }
    setHistoryLoading(false);
  };

  const openHistoryModal = (rental: MaterialRental) => {
    setHistoryRental(rental);
    setHistoryModalOpen(true);
    fetchAuditLog(rental.id);
  };

  const profileOptions = profiles.map((p) => ({
    value: p.id,
    label: `${p.full_name || p.email} (${p.role})`,
  }));

  // Helper to compute rental duration text
  const getDurationText = (rental: MaterialRental): string => {
    const days = rental.rental_duration_days || 1;
    return `${days} day${days !== 1 ? "s" : ""}`;
  };

  const getActualRentalDays = (rental: MaterialRental): number => {
    const end = rental.return_date ? new Date(rental.return_date) : new Date();
    const start = new Date(rental.rental_date);
    return Math.max(1, Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) + 1);
  };

  // ─── Breadcrumb ────────────────────────────────────────────────────────

  const Breadcrumb = () => (
    <nav className="flex items-center gap-1.5 text-sm text-black mb-4">
      <button
        onClick={() => { setView("stores"); setSelectedStore(null); setSelectedPurpose(null); }}
        className="flex items-center gap-1 rounded-lg px-2 py-1 hover:bg-gray-100 transition-colors font-medium"
      >
        <Building2 className="h-4 w-4" />
        All Stores
      </button>
      {selectedStore && (
        <>
          <ChevronRight className="h-4 w-4 text-gray-400" />
          <button
            onClick={() => { setView("purposes"); setSelectedPurpose(null); }}
            className={`rounded-lg px-2 py-1 transition-colors font-medium ${
              view === "purposes" || view === "items"
                ? "hover:bg-gray-100"
                : ""
            }`}
          >
            {selectedStore}
          </button>
        </>
      )}
      {selectedPurpose && (
        <>
          <ChevronRight className="h-4 w-4 text-gray-400" />
          <span className="rounded-lg px-2 py-1 font-medium text-indigo-600">
            {selectedPurpose}
          </span>
        </>
      )}
    </nav>
  );

  // ─── Render: Stores Level ──────────────────────────────────────────────

  const renderStoresView = () => {
    const storeEntries = Array.from(storeGroups.entries());
    if (storeEntries.length === 0) {
      return (
        <div className="py-16 text-center text-black">
          <Building2 className="mx-auto mb-3 h-12 w-12 text-gray-300" />
          <p className="text-lg font-medium">
            {search
              ? "No stores match your filters."
              : "No rental records yet."}
          </p>
          <p className="mt-1 text-sm text-gray-500">
            Create your first rental to get started.
          </p>
        </div>
      );
    }

    return (
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {storeEntries.map(([storeName, items]) => {
          const rented = items.filter((i) => i.status === "rented").length;
          const returned = items.filter((i) => i.status === "returned").length;
          const totalCost = items.reduce((sum, i) => sum + Number(i.total_cost), 0);
          const purposes = new Set(items.map((i) => i.purpose)).size;

          return (
            <button
              key={storeName}
              onClick={() => {
                setSelectedStore(storeName);
                setView("purposes");
              }}
              className="group text-left w-full rounded-xl border-2 border-gray-200 bg-white p-5 transition-all hover:border-indigo-300 hover:shadow-lg hover:-translate-y-0.5"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-indigo-50 p-3 transition-colors group-hover:bg-indigo-100">
                    <Store className="h-6 w-6 text-indigo-600" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-black">{storeName}</h3>
                    <p className="text-sm text-gray-500">{items.length} item{items.length !== 1 ? "s" : ""}</p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-gray-300 transition-colors group-hover:text-indigo-500" />
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1">
                  <div className="h-2 w-2 rounded-full bg-amber-500" />
                  <span className="text-xs font-semibold text-amber-700">{rented} Active</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1">
                  <div className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-xs font-semibold text-emerald-700">{returned} Returned</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-purple-50 px-2.5 py-1">
                  <Target className="h-3 w-3 text-purple-600" />
                  <span className="text-xs font-semibold text-purple-700">{purposes} Purpose{purposes !== 1 ? "s" : ""}</span>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-sm">
                {isAdmin && (
                  <span className="font-semibold text-black">{formatCurrency(totalCost)}</span>
                )}
                <span className="text-gray-400 group-hover:text-indigo-500 text-xs font-medium">
                  View purposes →
                </span>
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  // ─── Render: Purposes Level ────────────────────────────────────────────

  const renderPurposesView = () => {
    const purposeEntries = Array.from(purposeGroups.entries());
    if (purposeEntries.length === 0) {
      return (
        <div className="py-12 text-center text-black">
          <Target className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p>No purposes found for this store.</p>
        </div>
      );
    }

    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {purposeEntries.map(([purpose, items]) => {
          const rented = items.filter((i) => i.status === "rented").length;
          const returned = items.filter((i) => i.status === "returned").length;
          const totalCost = items.reduce((sum, i) => sum + Number(i.total_cost), 0);
          const itemNames = [...new Set(items.map((i) => i.item_name))];

          return (
            <button
              key={purpose}
              onClick={() => {
                setSelectedPurpose(purpose);
                setView("items");
              }}
              className="group text-left w-full rounded-xl border-2 border-gray-200 bg-white p-5 transition-all hover:border-indigo-300 hover:shadow-lg hover:-translate-y-0.5"
            >
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl bg-purple-50 p-3 transition-colors group-hover:bg-purple-100">
                    <Target className="h-6 w-6 text-purple-600" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="text-lg font-bold text-black break-words">{purpose}</h3>
                    <p className="text-sm text-gray-500">{items.length} item{items.length !== 1 ? "s" : ""}</p>
                  </div>
                </div>
                <ChevronRight className="h-5 w-5 text-gray-300 transition-colors group-hover:text-purple-500 shrink-0" />
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-2.5 py-1">
                  <div className="h-2 w-2 rounded-full bg-amber-500" />
                  <span className="text-xs font-semibold text-amber-700">{rented} Active</span>
                </div>
                <div className="flex items-center gap-1.5 rounded-lg bg-emerald-50 px-2.5 py-1">
                  <div className="h-2 w-2 rounded-full bg-emerald-500" />
                  <span className="text-xs font-semibold text-emerald-700">{returned} Returned</span>
                </div>
              </div>

              <div className="mt-2">
                <div className="flex flex-wrap gap-1.5">
                  {itemNames.slice(0, 4).map((name) => (
                    <Badge key={name} variant="info">{name}</Badge>
                  ))}
                  {itemNames.length > 4 && (
                    <Badge variant="info">+{itemNames.length - 4} more</Badge>
                  )}
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-sm">
                {isAdmin && (
                  <span className="font-semibold text-black">{formatCurrency(totalCost)}</span>
                )}
                <span className="text-gray-400 group-hover:text-purple-500 text-xs font-medium">
                  View items →
                </span>
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  // ─── Render: Items Level (Table) ───────────────────────────────────────

  const renderItemsView = () => {
    if (purposeItems.length === 0) {
      return (
        <div className="py-12 text-center text-black">
          <Package className="mx-auto mb-3 h-10 w-10 text-gray-300" />
          <p>No items found for this purpose.</p>
        </div>
      );
    }

    return (
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Items for "{selectedPurpose}"
          </CardTitle>
          <span className="text-sm text-black">
            {purposeItems.length} item{purposeItems.length !== 1 ? "s" : ""}
          </span>
        </CardHeader>
        <CardContent className="p-0 sm:p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>Rented By</TableHead>
                <TableHead>Qty</TableHead>
                {isAdmin && <TableHead>Unit Cost</TableHead>}
                {isAdmin && <TableHead>Total</TableHead>}
                <TableHead>Rental Date</TableHead>
                <TableHead>Duration</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {purposeItems.map((item) => {
                const actualDays = getActualRentalDays(item);
                const isOverdue = item.status === "rented" && actualDays > (item.rental_duration_days || 1);

                return (
                  <TableRow key={item.id}>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="font-medium text-black">{item.item_name}</span>
                        {item.category && (
                          <span className="text-xs text-gray-500">{item.category}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <User className="h-3.5 w-3.5 text-black shrink-0" />
                        <span className="text-black">{item.renter?.full_name || "—"}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-black">{Number(item.quantity)}</TableCell>
                    {isAdmin && <TableCell className="text-black">{formatCurrency(Number(item.rental_cost))}</TableCell>}
                    {isAdmin && <TableCell className="font-semibold text-black">{formatCurrency(Number(item.total_cost))}</TableCell>}
                    <TableCell className="text-black whitespace-nowrap">
                      <div className="flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-gray-500 shrink-0" />
                        {formatDate(item.rental_date)}
                      </div>
                      {item.return_date && (
                        <div className="flex items-center gap-1 text-xs text-gray-500 mt-0.5">
                          <RotateCcw className="h-3 w-3 shrink-0" />
                          Return: {formatDate(item.return_date)}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col">
                        <span className="flex items-center gap-1 font-medium text-indigo-700 whitespace-nowrap">
                          <Clock className="h-3.5 w-3.5" />
                          {getDurationText(item)}
                        </span>
                        {actualDays && (
                          <span className="text-xs text-gray-500">
                            Actual: {actualDays}d
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <Badge variant={item.status === "returned" ? "success" : "warning"}>
                          {item.status === "returned" ? "Returned" : "Rented"}
                        </Badge>
                        {isOverdue && (
                          <span className="inline-flex items-center rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-700 whitespace-nowrap">
                            Overdue
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        {item.status === "rented" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleMarkReturned(item)}
                            loading={returningId === item.id}
                            className="bg-emerald-50 border-emerald-300 text-black hover:bg-emerald-100 hover:border-emerald-400"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            <span className="hidden sm:inline">Return</span>
                          </Button>
                        )}
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openEditModal(item)}
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        {isAdmin && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openHistoryModal(item)}
                            title="Cost change history"
                          >
                            <Clock className="h-4 w-4" />
                          </Button>
                        )}
                        {(isAdmin || item.rented_by === userId) && (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => handleDelete(item.id)}
                            className="text-red-500 hover:text-red-700 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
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
              placeholder="Search by item, store, or purpose..."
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
            <Button onClick={() => { resetForm(); setModalOpen(true); }}>
              <Plus className="h-4 w-4" />
              New Rental
            </Button>
          </div>
        </div>

        {/* Status Filter Tabs */}
        <div className="flex gap-2 border-b-2 border-gray-200 pb-px">
          {([
            { value: "all" as const, label: "All Rentals" },
            { value: "rented" as const, label: "Currently Rented" },
            { value: "returned" as const, label: "Returned" },
          ]).map((tab) => (
            <button
              key={tab.value}
              onClick={() => { setStatusFilter(tab.value); }}
              className={`border-b-2 px-4 py-3 text-sm font-medium transition-colors -mb-[2px] ${
                statusFilter === tab.value
                  ? "border-indigo-600 text-black"
                  : "border-transparent text-black hover:text-black"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="p-4 sm:p-6">
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-sm font-medium text-black">Sort:</span>
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as "newest" | "oldest")}
                className="h-10 rounded-lg border-2 border-gray-300 bg-white px-3 text-sm font-medium text-black focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
              </select>

              {view === "stores" && (
                <>
                  <span className="ml-2 text-sm text-black">
                    {filteredRentals.length} record{filteredRentals.length !== 1 ? "s" : ""}
                  </span>

                  <span className="text-sm font-medium text-black ml-4">Category:</span>
                  <select
                    value={categoryFilter}
                    onChange={(e) => { setCategoryFilter(e.target.value); }}
                    className="h-10 rounded-lg border-2 border-gray-300 bg-white px-3 text-sm font-medium text-black focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="all">All Categories</option>
                    {categories.map((cat) => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Summary Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {isAdmin && (
            <Card>
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-black">Total Cost</p>
                    <p className="mt-1 text-3xl font-bold text-black">{formatCurrency(summary.totalCost)}</p>
                  </div>
                  <div className="rounded-xl bg-indigo-50 p-3">
                    <DollarSign className="h-6 w-6 text-black" />
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-black">Currently Rented</p>
                  <p className="mt-1 text-3xl font-bold text-black">{summary.totalRented}</p>
                </div>
                <div className="rounded-xl bg-amber-50 p-3">
                  <Package className="h-6 w-6 text-black" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-black">Returned</p>
                  <p className="mt-1 text-3xl font-bold text-black">{summary.totalReturned}</p>
                </div>
                <div className="rounded-xl bg-emerald-50 p-3">
                  <ArrowLeftRight className="h-6 w-6 text-black" />
                </div>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-black">Total Records</p>
                  <p className="mt-1 text-3xl font-bold text-black">{summary.totalRented + summary.totalReturned}</p>
                </div>
                <div className="rounded-xl bg-blue-50 p-3">
                  <Calendar className="h-6 w-6 text-black" />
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
        ) : rentals.length === 0 ? (
          <Card>
            <CardContent>
              <div className="py-16 text-center text-black">
                <Package className="mx-auto mb-3 h-12 w-12 text-gray-300" />
                <p className="text-lg font-medium">No rental records found.</p>
                <p className="mt-1 text-sm text-gray-500">Create your first rental to get started!</p>
                <Button
                  className="mt-4"
                  onClick={() => { resetForm(); setModalOpen(true); }}
                >
                  <Plus className="h-4 w-4" />
                  New Rental
                </Button>
              </div>
            </CardContent>
          </Card>
        ) : (
          <>
            <Breadcrumb />
            {view === "stores" && renderStoresView()}
            {view === "purposes" && renderPurposesView()}
            {view === "items" && renderItemsView()}
          </>
        )}

        {/* Rental Modal */}
        <Modal
          isOpen={modalOpen}
          onClose={() => { setModalOpen(false); resetForm(); }}
          title={editingRental ? "Edit Rental Record" : "New Rental Record"}
          size="lg"
        >
          <div className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="store-name"
                label="Store Name"
                placeholder="e.g. ABC Equipment Rental"
                value={formStoreName}
                onChange={(e) => {
                  setFormStoreName(e.target.value);
                  if (formErrors.storeName) setFormErrors((prev) => ({ ...prev, storeName: undefined }));
                }}
                required
                error={formErrors.storeName}
              />
              <Input
                id="item-name"
                label="Item Name"
                placeholder="e.g. Projector, Tent, Tools"
                value={formItemName}
                onChange={(e) => {
                  setFormItemName(e.target.value);
                  if (formErrors.itemName) setFormErrors((prev) => ({ ...prev, itemName: undefined }));
                }}
                required
                error={formErrors.itemName}
              />
            </div>

            <Input
              id="category"
              label="Category"
              placeholder="e.g. Electronics, Furniture, Tools, Vehicles"
              value={formCategory}
              onChange={(e) => {
                setFormCategory(e.target.value);
                if (formErrors.category) setFormErrors((prev) => ({ ...prev, category: undefined }));
              }}
              required
              error={formErrors.category}
            />

            <Select
              id="rented-by"
              label="Rented By"
              placeholder="Select person"
              options={profileOptions}
              value={formRentedBy}
              onChange={(e) => {
                setFormRentedBy(e.target.value);
                if (formErrors.rentedBy) setFormErrors((prev) => ({ ...prev, rentedBy: undefined }));
              }}
              required
              error={formErrors.rentedBy}
            />

            <Input
              id="purpose"
              label="Purpose"
              placeholder="e.g. Event setup, Office renovation, etc."
              value={formPurpose}
              onChange={(e) => {
                setFormPurpose(e.target.value);
                if (formErrors.purpose) setFormErrors((prev) => ({ ...prev, purpose: undefined }));
              }}
              required
              error={formErrors.purpose}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                id="quantity"
                label="Quantity"
                type="number"
                step="1"
                min="0.01"
                placeholder="e.g. 2"
                value={formQuantity}
                onChange={(e) => {
                  setFormQuantity(e.target.value);
                  if (formErrors.quantity) setFormErrors((prev) => ({ ...prev, quantity: undefined }));
                }}
                required
                error={formErrors.quantity}
              />
              {isAdmin && (
                <Input
                  id="rental-cost"
                  label="Cost Per Unit ($)"
                  type="number"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={formRentalCost}
                  onChange={(e) => {
                    setFormRentalCost(e.target.value);
                    if (formErrors.rentalCost) setFormErrors((prev) => ({ ...prev, rentalCost: undefined }));
                  }}
                  error={formErrors.rentalCost}
                />
              )}
            </div>

            {/* Rental Duration */}
            <Input
              id="rental-duration"
              label="Rental Duration (Days)"
              type="number"
              step="1"
              min="1"
              placeholder="e.g. 3"
              value={formRentalDurationDays}
              onChange={(e) => {
                setFormRentalDurationDays(e.target.value);
                if (formErrors.rentalDurationDays) setFormErrors((prev) => ({ ...prev, rentalDurationDays: undefined }));
              }}
              required
              error={formErrors.rentalDurationDays}
            />

            {isAdmin && (
              <div className="rounded-xl border-2 border-gray-200 bg-gray-50 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-black">Total Rental Cost</span>
                  <span className="text-xl font-bold text-black">
                    {formatCurrency(calculatedTotal)}
                  </span>
                </div>
                <p className="mt-1 text-xs text-black">
                  {formQuantity || "0"} × ${formRentalCost || "0.00"} per unit
                </p>
              </div>
            )}

            {/* Status toggle */}
            <div className="flex items-center gap-3 rounded-xl border-2 border-gray-200 bg-gray-50 p-3">
              <span className="text-sm font-medium text-black">Status:</span>
              <div className="flex gap-1">
                {([
                  { value: "rented" as const, label: "Currently Rented" },
                  { value: "returned" as const, label: "Returned" },
                ]).map((tab) => (
                  <button
                    key={tab.value}
                    onClick={() => {
                      setFormStatus(tab.value);
                      if (tab.value === "returned" && !formReturnDate) {
                        setFormReturnDate(new Date().toISOString().split("T")[0]);
                      }
                    }}
                    className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-all ${
                      formStatus === tab.value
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
              <Input
                id="rental-date"
                label="Rental Date"
                type="date"
                value={formRentalDate}
                onChange={(e) => setFormRentalDate(e.target.value)}
                required
              />
              {formStatus === "returned" && (
                <Input
                  id="return-date"
                  label="Return Date"
                  type="date"
                  value={formReturnDate}
                  onChange={(e) => setFormReturnDate(e.target.value)}
                  required
                />
              )}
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
                {editingRental ? "Update Rental" : "Create Rental"}
              </Button>
            </div>
          </div>
        </Modal>

        {/* Cost History Modal */}
        <Modal
          isOpen={historyModalOpen}
          onClose={() => { setHistoryModalOpen(false); setHistoryEntries([]); setHistoryRental(null); }}
          title={historyRental ? `Cost History — ${historyRental.item_name}` : "Cost Change History"}
          size="lg"
        >
          <div className="space-y-4">
            {historyLoading ? (
              <div className="space-y-3 py-6">
                {[...Array(3)].map((_, i) => (
                  <div key={i} className="h-16 animate-pulse rounded-lg bg-gray-100" />
                ))}
              </div>
            ) : historyEntries.length === 0 ? (
              <div className="py-12 text-center text-black">
                <Clock className="mx-auto mb-2 h-8 w-8 text-gray-300" />
                <p className="text-sm text-gray-500">No cost changes recorded for this item.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {historyEntries.map((entry) => (
                  <div
                    key={entry.id}
                    className="rounded-xl border-2 border-gray-200 bg-white p-4 transition-all hover:border-indigo-200"
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <div className="rounded-lg bg-indigo-50 p-1.5">
                          <DollarSign className="h-4 w-4 text-indigo-600" />
                        </div>
                        <div>
                          <span className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                            {entry.action === "cost_created" ? "Initial Cost Set" : "Cost Updated"}
                          </span>
                          <p className="text-xs text-gray-400">
                            {formatDate(entry.changed_at)} • {entry.changer?.full_name || "Unknown"}
                          </p>
                        </div>
                      </div>
                      <span className="text-xs text-gray-400">
                        {new Date(entry.changed_at).toLocaleTimeString()}
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-sm">
                      <div className="flex-1">
                        <span className="text-gray-500">Unit Cost:</span>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-gray-400 line-through">{formatCurrency(Number(entry.old_rental_cost))}</span>
                          <span className="text-gray-400">→</span>
                          <span className="font-semibold text-black">{formatCurrency(Number(entry.new_rental_cost))}</span>
                        </div>
                      </div>
                      <div className="h-8 w-px bg-gray-200" />
                      <div className="flex-1">
                        <span className="text-gray-500">Total Cost:</span>
                        <div className="flex items-center gap-2 mt-0.5">
                          <span className="text-gray-400 line-through">{formatCurrency(Number(entry.old_total_cost))}</span>
                          <span className="text-gray-400">→</span>
                          <span className="font-semibold text-black">{formatCurrency(Number(entry.new_total_cost))}</span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Modal>
      </div>
    </AppShell>
  );
}
