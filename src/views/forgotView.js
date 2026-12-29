import { requestPasswordReset } from "../lib/auth.js";
import { configStatus } from "../lib/config.js";
import { ROUTES } from "../lib/constants.js";
import { esc, isValidEmail } from "../lib/utils.js";
import {
  bindAuthShellEvents,
  renderAuthShell,
  setButtonLoading,
} from "./authLayout.js";
import { ICONS } from "./icons.js";

export function renderForgotView(container) {
  const idleBtnHtml = `<span>Send Reset Link</span>${ICONS.arrowRight}`;

  container.innerHTML = renderAuthShell({
    contentHtml: `
      <div class="auth-header">
        <h1 tabindex="-1">Reset Your Password</h1>
        <p>Enter your registered email address and we’ll send you a secure reset link.</p>
      </div>

      <div id="forgot-alert" role="alert" style="margin-bottom:14px;" hidden></div>

      <form class="auth-form" id="forgot-form" novalidate>
        <div class="field-group">
          <label for="forgot-email">Email Address</label>
          <div class="input-wrap">
            <span class="input-icon">${ICONS.mail}</span>
            <input
              id="forgot-email"
              name="email"
              type="email"
              autocomplete="email"
              inputmode="email"
              placeholder="you@agency.com"
              required
            />
          </div>
          <span class="field-error" id="forgot-email-err"></span>
        </div>

        <button class="btn primary block" id="forgot-submit" type="submit">
          ${idleBtnHtml}
        </button>
      </form>

      <p class="auth-switch">
        Remembered your password?
        <a href="${ROUTES.LOGIN}" data-route="${ROUTES.LOGIN}">Back to Sign In</a>
      </p>
    `,
  });

  bindAuthShellEvents(container);

  const form = container.querySelector("#forgot-form");
  const emailInput = container.querySelector("#forgot-email");
  const emailErr = container.querySelector("#forgot-email-err");
  const alertBox = container.querySelector("#forgot-alert");
  const submitBtn = container.querySelector("#forgot-submit");

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    alertBox.hidden = true;
    emailErr.textContent = "";
    emailInput.removeAttribute("aria-invalid");

    const email = emailInput.value.trim();
    if (!isValidEmail(email)) {
      emailErr.textContent = "Enter a valid email address.";
      emailInput.setAttribute("aria-invalid", "true");
      emailInput.focus();
      return;
    }

    if (!configStatus.configured) {
      alertBox.hidden = false;
      alertBox.className = "alert warn";
      alertBox.innerHTML = `${ICONS.alert}<span>${esc(configStatus.message)}</span>`;
      return;
    }

    setButtonLoading(submitBtn, true, idleBtnHtml, "Sending link…");
    try {
      await requestPasswordReset(email);
      // Enumeration-safe confirmation: identical whether or not the email exists.
      const card = container.querySelector(".auth-card");
      card.innerHTML = `
        <div class="auth-state-card">
          <div class="state-icon info">${ICONS.mail}</div>
          <h2>Check your inbox</h2>
          <p>
            If an account exists for <strong>${esc(email)}</strong>, we’ve sent a password reset link. Please check your inbox and spam folder.
          </p>
          <a class="btn primary block" href="${ROUTES.LOGIN}" data-route="${ROUTES.LOGIN}">
            <span>Return to Sign In</span>
            ${ICONS.arrowRight}
          </a>
        </div>
      `;
    } catch (err) {
      alertBox.hidden = false;
      alertBox.className = "alert error";
      alertBox.innerHTML = `${ICONS.alert}<span>${esc(err.message || "Unable to send reset email right now.")}</span>`;
    } finally {
      setButtonLoading(submitBtn, false, idleBtnHtml, "Sending link…");
    }
  });

  const heading = container.querySelector("h1");
  if (heading) heading.focus();
}
