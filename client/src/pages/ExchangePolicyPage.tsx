import { usePageMeta } from "@/hooks/use-page-meta";
import { Package, RotateCcw, Clock, ShieldCheck, AlertTriangle, Truck, CheckCircle2, XCircle, HelpCircle } from "lucide-react";

const EXCHANGE_STEPS = [
  { step: "1", title: "Tell Us", desc: "Open the chat and choose Return or Exchange. Keep your order number ready. You will get a ticket number." },
  { step: "2", title: "Free Pickup", desc: "We call you to arrange a pickup from your address. Our courier partner makes up to 3 attempts." },
  { step: "3", title: "Quality Check", desc: "We check the item within 2 working days of it reaching our warehouse." },
  { step: "4", title: "Refund / Exchange", desc: "Once the item passes the check, we start your refund within 7 working days or send your new size." },
];

const NON_RETURNABLE = [
  "Intimate wear (bras, lingerie sets, briefs), socks and shapewear",
  "Swimwear and beachwear",
  "Jewellery and hair accessories",
  "Cosmetics, perfumes and grooming products",
  "Customised or personalised items",
  "Free gifts and promotional items",
  "Items marked as 'Non-returnable' on the product page",
];

const EXCHANGE_CONDITIONS = [
  { icon: CheckCircle2, text: "Raise returns within 10 days of delivery and exchanges within 30 days" },
  { icon: CheckCircle2, text: "The item must be unused, unwashed and unaltered, with no stains, smell or damage" },
  { icon: CheckCircle2, text: "All tags must be attached, and the original packaging included" },
  { icon: CheckCircle2, text: "Sets, and any free gift that came with the item, must be returned together" },
  { icon: CheckCircle2, text: "If an item does not pass the quality check, we send it back to you and no refund is made" },
];

const FAQ_ITEMS = [
  {
    q: "How long does the refund take?",
    a: "We start the refund within 7 working days of your item passing the quality check. Your bank or UPI app then needs a little time to show it, as listed under Refund Modes.",
  },
  {
    q: "Can I exchange for a different size?",
    a: "Yes, within 30 days of delivery, for another size of the same product. Each item can be exchanged once. If your size is out of stock, we refund you in full.",
  },
  {
    q: "What if I received a damaged, defective or wrong item?",
    a: "Please tell us within 48 hours of delivery and share clear photos. An unboxing video helps too. Pickup is free, and you can choose a replacement or a full refund including the delivery charge. This applies to non-returnable items as well.",
  },
  {
    q: "Is there a pickup charge for returns?",
    a: "No. Pickup is free for all eligible returns and exchanges.",
  },
  {
    q: "Is the delivery charge refunded?",
    a: "Only if the mistake was ours, such as a damaged, defective or wrong item. For other returns we refund the price you paid for the item.",
  },
  {
    q: "Can I return items bought during a sale?",
    a: "Yes, on the same terms. The refund is the discounted price you paid.",
  },
  {
    q: "What if pickup is unavailable in my area?",
    a: "You can courier the item to our warehouse. We will share the address. Keep the courier receipt, and we will pay back up to ₹100 of the cost once the item passes the quality check.",
  },
  {
    q: "Can I cancel my order?",
    a: "Yes, free of charge, any time before it is dispatched. Contact customer care with your order number. Once it is dispatched, you can return it after delivery.",
  },
  {
    q: "How are complaints handled?",
    a: "Write to our Grievance Officer, Mr. Vijay More, at customercare@bestafashion.in. We acknowledge every complaint within 48 hours and resolve it within one month.",
  },
];

export default function ExchangePolicyPage() {
  usePageMeta({ title: "Returns & Exchange Policy — BESTA", description: "How returns, exchanges and refunds work at BESTA." });
  return (
    <div className="min-h-screen bg-background pt-28 pb-20">
      <div className="container mx-auto px-4 md:px-6 max-w-4xl">

        <div className="mb-12 md:mb-16">
          <h1 data-testid="text-page-title" className="text-4xl md:text-5xl lg:text-6xl font-display font-bold tracking-tighter mb-4">
            Returns & Exchange Policy
          </h1>
          <p className="text-muted-foreground text-lg max-w-2xl">
            We want you to love what you buy. If something doesn't work out, our hassle-free return and exchange policy has got you covered.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-16">
          <div className="border border-border p-6 flex flex-col items-center text-center" data-testid="card-exchange-window">
            <Package className="w-8 h-8 mb-4 text-foreground" />
            <span className="text-3xl font-display font-bold tracking-tighter mb-1">30 Days</span>
            <span className="text-xs uppercase tracking-widest text-muted-foreground font-semibold">Exchange Window</span>
            <p className="text-sm text-muted-foreground mt-2">From the date of delivery for most items</p>
          </div>
          <div className="border border-border p-6 flex flex-col items-center text-center" data-testid="card-return-window">
            <Clock className="w-8 h-8 mb-4 text-foreground" />
            <span className="text-3xl font-display font-bold tracking-tighter mb-1">10 Days</span>
            <span className="text-xs uppercase tracking-widest text-muted-foreground font-semibold">Return Window</span>
            <p className="text-sm text-muted-foreground mt-2">From the date of delivery for most items</p>
          </div>
          <div className="border border-border p-6 flex flex-col items-center text-center" data-testid="card-free-pickup">
            <Truck className="w-8 h-8 mb-4 text-foreground" />
            <span className="text-3xl font-display font-bold tracking-tighter mb-1">Free</span>
            <span className="text-xs uppercase tracking-widest text-muted-foreground font-semibold">Return Pickup</span>
            <p className="text-sm text-muted-foreground mt-2">Doorstep pickup at no extra cost</p>
          </div>
          <div className="border border-border p-6 flex flex-col items-center text-center" data-testid="card-refund-time">
            <RotateCcw className="w-8 h-8 mb-4 text-foreground" />
            <span className="text-3xl font-display font-bold tracking-tighter mb-1">7 Days</span>
            <span className="text-xs uppercase tracking-widest text-muted-foreground font-semibold">Refund Processing</span>
            <p className="text-sm text-muted-foreground mt-2">Started within 7 working days of the quality check</p>
          </div>
        </div>

        <section className="mb-16">
          <h2 className="text-2xl md:text-3xl font-display font-bold tracking-tighter mb-8">How It Works</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {EXCHANGE_STEPS.map((s) => (
              <div key={s.step} className="border border-border p-6 flex gap-5" data-testid={`step-${s.step}`}>
                <span className="text-3xl font-display font-bold tracking-tighter text-muted-foreground/30 shrink-0">{s.step}</span>
                <div>
                  <h3 className="font-semibold text-sm uppercase tracking-widest mb-2">{s.title}</h3>
                  <p className="text-sm text-muted-foreground">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-16">
          <h2 className="text-2xl md:text-3xl font-display font-bold tracking-tighter mb-8">Conditions for Return/Exchange</h2>
          <div className="border border-border divide-y divide-border">
            {EXCHANGE_CONDITIONS.map((c, i) => (
              <div key={i} className="flex items-start gap-4 p-5" data-testid={`condition-${i}`}>
                <c.icon className="w-5 h-5 text-green-600 dark:text-green-400 shrink-0 mt-0.5" />
                <p className="text-sm">{c.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-16">
          <h2 className="text-2xl md:text-3xl font-display font-bold tracking-tighter mb-4">Refund Modes</h2>
          <p className="text-sm text-muted-foreground mb-6">We refund to the payment method you used. These are the usual times for the money to show after we start the refund.</p>
          <div className="border border-border overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-secondary">
                  <th className="text-left py-4 px-5 text-xs uppercase tracking-widest font-semibold">Payment Method</th>
                  <th className="text-left py-4 px-5 text-xs uppercase tracking-widest font-semibold">Time to Show</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                <tr><td className="py-4 px-5">UPI (Google Pay, PhonePe, Paytm, BHIM)</td><td className="py-4 px-5 text-muted-foreground">1-3 working days</td></tr>
                <tr><td className="py-4 px-5">Wallets</td><td className="py-4 px-5 text-muted-foreground">1-3 working days</td></tr>
                <tr><td className="py-4 px-5">Credit / Debit Card (Visa, Mastercard, RuPay)</td><td className="py-4 px-5 text-muted-foreground">5-7 working days</td></tr>
                <tr><td className="py-4 px-5">Net Banking</td><td className="py-4 px-5 text-muted-foreground">5-7 working days</td></tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="mb-16">
          <div className="flex items-center gap-3 mb-6">
            <AlertTriangle className="w-6 h-6 text-foreground" />
            <h2 className="text-2xl md:text-3xl font-display font-bold tracking-tighter">Non-Returnable Items</h2>
          </div>
          <p className="text-sm text-muted-foreground mb-6">For hygiene and safety reasons, these cannot be returned or exchanged unless they arrive damaged, defective or wrong:</p>
          <div className="border border-border divide-y divide-border">
            {NON_RETURNABLE.map((item, i) => (
              <div key={i} className="flex items-start gap-4 p-5" data-testid={`non-returnable-${i}`}>
                <XCircle className="w-5 h-5 text-red-500 dark:text-red-400 shrink-0 mt-0.5" />
                <p className="text-sm">{item}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-16">
          <div className="flex items-center gap-3 mb-8">
            <HelpCircle className="w-6 h-6 text-foreground" />
            <h2 className="text-2xl md:text-3xl font-display font-bold tracking-tighter">Frequently Asked Questions</h2>
          </div>
          <div className="border border-border divide-y divide-border">
            {FAQ_ITEMS.map((faq, i) => (
              <div key={i} className="p-6" data-testid={`faq-${i}`}>
                <h3 className="font-semibold text-sm mb-2">{faq.q}</h3>
                <p className="text-sm text-muted-foreground">{faq.a}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="border border-border p-8 md:p-12 text-center">
          <ShieldCheck className="w-10 h-10 mx-auto mb-4 text-foreground" />
          <h2 className="text-2xl font-display font-bold tracking-tighter mb-3">Need Help?</h2>
          <p className="text-sm text-muted-foreground max-w-md mx-auto mb-6">
            Our customer support team is available Monday to Saturday, 10 AM to 7 PM, to help you with returns, exchanges, and any order-related queries.
          </p>
          <button
            onClick={() => window.dispatchEvent(new CustomEvent("open-besta-chat"))}
            data-testid="button-start-return-exchange"
            className="inline-flex items-center gap-2 bg-foreground text-background px-6 py-3 text-sm font-semibold uppercase tracking-widest hover:bg-foreground/80 transition-colors mb-6"
          >
            Start a Return or Exchange
          </button>
          <div className="flex flex-col sm:flex-row gap-4 justify-center text-sm">
            <span className="text-muted-foreground">Email: <span className="text-foreground font-medium">customercare@bestafashion.in</span></span>
            <span className="hidden sm:inline text-muted-foreground/30">|</span>
            <span className="text-muted-foreground">Call: <span className="text-foreground font-medium">+91-9377637787</span></span>
          </div>
          <p className="text-sm text-muted-foreground mt-4" data-testid="text-grievance-officer">
            Grievance Officer: <span className="text-foreground font-medium">Mr. Vijay More</span>
          </p>
        </section>
      </div>
    </div>
  );
}
