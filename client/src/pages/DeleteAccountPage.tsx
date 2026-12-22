import { usePageMeta } from "@/hooks/use-page-meta";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { Loader2, CheckCircle2 } from "lucide-react";

export default function DeleteAccountPage() {
  usePageMeta({ title: "Delete Account — BESTA", description: "Ask BESTA to delete your account and personal data." });
  const { user, isLoggedIn } = useAuth();
  const [mobile, setMobile] = useState("");
  const [reason, setReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [ticket, setTicket] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/account/delete-request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(isLoggedIn ? { reason } : { mobile: mobile.trim(), reason }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Something went wrong");
      setTicket(data.ticketNumber);
    } catch (err: any) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-background pt-28 pb-20">
      <div className="container mx-auto px-4 md:px-6 max-w-xl">
        <h1 className="text-3xl font-bold tracking-tight mb-4">Delete your BESTA account</h1>

        {ticket ? (
          <div className="border border-border p-6 space-y-3" data-testid="delete-request-done">
            <CheckCircle2 className="w-8 h-8 text-green-600" />
            <p className="font-semibold">We have your request.</p>
            <p className="text-sm text-muted-foreground">
              Reference <span className="font-mono font-semibold text-foreground">{ticket}</span>. We will delete your
              account and personal data within 30 days and confirm by SMS or WhatsApp.
            </p>
          </div>
        ) : (
          <>
            <div className="text-sm text-muted-foreground space-y-3 mb-8">
              <p>When we delete your account we remove your profile (name, mobile number, email, birthday), saved addresses, wishlist, size profile and stylist history.</p>
              <p>Invoices and order records are kept for as long as Indian tax law requires, and then deleted. Orders that are on their way will still be delivered.</p>
              <p>We complete deletion within 30 days. See our <a href="/privacy" className="underline">privacy policy</a> for details.</p>
            </div>

            <form onSubmit={submit} className="space-y-5">
              {isLoggedIn && user ? (
                <p className="text-sm">
                  Signed in as <span className="font-semibold">+91 {user.mobile}</span>. This account will be deleted.
                </p>
              ) : (
                <label className="block">
                  <span className="text-xs uppercase tracking-widest font-semibold">Mobile number on your account</span>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, ""))}
                    placeholder="10-digit mobile number"
                    data-testid="input-delete-mobile"
                    className="mt-2 w-full border border-border bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-foreground"
                    required
                  />
                </label>
              )}

              <label className="block">
                <span className="text-xs uppercase tracking-widest font-semibold">Reason (optional)</span>
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={500}
                  rows={3}
                  className="mt-2 w-full border border-border bg-transparent px-3 py-2 text-sm focus:outline-none focus:border-foreground"
                />
              </label>

              <label className="flex items-start gap-3 text-sm">
                <input type="checkbox" checked={confirmed} onChange={(e) => setConfirmed(e.target.checked)} className="mt-1" data-testid="checkbox-delete-confirm" />
                <span>I understand my account and personal data will be permanently deleted.</span>
              </label>

              {error && <p className="text-sm text-red-600">{error}</p>}

              <button
                type="submit"
                disabled={!confirmed || submitting}
                data-testid="button-delete-account"
                className="w-full bg-red-600 text-white py-3 text-sm font-semibold uppercase tracking-wider disabled:opacity-40 flex items-center justify-center gap-2"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                Request account deletion
              </button>
            </form>
          </>
        )}
      </div>
    </div>
  );
}
