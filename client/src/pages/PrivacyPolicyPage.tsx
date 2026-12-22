import { usePageMeta } from "@/hooks/use-page-meta";
const CONTACT_EMAIL = "customercare@bestafashion.in";

const SECTIONS: { title: string; body: string[] }[] = [
  {
    title: "Who we are",
    body: [
      "BESTA Fashion (\"BESTA\", \"we\", \"us\") runs the online store at bestafashion.in and the BESTA mobile app. This policy explains what personal information we collect when you use either of them, why we collect it, and the choices you have.",
    ],
  },
  {
    title: "What we collect",
    body: [
      "Account details: your name, mobile number, email address and, if you give it, your birthday.",
      "Order details: delivery addresses, the items you buy, order and return history, and payment status. Card, UPI and net-banking details are entered on our payment partner's secure page; we never see or store your full card number or UPI PIN.",
      "Style details you choose to share: size profile answers, photos you upload to visual search, and messages you send to the AI stylist or type in the website chat.",
      "Technical details: a sign-in cookie that keeps you logged in, and basic logs (such as IP address, device and browser type) that we use to keep the service secure and working.",
    ],
  },
  {
    title: "How we use it",
    body: [
      "To create and secure your account, including sending one-time sign-in codes to your mobile.",
      "To take payment, ship your orders, handle returns and exchanges, and send you order updates.",
      "To recommend sizes and products when you use the size profile, visual search or AI stylist.",
      "To prevent fraud, meet our legal and tax obligations, and improve the store.",
      "To send offers, only where you have agreed to receive them. You can opt out at any time.",
    ],
  },
  {
    title: "Who we share it with",
    body: [
      "We do not sell your personal information. We share only what is needed with service providers who work for us: our payment gateway (to take payment), SMS and WhatsApp messaging providers (to send codes and order updates), courier and logistics partners (to deliver and pick up orders), our cloud hosting provider (to run the store), and AI providers (to answer website chat, stylist and visual-search requests).",
      "We may also share information when the law requires it, for example with tax authorities or in response to a valid legal request.",
    ],
  },
  {
    title: "How long we keep it",
    body: [
      "We keep your account information while your account is open. Order and invoice records are kept for as long as Indian tax and accounting law requires (generally up to 8 years), even after an account is deleted. Photos uploaded to visual search are used to answer your search and are not used to identify you.",
    ],
  },
  {
    title: "Your choices and rights",
    body: [
      "You can see and update your profile from My Account in the app or on the website.",
      "You can ask us to delete your account and personal data at any time from My Account > Delete my account, or at bestafashion.in/delete-account. We complete deletion within 30 days, except for records we must keep by law.",
      `For any other privacy request or complaint, write to ${CONTACT_EMAIL}. We reply within 30 days.`,
    ],
  },
  {
    title: "Security",
    body: [
      "Traffic to the store and app is encrypted with HTTPS, sign-in uses one-time codes instead of passwords, and access to customer data is limited to staff who need it.",
    ],
  },
  {
    title: "Children",
    body: [
      "BESTA sells clothing for all ages, but accounts are for adults. We do not knowingly collect personal information from children under 18.",
    ],
  },
  {
    title: "Changes to this policy",
    body: [
      "If we change this policy we will update the date below, and for significant changes we will tell you in the app or by message.",
    ],
  },
];

export default function PrivacyPolicyPage() {
  usePageMeta({ title: "Privacy Policy — BESTA", description: "What personal information BESTA collects and why." });
  return (
    <div className="min-h-screen bg-background pt-28 pb-20">
      <div className="container mx-auto px-4 md:px-6 max-w-3xl">
        <h1 className="text-3xl md:text-4xl font-bold tracking-tight mb-2">Privacy Policy</h1>
        <p className="text-sm text-muted-foreground mb-10">Last updated: 21 December 2026</p>
        <div className="space-y-10">
          {SECTIONS.map((section) => (
            <section key={section.title}>
              <h2 className="text-sm font-bold uppercase tracking-widest mb-3">{section.title}</h2>
              <div className="space-y-3 text-sm leading-relaxed text-muted-foreground">
                {section.body.map((p, i) => (
                  <p key={i}>{p}</p>
                ))}
              </div>
            </section>
          ))}
          <section>
            <h2 className="text-sm font-bold uppercase tracking-widest mb-3">Contact</h2>
            <p className="text-sm text-muted-foreground">
              BESTA Fashion, Ahmedabad, Gujarat, India.{" "}
              <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
