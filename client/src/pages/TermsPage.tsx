import { Link } from "wouter";
import { InfoPage } from "@/components/InfoPage";
import { BUSINESS as B } from "@/lib/business";

export default function TermsPage() {
  return (
    <InfoPage
      title="Terms of Service"
      description="The terms that apply when you shop with BESTA."
      updated="22 December 2026"
      sections={[
        { title: "About these terms", body: [`These terms apply when you use bestafashion.in or the BESTA app, run by ${B.legalName || B.tradeName}, ${B.address}. By placing an order you agree to them.`] },
        { title: "Your account", body: ["You must be 18 or older to hold an account. Give correct details, and keep your PIN and sign-in codes private. Tell us at once if someone else has used your account."] },
        { title: "Products and prices", body: ["Prices are in Indian rupees and include GST. Any delivery charge is shown separately at checkout before you pay.", "We try to show colours and sizes accurately, but screens vary. If a price or description is clearly wrong, we will contact you before sending the order, and you can cancel for a full refund."] },
        { title: "Orders and payment", body: ["Payments are handled by Razorpay. Your order is confirmed once payment succeeds. If we cannot supply an item you have paid for, we refund you in full."] },
        { title: "Delivery, returns and cancellation", body: [<>See the <Link href="/shipping-policy" className="underline">Shipping Policy</Link> and the <Link href="/exchange-policy" className="underline">Returns &amp; Exchange Policy</Link>. They form part of these terms.</>] },
        { title: "Fair use", body: ["Do not misuse the site, place false orders, or copy our photos, text or designs without permission."] },
        { title: "Your legal rights", body: ["Nothing in these terms takes away your rights under Indian consumer law. These terms are governed by the laws of India."] },
        { title: "Complaints", body: [<>Grievance Officer: {B.grievanceOfficer}, <a className="underline" href={`mailto:${B.email}`}>{B.email}</a>, {B.phone}. More on the <Link href="/contact" className="underline">Contact page</Link>.</>] },
      ]}
    />
  );
}
