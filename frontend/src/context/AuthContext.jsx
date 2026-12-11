import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { login as apiLogin, fetchMe } from "../api/client.js";
import { setDisplayOffset } from "../utils.js";

const AuthContext = createContext(null);
const IDLE_TIMEOUT_MS = 10 * 60 * 1000;
const LAST_ACTIVITY_KEY = "um_last_activity";

export function AuthProvider({ children }) {
  const [token, setToken] = useState(() => localStorage.getItem("um_token"));
  const [adminId, setAdminId] = useState(null);
  const [username, setUsername] = useState(null);
  // This account's own linked Telegram id (models.AdminUser.telegram_id),
  // for Settings.jsx's self-service "change-telegram-id" field - see
  // routers/auth.py's change_telegram_id.
  const [telegramId, setTelegramId] = useState(null);
  const [isSuperadmin, setIsSuperadmin] = useState(false);
  // 3-tier hierarchy role ("superadmin" | "admin" | "seller" - see backend
  // services/hierarchy.py). A level-2 "admin" gets the exact same full
  // menu access as a superadmin (just scoped to their own tree server-side) -
  // only a level-3 "seller" is ever actually gated by `permissions` below.
  const [role, setRole] = useState("seller");
  const [permissions, setPermissions] = useState([]);
  // What is actually deployed - see backend services/version.py. Held
  // here rather than fetched separately because /me already carries it.
  const [build, setBuild] = useState({ version: null, commit: null });
  // This account's own wholesale credit. Needed by the Accounting page,
  // because giving credit to a Seller now deducts it from the giver - a
  // page offering that has to show what is left rather than let the first
  // sign of the limit be a refusal.
  const [wallet, setWallet] = useState({ balance: 0, credit_limit: 0, volume_balance_gb: 0 });
  // True = this account still uses the password published in the repo.
  const [passwordIsDefault, setPasswordIsDefault] = useState(false);
  const [hasOwnBot, setHasOwnBot] = useState(false);
  const [loading, setLoading] = useState(true);
  // Licence status from /me's own `license` block (backend routers/auth.py's
  // _license_block) - null until the first /me response arrives. A fresh
  // login is already refused while locked (see auth.py's login()), so
  // `locked` becoming true here only ever happens to a session that was
  // ALREADY open when the panel got locked - that is exactly the case
  // LicenseLockOverlay.jsx exists to catch, which is why /me is re-polled
  // periodically below instead of only ever being fetched once at login.
  const [license, setLicense] = useState(null);

  const logout = useCallback(() => {
    localStorage.removeItem("um_token");
    localStorage.removeItem(LAST_ACTIVITY_KEY);
    setToken(null);
    setAdminId(null);
    setUsername(null);
    setTelegramId(null);
    setIsSuperadmin(false);
    setRole("seller");
    setPermissions([]);
    setHasOwnBot(false);
    setLicense(null);
  }, []);

  const applyMe = (data) => {
    // Every date in the UI is rendered through utils.js's formatters, which
    // read this module-level offset. Setting it here means it is in place
    // before any page mounts, so nothing ever renders with the wrong clock
    // and then corrects itself.
    setDisplayOffset(data.display_utc_offset_minutes);
    setAdminId(data.id ?? null);
    setUsername(data.username);
    setTelegramId(data.telegram_id ?? null);
    setIsSuperadmin(!!data.is_superadmin);
    setRole(data.role || (data.is_superadmin ? "superadmin" : "seller"));
    setPermissions(data.permissions || []);
    setBuild({ version: data.app_version || null, commit: data.app_commit || null });
    setPasswordIsDefault(!!data.password_is_default);
    setHasOwnBot(!!data.has_own_bot);
    setLicense(data.license || null);
    setWallet({
      balance: data.balance || 0,
      credit_limit: data.credit_limit || 0,
      volume_balance_gb: data.volume_balance_gb || 0,
      wholesale_price_per_gb: data.wholesale_price_per_gb || 0,
    });
  };

  useEffect(() => {
    if (!token) {
      setLoading(false);
      return;
    }
    fetchMe()
      .then((res) => applyMe(res.data))
      .catch(() => {
        logout();
      })
      .finally(() => setLoading(false));
  }, [token, logout]);

  // Idle timeout is shared across tabs: activity in any open panel tab
  // keeps the current browser session alive, while an expired session logs
  // every tab out. Background API polling deliberately does not count as
  // user activity.
  useEffect(() => {
    if (!token) return;

    const readLastActivity = () => {
      const value = Number(localStorage.getItem(LAST_ACTIVITY_KEY));
      return Number.isFinite(value) && value > 0 ? value : null;
    };
    if (readLastActivity() === null) {
      localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
    }

    let lastWriteAt = 0;
    const checkIdle = () => {
      // Another tab may have replaced the token after a fresh login or
      // account change. Follow that browser-wide session instead of deleting
      // the newer token; only a missing token means the session was logged out.
      const currentToken = localStorage.getItem("um_token");
      if (!currentToken) {
        logout();
        return true;
      }
      if (currentToken !== token) {
        setToken(currentToken);
        return true;
      }
      const lastActivity = readLastActivity();
      if (lastActivity === null || Date.now() - lastActivity >= IDLE_TIMEOUT_MS) {
        logout();
        return true;
      }
      return false;
    };
    if (checkIdle()) return;

    const recordActivity = () => {
      if (checkIdle()) return;
      const now = Date.now();
      if (now - lastWriteAt >= 5000) {
        localStorage.setItem(LAST_ACTIVITY_KEY, String(now));
        lastWriteAt = now;
      }
    };
    const onVisibilityChange = () => {
      if (!document.hidden) recordActivity();
    };
    const activityEvents = ["pointerdown", "pointermove", "keydown", "input", "touchstart", "wheel", "scroll"];
    for (const eventName of activityEvents) {
      window.addEventListener(eventName, recordActivity, { passive: true });
    }
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("storage", checkIdle);
    const timer = window.setInterval(checkIdle, 5000);

    return () => {
      for (const eventName of activityEvents) {
        window.removeEventListener(eventName, recordActivity);
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("storage", checkIdle);
      window.clearInterval(timer);
    };
  }, [token, logout]);

  // Re-poll /me periodically so a licence lock applied WHILE this tab is
  // open is actually noticed - without this, an admin who logged in before
  // the panel got locked would keep working normally until their next
  // manual page reload, which defeats the point of a lock. 5 minutes: fast
  // enough that "the vendor just revoked/expired this" is caught promptly,
  // far too infrequent to be a meaningful load on its own. Best-effort -
  // a failed poll (network blip) just tries again next tick, same as the
  // panel's own backend heartbeat_job.
  useEffect(() => {
    if (!token) return;
    const id = setInterval(() => {
      fetchMe().then((res) => applyMe(res.data)).catch(() => {});
    }, 5 * 60 * 1000);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const login = async (u, p) => {
    const res = await apiLogin(u, p);
    localStorage.setItem(LAST_ACTIVITY_KEY, String(Date.now()));
    localStorage.setItem("um_token", res.data.access_token);
    setToken(res.data.access_token);
    const me = await fetchMe();
    applyMe(me.data);
  };

  // A level-3 Seller running their own dedicated bot can advertise in their
  // own channel (see backend deps.require_ads_access) - state, not derived,
  // because it comes straight from /me like the rest.
  //
  // A level-2 Admin gets the same unconditional "yes" a superadmin does -
  // see backend deps.py's require_permission docstring for why (full panel
  // access within their own tree is the whole point of this tier).
  const isAdminOrAbove = isSuperadmin || role === "admin";
  // A level-3 Seller running their own dedicated bot can advertise in their
  // own channel (see backend deps.require_ads_access).

  // true if this admin can see/use a given panel section - superadmins and
  // level-2 Admins can always do everything; a section not in
  // PERMISSION_CHOICES (i.e. user management/dashboard) is available to
  // every logged-in admin regardless of tier.
  const can = (perm) => isAdminOrAbove || permissions.includes(perm);

  // true if this admin has AT LEAST ONE of the given permissions - used for
  // pages/routes made of several independently-toggleable sub-permissions
  // (e.g. /settings, whose tabs are each gated by their own permission -
  // see task #230/permissions.py's PERMISSION_GROUPS.settings).
  const canAny = (perms) => isAdminOrAbove || (perms || []).some((p) => permissions.includes(p));

  // Lets LicenseLockOverlay re-check immediately after a superadmin saves a
  // new key from inside the overlay, instead of waiting up to 5 minutes for
  // the next background poll.
  const refreshMe = () => fetchMe().then((res) => applyMe(res.data));

  return (
    <AuthContext.Provider
      value={{ build, wallet, passwordIsDefault, license, refreshMe, token, adminId, username, telegramId, isSuperadmin, role, isAdminOrAbove, hasOwnBot, permissions, can, canAny, loading, login, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
