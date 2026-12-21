import { Link } from "wouter";
import { InfoPage } from "@/components/InfoPage";
import { BUSINESS as B } from "@/lib/business";

export default function ShippingPolicyPage() {
  return (
    <InfoPage
      title="Shipping Policy"
      description="Delivery areas, charges and times for BESTA orders."
      updated="22 December 2026"
      sections={[
        { title: "Where we deliver", body: ["We deliver within India through courier partners. Enter your pincode on any product page to check your area."] },
        { title: "Delivery charge", body: ["Delivery is free on orders of ₹1,500 or more. Below that, the charge depends on your pincode, from free up to ₹99. You see the exact charge at checkout before you pay."] },
        { title: "Delivery time", body: ["The estimate for your pincode is shown on the product page and at checkout. It is counted in business days and can change with weather, holidays or courier delays."] },
        { title: "Tracking", body: [<>Sign in and open <Link href="/orders" className="underline">My Orders</Link> to follow your order.</>] },
        { title: "Late, damaged or missing parcels", body: [<>Call {B.phone} or write to <a className="underline" href={`mailto:${B.email}`}>{B.email}</a> with your order number. See the <Link href="/exchange-policy" className="underline">Returns &amp; Exchange Policy</Link> for damaged or wrong items.</>] },
      ]}
    />
  );
}
