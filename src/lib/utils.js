import { PRODUCTS, SOURCES, STATUSES, THEME_KEY } from "./constants.js";

const HTML_ESCAPES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

export function esc(value) {
  return String(value == null ? "" : value).replace(
    /[&<>"']/g,
    (ch) => HTML_ESCAPES[ch]
  );
}

export function cleanText(value, maxLen = 200) {
  if (value == null) return "";
  return String(value).replace(/\u0000/g, "").trim().slice(0, maxLen);
}

export function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function fmtDate(iso) {
  if (!iso || typeof iso !== "string") return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  if (!match) return "";
  const dt = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  if (Number.isNaN(dt.getTime())) return "";
  return dt.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function inr(amount) {
  const num = Number(amount);
  const safe = Number.isFinite(num) && num >= 0 ? num : 0;
  return `₹${safe.toLocaleString("en-IN")}`;
}

export function digitsOnly(value) {
  return String(value == null ? "" : value).replace(/\D/g, "");
}

export function whatsappNumber(phone) {
  const digits = digitsOnly(phone);
  if (!digits) return "";
  return digits.length === 10 ? `91${digits}` : digits;
}

export function initials(name, fallback = "LD") {
  const parts = cleanText(name, 100)
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return fallback;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function isValidEmail(email) {
  const normalized = cleanText(email, 254).toLowerCase();
  return normalized.length >= 5 && EMAIL_RE.test(normalized);
}

export function isValidPhone(phone) {
  const digits = digitsOnly(phone);
  return digits.length >= 10 && digits.length <= 15;
}

export function isValidIsoDate(value) {
  if (!value) return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(y, m - 1, d);
  return (
    dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d
  );
}

export function evaluatePasswordStrength(password) {
  const pw = String(password || "");
  const checks = {
    length: pw.length >= 8,
    upper: /[A-Z]/.test(pw),
    lower: /[a-z]/.test(pw),
    number: /\d/.test(pw),
    symbol: /[^A-Za-z0-9]/.test(pw),
  };

  let score = 0;
  if (checks.length) score += 1;
  if (checks.upper && checks.lower) score += 1;
  if (checks.number) score += 1;
  if (checks.symbol) score += 1;
  if (pw.length >= 12 && checks.upper && checks.lower && checks.number) {
    score = Math.min(4, score + 1);
  }

  // Enforce solid minimum for registration / password reset
  const isStrongEnough =
    checks.length && checks.upper && checks.lower && checks.number;

  const labels = ["Too short", "Weak", "Fair", "Good", "Strong"];
  const tones = ["weak", "weak", "fair", "good", "strong"];

  const effectiveScore = pw.length === 0 ? 0 : Math.max(1, Math.min(4, score));

  return {
    score: pw.length === 0 ? 0 : effectiveScore,
    label: pw.length === 0 ? "Enter a password" : labels[effectiveScore],
    tone: pw.length === 0 ? "idle" : tones[effectiveScore],
    checks,
    isStrongEnough,
  };
}

export function sanitizeLeadInput(raw) {
  const product = PRODUCTS.includes(raw?.product) ? raw.product : PRODUCTS[0];
  const source = SOURCES.includes(raw?.source) ? raw.source : SOURCES[0];
  const status = STATUSES.includes(raw?.status) ? raw.status : STATUSES[0];

  const budgetRaw = raw?.budget === "" || raw?.budget == null ? 0 : Number(raw.budget);
  const budget =
    Number.isFinite(budgetRaw) && budgetRaw >= 0
      ? Math.min(999999999999.99, Math.round(budgetRaw * 100) / 100)
      : 0;

  const followup = cleanText(raw?.followup, 10);

  return {
    name: cleanText(raw?.name, 200),
    phone: cleanText(raw?.phone, 32),
    email: cleanText(raw?.email, 254).toLowerCase(),
    city: cleanText(raw?.city, 120),
    product,
    source,
    status,
    budget,
    followup: isValidIsoDate(followup) ? followup : "",
    notes: cleanText(raw?.notes, 5000),
  };
}

export function validateLead(raw) {
  const data = sanitizeLeadInput(raw);
  const errors = {};

  if (!data.name) {
    errors.name = "Enter the lead’s full name.";
  }
  if (!isValidPhone(data.phone)) {
    errors.phone = "Enter a valid phone number (10–15 digits).";
  }
  if (data.email && !isValidEmail(data.email)) {
    errors.email = "Enter a valid email address or leave blank.";
  }
  const rawBudget = raw?.budget;
  if (
    rawBudget !== "" &&
    rawBudget != null &&
    (!Number.isFinite(Number(rawBudget)) || Number(rawBudget) < 0)
  ) {
    errors.budget = "Budget must be zero or a positive amount.";
  }
  if (raw?.followup && !isValidIsoDate(String(raw.followup).trim())) {
    errors.followup = "Select a valid follow-up date.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
    data,
  };
}

export function leadFingerprint(lead) {
  const name = cleanText(lead?.name, 200).toLowerCase().replace(/\s+/g, " ");
  const phone = digitsOnly(lead?.phone).slice(-10);
  const product = cleanText(lead?.product, 60).toLowerCase();
  const followup = cleanText(lead?.followup, 10);
  return `${name}|${phone}|${product}|${followup}`;
}

export function formatFriendlyToday() {
  return new Date().toLocaleDateString("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

let toastTimer = null;
export function toast(message, variant = "default") {
  let el = document.getElementById("ld-toast");
  if (!el) {
    el = document.createElement("div");
    el.id = "ld-toast";
    el.className = "ld-toast";
    el.setAttribute("role", "status");
    el.setAttribute("aria-live", "polite");
    el.hidden = true;
    document.body.appendChild(el);
  }
  el.textContent = String(message || "");
  el.dataset.variant = variant;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    el.hidden = true;
  }, 3800);
}

export function getSavedTheme() {
  try {
    const val = localStorage.getItem(THEME_KEY);
    if (val === "light" || val === "dark" || val === "system") return val;
  } catch {
    // ignore storage restrictions
  }
  return "system";
}

export function applyTheme(mode) {
  const next = mode === "light" || mode === "dark" ? mode : "system";
  if (next === "system") {
    document.documentElement.removeAttribute("data-theme");
  } else {
    document.documentElement.setAttribute("data-theme", next);
  }
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // ignore storage restrictions
  }
}

export function createOptionsHtml(items, firstLabel = "") {
  const prefix = firstLabel
    ? `<option value="">${esc(firstLabel)}</option>`
    : "";
  return (
    prefix +
    items.map((item) => `<option value="${esc(item)}">${esc(item)}</option>`).join("")
  );
}
