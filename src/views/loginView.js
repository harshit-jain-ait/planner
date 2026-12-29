import { signInWithEmail } from "../lib/auth.js";
import { configStatus } from "../lib/config.js";
import { ROUTES } from "../lib/constants.js";
import { navigate } from "../lib/router.js";
import { isRememberMeEnabled } from "../lib/supabase.js";
import { esc, isValidEmail } from "../lib/utils.js";
import {
  bindAuthShellEvents,
  renderAuthShell,
  setButtonLoading,
} from "./authLayout.js";
import { ICONS } from "./icons.js";

export function renderLoginView(container) {
  const rememberChecked = isRememberMeEnabled() ? "checked" : "";
  const idleBtnHtml = `<span>Sign In</span>${ICONS.arrowRight}`;

  container.innerHTML = renderAuthShell({
    contentHtml: `
      <div class="auth-header">
        <h1 tabindex="-1">Welcome Back</h1>
        <p>Sign in to access your Lead Desk workspace.</p>
      </div>

      <div id="login-alert" role="alert" style="margin-bottom:14px;" hidden></div>

      <form class="auth-form" id="login-form" novalidate>
        <div class="field-group">
          <label for="login-email">Email Address</label>
          <div class="input-wrap">
            <span class="input-icon">${ICONS.mail}</span>
            <input
              id="login-email"
              name="email"
              type="email"
              autocomplete="email"
              inputmode="email"
              placeholder="you@agency.com"
              required
            />
          </div>
          <span class="field-error" id="login-email-err"></span>
        </div>

        <div class="field-group">
          <div class="field-label-row">
            <label for="login-password">Password</label>
            <a class="field-link" href="${ROUTES.FORGOT}" data-route="${ROUTES.FORGOT}">Forgot password?</a>
          </div>
          <div class="input-wrap has-toggle">
            <span class="input-icon">${ICONS.lock}</span>
            <input
              id="login-password"
              name="password"
              type="password"
              autocomplete="current-password"
              placeholder="Enter your password"
              required
            />
            <button
              type="button"
              class="pw-toggle"
              aria-label="Show password"
              aria-pressed="false"
              aria-controls="login-password"
            >${ICONS.eye}</button>
          </div>
          <span class="field-error" id="login-password-err"></span>
        </div>

        <label class="check-row" for="login-remember">
          <input id="login-remember" name="remember" type="checkbox" ${rememberChecked} />
          <span>Remember me on this device</span>
        </label>

        <button class="btn primary block" id="login-submit" type="submit">
          ${idleBtnHtml}
        </button>
      </form>

      <p class="auth-switch">
        New to Lead Desk?
        <a href="${ROUTES.REGISTER}" data-route="${ROUTES.REGISTER}">Create Account</a>
      </p>
    `,
  });

  bindAuthShellEvents(container);

  const form = container.querySelector("#login-form");
  const emailInput = container.querySelector("#login-email");
  const passwordInput = container.querySelector("#login-password");
  const rememberInput = container.querySelector("#login-remember");
  const submitBtn = container.querySelector("#login-submit");
  const alertBox = container.querySelector("#login-alert");
  const emailErr = container.querySelector("#login-email-err");
  const pwErr = container.querySelector("#login-password-err");

  function showAlert(message, type = "error") {
    alertBox.hidden = false;
    alertBox.className = `alert ${type}`;
    alertBox.innerHTML = `${ICONS.alert}<span>${esc(message)}</span>`;
  }

  function clearErrors() {
    alertBox.hidden = true;
    emailErr.textContent = "";
    pwErr.textContent = "";
    emailInput.removeAttribute("aria-invalid");
    passwordInput.removeAttribute("aria-invalid");
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearErrors();

    const email = emailInput.value.trim();
    const password = passwordInput.value;
    let valid = true;

    if (!isValidEmail(email)) {
      emailErr.textContent = "Enter a valid email address.";
      emailInput.setAttribute("aria-invalid", "true");
      valid = false;
    }
    if (!password) {
      pwErr.textContent = "Enter your password.";
      passwordInput.setAttribute("aria-invalid", "true");
      valid = false;
    }
    if (!valid) {
      const firstInvalid = form.querySelector('[aria-invalid="true"]');
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    if (!configStatus.configured) {
      showAlert(configStatus.message, "warn");
      return;
    }

    setButtonLoading(submitBtn, true, idleBtnHtml, "Signing in…");
    try {
      await signInWithEmail({
        email,
        password,
        rememberMe: rememberInput.checked,
      });
      navigate(ROUTES.DASHBOARD, { replace: true });
    } catch (err) {
      showAlert(err.message || "Unable to sign in. Please try again.", "error");
    } finally {
      setButtonLoading(submitBtn, false, idleBtnHtml, "Signing in…");
    }
  });

  const heading = container.querySelector("h1");
  if (heading) heading.focus();
}
