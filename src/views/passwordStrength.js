import { evaluatePasswordStrength } from "../lib/utils.js";

export function renderPasswordStrengthHtml(idPrefix = "pw") {
  return `
    <div class="pw-strength" id="${idPrefix}-strength" data-tone="idle" aria-live="polite">
      <div class="pw-bars" aria-hidden="true">
        <span class="pw-bar"></span>
        <span class="pw-bar"></span>
        <span class="pw-bar"></span>
        <span class="pw-bar"></span>
      </div>
      <div class="pw-meta">
        <span>Password strength</span>
        <span class="pw-label" id="${idPrefix}-strength-label">Enter a password</span>
      </div>
      <ul class="pw-criteria" id="${idPrefix}-criteria">
        <li data-crit="length">8+ chars</li>
        <li data-crit="upper">Uppercase</li>
        <li data-crit="lower">Lowercase</li>
        <li data-crit="number">Number</li>
        <li data-crit="symbol">Symbol (recommended)</li>
      </ul>
    </div>
  `;
}

export function bindPasswordStrength(inputEl, container, idPrefix = "pw") {
  const wrap = container.querySelector(`#${idPrefix}-strength`);
  const label = container.querySelector(`#${idPrefix}-strength-label`);
  const bars = wrap ? Array.from(wrap.querySelectorAll(".pw-bar")) : [];
  const criteriaEls = wrap
    ? Object.fromEntries(
        Array.from(wrap.querySelectorAll("[data-crit]")).map((el) => [
          el.getAttribute("data-crit"),
          el,
        ])
      )
    : {};

  function update() {
    if (!wrap || !label) return;
    const result = evaluatePasswordStrength(inputEl.value);
    wrap.dataset.tone = result.tone;
    label.textContent = result.label;
    bars.forEach((bar, idx) => {
      bar.classList.toggle("on", idx < result.score);
    });
    Object.entries(result.checks).forEach(([key, met]) => {
      const el = criteriaEls[key];
      if (el) el.classList.toggle("met", met);
    });
  }

  inputEl.addEventListener("input", update);
  update();
}
