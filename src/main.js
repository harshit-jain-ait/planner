import "./styles/tokens.css";
import "./styles/auth.css";
import "./styles/dashboard.css";

import { getSession, subscribeAuthChanges } from "./lib/auth.js";
import { AUTH_ROUTES, ROUTES } from "./lib/constants.js";
import { bindRouterLinks, currentPath, isRecoveryUrl, navigate } from "./lib/router.js";
import { applyTheme, getSavedTheme } from "./lib/utils.js";
import { renderDashboardView } from "./views/dashboardView.js";
import { renderForgotView } from "./views/forgotView.js";
import { renderLoginView } from "./views/loginView.js";
import { renderRegisterView } from "./views/registerView.js";
import { renderResetView } from "./views/resetView.js";

const appRoot = document.getElementById("app");
let activeSession = null;
let recoveryMode = false;
let cleanupCurrentView = null;
let renderSeq = 0;

applyTheme(getSavedTheme());
bindRouterLinks(document);

function teardownView() {
  if (typeof cleanupCurrentView === "function") {
    try {
      cleanupCurrentView();
    } catch {
      // ignore cleanup errors
    }
    cleanupCurrentView = null;
  }
}

async function renderRoute() {
  const seq = ++renderSeq;
  let path = currentPath();
  const isAuthenticated = Boolean(activeSession?.user);

  // Protect root route: send to dashboard when signed in, login otherwise
  if (path === ROUTES.ROOT) {
    path = isAuthenticated ? ROUTES.DASHBOARD : ROUTES.LOGIN;
    window.history.replaceState({}, "", path);
  }

  // Protected route guard: never allow dashboard without a real Supabase session
  if (path === ROUTES.DASHBOARD && !isAuthenticated) {
    window.history.replaceState({}, "", ROUTES.LOGIN);
    path = ROUTES.LOGIN;
  }

  // Authenticated users visiting login/register/forgot are redirected to dashboard
  if (AUTH_ROUTES.has(path) && isAuthenticated && !recoveryMode) {
    window.history.replaceState({}, "", ROUTES.DASHBOARD);
    path = ROUTES.DASHBOARD;
  }

  teardownView();

  switch (path) {
    case ROUTES.REGISTER:
      renderRegisterView(appRoot);
      break;
    case ROUTES.FORGOT:
      renderForgotView(appRoot);
      break;
    case ROUTES.RESET:
      renderResetView(appRoot, {
        hasRecoverySession: recoveryMode || isAuthenticated,
      });
      break;
    case ROUTES.DASHBOARD: {
      const cleanup = await renderDashboardView(appRoot, activeSession.user);
      if (seq === renderSeq && typeof cleanup === "function") {
        cleanupCurrentView = cleanup;
      } else if (typeof cleanup === "function") {
        cleanup();
      }
      break;
    }
    case ROUTES.LOGIN:
    default:
      renderLoginView(appRoot);
      break;
  }
}

async function bootstrap() {
  const urlIndicatesRecovery = isRecoveryUrl();

  subscribeAuthChanges((event, session) => {
    const prevUserId = activeSession?.user?.id || null;
    activeSession = session || null;
    const nextUserId = activeSession?.user?.id || null;

    if (event === "PASSWORD_RECOVERY") {
      recoveryMode = true;
      if (currentPath() !== ROUTES.RESET) {
        navigate(ROUTES.RESET, { replace: true });
        return;
      }
      renderRoute();
      return;
    }

    if (event === "SIGNED_OUT") {
      recoveryMode = false;
      if (currentPath() === ROUTES.DASHBOARD || currentPath() === ROUTES.ROOT) {
        navigate(ROUTES.LOGIN, { replace: true });
      } else {
        renderRoute();
      }
      return;
    }

    if (event === "USER_UPDATED" && recoveryMode) {
      recoveryMode = false;
      return;
    }

    // Re-render only when auth identity changes (avoid wiping dashboard UI on TOKEN_REFRESHED)
    if (event === "SIGNED_IN" && prevUserId !== nextUserId) {
      if (currentPath() === ROUTES.RESET && recoveryMode) {
        renderRoute();
      } else if (currentPath() === ROUTES.DASHBOARD) {
        renderRoute();
      } else if (currentPath() !== ROUTES.RESET) {
        navigate(ROUTES.DASHBOARD, { replace: true });
      }
    }
  });

  window.addEventListener("popstate", renderRoute);
  window.addEventListener("ld:routechange", renderRoute);

  activeSession = await getSession();
  if (urlIndicatesRecovery && activeSession) {
    recoveryMode = true;
  }

  // If landing on /reset-password with a PKCE ?code= query parameter, give
  // Supabase a moment to complete URL exchange before declaring the link invalid.
  const hasPkceCode = new URLSearchParams(window.location.search).has("code");
  if (urlIndicatesRecovery && hasPkceCode && !activeSession) {
    await new Promise((resolve) => setTimeout(resolve, 750));
    activeSession = await getSession();
    if (activeSession) recoveryMode = true;
  }

  await renderRoute();
}

bootstrap();
