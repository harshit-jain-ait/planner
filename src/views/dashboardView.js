import { fetchUserProfile, signOut } from "../lib/auth.js";
import {
  PRODUCTS,
  ROUTES,
  SOURCES,
  STATUSES,
  STATUS_COLORS,
} from "../lib/constants.js";
import { exportLeadsExcel, exportLeadsPdf } from "../lib/exports.js";
import {
  createLead,
  deleteLead,
  listLeads,
  updateLead,
  updateLeadStatus,
} from "../lib/leads.js";
import { inspectLegacyLeads } from "../lib/migration.js";
import { navigate } from "../lib/router.js";
import {
  createOptionsHtml,
  digitsOnly,
  esc,
  fmtDate,
  formatFriendlyToday,
  initials,
  inr,
  toast,
  todayIso,
  validateLead,
  whatsappNumber,
} from "../lib/utils.js";
import { setButtonLoading } from "./authLayout.js";
import { ICONS } from "./icons.js";
import { openMigrationModal } from "./migrationModal.js";
import { openSettingsModal } from "./settingsModal.js";

export async function renderDashboardView(container, user) {
  let profile = {
    id: user.id,
    fullName: user.user_metadata?.full_name || "",
    email: user.email || "",
    phone: user.user_metadata?.phone || "",
    agencyName: user.user_metadata?.agency_name || "",
  };
  let leads = [];
  let stage = "All";
  let editId = null;
  let delId = null;
  let isLoading = true;
  let loadError = "";
  let migrationReport = null;
  let autoPromptedMigration = false;
  let disposed = false;

  const displayName = () => profile.fullName || profile.email || "Advisor";

  container.innerHTML = `
    <div class="dash-shell">
      <header class="dash-topbar">
        <div class="dash-topbar-inner">
          <div class="dash-brand">
            <span class="brand-badge sm">${ICONS.shieldLogo}</span>
            <div class="dash-brand-text">
              <h1 tabindex="-1">Lead Desk</h1>
              <p id="ld-today">${esc(formatFriendlyToday())}</p>
            </div>
          </div>

          <div class="dash-top-actions">
            <button class="btn primary fab" id="ld-add-btn" type="button">+ Add lead</button>

            <div class="user-menu-wrap" id="ld-user-menu-wrap">
              <button
                type="button"
                class="user-btn"
                id="ld-user-btn"
                aria-haspopup="menu"
                aria-expanded="false"
                aria-controls="ld-user-dropdown"
              >
                <span class="user-avatar" id="ld-user-avatar">${esc(initials(displayName()))}</span>
                <span class="user-btn-meta">
                  <span class="user-btn-name" id="ld-user-name">${esc(displayName())}</span>
                  <span class="user-btn-sub" id="ld-user-sub">${esc(profile.agencyName || profile.email)}</span>
                </span>
                ${ICONS.chevronDown}
              </button>

              <div class="user-dropdown" id="ld-user-dropdown" role="menu" hidden>
                <div class="user-dropdown-head">
                  <strong id="ld-dd-name">${esc(displayName())}</strong>
                  <span id="ld-dd-email">${esc(profile.email)}</span>
                </div>
                <button type="button" class="user-dropdown-item" role="menuitem" id="ld-menu-settings">
                  ${ICONS.settings}
                  <span>Account settings</span>
                </button>
                <div class="user-dropdown-sep"></div>
                <button type="button" class="user-dropdown-item danger" role="menuitem" id="ld-menu-logout">
                  ${ICONS.logout}
                  <span>Log out</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </header>

      <main class="dash-wrap">
        <div id="ld-migration-slot"></div>
        <div id="ld-error-slot"></div>

        <section class="stats" aria-label="Summary">
          <div class="stat"><b id="sTotal">0</b><span>Total leads</span></div>
          <div class="stat due"><b id="sDue">0</b><span>Follow-ups due</span></div>
          <div class="stat won"><b id="sWon">₹0</b><span>Won premium / yr</span></div>
        </section>

        <div class="pipe" id="pipe" aria-hidden="true"></div>
        <div class="chips" id="chips" role="group" aria-label="Filter by stage"></div>

        <div class="bar">
          <div class="row">
            <input
              id="q"
              type="search"
              placeholder="Search name, phone, city or notes"
              aria-label="Search leads"
            />
            <select id="fp" aria-label="Filter by product">${createOptionsHtml(PRODUCTS, "All products")}</select>
          </div>
          <div class="ex">
            <button class="btn" type="button" id="xl">Excel</button>
            <button class="btn" type="button" id="pdf">PDF</button>
          </div>
        </div>

        <div class="grid" id="list"></div>
      </main>
    </div>

    <dialog id="dlg" class="ld-dialog">
      <form id="lead-form" novalidate>
        <div class="dh">
          <h2 id="dt">Add lead</h2>
          <button class="btn sm" type="button" id="cx" aria-label="Close">Close</button>
        </div>
        <div class="db">
          <label class="full">
            Full name
            <input name="name" autocomplete="off" required />
            <span class="err" data-e="name"></span>
          </label>
          <label>
            Phone
            <input name="phone" type="tel" inputmode="tel" required />
            <span class="err" data-e="phone"></span>
          </label>
          <label>
            Email
            <input name="email" type="email" inputmode="email" />
            <span class="err" data-e="email"></span>
          </label>
          <label>
            City
            <input name="city" />
          </label>
          <label>
            Product interest
            <select name="product">${createOptionsHtml(PRODUCTS)}</select>
          </label>
          <label>
            Lead source
            <select name="source">${createOptionsHtml(SOURCES)}</select>
          </label>
          <label>
            Stage
            <select name="status">${createOptionsHtml(STATUSES)}</select>
          </label>
          <label>
            Budget (₹ per year)
            <input name="budget" type="number" inputmode="numeric" min="0" step="any" />
            <span class="err" data-e="budget"></span>
          </label>
          <label>
            Next follow-up
            <input name="followup" type="date" />
            <span class="err" data-e="followup"></span>
          </label>
          <label class="full">
            Notes
            <textarea name="notes" placeholder="Family details, existing policies, best time to call"></textarea>
          </label>
          <div class="full alert error" id="lead-form-err" role="alert" hidden></div>
        </div>
        <div class="df">
          <button class="btn" type="button" id="cx2">Cancel</button>
          <button class="btn primary" type="submit" id="lead-save-btn">Save lead</button>
        </div>
      </form>
    </dialog>

    <dialog id="cd" class="ld-dialog">
      <div class="dh"><h2>Delete this lead?</h2></div>
      <div class="db stack">
        <p id="cdt" style="margin:0;color:var(--ink-soft);"></p>
      </div>
      <div class="df">
        <button class="btn" type="button" id="cdn">Keep lead</button>
        <button class="btn danger" type="button" id="cdy">Delete lead</button>
      </div>
    </dialog>
  `;

  const $ = (sel) => container.querySelector(sel);
  const dlg = $("#dlg");
  const cd = $("#cd");
  const form = $("#lead-form");
  const saveBtn = $("#lead-save-btn");
  const formErr = $("#lead-form-err");
  const userBtn = $("#ld-user-btn");
  const userDropdown = $("#ld-user-dropdown");
  const searchInput = $("#q");
  const productSelect = $("#fp");

  function syncHeaderProfile() {
    const name = displayName();
    $("#ld-user-avatar").textContent = initials(name);
    $("#ld-user-name").textContent = name;
    $("#ld-user-sub").textContent = profile.agencyName || profile.email;
    $("#ld-dd-name").textContent = name;
    $("#ld-dd-email").textContent = profile.email;
  }

  function closeUserMenu() {
    userDropdown.hidden = true;
    userBtn.setAttribute("aria-expanded", "false");
  }

  function toggleUserMenu() {
    const nextOpen = userDropdown.hidden;
    userDropdown.hidden = !nextOpen;
    userBtn.setAttribute("aria-expanded", String(nextOpen));
  }

  function filteredLeads() {
    const q = searchInput.value.trim().toLowerCase();
    const fp = productSelect.value;
    return leads
      .filter((l) => {
        if (stage !== "All" && l.status !== stage) return false;
        if (fp && l.product !== fp) return false;
        if (
          q &&
          [l.name, l.phone, l.city, l.notes, l.email]
            .join(" ")
            .toLowerCase()
            .indexOf(q) < 0
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const x = a.followup || "9999-99-99";
        const y = b.followup || "9999-99-99";
        return x < y ? -1 : x > y ? 1 : (b.created || 0) - (a.created || 0);
      });
  }

  function renderMigrationBanner() {
    const slot = $("#ld-migration-slot");
    if (!slot) return;
    if (
      !migrationReport ||
      !migrationReport.available ||
      migrationReport.pendingCount <= 0 ||
      migrationReport.blockedByOtherUser
    ) {
      slot.innerHTML = "";
      return;
    }

    slot.innerHTML = `
      <div class="migration-banner" role="region" aria-label="Local lead import">
        <div class="migration-banner-copy">
          ${ICONS.upload}
          <div>
            <strong>${migrationReport.pendingCount} existing browser lead${migrationReport.pendingCount === 1 ? "" : "s"} found</strong>
            <span>Import your previous <code>leaddesk:v1</code> leads safely into this account without duplicates. Nothing is deleted automatically.</span>
          </div>
        </div>
        <div class="migration-banner-actions">
          <button type="button" class="btn primary sm" id="ld-mig-review-btn">Review &amp; Import</button>
        </div>
      </div>
    `;

    slot.querySelector("#ld-mig-review-btn")?.addEventListener("click", launchMigrationModal);
  }

  function renderErrorBanner() {
    const slot = $("#ld-error-slot");
    if (!slot) return;
    if (!loadError) {
      slot.innerHTML = "";
      return;
    }
    slot.innerHTML = `
      <div class="alert error" role="alert" style="margin-bottom:16px;align-items:center;justify-content:space-between;flex-wrap:wrap;">
        <div style="display:flex;gap:10px;align-items:flex-start;">
          ${ICONS.alert}
          <span>${esc(loadError)}</span>
        </div>
        <button type="button" class="btn sm" id="ld-retry-btn">Retry</button>
      </div>
    `;
    slot.querySelector("#ld-retry-btn")?.addEventListener("click", loadData);
  }

  function renderDashboard() {
    const t = todayIso();
    let due = 0;
    let won = 0;
    const counts = Object.fromEntries(STATUSES.map((s) => [s, 0]));

    leads.forEach((l) => {
      counts[l.status] = (counts[l.status] || 0) + 1;
      if (l.followup && l.followup <= t && l.status !== "Won" && l.status !== "Lost") {
        due += 1;
      }
      if (l.status === "Won") {
        won += Number(l.budget) || 0;
      }
    });

    $("#sTotal").textContent = String(leads.length);
    $("#sDue").textContent = String(due);
    $("#sWon").textContent = inr(won);

    $("#pipe").innerHTML = leads.length
      ? STATUSES.map(
          (s) =>
            `<i style="width:${(counts[s] / leads.length) * 100}%;background:${STATUS_COLORS[s]}" title="${esc(s)}: ${counts[s]}"></i>`
        ).join("")
      : "";

    $("#chips").innerHTML = ["All"]
      .concat(STATUSES)
      .map((s) => {
        const n = s === "All" ? leads.length : counts[s];
        const dot =
          s === "All"
            ? ""
            : `<span class="dot" style="background:${STATUS_COLORS[s]}"></span>`;
        return `<button type="button" class="chip" data-stage="${esc(s)}" aria-pressed="${stage === s}">${dot}${esc(s)} ${n}</button>`;
      })
      .join("");

    const listEl = $("#list");
    if (isLoading) {
      listEl.innerHTML = Array.from({ length: 3 })
        .map(
          () => `
            <div class="skeleton-card" aria-hidden="true">
              <div class="skeleton-line w-60"></div>
              <div class="skeleton-line w-80"></div>
              <div class="skeleton-line w-40"></div>
            </div>`
        )
        .join("");
      return;
    }

    const filtered = filteredLeads();
    if (!filtered.length) {
      const hasAny = leads.length > 0;
      listEl.innerHTML = `
        <div class="empty">
          <b>${hasAny ? "No leads match your filters" : "No leads yet"}</b>
          <p>${
            hasAny
              ? "Try clearing your search or selecting a different stage or product."
              : "Click Add lead to save your first insurance prospect securely in your cloud workspace."
          }</p>
          ${
            hasAny
              ? `<button type="button" class="btn sm" id="ld-reset-filters">Clear filters</button>`
              : `<button type="button" class="btn primary sm" id="ld-empty-add">+ Add your first lead</button>`
          }
        </div>
      `;
      listEl.querySelector("#ld-reset-filters")?.addEventListener("click", () => {
        stage = "All";
        searchInput.value = "";
        productSelect.value = "";
        renderDashboard();
      });
      listEl.querySelector("#ld-empty-add")?.addEventListener("click", () => openForm());
      return;
    }

    listEl.innerHTML = filtered
      .map((l) => {
        let fu = "";
        if (l.followup) {
          const cls = l.followup < t ? "late" : l.followup === t ? "today" : "";
          const prefix =
            cls === "late"
              ? "Overdue: "
              : cls === "today"
                ? "Today: "
                : "Follow up: ";
          fu = `<div class="fu ${cls}">${prefix}${esc(fmtDate(l.followup))}</div>`;
        }
        const ph = digitsOnly(l.phone);
        const wa = whatsappNumber(l.phone);
        const stageOptions = STATUSES.map(
          (s) =>
            `<option value="${esc(s)}"${s === l.status ? " selected" : ""}>${esc(s)}</option>`
        ).join("");

        return `
          <article class="card" style="--sc:${STATUS_COLORS[l.status] || "#64748B"}">
            <div class="top">
              <h3>${esc(l.name)}</h3>
              <select class="q" data-id="${esc(l.id)}" aria-label="Stage for ${esc(l.name)}">${stageOptions}</select>
            </div>
            <div class="meta">
              <span><b>${esc(l.product)}</b></span>
              ${l.city ? `<span>${esc(l.city)}</span>` : ""}
              ${l.budget ? `<span>${esc(inr(l.budget))}/yr</span>` : ""}
              ${l.source ? `<span>${esc(l.source)}</span>` : ""}
            </div>
            <div class="meta">
              <span>${esc(l.phone)}</span>
              ${l.email ? `<span>${esc(l.email)}</span>` : ""}
            </div>
            ${fu}
            ${l.notes ? `<p class="note">${esc(l.notes)}</p>` : ""}
            <div class="acts">
              <a href="tel:${esc(ph)}">Call</a>
              <a href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener noreferrer">WhatsApp</a>
              <button type="button" data-act="edit" data-id="${esc(l.id)}">Edit</button>
              <button type="button" class="del-btn" data-act="del" data-id="${esc(l.id)}">Delete</button>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function clearFormErrors() {
    formErr.hidden = true;
    form.querySelectorAll(".err").forEach((el) => {
      el.textContent = "";
    });
  }

  function openForm(id = null) {
    editId = id;
    const lead = id ? leads.find((x) => x.id === id) : null;
    form.reset();
    clearFormErrors();
    $("#dt").textContent = lead ? "Edit lead" : "Add lead";
    const defaults = lead || {
      status: "New",
      product: PRODUCTS[0],
      source: SOURCES[0],
      budget: "",
    };
    [
      "name",
      "phone",
      "email",
      "city",
      "product",
      "source",
      "status",
      "budget",
      "followup",
      "notes",
    ].forEach((k) => {
      const val = defaults[k];
      if (k === "budget" && (!val || Number(val) === 0) && !lead) {
        form.elements[k].value = "";
      } else {
        form.elements[k].value = val == null ? "" : String(val);
      }
    });
    dlg.showModal();
  }

  function closeForm() {
    dlg.close();
  }

  function launchMigrationModal() {
    migrationReport = inspectLegacyLeads(user.id, leads);
    if (!migrationReport.available || migrationReport.blockedByOtherUser) return;

    openMigrationModal({
      user,
      report: migrationReport,
      onImported: async () => {
        await loadData({ skipAutoPrompt: true });
      },
      onCleared: () => {
        migrationReport = inspectLegacyLeads(user.id, leads);
        renderMigrationBanner();
      },
      onDismissed: () => {
        migrationReport = inspectLegacyLeads(user.id, leads);
        renderMigrationBanner();
      },
    });
  }

  async function handleLogout() {
    closeUserMenu();
    try {
      await signOut();
      toast("Signed out securely.");
      navigate(ROUTES.LOGIN, { replace: true });
    } catch (err) {
      toast(err.message || "Could not sign out.", "error");
    }
  }

  async function loadData({ skipAutoPrompt = false } = {}) {
    isLoading = true;
    loadError = "";
    renderErrorBanner();
    renderDashboard();

    try {
      const [fetchedLeads, fetchedProfile] = await Promise.all([
        listLeads(user.id),
        fetchUserProfile(user),
      ]);
      if (disposed) return;

      leads = fetchedLeads;
      if (fetchedProfile) {
        profile = fetchedProfile;
        syncHeaderProfile();
      }
      isLoading = false;
      migrationReport = inspectLegacyLeads(user.id, leads);
      renderMigrationBanner();
      renderDashboard();

      // Prompt once automatically on first sign-in if unmigrated local leads exist
      if (
        !skipAutoPrompt &&
        !autoPromptedMigration &&
        migrationReport.available &&
        migrationReport.pendingCount > 0 &&
        !migrationReport.dismissed &&
        !migrationReport.blockedByOtherUser
      ) {
        autoPromptedMigration = true;
        launchMigrationModal();
      }
    } catch (err) {
      if (disposed) return;
      isLoading = false;
      loadError = err.message || "Unable to load your leads right now.";
      renderErrorBanner();
      renderDashboard();
    }
  }

  // Event bindings
  userBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    toggleUserMenu();
  });

  const onDocClick = (e) => {
    if (!e.target.closest("#ld-user-menu-wrap")) {
      closeUserMenu();
    }
  };
  const onDocKeydown = (e) => {
    if (e.key === "Escape") closeUserMenu();
  };
  document.addEventListener("click", onDocClick);
  document.addEventListener("keydown", onDocKeydown);

  $("#ld-menu-settings").addEventListener("click", () => {
    closeUserMenu();
    migrationReport = inspectLegacyLeads(user.id, leads);
    openSettingsModal({
      user,
      profile,
      canImportLocal: Boolean(
        migrationReport.available &&
          migrationReport.pendingCount > 0 &&
          !migrationReport.blockedByOtherUser
      ),
      pendingLocalCount: migrationReport.pendingCount || 0,
      onProfileUpdated: (updated) => {
        profile = updated;
        syncHeaderProfile();
      },
      onExportBackup: () => exportLeadsExcel(leads, "leaddesk-backup"),
      onOpenMigration: launchMigrationModal,
      onSignOut: handleLogout,
    });
  });

  $("#ld-menu-logout").addEventListener("click", handleLogout);
  $("#ld-add-btn").addEventListener("click", () => openForm());
  $("#cx").addEventListener("click", closeForm);
  $("#cx2").addEventListener("click", closeForm);
  dlg.addEventListener("click", (e) => {
    if (e.target === dlg) closeForm();
  });
  cd.addEventListener("click", (e) => {
    if (e.target === cd) cd.close();
  });

  searchInput.addEventListener("input", renderDashboard);
  productSelect.addEventListener("change", renderDashboard);

  $("#xl").addEventListener("click", () => exportLeadsExcel(filteredLeads()));
  $("#pdf").addEventListener("click", () => exportLeadsPdf(filteredLeads(), stage));

  container.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-stage]");
    if (chip) {
      stage = chip.getAttribute("data-stage");
      renderDashboard();
      return;
    }

    const actionBtn = e.target.closest("[data-act]");
    if (!actionBtn) return;
    const id = actionBtn.getAttribute("data-id");
    const action = actionBtn.getAttribute("data-act");

    if (action === "edit") {
      openForm(id);
    } else if (action === "del") {
      delId = id;
      const target = leads.find((x) => x.id === id);
      if (!target) return;
      $("#cdt").textContent = `${target.name} will be permanently deleted from your account. Export to Excel first if you need a copy.`;
      cd.showModal();
    }
  });

  // Inline quick stage update
  container.addEventListener("change", async (e) => {
    if (!e.target.classList.contains("q")) return;
    const selectEl = e.target;
    const id = selectEl.getAttribute("data-id");
    const nextStage = selectEl.value;
    const target = leads.find((x) => x.id === id);
    if (!target || target.status === nextStage) return;

    const prevStage = target.status;
    target.status = nextStage;
    selectEl.disabled = true;
    renderDashboard();

    try {
      const updated = await updateLeadStatus(user.id, id, nextStage);
      leads = leads.map((l) => (l.id === id ? updated : l));
      renderDashboard();
      toast("Stage updated.", "success");
    } catch (err) {
      leads = leads.map((l) => (l.id === id ? { ...l, status: prevStage } : l));
      renderDashboard();
      toast(err.message || "Could not update stage.", "error");
    }
  });

  // Save add/edit lead
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clearFormErrors();

    const raw = {};
    [
      "name",
      "phone",
      "email",
      "city",
      "product",
      "source",
      "status",
      "budget",
      "followup",
      "notes",
    ].forEach((k) => {
      raw[k] = form.elements[k].value;
    });

    const validation = validateLead(raw);
    if (!validation.valid) {
      Object.entries(validation.errors).forEach(([field, msg]) => {
        const errEl = form.querySelector(`[data-e="${field}"]`);
        if (errEl) errEl.textContent = msg;
      });
      return;
    }

    setButtonLoading(saveBtn, true, "Save lead", "Saving…");
    try {
      if (editId) {
        const updated = await updateLead(user.id, editId, validation.data);
        leads = leads.map((l) => (l.id === editId ? updated : l));
        toast("Lead updated.", "success");
      } else {
        const created = await createLead(user.id, validation.data);
        leads.push(created);
        toast("Lead saved.", "success");
      }
      closeForm();
      renderDashboard();
    } catch (err) {
      formErr.hidden = false;
      formErr.innerHTML = `${ICONS.alert}<span>${esc(err.message || "Unable to save lead.")}</span>`;
    } finally {
      setButtonLoading(saveBtn, false, "Save lead", "Saving…");
    }
  });

  // Confirm delete
  $("#cdn").addEventListener("click", () => cd.close());
  $("#cdy").addEventListener("click", async () => {
    const deleteBtn = $("#cdy");
    if (!delId) return;
    setButtonLoading(deleteBtn, true, "Delete lead", "Deleting…");
    try {
      await deleteLead(user.id, delId);
      leads = leads.filter((l) => l.id !== delId);
      delId = null;
      cd.close();
      renderDashboard();
      toast("Lead deleted.", "success");
    } catch (err) {
      toast(err.message || "Could not delete lead.", "error");
    } finally {
      setButtonLoading(deleteBtn, false, "Delete lead", "Deleting…");
    }
  });

  await loadData();

  return () => {
    disposed = true;
    document.removeEventListener("click", onDocClick);
    document.removeEventListener("keydown", onDocKeydown);
  };
}
