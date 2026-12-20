import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import AdminLayout from "./AdminLayout";
import { Loader2, Download, Search, Megaphone, X } from "lucide-react";
import { SiWhatsapp, SiFacebook, SiX, SiTelegram } from "react-icons/si";
import { cn } from "@/lib/utils";

type CustomerDetail = {
  id: number;
  mobile: string;
  name: string;
  email: string;
  gender: string;
  ordersCount: number;
  shopValue: number;
  returnOrders: number;
  address: string;
  pincode: string;
  city: string;
  state: string;
  country: string;
  lastOrderDate: string | null;
  marketingOptIn: boolean;
};

function csvCell(v: unknown): string {
  let s = v == null ? "" : String(v);
  // Neutralize spreadsheet formula injection on user-controlled fields.
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function formatDate(d?: string | null): string {
  if (!d) return "—";
  const date = new Date(d);
  if (isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

const STORE_URL = "https://bestafashion.in";

export default function CustomersPage() {
  const [search, setSearch] = useState("");
  const [marketingFor, setMarketingFor] = useState<CustomerDetail | null>(null);

  const { data: customers, isLoading } = useQuery<CustomerDetail[]>({
    queryKey: ["/api/admin/customers"],
  });

  const filtered = useMemo(() => {
    const list = customers ?? [];
    const q = search.trim().toLowerCase();
    if (!q) return list;
    return list.filter((c) =>
      [c.name, c.mobile, c.email, c.city, c.state, c.pincode]
        .filter(Boolean)
        .some((f) => f.toLowerCase().includes(q)),
    );
  }, [customers, search]);

  const handleExport = () => {
    const rows = filtered;
    const headers = [
      "No", "Name", "Mail ID", "Gender", "No of Orders", "Shop Value",
      "Return Order", "Address", "Pin code", "City", "State", "Country", "Last order date",
    ];
    const lines = rows.map((c) =>
      [
        c.mobile, c.name, c.email, c.gender, c.ordersCount, c.shopValue,
        c.returnOrders, c.address, c.pincode, c.city, c.state, c.country,
        c.lastOrderDate ? formatDate(c.lastOrderDate) : "",
      ].map(csvCell).join(","),
    );
    const csv = [headers.join(","), ...lines].join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `besta-customers-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <AdminLayout>
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-display font-bold tracking-tighter uppercase">My Customer Details</h1>
          <p className="text-sm text-muted-foreground mt-1">
            {customers ? `${customers.length} registered customers` : "Loading…"}
          </p>
        </div>
        <button
          onClick={handleExport}
          disabled={!filtered.length}
          data-testid="button-export-customers"
          className="flex items-center gap-2 bg-foreground text-background px-5 py-3 text-xs uppercase tracking-widest font-semibold disabled:opacity-40"
        >
          <Download className="w-4 h-4" /> Export
        </button>
      </div>

      <div className="relative mb-4 max-w-md">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, mobile, email, city…"
          data-testid="input-search-customers"
          className="w-full pl-10 pr-4 py-2.5 text-sm border border-border bg-background"
        />
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-32">
          <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
        </div>
      ) : !filtered.length ? (
        <div className="text-center py-32 text-muted-foreground text-sm">No customers found.</div>
      ) : (
        <div className="overflow-x-auto border border-border bg-background">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-secondary/50 text-left text-[11px] uppercase tracking-widest text-muted-foreground">
                <th className="px-3 py-3 font-semibold">No</th>
                <th className="px-3 py-3 font-semibold">Name</th>
                <th className="px-3 py-3 font-semibold">Mail ID</th>
                <th className="px-3 py-3 font-semibold">Gender</th>
                <th className="px-3 py-3 font-semibold text-right">No of Orders</th>
                <th className="px-3 py-3 font-semibold text-right">Shop Value</th>
                <th className="px-3 py-3 font-semibold text-right">Return Order</th>
                <th className="px-3 py-3 font-semibold">Address</th>
                <th className="px-3 py-3 font-semibold">Pin code</th>
                <th className="px-3 py-3 font-semibold">City</th>
                <th className="px-3 py-3 font-semibold">State</th>
                <th className="px-3 py-3 font-semibold">Country</th>
                <th className="px-3 py-3 font-semibold">Last order date</th>
                <th className="px-3 py-3 font-semibold text-center">Marketing</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c) => (
                <tr key={c.id} className="border-t border-border hover:bg-secondary/20" data-testid={`row-customer-${c.id}`}>
                  <td className="px-3 py-3 whitespace-nowrap font-medium" data-testid={`text-mobile-${c.id}`}>{c.mobile}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{c.name}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{c.email || "—"}</td>
                  <td className="px-3 py-3 whitespace-nowrap capitalize">{c.gender || "—"}</td>
                  <td className="px-3 py-3 text-right">{c.ordersCount}</td>
                  <td className="px-3 py-3 text-right whitespace-nowrap">₹{c.shopValue.toLocaleString("en-IN")}</td>
                  <td className="px-3 py-3 text-right">{c.returnOrders}</td>
                  <td className="px-3 py-3 max-w-[200px] truncate" title={c.address}>{c.address || "—"}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{c.pincode || "—"}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{c.city || "—"}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{c.state || "—"}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{c.country}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{formatDate(c.lastOrderDate)}</td>
                  <td className="px-3 py-3 text-center">
                    <button
                      onClick={() => setMarketingFor(c)}
                      data-testid={`button-marketing-${c.id}`}
                      className="inline-flex items-center gap-1.5 bg-foreground text-background px-3 py-1.5 text-[11px] uppercase tracking-widest font-semibold"
                    >
                      <Megaphone className="w-3.5 h-3.5" /> Reach
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {marketingFor && (
        <MarketingDialog customer={marketingFor} onClose={() => setMarketingFor(null)} />
      )}
    </AdminLayout>
  );
}

function MarketingDialog({ customer, onClose }: { customer: CustomerDetail; onClose: () => void }) {
  const defaultMsg = `Hi ${customer.name || "there"}! 👋 New arrivals just landed at BESTA. Explore the latest collection here: ${STORE_URL}`;
  const [message, setMessage] = useState(defaultMsg);
  const encoded = encodeURIComponent(message);
  const waNumber = customer.mobile.replace(/\D/g, "");
  const waLink = `https://wa.me/91${waNumber}?text=${encoded}`;
  const fbLink = `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(STORE_URL)}&quote=${encoded}`;
  const xLink = `https://twitter.com/intent/tweet?text=${encoded}`;
  const tgLink = `https://t.me/share/url?url=${encodeURIComponent(STORE_URL)}&text=${encoded}`;

  const open = (url: string) => window.open(url, "_blank", "noopener,noreferrer");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        className="bg-background w-full max-w-lg border border-border shadow-xl"
        onClick={(e) => e.stopPropagation()}
        data-testid="dialog-marketing"
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <div>
            <h2 className="font-display font-bold tracking-tighter uppercase text-lg">Reach {customer.name}</h2>
            <p className="text-xs text-muted-foreground mt-0.5">{customer.mobile}</p>
          </div>
          <button onClick={onClose} data-testid="button-close-marketing" className="text-muted-foreground hover:text-foreground">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div>
            <label className="block text-[11px] uppercase tracking-widest text-muted-foreground mb-2 font-semibold">Message</label>
            <textarea
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              rows={4}
              data-testid="textarea-marketing-message"
              className="w-full px-3 py-2.5 text-sm border border-border bg-background resize-none"
            />
          </div>

          <div>
            <p className="text-[11px] uppercase tracking-widest text-muted-foreground mb-2 font-semibold">Send via WhatsApp</p>
            <button
              onClick={() => open(waLink)}
              data-testid="button-send-whatsapp"
              className="w-full flex items-center justify-center gap-2 bg-[#25D366] text-white py-3 text-xs uppercase tracking-widest font-semibold"
            >
              <SiWhatsapp className="w-4 h-4" /> Message on WhatsApp
            </button>
          </div>

          <div>
            <p className="text-[11px] uppercase tracking-widest text-muted-foreground mb-2 font-semibold">Share on Social Media</p>
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={() => open(fbLink)}
                data-testid="button-share-facebook"
                className={cn("flex items-center justify-center gap-2 border border-border py-3 text-xs font-semibold hover:bg-secondary/50")}
              >
                <SiFacebook className="w-4 h-4 text-[#1877F2]" /> Facebook
              </button>
              <button
                onClick={() => open(xLink)}
                data-testid="button-share-x"
                className="flex items-center justify-center gap-2 border border-border py-3 text-xs font-semibold hover:bg-secondary/50"
              >
                <SiX className="w-4 h-4" /> X
              </button>
              <button
                onClick={() => open(tgLink)}
                data-testid="button-share-telegram"
                className="flex items-center justify-center gap-2 border border-border py-3 text-xs font-semibold hover:bg-secondary/50"
              >
                <SiTelegram className="w-4 h-4 text-[#26A5E4]" /> Telegram
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
