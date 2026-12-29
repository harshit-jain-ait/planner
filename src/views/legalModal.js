let legalDialogEl = null;

function ensureLegalDialog() {
  if (legalDialogEl) return legalDialogEl;
  const dialog = document.createElement("dialog");
  dialog.id = "ld-legal-dialog";
  dialog.className = "ld-dialog";
  dialog.innerHTML = `
    <div class="dh">
      <h2 id="ld-legal-title">Terms of Service</h2>
      <button type="button" class="btn sm" data-close-legal aria-label="Close">Close</button>
    </div>
    <div class="db stack">
      <div class="legal-body" id="ld-legal-body"></div>
    </div>
    <div class="df">
      <button type="button" class="btn primary sm" data-close-legal>Understood</button>
    </div>
  `;
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog || e.target.closest("[data-close-legal]")) {
      dialog.close();
    }
  });
  document.body.appendChild(dialog);
  legalDialogEl = dialog;
  return dialog;
}

export function openLegalModal(type = "terms") {
  const dialog = ensureLegalDialog();
  const titleEl = dialog.querySelector("#ld-legal-title");
  const bodyEl = dialog.querySelector("#ld-legal-body");

  if (type === "privacy") {
    titleEl.textContent = "Privacy Policy";
    bodyEl.innerHTML = `
      <h3>Data Protection &amp; Isolation</h3>
      <p>Lead Desk stores your account profile and insurance prospect records in Supabase PostgreSQL protected by Row Level Security (RLS). Every record is scoped strictly to your authenticated user ID so other users cannot view, modify, or delete your leads.</p>
      <h3>Authentication Security</h3>
      <p>Passwords are processed exclusively by Supabase Auth using industry-standard hashing. Lead Desk never stores plain-text passwords or exposes privileged service-role keys in the browser.</p>
      <h3>Browser Local Data</h3>
      <p>If you previously stored leads in this browser under <code>leaddesk:v1</code>, Lead Desk will never delete or transfer them without your explicit confirmation.</p>
      <h3>Exports &amp; Device Handling</h3>
      <p>When you export leads to Excel or PDF, files are generated locally in your browser. Please store exported prospect lists securely in accordance with applicable insurance privacy regulations.</p>
    `;
  } else {
    titleEl.textContent = "Terms of Service";
    bodyEl.innerHTML = `
      <h3>Authorised Use</h3>
      <p>Lead Desk is provided to help insurance advisors and agencies organise prospects, follow-up schedules, and policy pipeline records. You are responsible for maintaining accurate prospect records and ensuring you have permission to contact leads stored in your account.</p>
      <h3>Account Security</h3>
      <p>Use a strong, unique password and keep your login credentials confidential. If you suspect unauthorised access, reset your password immediately from the sign-in screen.</p>
      <h3>Data Responsibility</h3>
      <p>You retain full ownership of the leads and notes stored in your workspace. We recommend exporting periodic Excel backups for your own business continuity records.</p>
      <h3>Service Availability</h3>
      <p>Authentication and cloud persistence depend on your configured Supabase project availability and network connectivity.</p>
    `;
  }

  dialog.showModal();
}
