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
  ChevronLeft,
  ChevronRight,
  Store,
  ArrowLeftRight,
  DollarSign,
  Download,
  Calendar,
  RotateCcw,
} from "lucide-react";
import { useEffect, useState } from "react";
import type { MaterialRental, Profile } from "@/lib/types";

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
}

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

  // Filter state
  const [statusFilter, setStatusFilter] = useState<"all" | "rented" | "returned">("all");
  const [sortOrder, setSortOrder] = useState<"newest" | "oldest">("newest");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [categories, setCategories] = useState<string[]>([]);

  // Pagination state
  const [currentPage, setCurrentPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const pageSize = 10;
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));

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
  const [formStatus, setFormStatus] = useState<"rented" | "returned">("rented");
  const [formNotes, setFormNotes] = useState("");

  const calculatedTotal = parseFloat(formQuantity || "0") * parseFloat(formRentalCost || "0");

  const supabase = createClient();
  const { toast } = useToast();
  const isAdmin = role === "admin";

  const fetchRentals = async (page: number, term: string) => {
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;

    let query = supabase
      .from("material_rentals")
      .select("*, renter:profiles!material_rentals_rented_by_fkey(*)", {
        count: "exact",
      })
      .order("rental_date", { ascending: sortOrder === "newest" ? false : true })
      .range(from, to);

    if (statusFilter !== "all") {
      query = query.eq("status", statusFilter);
    }

    if (categoryFilter !== "all") {
      query = query.eq("category", categoryFilter);
    }

    if (term) {
      query = query.or(
        `item_name.ilike.%${term}%,store_name.ilike.%${term}%,purpose.ilike.%${term}%,category.ilike.%${term}%`
      );
    }

    const { data, count, error } = await query;
    if (error) {
      toast(`Failed to load rentals: ${error.message}`, "error");
      return [];
    }
    if (data) {
      setRentals(data as any);
      setTotalCount(count || 0);
    }
    return data || [];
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

  // Fetch rentals and summary whenever filters/page/search change
  useEffect(() => {
    setLoading(true);

    // Fetch summary totals (unpaginated)
    let summaryQuery = supabase
      .from("material_rentals")
      .select("total_cost, status");

    if (statusFilter !== "all") {
      summaryQuery = summaryQuery.eq("status", statusFilter);
    }

    summaryQuery.then(({ data, error }) => {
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

    fetchRentals(currentPage, search).finally(() => setLoading(false));
  }, [statusFilter, categoryFilter, sortOrder, search, currentPage]);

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
    if (!formRentalCost) {
      errors.rentalCost = "Rental cost is required";
    } else if (isNaN(parseFloat(formRentalCost)) || parseFloat(formRentalCost) < 0) {
      errors.rentalCost = "Enter a valid non-negative number";
    }
    if (!formPurpose.trim()) errors.purpose = "Purpose is required";
    if (!formRentedBy) errors.rentedBy = "Please select who rented it";

    setFormErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const clearFormErrors = () => setFormErrors({});

  const resetForm = () => {
    setFormStoreName("");
    setFormItemName("");
    setFormCategory("");
    setFormQuantity("");
    setFormRentalCost("");
    setFormPurpose("");
    setFormRentedBy(userId);
    setFormRentalDate(new Date().toISOString().split("T")[0]);
    setFormReturnDate("");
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
    setFormStatus(rental.status);
    setFormNotes(rental.notes || "");
    clearFormErrors();
    setModalOpen(true);
  };

  const handleSave = async () => {
    if (!validateForm()) return;

    setSaving(true);
    const quantity = parseFloat(formQuantity);
    const rentalCost = parseFloat(formRentalCost);
    const totalCost = quantity * rentalCost;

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
      status: formStatus,
      notes: formNotes,
    };

    if (editingRental) {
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
      setSaving(false);
      setModalOpen(false);
      resetForm();
      fetchCategories();
      fetchRentals(currentPage, search);
    } else {
      const { error } = await supabase.from("material_rentals").insert(rentalData);

      if (error) {
        toast(`Failed to create rental: ${error.message}`, "error");
        setSaving(false);
        return;
      }

      toast("Rental created successfully", "success");
      setSaving(false);
      setModalOpen(false);
      resetForm();
      fetchCategories();
      setCurrentPage(1);
    }
  };

  const handleMarkReturned = async (rental: MaterialRental) => {
    const today = new Date().toISOString().split("T")[0];
    setReturningId(rental.id);

    const { error } = await supabase
      .from("material_rentals")
      .update({
        status: "returned",
        return_date: today,
      })
      .eq("id", rental.id);

    setReturningId(null);

    if (error) {
      toast(`Failed to mark as returned: ${error.message}`, "error");
      return;
    }

    toast(`"${rental.item_name}" marked as returned.`, "success");
    fetchCategories();
    fetchRentals(currentPage, search);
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

    if (rentals.length <= 1 && currentPage > 1) {
      setCurrentPage((p) => p - 1);
    } else {
      fetchRentals(currentPage, search);
    }
  };

  const handleExportCSV = async () => {
    try {
      toast("Preparing export...", "info");

      let query = supabase
        .from("material_rentals")
        .select("*, renter:profiles!material_rentals_rented_by_fkey(*)")
        .order("rental_date", { ascending: false });

      if (statusFilter !== "all") {
        query = query.eq("status", statusFilter);
      }

      const { data, error } = await query;
      if (error) {
        toast(`Failed to export: ${error.message}`, "error");
        return;
      }

      if (!data || data.length === 0) {
        toast("No data to export.", "error");
        return;
      }

      const headers = ["Item", "Store", "Category", "Rented By", "Rental Date", "Return Date", "Quantity", "Unit Cost", "Total Cost", "Status", "Purpose", "Notes"];
      const rows = data.map((o: any) => [
        `"${(o.item_name || "").replace(/"/g, '""')}"`,
        `"${(o.store_name || "").replace(/"/g, '""')}"`,
        `"${(o.category || "").replace(/"/g, '""')}"`,
        `"${(o.renter?.full_name || "").replace(/"/g, '""')}"`,
        o.rental_date,
        o.return_date || "",
        Number(o.quantity),
        Number(o.rental_cost),
        Number(o.total_cost),
        o.status,
        `"${(o.purpose || "").replace(/"/g, '""')}"`,
        `"${(o.notes || "").replace(/"/g, '""')}"`,
      ]);

      const totalCost = data.reduce((sum: number, o: any) => sum + Number(o.total_cost), 0);
      const rentedCount = data.filter((o: any) => o.status === "rented").length;
      const returnedCount = data.filter((o: any) => o.status === "returned").length;

      const summaryRows = [
        [],
        ["Summary", "", "", "", "", "", "", "", "", "", ""],
        [`"Total Rentals"`, `"${data.length}"`, "", "", "", "", "", "", "", "", ""],
        [`"Active (Rented)"`, `"${rentedCount}"`, "", "", "", "", "", "", "", "", ""],
        [`"Returned"`, `"${returnedCount}"`, "", "", "", "", "", "", "", "", ""],
        [`"Total Cost"`, `"${formatCurrency(totalCost)}"`, "", "", "", "", "", "", "", "", ""],
      ];

      const csvContent = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(",")), ...summaryRows.map((r) => r.join(","))].join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `material-rentals-${new Date().toISOString().split("T")[0]}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast(`Exported ${data.length} rental records to CSV.`, "success");
    } catch (err) {
      toast(`Export failed: ${(err as Error).message}`, "error");
    }
  };

  const profileOptions = profiles.map((p) => ({
    value: p.id,
    label: `${p.full_name || p.email} (${p.role})`,
  }));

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
              onChange={(e) => {
                setSearch(e.target.value);
                setCurrentPage(1);
              }}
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
              onClick={() => { setStatusFilter(tab.value); setCurrentPage(1); }}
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

              <span className="ml-2 text-sm text-black">
                {totalCount} record{totalCount !== 1 ? "s" : ""}
              </span>

              <span className="text-sm font-medium text-black ml-4">Category:</span>
              <select
                value={categoryFilter}
                onChange={(e) => { setCategoryFilter(e.target.value); setCurrentPage(1); }}
                className="h-10 rounded-lg border-2 border-gray-300 bg-white px-3 text-sm font-medium text-black focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
              >
                <option value="all">All Categories</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>{cat}</option>
                ))}
              </select>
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
                  <p className="mt-1 text-3xl font-bold text-black">{formatCurrency(summary.totalCost)}</p>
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

        {/* Rentals Table */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Rental Records</CardTitle>
            {!loading && totalCount > 0 && (
              <span className="text-sm text-black">
                {totalCount} record{totalCount !== 1 ? "s" : ""}
              </span>
            )}
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-3">
                {[...Array(5)].map((_, i) => (
                  <div key={i} className="h-12 animate-pulse rounded-lg bg-gray-100" />
                ))}
              </div>
            ) : rentals.length === 0 ? (
              <div className="py-12 text-center text-black">
                <Package className="mx-auto mb-2 h-8 w-8 text-black" />
                <p>
                  {search
                    ? "No rentals match your search."
                    : "No rental records found. Create your first rental!"}
                </p>
              </div>
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Item</TableHead>
                      <TableHead>Store</TableHead>
                      <TableHead>Category</TableHead>
                      <TableHead>Rented By</TableHead>
                      <TableHead>Rental Date</TableHead>
                      <TableHead>Return Date</TableHead>
                      <TableHead>Qty</TableHead>
                      <TableHead>Total Cost</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Purpose</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rentals.map((rental) => (
                      <TableRow key={rental.id}>
                        <TableCell className="font-medium text-black">
                          {rental.item_name}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Store className="h-3.5 w-3.5 text-black" />
                            <span className="font-medium text-black">{rental.store_name}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          {rental.category ? (
                            <Badge variant="info">{rental.category}</Badge>
                          ) : (
                            <span className="text-sm text-black">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <User className="h-3.5 w-3.5 text-black" />
                            <span className="font-medium text-black">{rental.renter?.full_name || "—"}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-black">
                          {formatDate(rental.rental_date)}
                        </TableCell>
                        <TableCell className="text-black">
                          {rental.return_date ? formatDate(rental.return_date) : "—"}
                        </TableCell>
                        <TableCell className="text-black">
                          {Number(rental.quantity)}
                        </TableCell>
                        <TableCell className="font-semibold text-black">
                          {formatCurrency(Number(rental.total_cost))}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={rental.status === "returned" ? "success" : "warning"}
                          >
                            {rental.status === "returned" ? "Returned" : "Rented"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <span className="text-sm text-black max-w-[120px] truncate block" title={rental.purpose}>
                            {rental.purpose || "—"}
                          </span>
                        </TableCell>
                        <TableCell className="text-right text-black">
                          <div className="flex items-center justify-end gap-1">
                            {rental.status === "rented" && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleMarkReturned(rental)}
                                loading={returningId === rental.id}
                                className="bg-emerald-50 border-emerald-300 text-black hover:bg-emerald-100 hover:border-emerald-400"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span className="hidden sm:inline">Return</span>
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openEditModal(rental)}
                            >
                              <Edit2 className="h-4 w-4" />
                            </Button>
                            {(isAdmin || rental.rented_by === userId) && (
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => handleDelete(rental.id)}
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

                {/* Pagination */}
                <div className="flex flex-col items-center justify-between gap-3 border-t-2 border-gray-200 px-2 pt-4 sm:flex-row">
                  <p className="text-sm text-black">
                    Showing {(currentPage - 1) * pageSize + 1}–
                    {Math.min(currentPage * pageSize, totalCount)} of{" "}
                    {totalCount} records
                  </p>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      disabled={currentPage <= 1}
                    >
                      <ChevronLeft className="h-4 w-4" />
                      Previous
                    </Button>

                    <div className="hidden sm:flex items-center gap-1">
                      {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                        let pageNum: number;
                        if (totalPages <= 5) {
                          pageNum = i + 1;
                        } else if (currentPage <= 3) {
                          pageNum = i + 1;
                        } else if (currentPage >= totalPages - 2) {
                          pageNum = totalPages - 4 + i;
                        } else {
                          pageNum = currentPage - 2 + i;
                        }
                        return (
                          <button
                            key={pageNum}
                            onClick={() => setCurrentPage(pageNum)}
                            className={`flex h-8 w-8 items-center justify-center rounded-lg text-sm font-medium transition-colors ${
                              currentPage === pageNum
                                ? "bg-indigo-600 text-black"
                                : "text-black hover:bg-gray-100"
                            }`}
                          >
                            {pageNum}
                          </button>
                        );
                      })}
                    </div>

                    <span className="text-sm text-black sm:hidden">
                      Page {currentPage} of {totalPages}
                    </span>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      disabled={currentPage >= totalPages}
                    >
                      Next
                      <ChevronRight className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>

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
                required
                error={formErrors.rentalCost}
              />
            </div>

            {/* Calculated total */}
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
      </div>
    </AppShell>
  );
}
