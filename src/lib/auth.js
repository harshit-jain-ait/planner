import { getAppOrigin, configStatus } from "./config.js";
import { ROUTES } from "./constants.js";
import { requireSupabase, setRememberMePreference, supabase } from "./supabase.js";
import { cleanText } from "./utils.js";

export function friendlyAuthError(error, fallback = "Something went wrong. Please try again.") {
  if (!error) return fallback;
  const code = String(error.code || "").toLowerCase();
  const msg = String(error.message || "").toLowerCase();

  if (
    msg.includes("invalid login credentials") ||
    code === "invalid_credentials"
  ) {
    return "Incorrect email address or password. Please check and try again.";
  }
  if (msg.includes("email not confirmed") || code === "email_not_confirmed") {
    return "Please verify your email address using the confirmation link we sent you before signing in.";
  }
  if (
    msg.includes("user already registered") ||
    msg.includes("already exists") ||
    code === "user_already_exists" ||
    code === "email_exists"
  ) {
    return "An account with this email address already exists. Please sign in or reset your password.";
  }
  if (msg.includes("rate limit") || code === "over_email_send_rate_limit" || error.status === 429) {
    return "Too many attempts right now. Please wait a few minutes and try again.";
  }
  if (msg.includes("weak password") || msg.includes("password should be")) {
    return "Please choose a stronger password with at least 8 characters, uppercase, lowercase, and a number.";
  }
  if (msg.includes("same password") || msg.includes("different from the old password")) {
    return "Your new password must be different from your current password.";
  }
  if (msg.includes("reauthentication")) {
    return "For your security, please sign out and sign back in before changing your password.";
  }
  if (msg.includes("network") || msg.includes("failed to fetch")) {
    return "Network error. Please check your internet connection and try again.";
  }
  if (msg.includes("not configured") || !configStatus.configured) {
    return configStatus.message;
  }
  if (msg.includes("session missing") || msg.includes("expired") || msg.includes("invalid")) {
    return "Your reset link or session has expired. Please request a new link.";
  }
  return fallback;
}

export async function getSession() {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.auth.getSession();
    if (error) return null;
    return data?.session || null;
  } catch {
    return null;
  }
}

export async function getVerifiedUser() {
  if (!supabase) return null;
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error) return null;
    return data?.user || null;
  } catch {
    return null;
  }
}

export async function signInWithEmail({ email, password, rememberMe }) {
  const client = requireSupabase();
  setRememberMePreference(Boolean(rememberMe));

  const { data, error } = await client.auth.signInWithPassword({
    email: cleanText(email, 254).toLowerCase(),
    password: String(password || ""),
  });

  if (error) {
    throw new Error(friendlyAuthError(error, "Unable to sign in. Please try again."));
  }
  return data;
}

export async function registerWithEmail({
  fullName,
  email,
  phone,
  agencyName,
  password,
}) {
  const client = requireSupabase();
  const normalizedEmail = cleanText(email, 254).toLowerCase();
  const cleanFullName = cleanText(fullName, 120);
  const cleanPhone = cleanText(phone, 30);
  const cleanAgency = cleanText(agencyName, 160);

  const { data, error } = await client.auth.signUp({
    email: normalizedEmail,
    password: String(password || ""),
    options: {
      emailRedirectTo: `${getAppOrigin()}${ROUTES.LOGIN}`,
      data: {
        full_name: cleanFullName,
        phone: cleanPhone,
        agency_name: cleanAgency,
      },
    },
  });

  if (error) {
    throw new Error(
      friendlyAuthError(error, "Unable to create your account. Please try again.")
    );
  }

  // Supabase returns an empty identities array instead of an error when
  // "Confirm email" is enabled and the email is already registered.
  const isDuplicate =
    data?.user &&
    Array.isArray(data.user.identities) &&
    data.user.identities.length === 0;

  if (isDuplicate) {
    throw new Error(
      "An account with this email address already exists. Please sign in or reset your password."
    );
  }

  return {
    user: data?.user || null,
    session: data?.session || null,
    needsEmailVerification: !data?.session,
  };
}

export async function requestPasswordReset(email) {
  const client = requireSupabase();
  const normalizedEmail = cleanText(email, 254).toLowerCase();

  const { error } = await client.auth.resetPasswordForEmail(normalizedEmail, {
    redirectTo: `${getAppOrigin()}${ROUTES.RESET}`,
  });

  if (error) {
    // Only surface configuration, network, or rate-limit errors.
    // Never reveal whether an email exists in auth.users.
    const msg = String(error.message || "").toLowerCase();
    if (
      error.status === 429 ||
      msg.includes("rate limit") ||
      msg.includes("network") ||
      msg.includes("failed to fetch")
    ) {
      throw new Error(friendlyAuthError(error));
    }
  }

  return true;
}

export async function updateUserPassword(newPassword) {
  const client = requireSupabase();
  const { data, error } = await client.auth.updateUser({
    password: String(newPassword || ""),
  });

  if (error) {
    throw new Error(
      friendlyAuthError(error, "Could not update your password. Please try again.")
    );
  }
  return data?.user || null;
}

export async function signOut() {
  if (!supabase) return;
  const { error } = await supabase.auth.signOut();
  if (error) {
    throw new Error(friendlyAuthError(error, "Unable to sign out cleanly."));
  }
}

export async function fetchUserProfile(user) {
  if (!supabase || !user?.id) return null;
  try {
    const { data, error } = await supabase
      .from("profiles")
      .select("id, full_name, email, phone, agency_name, created_at, updated_at")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      return fallbackProfileFromUser(user);
    }

    if (data) {
      return {
        id: data.id,
        fullName: data.full_name || user.user_metadata?.full_name || "",
        email: data.email || user.email || "",
        phone: data.phone || user.user_metadata?.phone || "",
        agencyName: data.agency_name || user.user_metadata?.agency_name || "",
      };
    }

    return fallbackProfileFromUser(user);
  } catch {
    return fallbackProfileFromUser(user);
  }
}

export function fallbackProfileFromUser(user) {
  return {
    id: user?.id || "",
    fullName: cleanText(user?.user_metadata?.full_name, 120),
    email: cleanText(user?.email, 254),
    phone: cleanText(user?.user_metadata?.phone, 30),
    agencyName: cleanText(user?.user_metadata?.agency_name, 160),
  };
}

export async function updateUserProfile({ userId, email, fullName, phone, agencyName }) {
  const client = requireSupabase();
  const payload = {
    id: userId,
    full_name: cleanText(fullName, 120),
    phone: cleanText(phone, 30) || null,
    agency_name: cleanText(agencyName, 160) || null,
  };

  const { data, error } = await client
    .from("profiles")
    .upsert(payload, { onConflict: "id" })
    .select("id, full_name, email, phone, agency_name")
    .single();

  if (error) {
    throw new Error("Could not save profile settings. Please try again.");
  }

  // Keep auth user metadata synced for instant display on next load
  await client.auth.updateUser({
    data: {
      full_name: payload.full_name,
      phone: payload.phone || "",
      agency_name: payload.agency_name || "",
    },
  });

  return {
    id: data.id,
    fullName: data.full_name || "",
    email: data.email || email || "",
    phone: data.phone || "",
    agencyName: data.agency_name || "",
  };
}

export function subscribeAuthChanges(callback) {
  if (!supabase) return { unsubscribe() {} };
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    callback(event, session);
  });
  return {
    unsubscribe() {
      data?.subscription?.unsubscribe();
    },
  };
}
