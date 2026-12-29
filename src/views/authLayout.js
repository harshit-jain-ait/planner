import { ICONS } from "./icons.js";
import { openLegalModal } from "./legalModal.js";
import { configStatus } from "../lib/config.js";
import { esc } from "../lib/utils.js";

export function renderAuthShell({ wide = false, contentHtml = "" }) {
  const configBanner = !configStatus.configured
    ? `<div class="alert warn" role="alert" style="margin-bottom:18px;">
         ${ICONS.alert}
         <div><strong>Setup required:</strong> ${esc(configStatus.message)}</div>
       </div>`
    : "";

  return `
    <div class="auth-shell">
      <aside class="auth-brand" aria-label="Lead Desk overview">
        <div class="auth-brand-inner">
          <div class="brand-mark">
            <span class="brand-badge">${ICONS.shieldLogo}</span>
            <span>
              <span class="brand-name">Lead Desk</span>
              <span class="brand-sub">Insurance CRM Portal</span>
            </span>
          </div>

          <h2 class="auth-brand-title">
            Your Insurance Business,
            <span class="accent">Organised.</span>
          </h2>

          <p class="auth-brand-copy">
            Manage prospects, track follow-ups and grow your insurance business from one secure workspace.
          </p>

          <ol class="benefit-list">
            <li class="benefit-item">
              <span class="benefit-num">1</span>
              <span>Secure lead management</span>
            </li>
            <li class="benefit-item">
              <span class="benefit-num">2</span>
              <span>Smarter follow-up tracking</span>
            </li>
            <li class="benefit-item">
              <span class="benefit-num">3</span>
              <span>Complete sales pipeline visibility</span>
            </li>
          </ol>

          ${ICONS.insuranceIllustration}
        </div>

        <div class="auth-brand-foot">
          ${ICONS.lockSmall}
          <span>Protected by Supabase Auth &amp; PostgreSQL Row Level Security</span>
        </div>
      </aside>

      <main class="auth-main">
        <div class="auth-main-body">
          <div class="auth-card ${wide ? "wide" : ""}">
            ${configBanner}
            ${contentHtml}
          </div>
        </div>

        <footer class="auth-footer">
          <div class="auth-footer-links">
            <button type="button" data-legal="terms">Terms of Service</button>
            <span aria-hidden="true">·</span>
            <button type="button" data-legal="privacy">Privacy Policy</button>
          </div>
          <p>© ${new Date().getFullYear()} Lead Desk. All rights reserved.</p>
        </footer>
      </main>
    </div>
  `;
}

export function bindAuthShellEvents(container) {
  container.querySelectorAll("[data-legal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      openLegalModal(btn.getAttribute("data-legal"));
    });
  });

  container.querySelectorAll(".pw-toggle").forEach((toggleBtn) => {
    toggleBtn.addEventListener("click", () => {
      const targetId = toggleBtn.getAttribute("aria-controls");
      const input = targetId ? container.querySelector(`#${targetId}`) : null;
      if (!input) return;
      const showing = input.type === "text";
      input.type = showing ? "password" : "text";
      toggleBtn.setAttribute("aria-pressed", String(!showing));
      toggleBtn.setAttribute(
        "aria-label",
        showing ? "Show password" : "Hide password"
      );
      toggleBtn.innerHTML = showing ? ICONS.eye : ICONS.eyeOff;
    });
  });
}

export function setButtonLoading(btn, loading, idleHtml, loadingText) {
  if (!btn) return;
  btn.disabled = loading;
  if (loading) {
    btn.innerHTML = `<span class="ld-spinner sm" aria-hidden="true"></span><span>${esc(loadingText)}</span>`;
  } else {
    btn.innerHTML = idleHtml;
  }
}
