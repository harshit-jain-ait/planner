export const STATUSES = [
  "New",
  "Contacted",
  "Follow-up",
  "Proposal sent",
  "Won",
  "Lost",
];

export const STATUS_COLORS = {
  New: "#155EEF",
  Contacted: "#0EA5A4",
  "Follow-up": "#D97706",
  "Proposal sent": "#0284C7",
  Won: "#16A34A",
  Lost: "#64748B",
};

export const PRODUCTS = [
  "Term life",
  "Life / savings",
  "Health",
  "Motor",
  "Investment / ULIP",
  "Pension",
  "Home",
  "Travel",
  "Business",
];

export const SOURCES = [
  "Referral",
  "Walk-in",
  "Social media",
  "Website",
  "Cold call",
  "Event",
  "Other",
];

export const LEGACY_STORAGE_KEY = "leaddesk:v1";
export const LEGACY_CLAIMED_BY_KEY = "leaddesk:v1:claimed_by";
export const MIGRATION_STATE_PREFIX = "leaddesk:migration:";
export const REMEMBER_ME_KEY = "leaddesk:remember";
export const THEME_KEY = "leaddesk:theme";

export const ROUTES = {
  ROOT: "/",
  LOGIN: "/login",
  REGISTER: "/register",
  FORGOT: "/forgot-password",
  RESET: "/reset-password",
  DASHBOARD: "/dashboard",
};

export const AUTH_ROUTES = new Set([
  ROUTES.LOGIN,
  ROUTES.REGISTER,
  ROUTES.FORGOT,
]);
