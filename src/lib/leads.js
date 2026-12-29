import { requireSupabase } from "./supabase.js";
import { cleanText, sanitizeLeadInput } from "./utils.js";

const LEAD_COLUMNS =
  "id, user_id, legacy_id, name, phone, email, city, product, source, status, budget, followup, notes, created_at, updated_at";

function fromRow(row) {
  return {
    id: row.id,
    userId: row.user_id,
    legacyId: row.legacy_id || null,
    name: row.name || "",
    phone: row.phone || "",
    email: row.email || "",
    city: row.city || "",
    product: row.product || "Term life",
    source: row.source || "Referral",
    status: row.status || "New",
    budget: row.budget == null ? 0 : Number(row.budget),
    followup: row.followup || "",
    notes: row.notes || "",
    created: row.created_at ? new Date(row.created_at).getTime() : Date.now(),
    updatedAt: row.updated_at || null,
  };
}

function toDbPayload(raw, userId, legacyId = undefined) {
  const clean = sanitizeLeadInput(raw);
  const payload = {
    user_id: userId,
    name: clean.name,
    phone: clean.phone,
    email: clean.email || null,
    city: clean.city || null,
    product: clean.product,
    source: clean.source,
    status: clean.status,
    budget: clean.budget,
    followup: clean.followup || null,
    notes: clean.notes || null,
  };
  if (legacyId !== undefined) {
    payload.legacy_id = legacyId ? cleanText(legacyId, 100) : null;
  }
  return payload;
}

function friendlyDbError(error, fallback) {
  const msg = String(error?.message || "").toLowerCase();
  if (msg.includes("row-level security") || error?.code === "42501") {
    return "Access denied. Please sign in again to manage your leads.";
  }
  if (msg.includes("jwt expired") || msg.includes("unauthorized")) {
    return "Your session expired. Please sign in again.";
  }
  if (msg.includes("network") || msg.includes("failed to fetch")) {
    return "Network error while syncing leads. Check your connection and try again.";
  }
  if (msg.includes("check constraint")) {
    return "Please check your lead details and try again.";
  }
  return fallback;
}

export async function listLeads(userId) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("leads")
    .select(LEAD_COLUMNS)
    .eq("user_id", userId)
    .order("followup", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(friendlyDbError(error, "Unable to load leads from the database."));
  }
  return (data || []).map(fromRow);
}

export async function createLead(userId, raw) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("leads")
    .insert(toDbPayload(raw, userId))
    .select(LEAD_COLUMNS)
    .single();

  if (error) {
    throw new Error(friendlyDbError(error, "Could not save this lead. Please try again."));
  }
  return fromRow(data);
}

export async function updateLead(userId, leadId, raw) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("leads")
    .update(toDbPayload(raw, userId))
    .eq("id", leadId)
    .eq("user_id", userId)
    .select(LEAD_COLUMNS)
    .single();

  if (error) {
    throw new Error(friendlyDbError(error, "Could not update this lead. Please try again."));
  }
  return fromRow(data);
}

export async function updateLeadStatus(userId, leadId, status) {
  const client = requireSupabase();
  const { data, error } = await client
    .from("leads")
    .update({ status })
    .eq("id", leadId)
    .eq("user_id", userId)
    .select(LEAD_COLUMNS)
    .single();

  if (error) {
    throw new Error(friendlyDbError(error, "Could not update lead stage."));
  }
  return fromRow(data);
}

export async function deleteLead(userId, leadId) {
  const client = requireSupabase();
  const { error } = await client
    .from("leads")
    .delete()
    .eq("id", leadId)
    .eq("user_id", userId);

  if (error) {
    throw new Error(friendlyDbError(error, "Could not delete this lead. Please try again."));
  }
}

export async function importLegacyLeads(userId, candidates) {
  const client = requireSupabase();
  if (!candidates.length) {
    return { imported: [], verifiedCount: 0, skippedDuplicates: 0 };
  }

  const rows = candidates.map((item) => {
    const payload = toDbPayload(item.lead, userId, item.legacyId);
    if (item.createdAtIso) {
      payload.created_at = item.createdAtIso;
    }
    return payload;
  });

  // Batch upsert on (user_id, legacy_id) to stay idempotent and duplicate-free
  const { error } = await client
    .from("leads")
    .upsert(rows, { onConflict: "user_id,legacy_id", ignoreDuplicates: true });

  if (error) {
    throw new Error(
      friendlyDbError(error, "Migration failed before completing. Your local leads were not modified.")
    );
  }

  // Verify persistence by reading back the exact legacy_ids from the server
  const legacyIds = candidates.map((c) => c.legacyId);
  const { data: verified, error: verifyError } = await client
    .from("leads")
    .select(LEAD_COLUMNS)
    .eq("user_id", userId)
    .in("legacy_id", legacyIds);

  if (verifyError) {
    throw new Error(
      "Import ran, but verification failed. Your local leads were kept intact for safety."
    );
  }

  const verifiedRows = (verified || []).map(fromRow);
  const verifiedSet = new Set(verifiedRows.map((r) => r.legacyId));
  const verifiedCount = legacyIds.filter((id) => verifiedSet.has(id)).length;

  return {
    imported: verifiedRows,
    verifiedCount,
    skippedDuplicates: Math.max(0, candidates.length - verifiedCount),
  };
}
