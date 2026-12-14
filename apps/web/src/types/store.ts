export type MaterialId =
  | "resin-cast"
  | "resin-print"
  | "chola-bronze"
  | "cast-iron"
  | "sterling-silver"
  | "gold-18k"
  | "gold-22k";

export type ScaleOptionId = "mini" | "standard" | "collector" | "museum";

export type CategoryId =
  | "Idols & Sacred"
  | "Home Decor"
  | "Anime & Manga"
  | "Movie & Pop Culture";

export type CollectionId =
  | "Trending in India"
  | "Sacred & Temple Art"
  | "Anime & Otaku"
  | "Cinema & Pop Culture"
  | "Modern Home Decor";

export type ModelGeometryType =
  | "ganesha-idol"
  | "krishna-idol"
  | "shiva-bust"
  | "lotus-decor"
  | "anime-ronin"
  | "cinema-cowl"
  | "buddha-statue"
  | "mecha-head"
  | "jali-lantern";

export interface MaterialSpec {
  id: MaterialId;
  name: string;
  shortName: string;
  badge?: string;
  isDefault?: boolean;
  tagline: string;
  description: string;
  process: string;
  priceMultiplier: number;
  weightMultiplier: number;
  leadTime: string;
  swatchHex: string;
  swatchAccentHex: string;
  pbr: {
    color: string;
    metalness: number;
    roughness: number;
    clearcoat: number;
    clearcoatRoughness: number;
    envMapIntensity: number;
  };
}

export interface ScaleOption {
  id: ScaleOptionId;
  label: string;
  ratio: string;
  priceMultiplier: number;
  dimensionMultiplier: number;
  weightMultiplier: number;
}

export interface CollectibleProduct {
  id: string;
  slug: string;
  sku: string;
  name: string;
  subtitle: string;
  category: CategoryId;
  collection: CollectionId;
  edition: string;
  isPopular: boolean;
  isTrending?: boolean;
  popularityRank: number;
  rating: number;
  reviewCount: number;
  basePriceInr: number;
  baseWeightGrams: number;
  dimensionsMm: {
    width: number;
    depth: number;
    height: number;
  };
  modelType: ModelGeometryType;
  modelAssetUrl?: string | null;
  imageUrl?: string | null;
  tags: string[];
  description: string;
}

export interface CartItem {
  key: string;
  product: CollectibleProduct;
  material: MaterialSpec;
  scale: ScaleOption;
  unitPriceInr: number;
  quantity: number;
}

export interface WatchlistEntry {
  productId: string;
  preferredMaterialId: MaterialId;
  addedAt: string;
}

export type AuthProvider = "mobile_otp" | "google" | "apple";

export interface AuthUser {
  id: string;
  name: string;
  mobile?: string;
  email?: string;
  provider: AuthProvider;
}

export interface DeliveryAddress {
  id: string;
  label: "Home" | "Work" | "Other";
  fullName: string;
  mobile: string;
  pincode: string;
  addressLine1: string;
  city: string;
  state: string;
}

export type PaymentMethodId = "upi" | "card" | "netbanking" | "cod";

export type OrderStatus =
  | "confirmed"
  | "casting"
  | "finishing"
  | "shipped"
  | "delivered";

export interface OrderStatusEvent {
  status: string;
  note?: string | null;
  createdAt: string;
}

export interface OrderRecord {
  orderNumber: string;
  createdAt: string;
  items: CartItem[];
  address: DeliveryAddress;
  paymentMethod: PaymentMethodId;
  totalInr: number;
  status: OrderStatus;
  courierName?: string | null;
  trackingAwb?: string | null;
  estimatedDeliveryDate?: string | null;
  history?: OrderStatusEvent[];
}

export interface ProfileSettings {
  preferredMaterialId?: MaterialId;
  smsUpdates: boolean;
  emailUpdates: boolean;
}

export interface CatalogSnapshot {
  materials: MaterialSpec[];
  scales: ScaleOption[];
  categories: { id: string; name: CategoryId }[];
  collections: { id: string; name: CollectionId }[];
  products: CollectibleProduct[];
}

export interface CustomerProfileResponse {
  id: string;
  name: string;
  mobile?: string | null;
  email: string;
  settings: {
    preferredMaterialId: MaterialId;
    smsUpdates: boolean;
    emailUpdates: boolean;
  };
  addresses: DeliveryAddress[];
  watchlist: WatchlistEntry[];
}

export interface BackendOrderLine {
  productId: string;
  productName: string;
  materialName: string;
  scaleLabel: string;
  unitPriceInr: number;
  quantity: number;
  lineTotalInr: number;
}

export interface BackendOrderRecord {
  id: string;
  orderNumber: string;
  status: OrderStatus;
  subtotalInr: number;
  shippingInr: number;
  totalInr: number;
  shippingCity: string;
  courierName?: string | null;
  trackingAwb?: string | null;
  estimatedDeliveryDate?: string | null;
  createdAt: string;
  items: BackendOrderLine[];
  history: OrderStatusEvent[];
}

