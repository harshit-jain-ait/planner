function decodeJwtRole(token) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 3) return null;
    const base64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), "=");
    const payload = JSON.parse(atob(padded));
    return typeof payload?.role === "string" ? payload.role : null;
  } catch {
    return null;
  }
}

function isPlaceholder(val) {
  if (!val) return true;
  const lower = val.toLowerCase();
  return (
    lower.includes("your_project_ref") ||
    lower.includes("your_supabase_anon_key") ||
    lower.includes("placeholder") ||
    lower === "changeme"
  );
}

const rawUrl = String(import.meta.env.VITE_SUPABASE_URL || "").trim();
const rawAnonKey = String(import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();
const rawAppUrl = String(import.meta.env.VITE_APP_URL || "").trim();

function validateConfig() {
  if (!rawUrl || !rawAnonKey || isPlaceholder(rawUrl) || isPlaceholder(rawAnonKey)) {
    return {
      configured: false,
      reason: "missing",
      message:
        "Supabase is not configured yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to your .env file and restart the dev server.",
    };
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return {
      configured: false,
      reason: "invalid_url",
      message:
        "VITE_SUPABASE_URL is not a valid URL. Check your .env file configuration.",
    };
  }

  if (parsedUrl.protocol !== "https:" && parsedUrl.hostname !== "localhost" && parsedUrl.hostname !== "127.0.0.1") {
    return {
      configured: false,
      reason: "insecure_url",
      message: "VITE_SUPABASE_URL must use HTTPS in production.",
    };
  }

  // Hard guard: refuse to boot with a privileged service_role or sb_secret key in browser code
  const jwtRole = decodeJwtRole(rawAnonKey);
  if (jwtRole === "service_role" || rawAnonKey.startsWith("sb_secret_")) {
    return {
      configured: false,
      reason: "secret_key_exposed",
      message:
        "Security block: a privileged secret/service_role key was detected in VITE_SUPABASE_ANON_KEY. Replace it with your public anon/publishable key immediately.",
    };
  }

  return {
    configured: true,
    reason: "ok",
    message: "",
  };
}

export const configStatus = validateConfig();

export const SUPABASE_URL = configStatus.configured ? rawUrl : "";
export const SUPABASE_ANON_KEY = configStatus.configured ? rawAnonKey : "";

export function getAppOrigin() {
  if (rawAppUrl) {
    try {
      return new URL(rawAppUrl).origin;
    } catch {
      // fall through to window origin
    }
  }
  return window.location.origin;
}
