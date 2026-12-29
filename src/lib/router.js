import { ROUTES } from "./constants.js";

const KNOWN_ROUTES = new Set(Object.values(ROUTES));

export function currentPath() {
  const path = window.location.pathname.replace(/\/+$/, "") || "/";
  return KNOWN_ROUTES.has(path) ? path : ROUTES.ROOT;
}

export function navigate(path, { replace = false } = {}) {
  const target = KNOWN_ROUTES.has(path) ? path : ROUTES.LOGIN;
  if (window.location.pathname === target) return;
  if (replace) {
    window.history.replaceState({}, "", target);
  } else {
    window.history.pushState({}, "", target);
  }
  window.dispatchEvent(new CustomEvent("ld:routechange", { detail: { path: target } }));
}

export function bindRouterLinks(root = document) {
  root.addEventListener("click", (event) => {
    const link = event.target.closest("a[data-route]");
    if (!link) return;
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const target = link.getAttribute("data-route");
    if (target) navigate(target);
  });
}

export function isRecoveryUrl() {
  const hash = window.location.hash || "";
  const search = window.location.search || "";
  return (
    hash.includes("type=recovery") ||
    search.includes("type=recovery") ||
    window.location.pathname.replace(/\/+$/, "") === ROUTES.RESET
  );
}
