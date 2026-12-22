import { useState, useRef, useEffect } from "react";
import { MessageCircle, X, Send } from "lucide-react";
import { apiRequest } from "@/lib/queryClient";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import { POLICY_TEXT, type ChatAnswer } from "@shared/support-info";

type MessageType = "bot" | "user";
interface Message {
  id: number;
  type: MessageType;
  text: string;
  buttons?: { label: string; value: string }[];
  products?: ChatAnswer["products"];
}

type Step =
  | "menu"
  | "return_order" | "return_item" | "return_reason" | "return_mobile" | "return_done"
  | "exchange_order" | "exchange_item" | "exchange_for" | "exchange_mobile" | "exchange_done"
  | "policy" | "contact" | "typing" | "question_mobile";

interface ChatData {
  type: "return" | "exchange" | "question" | null;
  orderNumber: string;
  itemDescription: string;
  reason: string;
  extraDetails: string;
  mobile: string;
}

let msgId = 1;
function msg(type: MessageType, text: string, buttons?: { label: string; value: string }[]): Message {
  return { id: msgId++, type, text, buttons };
}

const RETURN_REASONS = [
  { label: "Wrong size", value: "Wrong size" },
  { label: "Defective / damaged", value: "Defective or damaged item" },
  { label: "Not as described", value: "Item not as described" },
  { label: "Changed my mind", value: "Changed mind" },
  { label: "Wrong item received", value: "Wrong item received" },
];

const EMPTY_DATA: ChatData = { type: null, orderNumber: "", itemDescription: "", reason: "", extraDetails: "", mobile: "" };
const MOBILE = /^[6-9]\d{9}$/;
const THINKING = "Typing...";

export function ChatWidget() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [step, setStep] = useState<Step>("menu");
  const [inputValue, setInputValue] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [data, setData] = useState<ChatData>(EMPTY_DATA);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: user } = useQuery<any>({ queryKey: ["/api/auth/me"] });

  useEffect(() => {
    const handler = () => {
      setIsOpen(true);
    };
    window.addEventListener("open-besta-chat", handler);
    return () => window.removeEventListener("open-besta-chat", handler);
  }, []);

  useEffect(() => {
    if (isOpen && messages.length === 0) {
      startChat();
    }
  }, [isOpen]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  function startChat() {
    const name = user?.name ? ` ${user.name.split(" ")[0]}` : "";
    setMessages([
      msg("bot", `Hi${name}! 👋 I'm BESTA's automated assistant.\n\nType your question below, or choose an option:`, [
        { label: "↩ Return a product", value: "return" },
        { label: "🔄 Exchange a product", value: "exchange" },
        { label: "📋 Return & exchange policy", value: "policy" },
        { label: "📞 Contact us", value: "contact" },
      ]),
    ]);
    setStep("menu");
  }

  function addBotMsg(text: string, buttons?: { label: string; value: string }[]) {
    setMessages(prev => [...prev, msg("bot", text, buttons)]);
  }

  function addUserMsg(text: string) {
    setMessages(prev => [...prev, msg("user", text)]);
  }

  function handleButton(value: string) {
    if (step === "menu") {
      if (value === "return") {
        addUserMsg("↩ Return a product");
        setData(d => ({ ...d, type: "return" }));
        setTimeout(() => {
          addBotMsg("Sure! Let's process your return.\n\nPlease enter your **order number** (e.g. ORD-12345):");
          setStep("return_order");
        }, 400);
      } else if (value === "exchange") {
        addUserMsg("🔄 Exchange a product");
        setData(d => ({ ...d, type: "exchange" }));
        setTimeout(() => {
          addBotMsg("No problem! Let's set up your exchange.\n\nPlease enter your **order number** (e.g. ORD-12345):");
          setStep("exchange_order");
        }, 400);
      } else if (value === "policy") {
        addUserMsg("📋 Return & exchange policy");
        setTimeout(() => {
          addBotMsg(POLICY_TEXT, [
            { label: "↩ Return a product", value: "go_return" },
            { label: "🔄 Exchange a product", value: "go_exchange" },
            { label: "🏠 Back to menu", value: "back" },
          ]);
          setStep("policy");
        }, 400);
      } else if (value === "contact") {
        addUserMsg("📞 Contact us");
        setTimeout(() => {
          addBotMsg("You can reach our support team:\n\n📞 Phone: +91-9377637787\n📧 Email: customercare@bestafashion.in\n⏰ Hours: Mon–Sat, 10 AM – 7 PM\n\nOr submit a return/exchange request and we'll call you back!", [
            { label: "↩ Start a return", value: "go_return" },
            { label: "🔄 Start an exchange", value: "go_exchange" },
            { label: "🏠 Back to menu", value: "back" },
          ]);
          setStep("contact");
        }, 400);
      }
    } else if (step === "policy" || step === "contact") {
      if (value === "go_return") {
        addUserMsg("↩ Return a product");
        setData(d => ({ ...d, type: "return" }));
        setTimeout(() => {
          addBotMsg("Please enter your **order number** (e.g. ORD-12345):");
          setStep("return_order");
        }, 400);
      } else if (value === "go_exchange") {
        addUserMsg("🔄 Exchange a product");
        setData(d => ({ ...d, type: "exchange" }));
        setTimeout(() => {
          addBotMsg("Please enter your **order number** (e.g. ORD-12345):");
          setStep("exchange_order");
        }, 400);
      } else if (value === "back") {
        addUserMsg("🏠 Back to menu");
        setTimeout(() => {
          addBotMsg("How else can I help you?", [
            { label: "↩ Return a product", value: "return" },
            { label: "🔄 Exchange a product", value: "exchange" },
            { label: "📋 Return & exchange policy", value: "policy" },
            { label: "📞 Contact us", value: "contact" },
          ]);
          setStep("menu");
        }, 400);
      }
    } else if (step === "return_reason") {
      addUserMsg(value);
      setData(d => ({ ...d, reason: value }));
      setTimeout(() => {
        const mobile = user?.mobile || "";
        if (mobile) {
          addBotMsg(`Got it!\n\nShould we contact you on your registered number **+91 ${mobile}**?`, [
            { label: "✅ Yes, use this number", value: "use_registered" },
            { label: "📱 Use a different number", value: "use_other" },
          ]);
          setStep("return_mobile");
        } else {
          addBotMsg("Please enter your **mobile number** for us to contact you:");
          setStep("return_mobile");
        }
      }, 400);
    } else if (step === "return_mobile") {
      if (value === "use_registered") {
        addUserMsg("✅ Yes, use this number");
        setData(d => ({ ...d, mobile: user?.mobile || "" }));
        submitRequest({ ...data, mobile: user?.mobile || "", reason: data.reason });
      } else if (value === "use_other") {
        addUserMsg("📱 Use a different number");
        addBotMsg("Please enter your **10-digit mobile number**:");
      }
    } else if (step === "exchange_mobile" || step === "question_mobile") {
      if (value === "use_registered") {
        addUserMsg("✅ Yes, use this number");
        setData(d => ({ ...d, mobile: user?.mobile || "" }));
        submitRequest({ ...data, mobile: user?.mobile || "" });
      } else if (value === "use_other") {
        addUserMsg("📱 Use a different number");
        addBotMsg("Please enter your **10-digit mobile number**:");
      }
    }
  }

  async function askQuestion(question: string) {
    const history = messages
      .filter(m => m.text !== THINKING)
      .slice(-8)
      .map(m => ({ role: m.type === "user" ? "user" : "assistant", text: m.text.slice(0, 1000) }));
    addUserMsg(question);
    addBotMsg(THINKING);
    setIsSubmitting(true);
    setStep("menu");
    let answer: ChatAnswer;
    try {
      const response = await apiRequest("POST", "/api/support/chat", { message: question, history });
      answer = await response.json();
    } catch {
      answer = { reply: "Sorry, I can't answer right now. Share your mobile number and our team will call you back.", products: [], handoff: true };
    }
    setMessages(prev => [
      ...prev.filter(m => m.text !== THINKING),
      {
        ...msg("bot", answer.reply, answer.handoff ? [
          { label: "📞 Ask for a call back", value: "callback" },
          { label: "🏠 Back to menu", value: "restart" },
        ] : [{ label: "🏠 Back to menu", value: "restart" }]),
        products: answer.products,
      },
    ]);
    if (answer.handoff) setData({ ...EMPTY_DATA, type: "question", reason: question });
    setIsSubmitting(false);
  }

  function askForCallback() {
    addUserMsg("📞 Ask for a call back");
    if (user?.mobile) {
      addBotMsg(`Should we call your registered number **+91 ${user.mobile}**?`, [
        { label: "✅ Yes, use this number", value: "use_registered" },
        { label: "📱 Use a different number", value: "use_other" },
      ]);
    } else {
      addBotMsg("Please enter your **10-digit mobile number**:");
    }
    setStep("question_mobile");
  }

  function handleTextSubmit() {
    const val = inputValue.trim();
    if (!val || isSubmitting) return;
    setInputValue("");

    if (!needsInput) {
      if (step === "return_reason") handleButton(val);
      else askQuestion(val);
    } else if ((step === "return_order" || step === "exchange_order") && !/\d/.test(val)) {
      // Order numbers always contain digits, so this is a question.
      askQuestion(val);
    } else if (step === "question_mobile") {
      if (!MOBILE.test(val)) {
        addBotMsg("That doesn't look like a valid 10-digit Indian mobile number. Please try again:");
        return;
      }
      addUserMsg(val);
      submitRequest({ ...data, mobile: val });
    } else if (step === "return_order") {
      addUserMsg(val);
      setData(d => ({ ...d, orderNumber: val }));
      setTimeout(() => {
        addBotMsg("Which item would you like to return? Please describe it briefly (e.g. \"Blue denim jacket, size M\"):");
        setStep("return_item");
      }, 400);
    } else if (step === "return_item") {
      addUserMsg(val);
      setData(d => ({ ...d, itemDescription: val }));
      setTimeout(() => {
        addBotMsg("What is the reason for returning this item?", RETURN_REASONS);
        setStep("return_reason");
      }, 400);
    } else if (step === "return_mobile") {
      if (!/^[6-9]\d{9}$/.test(val)) {
        addBotMsg("That doesn't look like a valid 10-digit Indian mobile number. Please try again:");
        return;
      }
      addUserMsg(val);
      setData(d => ({ ...d, mobile: val }));
      submitRequest({ ...data, mobile: val });
    } else if (step === "exchange_order") {
      addUserMsg(val);
      setData(d => ({ ...d, orderNumber: val }));
      setTimeout(() => {
        addBotMsg("Which item would you like to exchange? Please describe it (e.g. \"Red kurta, size S\"):");
        setStep("exchange_item");
      }, 400);
    } else if (step === "exchange_item") {
      addUserMsg(val);
      setData(d => ({ ...d, itemDescription: val }));
      setTimeout(() => {
        addBotMsg("What would you like to exchange it for? Please specify the size, colour, or variant (e.g. \"Size M\" or \"Blue colour\"):");
        setStep("exchange_for");
      }, 400);
    } else if (step === "exchange_for") {
      addUserMsg(val);
      setData(d => ({ ...d, extraDetails: val, reason: `Exchange for: ${val}` }));
      setTimeout(() => {
        const mobile = user?.mobile || "";
        if (mobile) {
          addBotMsg(`Should we contact you on your registered number **+91 ${mobile}**?`, [
            { label: "✅ Yes, use this number", value: "use_registered" },
            { label: "📱 Use a different number", value: "use_other" },
          ]);
          setStep("exchange_mobile");
        } else {
          addBotMsg("Please enter your **10-digit mobile number** for us to contact you:");
          setStep("exchange_mobile");
        }
      }, 400);
    } else if (step === "exchange_mobile") {
      if (!/^[6-9]\d{9}$/.test(val)) {
        addBotMsg("That doesn't look like a valid 10-digit mobile number. Please try again:");
        return;
      }
      addUserMsg(val);
      setData(d => ({ ...d, mobile: val }));
      submitRequest({ ...data, mobile: val });
    }
  }

  async function submitRequest(finalData: ChatData) {
    setIsSubmitting(true);
    setStep("typing");
    addBotMsg("Submitting your request...");
    try {
      const response = await apiRequest("POST", "/api/support/request", {
        mobile: finalData.mobile,
        type: finalData.type,
        orderNumber: finalData.orderNumber || "-",
        itemDescription: finalData.itemDescription || "Question from the website chat",
        reason: finalData.reason,
        extraDetails: finalData.extraDetails,
      });
      const result = await response.json();
      setMessages(prev => prev.filter(m => m.text !== "Submitting your request..."));
      if (finalData.type === "question") {
        addBotMsg(
          `✅ Your question has been sent to our team.\n\n🎫 Ticket Number: **${result.ticketNumber}**\n\nWe will call you on **+91 ${finalData.mobile}**. Our hours are Monday to Saturday, 10 AM to 7 PM.`,
          [{ label: "🏠 Back to main menu", value: "restart" }]
        );
        setStep("return_done");
        return;
      }
      const typeLabel = finalData.type === "return" ? "Return" : "Exchange";
      addBotMsg(
        `✅ Your ${typeLabel} request has been submitted!\n\n🎫 Ticket Number: **${result.ticketNumber}**\n\nOur team will contact you on **+91 ${finalData.mobile}** within 24 hours.\n\n**Next steps:**\n• Keep the item ready for pickup\n• Our team will arrange a free pickup\n• Refund/exchange processed after inspection`,
        [{ label: "🏠 Back to main menu", value: "restart" }]
      );
      setStep("return_done");
    } catch (err: any) {
      setMessages(prev => prev.filter(m => m.text !== "Submitting your request..."));
      addBotMsg("Sorry, something went wrong. Please try again or contact us directly at customercare@bestafashion.in", [
        { label: "🔄 Try again", value: "restart" },
      ]);
      setStep("menu");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleButtonClick(value: string) {
    if (value === "callback") {
      askForCallback();
      return;
    }
    if (value === "restart") {
      addUserMsg("🏠 Back to main menu");
      setData(EMPTY_DATA);
      setTimeout(() => {
        addBotMsg("How else can I help you?", [
          { label: "↩ Return a product", value: "return" },
          { label: "🔄 Exchange a product", value: "exchange" },
          { label: "📋 Return & exchange policy", value: "policy" },
          { label: "📞 Contact us", value: "contact" },
        ]);
        setStep("menu");
      }, 400);
      return;
    }
    handleButton(value);
  }

  function renderText(text: string) {
    return text.split("\n").map((line, i) => {
      const parts = line.split(/\*\*(.*?)\*\*/g);
      return (
        <span key={i}>
          {parts.map((part, j) =>
            j % 2 === 1 ? <strong key={j}>{part}</strong> : part
          )}
          {i < text.split("\n").length - 1 && <br />}
        </span>
      );
    });
  }

  const needsInput = [
    "return_order", "return_item", "return_mobile",
    "exchange_order", "exchange_item", "exchange_for", "exchange_mobile",
    "question_mobile"
  ].includes(step);

  const inputPlaceholder: Record<string, string> = {
    return_order: "Enter order number...",
    return_item: "Describe the item...",
    return_mobile: "Enter 10-digit mobile number...",
    exchange_order: "Enter order number...",
    exchange_item: "Describe the item...",
    exchange_for: "e.g. Size L, Blue colour...",
    exchange_mobile: "Enter 10-digit mobile number...",
    question_mobile: "Enter 10-digit mobile number...",
  };

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        aria-label="Chat with BESTA Support"
        data-testid="button-open-chat"
        className="fixed bottom-4 right-4 md:bottom-6 md:right-6 z-40 h-12 w-12 md:h-14 md:w-auto md:px-5 rounded-full bg-foreground text-background shadow-lg ring-1 ring-background/30 flex items-center justify-center gap-2 hover:bg-brand hover:text-brand-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
      >
        <MessageCircle className="w-5 h-5" />
        <span className="hidden md:inline text-sm font-semibold">Chat with us</span>
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[360px] max-w-[calc(100vw-2rem)] bg-white rounded-2xl shadow-2xl border border-gray-200 flex flex-col overflow-hidden"
      style={{ height: "520px", maxHeight: "calc(100dvh - 2rem)" }}>
      <div className="bg-gradient-to-r from-orange-500 to-pink-500 px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-white/20 rounded-full flex items-center justify-center">
            <MessageCircle className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-white font-semibold text-sm">BESTA Support</p>
            <p className="text-white/80 text-xs">Questions, returns & exchanges</p>
          </div>
        </div>
        <button
          onClick={() => setIsOpen(false)}
          className="text-white/80 hover:text-white transition-colors"
          data-testid="button-close-chat"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3 bg-gray-50">
        {messages.map((m, i) => (
          <div key={m.id} className={`flex flex-col gap-1 ${m.type === "user" ? "items-end" : "items-start"}`}>
            <div className={`max-w-[85%] px-3 py-2 rounded-2xl text-sm leading-relaxed ${
              m.type === "user"
                ? "bg-gradient-to-r from-orange-500 to-pink-500 text-white rounded-br-sm"
                : "bg-white text-gray-800 shadow-sm border border-gray-100 rounded-bl-sm"
            }`}>
              {renderText(m.text)}
            </div>
            {m.products && m.products.length > 0 && (
              <div className="flex flex-col gap-1.5 w-[85%]">
                {m.products.map(p => (
                  <Link
                    key={p.id}
                    href={`/product/${p.id}`}
                    onClick={() => setIsOpen(false)}
                    data-testid={`link-chat-product-${p.id}`}
                    className="flex items-center justify-between gap-3 text-sm px-3 py-2 bg-white border border-gray-200 rounded-xl hover:border-orange-400 transition-colors"
                  >
                    <span className="text-gray-800">{p.name}</span>
                    <span className="font-semibold text-orange-600 shrink-0">₹{p.price}</span>
                  </Link>
                ))}
              </div>
            )}
            {/* Only the latest message keeps its buttons: older ones belong to a finished step. */}
            {i === messages.length - 1 && m.buttons && m.buttons.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-w-[90%]">
                {m.buttons.map(btn => (
                  <button
                    key={btn.value}
                    onClick={() => handleButtonClick(btn.value)}
                    disabled={isSubmitting}
                    data-testid={`button-chat-${btn.value}`}
                    className="text-xs px-3 py-1.5 bg-white border border-orange-400 text-orange-600 rounded-full hover:bg-orange-50 transition-colors font-medium disabled:opacity-50"
                  >
                    {btn.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        ))}
        <div ref={bottomRef} />
      </div>

      <div className="border-t border-gray-100 bg-white p-2 flex gap-2 items-center">
        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={e => setInputValue(e.target.value)}
          onKeyDown={e => e.key === "Enter" && handleTextSubmit()}
          placeholder={inputPlaceholder[step] || "Type your question..."}
          aria-label="Your message"
          maxLength={500}
          data-testid="input-chat-message"
          className="flex-1 text-sm border border-gray-200 rounded-full px-4 py-2 outline-none focus:border-orange-400 transition-colors disabled:opacity-50"
        />
        <button
          onClick={handleTextSubmit}
          disabled={!inputValue.trim() || isSubmitting}
          aria-label="Send"
          data-testid="button-chat-send"
          className="w-9 h-9 bg-gradient-to-r from-orange-500 to-pink-500 rounded-full flex items-center justify-center text-white disabled:opacity-40 transition-opacity flex-shrink-0"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
