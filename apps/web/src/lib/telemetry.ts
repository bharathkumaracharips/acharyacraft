export interface ConsentState {
  actorId: string;
  consentVersion: string;
  behavioralProfiling: boolean;
  personalizedFeeds: boolean;
  marketing: boolean;
  isMinor: boolean;
  parentalConsentVerified: boolean;
}

export function getOrCreateActorId(): string {
  if (typeof window === "undefined") return "ssr-anon";
  try {
    let id = window.localStorage.getItem("ac_actor_id");
    if (!id) {
      id = `anon-${crypto.randomUUID()}`;
      window.localStorage.setItem("ac_actor_id", id);
    }
    return id;
  } catch {
    return "anon-fallback";
  }
}

export function getOrCreateSessionId(): string {
  if (typeof window === "undefined") return "ssr-sess";
  try {
    let id = window.sessionStorage.getItem("ac_session_id");
    if (!id) {
      id = `sess-${crypto.randomUUID()}`;
      window.sessionStorage.setItem("ac_session_id", id);
    }
    return id;
  } catch {
    return "sess-fallback";
  }
}

export async function trackEvent(
  eventName:
    | "product_list_view"
    | "product_list_click"
    | "site_search"
    | "product_view"
    | "page_ping"
    | "cart_action",
  fields: Record<string, unknown>,
): Promise<void> {
  if (typeof window === "undefined") return;
  try {
    const payload = {
      event_name: eventName,
      actor_id: getOrCreateActorId(),
      session_id: getOrCreateSessionId(),
      utc_timestamp: new Date().toISOString(),
      device_type: window.innerWidth < 768 ? "mobile" : "desktop",
      ...fields,
    };

    await fetch("/api/events", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      keepalive: true,
    });
  } catch {
    // Non-blocking telemetry
  }
}
