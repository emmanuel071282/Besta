import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import type { Product } from "@shared/schema";

process.env.DATABASE_URL ||= "postgres://unused:unused@127.0.0.1:1/unused";
process.env.CHAT_AI_DAILY_LIMIT = "3";
const { answerQuestion, basicAnswer, findPincode } = await import("../support-chat");

const product = (id: number, name: string, price: string, subcategory: string) =>
  ({ id, name, price, costPrice: "123.45", category: "Ladies", subcategory, sizes: ["S", "M"] }) as unknown as Product;
const PRODUCTS = [
  product(1, "Relaxed Fit Terry Hoodie - Black", "599", "Sweatshirts"),
  product(2, "Ribbed Cord Set", "899", "Cord Sets"),
];
const AHMEDABAD = { serviceable: true, pincode: "380015", deliveryDays: 1, deliveryFee: 5900, source: "zone" as const, message: "Delivery to Ahmedabad in 1 business day." };

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
  delete process.env.OPENAI_API_KEY;
});

test("common questions get a built-in answer", () => {
  const ask = (q: string) => basicAnswer(q, PRODUCTS, null);
  assert.match(ask("How many days do I have to return a hoodie?").reply, /within 10 days/);
  assert.match(ask("Do you have COD?").reply, /don't offer cash on delivery/);
  assert.match(ask("My hoodie came torn").reply, /within 48 hours/);
  assert.match(ask("Give me a discount code").reply, /can't give discount codes/);
  assert.match(ask("what are the delivery charges").reply, /₹1500/);
  assert.match(ask("where is your store").reply, /online only/);
  assert.match(basicAnswer("delivery to 380015?", PRODUCTS, AHMEDABAD).reply, /Ahmedabad in 1 business day.*₹59/);
  assert.deepEqual(ask("show me hoodies").products.map((p) => p.id), [1]);
  assert.deepEqual(ask("anything under 700").products.map((p) => p.id), [1]);
  assert.match(ask("cord sets under 500").reply, /couldn't find/);
});

test("questions that need a person are handed over", () => {
  for (const q of ["Where is my order?", "I want to talk to a person", "Do you do wholesale?"]) {
    assert.equal(basicAnswer(q, PRODUCTS, null).handoff, true, q);
  }
});

test("pincodes are found, phone numbers are not mistaken for one", () => {
  assert.equal(findPincode("deliver to 380015 please"), "380015");
  assert.equal(findPincode("call 9876543210"), null);
});

test("the AI answer is used, hides cost prices, and stops at the daily limit", async () => {
  process.env.OPENAI_API_KEY = "test-key";
  let sent: any;
  let calls = 0;
  const respondWith = (status: number, body: unknown) => {
    globalThis.fetch = (async (_url: unknown, init: RequestInit) => {
      calls++;
      sent = JSON.parse(init.body as string);
      return new Response(JSON.stringify(body), { status });
    }) as typeof fetch;
  };
  const completion = { choices: [{ message: { content: JSON.stringify({ reply: "Try this one.", productIds: [2, 2, 999], handoff: false }) } }] };

  respondWith(200, completion);
  const answer = await answerQuestion("something for a party", [{ role: "user", text: "hi" }], PRODUCTS, null);
  assert.deepEqual(answer, { reply: "Try this one.", products: [{ id: 2, name: "Ribbed Cord Set", price: "899" }], handoff: false });
  assert.equal(sent.messages.at(-1).content, "something for a party");
  assert.doesNotMatch(JSON.stringify(sent), /123\.45/);

  respondWith(500, { error: "down" });
  assert.match((await answerQuestion("Do you have COD?", [], PRODUCTS, null)).reply, /cash on delivery/);

  respondWith(200, completion);
  await answerQuestion("a", [], PRODUCTS, null);
  assert.equal(calls, 3);
  await answerQuestion("b", [], PRODUCTS, null);
  assert.equal(calls, 3);
});
