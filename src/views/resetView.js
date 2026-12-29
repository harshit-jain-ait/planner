import { updateUserPassword } from "../lib/auth.js";
import { configStatus } from "../lib/config.js";
import { ROUTES } from "../lib/constants.js";
import { esc, evaluatePasswordStrength } from "../lib/utils.js";
import {
  bindAuthShellEvents,
  renderAuthShell,
  setButtonLoading,
} from "./authLayout.js";
import { ICONS } from "./icons.js";
import {
  bindPasswordStrength,
  renderPasswordStrengthHtml,
} from "./passwordStrength.js";

export function renderResetView(container, { hasRecoverySession = false } = {}) {
  if (!configStatus.configured) {
    container.innerHTML = renderAuthShell({
      contentHtml: `
        <div class="auth-state-card">
          <div class="state-icon warn">${ICONS.alert}</div>
          <h2>Backend not configured</h2>
          <p>${esc(configStatus.message)}</p>
          <a class="btn primary block" href="${ROUTES.LOGIN}" data-route="${ROUTES.LOGIN}">Back to Sign In</a>
        </div>
      `,
    });
    bindAuthShellEvents(container);
    return;
  }

  if (!hasRecoverySession) {
    container.innerHTML = renderAuthShell({
      contentHtml: `
        <div class="auth-state-card">
          <div class="state-icon warn">${ICONS.alert}</div>
          <h2 tabindex="-1">Reset link expired or invalid</h2>
          <p>
            For your security, password reset links expire quickly and can only be used once. Request a fresh link to set a new password.
          </p>
          <a class="btn primary block" href="${ROUTES.FORGOT}" data-route="${ROUTES.FORGOT}">
            <span>Request New Reset Link</span>
            ${ICONS.arrowRight}
          </a>
          <a class="btn ghost sm" href="${ROUTES.LOGIN}" data-route="${ROUTES.LOGIN}">Back to Sign In</a>
        </div>
      `,
    });
    bindAuthShellEvents(container);
    return;
  }

  const idleBtnHtml = `<span>Update Password</span>${ICONS.arrowRight}`;

  container.innerHTML = renderAuthShell({
    contentHtml: `
      <div class="auth-header">
        <h1 tabindex="-1">Set a New Password</h1>
        <p>Choose a strong password to protect your Lead Desk account.</p>
      </div>

      <div id="reset-alert" role="alert" style="margin-bottom:14px;" hidden></div>

      <form class="auth-form" id="reset-form" novalidate>
        <div class="field-group">
          <label for="reset-password">New Password</label>
          <div class="input-wrap has-toggle">
            <span class="input-icon">${ICONS.lock}</span>
            <input
              id="reset-password"
              name="password"
              type="password"
              autocomplete="new-password"
              placeholder="Create a strong password"
              required
            />
            <button
              type="button"
              class="pw-toggle"
              aria-label="Show password"
              aria-pressed="false"
              aria-controls="reset-password"
            >${ICONS.eye}</button>
          </div>
          ${renderPasswordStrengthHtml("reset")}
          <span class="field-error" id="reset-password-err"></span>
        </div>

        <div class="field-group">
          <label for="reset-confirm">Confirm New Password</label>
          <div class="input-wrap has-toggle">
            <span class="input-icon">${ICONS.lock}</span>
            <input
              id="reset-confirm"
              name="confirmPassword"
              type="password"
              autocomplete="new-password"
              placeholder="Re-enter new password"
              required
            />
            <button
              type="button"
              class="pw-toggle"
              aria-label="Show confirm password"
              aria-pressed="false"
              aria-controls="reset-confirm"
            >${ICONS.eye}</button>
          </div>
          <span class="field-error" id="reset-confirm-err"></span>
        </div>

        <button class="btn primary block" id="reset-submit" type="submit">
          ${idleBtnHtml}
        </button>
      </form>
    `,
  });

  bindAuthShellEvents(container);

  const form = container.querySelector("#reset-form");
  const pwInput = container.querySelector("#reset-password");
  const confirmInput = container.querySelector("#reset-confirm");
  const pwErr = container.querySelector("#reset-password-err");
  const confirmErr = container.querySelector("#reset-confirm-err");
  const alertBox = container.querySelector("#reset-alert");
  const submitBtn = container.querySelector("#reset-submit");

  bindPasswordStrength(pwInput, container, "reset");

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    alertBox.hidden = true;
    pwErr.textContent = "";
    confirmErr.textContent = "";
    pwInput.removeAttribute("aria-invalid");
    confirmInput.removeAttribute("aria-invalid");

    const password = pwInput.value;
    const confirmPassword = confirmInput.value;
    const strength = evaluatePasswordStrength(password);

    let valid = true;
    if (!strength.isStrongEnough) {
      pwErr.textContent =
        "Use at least 8 characters with uppercase, lowercase, and a number.";
      pwInput.setAttribute("aria-invalid", "true");
      valid = false;
    }
    if (confirmPassword !== password) {
      confirmErr.textContent = "Passwords do not match.";
      confirmInput.setAttribute("aria-invalid", "true");
      valid = false;
    }
    if (!valid) {
      const firstInvalid = form.querySelector('[aria-invalid="true"]');
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    setButtonLoading(submitBtn, true, idleBtnHtml, "Updating password…");
    try {
      await updateUserPassword(password);
      // Clear recovery tokens from URL bar cleanly
      if (window.location.hash || window.location.search) {
        window.history.replaceState({}, "", ROUTES.RESET);
      }
      const card = container.querySelector(".auth-card");
      card.innerHTML = `
        <div class="auth-state-card">
          <div class="state-icon">${ICONS.check}</div>
          <h2>Password updated</h2>
          <p>Your Lead Desk password has been changed securely. You can now continue to your dashboard.</p>
          <a class="btn primary block" href="${ROUTES.DASHBOARD}" data-route="${ROUTES.DASHBOARD}">
            <span>Open Dashboard</span>
            ${ICONS.arrowRight}
          </a>
        </div>
      `;
    } catch (err) {
      alertBox.hidden = false;
      alertBox.className = "alert error";
      alertBox.innerHTML = `${ICONS.alert}<span>${esc(err.message || "Unable to update password.")}</span>`;
    } finally {
      setButtonLoading(submitBtn, false, idleBtnHtml, "Updating password…");
    }
  });

  const heading = container.querySelector("h1");
  if (heading) heading.focus();
}
