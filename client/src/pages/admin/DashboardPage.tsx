import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import AdminLayout from "./AdminLayout";
import { Loader2 } from "lucide-react";
import {
  ResponsiveContainer,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  Line,
  ComposedChart,
  PieChart,
  Pie,
  Cell,
} from "recharts";

type PeriodMetrics = {
  orders: number;
  sale: number;
  pcs: number;
  marginPercent: number;
  valuePerOrder: number;
  avgPcsPerOrder: number;
  dispatched: number;
  delivered: number;
  pending: number;
};

type DashboardMetrics = {
  ld: PeriodMetrics;
  wtd: PeriodMetrics;
  mtd: PeriodMetrics;
  ytd: PeriodMetrics;
};

type TrendPoint = { label: string; sale: number; orders: number };
type TrendResponse = { period: string; trend: TrendPoint[] };
type TrendPeriod = "weekly" | "monthly" | "quarterly";

type CategorySale = { category: string; revenue: number; orders: number; profit: number };
type CategorySalesResponse = { period: string; categories: CategorySale[] };
type CategoryPeriod = "ld" | "wtd" | "mtd" | "ytd";

const PIE_COLORS = ["#22c55e", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899", "#84cc16"];

const ROWS: { key: keyof PeriodMetrics; label: string; prefix?: string; suffix?: string }[] = [
  { key: "orders", label: "Order" },
  { key: "sale", label: "Sale", prefix: "₹", suffix: "K" },
  { key: "pcs", label: "Pcs" },
  { key: "marginPercent", label: "Margin %", suffix: "%" },
  { key: "valuePerOrder", label: "AVG Value Per Order", prefix: "₹" },
  { key: "avgPcsPerOrder", label: "AVG Pcs Per Order" },
  { key: "dispatched", label: "Dispatched Orders" },
  { key: "pending", label: "Pending Orders" },
];

const PERIODS = ["ld", "wtd", "mtd", "ytd"] as const;
const PERIOD_LABELS: Record<string, string> = { ld: "LD", wtd: "WTD", mtd: "MTD", ytd: "YTD" };
const PERIOD_FULL: Record<string, string> = {
  ld: "Last Day",
  wtd: "Week to Date",
  mtd: "Month to Date",
  ytd: "Year to Date",
};

const TREND_OPTIONS: { value: TrendPeriod; label: string; hint: string }[] = [
  { value: "weekly", label: "Weekly Trend", hint: "Wk 1 – 53" },
  { value: "monthly", label: "Monthly Trend", hint: "Apr – Mar" },
  { value: "quarterly", label: "Quarterly Trend", hint: "Q1 – Q4" },
];

function formatValue(val: number | undefined | null, prefix?: string, suffix?: string): string {
  const formatted = (val ?? 0).toLocaleString("en-IN");
  return `${prefix ?? ""}${formatted}${suffix ?? ""}`;
}

export default function DashboardPage() {
  const [trendPeriod, setTrendPeriod] = useState<TrendPeriod>("monthly");
  const [categoryPeriod, setCategoryPeriod] = useState<CategoryPeriod>("mtd");

  const { data: metrics, isLoading } = useQuery<DashboardMetrics>({
    queryKey: ["/api/admin/dashboard/metrics"],
  });

  const { data: trends, isLoading: trendsLoading } = useQuery<TrendResponse>({
    queryKey: ["/api/admin/dashboard/trends", { period: trendPeriod }],
    queryFn: async () => {
      const res = await fetch(`/api/admin/dashboard/trends?period=${trendPeriod}`, { credentials: "include" });
      return res.json();
    },
  });

  const { data: categorySales, isLoading: categoryLoading } = useQuery<CategorySalesResponse>({
    queryKey: ["/api/admin/dashboard/category-sales", { period: categoryPeriod }],
    queryFn: async () => {
      const res = await fetch(`/api/admin/dashboard/category-sales?period=${categoryPeriod}`, { credentials: "include" });
      return res.json();
    },
  });

  const trendData = trends?.trend ?? [];
  const categoryData = (categorySales?.categories ?? []).filter((c) => c.revenue > 0);

  return (
    <AdminLayout>
      <div className="mb-8">
        <h1 className="text-3xl font-bold tracking-tight" data-testid="text-admin-dashboard-title">Dashboard</h1>
        <p className="text-muted-foreground text-sm mt-1">Business performance overview</p>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16"><Loader2 className="w-6 h-6 animate-spin" /></div>
      ) : (
        <>
          {/* Metrics Table */}
          <div className="bg-background border border-border mb-10 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border">
                  <th className="px-5 py-4 text-left text-[10px] uppercase tracking-widest font-semibold text-muted-foreground w-[160px]">
                    Dashboard
                  </th>
                  {ROWS.map((row) => (
                    <th
                      key={row.key}
                      className="px-5 py-4 text-right text-[10px] uppercase tracking-widest font-semibold text-muted-foreground whitespace-nowrap"
                    >
                      {row.label}
                      {row.key === "sale" && <span className="block text-[9px] font-normal normal-case tracking-normal">(₹ thousands)</span>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PERIODS.map((p) => (
                  <tr key={p} className="border-b border-border/50 hover:bg-secondary/30" data-testid={`row-period-${p}`}>
                    <td className="px-5 py-4 font-semibold text-foreground" title={PERIOD_FULL[p]}>
                      {PERIOD_LABELS[p]}
                      <span className="block text-[10px] text-muted-foreground font-normal">{PERIOD_FULL[p]}</span>
                    </td>
                    {ROWS.map((row) => (
                      <td
                        key={row.key}
                        className="px-5 py-4 text-right tabular-nums font-medium whitespace-nowrap"
                        data-testid={`cell-${p}-${row.key}`}
                      >
                        {metrics ? formatValue(metrics[p][row.key], row.prefix, row.suffix) : "—"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Single trend graph box with one filter for weekly / monthly / quarterly */}
          <div className="bg-background border border-border p-5 mb-10">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Sales Trend</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {TREND_OPTIONS.find((o) => o.value === trendPeriod)?.hint}
                </p>
              </div>
              <div className="flex border border-border rounded-none overflow-hidden">
                {TREND_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setTrendPeriod(opt.value)}
                    className={`px-3 py-2 text-[11px] uppercase tracking-widest font-semibold transition-colors ${
                      trendPeriod === opt.value
                        ? "bg-foreground text-background"
                        : "bg-background text-muted-foreground hover:bg-secondary/50"
                    }`}
                    data-testid={`button-trend-${opt.value}`}
                  >
                    {opt.label.replace(" Trend", "")}
                  </button>
                ))}
              </div>
            </div>

            {trendsLoading ? (
              <div className="h-72 flex items-center justify-center"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
            ) : trendData.length === 0 ? (
              <div className="h-72 flex items-center justify-center text-muted-foreground text-sm">No sales data for this period</div>
            ) : (
              <div className="h-72" data-testid="chart-trend">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={trendData} margin={{ top: 5, right: 10, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" interval="preserveStartEnd" minTickGap={16} />
                    <YAxis
                      yAxisId="left"
                      tick={{ fontSize: 11 }}
                      stroke="hsl(var(--muted-foreground))"
                      tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}K`}
                      width={52}
                    />
                    <YAxis yAxisId="right" orientation="right" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" width={32} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{ fontSize: 12 }}
                      formatter={(v: number, name: string) =>
                        name === "sale" ? [`₹${v.toLocaleString("en-IN")}`, "Sale"] : [v, "Orders"]
                      }
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} formatter={(v) => (v === "sale" ? "Sale (₹)" : "Orders")} />
                    <Bar yAxisId="left" dataKey="sale" fill="#22c55e" radius={[2, 2, 0, 0]} maxBarSize={48} />
                    <Line yAxisId="right" type="monotone" dataKey="orders" stroke="#3b82f6" strokeWidth={2} dot={{ r: 2 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Category Sales Pie Chart with LD/WTD/MTD/YTD toggle */}
          <div className="bg-background border border-border p-5 mb-10">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <h2 className="text-sm font-semibold uppercase tracking-widest text-muted-foreground">Sales by Category</h2>
                <p className="text-xs text-muted-foreground mt-0.5">{PERIOD_FULL[categoryPeriod]}</p>
              </div>
              <div className="flex border border-border rounded-none overflow-hidden">
                {PERIODS.map((p) => (
                  <button
                    key={p}
                    onClick={() => setCategoryPeriod(p)}
                    className={`px-3 py-2 text-[11px] uppercase tracking-widest font-semibold transition-colors ${
                      categoryPeriod === p
                        ? "bg-foreground text-background"
                        : "bg-background text-muted-foreground hover:bg-secondary/50"
                    }`}
                    data-testid={`button-category-period-${p}`}
                  >
                    {PERIOD_LABELS[p]}
                  </button>
                ))}
              </div>
            </div>

            {categoryLoading ? (
              <div className="h-72 flex items-center justify-center"><Loader2 className="w-5 h-5 animate-spin text-muted-foreground" /></div>
            ) : categoryData.length === 0 ? (
              <div className="h-72 flex items-center justify-center text-muted-foreground text-sm">No category sales for this period</div>
            ) : (
              <div className="h-72" data-testid="chart-category-sales">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryData}
                      dataKey="revenue"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      outerRadius={100}
                      label={(entry) => entry.category}
                    >
                      {categoryData.map((entry, index) => (
                        <Cell key={entry.category} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ fontSize: 12 }}
                      formatter={(v: number) => [`₹${v.toLocaleString("en-IN")}`, "Revenue"]}
                    />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </>
      )}
    </AdminLayout>
  );
}
