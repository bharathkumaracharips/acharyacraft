export interface ClientConfig {
  baseUrl: string;
  getToken?: () => string | null;
}

export class AcharyaCraftClient {
  private baseUrl: string;
  private getToken?: () => string | null;

  constructor(config: ClientConfig) {
    this.baseUrl = config.baseUrl.replace(/\/$/, "");
    this.getToken = config.getToken;
  }

  private async request<T>(path: string, init?: RequestInit): Promise<T> {
    const token = this.getToken?.();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(init?.headers as Record<string, string> | undefined),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const resp = await fetch(`${this.baseUrl}${path}`, {
      ...init,
      headers,
    });
    const data = (await resp.json().catch(() => ({}))) as T & {
      error?: string;
    };
    if (!resp.ok) {
      throw new Error(data.error ?? `Request failed (${resp.status})`);
    }
    return data;
  }

  catalog = {
    get: () => this.request("/api/catalog"),
    product: (slug: string) =>
      this.request(`/api/products/${encodeURIComponent(slug)}`),
    reviews: (slug: string) =>
      this.request(`/api/products/${encodeURIComponent(slug)}/reviews`),
  };

  search = {
    suggest: (q: string) =>
      this.request(`/api/search/suggest?q=${encodeURIComponent(q)}`),
    query: (params: {
      q?: string;
      category?: string;
      collection?: string;
      pincode?: string;
    }) => {
      const qs = new URLSearchParams(
        Object.entries(params).filter(([, v]) => Boolean(v)) as [
          string,
          string,
        ][],
      ).toString();
      return this.request(`/api/search?${qs}`);
    },
    homeDiscovery: (actorId?: string, pincode?: string) => {
      const qs = new URLSearchParams(
        Object.entries({ actorId, pincode }).filter(([, v]) => Boolean(v)) as [
          string,
          string,
        ][],
      ).toString();
      return this.request(`/api/discovery/home?${qs}`);
    },
  };

  auth = {
    requestOtp: (phone: string) =>
      this.request("/auth/otp/request", {
        method: "POST",
        body: JSON.stringify({ phone }),
      }),
    verifyOtp: (phone: string, otp: string) =>
      this.request("/auth/otp/verify", {
        method: "POST",
        body: JSON.stringify({ phone, otp }),
      }),
  };

  promotions = {
    validate: (code: string, subtotalInr: number) =>
      this.request("/api/promotions/validate", {
        method: "POST",
        body: JSON.stringify({ code, subtotalInr }),
      }),
  };

  orders = {
    list: () => this.request("/api/orders"),
    get: (orderNumber: string) =>
      this.request(`/api/orders/${encodeURIComponent(orderNumber)}`),
    trackPublic: (orderNumber: string, phone: string) => {
      const qs = new URLSearchParams({ orderNumber, phone }).toString();
      return this.request(`/api/orders/track?${qs}`);
    },
    create: (payload: Record<string, unknown>) =>
      this.request("/api/orders", {
        method: "POST",
        body: JSON.stringify(payload),
      }),
  };

  shipping = {
    checkServiceability: (pincode: string, materialId?: string) => {
      const qs = new URLSearchParams(
        Object.entries({ pincode, materialId }).filter(([, v]) =>
          Boolean(v),
        ) as [string, string][],
      ).toString();
      return this.request(`/api/shipping/serviceability?${qs}`);
    },
  };
}
