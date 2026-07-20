"use client";

import { AppShell } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  Calendar,
  DollarSign,
  TrendingUp,
  AlertTriangle,
  Building2,
  ChevronLeft,
  ChevronRight,
  BarChart3,
  Download,
  PieChart as PieChartIcon,
} from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { useEffect, useState } from "react";
import type { Order, Restaurant, ReportFilters } from "@/lib/types";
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

interface ReportsClientProps {
  userId: string;
  role: string;
  userName: string;
  initialRestaurants: Restaurant[];
}

type Period = "daily" | "weekly" | "monthly" | "custom";

export function ReportsClient({
  userId,
  role,
  userName,
  initialRestaurants,
}: ReportsClientProps) {
  const [restaurants] = useState<Restaurant[]>(initialRestaurants);
  const [allOrders, setAllOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  // Filter state (lazily initialized from localStorage)
  const [period, setPeriod] = useState<Period>(() => {
    if (typeof window === "undefined") return "daily";
    try {
      const saved = localStorage.getItem("reports-filters");
      if (saved) return JSON.parse(saved).period || "daily";
    } catch {}
    return "daily";
  });
  const [selectedRestaurant, setSelectedRestaurant] = useState<string>(() => {
    if (typeof window === "undefined") return "all";
    try {
      const saved = localStorage.getItem("reports-filters");
      if (saved) return JSON.parse(saved).selectedRestaurant || "all";
    } catch {}
    return "all";
  });
  const [dateAnchor, setDateAnchor] = useState<Date>(() => {
    if (typeof window === "undefined") return new Date();
    try {
      const saved = localStorage.getItem("reports-filters");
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
      const saved = localStorage.getItem("reports-filters");
      if (saved) return JSON.parse(saved).customStart || format(new Date(Date.now() - 7 * 86400000), "yyyy-MM-dd");
    } catch {}
    return format(new Date(Date.now() - 7 * 86400000), "yyyy-MM-dd");
  });
  const [customEnd, setCustomEnd] = useState(() => {
    if (typeof window === "undefined") return format(new Date(), "yyyy-MM-dd");
    try {
      const saved = localStorage.getItem("reports-filters");
      if (saved) return JSON.parse(saved).customEnd || format(new Date(), "yyyy-MM-dd");
    } catch {}
    return format(new Date(), "yyyy-MM-dd");
  });
  const [tabView, setTabView] = useState<"overview" | "per-restaurant">("overview");
  const [purchaseType, setPurchaseType] = useState<"all" | "restaurant" | "catering">(() => {
    if (typeof window === "undefined") return "all";
    try {
      const saved = localStorage.getItem("reports-filters");
      if (saved) return JSON.parse(saved).purchaseType || "all";
    } catch {}
    return "all";
  });
  const [dateError, setDateError] = useState("");

  const supabase = createClient();
  const { toast } = useToast();

  // Persist filter preferences to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(
        "reports-filters",
        JSON.stringify({
          period,
          dateAnchor: dateAnchor.toISOString(),
          customStart,
          customEnd,
          selectedRestaurant,
          purchaseType,
        })
      );
    } catch {}
  }, [period, dateAnchor, customStart, customEnd, selectedRestaurant, purchaseType]);

  useEffect(() => {
    fetchAllOrders();
  }, []);

  const fetchAllOrders = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("orders")
      .select("*, restaurant:restaurants(*)")
      .order("order_date", { ascending: false });

    if (error) {
      toast(`Failed to load orders: ${error.message}`, "error");
      setLoading(false);
      return;
    }
    if (data) setAllOrders(data as any);
    setLoading(false);
  };

  const getDateRange = (): { start: Date; end: Date } => {
    switch (period) {
      case "daily":
        return {
          start: startOfDay(dateAnchor),
          end: endOfDay(dateAnchor),
        };
      case "weekly":
        return {
          start: startOfWeek(dateAnchor, { weekStartsOn: 1 }),
          end: endOfWeek(dateAnchor, { weekStartsOn: 1 }),
        };
      case "monthly":
        return {
          start: startOfMonth(dateAnchor),
          end: endOfMonth(dateAnchor),
        };
      case "custom":
        return {
          start: startOfDay(new Date(customStart)),
          end: endOfDay(new Date(customEnd)),
        };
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
    // Don't allow navigating into the future
    if (direction === "next" && newDate > new Date()) return;
    setDateAnchor(newDate);
  };

  const getPeriodLabel = () => {
    const { start, end } = getDateRange();
    if (period === "daily") return format(start, "EEEE, MMMM d, yyyy");
    if (period === "weekly")
      return `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}`;
    if (period === "monthly") return format(start, "MMMM yyyy");
    return `${format(start, "MMM d")} – ${format(end, "MMM d, yyyy")}`;
  };

  const filteredOrders = allOrders.filter((o) => {
    const { start, end } = getDateRange();
    const orderDate = new Date(o.order_date);
    const inDateRange = orderDate >= start && orderDate <= end;
    const matchesRestaurant =
      selectedRestaurant === "all" || o.restaurant_id === selectedRestaurant;
    const matchesType =
      purchaseType === "all" || o.purchase_type === purchaseType;
    return inDateRange && matchesRestaurant && matchesType;
  });

  // Base-filtered orders for tab counts (date + restaurant, but NOT purchase type)
  const baseForCounts = allOrders.filter((o) => {
    const { start, end } = getDateRange();
    const orderDate = new Date(o.order_date);
    const inDateRange = orderDate >= start && orderDate <= end;
    const matchesRestaurant =
      selectedRestaurant === "all" || o.restaurant_id === selectedRestaurant;
    return inDateRange && matchesRestaurant;
  });
  const tabCounts = {
    all: baseForCounts.length,
    restaurant: baseForCounts.filter((o) => o.purchase_type === "restaurant").length,
    catering: baseForCounts.filter((o) => o.purchase_type === "catering").length,
  };

  const computeSummary = (orders: Order[]) => {
    const totalPaid = orders
      .filter((o) => o.status === "paid")
      .reduce((sum, o) => sum + Number(o.amount), 0);
    const totalUnpaid = orders
      .filter((o) => o.status === "unpaid")
      .reduce((sum, o) => sum + Number(o.amount), 0);
    return {
      totalPaid,
      totalUnpaid,
      total: totalPaid + totalUnpaid,
      paidCount: orders.filter((o) => o.status === "paid").length,
      unpaidCount: orders.filter((o) => o.status === "unpaid").length,
      totalOrders: orders.length,
    };
  };

  const summary = computeSummary(filteredOrders);

  const restaurantSummaries = selectedRestaurant === "all"
    ? restaurants
        .map((r) => ({
          restaurant: r,
          orders: filteredOrders.filter((o) => o.restaurant_id === r.id),
          ...computeSummary(
            filteredOrders.filter((o) => o.restaurant_id === r.id)
          ),
        }))
        .filter((r) => r.totalOrders > 0)
    : [];

  // Chart data
  const typeBreakdownData = [
    {
      name: "Restaurant",
      value: filteredOrders
        .filter((o) => o.purchase_type === "restaurant")
        .reduce((sum, o) => sum + Number(o.amount), 0),
      color: "#6366f1",
    },
    {
      name: "Catering",
      value: filteredOrders
        .filter((o) => o.purchase_type === "catering")
        .reduce((sum, o) => sum + Number(o.amount), 0),
      color: "#3b82f6",
    },
  ];

  const statusBreakdownData = [
    {
      name: "Paid",
      value: summary.totalPaid,
      color: "#10b981",
    },
    {
      name: "Unpaid",
      value: summary.totalUnpaid,
      color: "#f59e0b",
    },
  ];

  const restaurantChartData = restaurantSummaries
    .map((rs) => ({
      name: rs.restaurant.name,
      Total: rs.total,
      Paid: rs.totalPaid,
      Unpaid: rs.totalUnpaid,
    }))
    .sort((a, b) => b.Total - a.Total);

  // 30-day daily trend data (from all orders, independent of filters)
  const dailyTrendData = (() => {
    const days: { date: string; fullDate: string; Total: number; Restaurant: number; Catering: number }[] = [];
    const today = new Date();
    for (let i = 29; i >= 0; i--) {
      const day = addDays(today, -i);
      const dateStr = format(day, "yyyy-MM-dd");
      const label = format(day, "MMM d");
      const dayOrders = allOrders.filter((o) => o.order_date === dateStr);
      days.push({
        date: label,
        fullDate: dateStr,
        Total: dayOrders.reduce((sum, o) => sum + Number(o.amount), 0),
        Restaurant: dayOrders
          .filter((o) => o.purchase_type === "restaurant")
          .reduce((sum, o) => sum + Number(o.amount), 0),
        Catering: dayOrders
          .filter((o) => o.purchase_type === "catering")
          .reduce((sum, o) => sum + Number(o.amount), 0),
      });
    }
    return days;
  })();

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="rounded-lg border-2 border-gray-200 bg-white p-3 shadow-lg">
          <p className="text-sm font-medium text-black">{payload[0].name}</p>
          <p className="text-sm font-bold text-black">
            {formatCurrency(payload[0].value)}
          </p>
        </div>
      );
    }
    return null;
  };

  const summaryCards = [
    {
      title: "Total Cost",
      value: formatCurrency(summary.total),
      icon: DollarSign,
      color: "text-gray-600",
      bg: "bg-gray-50",
    },
    {
      title: "Paid Expenses",
      value: formatCurrency(summary.totalPaid),
      icon: TrendingUp,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
    },
    {
      title: "Unpaid Expenses",
      value: formatCurrency(summary.totalUnpaid),
      icon: AlertTriangle,
      color: "text-amber-600",
      bg: "bg-amber-50",
    },
    {
      title: "Total Orders",
      value: summary.totalOrders.toString(),
      icon: BarChart3,
      color: "text-indigo-600",
      bg: "bg-indigo-50",
    },
  ];

  const handleExportCSV = () => {
    if (filteredOrders.length === 0) {
      toast("No data to export for this period.", "error");
      return;
    }

    try {
      const headers = ["Item", "Restaurant", "Date", "Qty", "Unit Price", "Total", "Status", "Type", "Notes"];
      const rows = filteredOrders.map((o: any) => [
        `"${(o.item_name || "").replace(/"/g, '""')}"`,
        `"${(o.restaurant?.name || "").replace(/"/g, '""')}"`,
        o.order_date,
        Number(o.item_amount),
        Number(o.item_cost_per_amount),
        Number(o.amount),
        o.status,
        o.purchase_type,
        `"${(o.notes || "").replace(/"/g, '""')}"`,
      ]);

      const restaurantTotal = filteredOrders.filter((o) => o.purchase_type === "restaurant").reduce((sum, o) => sum + Number(o.amount), 0);
      const cateringTotal = filteredOrders.filter((o) => o.purchase_type === "catering").reduce((sum, o) => sum + Number(o.amount), 0);

      const summaryRows = [
        [],
        ["Summary", "", "", "", "", "", "", "", ""],
        [`"Total Cost"`, `"${formatCurrency(summary.total)}"`, "", "", "", "", "", "", ""],
        [`"Total Paid"`, `"${formatCurrency(summary.totalPaid)}"`, "", "", "", "", "", "", ""],
        [`"Total Unpaid"`, `"${formatCurrency(summary.totalUnpaid)}"`, "", "", "", "", "", "", ""],
        [`"Restaurant Purchases"`, `"${formatCurrency(restaurantTotal)}"`, "", "", "", "", "", "", ""],
        [`"Catering Services"`, `"${formatCurrency(cateringTotal)}"`, "", "", "", "", "", "", ""],
      ];

      const csvContent = "\uFEFF" + [headers.join(","), ...rows.map((r) => r.join(",")), ...summaryRows.map((r) => r.join(","))].join("\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", `reports-${getPeriodLabel().replace(/[\s,–]+/g, "-")}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast(`Exported ${filteredOrders.length} orders to CSV.`, "success");
    } catch (err) {
      toast(`Export failed: ${(err as Error).message}`, "error");
    }
  };

  const handleResetFilters = () => {
    try {
      localStorage.removeItem("reports-filters");
    } catch {}
    setPeriod("daily");
    setDateAnchor(new Date());
    setCustomStart(format(new Date(Date.now() - 7 * 86400000), "yyyy-MM-dd"));
    setCustomEnd(format(new Date(), "yyyy-MM-dd"));
    setSelectedRestaurant("all");
    setPurchaseType("all");
    setDateError("");
  };

  const periodTabs: { value: Period; label: string }[] = [
    { value: "daily", label: "Daily" },
    { value: "weekly", label: "Weekly" },
    { value: "monthly", label: "Monthly" },
    { value: "custom", label: "Custom" },
  ];

  return (
    <AppShell userRole={role} userName={userName}>
      <div className="space-y-6">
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
                {tab.value === "all" ? tabCounts.all : tab.value === "restaurant" ? tabCounts.restaurant : tabCounts.catering}
              </span>
            </button>
          ))}
        </div>

        {/* Period Selector */}
        <Card>
          <CardContent className="p-4 sm:p-6">
            <div className="flex flex-col gap-4">
              {/* Period Tabs */}
              <div className="flex flex-wrap gap-2">
                {periodTabs.map((tab) => (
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

                {/* Restaurant Filter */}
                <div className="ml-auto">
                  <select
                    value={selectedRestaurant}
                    onChange={(e) => setSelectedRestaurant(e.target.value)}
                    className="h-11 rounded-lg border-2 border-gray-300 bg-white px-3 text-base font-medium text-black focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  >
                    <option value="all">All Restaurants</option>
                    {restaurants.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Export Button */}
        <div className="flex justify-end">
          <Button variant="outline" onClick={handleExportCSV} disabled={filteredOrders.length === 0}>
            <Download className="h-4 w-4" />
            Export CSV
          </Button>
        </div>

        {/* Summary Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {summaryCards.map((card) => {
            const Icon = card.icon;
            return (
              <Card key={card.title}>
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wider text-black">
                        {card.title}
                      </p>
                      <p className="mt-1 text-3xl font-bold text-black">
                        {card.value}
                      </p>
                    </div>
                    <div className={`rounded-xl ${card.bg} p-3`}>
                      <Icon className={`h-6 w-6 ${card.color}`} />
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* 30-Day Cost Trend Line Chart */}
        {allOrders.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5 text-indigo-600" />
                30-Day Cost Trend
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={dailyTrendData}
                    margin={{ top: 10, right: 30, left: 20, bottom: 10 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis
                      dataKey="date"
                      tick={{ fill: "#000", fontSize: 11 }}
                      interval="preserveStartEnd"
                      minTickGap={40}
                    />
                    <YAxis tick={{ fill: "#000", fontSize: 12 }} />
                    <Tooltip
                      content={({ active, payload, label }: any) => {
                        if (active && payload && payload.length) {
                          return (
                            <div className="rounded-lg border-2 border-gray-200 bg-white p-3 shadow-lg">
                              <p className="text-sm font-medium text-black mb-1">{label}</p>
                              {payload.map((entry: any, idx: number) => (
                                <p
                                  key={idx}
                                  className="text-sm font-semibold"
                                  style={{ color: entry.color }}
                                >
                                  {entry.name}: {formatCurrency(entry.value)}
                                </p>
                              ))}
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Legend
                      verticalAlign="top"
                      formatter={(value: string) => (
                        <span className="text-sm font-medium text-black">{value}</span>
                      )}
                    />
                    <Line
                      type="monotone"
                      dataKey="Total"
                      stroke="#6366f1"
                      strokeWidth={2.5}
                      dot={{ r: 3, fill: "#6366f1" }}
                      activeDot={{ r: 5, fill: "#6366f1" }}
                    />
                    <Line
                      type="monotone"
                      dataKey="Restaurant"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      dot={{ r: 2, fill: "#3b82f6" }}
                      activeDot={{ r: 4 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="Catering"
                      stroke="#0ea5e9"
                      strokeWidth={2}
                      dot={{ r: 2, fill: "#0ea5e9" }}
                      activeDot={{ r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Period-Filtered Charts Section */}
        {filteredOrders.length > 0 && (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Per-Restaurant Bar Chart */}
            {restaurantChartData.length > 1 && selectedRestaurant === "all" && (
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <Building2 className="h-5 w-5 text-indigo-600" />
                    Per-Restaurant Cost Comparison
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={restaurantChartData}
                        margin={{ top: 10, right: 30, left: 20, bottom: 60 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                        <XAxis
                          dataKey="name"
                          tick={{ fill: "#000", fontSize: 12 }}
                          angle={-25}
                          textAnchor="end"
                          height={70}
                        />
                        <YAxis tick={{ fill: "#000", fontSize: 12 }} />
                        <Tooltip
                          content={({ active, payload, label }: any) => {
                            if (active && payload && payload.length) {
                              return (
                                <div className="rounded-lg border-2 border-gray-200 bg-white p-3 shadow-lg">
                                  <p className="text-sm font-medium text-black">{label}</p>
                                  {payload.map((entry: any, idx: number) => (
                                    <p
                                      key={idx}
                                      className="text-sm font-semibold"
                                      style={{ color: entry.color }}
                                    >
                                      {entry.name}: {formatCurrency(entry.value)}
                                    </p>
                                  ))}
                                </div>
                              );
                            }
                            return null;
                          }}
                        />
                        <Legend
                          verticalAlign="top"
                          formatter={(value: string) => (
                            <span className="text-sm font-medium text-black">{value}</span>
                          )}
                        />
                        <Bar dataKey="Total" fill="#6366f1" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Paid" fill="#10b981" radius={[4, 4, 0, 0]} />
                        <Bar dataKey="Unpaid" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            )}
            {/* Cost by Type Chart */}
            {purchaseType === "all" && (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <PieChartIcon className="h-5 w-5 text-indigo-600" />
                    Cost by Type
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={typeBreakdownData}
                          cx="50%"
                          cy="50%"
                          innerRadius={55}
                          outerRadius={85}
                          paddingAngle={4}
                          dataKey="value"
                        >
                          {typeBreakdownData.map((entry, index) => (
                            <Cell key={`type-${index}`} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip content={<CustomTooltip />} />
                        <Legend
                          verticalAlign="bottom"
                          formatter={(value: string) => (
                            <span className="text-sm font-medium text-black">
                              {value}
                            </span>
                          )}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Payment Status Chart */}
            <Card className={purchaseType !== "all" ? "lg:col-span-2" : ""}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5 text-emerald-600" />
                  Payment Status
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-72">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusBreakdownData}
                        cx="50%"
                        cy="50%"
                        innerRadius={55}
                        outerRadius={85}
                        paddingAngle={4}
                        dataKey="value"
                      >
                        {statusBreakdownData.map((entry, index) => (
                          <Cell key={`status-${index}`} fill={entry.color} />
                        ))}
                      </Pie>
                      <Tooltip content={<CustomTooltip />} />
                      <Legend
                        verticalAlign="bottom"
                        formatter={(value: string) => (
                          <span className="text-sm font-medium text-black">
                            {value}
                          </span>
                        )}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Tab View: Overview vs Per-Restaurant */}
        <div className="flex gap-2 border-b-2 border-gray-200">
          <button
            onClick={() => setTabView("overview")}
            className={`border-b-2 px-4 py-3 text-sm font-medium transition-colors -mb-[2px] ${
              tabView === "overview"
                ? "border-indigo-600 text-black"
                : "border-transparent text-black hover:text-black"
            }`}
          >
            Order Details
          </button>
          <button
            onClick={() => setTabView("per-restaurant")}
            className={`border-b-2 px-4 py-3 text-sm font-medium transition-colors -mb-[2px] ${
              tabView === "per-restaurant"
                ? "border-indigo-600 text-black"
                : "border-transparent text-black hover:text-black"
            }`}
          >
            Per Restaurant
          </button>
        </div>

        {/* Order Details Tab */}
        {tabView === "overview" && (
          <Card>
            <CardHeader>
              <CardTitle>Orders in Period</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="space-y-3">
                  {[...Array(3)].map((_, i) => (
                    <div
                      key={i}
                      className="h-12 animate-pulse rounded-lg bg-gray-100"
                    />
                  ))}
                </div>
              ) : filteredOrders.length === 0 ? (
                <div className="py-8 text-center text-black">
                  <Calendar className="mx-auto mb-2 h-8 w-8 text-black" />
                  <p>No orders found for this period.</p>
                </div>
              ) : (
                <div className="divide-y divide-gray-100">
                  {filteredOrders.map((order) => (
                    <div
                      key={order.id}
                      className="flex flex-wrap items-center justify-between gap-2 py-3"
                    >
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gray-100">
                          <Building2 className="h-4 w-4 text-black" />
                        </div>
                        <div>
                          <p className="text-sm font-medium text-black">
                            {order.item_name}
                          </p>
                          <p className="text-xs text-black">
                            {(order as any).restaurant?.name} &middot;{" "}
                            {formatDate(order.order_date)}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-semibold text-black">
                          {formatCurrency(Number(order.amount))}
                        </span>
                        <Badge
                          variant={
                            order.status === "paid" ? "success" : "warning"
                          }
                        >
                          {order.status}
                        </Badge>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* Per-Restaurant Tab */}
        {tabView === "per-restaurant" && (
          <div className="space-y-4">
            {loading ? (
              <div className="space-y-3">
                {[...Array(3)].map((_, i) => (
                  <div
                    key={i}
                    className="h-24 animate-pulse rounded-xl bg-gray-100"
                  />
                ))}
              </div>
            ) : selectedRestaurant !== "all" ? (
              /* Single restaurant view when restaurant filter is active */
              <Card>
                <CardHeader>
                  <CardTitle>
                    {restaurants.find((r) => r.id === selectedRestaurant)?.name}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div className="rounded-xl bg-gray-50 p-4 text-center">                        <p className="text-sm text-black">Total</p>
                      <p className="text-xl font-bold text-black">
                        {formatCurrency(summary.total)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-50 p-4 text-center">                        <p className="text-sm text-black">Paid</p>
                      <p className="text-xl font-bold text-black">
                        {formatCurrency(summary.totalPaid)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-amber-50 p-4 text-center">                        <p className="text-sm text-black">Unpaid</p>
                      <p className="text-xl font-bold text-black">
                        {formatCurrency(summary.totalUnpaid)}
                      </p>
                    </div>
                  </div>
                  <div className="mt-4 text-sm text-black">
                    {summary.paidCount} paid &middot; {summary.unpaidCount} unpaid orders
                  </div>
                </CardContent>
              </Card>
            ) : (
              /* All restaurants breakdown */
              restaurantSummaries.length === 0 ? (
                <Card>
                  <CardContent className="py-8 text-center text-black">
                    <Building2 className="mx-auto mb-2 h-8 w-8 text-black" />
                    <p>No restaurant data for this period.</p>
                  </CardContent>
                </Card>
              ) : (
                restaurantSummaries.map((rs) => (
                  <Card key={rs.restaurant.id}>
                    <CardContent className="p-6">
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50">
                            <Building2 className="h-5 w-5 text-indigo-600" />
                          </div>
                          <div>
                            <h3 className="font-semibold text-black">
                              {rs.restaurant.name}
                            </h3>
                            <p className="text-xs text-black">
                              {rs.totalOrders} order{rs.totalOrders !== 1 ? "s" : ""}
                            </p>
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-4">
                          <div className="text-right">
                            <p className="text-xs text-black">Total</p>
                            <p className="text-lg font-bold text-black">
                              {formatCurrency(rs.total)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs text-black">Paid</p>
                            <p className="text-lg font-bold text-black">
                              {formatCurrency(rs.totalPaid)}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-xs text-black">Unpaid</p>
                            <p className="text-lg font-bold text-black">
                              {formatCurrency(rs.totalUnpaid)}
                            </p>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
