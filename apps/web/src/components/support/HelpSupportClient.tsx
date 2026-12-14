"use client";

import { useMemo, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  ChevronDown,
  ChevronRight,
  Heart,
  MessageCircle,
  Phone,
  Search,
  ShoppingBag,
  Truck,
  User,
  UserCheck,
  X,
} from "lucide-react";
import { apiFetch } from "@/lib/api-client";
import type { AuthUser, CartItem, WatchlistEntry } from "@/types/store";

const emptySubscribe = () => () => {};

function readStorage<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

interface SupportTicket {
  id: string;
  status: "active" | "closed";
  title: string;
  meta: string;
}

const INITIAL_TICKETS: SupportTicket[] = [
  {
    id: "GRV-2026-4910",
    status: "active",
    title: "Upgrade finish to 8K Resin Print before casting",
    meta: "Order #AC-2026-8419 • Vighnaharta Ganesha • Updated 2h ago",
  },
  {
    id: "GRV-2026-4782",
    status: "active",
    title: "Confirm Delhivery fragile-handling scan at Bengaluru Hub",
    meta: "Order #AC-2026-7904 • Adi Yogi Shiva • Updated 5h ago",
  },
  {
    id: "GRV-2026-4105",
    status: "closed",
    title: "GST Tax Invoice HSN 9703 company GSTIN update",
    meta: "Order #AC-2026-7512 • Crimson Ronin • Resolved 07 Dec",
  },
  {
    id: "GRV-2026-3890",
    status: "closed",
    title: "Resin Cast care & microfiber cleaning instructions",
    meta: "Order #AC-2026-7108 • Dhyana Buddha & Vessel • Resolved 20 Nov",
  },
];

const FAQS = [
  {
    q: "How accurate is the 3D PBR preview?",
    a: "Our 3D viewport uses calibrated roughness and metallic values measured from physical Bengaluru foundry pours. 98% of buyers report the delivered finish matches the 3D preview.",
  },
  {
    q: "7-day transit-damage guarantee",
    a: "Every shipment is insured via Shiprocket / Delhivery. Share an unboxing photo via Chat or Call within 7 days for a free priority replacement or full refund.",
  },
  {
    q: "Why is COD off for Silver 925?",
    a: "Sterling Silver 925 editions are cast to order and hallmarked individually, requiring prepaid UPI, Card, or NetBanking. Resin Cast, 8K Print, and Cast Iron support COD.",
  },
  {
    q: "How do I clean my sculpture?",
    a: "Dust Resin Cast and 8K Print with a dry microfiber brush. Wipe Cast Iron dry, and polish Sterling Silver 925 with the included anti-tarnish cloth.",
  },
];

export function HelpSupportClient() {
  const isHydrated = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const authUser = isHydrated
    ? readStorage<AuthUser | null>("ac_user", null)
    : null;
  const watchlistCount = isHydrated
    ? readStorage<WatchlistEntry[]>("ac_watchlist", []).length
    : 0;
  const bagCount = isHydrated
    ? readStorage<CartItem[]>("ac_cart", []).reduce(
        (sum, i) => sum + i.quantity,
        0,
      )
    : 0;

  const [tickets] = useState<SupportTicket[]>(INITIAL_TICKETS);
  const [ticketFilter, setTicketFilter] = useState<"all" | "active" | "closed">(
    "all",
  );
  const [ticketSearch, setTicketSearch] = useState("");
  const [faqSearch, setFaqSearch] = useState("");
  const [showCallToast, setShowCallToast] = useState(false);

  // Live Chat / Ticket Modal state
  const [chatOpen, setChatOpen] = useState(false);
  const [chatTag, setChatTag] = useState("LIVE FOUNDRY CHAT");
  const [chatTitle, setChatTitle] = useState("Bengaluru Support Desk");
  const [chatMessages, setChatMessages] = useState<
    { sender: "agent" | "user"; text: string }[]
  >([
    {
      sender: "agent",
      text: "Namaste! Share your Order ID or question and we will assist you right away.",
    },
  ]);
  const [chatInput, setChatInput] = useState("");

  const filteredTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return tickets.filter((t) => {
      if (ticketFilter !== "all" && t.status !== ticketFilter) return false;
      if (!q) return true;
      return (
        t.id.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.meta.toLowerCase().includes(q)
      );
    });
  }, [tickets, ticketFilter, ticketSearch]);

  const filteredFaqs = useMemo(() => {
    const q = faqSearch.trim().toLowerCase();
    if (!q) return FAQS;
    return FAQS.filter(
      (f) => f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q),
    );
  }, [faqSearch]);

  const openGeneralChat = () => {
    setChatTag("LIVE FOUNDRY CHAT");
    setChatTitle("Bengaluru Support Desk");
    setChatMessages([
      {
        sender: "agent",
        text: "Namaste! Share your Order ID or question and we will assist you right away.",
      },
    ]);
    setChatOpen(true);
  };

  const openTicketChat = (ticket: SupportTicket) => {
    setChatTag(`TICKET #${ticket.id}`);
    setChatTitle(ticket.title);
    setChatMessages([
      {
        sender: "agent",
        text: `Viewing thread for #${ticket.id}. Reply below to update this ticket.`,
      },
    ]);
    setChatOpen(true);
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const msg = chatInput.trim();
    if (!msg) return;
    setChatMessages((prev) => [...prev, { sender: "user", text: msg }]);
    setChatInput("");
    try {
      await apiFetch(
        "/api/grievances",
        {
          method: "POST",
          body: JSON.stringify({
            category: chatTag,
            description: msg,
          }),
        },
        false,
      );
    } catch {
      // Keep chat responsive offline
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-light-surface text-light-on-surface font-body">
      {/* Shared Top Navigation */}
      <header className="sticky top-0 z-40 bg-light-surface/95 backdrop-blur-md border-b border-light-outline-variant">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-20 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 group shrink-0 focus-visible:outline-2 focus-visible:outline-light-primary rounded"
          >
            <span className="w-9 h-9 rounded bg-light-primary text-light-on-primary flex items-center justify-center font-headline text-xl font-semibold transition-transform duration-150 group-hover:scale-105">
              A
            </span>
            <div className="flex flex-col">
              <span className="font-headline text-base font-semibold text-light-on-surface leading-none">
                Acharya Craft
              </span>
              <span className="font-mono text-[11px] font-bold tracking-wider text-light-on-surface-variant">
                acharyacraft.com
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/track"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors"
            >
              <Truck className="h-4 w-4 text-light-primary" />
              <span className="font-label text-xs font-semibold">Track</span>
            </Link>

            <Link
              href="/products"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors"
            >
              <span className="font-label text-xs font-semibold">Catalog</span>
            </Link>

            <Link
              href={authUser ? "/" : "/auth"}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors"
            >
              {authUser ? (
                <>
                  <UserCheck className="h-4 w-4 text-success" />
                  <span className="hidden md:inline font-label text-xs font-semibold max-w-20 truncate">
                    {authUser.name}
                  </span>
                </>
              ) : (
                <>
                  <User className="h-4 w-4" />
                  <span className="hidden md:inline font-label text-xs font-semibold">
                    Sign In
                  </span>
                </>
              )}
            </Link>

            <Link
              href="/products"
              aria-label="Watchlist"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-light-on-surface hover:border-light-primary transition-colors"
            >
              <Heart className="h-4 w-4 text-light-primary" />
              <span className="font-mono text-[11px] font-bold tabular-nums">
                {watchlistCount}
              </span>
            </Link>

            <Link
              href="/products"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-sm font-semibold hover:bg-light-primary-container transition-colors"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>
                Bag (<span className="tabular-nums">{bagCount}</span>)
              </span>
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Clean Hero Header with Direct Contact Pills */}
        <section className="border-b border-light-outline-variant py-8">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col gap-4">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-2 text-[13px] text-light-on-surface-variant"
            >
              <Link
                href="/"
                className="hover:text-light-primary transition-colors"
              >
                Home
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-light-on-surface font-medium">
                Help &amp; Support
              </span>
            </nav>

            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="flex flex-col gap-1.5">
                <h1 className="font-headline text-[clamp(1.75rem,3.5vw,2.5rem)] leading-[1.15] tracking-[-0.02em] font-bold text-light-on-surface">
                  How can we help?
                </h1>
                <p className="font-body text-[15px] text-light-on-surface-variant">
                  Reach our Bengaluru foundry desk directly or check your
                  active and closed support tickets.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={openGeneralChat}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-light-primary text-light-on-primary font-label text-sm font-semibold hover:bg-light-primary-container transition-all active:scale-95"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>Chat With Us</span>
                  <span className="font-mono text-[11px] opacity-85">~2m</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowCallToast(true)}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-light-on-surface font-label text-sm font-semibold hover:border-light-primary transition-colors"
                >
                  <Phone
                    className="h-4 w-4 text-light-primary"
                    aria-hidden="true"
                  />
                  <span>Call Us</span>
                  <span className="font-mono text-[11px] font-bold text-light-on-surface-variant tabular-nums">
                    +91 80 4120 8890
                  </span>
                </button>
              </div>
            </div>

            {showCallToast && (
              <p className="font-body text-[13px] text-success">
                Connecting to Bengaluru Foundry Desk (+91 80 4120 8890) •
                Mon–Sat, 9:30 AM – 6:30 PM IST.
              </p>
            )}
          </div>
        </section>

        {/* Clean 12-Col Support Workspace */}
        <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* LEFT 7 COLS: Ticket History */}
            <div className="lg:col-span-7 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                <h2 className="font-headline text-2xl sm:text-[28px] font-semibold text-light-on-surface">
                  Your Tickets
                </h2>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="relative">
                    <Search
                      className="h-4 w-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={ticketSearch}
                      onChange={(e) => setTicketSearch(e.target.value)}
                      placeholder="Search tickets..."
                      aria-label="Search tickets"
                      className="w-48 pl-9 pr-3 py-1.5 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-[13px] text-light-on-surface focus:outline-none focus:border-light-primary"
                    />
                  </div>

                  <div
                    className="inline-flex p-0.5 rounded-full bg-light-surface-container-low border border-light-outline-variant"
                    role="group"
                    aria-label="Filter tickets"
                  >
                    {(["all", "active", "closed"] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setTicketFilter(f)}
                        className={`px-3 py-1 rounded-full font-label text-xs font-semibold capitalize transition-colors ${
                          ticketFilter === f
                            ? "bg-light-primary text-light-on-primary"
                            : "text-light-on-surface hover:text-light-primary"
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant divide-y divide-light-outline-variant overflow-hidden">
                {filteredTickets.length === 0 ? (
                  <p className="p-6 text-center text-[13px] text-light-on-surface-variant">
                    No matching support tickets found.
                  </p>
                ) : (
                  filteredTickets.map((ticket) => (
                    <button
                      key={ticket.id}
                      type="button"
                      onClick={() => openTicketChat(ticket)}
                      className="w-full text-left p-5 flex items-center justify-between gap-4 hover:bg-light-surface-container-low/60 transition-colors"
                    >
                      <div className="flex flex-col gap-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span
                            className={`font-mono text-[11px] font-bold tabular-nums ${
                              ticket.status === "active"
                                ? "text-light-primary"
                                : "text-light-on-surface-variant"
                            }`}
                          >
                            #{ticket.id}
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-full font-mono text-[11px] font-bold capitalize ${
                              ticket.status === "active"
                                ? "bg-light-surface-variant text-light-primary"
                                : "bg-light-surface-container-low border border-light-outline-variant text-success"
                            }`}
                          >
                            {ticket.status}
                          </span>
                        </div>
                        <span className="font-title text-base font-semibold text-light-on-surface truncate">
                          {ticket.title}
                        </span>
                        <span className="font-body text-[13px] text-light-on-surface-variant truncate">
                          {ticket.meta}
                        </span>
                      </div>
                      <ChevronRight
                        className="h-4 w-4 text-light-on-surface-variant shrink-0"
                        aria-hidden="true"
                      />
                    </button>
                  ))
                )}
              </div>
            </div>

            {/* RIGHT 5 COLS: Quick Answers */}
            <div className="lg:col-span-5 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-2xl sm:text-[28px] font-semibold text-light-on-surface">
                  Quick Answers
                </h2>
                <div className="relative">
                  <Search
                    className="h-4 w-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    value={faqSearch}
                    onChange={(e) => setFaqSearch(e.target.value)}
                    placeholder="Search FAQs..."
                    aria-label="Search FAQs"
                    className="w-44 pl-9 pr-3 py-1.5 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-[13px] text-light-on-surface focus:outline-none focus:border-light-primary"
                  />
                </div>
              </div>

              <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant divide-y divide-light-outline-variant overflow-hidden">
                {filteredFaqs.map((faq, idx) => (
                  <details key={faq.q} open={idx === 0} className="p-4 group">
                    <summary className="flex items-center justify-between gap-2 cursor-pointer list-none">
                      <span className="font-title text-base font-semibold text-light-on-surface">
                        {faq.q}
                      </span>
                      <ChevronDown
                        className="h-4 w-4 text-light-primary shrink-0 transition-transform group-open:rotate-180"
                        aria-hidden="true"
                      />
                    </summary>
                    <p className="font-body text-[13px] text-light-on-surface-variant pt-2">
                      {faq.a}
                    </p>
                  </details>
                ))}
              </div>

              <div className="px-1 flex flex-wrap items-center justify-between gap-2 text-light-on-surface-variant">
                <span className="font-body text-[13px]">
                  Grievance Officer: Siddharth Menon (Bengaluru)
                </span>
                <span className="font-mono text-[11px] font-bold text-light-primary">
                  48H ACK • 7D RESOLVE
                </span>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* LIVE CHAT / TICKET THREAD MODAL */}
      {chatOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Live Foundry Support Chat"
          className="fixed inset-0 z-50 bg-dark-surface/75 backdrop-blur-md flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-light-outline-variant">
              <div className="flex flex-col">
                <span className="font-mono text-[11px] font-bold text-light-primary">
                  {chatTag}
                </span>
                <span className="font-title text-base font-semibold text-light-on-surface">
                  {chatTitle}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setChatOpen(false)}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-full border border-light-outline-variant text-light-on-surface hover:border-light-primary"
              >
                <X className="h-4 w-4" aria-hidden="true" />
                <span className="font-label text-xs font-semibold">Close</span>
              </button>
            </div>
            <div className="rounded-lg bg-light-surface-container-low border border-light-outline-variant p-4 flex flex-col gap-2 min-h-40 max-h-72 overflow-y-auto">
              {chatMessages.map((m, idx) =>
                m.sender === "agent" ? (
                  <div
                    key={idx}
                    className="rounded bg-light-surface-container-lowest border border-light-outline-variant p-2.5"
                  >
                    <span className="font-mono text-[10px] font-bold text-light-primary block">
                      FOUNDRY SPECIALIST
                    </span>
                    <p className="font-body text-[13px] text-light-on-surface">
                      {m.text}
                    </p>
                  </div>
                ) : (
                  <div
                    key={idx}
                    className="rounded bg-light-primary text-light-on-primary p-2.5 self-end max-w-[85%]"
                  >
                    <p className="font-body text-[13px]">{m.text}</p>
                  </div>
                ),
              )}
            </div>
            <form onSubmit={handleSendChat} className="flex items-center gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Type a message..."
                className="flex-1 px-3.5 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant text-[13px] text-light-on-surface focus:outline-none focus:border-light-primary"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold hover:bg-light-primary-container"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Shared Footer */}
      <footer className="bg-light-surface-container-low border-t border-light-outline-variant py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 md:grid-cols-3 gap-8 items-start">
          <div className="flex flex-col gap-1">
            <span className="font-headline text-base font-semibold text-light-on-surface">
              Acharya Craft — acharyacraft.com
            </span>
            <p className="font-body text-[13px] text-light-on-surface-variant">
              Precision 3D collectibles, sacred idols, and custom foundry
              editions crafted in India.
            </p>
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-label text-sm font-semibold text-light-on-surface">
              Shop &amp; Custom
            </span>
            <div className="flex flex-wrap gap-4">
              <Link
                href="/products"
                className="font-body text-[13px] text-light-on-surface-variant hover:text-light-primary"
              >
                All Sculptures
              </Link>
              <Link
                href="/track"
                className="font-body text-[13px] text-light-on-surface-variant hover:text-light-primary"
              >
                Track Order
              </Link>
              <Link
                href="/studio"
                className="font-body text-[13px] text-light-on-surface-variant hover:text-light-primary"
              >
                AI Custom Studio
              </Link>
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <span className="font-label text-sm font-semibold text-light-on-surface">
              Trust &amp; Compliance
            </span>
            <p className="font-body text-[13px] text-light-on-surface-variant">
              DPDP Act Compliant • 30-Day Price History • UPI / Cards /
              NetBanking / COD
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}
