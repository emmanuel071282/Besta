// Return policy text shown in the chat. The server also gives it to the chat assistant,
// so keep it in step with client/src/pages/ExchangePolicyPage.tsx.
export const POLICY_TEXT = `BESTA Return & Exchange Policy:

• Returns: within 10 days of delivery.
• Exchanges: within 30 days of delivery, for another size of the same item.
• Items must be unused and unwashed, with all tags attached.
• Pickup is free. Sale items can be returned too.
• Refunds start within 7 working days of the quality check, to your original payment method.
• Damaged, defective or wrong item? Tell us within 48 hours with photos for a replacement or full refund.
• Some items, such as intimate wear, cosmetics and jewellery, can't be returned. See the Exchange Policy page for details.`;

/** What POST /api/support/chat returns. */
export interface ChatAnswer {
  reply: string;
  products: { id: number; name: string; price: string }[];
  /** True when the question needs a person: the chat then offers a call back. */
  handoff: boolean;
}
