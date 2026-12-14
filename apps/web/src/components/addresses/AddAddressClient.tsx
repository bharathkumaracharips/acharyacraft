"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Bookmark,
  Building2,
  CheckCircle2,
  Download,
  Heart,
  Home,
  LocateFixed,
  MapPin,
  Minus,
  Paintbrush,
  Plus,
  Search,
  Share2,
  ShoppingBag,
  Truck,
  User,
  UserCheck,
  X,
} from "lucide-react";
import { addMyAddress } from "@/lib/api-client";
import type {
  AuthUser,
  CartItem,
  DeliveryAddress,
  WatchlistEntry,
} from "@/types/store";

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

type AddressChipType = "Home" | "Studio" | "Office" | "Other";

const CITY_PRESETS = {
  blr: {
    lat: 12.9784,
    lng: 77.6408,
    x: 52,
    y: 48,
    street: "100 Feet Road, Indiranagar Stage 2",
    landmark: "Opposite CMH Park South Gate",
    pincode: "560038",
    city: "Bengaluru",
    state: "Karnataka",
  },
  bom: {
    lat: 19.0607,
    lng: 72.8362,
    x: 38,
    y: 42,
    street: "Pali Hill, Zig Zag Road, Bandra West",
    landmark: "Near Pali Mala Junction",
    pincode: "400050",
    city: "Mumbai",
    state: "Maharashtra",
  },
  del: {
    lat: 28.5494,
    lng: 77.2001,
    x: 64,
    y: 55,
    street: "Block C, Hauz Khas Enclave",
    landmark: "Near Hauz Khas Metro Gate 2",
    pincode: "110016",
    city: "New Delhi",
    state: "Delhi",
  },
} as const;

const ZONES = [
  {
    street: "100 Feet Road, Indiranagar Stage 2",
    pincode: "560038",
    city: "Bengaluru",
    state: "Karnataka",
  },
  {
    street: "CMH Road, HAL 2nd Stage",
    pincode: "560008",
    city: "Bengaluru",
    state: "Karnataka",
  },
  {
    street: "Domlur 2nd Stage, Inner Ring Rd",
    pincode: "560071",
    city: "Bengaluru",
    state: "Karnataka",
  },
  {
    street: "Ulsoor Lake South Promenade",
    pincode: "560042",
    city: "Bengaluru",
    state: "Karnataka",
  },
];

export function AddAddressClient() {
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

  // Map state
  const [pinPos, setPinPos] = useState({ x: 52, y: 48 });
  const [coords, setCoords] = useState({ lat: 12.9784, lng: 77.6408 });
  const [zoomLevel, setZoomLevel] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const [mapSearch, setMapSearch] = useState("");

  // Form state
  const [fullName, setFullName] = useState(() => authUser?.name ?? "");
  const [mobile, setMobile] = useState(
    () => authUser?.mobile?.replace(/^\+91/, "") ?? "",
  );
  const [flat, setFlat] = useState("");
  const [street, setStreet] = useState("100 Feet Road, Indiranagar Stage 2");
  const [landmark, setLandmark] = useState("Opposite CMH Park South Gate");
  const [pincode, setPincode] = useState("560038");
  const [city, setCity] = useState("Bengaluru");
  const [stateName, setStateName] = useState("Karnataka");
  const [addrType, setAddrType] = useState<AddressChipType>("Home");
  const [isDefault, setIsDefault] = useState(true);

  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState<{
    title: string;
    sub: string;
  } | null>(null);

  // Import & Share modals
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const applyPreset = (key: keyof typeof CITY_PRESETS) => {
    const p = CITY_PRESETS[key];
    setCoords({ lat: p.lat, lng: p.lng });
    setPinPos({ x: p.x, y: p.y });
    setStreet(p.street);
    setLandmark(p.landmark);
    setPincode(p.pincode);
    setCity(p.city);
    setStateName(p.state);
  };

  const handleMapPointer = (
    e: React.PointerEvent<HTMLDivElement>,
    el: HTMLDivElement,
  ) => {
    const rect = el.getBoundingClientRect();
    const px = Math.max(8, Math.min(92, ((e.clientX - rect.left) / rect.width) * 100));
    const py = Math.max(16, Math.min(90, ((e.clientY - rect.top) / rect.height) * 100));
    setPinPos({ x: px, y: py });
    setCoords({
      lat: 12.96 + (100 - py) * 0.0004,
      lng: 77.62 + px * 0.0004,
    });
    const zoneIdx = Math.floor((px + py) / 45) % ZONES.length;
    const z = ZONES[zoneIdx];
    setStreet(z.street);
    setPincode(z.pincode);
    setCity(z.city);
    setStateName(z.state);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const labelForBackend: "Home" | "Work" | "Other" =
      addrType === "Office" || addrType === "Studio"
        ? "Work"
        : addrType === "Home"
          ? "Home"
          : "Other";
    const line1 = [flat.trim(), street.trim(), landmark.trim()]
      .filter(Boolean)
      .join(", ");

    let savedAddr: DeliveryAddress = {
      id: `addr-${Date.now()}`,
      label: labelForBackend,
      fullName: fullName.trim() || "Collector",
      mobile: `+91${mobile.replace(/\D/g, "").slice(-10)}`,
      pincode: pincode.trim(),
      addressLine1: line1 || street.trim(),
      city: city.trim(),
      state: stateName.trim(),
    };

    try {
      const token =
        typeof window !== "undefined"
          ? window.localStorage.getItem("ac_access_token")
          : null;
      if (token) {
        savedAddr = await addMyAddress({
          label: labelForBackend,
          fullName: savedAddr.fullName,
          mobile: savedAddr.mobile,
          pincode: savedAddr.pincode,
          addressLine1: savedAddr.addressLine1,
          city: savedAddr.city,
          state: savedAddr.state,
        });
      }
    } catch {
      // Fallback to local storage save
    }

    try {
      const existing = readStorage<DeliveryAddress[]>("ac_addresses", []);
      const updated = isDefault
        ? [savedAddr, ...existing]
        : [...existing, savedAddr];
      localStorage.setItem("ac_addresses", JSON.stringify(updated));
    } catch {
      // Ignore
    }

    setSavedBanner({
      title: `${addrType} address saved for ${savedAddr.fullName}`,
      sub: `${savedAddr.city} — ${savedAddr.pincode} • Ready for checkout & sharing.`,
    });
    setSaving(false);
  };

  const handleApplyImport = () => {
    const val = importText.toLowerCase();
    if (
      val.includes("400050") ||
      val.includes("bandra") ||
      val.includes("mumbai")
    ) {
      applyPreset("bom");
      setFullName("Meera Deshmukh");
      setMobile("9820145520");
      setFlat("14B, Art Foundry Loft, 3rd Floor");
    } else if (
      val.includes("110016") ||
      val.includes("hauz") ||
      val.includes("delhi")
    ) {
      applyPreset("del");
      setFullName("Rohan Verma");
      setMobile("9811044321");
      setFlat("C-22, Ground Floor");
    } else {
      applyPreset("blr");
    }
    setImportOpen(false);
  };

  const shareLink = `https://acharyacraft.com/addr/AC-${pincode || "560038"}`;

  const typeChips: {
    id: AddressChipType;
    icon: typeof Home;
  }[] = [
    { id: "Home", icon: Home },
    { id: "Studio", icon: Paintbrush },
    { id: "Office", icon: Building2 },
    { id: "Other", icon: Bookmark },
  ];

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
        {/* Page Header with Share & Import Actions */}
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
              <Link
                href="/track"
                className="hover:text-light-primary transition-colors"
              >
                Addresses
              </Link>
              <span aria-hidden="true">/</span>
              <span className="text-light-on-surface font-medium">
                Add New Address
              </span>
            </nav>

            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="flex flex-col gap-1">
                <h1 className="font-headline text-[clamp(1.75rem,3.5vw,2.5rem)] leading-[1.15] tracking-[-0.02em] font-bold text-light-on-surface">
                  Add delivery address
                </h1>
                <p className="font-body text-[15px] text-light-on-surface-variant max-w-prose">
                  Pin your exact drop point on the live map, fill in building
                  details, or import a shared address code.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-sm font-semibold hover:border-light-primary active:scale-95 transition-colors"
                >
                  <Download
                    className="h-4 w-4 text-light-primary"
                    aria-hidden="true"
                  />
                  <span>Import Address</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setCopied(false);
                    setShareOpen(true);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-full bg-light-surface-container-lowest text-light-on-surface border border-light-outline-variant font-label text-sm font-semibold hover:border-light-primary active:scale-95 transition-colors"
                >
                  <Share2
                    className="h-4 w-4 text-light-primary"
                    aria-hidden="true"
                  />
                  <span>Share Address</span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Main 12-Column Map + Detailed Form Workspace */}
        <section className="py-8">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left Column (6 cols): Live Interactive Map Pin Selector */}
            <div className="lg:col-span-6 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-xl font-semibold text-light-on-surface">
                  Pin location on live map
                </h2>
                <span className="font-mono text-[11px] font-bold text-light-on-surface-variant tabular-nums">
                  {coords.lat.toFixed(4)}° N, {coords.lng.toFixed(4)}° E
                </span>
              </div>

              <div className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden flex flex-col">
                {/* Map Search & GPS Bar */}
                <div className="p-2.5 border-b border-light-outline-variant bg-light-surface-container-low flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="relative flex-1">
                    <Search
                      className="h-4 w-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
                      aria-hidden="true"
                    />
                    <input
                      type="search"
                      value={mapSearch}
                      onChange={(e) => setMapSearch(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") {
                          e.preventDefault();
                          const q = mapSearch.toLowerCase();
                          if (
                            q.includes("mumbai") ||
                            q.includes("400") ||
                            q.includes("bandra")
                          ) {
                            applyPreset("bom");
                          } else if (
                            q.includes("delhi") ||
                            q.includes("110") ||
                            q.includes("hauz")
                          ) {
                            applyPreset("del");
                          } else {
                            applyPreset("blr");
                          }
                        }
                      }}
                      placeholder="Search street, locality, or 6-digit pincode..."
                      className="w-full pl-9 pr-3 py-2 rounded-full bg-light-surface-container-lowest border border-light-outline-variant text-[13px] text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => applyPreset("blr")}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold hover:bg-light-primary-container shrink-0"
                  >
                    <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Use GPS</span>
                  </button>
                </div>

                {/* Interactive Live Map Canvas */}
                <div
                  role="application"
                  aria-label="Interactive delivery location map. Click or drag to position the delivery pin."
                  onPointerDown={(e) => {
                    if ((e.target as HTMLElement).closest("button")) return;
                    setIsDragging(true);
                    handleMapPointer(e, e.currentTarget);
                  }}
                  onPointerMove={(e) => {
                    if (!isDragging) return;
                    handleMapPointer(e, e.currentTarget);
                  }}
                  onPointerUp={() => setIsDragging(false)}
                  onPointerLeave={() => setIsDragging(false)}
                  className="relative w-full h-96 bg-light-surface-container map-grid overflow-hidden cursor-crosshair select-none"
                >
                  <div
                    className="absolute inset-0 transition-transform duration-150"
                    style={{ transform: `scale(${zoomLevel})` }}
                  >
                    <div className="absolute top-10 left-8 w-28 h-20 rounded-md bg-light-surface-container-high border border-light-outline-variant/40 flex items-center justify-center">
                      <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
                        CMH Park
                      </span>
                    </div>
                    <div className="absolute bottom-14 right-10 w-32 h-24 rounded-md bg-light-surface-container-high border border-light-outline-variant/40 flex items-center justify-center">
                      <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
                        Domlur Green
                      </span>
                    </div>

                    <div className="absolute top-1/2 left-0 right-0 h-3 bg-light-surface-container-lowest border-y border-light-outline-variant/60 -translate-y-1/2" />
                    <div className="absolute top-0 bottom-0 left-1/3 w-3 bg-light-surface-container-lowest border-x border-light-outline-variant/60" />
                    <div className="absolute top-0 bottom-0 right-1/4 w-2 bg-light-surface-container-lowest border-x border-light-outline-variant/50" />
                    <div className="absolute top-1/4 left-0 right-0 h-2 bg-light-surface-container-lowest border-y border-light-outline-variant/40" />

                    <span className="absolute top-[46%] left-6 px-2 py-0.5 rounded bg-light-surface-container-lowest/90 font-mono text-[11px] font-bold text-light-on-surface-variant border border-light-outline-variant/50">
                      100 Feet Road
                    </span>
                    <span className="absolute top-8 right-12 px-2 py-0.5 rounded bg-light-surface-container-lowest/90 font-mono text-[11px] font-bold text-light-on-surface-variant border border-light-outline-variant/50">
                      Indiranagar Stage 2
                    </span>
                    <span className="absolute bottom-8 left-10 px-2 py-0.5 rounded bg-light-surface-container-lowest/90 font-mono text-[11px] font-bold text-light-on-surface-variant border border-light-outline-variant/50">
                      HAL 2nd Stage
                    </span>
                  </div>

                  {/* Terracotta Pin */}
                  <div
                    className="absolute z-20 -translate-x-1/2 -translate-y-full transition-all duration-75 pointer-events-none"
                    style={{ left: `${pinPos.x}%`, top: `${pinPos.y}%` }}
                  >
                    <div className="flex flex-col items-center">
                      <span className="mb-1 px-2.5 py-1 rounded-full bg-light-inverse-surface text-light-inverse-on-surface font-label text-xs font-semibold whitespace-nowrap">
                        Deliver here
                      </span>
                      <div className="w-10 h-10 rounded-full bg-light-primary text-light-on-primary flex items-center justify-center border-2 border-light-surface-container-lowest shadow-md">
                        <MapPin className="h-5 w-5" aria-hidden="true" />
                      </div>
                      <div className="w-2.5 h-2.5 rounded-full bg-light-primary/30 mt-0.5" />
                    </div>
                  </div>

                  {/* Map Zoom Controls */}
                  <div className="absolute bottom-3 right-3 z-30 flex flex-col rounded-lg bg-light-surface-container-lowest border border-light-outline-variant overflow-hidden">
                    <button
                      type="button"
                      onClick={() =>
                        setZoomLevel((z) => Math.min(1.4, +(z + 0.15).toFixed(2)))
                      }
                      aria-label="Zoom in map"
                      className="w-9 h-9 flex items-center justify-center text-light-on-surface hover:bg-light-surface-container-low border-b border-light-outline-variant"
                    >
                      <Plus className="h-4 w-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setZoomLevel((z) => Math.max(0.9, +(z - 0.15).toFixed(2)))
                      }
                      aria-label="Zoom out map"
                      className="w-9 h-9 flex items-center justify-center text-light-on-surface hover:bg-light-surface-container-low"
                    >
                      <Minus className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>

                  <div className="absolute top-3 left-3 z-20 px-2.5 py-1 rounded-full bg-light-surface-container-lowest border border-light-outline-variant">
                    <span className="font-label text-xs font-semibold text-light-on-surface-variant">
                      Click or drag anywhere to move pin
                    </span>
                  </div>
                </div>

                {/* Resolved Pin Summary */}
                <div className="p-4 bg-light-surface-container-lowest border-t border-light-outline-variant flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start gap-2 min-w-0">
                    <MapPin
                      className="h-5 w-5 text-light-primary shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="flex flex-col min-w-0">
                      <span className="font-headline text-sm font-semibold text-light-on-surface truncate">
                        {street}
                      </span>
                      <span className="font-body text-[13px] text-light-on-surface-variant">
                        {city}, {stateName} — {pincode}
                      </span>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-light-surface-container-low border border-light-outline-variant text-success font-label text-xs font-semibold shrink-0">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Serviceable • 3–4 days</span>
                  </span>
                </div>
              </div>

              {/* Quick City Snap Pills */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-label text-xs font-semibold text-light-on-surface-variant">
                  Quick snap:
                </span>
                <button
                  type="button"
                  onClick={() => applyPreset("blr")}
                  className="px-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface hover:border-light-primary transition-colors"
                >
                  Indiranagar, BLR
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("bom")}
                  className="px-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface hover:border-light-primary transition-colors"
                >
                  Bandra West, BOM
                </button>
                <button
                  type="button"
                  onClick={() => applyPreset("del")}
                  className="px-3 py-1.5 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface hover:border-light-primary transition-colors"
                >
                  Hauz Khas, DEL
                </button>
              </div>
            </div>

            {/* Right Column (6 cols): Detailed Address Form */}
            <div className="lg:col-span-6 flex flex-col gap-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-headline text-xl font-semibold text-light-on-surface">
                  Detailed address
                </h2>
                <span className="font-mono text-[11px] font-bold text-light-on-surface-variant">
                  AUTO-SYNCED WITH MAP
                </span>
              </div>

              <form
                onSubmit={handleSave}
                className="rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="addr-name"
                      className="font-label text-xs font-semibold text-light-on-surface"
                    >
                      Recipient Full Name
                    </label>
                    <input
                      id="addr-name"
                      type="text"
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Enter full name"
                      className="w-full px-3.5 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant text-[15px] text-light-on-surface placeholder:text-light-on-surface-variant focus:bg-light-surface-container-lowest focus:outline-none focus:border-light-primary"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="addr-phone"
                      className="font-label text-xs font-semibold text-light-on-surface"
                    >
                      Mobile Number
                    </label>
                    <div className="flex items-center rounded bg-light-surface-container-low border border-light-outline-variant focus-within:bg-light-surface-container-lowest focus-within:border-light-primary overflow-hidden">
                      <span className="px-3 py-2.5 font-mono text-[13px] text-light-on-surface-variant border-r border-light-outline-variant bg-light-surface-container shrink-0">
                        IN +91
                      </span>
                      <input
                        id="addr-phone"
                        type="tel"
                        required
                        maxLength={10}
                        value={mobile}
                        onChange={(e) => setMobile(e.target.value)}
                        placeholder="10-digit mobile"
                        className="w-full px-3 py-2.5 bg-transparent border-0 text-[15px] text-light-on-surface font-mono tabular-nums placeholder:text-light-on-surface-variant focus:outline-none"
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="addr-flat"
                    className="font-label text-xs font-semibold text-light-on-surface"
                  >
                    Flat / House No. / Floor / Building
                  </label>
                  <input
                    id="addr-flat"
                    type="text"
                    required
                    value={flat}
                    onChange={(e) => setFlat(e.target.value)}
                    placeholder="e.g., Flat 402, Brasswood Residency"
                    className="w-full px-3.5 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant text-[15px] text-light-on-surface placeholder:text-light-on-surface-variant focus:bg-light-surface-container-lowest focus:outline-none focus:border-light-primary"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="addr-street"
                    className="font-label text-xs font-semibold text-light-on-surface"
                  >
                    Street / Colony / Sector
                  </label>
                  <input
                    id="addr-street"
                    type="text"
                    required
                    value={street}
                    onChange={(e) => setStreet(e.target.value)}
                    placeholder="Street name, locality, or sector"
                    className="w-full px-3.5 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant text-[15px] text-light-on-surface placeholder:text-light-on-surface-variant focus:bg-light-surface-container-lowest focus:outline-none focus:border-light-primary"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="addr-landmark"
                    className="font-label text-xs font-semibold text-light-on-surface"
                  >
                    Landmark{" "}
                    <span className="text-light-on-surface-variant font-normal">
                      (Optional)
                    </span>
                  </label>
                  <input
                    id="addr-landmark"
                    type="text"
                    value={landmark}
                    onChange={(e) => setLandmark(e.target.value)}
                    placeholder="Nearby junction, park, or metro station"
                    className="w-full px-3.5 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant text-[15px] text-light-on-surface placeholder:text-light-on-surface-variant focus:bg-light-surface-container-lowest focus:outline-none focus:border-light-primary"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="addr-pincode"
                      className="font-label text-xs font-semibold text-light-on-surface"
                    >
                      Pincode
                    </label>
                    <input
                      id="addr-pincode"
                      type="text"
                      required
                      maxLength={6}
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value)}
                      placeholder="560038"
                      className="w-full px-3.5 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-[13px] tabular-nums text-light-on-surface focus:bg-light-surface-container-lowest focus:outline-none focus:border-light-primary"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="addr-city"
                      className="font-label text-xs font-semibold text-light-on-surface"
                    >
                      City
                    </label>
                    <input
                      id="addr-city"
                      type="text"
                      required
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      placeholder="City"
                      className="w-full px-3.5 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant text-[15px] text-light-on-surface focus:bg-light-surface-container-lowest focus:outline-none focus:border-light-primary"
                    />
                  </div>

                  <div className="flex flex-col gap-1.5">
                    <label
                      htmlFor="addr-state"
                      className="font-label text-xs font-semibold text-light-on-surface"
                    >
                      State
                    </label>
                    <input
                      id="addr-state"
                      type="text"
                      required
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      placeholder="State"
                      className="w-full px-3.5 py-2.5 rounded bg-light-surface-container-low border border-light-outline-variant text-[15px] text-light-on-surface focus:bg-light-surface-container-lowest focus:outline-none focus:border-light-primary"
                    />
                  </div>
                </div>

                {/* Address Type Chips */}
                <div className="flex flex-col gap-2 pt-1">
                  <span className="font-label text-xs font-semibold text-light-on-surface">
                    Save Address As
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    {typeChips.map((chip) => {
                      const Icon = chip.icon;
                      const active = addrType === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          onClick={() => setAddrType(chip.id)}
                          aria-pressed={active}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full font-label text-xs font-semibold transition-colors ${
                            active
                              ? "bg-light-primary text-light-on-primary"
                              : "bg-light-surface-container-low text-light-on-surface border border-light-outline-variant hover:border-light-primary"
                          }`}
                        >
                          <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{chip.id}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Default Address Checkbox */}
                <label className="flex items-center gap-2 pt-1 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={isDefault}
                    onChange={(e) => setIsDefault(e.target.checked)}
                    className="w-4 h-4 rounded border-light-outline accent-light-primary"
                  />
                  <span className="font-body text-[13px] text-light-on-surface">
                    Set as default delivery address for fragile &amp; foundry
                    orders
                  </span>
                </label>

                {/* Form Actions */}
                <div className="pt-3 border-t border-light-outline-variant flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5">
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-light-primary text-light-on-primary font-label text-sm font-semibold hover:bg-light-primary-container active:scale-95 transition-transform disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>
                      {saving ? "Saving..." : "Save Delivery Address"}
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setCopied(false);
                      setShareOpen(true);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-full bg-light-surface-container-low text-light-on-surface border border-light-outline-variant font-label text-sm font-semibold hover:border-light-primary transition-colors"
                  >
                    <Share2
                      className="h-4 w-4 text-light-primary"
                      aria-hidden="true"
                    />
                    <span>Share</span>
                  </button>
                </div>

                {savedBanner && (
                  <div className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex items-center justify-between gap-4">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2
                        className="h-5 w-5 text-success shrink-0"
                        aria-hidden="true"
                      />
                      <div className="flex flex-col">
                        <span className="font-label text-sm font-semibold text-light-on-surface">
                          {savedBanner.title}
                        </span>
                        <span className="font-body text-[13px] text-light-on-surface-variant">
                          {savedBanner.sub}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCopied(false);
                        setShareOpen(true);
                      }}
                      className="px-3 py-1.5 rounded-full bg-light-surface-container-lowest border border-light-outline-variant font-label text-xs font-semibold text-light-primary hover:border-light-primary"
                    >
                      Copy Link
                    </button>
                  </div>
                )}
              </form>
            </div>
          </div>
        </section>
      </main>

      {/* Import Address Modal */}
      {importOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Import Address"
          className="fixed inset-0 z-50 bg-light-inverse-surface/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-lg rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-3">
              <div className="flex items-center gap-2">
                <Download
                  className="h-5 w-5 text-light-primary"
                  aria-hidden="true"
                />
                <h3 className="font-headline text-xl font-semibold text-light-on-surface">
                  Import Address
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                aria-label="Close import modal"
                className="w-9 h-9 rounded-full bg-light-surface-container-low flex items-center justify-center text-light-on-surface hover:bg-light-surface-container-high"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <p className="font-body text-[13px] text-light-on-surface-variant">
              Paste an Acharya Craft share code, Google Maps pin link, or
              formatted address snippet to auto-fill the map and form.
            </p>

            <textarea
              rows={3}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Paste link or code (e.g. AC-ADDR-560038)..."
              className="w-full p-3 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-[13px] text-light-on-surface placeholder:text-light-on-surface-variant focus:bg-light-surface-container-lowest focus:outline-none focus:border-light-primary"
            />

            <div className="flex flex-col gap-2">
              <span className="font-label text-xs font-semibold text-light-on-surface-variant">
                Or import a shared preset:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setImportText(
                      "AC-ADDR-400050 | Studio | Meera Deshmukh | +91 9820145520 | 14B, Pali Hill, Bandra West, Mumbai 400050",
                    )
                  }
                  className="text-left p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant hover:border-light-primary transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-xs font-semibold text-light-on-surface">
                      Foundry Studio • BOM
                    </span>
                    <span className="font-mono text-[11px] font-bold text-light-primary">
                      400050
                    </span>
                  </div>
                  <span className="font-body text-[13px] text-light-on-surface-variant">
                    Pali Hill, Bandra West
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    setImportText(
                      "AC-ADDR-110016 | Home | Rohan Verma | +91 9811044321 | C-22, Hauz Khas Enclave, New Delhi 110016",
                    )
                  }
                  className="text-left p-3 rounded-lg bg-light-surface-container-low border border-light-outline-variant hover:border-light-primary transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-label text-xs font-semibold text-light-on-surface">
                      Family Home • DEL
                    </span>
                    <span className="font-mono text-[11px] font-bold text-light-primary">
                      110016
                    </span>
                  </div>
                  <span className="font-body text-[13px] text-light-on-surface-variant">
                    Hauz Khas Enclave
                  </span>
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-light-outline-variant">
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="px-4 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface hover:border-light-primary"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApplyImport}
                className="px-5 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold hover:bg-light-primary-container"
              >
                Apply to Form
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Share Address Modal */}
      {shareOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share Address"
          className="fixed inset-0 z-50 bg-light-inverse-surface/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md rounded-xl bg-light-surface-container-lowest border border-light-outline-variant p-6 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-light-outline-variant pb-3">
              <div className="flex items-center gap-2">
                <Share2
                  className="h-5 w-5 text-light-primary"
                  aria-hidden="true"
                />
                <h3 className="font-headline text-xl font-semibold text-light-on-surface">
                  Share Address
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                aria-label="Close share modal"
                className="w-9 h-9 rounded-full bg-light-surface-container-low flex items-center justify-center text-light-on-surface hover:bg-light-surface-container-high"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="p-4 rounded-lg bg-light-surface-container-low border border-light-outline-variant flex flex-col gap-1">
              <span className="font-headline text-base font-semibold text-light-on-surface">
                {fullName || "Collector"} • {addrType}
              </span>
              <span className="font-body text-[13px] text-light-on-surface-variant">
                {[flat, street, city, pincode].filter(Boolean).join(", ")}
              </span>
              <span className="font-mono text-[11px] font-bold text-light-primary pt-1">
                PIN: {coords.lat.toFixed(4)}° N, {coords.lng.toFixed(4)}° E
              </span>
            </div>

            <div className="flex flex-col gap-1.5">
              <span className="font-label text-xs font-semibold text-light-on-surface">
                Shareable Address Link
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  readOnly
                  value={shareLink}
                  className="flex-1 px-3 py-2 rounded bg-light-surface-container-low border border-light-outline-variant font-mono text-[13px] text-light-on-surface"
                />
                <button
                  type="button"
                  onClick={() => {
                    if (navigator.clipboard?.writeText) {
                      void navigator.clipboard.writeText(shareLink);
                    }
                    setCopied(true);
                  }}
                  className="px-4 py-2 rounded-full bg-light-primary text-light-on-primary font-label text-xs font-semibold hover:bg-light-primary-container shrink-0"
                >
                  Copy
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-light-outline-variant">
              {copied && (
                <span className="font-body text-[13px] text-success">
                  Copied to clipboard
                </span>
              )}
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                className="ml-auto px-4 py-2 rounded-full bg-light-surface-container-low border border-light-outline-variant font-label text-xs font-semibold text-light-on-surface hover:border-light-primary"
              >
                Done
              </button>
            </div>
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
                href="/support"
                className="font-body text-[13px] text-light-on-surface-variant hover:text-light-primary"
              >
                Help &amp; Support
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
