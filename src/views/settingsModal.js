import { updateUserPassword, updateUserProfile } from "../lib/auth.js";
import {
  applyTheme,
  esc,
  evaluatePasswordStrength,
  getSavedTheme,
  isValidPhone,
  toast,
} from "../lib/utils.js";
import { setButtonLoading } from "./authLayout.js";
import { ICONS } from "./icons.js";
import {
  bindPasswordStrength,
  renderPasswordStrengthHtml,
} from "./passwordStrength.js";

export function openSettingsModal({
  user,
  profile,
  canImportLocal,
  pendingLocalCount,
  onProfileUpdated,
  onExportBackup,
  onOpenMigration,
  onSignOut,
}) {
  const existing = document.getElementById("ld-settings-dialog");
  if (existing) existing.remove();

  const currentTheme = getSavedTheme();
  const dialog = document.createElement("dialog");
  dialog.id = "ld-settings-dialog";
  dialog.className = "ld-dialog wide";

  dialog.innerHTML = `
    <div class="dh">
      <h2>Account Settings</h2>
      <button type="button" class="btn sm" data-set-close aria-label="Close">Close</button>
    </div>

    <div class="db stack">
      <section class="settings-section">
        <h3>Profile Information</h3>
        <div id="set-profile-alert" role="alert" hidden></div>
        <form id="set-profile-form" class="auth-form" novalidate style="gap:12px;">
          <div class="field-group">
            <label for="set-email">Email Address</label>
            <input id="set-email" type="email" value="${esc(user.email || "")}" disabled />
          </div>
          <div class="form-grid-2">
            <div class="field-group">
              <label for="set-name">Full Name</label>
              <input id="set-name" name="fullName" type="text" value="${esc(profile?.fullName || "")}" required />
            </div>
            <div class="field-group">
              <label for="set-phone">Phone Number</label>
              <input id="set-phone" name="phone" type="tel" value="${esc(profile?.phone || "")}" />
            </div>
          </div>
          <div class="field-group">
            <label for="set-agency">Insurance Agency / Business Name</label>
            <input id="set-agency" name="agencyName" type="text" value="${esc(profile?.agencyName || "")}" placeholder="Optional" />
          </div>
          <div style="display:flex;justify-content:flex-end;">
            <button type="submit" class="btn primary sm" id="set-profile-save">Save Profile</button>
          </div>
        </form>
      </section>

      <section class="settings-section">
        <div class="settings-row">
          <div>
            <h3>Appearance</h3>
            <span style="font-size:0.82rem;color:var(--muted);">Choose how Lead Desk looks on this device.</span>
          </div>
          <div class="theme-pills" role="group" aria-label="Theme preference">
            <button type="button" data-theme-choice="light" aria-pressed="${currentTheme === "light"}">Light</button>
            <button type="button" data-theme-choice="dark" aria-pressed="${currentTheme === "dark"}">Dark</button>
            <button type="button" data-theme-choice="system" aria-pressed="${currentTheme === "system"}">System</button>
          </div>
        </div>
      </section>

      <section class="settings-section">
        <h3>Change Password</h3>
        <div id="set-pw-alert" role="alert" hidden></div>
        <form id="set-pw-form" class="auth-form" novalidate style="gap:12px;">
          <div class="field-group">
            <label for="set-pw-new">New Password</label>
            <input id="set-pw-new" type="password" autocomplete="new-password" placeholder="Create a new strong password" />
            ${renderPasswordStrengthHtml("setpw")}
          </div>
          <div class="field-group">
            <label for="set-pw-confirm">Confirm New Password</label>
            <input id="set-pw-confirm" type="password" autocomplete="new-password" placeholder="Re-enter new password" />
          </div>
          <div style="display:flex;justify-content:flex-end;">
            <button type="submit" class="btn sm" id="set-pw-save">Update Password</button>
          </div>
        </form>
      </section>

      <section class="settings-section">
        <h3>Data &amp; Backup</h3>
        <div class="settings-row">
          <div>
            <strong style="font-size:0.88rem;">Export full backup</strong>
            <div style="font-size:0.8rem;color:var(--muted);">Download all leads in your account as Excel (.xlsx).</div>
          </div>
          <button type="button" class="btn sm" id="set-export-btn">Export Excel</button>
        </div>
        ${
          canImportLocal
            ? `<div class="settings-row" style="border-top:1px solid var(--line);padding-top:10px;">
                 <div>
                   <strong style="font-size:0.88rem;">Import browser leads (leaddesk:v1)</strong>
                   <div style="font-size:0.8rem;color:var(--muted);">${pendingLocalCount} local lead${pendingLocalCount === 1 ? "" : "s"} available to review and import.</div>
                 </div>
                 <button type="button" class="btn sm" id="set-import-btn">Review Import</button>
               </div>`
            : ""
        }
      </section>
    </div>

    <div class="df" style="justify-content:space-between;">
      <button type="button" class="btn danger sm" id="set-logout-btn">
        ${ICONS.logout}
        <span>Log out</span>
      </button>
      <button type="button" class="btn sm" data-set-close>Done</button>
    </div>
  `;

  document.body.appendChild(dialog);

  // Close handlers
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest("[data-set-close]")) {
      dialog.close();
      dialog.remove();
    }
  });
  dialog.addEventListener("cancel", () => dialog.remove());

  // Theme selector
  const themeBtns = Array.from(dialog.querySelectorAll("[data-theme-choice]"));
  themeBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const choice = btn.getAttribute("data-theme-choice");
      applyTheme(choice);
      themeBtns.forEach((b) =>
        b.setAttribute("aria-pressed", String(b === btn))
      );
      toast(`Theme set to ${choice}.`);
    });
  });

  // Profile form
  const profileForm = dialog.querySelector("#set-profile-form");
  const profileAlert = dialog.querySelector("#set-profile-alert");
  const profileBtn = dialog.querySelector("#set-profile-save");

  profileForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    profileAlert.hidden = true;
    const fullName = dialog.querySelector("#set-name").value.trim();
    const phone = dialog.querySelector("#set-phone").value.trim();
    const agencyName = dialog.querySelector("#set-agency").value.trim();

    if (fullName.length < 2) {
      profileAlert.hidden = false;
      profileAlert.className = "alert error";
      profileAlert.innerHTML = `${ICONS.alert}<span>Enter your full name.</span>`;
      return;
    }
    if (phone && !isValidPhone(phone)) {
      profileAlert.hidden = false;
      profileAlert.className = "alert error";
      profileAlert.innerHTML = `${ICONS.alert}<span>Enter a valid phone number (10–15 digits) or leave blank.</span>`;
      return;
    }

    setButtonLoading(profileBtn, true, "Save Profile", "Saving…");
    try {
      const updated = await updateUserProfile({
        userId: user.id,
        email: user.email,
        fullName,
        phone,
        agencyName,
      });
      if (onProfileUpdated) onProfileUpdated(updated);
      profileAlert.hidden = false;
      profileAlert.className = "alert success";
      profileAlert.innerHTML = `${ICONS.checkSm}<span>Profile updated successfully.</span>`;
      toast("Profile saved.", "success");
    } catch (err) {
      profileAlert.hidden = false;
      profileAlert.className = "alert error";
      profileAlert.innerHTML = `${ICONS.alert}<span>${esc(err.message || "Could not update profile.")}</span>`;
    } finally {
      setButtonLoading(profileBtn, false, "Save Profile", "Saving…");
    }
  });

  // Change password form
  const pwForm = dialog.querySelector("#set-pw-form");
  const pwInput = dialog.querySelector("#set-pw-new");
  const pwConfirm = dialog.querySelector("#set-pw-confirm");
  const pwAlert = dialog.querySelector("#set-pw-alert");
  const pwBtn = dialog.querySelector("#set-pw-save");
  bindPasswordStrength(pwInput, dialog, "setpw");

  pwForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    pwAlert.hidden = true;
    const nextPw = pwInput.value;
    const confirmPw = pwConfirm.value;
    const strength = evaluatePasswordStrength(nextPw);

    if (!strength.isStrongEnough) {
      pwAlert.hidden = false;
      pwAlert.className = "alert error";
      pwAlert.innerHTML = `${ICONS.alert}<span>Use at least 8 characters with uppercase, lowercase, and a number.</span>`;
      return;
    }
    if (nextPw !== confirmPw) {
      pwAlert.hidden = false;
      pwAlert.className = "alert error";
      pwAlert.innerHTML = `${ICONS.alert}<span>Passwords do not match.</span>`;
      return;
    }

    setButtonLoading(pwBtn, true, "Update Password", "Updating…");
    try {
      await updateUserPassword(nextPw);
      pwForm.reset();
      pwInput.dispatchEvent(new Event("input"));
      pwAlert.hidden = false;
      pwAlert.className = "alert success";
      pwAlert.innerHTML = `${ICONS.checkSm}<span>Password updated successfully.</span>`;
      toast("Password changed.", "success");
    } catch (err) {
      pwAlert.hidden = false;
      pwAlert.className = "alert error";
      pwAlert.innerHTML = `${ICONS.alert}<span>${esc(err.message || "Could not update password.")}</span>`;
    } finally {
      setButtonLoading(pwBtn, false, "Update Password", "Updating…");
    }
  });

  // Export & import buttons
  dialog.querySelector("#set-export-btn").addEventListener("click", () => {
    if (onExportBackup) onExportBackup();
  });

  dialog.querySelector("#set-import-btn")?.addEventListener("click", () => {
    dialog.close();
    dialog.remove();
    if (onOpenMigration) onOpenMigration();
  });

  dialog.querySelector("#set-logout-btn").addEventListener("click", () => {
    dialog.close();
    dialog.remove();
    if (onSignOut) onSignOut();
  });

  dialog.showModal();
}
