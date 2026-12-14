import type {
  BackendOrderRecord,
  CatalogSnapshot,
  CustomerProfileResponse,
  DeliveryAddress,
  MaterialId,
  PaymentMethodId,
  ProfileSettings,
  ScaleOptionId,
  WatchlistEntry,
} from "@/types/store";

function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem("ac_access_token");
  } catch {
    return null;
  }
}

export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
  requireAuth = false,
): Promise<T> {
  const token = getAuthToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(init?.headers as Record<string, string> | undefined),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  } else if (requireAuth) {
    throw new Error("Authentication required");
  }

  const response = await fetch(path, {
    ...init,
    headers,
  });

  const payload = (await response.json().catch(() => ({}))) as T & {
    error?: string;
  };

  if (!response.ok) {
    throw new Error(
      payload.error ?? `API request failed (${response.status}): ${path}`,
    );
  }

  return payload;
}

export function fetchCatalog(): Promise<CatalogSnapshot> {
  return apiFetch<CatalogSnapshot>("/api/catalog");
}

export function fetchMyProfile(): Promise<CustomerProfileResponse> {
  return apiFetch<CustomerProfileResponse>("/api/me", undefined, true);
}

export function updateMySettings(input: {
  name?: string;
  preferredMaterialId: MaterialId;
  smsUpdates: boolean;
  emailUpdates: boolean;
}): Promise<ProfileSettings> {
  return apiFetch<ProfileSettings>(
    "/api/me/settings",
    {
      method: "PATCH",
      body: JSON.stringify(input),
    },
    true,
  );
}

export function addMyAddress(input: {
  label: "Home" | "Work" | "Other";
  fullName: string;
  mobile: string;
  pincode: string;
  addressLine1: string;
  city: string;
  state: string;
}): Promise<DeliveryAddress> {
  return apiFetch<DeliveryAddress>(
    "/api/me/addresses",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    true,
  );
}

export function deleteMyAddress(addressId: string): Promise<void> {
  return apiFetch<void>(
    `/api/me/addresses/${encodeURIComponent(addressId)}`,
    { method: "DELETE" },
    true,
  );
}

export function toggleMyWatchlist(
  productId: string,
  preferredMaterialId: MaterialId,
): Promise<WatchlistEntry[]> {
  return apiFetch<WatchlistEntry[]>(
    "/api/me/watchlist/toggle",
    {
      method: "POST",
      body: JSON.stringify({ productId, preferredMaterialId }),
    },
    true,
  );
}

export function fetchMyOrders(): Promise<BackendOrderRecord[]> {
  return apiFetch<BackendOrderRecord[]>("/api/orders", undefined, true);
}

export function trackOrderPublic(
  orderNumber: string,
  phone: string,
): Promise<BackendOrderRecord> {
  const qs = new URLSearchParams({ orderNumber, phone }).toString();
  return apiFetch<BackendOrderRecord>(`/api/orders/track?${qs}`);
}

export function createOrder(input: {
  addressId: string;
  paymentMethod: PaymentMethodId;
  upiId?: string;
  promoCode?: string;
  b2bGstin?: string;
  b2bCompanyName?: string;
  items: {
    productId: string;
    materialId: MaterialId;
    scaleId: ScaleOptionId;
    quantity: number;
  }[];
}): Promise<BackendOrderRecord> {
  return apiFetch<BackendOrderRecord>(
    "/api/orders",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
    true,
  );
}

export function validatePromoCode(
  code: string,
  subtotalInr: number,
): Promise<{
  valid: boolean;
  kind: string;
  code: string;
  title: string;
  discountInr: number;
}> {
  return apiFetch("/api/promotions/validate", {
    method: "POST",
    body: JSON.stringify({ code, subtotalInr }),
  });
}
