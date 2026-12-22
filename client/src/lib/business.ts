// Business details shown to customers. Indian e-commerce rules require the legal name,
// address, customer care and grievance contacts on the site, so keep them here in one place.
export const BUSINESS = {
  tradeName: "BESTA Fashion",
  /** Registered legal name and full address. Shown on the Contact page once filled in. */
  legalName: "",
  address: "Ahmedabad, Gujarat, India",
  gstin: "24ABGFB7929N1ZY",
  email: "customercare@bestafashion.in",
  phone: "+91-9377637787",
  phoneHref: "tel:+919377637787",
  hours: "Monday to Saturday, 10 AM to 7 PM",
  grievanceOfficer: "Mr. Vijay More",
} as const;
