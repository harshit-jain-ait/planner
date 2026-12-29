import {
  LEGACY_CLAIMED_BY_KEY,
  LEGACY_STORAGE_KEY,
  MIGRATION_STATE_PREFIX,
} from "./constants.js";
import { importLegacyLeads } from "./leads.js";
import { cleanText, leadFingerprint, validateLead } from "./utils.js";

function readMigrationState(userId) {
  try {
    const raw = localStorage.getItem(`${MIGRATION_STATE_PREFIX}${userId}`);
    if (!raw) return { importedLegacyIds: [], dismissed: false };
    const parsed = JSON.parse(raw);
    return {
      importedLegacyIds: Array.isArray(parsed?.importedLegacyIds)
        ? parsed.importedLegacyIds
        : [],
      dismissed: Boolean(parsed?.dismissed),
      lastVerifiedAt: parsed?.lastVerifiedAt || null,
    };
  } catch {
    return { importedLegacyIds: [], dismissed: false };
  }
}

function writeMigrationState(userId, state) {
  try {
    localStorage.setItem(
      `${MIGRATION_STATE_PREFIX}${userId}`,
      JSON.stringify(state)
    );
  } catch {
    // ignore storage errors
  }
}

function readClaimedOwner() {
  try {
    return localStorage.getItem(LEGACY_CLAIMED_BY_KEY) || null;
  } catch {
    return null;
  }
}

function setClaimedOwner(userId) {
  try {
    localStorage.setItem(LEGACY_CLAIMED_BY_KEY, userId);
  } catch {
    // ignore
  }
}

function deterministicLegacyId(lead, index) {
  const rawId = cleanText(lead?.id, 100);
  if (rawId) return rawId;
  return `fp_${leadFingerprint(lead)}_${index}`.slice(0, 100);
}

/**
 * Reads `leaddesk:v1` safely without modifying or deleting anything.
 * Strictly prevents cross-account leakage if another user has already claimed
 * the local browser dataset on this device.
 */
export function inspectLegacyLeads(userId, existingAccountLeads = []) {
  if (!userId) return { available: false, reason: "no_user", items: [], invalidCount: 0, blockedByOtherUser: false };

  let raw;
  try {
    raw = localStorage.getItem(LEGACY_STORAGE_KEY);
  } catch {
    return { available: false, reason: "storage_unavailable", items: [], invalidCount: 0, blockedByOtherUser: false };
  }

  if (!raw) {
    return { available: false, reason: "empty", items: [], invalidCount: 0, blockedByOtherUser: false };
  }

  const claimedBy = readClaimedOwner();
  if (claimedBy && claimedBy !== userId) {
    return {
      available: false,
      reason: "claimed_by_other_user",
      items: [],
      invalidCount: 0,
      blockedByOtherUser: true,
    };
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return { available: false, reason: "corrupt_json", items: [], invalidCount: 1, blockedByOtherUser: false };
  }

  if (!Array.isArray(parsed) || parsed.length === 0) {
    return { available: false, reason: "empty", items: [], invalidCount: 0, blockedByOtherUser: false };
  }

  const migrationState = readMigrationState(userId);
  const existingLegacyIds = new Set(
    existingAccountLeads.map((l) => l.legacyId).filter(Boolean)
  );
  migrationState.importedLegacyIds.forEach((id) => existingLegacyIds.add(id));

  const existingFingerprints = new Set(
    existingAccountLeads.map((l) => leadFingerprint(l))
  );

  let invalidCount = 0;
  const seenBatchLegacy = new Set();
  const seenBatchFp = new Set();
  const items = [];

  parsed.forEach((entry, index) => {
    const { valid, data } = validateLead(entry);
    if (!valid) {
      invalidCount += 1;
      return;
    }

    const legacyId = deterministicLegacyId(entry, index);
    const fp = leadFingerprint(data);
    const createdMs = Number(entry?.created);
    const createdAtIso =
      Number.isFinite(createdMs) && createdMs > 0
        ? new Date(createdMs).toISOString()
        : null;

    const isDuplicate =
      existingLegacyIds.has(legacyId) ||
      existingFingerprints.has(fp) ||
      seenBatchLegacy.has(legacyId) ||
      seenBatchFp.has(fp);

    seenBatchLegacy.add(legacyId);
    seenBatchFp.add(fp);

    items.push({
      legacyId,
      lead: data,
      createdAtIso,
      isDuplicate,
    });
  });

  const pendingCount = items.filter((i) => !i.isDuplicate).length;

  return {
    available: items.length > 0,
    pendingCount,
    totalLocal: parsed.length,
    duplicateCount: items.length - pendingCount,
    invalidCount,
    items,
    dismissed: migrationState.dismissed,
    blockedByOtherUser: false,
    reason: pendingCount > 0 ? "pending" : "already_imported",
  };
}

export function dismissMigrationPrompt(userId) {
  const current = readMigrationState(userId);
  writeMigrationState(userId, { ...current, dismissed: true });
}

export async function runVerifiedMigration(userId, selectedItems) {
  const claimedBy = readClaimedOwner();
  if (claimedBy && claimedBy !== userId) {
    throw new Error(
      "These local browser leads were already linked to a different account on this device and cannot be imported."
    );
  }

  const candidates = selectedItems.filter((item) => !item.isDuplicate);
  if (!candidates.length) {
    return { verifiedCount: 0, skippedDuplicates: selectedItems.length, verified: true };
  }

  const result = await importLegacyLeads(userId, candidates);

  // Only mark ownership & state after server verification succeeds
  if (result.verifiedCount === candidates.length) {
    setClaimedOwner(userId);
    const state = readMigrationState(userId);
    const mergedIds = Array.from(
      new Set([
        ...state.importedLegacyIds,
        ...candidates.map((c) => c.legacyId),
      ])
    );
    writeMigrationState(userId, {
      importedLegacyIds: mergedIds,
      dismissed: true,
      lastVerifiedAt: new Date().toISOString(),
    });
    return {
      verifiedCount: result.verifiedCount,
      skippedDuplicates: result.skippedDuplicates,
      verified: true,
      imported: result.imported,
    };
  }

  return {
    verifiedCount: result.verifiedCount,
    skippedDuplicates: result.skippedDuplicates,
    verified: false,
    imported: result.imported,
  };
}

export function clearLegacyLeadsSafely(userId) {
  const claimedBy = readClaimedOwner();
  if (claimedBy && claimedBy !== userId) {
    return false;
  }
  try {
    localStorage.removeItem(LEGACY_STORAGE_KEY);
    localStorage.removeItem(LEGACY_CLAIMED_BY_KEY);
    return true;
  } catch {
    return false;
  }
}
