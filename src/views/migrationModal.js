import {
  clearLegacyLeadsSafely,
  dismissMigrationPrompt,
  runVerifiedMigration,
} from "../lib/migration.js";
import { esc, fmtDate, inr, toast } from "../lib/utils.js";
import { setButtonLoading } from "./authLayout.js";
import { ICONS } from "./icons.js";

export function openMigrationModal({
  user,
  report,
  onImported,
  onCleared,
  onDismissed,
}) {
  const existing = document.getElementById("ld-migration-dialog");
  if (existing) existing.remove();

  const dialog = document.createElement("dialog");
  dialog.id = "ld-migration-dialog";
  dialog.className = "ld-dialog wide";

  const itemsHtml = report.items
    .map((item, idx) => {
      const l = item.lead;
      const metaParts = [
        l.product,
        l.status,
        l.city || null,
        l.budget ? `${inr(l.budget)}/yr` : null,
        l.followup ? `Follow-up ${fmtDate(l.followup)}` : null,
      ].filter(Boolean);

      return `
        <label class="mig-item" for="mig-item-${idx}">
          <input
            type="checkbox"
            id="mig-item-${idx}"
            data-mig-index="${idx}"
            ${item.isDuplicate ? "disabled" : "checked"}
          />
          <div class="mig-item-info">
            <strong>${esc(l.name)}</strong>
            <span>${esc(l.phone)} · ${esc(metaParts.join(" · "))}</span>
          </div>
          ${
            item.isDuplicate
              ? `<span class="badge">Already in account</span>`
              : `<span class="badge blue">Ready</span>`
          }
        </label>
      `;
    })
    .join("");

  const invalidNote =
    report.invalidCount > 0
      ? `<div class="alert warn">${ICONS.alert}<span>${report.invalidCount} malformed local record${report.invalidCount === 1 ? "" : "s"} will be skipped automatically and left untouched in your browser.</span></div>`
      : "";

  dialog.innerHTML = `
    <div class="dh">
      <h2>Import Existing Browser Leads</h2>
      <button type="button" class="btn sm" data-mig-close aria-label="Close">Close</button>
    </div>
    <div class="db stack" id="mig-body">
      <div class="alert info">
        ${ICONS.upload}
        <div>
          Found <strong>${report.items.length}</strong> valid lead${report.items.length === 1 ? "" : "s"} saved locally on this browser
          (<code>leaddesk:v1</code>).
          ${
            report.duplicateCount > 0
              ? `<strong>${report.duplicateCount}</strong> duplicate${report.duplicateCount === 1 ? "" : "s"} detected and excluded automatically.`
              : ""
          }
          Selected leads will be imported exclusively into <strong>${esc(user.email || "your account")}</strong>.
        </div>
      </div>
      ${invalidNote}
      <div class="settings-row">
        <span style="font-size:0.86rem;font-weight:600;color:var(--ink-soft);">Select leads to import</span>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn sm ghost" id="mig-select-all">Select all</button>
          <button type="button" class="btn sm ghost" id="mig-select-none">Clear</button>
        </div>
      </div>
      <div class="mig-list">${itemsHtml}</div>
      <div id="mig-error" class="alert error" role="alert" hidden></div>
      <p style="margin:0;font-size:0.8rem;color:var(--muted);">
        Your local browser copy will <strong>not</strong> be deleted unless you explicitly confirm removal after verification succeeds.
      </p>
    </div>
    <div class="df" id="mig-footer">
      <button type="button" class="btn" data-mig-dismiss>Not now</button>
      <button type="button" class="btn primary" id="mig-import-btn" ${report.pendingCount === 0 ? "disabled" : ""}>
        Import Selected (${report.pendingCount})
      </button>
    </div>
  `;

  document.body.appendChild(dialog);

  const importBtn = dialog.querySelector("#mig-import-btn");
  const errorBox = dialog.querySelector("#mig-error");
  const checkboxes = Array.from(
    dialog.querySelectorAll("input[data-mig-index]:not(:disabled)")
  );

  function updateCount() {
    const count = checkboxes.filter((cb) => cb.checked).length;
    importBtn.disabled = count === 0;
    importBtn.textContent = `Import Selected (${count})`;
  }

  checkboxes.forEach((cb) => cb.addEventListener("change", updateCount));

  dialog.querySelector("#mig-select-all")?.addEventListener("click", () => {
    checkboxes.forEach((cb) => {
      cb.checked = true;
    });
    updateCount();
  });

  dialog.querySelector("#mig-select-none")?.addEventListener("click", () => {
    checkboxes.forEach((cb) => {
      cb.checked = false;
    });
    updateCount();
  });

  function closeAndDismiss() {
    dismissMigrationPrompt(user.id);
    dialog.close();
    dialog.remove();
    if (onDismissed) onDismissed();
  }

  dialog.addEventListener("click", (e) => {
    if (e.target.closest("[data-mig-close]") || e.target.closest("[data-mig-dismiss]")) {
      closeAndDismiss();
    }
  });

  dialog.addEventListener("cancel", (e) => {
    e.preventDefault();
    closeAndDismiss();
  });

  importBtn?.addEventListener("click", async () => {
    errorBox.hidden = true;
    const selected = checkboxes
      .filter((cb) => cb.checked)
      .map((cb) => report.items[Number(cb.getAttribute("data-mig-index"))])
      .filter(Boolean);

    if (!selected.length) return;

    const idleText = `Import Selected (${selected.length})`;
    setButtonLoading(importBtn, true, idleText, "Importing & verifying…");

    try {
      const result = await runVerifiedMigration(user.id, selected);
      if (onImported) await onImported(result);

      const bodyEl = dialog.querySelector("#mig-body");
      const footerEl = dialog.querySelector("#mig-footer");

      if (result.verified) {
        bodyEl.innerHTML = `
          <div class="alert success">
            ${ICONS.checkSm}
            <div>
              <strong>Migration verified!</strong>
              Successfully imported and verified <strong>${result.verifiedCount}</strong> lead${result.verifiedCount === 1 ? "" : "s"} in your account
              (${esc(user.email || "")}).
              ${
                result.skippedDuplicates > 0
                  ? `${result.skippedDuplicates} duplicate${result.skippedDuplicates === 1 ? "" : "s"} skipped.`
                  : ""
              }
            </div>
          </div>
          <p style="margin:0;font-size:0.9rem;color:var(--ink-soft);">
            Would you like to remove the old local browser copy (<code>leaddesk:v1</code>) now, or keep it as a backup on this device?
          </p>
        `;
        footerEl.innerHTML = `
          <button type="button" class="btn" id="mig-keep-local">Keep local backup</button>
          <button type="button" class="btn danger" id="mig-clear-local">Clear local browser copy</button>
        `;

        footerEl.querySelector("#mig-keep-local").addEventListener("click", () => {
          toast("Leads imported. Local backup kept on this device.", "success");
          dialog.close();
          dialog.remove();
        });

        footerEl.querySelector("#mig-clear-local").addEventListener("click", () => {
          const cleared = clearLegacyLeadsSafely(user.id);
          if (cleared) {
            toast("Local browser copy cleared after verified migration.", "success");
          } else {
            toast("Could not clear local browser copy.", "error");
          }
          if (onCleared) onCleared(cleared);
          dialog.close();
          dialog.remove();
        });
      } else {
        errorBox.hidden = false;
        errorBox.innerHTML = `${ICONS.alert}<span>Imported ${result.verifiedCount} of ${selected.length} leads. Because verification was incomplete, your local copy was kept untouched.</span>`;
        setButtonLoading(importBtn, false, idleText, "Importing & verifying…");
      }
    } catch (err) {
      errorBox.hidden = false;
      errorBox.innerHTML = `${ICONS.alert}<span>${esc(err.message || "Import failed. Local leads were not modified.")}</span>`;
      setButtonLoading(importBtn, false, idleText, "Importing & verifying…");
    }
  });

  dialog.showModal();
}
