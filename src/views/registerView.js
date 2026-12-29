import { registerWithEmail } from "../lib/auth.js";
import { configStatus } from "../lib/config.js";
import { ROUTES } from "../lib/constants.js";
import { navigate } from "../lib/router.js";
import {
  esc,
  evaluatePasswordStrength,
  isValidEmail,
  isValidPhone,
} from "../lib/utils.js";
import {
  bindAuthShellEvents,
  renderAuthShell,
  setButtonLoading,
} from "./authLayout.js";
import { ICONS } from "./icons.js";
import { openLegalModal } from "./legalModal.js";
import {
  bindPasswordStrength,
  renderPasswordStrengthHtml,
} from "./passwordStrength.js";

export function renderRegisterView(container) {
  const idleBtnHtml = `<span>Create Account</span>${ICONS.arrowRight}`;

  container.innerHTML = renderAuthShell({
    wide: true,
    contentHtml: `
      <div class="auth-header">
        <h1 tabindex="-1">Create Your Account</h1>
        <p>Start managing your insurance leads in one secure workspace.</p>
      </div>

      <div id="reg-alert" role="alert" style="margin-bottom:14px;" hidden></div>

      <form class="auth-form" id="reg-form" novalidate>
        <div class="field-group">
          <label for="reg-name">Full Name</label>
          <div class="input-wrap">
            <span class="input-icon">${ICONS.user}</span>
            <input
              id="reg-name"
              name="fullName"
              type="text"
              autocomplete="name"
              placeholder="Priya Sharma"
              required
            />
          </div>
          <span class="field-error" id="reg-name-err"></span>
        </div>

        <div class="form-grid-2">
          <div class="field-group">
            <label for="reg-email">Email Address</label>
            <div class="input-wrap">
              <span class="input-icon">${ICONS.mail}</span>
              <input
                id="reg-email"
                name="email"
                type="email"
                autocomplete="email"
                inputmode="email"
                placeholder="you@agency.com"
                required
              />
            </div>
            <span class="field-error" id="reg-email-err"></span>
          </div>

          <div class="field-group">
            <label for="reg-phone">Phone Number</label>
            <div class="input-wrap">
              <span class="input-icon">${ICONS.phone}</span>
              <input
                id="reg-phone"
                name="phone"
                type="tel"
                autocomplete="tel"
                inputmode="tel"
                placeholder="+91 98765 43210"
                required
              />
            </div>
            <span class="field-error" id="reg-phone-err"></span>
          </div>
        </div>

        <div class="field-group">
          <label for="reg-agency">
            Insurance Agency / Business Name
            <span class="label-optional">(Optional)</span>
          </label>
          <div class="input-wrap">
            <span class="input-icon">${ICONS.building}</span>
            <input
              id="reg-agency"
              name="agencyName"
              type="text"
              autocomplete="organization"
              placeholder="ShieldGuard Advisory"
            />
          </div>
        </div>

        <div class="field-group">
          <label for="reg-password">Password</label>
          <div class="input-wrap has-toggle">
            <span class="input-icon">${ICONS.lock}</span>
            <input
              id="reg-password"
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
              aria-controls="reg-password"
            >${ICONS.eye}</button>
          </div>
          ${renderPasswordStrengthHtml("reg")}
          <span class="field-error" id="reg-password-err"></span>
        </div>

        <div class="field-group">
          <label for="reg-confirm">Confirm Password</label>
          <div class="input-wrap has-toggle">
            <span class="input-icon">${ICONS.lock}</span>
            <input
              id="reg-confirm"
              name="confirmPassword"
              type="password"
              autocomplete="new-password"
              placeholder="Re-enter your password"
              required
            />
            <button
              type="button"
              class="pw-toggle"
              aria-label="Show confirm password"
              aria-pressed="false"
              aria-controls="reg-confirm"
            >${ICONS.eye}</button>
          </div>
          <span class="field-error" id="reg-confirm-err"></span>
        </div>

        <div class="field-group">
          <label class="check-row" for="reg-terms">
            <input id="reg-terms" name="terms" type="checkbox" required />
            <span>
              I agree to the
              <button type="button" class="inline-link" data-reg-legal="terms">Terms of Service</button>
              and
              <button type="button" class="inline-link" data-reg-legal="privacy">Privacy Policy</button>.
            </span>
          </label>
          <span class="field-error" id="reg-terms-err"></span>
        </div>

        <button class="btn primary block" id="reg-submit" type="submit">
          ${idleBtnHtml}
        </button>
      </form>

      <p class="auth-switch">
        Already have an account?
        <a href="${ROUTES.LOGIN}" data-route="${ROUTES.LOGIN}">Sign In</a>
      </p>
    `,
  });

  bindAuthShellEvents(container);

  container.querySelectorAll("[data-reg-legal]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      openLegalModal(btn.getAttribute("data-reg-legal"));
    });
  });

  const form = container.querySelector("#reg-form");
  const nameInput = container.querySelector("#reg-name");
  const emailInput = container.querySelector("#reg-email");
  const phoneInput = container.querySelector("#reg-phone");
  const agencyInput = container.querySelector("#reg-agency");
  const pwInput = container.querySelector("#reg-password");
  const confirmInput = container.querySelector("#reg-confirm");
  const termsInput = container.querySelector("#reg-terms");
  const submitBtn = container.querySelector("#reg-submit");
  const alertBox = container.querySelector("#reg-alert");

  bindPasswordStrength(pwInput, container, "reg");

  function setErr(id, input, message) {
    const el = container.querySelector(`#${id}`);
    if (el) el.textContent = message;
    if (input) {
      if (message) input.setAttribute("aria-invalid", "true");
      else input.removeAttribute("aria-invalid");
    }
  }

  function clearErrors() {
    alertBox.hidden = true;
    setErr("reg-name-err", nameInput, "");
    setErr("reg-email-err", emailInput, "");
    setErr("reg-phone-err", phoneInput, "");
    setErr("reg-password-err", pwInput, "");
    setErr("reg-confirm-err", confirmInput, "");
    setErr("reg-terms-err", termsInput, "");
  }

  function showSuccessCard(email, needsVerification) {
    const card = container.querySelector(".auth-card");
    if (!card) return;
    card.innerHTML = `
      <div class="auth-state-card">
        <div class="state-icon">${ICONS.check}</div>
        <h2>${needsVerification ? "Check your email to confirm" : "Account created successfully"}</h2>
        <p>
          ${
            needsVerification
              ? `We’ve sent a verification link to <strong>${esc(email)}</strong>. Please confirm your email address before signing in to Lead Desk.`
              : "Your Lead Desk account is ready. You can now access your secure insurance workspace."
          }
        </p>
        <a class="btn primary block" href="${needsVerification ? ROUTES.LOGIN : ROUTES.DASHBOARD}" data-route="${needsVerification ? ROUTES.LOGIN : ROUTES.DASHBOARD}">
          <span>${needsVerification ? "Go to Sign In" : "Open Dashboard"}</span>
          ${ICONS.arrowRight}
        </a>
      </div>
    `;
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    clearErrors();

    const fullName = nameInput.value.trim();
    const email = emailInput.value.trim();
    const phone = phoneInput.value.trim();
    const agencyName = agencyInput.value.trim();
    const password = pwInput.value;
    const confirmPassword = confirmInput.value;

    let valid = true;

    if (fullName.length < 2) {
      setErr("reg-name-err", nameInput, "Enter your full name.");
      valid = false;
    }
    if (!isValidEmail(email)) {
      setErr("reg-email-err", emailInput, "Enter a valid email address.");
      valid = false;
    }
    if (!isValidPhone(phone)) {
      setErr("reg-phone-err", phoneInput, "Enter a valid phone number (10–15 digits).");
      valid = false;
    }
    const strength = evaluatePasswordStrength(password);
    if (!strength.isStrongEnough) {
      setErr(
        "reg-password-err",
        pwInput,
        "Use at least 8 characters with uppercase, lowercase, and a number."
      );
      valid = false;
    }
    if (confirmPassword !== password) {
      setErr("reg-confirm-err", confirmInput, "Passwords do not match.");
      valid = false;
    }
    if (!termsInput.checked) {
      setErr(
        "reg-terms-err",
        termsInput,
        "Please agree to the Terms of Service and Privacy Policy."
      );
      valid = false;
    }

    if (!valid) {
      const firstInvalid = form.querySelector('[aria-invalid="true"]');
      if (firstInvalid) firstInvalid.focus();
      return;
    }

    if (!configStatus.configured) {
      alertBox.hidden = false;
      alertBox.className = "alert warn";
      alertBox.innerHTML = `${ICONS.alert}<span>${esc(configStatus.message)}</span>`;
      return;
    }

    setButtonLoading(submitBtn, true, idleBtnHtml, "Creating account…");
    try {
      const result = await registerWithEmail({
        fullName,
        email,
        phone,
        agencyName,
        password,
      });

      if (result.session) {
        navigate(ROUTES.DASHBOARD, { replace: true });
        return;
      }
      showSuccessCard(email, result.needsEmailVerification);
    } catch (err) {
      alertBox.hidden = false;
      alertBox.className = "alert error";
      alertBox.innerHTML = `${ICONS.alert}<span>${esc(err.message || "Unable to create account.")}</span>`;
    } finally {
      setButtonLoading(submitBtn, false, idleBtnHtml, "Creating account…");
    }
  });

  const heading = container.querySelector("h1");
  if (heading) heading.focus();
}
