"use client";

import { AppShell } from "@/components/layout/app-shell";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import GridMotion from "@/components/react-bits/GridMotion";
import { useToast } from "@/components/ui/toast";
import { createClient } from "@/lib/supabase/client";
import { formatCurrency, formatDate } from "@/lib/utils";
import {
  DollarSign,
  ShoppingCart,
  TrendingUp,
  AlertTriangle,
  Building2,
  PieChart as PieChartIcon,
  BarChart3,
} from "lucide-react";
import {
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { addDays, format } from "date-fns";
import { useEffect, useRef, useState } from "react";
import type { Order, OrderSummary, Restaurant } from "@/lib/types";

interface DashboardClientProps {
  userId: string;
  role: string;
  userName: string;
  ownedRestaurants: Restaurant[];
}

export function DashboardClient({ userId, role, userName, ownedRestaurants }: DashboardClientProps) {
  const [summary, setSummary] = useState<OrderSummary | null>(null);
  const [monthOrders, setMonthOrders] = useState<Order[]>([]);
  const [dailyOrders, setDailyOrders] = useState<Order[]>([]);
  const [recentOrders, setRecentOrders] = useState<(Order & { restaurant?: Restaurant })[]>([]);
  const [typeCounts, setTypeCounts] = useState({ all: 0, restaurant: 0, catering: 0 });
  const [loading, setLoading] = useState(true);
  const supabase = createClient();
  const { toast } = useToast();

  const [purchaseType, setPurchaseType] = useState<"all" | "restaurant" | "catering">("all");
  const purchaseTypeRef = useRef(purchaseType);
  purchaseTypeRef.current = purchaseType;

  const ownedRestaurantIds = ownedRestaurants.map((r) => r.id);
  const isOwnerFilterActive = ownedRestaurantIds.length > 0;

  const fetchData = async (pt?: "all" | "restaurant" | "catering") => {
    const activeType = pt ?? purchaseTypeRef.current;
    setLoading(true);

    // Build base query with optional owner filter
    const recentQuery = supabase
      .from("orders")
      .select("*, restaurant:restaurants(*)");

    const monthQuery = supabase
      .from("orders")
      .select("*, restaurant:restaurants(*)");

    const dailyQuery = supabase
      .from("orders")
      .select("*");

    if (isOwnerFilterActive) {
      recentQuery.in("restaurant_id", ownedRestaurantIds);
      monthQuery.in("restaurant_id", ownedRestaurantIds);
      dailyQuery.in("restaurant_id", ownedRestaurantIds);
    }

    if (activeType !== "all") {
      recentQuery.eq("purchase_type", activeType);
      monthQuery.eq("purchase_type", activeType);
      dailyQuery.eq("purchase_type", activeType);
    }

    // Get recent orders
    const { data: orders, error: ordersError } = await recentQuery
      .order("created_at", { ascending: false })
      .limit(5);

    if (ordersError) {
      toast(`Failed to load recent orders: ${ordersError.message}`, "error");
    } else if (orders) {
      setRecentOrders(orders as (Order & { restaurant?: Restaurant })[]);
    }

    // Fetch type counts (unfiltered by purchaseType, for tab badges)
    const startOfMonth = new Date();
    startOfMonth.setDate(1);
    const startOfMonthStr = startOfMonth.toISOString().split("T")[0];

    let countQuery = supabase
      .from("orders")
      .select("purchase_type")
      .gte("order_date", startOfMonthStr);

    if (isOwnerFilterActive) {
      countQuery.in("restaurant_id", ownedRestaurantIds);
    }

    countQuery.then(({ data: counts }) => {
      if (counts) {
        const restaurant = counts.filter((c) => c.purchase_type === "restaurant").length;
        const catering = counts.filter((c) => c.purchase_type === "catering").length;
        setTypeCounts({ all: restaurant + catering, restaurant, catering });
      }
    });

    // Get summary for current month
    const { data: monthOrders, error: monthError } = await monthQuery
      .gte("order_date", startOfMonthStr);

    if (monthError) {
      toast(`Failed to load monthly summary: ${monthError.message}`, "error");
    } else if (monthOrders) {
      setMonthOrders(monthOrders as Order[]);
      const totalPaid = monthOrders
        .filter((o) => o.status === "paid")
        .reduce((sum, o) => sum + Number(o.amount), 0);
      const totalUnpaid = monthOrders
        .filter((o) => o.status === "unpaid")
        .reduce((sum, o) => sum + Number(o.amount), 0);

      setSummary({
        totalPaid,
        totalUnpaid,
        totalOrders: monthOrders.length,
        paidCount: monthOrders.filter((o) => o.status === "paid").length,
        unpaidCount: monthOrders.filter((o) => o.status === "unpaid").length,
      });
    }

    // Get daily data for 30-day trend
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const { data: dailyData, error: dailyError } = await dailyQuery
      .gte("order_date", thirtyDaysAgo.toISOString().split("T")[0])
      .order("order_date", { ascending: false });

    if (dailyError) {
      toast(`Failed to load daily data: ${dailyError.message}`, "error");
    } else if (dailyData) {
      setDailyOrders(dailyData as Order[]);
    }

    setLoading(false);
  };

  // Fetch data when purchase type tab changes
  useEffect(() => {
    fetchData(purchaseType);
  }, [purchaseType]);

  // Subscribe to realtime changes (uses ref for latest purchaseType)
  useEffect(() => {
    const channel = supabase
      .channel("dashboard-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => fetchData()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const summaryCards = [
    {
      title: "Total Revenue (Month)",
      value: summary ? formatCurrency(summary.totalPaid + summary.totalUnpaid) : "$0.00",
      icon: DollarSign,
      color: "text-emerald-600",
      bg: "bg-emerald-50",
    },
    {
      title: "Paid (Month)",
      value: summary ? formatCurrency(summary.totalPaid) : "$0.00",
      icon: TrendingUp,
      color: "text-blue-600",
      bg: "bg-blue-50",
    },
    {
      title: "Unpaid (Month)",
      value: summary ? formatCurrency(summary.totalUnpaid) : "$0.00",
      icon: AlertTriangle,
      color: "text-amber-600",
      bg: "bg-amber-50",
    },
    {
      title: "Total Orders (Month)",
      value: summary ? summary.totalOrders.toString() : "0",
      icon: ShoppingCart,
      color: "text-indigo-600",
      bg: "bg-indigo-50",
    },
  ];

  // Chart data from monthly orders
  const typeBreakdownData = [
    {
      name: "Restaurant",
      value: monthOrders
        .filter((o) => o.purchase_type === "restaurant")
        .reduce((sum, o) => sum + Number(o.amount), 0),
      color: "#6366f1",
    },
    {
      name: "Catering",
      value: monthOrders
        .filter((o) => o.purchase_type === "catering")
        .reduce((sum, o) => sum + Number(o.amount), 0),
      color: "#3b82f6",
    },
  ];

  const statusBreakdownData = [
    {
      name: "Paid",
      value: summary?.totalPaid || 0,
      color: "#10b981",
    },
    {
      name: "Unpaid",
      value: summary?.totalUnpaid || 0,
      color: "#f59e0b",
    },
  ];

  // 30-day daily trend data
  const dailyTrendData = (() => {
    const days: { date: string; Total: number; Restaurant: number; Catering: number }[] = [];
    const today = new Date();
    for (let i = 29; i >= 0; i--) {
      const day = addDays(today, -i);
      const dateStr = format(day, "yyyy-MM-dd");
      const label = format(day, "MMM d");
      const dayOrders = dailyOrders.filter((o) => o.order_date === dateStr);
      days.push({
        date: label,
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

  // Per-restaurant detailed summaries (for the breakdown card)
  const restaurantSummaries = (() => {
    const map = new Map<string, { name: string; total: number; paid: number; unpaid: number; paidCount: number; unpaidCount: number; totalOrders: number }>();
    for (const o of monthOrders) {
      const rName = (o as any).restaurant?.name || "Unknown";
      const amount = Number(o.amount);
      const existing = map.get(rName);
      if (existing) {
        existing.total += amount;
        if (o.status === "paid") {
          existing.paid += amount;
          existing.paidCount++;
        } else {
          existing.unpaid += amount;
          existing.unpaidCount++;
        }
        existing.totalOrders++;
      } else {
        map.set(rName, {
          name: rName,
          total: amount,
          paid: o.status === "paid" ? amount : 0,
          unpaid: o.status === "unpaid" ? amount : 0,
          paidCount: o.status === "paid" ? 1 : 0,
          unpaidCount: o.status === "unpaid" ? 1 : 0,
          totalOrders: 1,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  })();

  // Per-restaurant bar chart data (derived from restaurant summaries)
  const restaurantChartData = restaurantSummaries.map((rs) => ({
    name: rs.name,
    Total: rs.total,
    Paid: rs.paid,
    Unpaid: rs.unpaid,
  }));

  const BarTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="rounded-lg border-2 border-gray-200 bg-white p-3 shadow-lg">
          <p className="text-sm font-medium text-black mb-1">{label}</p>
          {payload.map((entry: any, idx: number) => (
            <p key={idx} className="text-sm font-semibold" style={{ color: entry.color }}>
              {entry.name}: {formatCurrency(entry.value)}
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

  const TrendTooltip = ({ active, payload, label }: any) => {
    if (active && payload && payload.length) {
      return (
        <div className="rounded-lg border-2 border-gray-200 bg-white p-3 shadow-lg">
          <p className="text-sm font-medium text-black mb-1">{label}</p>
          {payload.map((entry: any, idx: number) => (
            <p key={idx} className="text-sm font-semibold" style={{ color: entry.color }}>
              {entry.name}: {formatCurrency(entry.value)}
            </p>
          ))}
        </div>
      );
    }
    return null;
  };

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

  const ownerRestaurantNames = ownedRestaurants.map((r) => r.name).join(", ");

  return (
    <AppShell userRole={role} userName={userName}>
      <div className="space-y-6">
        {/* Owner Filter Indicator */}
        {isOwnerFilterActive && (
          <div className="rounded-xl border-2 border-indigo-200 bg-indigo-50 p-4">
            <div className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-indigo-600" />
              <p className="text-sm text-black">
                Showing data for{" "}
                <span className="font-semibold">{ownerRestaurantNames}</span>
              </p>
            </div>
          </div>
        )}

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

        {/* Summary Cards */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {summaryCards.map((card) => {
            const Icon = card.icon;
            return (
              <Card key={card.title}>
                <CardContent className="p-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-sm font-medium text-black">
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

        {/* Monthly Charts Section */}
        {monthOrders.length > 0 && (
          <div className="grid gap-6 lg:grid-cols-2">
            {/* Cost by Type Chart */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <PieChartIcon className="h-5 w-5 text-indigo-600" />
                  Cost by Type (Month)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={typeBreakdownData}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={80}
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
                          <span className="text-sm font-medium text-black">{value}</span>
                        )}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>

            {/* Payment Status Chart */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base">
                  <BarChart3 className="h-5 w-5 text-emerald-600" />
                  Payment Status (Month)
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="h-64">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={statusBreakdownData}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={80}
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
                          <span className="text-sm font-medium text-black">{value}</span>
                        )}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {/* Per-Restaurant Summary Breakdown */}
        {restaurantSummaries.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-5 w-5 text-indigo-600" />
                Monthly Restaurant Breakdown
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 sm:p-0">
              <div className="divide-y divide-gray-100">
                <div className="grid grid-cols-5 gap-4 px-6 py-3 text-xs font-semibold uppercase tracking-wider text-black bg-gray-50">
                  <span>Restaurant</span>
                  <span className="text-right">Total</span>
                  <span className="text-right">Paid</span>
                  <span className="text-right">Unpaid</span>
                  <span className="text-right">Orders</span>
                </div>
                {restaurantSummaries.map((rs) => (
                  <div
                    key={rs.name}
                    className="grid grid-cols-5 gap-4 px-6 py-4 items-center hover:bg-gray-50 transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50">
                        <Building2 className="h-3.5 w-3.5 text-indigo-600" />
                      </div>
                      <span className="text-sm font-medium text-black">{rs.name}</span>
                    </div>
                    <span className="text-sm font-bold text-black text-right">{formatCurrency(rs.total)}</span>
                    <span className="text-sm font-semibold text-black text-right">{formatCurrency(rs.paid)}</span>
                    <span className="text-sm font-semibold text-black text-right">{formatCurrency(rs.unpaid)}</span>
                    <span className="text-sm text-black text-right">{rs.totalOrders}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Per-Restaurant Cost Comparison Bar Chart */}
        {restaurantChartData.length > 1 && (
          <Card>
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
                    <Tooltip content={<BarTooltip />} />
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

        {/* 30-Day Cost Trend Line Chart */}
        {dailyOrders.length > 0 && (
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
                    <Tooltip content={<TrendTooltip />} />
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

        {/* Recent Orders */}
        <Card>
          <CardHeader>
            <CardTitle>Recent Orders</CardTitle>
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
            ) : recentOrders.length === 0 ? (
              <div className="py-8 text-center text-black">
                <ShoppingCart className="mx-auto mb-2 h-8 w-8 text-black" />
                <p>No orders yet. Start by creating your first order!</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {recentOrders.map((order) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between py-3"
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
                          {order.restaurant?.name} &middot;{" "}
                          {formatDate(order.order_date)}
                        </p>
                        <span className={`mt-0.5 inline-block rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                          order.purchase_type === "catering"
                            ? "bg-blue-100 text-black"
                            : "bg-gray-100 text-black"
                        }`}>
                          {order.purchase_type === "catering" ? "Catering" : "Restaurant"}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold text-black">
                        {formatCurrency(Number(order.amount))}
                      </span>
                      <Badge
                        variant={order.status === "paid" ? "success" : "warning"}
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
      </div>
    </AppShell>
  );
}
