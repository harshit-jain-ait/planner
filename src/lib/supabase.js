import { createClient } from "@supabase/supabase-js";
import { SUPABASE_ANON_KEY, SUPABASE_URL, configStatus } from "./config.js";
import { REMEMBER_ME_KEY } from "./constants.js";

export function isRememberMeEnabled() {
  try {
    return localStorage.getItem(REMEMBER_ME_KEY) !== "0";
  } catch {
    return true;
  }
}

export function setRememberMePreference(remember) {
  try {
    localStorage.setItem(REMEMBER_ME_KEY, remember ? "1" : "0");
  } catch {
    // ignore storage restrictions
  }
}

/**
 * Storage adapter honoring the Login "Remember me" checkbox:
 * - Remember me ON  -> persists in localStorage across browser restarts.
 * - Remember me OFF -> stores session in sessionStorage (cleared when tab/browser closes).
 */
const authStorage = {
  getItem(key) {
    try {
      const localVal = localStorage.getItem(key);
      if (localVal !== null) return localVal;
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    const remember = isRememberMeEnabled();
    try {
      if (remember) {
        localStorage.setItem(key, value);
        sessionStorage.removeItem(key);
      } else {
        sessionStorage.setItem(key, value);
        localStorage.removeItem(key);
      }
    } catch {
      // ignore storage quota errors
    }
  },
  removeItem(key) {
    try {
      localStorage.removeItem(key);
    } catch {
      // ignore
    }
    try {
      sessionStorage.removeItem(key);
    } catch {
      // ignore
    }
  },
};

export const supabase = configStatus.configured
  ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      auth: {
        storage: authStorage,
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
        flowType: "pkce",
      },
    })
  : null;

export function requireSupabase() {
  if (!supabase) {
    throw new Error(configStatus.message || "Supabase client is not configured.");
  }
  return supabase;
}
