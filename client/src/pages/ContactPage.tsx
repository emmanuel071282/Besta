import { InfoPage } from "@/components/InfoPage";
import { BUSINESS as B } from "@/lib/business";

const email = <a className="underline" href={`mailto:${B.email}`}>{B.email}</a>;
const phone = <a className="underline" href={B.phoneHref}>{B.phone}</a>;

export default function ContactPage() {
  return (
    <InfoPage
      title="Contact Us"
      description="Phone, email and complaint contacts for BESTA customer care."
      sections={[
        { title: "Customer care", body: [<>Phone: {phone}</>, <>Email: {email}</>, `Hours: ${B.hours}`] },
        {
          title: "Returns and exchanges",
          body: [
            <button className="underline" onClick={() => window.dispatchEvent(new CustomEvent("open-besta-chat"))} data-testid="button-contact-chat">Open the chat to start a return or exchange</button>,
          ],
        },
        {
          title: "Complaints",
          body: [
            `Grievance Officer: ${B.grievanceOfficer}`,
            <>Write to {email} or call {phone}. We acknowledge every complaint within 48 hours and resolve it within one month.</>,
          ],
        },
        { title: "Business details", body: [B.legalName || B.tradeName, B.address, `GSTIN: ${B.gstin}`] },
      ]}
    />
  );
}
