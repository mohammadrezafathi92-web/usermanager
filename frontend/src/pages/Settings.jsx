import React, { useEffect, useRef, useState } from "react";
import { KeyRound, Info, Plus, Trash2, Copy, Power, CreditCard, Bot, RefreshCw, DatabaseBackup, Download, Server, Eye, EyeOff, Upload, Repeat, ChevronDown, Clock, ShieldAlert, ShieldCheck, UserCog, Globe, Wrench, AlertTriangle } from "lucide-react";
import Layout from "../components/Layout.jsx";
import MoneyInput from "../components/MoneyInput.jsx";
import TelegramTunnelCard from "../components/TelegramTunnelCard.jsx";
import LicenseCard from "../components/LicenseCard.jsx";
import DbHealthCard from "../components/DbHealthCard.jsx";
import ProvisioningCard from "../components/ProvisioningCard.jsx";
import WalletCard from "../components/WalletCard.jsx";
import AutoApprovalRateCard from "../components/AutoApprovalRateCard.jsx";
import Topbar from "../components/Topbar.jsx";
import Modal from "../components/Modal.jsx";
import PanelTlsCard from "../components/PanelTlsCard.jsx";
import PanelUpdateCard from "../components/PanelUpdateCard.jsx";
import { useConfirm } from "../components/ConfirmDialog.jsx";
import {
  changePassword,
  changeUsername,
  changeTelegramId,
  fetchAdmins,
  fetchApiKeys,
  createApiKey,
  toggleApiKey,
  activateApiKey,
  deleteApiKey,
  fetchPackageNodeScopeStatus,
  enablePackageNodeScope,
  disablePackageNodeScope,
  fetchPanelSettings,
  updatePanelSettings,
  fetchPaymentCards,
  createPaymentCard,
  updatePaymentCard,
  deletePaymentCard,
  activatePaymentCard,
  fetchTelegramBotSettings,
  updateTelegramBotSettings,
  restartTelegramBot,
  fetchMyBot,
  updateMyBot,
  restartMyBot,
  fetchMyAutoApprove,
  updateMyAutoApprove,
  fetchMyPayment,
  updateMyPayment,
  fetchMyPaymentCards,
  createMyPaymentCard,
  updateMyPaymentCard,
  deleteMyPaymentCard,
  activateMyPaymentCard,
  fetchBackups,
  runBackup,
  downloadBackup,
  restoreBackup,
  fetchMyBackups,
  runMyBackup,
  downloadMyBackup,
  deployRemoteBot,
  stopRemoteBot,
  resolveHaFailover,
  changePanelPort,
  fetchIpBans, addIpBan, removeIpBan,
} from "../api/client.js";
import { formatDateTime, formatBytes, copyText, downloadBlob, getDisplayOffset, setDisplayOffset, errorText } from "../utils.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useLanguage } from "../context/LanguageContext.jsx";

// Same action keys/order as backend/app/telegram_bot/keyboards.py's
// CUSTOMER_MENU_ITEMS - keep in sync if a menu item is ever added/removed.
const HOURS = Array.from({ length: 24 }, (_, i) => i);

const API_KEY_CAPABILITIES = [
  "customer_read",
  "customer_write",
  "identity_write",
  "wallet_write",
  "payment_read",
  "payment_write",
  "files_read",
  "broadcast",
  "admin_lookup",
];

const DEFAULT_TENANT_CAPABILITIES = ["customer_read", "customer_write"];

const CUSTOMER_MENU_ITEM_KEYS = [
  "cust_account",
  "cust_usage",
  "cust_renew",
  "cust_buy",
  "cust_topup",
  "cust_tutorials",
  "cust_referral",
  "cust_support",
  "cust_link",
  "cust_myid",
  "cust_agent",
  "cust_prices",
];

function TimezoneCard({ t }) {
  // Common offsets rather than a free-form number: the value is minutes from
  // UTC, and a typo there quietly moves every date in the panel.
  const OPTIONS = [
    { v: 210, label: "UTC+3:30 — تهران" },
    { v: 240, label: "UTC+4:00 — دبی" },
    { v: 270, label: "UTC+4:30 — کابل" },
    { v: 0, label: "UTC+0:00" },
    { v: 180, label: "UTC+3:00 — مسکو / استانبول" },
    { v: 330, label: "UTC+5:30 — دهلی" },
    { v: -300, label: "UTC-5:00 — نیویورک" },
  ];
  const [value, setValue] = useState(getDisplayOffset());
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const save = async () => {
    setSaving(true);
    setSaved(false);
    try {
      await updatePanelSettings({ display_utc_offset_minutes: Number(value) });
      // Apply immediately so the dates already on screen are right without a
      // reload - AuthContext only sets this once, at login.
      setDisplayOffset(Number(value));
      setSaved(true);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card mb-4">
      <div className="flex items-center gap-2 mb-3">
        <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
          <Clock size={15} />
        </span>
        <h3 className="font-bold text-gray-700">{t("settings.timezoneTitle")}</h3>
      </div>
      <p className="text-xs text-gray-400 mb-4">{t("settings.timezoneHint")}</p>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="set-timezoneLabel" className="block text-xs text-gray-500 mb-1">{t("settings.timezoneLabel")}</label>
          <select id="set-timezoneLabel" className="input w-auto" value={value} onChange={(e) => setValue(Number(e.target.value))}>
            {OPTIONS.map((o) => (
              <option key={o.v} value={o.v}>{o.label}</option>
            ))}
          </select>
        </div>
        <button type="button" className="btn-primary" disabled={saving} onClick={save}>
          {saving ? "..." : t("common.save")}
        </button>
        {saved && <span className="text-xs text-emerald-600">{t("settings.timezoneSaved")}</span>}
      </div>
    </div>
  );
}

// BotSaleChargeCard removed (2026-09-05): bot sales now always charge the
// reseller's credit - see backend/app/routers/bot.py's _charge_seller -
// so there is no longer a switch here to show.

export function maskSecret(value) {
  const text = String(value || "");
  if (text.length <= 10) return "•".repeat(Math.max(text.length, 8));
  return `${text.slice(0, 4)}${"•".repeat(8)}${text.slice(-4)}`;
}

function SettingsPanel({ id, active, visited, children }) {
  return (
    <div role="tabpanel" id={`settings-panel-${id}`} aria-labelledby={`settings-tab-${id}`}
         hidden={active !== id} tabIndex={-1} className="focus:outline-none">
      {visited.has(id) ? children : null}
    </div>
  );
}

// Shown until the first read of panel-wide settings arrived: the forms that
// depend on it stay disabled, so nothing can be saved over unloaded values.
function LoadState({ t, loaded, error, onRetry, loadingKey, errorKey }) {
  if (loaded) return null;
  return (
    <div role={error ? "alert" : "status"}
         className={`text-sm rounded-lg px-3 py-2 mb-4 flex flex-wrap items-center gap-2 ${error
           ? "text-red-700 bg-red-50 dark:bg-red-500/10 dark:text-red-300"
           : "text-gray-600 bg-gray-50 dark:bg-slate-800/60 dark:text-gray-300"}`}>
      {error && <AlertTriangle size={16} aria-hidden="true" />}
      <span className="flex-1">{t(error ? errorKey : loadingKey)}</span>
      {error && <button type="button" className="btn-secondary" onClick={onRetry}>{t("settings.retryLoad")}</button>}
    </div>
  );
}
const PanelSettingsLoadState = (props) => (
  <LoadState {...props} loadingKey="settings.panelSettingsLoading" errorKey="settings.panelSettingsLoadError" />
);
const BotSettingsLoadState = (props) => (
  <LoadState {...props} loadingKey="settings.botSettingsLoading" errorKey="settings.botSettingsLoadError" />
);

export default function Settings() {
  const { isSuperadmin, isAdminOrAbove, username, telegramId, refreshMe } = useAuth();
  const { t, language } = useLanguage();
  const confirm = useConfirm();

  // Menu audit (3-tier hierarchy, task #26): tab visibility no longer
  // depends on the now-removed manage_bot_settings/manage_payment_settings
  // checkboxes (permissions.py) - "bot" is unconditionally visible because
  // its content is internally split (superadmin: shared/global bot;
  // everyone else: OwnBotCard, a real per-Admin/per-Seller feature - see
  // routers/telegram_bot_settings.py's _require_admin_tier) - gating the
  // TAB itself by an Admin-only check used to hide a Seller's own working
  // bot settings behind a tab they could never even click into. "server"
  // (HA replication + panel port) is 100% superadmin-only content with
  // nothing for anyone else, so its tab is hidden outright for non-
  // superadmins rather than showing an empty page. "general" stays
  // unconditionally visible (password change is universal) - the
  // payment/referral forms inside it are separately gated below.
  // Grouped by what an operator is doing, not by where a value is stored
  // (2026-10). Every card keeps its own permission check below; a tab is
  // listed only when its role has something real in it: network, security
  // and operations are panel-wide superadmin settings, everyone else has an
  // account, their own payment/support, their own bot and their own backup.
  const ALL_SETTINGS_TABS = [
    { id: "account", label: t("settings.tabAccount"), icon: UserCog, visible: true },
    { id: "payment", label: t("settings.tabPayment"), icon: CreditCard, visible: true },
    { id: "bot", label: t("settings.tabBotApproval"), icon: Bot, visible: true },
    { id: "network", label: t("settings.tabNetwork"), icon: Globe, visible: isSuperadmin },
    { id: "data", label: t("settings.tabDataRecovery"), icon: DatabaseBackup, visible: true },
    { id: "security", label: t("settings.tabSecurity"), icon: ShieldCheck, visible: isSuperadmin },
    { id: "ops", label: t("settings.tabOps"), icon: Wrench, visible: isSuperadmin },
  ];
  const SETTINGS_TABS = ALL_SETTINGS_TABS.filter((t) => t.visible);
  const initialTab = () => {
    const fromHash = (typeof window !== "undefined" && window.location.hash.replace("#", "")) || "";
    return ALL_SETTINGS_TABS.some((tab) => tab.id === fromHash) ? fromHash : "account";
  };
  const [activeTab, setActiveTab] = useState(initialTab);
  // A tab's cards mount on first visit and then stay mounted (hidden), so
  // switching tabs never throws away a half-typed form or re-shows a
  // stale "saved" message as if it were new.
  const [visitedTabs, setVisitedTabs] = useState(() => new Set([initialTab()]));
  const tabRefs = useRef({});
  const selectTab = (id, focus = false) => {
    setActiveTab(id);
    setVisitedTabs((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
    try { window.history.replaceState(null, "", `#${id}`); } catch { /* not in a browser */ }
    if (focus) tabRefs.current[id]?.focus();
  };
  const onTabKeyDown = (event, index) => {
    const rtl = (document.documentElement.getAttribute("dir") || "rtl") === "rtl";
    const count = SETTINGS_TABS.length;
    let next = null;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = count - 1;
    else if (event.key === (rtl ? "ArrowLeft" : "ArrowRight")) next = (index + 1) % count;
    else if (event.key === (rtl ? "ArrowRight" : "ArrowLeft")) next = (index - 1 + count) % count;
    if (next === null) return;
    event.preventDefault();
    selectTab(SETTINGS_TABS[next].id, true);
  };

  useEffect(() => {
    if (!SETTINGS_TABS.some((tab) => tab.id === activeTab) && SETTINGS_TABS.length > 0) {
      selectTab(SETTINGS_TABS[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [SETTINGS_TABS.map((t) => t.id).join(",")]);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const [usernamePassword, setUsernamePassword] = useState("");
  const [newUsername, setNewUsername] = useState("");
  const [usernameMessage, setUsernameMessage] = useState(null);
  const [savingUsername, setSavingUsername] = useState(false);

  const [telegramIdInput, setTelegramIdInput] = useState("");
  const [telegramIdMessage, setTelegramIdMessage] = useState(null);
  const [savingTelegramId, setSavingTelegramId] = useState(false);
  useEffect(() => {
    setTelegramIdInput(telegramId ? String(telegramId) : "");
  }, [telegramId]);

  const [keys, setKeys] = useState([]);
  const [keyModalOpen, setKeyModalOpen] = useState(false);
  const [newLabel, setNewLabel] = useState("");
  const [newKeyType, setNewKeyType] = useState("tenant_integration");
  const [newOwnerAdminId, setNewOwnerAdminId] = useState("");
  const [newCapabilities, setNewCapabilities] = useState(DEFAULT_TENANT_CAPABILITIES);
  const [keyOwners, setKeyOwners] = useState([]);
  const [keyError, setKeyError] = useState("");
  const [savingKey, setSavingKey] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  // Keys are shown masked; each is revealed only on its own explicit click
  // and hidden again on reload. Nothing about the key itself changes.
  const [revealedKeys, setRevealedKeys] = useState(() => new Set());
  const toggleRevealKey = (id) => setRevealedKeys((prev) => {
    const next = new Set(prev);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });

  const loadKeys = () => fetchApiKeys().then((res) => setKeys(res.data));

  // Phase C (docs/api-key-scope-audit-2026-09-27.md) - the per-installation
  // package-authorization rollout switch. null while loading, so the card
  // can avoid flashing "disabled" before the real value arrives.
  const [packageNodeScopeEnabled, setPackageNodeScopeEnabled] = useState(null);
  const [packageNodeScopeBusy, setPackageNodeScopeBusy] = useState(false);
  const [packageNodeScopeError, setPackageNodeScopeError] = useState("");

  const loadPackageNodeScopeStatus = () =>
    fetchPackageNodeScopeStatus().then((res) => setPackageNodeScopeEnabled(res.data.enabled));

  useEffect(() => {
    if (isSuperadmin) {
      loadKeys();
      fetchAdmins().then((res) => setKeyOwners(res.data));
      loadPackageNodeScopeStatus();
    }
  }, [isSuperadmin]);

  const onEnablePackageNodeScope = async () => {
    setPackageNodeScopeError("");
    setPackageNodeScopeBusy(true);
    try {
      await enablePackageNodeScope();
      await loadPackageNodeScopeStatus();
    } catch (err) {
      setPackageNodeScopeError(err?.response?.data?.detail || t("settings.msgSaveError"));
    } finally {
      setPackageNodeScopeBusy(false);
    }
  };

  const onDisablePackageNodeScope = async () => {
    setPackageNodeScopeError("");
    setPackageNodeScopeBusy(true);
    try {
      await disablePackageNodeScope();
      await loadPackageNodeScopeStatus();
    } catch (err) {
      setPackageNodeScopeError(err?.response?.data?.detail || t("settings.msgSaveError"));
    } finally {
      setPackageNodeScopeBusy(false);
    }
  };

  const [payment, setPayment] = useState({
    payment_card_number: "", payment_card_holder: "", payment_instructions: "", topup_presets: "",
    support_contact_text: "", panel_public_url: "",
  });
  const [paymentMsg, setPaymentMsg] = useState(null);
  const [savingPayment, setSavingPayment] = useState(false);

  // Its own small save action (2026-09-10 design pass, item #4 - folded
  // out of the old combined "growth" form into its own card on the Server
  // tab, next to License/HA/port). Still reads/writes payment.panel_public_url
  // (same field, same `payment` state, loaded by the same fetchPanelSettings
  // effect below) - just a separate PUT so editing it never depends on
  // submitting the unrelated support-text form on a different tab.
  const [savingPublicUrl, setSavingPublicUrl] = useState(false);
  const [publicUrlMsg, setPublicUrlMsg] = useState(null);
  const submitPublicUrl = async (e) => {
    e.preventDefault();
    setSavingPublicUrl(true);
    setPublicUrlMsg(null);
    try {
      await updatePanelSettings({ panel_public_url: payment.panel_public_url });
      setPublicUrlMsg({ type: "ok", text: t("settings.msgPaymentSaved") });
    } catch (err) {
      setPublicUrlMsg({ type: "err", text: err?.response?.data?.detail || t("settings.msgSaveError") });
    } finally {
      setSavingPublicUrl(false);
    }
  };

  const [ha, setHa] = useState({
    ha_enabled: false,
    ha_mode: "standby",
    ha_peer_url: "",
    ha_peer_api_key: "",
    ha_standby_active: false,
    ha_promoted_at: null,
    ha_last_sync_at: null,
    ha_last_health_ok_at: null,
    ha_last_error: null,
  });
  const [haMsg, setHaMsg] = useState(null);
  const [savingHa, setSavingHa] = useState(false);
  const [resolvingHa, setResolvingHa] = useState(false);

  const [portForm, setPortForm] = useState({
    panel_web_port: 80,
    panel_port_status: null,
    panel_port_changed_at: null,
  });
  const [newPort, setNewPort] = useState("");
  const [changingPort, setChangingPort] = useState(false);
  const [portMsg, setPortMsg] = useState(null);

  // Race condition fix: the initial GET below is async, so if the admin
  // starts typing into e.g. the HA peer-API-key field right after the page
  // opens (very easy to do - open Settings, click straight into the HA
  // card), the response could land WHILE they're typing. The old code did
  // setHa((h) => ({ ...h, ...res.data })) unconditionally, which silently
  // overwrote whatever they'd already typed with the stale server value -
  // then clicking "save" would persist that clobbered value instead of
  // what they actually entered. settingsLoaded gates the editable forms
  // below (disabled until true) so there's no window where the user can
  // type before the merge happens.
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  // A failed first read leaves every panel-wide form disabled with a retry,
  // never editable with empty defaults that a save would write back.
  const [settingsLoadError, setSettingsLoadError] = useState(false);
  const loadPanelSettings = () => {
    setSettingsLoadError(false);
    return fetchPanelSettings().then((res) => {
      setPayment({
        payment_card_number: "", payment_card_holder: "", payment_instructions: "", topup_presets: "",
        support_contact_text: "",
        ...res.data,
      });
      setHa((h) => ({ ...h, ...res.data }));
      setPortForm((p) => ({ ...p, ...res.data }));
      setNewPort(String(res.data.panel_web_port || 80));
      setSettingsLoaded(true);
    }).catch(() => setSettingsLoadError(true));
  };

  useEffect(() => {
    // routers/panel_settings.py's whole router is now require_admin_or_above
    // (task #26 - PanelSettings is one panel-wide row, editing it as a
    // Seller could affect every other Admin's/Seller's checkout, HA, and
    // panel port) - calling this as a Seller would just 403, so skip it
    // entirely and leave payment/ha/port at their (unused-by-a-Seller)
    // defaults instead of logging a console error on every page load.
    if (!isAdminOrAbove) return;
    loadPanelSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAdminOrAbove]);

  const onChangePort = async () => {
    if (
      !(await confirm({
        message: t("settings.confirmPortChange", { oldPort: portForm.panel_web_port || 80, newPort }),
        danger: true,
      }))
    ) {
      return;
    }
    setChangingPort(true);
    setPortMsg(null);
    try {
      const res = await changePanelPort(Number(newPort));
      setPortForm((p) => ({ ...p, panel_web_port: Number(newPort), panel_port_status: res?.data?.message }));
      setPortMsg({ type: "ok", text: res?.data?.message || t("settings.msgPortChanged") });
    } catch (err) {
      setPortMsg({ type: "err", text: err?.response?.data?.detail || t("settings.msgPortChangeError") });
    } finally {
      setChangingPort(false);
    }
  };

  const submitHa = async (e) => {
    e.preventDefault();
    setSavingHa(true);
    setHaMsg(null);
    try {
      const res = await updatePanelSettings({
        ha_enabled: ha.ha_enabled,
        ha_mode: ha.ha_mode,
        ha_peer_url: ha.ha_peer_url,
        ha_peer_api_key: ha.ha_peer_api_key,
      });
      setHa((h) => ({ ...h, ...res.data }));
      setHaMsg({ type: "ok", text: t("settings.msgHaSaved") });
    } catch (err) {
      setHaMsg({ type: "err", text: err?.response?.data?.detail || t("settings.msgSaveError") });
    } finally {
      setSavingHa(false);
    }
  };

  const onResolveHa = async () => {
    if (
      !(await confirm({ message: t("settings.confirmResolveHa"), danger: true }))
    ) {
      return;
    }
    setResolvingHa(true);
    setHaMsg(null);
    try {
      await resolveHaFailover();
      setHa((h) => ({ ...h, ha_standby_active: false, ha_promoted_at: null, ha_last_error: null }));
      setHaMsg({ type: "ok", text: t("settings.msgHaResolved") });
    } catch (err) {
      setHaMsg({ type: "err", text: err?.response?.data?.detail || t("settings.msgGenericError") });
    } finally {
      setResolvingHa(false);
    }
  };

  const submitPayment = async (e, fields) => {
    e.preventDefault();
    setSavingPayment(true);
    setPaymentMsg(null);
    try {
      // These forms share `payment` state, but they save different parts of
      // it. Sending the whole snapshot meant an old tab could silently put
      // an outdated support contact back when someone only saved card data
      // (or vice versa).
      const payload = Object.fromEntries(fields.map((field) => [field, payment[field]]));
      await updatePanelSettings(payload);
      setPaymentMsg({ type: "ok", text: t("settings.msgPaymentSaved") });
    } catch (err) {
      setPaymentMsg({ type: "err", text: err?.response?.data?.detail || t("settings.msgSaveError") });
    } finally {
      setSavingPayment(false);
    }
  };

  // Global چند شماره کارت pool (see PaymentCardsManager) - separate from
  // submitPayment above since these mutate immediately (add/delete/
  // activate a card, or switch mode) rather than waiting for an explicit
  // "save" on the whole form.
  const [savingCardMode, setSavingCardMode] = useState(false);
  const reloadPaymentCards = async () => {
    const res = await fetchPanelSettings();
    setPayment((p) => ({ ...p, ...res.data }));
  };
  const saveCardModeThreshold = async (mode, threshold) => {
    setSavingCardMode(true);
    try {
      const res = await updatePanelSettings({ payment_card_mode: mode, payment_card_switch_threshold: threshold });
      setPayment((p) => ({ ...p, ...res.data }));
    } finally {
      setSavingCardMode(false);
    }
  };
  const addPaymentCardHandler = async (data) => {
    await createPaymentCard(data);
    await reloadPaymentCards();
  };
  const deletePaymentCardHandler = async (id) => {
    if (!(await confirm({ message: t("settings.confirmDeleteCard"), danger: true }))) return;
    await deletePaymentCard(id);
    await reloadPaymentCards();
  };
  const activatePaymentCardHandler = async (id) => {
    const res = await activatePaymentCard(id);
    setPayment((p) => ({ ...p, ...res.data }));
  };
  const toggleCardActiveHandler = async (card) => {
    await updatePaymentCard(card.id, { is_active: !card.is_active });
    await reloadPaymentCards();
  };
  const setCardApprovalIdHandler = async (cardId, approvalId) => {
    await updatePaymentCard(cardId, { approval_telegram_id: approvalId });
    await reloadPaymentCards();
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      await changePassword(oldPassword, newPassword);
      setMessage({ type: "ok", text: t("settings.msgPasswordChanged") });
      setOldPassword("");
      setNewPassword("");
    } catch (err) {
      setMessage({ type: "err", text: err?.response?.data?.detail || t("settings.msgPasswordChangeError") });
    } finally {
      setSaving(false);
    }
  };

  const submitUsername = async (e) => {
    e.preventDefault();
    setSavingUsername(true);
    setUsernameMessage(null);
    try {
      const res = await changeUsername(usernamePassword, newUsername);
      // The JWT's sub claim IS the username - the moment this committed on
      // the backend, the token this tab is still holding stopped resolving
      // to anyone. Swap in the fresh token the backend just issued for the
      // new username BEFORE refreshing /me, since api/client.js's request
      // interceptor reads localStorage fresh on every call - otherwise the
      // very next request (refreshMe itself) would 401.
      localStorage.setItem("um_token", res.data.access_token);
      await refreshMe();
      setUsernameMessage({ type: "ok", text: t("settings.msgUsernameChanged") });
      setUsernamePassword("");
      setNewUsername("");
    } catch (err) {
      setUsernameMessage({ type: "err", text: err?.response?.data?.detail || t("settings.msgUsernameChangeError") });
    } finally {
      setSavingUsername(false);
    }
  };

  const submitTelegramId = async (e) => {
    e.preventDefault();
    setSavingTelegramId(true);
    setTelegramIdMessage(null);
    try {
      const trimmed = telegramIdInput.trim();
      await changeTelegramId(trimmed ? Number(trimmed) : null);
      await refreshMe();
      setTelegramIdMessage({ type: "ok", text: t("settings.msgTelegramIdSaved") });
    } catch (err) {
      setTelegramIdMessage({ type: "err", text: err?.response?.data?.detail || t("settings.msgSaveError") });
    } finally {
      setSavingTelegramId(false);
    }
  };

  const submitKey = async (e) => {
    e.preventDefault();
    setSavingKey(true);
    setKeyError("");
    try {
      if (newKeyType === "tenant_integration" && !newOwnerAdminId) {
        setKeyError(t("settings.apiKeyOwnerRequired"));
        return;
      }
      await createApiKey({
        label: newLabel,
        key_type: newKeyType,
        owner_admin_id: newKeyType === "tenant_integration" ? Number(newOwnerAdminId) : null,
        capabilities: newKeyType === "tenant_integration" ? newCapabilities : [],
      });
      setNewLabel("");
      setNewKeyType("tenant_integration");
      setNewOwnerAdminId("");
      setNewCapabilities(DEFAULT_TENANT_CAPABILITIES);
      setKeyModalOpen(false);
      loadKeys();
    } catch (err) {
      setKeyError(err?.response?.data?.detail || t("settings.msgCreateKeyError"));
    } finally {
      setSavingKey(false);
    }
  };

  const onToggleKey = async (id) => {
    try {
      await toggleApiKey(id);
      loadKeys();
    } catch (err) {
      setKeyError(err?.response?.data?.detail || t("settings.msgSaveError"));
    }
  };

  const onActivateKey = async (id) => {
    if (!(await confirm({ message: t("settings.confirmActivateKey") }))) return;
    try {
      await activateApiKey(id);
      loadKeys();
    } catch (err) {
      setKeyError(err?.response?.data?.detail || t("settings.msgSaveError"));
    }
  };

  const toggleNewCapability = (capability) => {
    setNewCapabilities((current) =>
      current.includes(capability)
        ? current.filter((item) => item !== capability)
        : [...current, capability]
    );
  };

  const onDeleteKey = async (id) => {
    if (!(await confirm({ message: t("settings.confirmDeleteKey"), danger: true }))) return;
    await deleteApiKey(id);
    loadKeys();
  };

  const onCopyKey = async (id, value) => {
    const ok = await copyText(value);
    setCopiedId(ok ? id : null);
    setTimeout(() => setCopiedId(null), 1500);
  };

  const [botForm, setBotForm] = useState({ bot_token: "", admin_ids: "", approval_chat_ids: "", enabled: false });
  const [botStatus, setBotStatus] = useState({ running: false, last_error: null, bot_username: null });
  const [remoteStatus, setRemoteStatus] = useState({ remote_mode: false, remote_host: null, remote_status: null, remote_deployed_at: null });
  const [botMsg, setBotMsg] = useState(null);
  const [savingBot, setSavingBot] = useState(false);
  const [restartingBot, setRestartingBot] = useState(false);
  const [showBotToken, setShowBotToken] = useState(false);

  // botSaved is the last state read back from the server - what is in
  // effect - as opposed to botForm, the draft on screen.
  const [botSaved, setBotSaved] = useState(null);
  const [botLoaded, setBotLoaded] = useState(false);
  const [botLoadError, setBotLoadError] = useState(false);
  const loadBotSettings = () => {
    setBotLoadError(false);
    return fetchTelegramBotSettings().then((res) => {
      const { running, last_error, bot_username, remote_mode, remote_host, remote_ssh_port, remote_ssh_username, remote_status, remote_deployed_at, ...form } = res.data;
      setBotForm((f) => ({ ...f, ...form }));
      setBotSaved(form);
      setBotStatus({ running, last_error, bot_username });
      setRemoteStatus({ remote_mode, remote_host, remote_ssh_port, remote_ssh_username, remote_status, remote_deployed_at });
      setBotLoaded(true);
    }).catch(() => setBotLoadError(true));
  };

  useEffect(() => {
    // The shared/global bot's GET is now superadmin-only server-side (3-tier
    // hierarchy - a level-2 Admin gets their OWN bot instead, see
    // OwnBotCard) - calling this as a non-superadmin would just 403.
    if (isSuperadmin) loadBotSettings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitBot = async (e) => {
    e.preventDefault();
    setSavingBot(true);
    setBotMsg(null);
    try {
      // unlinked_admin_ids is the server's own read-only verdict on the
      // saved value; sending it back would be asking the server to tell
      // itself something it computes.
      const { unlinked_admin_ids, ...payload } = botForm;
      const res = await updateTelegramBotSettings(payload);
      const { running, last_error, bot_username } = res.data;
      setBotStatus({ running, last_error, bot_username });
      // Re-read so the warning reflects what was just saved rather than
      // what was on screen before the save.
      loadBotSettings();
      setBotMsg({ type: "ok", text: t("settings.msgBotSaved") });
    } catch (err) {
      setBotMsg({ type: "err", text: errorText(err, t("settings.msgSaveError")) });
    } finally {
      setSavingBot(false);
    }
  };

  const onRestartBot = async () => {
    setRestartingBot(true);
    setBotMsg(null);
    try {
      const res = await restartTelegramBot();
      const { running, last_error, bot_username } = res.data;
      setBotStatus({ running, last_error, bot_username });
      setBotMsg({ type: "ok", text: t("settings.msgRestartSent") });
    } catch (err) {
      setBotMsg({ type: "err", text: err?.response?.data?.detail || t("settings.msgGenericError") });
    } finally {
      setRestartingBot(false);
    }
  };

  const [deployForm, setDeployForm] = useState({ host: "", ssh_port: 22, ssh_username: "root", ssh_password: "", panel_public_url: "" });
  const [deploying, setDeploying] = useState(false);
  const [deployMsg, setDeployMsg] = useState(null);
  const [stopPassword, setStopPassword] = useState("");
  const [stopping, setStopping] = useState(false);

  const onDeployRemoteBot = async (e) => {
    e.preventDefault();
    setDeploying(true);
    setDeployMsg(null);
    try {
      const res = await deployRemoteBot(deployForm);
      setRemoteStatus({
        remote_mode: res.data.remote_mode,
        remote_host: res.data.remote_host,
        remote_ssh_port: res.data.remote_ssh_port,
        remote_ssh_username: res.data.remote_ssh_username,
        remote_status: res.data.remote_status,
        remote_deployed_at: res.data.remote_deployed_at,
      });
      setDeployMsg({ type: "ok", text: t("settings.msgRemoteDeploySuccess") });
      setDeployForm((f) => ({ ...f, ssh_password: "" }));
    } catch (err) {
      setDeployMsg({ type: "err", text: err?.response?.data?.detail || t("settings.msgRemoteDeployError") });
    } finally {
      setDeploying(false);
    }
  };

  const onStopRemoteBot = async (e) => {
    e.preventDefault();
    setStopping(true);
    setDeployMsg(null);
    try {
      const res = await stopRemoteBot(stopPassword);
      setRemoteStatus({
        remote_mode: res.data.remote_mode,
        remote_host: res.data.remote_host,
        remote_ssh_port: res.data.remote_ssh_port,
        remote_ssh_username: res.data.remote_ssh_username,
        remote_status: res.data.remote_status,
        remote_deployed_at: res.data.remote_deployed_at,
      });
      setStopPassword("");
      setDeployMsg({ type: "ok", text: t("settings.msgRemoteStopSuccess") });
      loadBotSettings();
    } catch (err) {
      setDeployMsg({ type: "err", text: err?.response?.data?.detail || t("settings.msgRemoteStopError") });
    } finally {
      setStopping(false);
    }
  };

  const [backups, setBackups] = useState([]);
  const [backupMsg, setBackupMsg] = useState(null);
  const [runningBackup, setRunningBackup] = useState(false);
  // Backup file list starts collapsed - the list can grow to 15 entries and
  // most admins only care about it right after clicking "دریافت بک‌آپ فوری"
  // or when they actually need to download/restore one, not on every visit
  // to Settings.
  const [backupsOpen, setBackupsOpen] = useState(false);
  const [downloadingFile, setDownloadingFile] = useState(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreMsg, setRestoreMsg] = useState(null);

  const loadBackups = () => fetchBackups().then((res) => setBackups(res.data));
  useEffect(() => {
    // Full-DB backup list is superadmin-only server-side now - a
    // non-superadmin gets OwnBackupCard's scoped list instead.
    if (isSuperadmin) loadBackups();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onRunBackup = async () => {
    setRunningBackup(true);
    setBackupMsg(null);
    try {
      const res = await runBackup();
      const filename = (res.headers["content-disposition"] || "").match(/filename="?([^"]+)"?/)?.[1] || "backup.db.gz";
      downloadBlob(filename, res.data);
      const sent = res.headers["x-telegram-sent"];
      const total = res.headers["x-telegram-total"];
      setBackupMsg({
        type: "ok",
        text: total && Number(total) > 0
          ? t("settings.msgBackupSentTelegram", { sent, total })
          : t("settings.msgBackupNoTelegram"),
      });
      loadBackups();
    } catch (err) {
      setBackupMsg({ type: "err", text: err?.response?.data?.detail || t("settings.msgBackupCreateError") });
    } finally {
      setRunningBackup(false);
    }
  };

  const onDownloadBackup = async (filename) => {
    setDownloadingFile(filename);
    try {
      const res = await downloadBackup(filename);
      downloadBlob(filename, res.data);
    } catch (err) {
      setBackupMsg({ type: "err", text: t("settings.msgDownloadError") });
    } finally {
      setDownloadingFile(null);
    }
  };

  const onRestoreFile = async (e) => {
    const file = Array.from(e.target.files || []);
    e.target.value = "";
    if (!file.length) return;
    if (
      !(await confirm({ message: t("settings.confirmRestore"), danger: true }))
    ) {
      return;
    }
    setRestoring(true);
    setRestoreMsg(null);
    try {
      const res = await restoreBackup(file);
      setRestoreMsg({ type: "ok", text: res.data?.message || t("settings.msgRestoreSuccess") });
    } catch (err) {
      // nginx/proxy errors (e.g. 413 body-too-large) come back as plain HTML,
      // not JSON, so err.response.data.detail is undefined - fall back to
      // showing the HTTP status at least, instead of a status-less generic
      // message that hides which kind of failure this was.
      const detail = err?.response?.data?.detail;
      const status = err?.response?.status;
      const fallback = status ? `${t("settings.msgRestoreError")} (HTTP ${status})` : t("settings.msgRestoreError");
      setRestoreMsg({ type: "err", text: detail || fallback });
    } finally {
      setRestoring(false);
    }
  };

  const apiBase = `${location.protocol}//${location.host}/api/bot`;

  return (
    <Layout>
      <Topbar title={t("settings.title")} subtitle={t("settings.subtitle")} />

      <div role="tablist" aria-label={t("settings.title")}
           className="flex items-center gap-1 border-b border-gray-100 dark:border-slate-800 mb-4 overflow-x-auto">
        {SETTINGS_TABS.map((tab, index) => {
          const TabIcon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              ref={(el) => { tabRefs.current[tab.id] = el; }}
              type="button"
              role="tab"
              id={`settings-tab-${tab.id}`}
              aria-selected={active}
              aria-controls={`settings-panel-${tab.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => selectTab(tab.id)}
              onKeyDown={(e) => onTabKeyDown(e, index)}
              className={`flex items-center gap-1.5 px-4 py-2.5 text-sm font-medium border-b-2 transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded-t-lg ${
                active
                  ? "border-brand-600 text-brand-600 dark:text-brand-400 dark:border-brand-400"
                  : "border-transparent text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200"
              }`}
            >
              <TabIcon size={16} aria-hidden="true" /> {tab.label}
            </button>
          );
        })}
      </div>

      <SettingsPanel id="account" active={activeTab} visited={visitedTabs}>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-4">
        <div className="card">
          <div className="flex items-center gap-2 mb-4">
            <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
              <KeyRound size={15} />
            </span>
            <h3 className="font-bold text-gray-700">{t("settings.changePassword")}</h3>
          </div>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <label htmlFor="set-currentPassword" className="block text-sm text-gray-600 mb-1">{t("settings.currentPassword")}</label>
              <input id="set-currentPassword" type="password" className="input" required value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} />
            </div>
            <div>
              <label htmlFor="set-newPassword" className="block text-sm text-gray-600 mb-1">{t("settings.newPassword")}</label>
              <input id="set-newPassword" type="password" className="input" required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
            {message && (
              <div className={`text-sm rounded-lg px-3 py-2 ${message.type === "ok" ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" : "text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400"}`}>
                {message.text}
              </div>
            )}
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? t("settings.saving") : t("settings.saveNewPassword")}
            </button>
          </form>
        </div>

        <div className="card">
          <div className="flex items-center gap-2 mb-4">
            <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
              <KeyRound size={15} />
            </span>
            <h3 className="font-bold text-gray-700">{t("settings.changeUsername")}</h3>
          </div>
          <form onSubmit={submitUsername} className="space-y-4">
            <div className="text-xs text-gray-400">
              {t("settings.currentUsername")}: <span dir="ltr">{username}</span>
            </div>
            <div>
              <label htmlFor="set-newUsername" className="block text-sm text-gray-600 mb-1">{t("settings.newUsername")}</label>
              <input id="set-newUsername" type="text" className="input" required dir="ltr" value={newUsername} onChange={(e) => setNewUsername(e.target.value)} />
            </div>
            <div>
              <label htmlFor="set-currentPassword-2" className="block text-sm text-gray-600 mb-1">{t("settings.currentPassword")}</label>
              <input id="set-currentPassword-2" type="password" className="input" required value={usernamePassword} onChange={(e) => setUsernamePassword(e.target.value)} />
            </div>
            {usernameMessage && (
              <div className={`text-sm rounded-lg px-3 py-2 ${usernameMessage.type === "ok" ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" : "text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400"}`}>
                {usernameMessage.text}
              </div>
            )}
            <button type="submit" disabled={savingUsername} className="btn-primary">
              {savingUsername ? t("settings.saving") : t("settings.saveNewUsername")}
            </button>
          </form>
        </div>

        <div className="card">
          <div className="flex items-center gap-2 mb-4">
            <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
              <Bot size={15} />
            </span>
            <h3 className="font-bold text-gray-700">{t("settings.myTelegramId")}</h3>
          </div>
          <p className="text-xs text-gray-400 mb-4">{t("settings.myTelegramIdHint")}</p>
          <form onSubmit={submitTelegramId} className="space-y-4">
            <div>
              <label htmlFor="set-telegramIdLabel" className="block text-sm text-gray-600 mb-1">{t("settings.telegramIdLabel")}</label>
              <input id="set-telegramIdLabel"
                type="number"
                className="input"
                dir="ltr"
                placeholder={t("settings.telegramIdPlaceholder")}
                value={telegramIdInput}
                onChange={(e) => setTelegramIdInput(e.target.value)}
              />
            </div>
            {telegramIdMessage && (
              <div className={`text-sm rounded-lg px-3 py-2 ${telegramIdMessage.type === "ok" ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" : "text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400"}`}>
                {telegramIdMessage.text}
              </div>
            )}
            <button type="submit" disabled={savingTelegramId} className="btn-primary">
              {savingTelegramId ? t("settings.saving") : t("settings.saveTelegramId")}
            </button>
          </form>
        </div>

        <div className="card">
          <div className="flex items-center gap-2 mb-4">
            <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
              <Info size={15} />
            </span>
            <h3 className="font-bold text-gray-700">{t("settings.configTips")}</h3>
          </div>
          <ul className="text-sm text-gray-500 space-y-2 list-disc pr-5">
            <li>{t("settings.tipPoll")}</li>
            <li>{t("settings.tipQuota")}</li>
            <li>{t("settings.tipAutoDisable")}</li>
            <li>{t("settings.tipStatsApi")}</li>
          </ul>
        </div>
      </div>
      </SettingsPanel>

      <SettingsPanel id="payment" active={activeTab} visited={visitedTabs}>
      {isSuperadmin && <PanelSettingsLoadState t={t} loaded={settingsLoaded} error={settingsLoadError} onRetry={loadPanelSettings} />}
      {/* Every level-2 Admin AND level-3 Seller now has their own dedicated
          bot with their own customers, who need to deposit into THAT
          reseller's card - not the superadmin's global one. Superadmin
          edits the global PanelSettings card below (also the fallback for
          anyone who hasn't set their own, and what the shared bot shows);
          everyone else gets OwnPaymentCard instead, which only ever
          touches their own AdminUser.own_payment_* fields. */}
      {isSuperadmin && (
      <div className="card mb-4">
        <div className="flex items-center gap-2 mb-4">
          <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
            <CreditCard size={15} />
          </span>
          <h3 className="font-bold text-gray-700">{t("settings.paymentInfoTitle")}</h3>
        </div>
        <p className="text-xs text-gray-400 mb-4">
          {t("settings.paymentInfoHint")}
        </p>
        <form onSubmit={(e) => submitPayment(e, [
          "payment_card_number", "payment_card_holder", "payment_instructions", "topup_presets",
        ])} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-cardNumber" className="block text-sm text-gray-600 mb-1">{t("settings.cardNumber")}</label>
            <input id="set-cardNumber"
              className="input"
              dir="ltr"
              placeholder="6037-XXXX-XXXX-XXXX"
              value={payment.payment_card_number || ""}
              onChange={(e) => setPayment((p) => ({ ...p, payment_card_number: e.target.value }))}
            />
          </div>
          <div>
            <label htmlFor="set-cardHolder" className="block text-sm text-gray-600 mb-1">{t("settings.cardHolder")}</label>
            <input id="set-cardHolder"
              className="input"
              value={payment.payment_card_holder || ""}
              onChange={(e) => setPayment((p) => ({ ...p, payment_card_holder: e.target.value }))}
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="set-extraInstructions" className="block text-sm text-gray-600 mb-1">{t("settings.extraInstructions")}</label>
            <textarea id="set-extraInstructions"
              className="input"
              rows={2}
              placeholder={t("settings.extraInstructionsPlaceholder")}
              value={payment.payment_instructions || ""}
              onChange={(e) => setPayment((p) => ({ ...p, payment_instructions: e.target.value }))}
            />
          </div>
          <div className="md:col-span-2">
            <label htmlFor="set-topupPresets" className="block text-sm text-gray-600 mb-1">{t("settings.topupPresets")}</label>
            <input id="set-topupPresets"
              className="input"
              dir="ltr"
              placeholder="50000, 100000, 200000"
              value={payment.topup_presets || ""}
              onChange={(e) => setPayment((p) => ({ ...p, topup_presets: e.target.value }))}
            />
            <p className="hint">{t("settings.topupPresetsHint")}</p>
          </div>
          {paymentMsg && (
            <div className={`md:col-span-2 text-sm rounded-lg px-3 py-2 ${paymentMsg.type === "ok" ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" : "text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400"}`}>
              {paymentMsg.text}
            </div>
          )}
          <div className="md:col-span-2">
            <button type="submit" disabled={savingPayment || !settingsLoaded} className="btn-primary">
              {savingPayment ? t("settings.saving") : t("settings.savePaymentInfo")}
            </button>
          </div>
        </form>

        <PaymentCardsManager
          t={t}
          cards={payment.payment_cards}
          mode={payment.payment_card_mode}
          activeCardId={payment.active_payment_card_id}
          threshold={payment.payment_card_switch_threshold}
          savingModeThreshold={savingCardMode}
          onSaveModeThreshold={saveCardModeThreshold}
          onAdd={addPaymentCardHandler}
          onDelete={deletePaymentCardHandler}
          onActivate={activatePaymentCardHandler}
          onToggleActive={toggleCardActiveHandler}
          onSetApprovalId={setCardApprovalIdHandler}
        />
      </div>
      )}

      {!isSuperadmin && <OwnPaymentCard t={t} />}

      {/* The MAIN panel's own support contact - superadmin only. This box
          writes the single shared PanelSettings row, and a level-2 Admin
          used to see it too: they would type their own support id here
          (it is the more prominent of the two boxes on this page) and it
          landed on the main panel, where it stayed and became every other
          reseller's fallback. Reported 2026-09-12. Every tier below
          superadmin has this same field on their OWN account, in the
          «پرداخت و پشتیبانی من» card just above, which their own bot
          prefers - see routers/panel_settings.py's
          SUPERADMIN_ONLY_SETTINGS_FIELDS, which now refuses the write as
          well. */}
      {isSuperadmin && (
      <div className="card mb-4">
        <div className="flex items-center gap-2 mb-4">
          <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
            <Info size={15} />
          </span>
          <h3 className="font-bold text-gray-700">{t("settings.growthTitle")}</h3>
        </div>
        <p className="text-xs text-gray-400 mb-4">{t("settings.growthHint")}</p>
        <form onSubmit={(e) => submitPayment(e, ["support_contact_text"])} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="set-supportText" className="block text-sm text-gray-600 mb-1">{t("settings.supportText")}</label>
            <textarea id="set-supportText"
              className="input"
              rows={2}
              placeholder={t("settings.supportTextPlaceholder")}
              value={payment.support_contact_text || ""}
              onChange={(e) => setPayment((p) => ({ ...p, support_contact_text: e.target.value }))}
            />
          </div>

          <div className="md:col-span-2">
            <button type="submit" disabled={savingPayment || !settingsLoaded} className="btn-primary">
              {savingPayment ? t("settings.saving") : t("settings.saveSupportText")}
            </button>
          </div>
        </form>
      </div>
      )}
      </SettingsPanel>

      <SettingsPanel id="bot" active={activeTab} visited={visitedTabs}>
      {isSuperadmin && (
        <div className="mb-5">
          <TelegramTunnelCard />
        </div>
      )}
      {isSuperadmin && <BotSettingsLoadState t={t} loaded={botLoaded} error={botLoadError} onRetry={loadBotSettings} />}
      {isSuperadmin && (
        <>
      <div className="card mb-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
              <Bot size={15} />
            </span>
            <h3 className="font-bold text-gray-700">{t("settings.telegramBotTitle")}</h3>
          </div>
          <span className={`${botStatus.running ? "badge-success" : "badge-neutral"}`}>
            {botStatus.running ? t("settings.botActiveStatus", { username: botStatus.bot_username || "" }) : t("settings.botInactiveStatus")}
          </span>
        </div>
        <p className="text-xs text-gray-400 mb-4">
          {t("settings.botDescription")}
        </p>
        {botStatus.last_error && (
          <div className="text-sm text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400 rounded-lg px-3 py-2 mb-4">{botStatus.last_error}</div>
        )}
        <form onSubmit={submitBot} className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label htmlFor="set-botToken" className="block text-sm text-gray-600 mb-1">{t("settings.botToken")}</label>
            <div className="relative">
              <input id="set-botToken"
                className="input pl-10"
                dir="ltr"
                type={showBotToken ? "text" : "password"}
                placeholder="123456789:AAxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
                value={botForm.bot_token || ""}
                onChange={(e) => setBotForm((f) => ({ ...f, bot_token: e.target.value }))}
              />
              <button
                type="button"
                className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-brand-600"
                onClick={() => setShowBotToken((v) => !v)}
                title={showBotToken ? t("settings.hide") : t("settings.show")}
                aria-label={showBotToken ? t("settings.hide") : t("settings.show")}
                aria-pressed={showBotToken}
                aria-controls="set-botToken"
              >
                {showBotToken ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>
          {/* Two different mechanisms, side by side and labelled as such -
              the reverse proxy replaces the API ADDRESS, the SOCKS/HTTP one
              TUNNELS to the real address. Mixing them up is the likeliest
              way to end up with a bot that starts and then receives
              nothing. */}
          <div className="md:col-span-2">
            <label htmlFor="set-telegramProxyUrl" className="block text-sm text-gray-600 mb-1">{t("settings.telegramProxyUrl")}</label>
            <input id="set-telegramProxyUrl"
              className="input"
              dir="ltr"
              placeholder="http://1.2.3.4:8081"
              value={botForm.telegram_api_proxy_url || ""}
              onChange={(e) => setBotForm((f) => ({ ...f, telegram_api_proxy_url: e.target.value }))}
            />
            <div className="hint">{t("settings.telegramProxyUrlHint")}</div>
          </div>
          <div className="md:col-span-2">
            <label htmlFor="set-telegramSocksUrl" className="block text-sm text-gray-600 mb-1">{t("settings.telegramSocksUrl")}</label>
            <input id="set-telegramSocksUrl"
              className="input"
              dir="ltr"
              placeholder="socks5://user:pass@1.2.3.4:1080"
              value={botForm.telegram_proxy_url || ""}
              onChange={(e) => setBotForm((f) => ({ ...f, telegram_proxy_url: e.target.value }))}
            />
            <div className="hint">{t("settings.telegramSocksUrlHint")}</div>
          </div>

          {/* The «راه‌اندازی خودکار پروکسی روی نود میکروتیک» card used to sit
              here. Removed at the owner's request: it never actually produced
              a working proxy, so it was a button that promised a result it
              could not deliver. The two fields above still accept a proxy
              URL typed in by hand, which is the path that does work. */}
          <div>
            <label htmlFor="set-adminIds" className="block text-sm text-gray-600 mb-1">{t("settings.adminIds")}</label>
            <input id="set-adminIds"
              className="input"
              dir="ltr"
              placeholder="123456789, 987654321"
              value={botForm.admin_ids || ""}
              onChange={(e) => setBotForm((f) => ({ ...f, admin_ids: e.target.value }))}
            />
            {/* Read from the server's own view of the SAVED value, not from
                what is currently typed - an id becomes "unlinked" only once
                it has been saved and checked against the accounts table,
                and warning about half-typed numbers would be noise. */}
            {(botForm.unlinked_admin_ids || []).length > 0 && (
              <div className="text-xs text-amber-700 bg-amber-50 dark:bg-amber-500/10 dark:text-amber-400 rounded-lg px-3 py-2 mt-2">
                <span dir="ltr" className="font-medium">
                  {(botForm.unlinked_admin_ids || []).join("، ")}
                </span>
                {" — "}
                {t("settings.adminIdsUnlinked")}
              </div>
            )}
          </div>
          <div>
            <label htmlFor="set-approvalChatIds" className="block text-sm text-gray-600 mb-1">{t("settings.approvalChatIds")}</label>
            <input id="set-approvalChatIds"
              className="input"
              dir="ltr"
              placeholder={t("settings.approvalChatIdsPlaceholder")}
              value={botForm.approval_chat_ids || ""}
              onChange={(e) => setBotForm((f) => ({ ...f, approval_chat_ids: e.target.value }))}
            />
          </div>
          <div className="md:col-span-2 flex items-center gap-2">
            <input
              type="checkbox"
              id="bot_enabled"
              checked={!!botForm.enabled}
              onChange={(e) => setBotForm((f) => ({ ...f, enabled: e.target.checked }))}
            />
            <label htmlFor="bot_enabled" className="text-sm text-gray-600">{t("settings.botEnabledLabel")}</label>
          </div>
          <div className="md:col-span-2 flex items-center gap-2">
            <input
              type="checkbox"
              id="customer_bot_enabled"
              checked={botForm.customer_bot_enabled !== false}
              onChange={(e) => setBotForm((f) => ({ ...f, customer_bot_enabled: e.target.checked }))}
            />
            <label htmlFor="customer_bot_enabled" className="text-sm text-gray-600">
              {t("settings.customerBotEnabledLabel")}
            </label>
          </div>
          {/* The launcher beside the text box. Tapping it opens the Mini App
              directly - it is not a menu - so "Menu", Telegram's default,
              describes neither what it does nor where it goes. Set here
              rather than in @BotFather because it applies to EVERY bot this
              panel runs, and doing it by hand per reseller never ends. */}
          <div>
            <label htmlFor="set-requiredChannelId" className="block text-sm text-gray-600 mb-1">{t("settings.requiredChannelId")}</label>
            <input id="set-requiredChannelId"
              className="input" dir="ltr" placeholder="@my_channel or -1001234567890"
              value={botForm.required_channel_id || ""}
              onChange={(e) => setBotForm((f) => ({ ...f, required_channel_id: e.target.value }))}
            />
            <div className="hint">{t("settings.requiredChannelHint")}</div>
            <label htmlFor="set-requiredChannelUrl" className="block text-sm text-gray-600 mb-1 mt-3">{t("settings.requiredChannelUrl")}</label>
            <input id="set-requiredChannelUrl"
              className="input" dir="ltr" placeholder="https://t.me/my_channel"
              value={botForm.required_channel_url || ""}
              onChange={(e) => setBotForm((f) => ({ ...f, required_channel_url: e.target.value }))}
            />
          </div>
          <div>
            <label htmlFor="set-customerTerms" className="block text-sm text-gray-600 mb-1">{t("settings.customerTerms")}</label>
            <textarea id="set-customerTerms"
              className="input min-h-40" maxLength={3500} rows={8}
              value={botForm.customer_terms_text || ""}
              onChange={(e) => setBotForm((f) => ({ ...f, customer_terms_text: e.target.value }))}
              placeholder={t("settings.customerTermsPlaceholder")}
            />
            <div className="hint">{t("settings.customerTermsHint")}</div>
          </div>
          <div>
            <label htmlFor="set-miniappButtonLabel" className="block text-sm text-gray-600 mb-1">{t("settings.miniappButtonLabel")}</label>
            <input id="set-miniappButtonLabel"
              className="input"
              maxLength={32}
              placeholder="🛍 فروشگاه"
              value={botForm.miniapp_button_text || ""}
              onChange={(e) => setBotForm((f) => ({ ...f, miniapp_button_text: e.target.value }))}
            />
            <div className="hint">{t("settings.miniappButtonHint")}</div>
            {/* The single reason this silently does nothing. Telegram will
                not open a Mini App over http or on a bare IP, so the button
                is deliberately not set at all without an https address -
                and a log line inside a container is, in practice, nowhere.
                Reported as "app رو نیاورد". */}
            {!(payment.panel_public_url || "").startsWith("https://") && (
              <div className="text-xs text-amber-700 bg-amber-50 dark:bg-amber-500/10 dark:text-amber-400 rounded-lg px-3 py-2 mt-2">
                {t("settings.miniappNeedsPublicUrl")}
              </div>
            )}
          </div>
          <div className="md:col-span-2">
            <div className="text-sm text-gray-600 mb-2">{t("settings.customerMenuItemsLabel")}</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {CUSTOMER_MENU_ITEM_KEYS.map((key) => {
                const disabledSet = new Set((botForm.customer_menu_disabled_items || "").split(",").map((x) => x.trim()).filter(Boolean));
                const checked = !disabledSet.has(key);
                return (
                  <label key={key} className="flex items-center gap-2 text-sm text-gray-600">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => {
                        const next = new Set(disabledSet);
                        if (e.target.checked) next.delete(key);
                        else next.add(key);
                        setBotForm((f) => ({ ...f, customer_menu_disabled_items: Array.from(next).join(",") }));
                      }}
                    />
                    {t(`settings.customerMenuItem.${key}`)}
                  </label>
                );
              })}
            </div>
          </div>
          {/* تایید خودکار رسید. The sub-settings stay VISIBLE but disabled
              when the master switch is off, so an admin can see what the
              rules will be before turning it on - hiding them makes the
              switch feel like an unknown. */}
          <div className="md:col-span-2 rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-500/10 p-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={!!botForm.auto_approve_enabled}
                onChange={(e) => setBotForm((f) => ({ ...f, auto_approve_enabled: e.target.checked }))}
              />
              <span className="text-sm font-medium text-gray-800">{t("settings.autoApproveLabel")}</span>
            </label>
            <div className="text-xs text-gray-500 mt-1">{t("settings.autoApproveHint")}</div>

            <div className={`mt-4 ${botForm.auto_approve_enabled ? "" : "opacity-50 pointer-events-none"}`}>
              <label className="flex items-center gap-2 text-sm text-gray-700">
                <input
                  type="checkbox"
                  checked={!!botForm.auto_approve_ignore_hours}
                  onChange={(e) => setBotForm((f) => ({ ...f, auto_approve_ignore_hours: e.target.checked }))}
                />
                {t("settings.autoApproveIgnoreHours")}
              </label>
            </div>

            <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 ${botForm.auto_approve_enabled ? "" : "opacity-50 pointer-events-none"}`}>
              {/* The hours stay on screen but go inert when the limit is
                  off, rather than disappearing - so the window the owner
                  chose is still visible, and turning the limit back on
                  restores it instead of starting from a default. */}
              <div className={botForm.auto_approve_ignore_hours ? "opacity-40 pointer-events-none" : ""}>
                <label htmlFor="set-autoApproveFromHour" className="block text-xs text-gray-600 mb-1">{t("settings.autoApproveFromHour")}</label>
                <select id="set-autoApproveFromHour"
                  className="input input-sm"
                  value={botForm.auto_approve_from_hour ?? 9}
                  onChange={(e) => setBotForm((f) => ({ ...f, auto_approve_from_hour: Number(e.target.value) }))}
                >
                  {HOURS.map((h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
                </select>
              </div>
              <div className={botForm.auto_approve_ignore_hours ? "opacity-40 pointer-events-none" : ""}>
                <label htmlFor="set-autoApproveToHour" className="block text-xs text-gray-600 mb-1">{t("settings.autoApproveToHour")}</label>
                <select id="set-autoApproveToHour"
                  className="input input-sm"
                  value={botForm.auto_approve_to_hour ?? 23}
                  onChange={(e) => setBotForm((f) => ({ ...f, auto_approve_to_hour: Number(e.target.value) }))}
                >
                  {HOURS.map((h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="set-autoApproveMaxAmount" className="block text-xs text-gray-600 mb-1">{t("settings.autoApproveMaxAmount")}</label>
                <MoneyInput id="set-autoApproveMaxAmount"
                  small
                  value={botForm.auto_approve_max_amount ?? 0}
                  onChange={(v) => setBotForm((f) => ({ ...f, auto_approve_max_amount: v === "" ? 0 : Number(v) }))}
                />
                <div className="hint">{t("settings.autoApproveMaxAmountHint")}</div>
              </div>
              <div className="flex items-start pt-5">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={botForm.auto_approve_returning_only !== false}
                    onChange={(e) => setBotForm((f) => ({ ...f, auto_approve_returning_only: e.target.checked }))}
                  />
                  <span className="text-sm text-gray-700">{t("settings.autoApproveReturningOnly")}</span>
                </label>
              </div>
            </div>
            <div className={`text-xs text-gray-500 mt-3 ${botForm.auto_approve_enabled ? "" : "opacity-50"}`}>
              {t("settings.autoApproveWindowNote")}
            </div>
          </div>
          {botMsg && (
            <div className={`md:col-span-2 text-sm rounded-lg px-3 py-2 ${botMsg.type === "ok" ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" : "text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400"}`}>
              {botMsg.text}
            </div>
          )}
          <div className="md:col-span-2 flex gap-2">
            <button type="submit" disabled={savingBot || !botLoaded} className="btn-primary">
              {savingBot ? t("settings.saving") : t("settings.saveAndApply")}
            </button>
            <button type="button" disabled={restartingBot} className="btn-secondary" onClick={onRestartBot}>
              <RefreshCw size={14} /> {restartingBot ? "..." : t("settings.restartBot")}
            </button>
          </div>
        </form>
      </div>

      <AutoApprovalRateCard t={t} summary={botSaved} />

      <div className="card mb-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
              <Server size={15} />
            </span>
            <h3 className="font-bold text-gray-700">{t("settings.deployOtherServerTitle")}</h3>
          </div>
          <span className={`${remoteStatus.remote_mode ? "badge-success" : "badge-neutral"}`}>
            {remoteStatus.remote_mode ? t("settings.runningOn", { host: remoteStatus.remote_host }) : t("settings.runningHere")}
          </span>
        </div>
        <p className="text-xs text-gray-400 mb-4">
          {t("settings.deployDescription")}
        </p>
        {deployMsg && (
          <div className={`text-sm rounded-lg px-3 py-2 mb-4 whitespace-pre-wrap ${deployMsg.type === "ok" ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" : "text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400"}`}>
            {deployMsg.text}
          </div>
        )}

        {!remoteStatus.remote_mode ? (
          <form onSubmit={onDeployRemoteBot} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-secondServerIp" className="block text-sm text-gray-600 mb-1">{t("settings.secondServerIp")}</label>
              <input id="set-secondServerIp"
                className="input"
                dir="ltr"
                required
                placeholder="1.2.3.4"
                value={deployForm.host}
                onChange={(e) => setDeployForm((f) => ({ ...f, host: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="set-sshPort" className="block text-sm text-gray-600 mb-1">{t("settings.sshPort")}</label>
              <input id="set-sshPort"
                className="input"
                dir="ltr"
                type="number"
                value={deployForm.ssh_port}
                onChange={(e) => setDeployForm((f) => ({ ...f, ssh_port: Number(e.target.value) || 22 }))}
              />
            </div>
            <div>
              <label htmlFor="set-sshUsername" className="block text-sm text-gray-600 mb-1">{t("settings.sshUsername")}</label>
              <input id="set-sshUsername"
                className="input"
                dir="ltr"
                value={deployForm.ssh_username}
                onChange={(e) => setDeployForm((f) => ({ ...f, ssh_username: e.target.value }))}
              />
            </div>
            <div>
              <label htmlFor="set-sshPassword" className="block text-sm text-gray-600 mb-1">{t("settings.sshPassword")}</label>
              <input id="set-sshPassword"
                className="input"
                dir="ltr"
                type="password"
                required
                value={deployForm.ssh_password}
                onChange={(e) => setDeployForm((f) => ({ ...f, ssh_password: e.target.value }))}
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="set-panelPublicUrl" className="block text-sm text-gray-600 mb-1">{t("settings.panelPublicUrl")}</label>
              <input id="set-panelPublicUrl"
                className="input"
                dir="ltr"
                placeholder={t("settings.panelPublicUrlPlaceholder")}
                value={deployForm.panel_public_url}
                onChange={(e) => setDeployForm((f) => ({ ...f, panel_public_url: e.target.value }))}
              />
              <p className="hint">{t("settings.panelPublicUrlHint")}</p>
            </div>
            <div className="md:col-span-2">
              <button type="submit" disabled={deploying} className="btn-primary">
                {deploying ? t("settings.installing") : t("settings.installAndRun")}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={onStopRemoteBot} className="space-y-3">
            <div className="text-sm text-gray-600">
              {t("settings.serverLabel")} <span className="font-mono" dir="ltr">{remoteStatus.remote_host}:{remoteStatus.remote_ssh_port}</span>
              {remoteStatus.remote_deployed_at && (
                <span className="text-gray-400"> — {t("settings.installedAt", { value: formatDateTime(remoteStatus.remote_deployed_at, language) })}</span>
              )}
            </div>
            <div className="max-w-md">
              <label htmlFor="set-stopSshPasswordLabel" className="block text-sm text-gray-600 mb-1">{t("settings.stopSshPasswordLabel")}</label>
              <input id="set-stopSshPasswordLabel"
                className="input"
                dir="ltr"
                type="password"
                required
                value={stopPassword}
                onChange={(e) => setStopPassword(e.target.value)}
              />
            </div>
            <button type="submit" disabled={stopping} className="btn-secondary">
              {stopping ? t("settings.stopping") : t("settings.returnBotHere")}
            </button>
          </form>
        )}

        {remoteStatus.remote_status && (
          <details className="mt-4">
            <summary className="text-xs text-gray-400 cursor-pointer">{t("settings.lastOperationLog")}</summary>
            <pre className="text-xs text-gray-500 bg-gray-50 rounded-lg p-3 mt-2 whitespace-pre-wrap" dir="ltr">
              {remoteStatus.remote_status}
            </pre>
          </details>
        )}
      </div>
        </>
      )}

      {/* A level-2 Admin OR a level-3 Seller can have their own dedicated
          bot now (their customers connect to THEIR bot, and a Seller's own
          bot shows/charges their own resale price per package - see
          Packages.jsx's seller price editor) - only superadmin is excluded
          (they have the shared/global bot instead). */}
      {!isSuperadmin && <OwnBotCard t={t} />}
      {!isSuperadmin && <OwnAutoApproveCard t={t} />}
      </SettingsPanel>

      <SettingsPanel id="network" active={activeTab} visited={visitedTabs}>
      {isSuperadmin && (
      <>
      {isSuperadmin && <PanelSettingsLoadState t={t} loaded={settingsLoaded} error={settingsLoadError} onRetry={loadPanelSettings} />}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {isSuperadmin && (
        <div className="card mb-4">
          <div className="flex items-center gap-2 mb-4">
            <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
              <Server size={15} />
            </span>
            <h3 className="font-bold text-gray-700">{t("settings.panelPortTitle")}</h3>
          </div>
          <p className="text-xs text-gray-400 mb-4">
            {t("settings.panelPortDescription1")} <b dir="ltr">{portForm.panel_web_port || 80}</b> {t("settings.panelPortDescription2")}
          </p>

          {portMsg && (
            <div className={`text-sm rounded-lg px-3 py-2 mb-4 whitespace-pre-wrap ${portMsg.type === "ok" ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" : "text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400"}`}>
              {portMsg.text}
            </div>
          )}

          <div className="bg-gray-50 rounded-lg p-3 space-y-3">
            <div>
              <label htmlFor="set-newPort" className="block text-xs text-gray-500 mb-1">{t("settings.newPort")}</label>
              <input id="set-newPort"
                type="number"
                className="input"
                dir="ltr"
                value={newPort}
                onChange={(e) => setNewPort(e.target.value)}
              />
            </div>
            <button type="button" className="btn-primary w-full" disabled={changingPort || !settingsLoaded} onClick={onChangePort}>
              {changingPort ? t("settings.applyingPort") : t("settings.changePanelPort")}
            </button>
            {portForm.panel_port_changed_at && (
              <div className="text-xs text-gray-400">{t("settings.lastPortChange", { value: formatDateTime(portForm.panel_port_changed_at, language) })}</div>
            )}
          </div>
        </div>
      )}
      {isSuperadmin && <PanelTlsCard />}
      {isSuperadmin && (
        <div className="card mb-4">
          <div className="flex items-center gap-2 mb-4">
            <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
              <Server size={15} />
            </span>
            <h3 className="font-bold text-gray-700">{t("settings.subLinkBaseUrl")}</h3>
          </div>
          <form onSubmit={submitPublicUrl}>
            <input
              className="input"
              dir="ltr"
              placeholder="https://panel.example.com"
              value={payment.panel_public_url || ""}
              onChange={(e) => setPayment((p) => ({ ...p, panel_public_url: e.target.value }))}
            />
            <p className="hint">{t("settings.subLinkBaseUrlHint")}</p>
            {publicUrlMsg && (
              <div className={`text-sm rounded-lg px-3 py-2 mt-3 ${publicUrlMsg.type === "ok" ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" : "text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400"}`}>
                {publicUrlMsg.text}
              </div>
            )}
            <button type="submit" disabled={savingPublicUrl || !settingsLoaded} className="btn-primary mt-3">
              {savingPublicUrl ? t("settings.saving") : t("common.save")}
            </button>
          </form>
        </div>
      )}
      </div>
      </>
      )}
      </SettingsPanel>

      <SettingsPanel id="data" active={activeTab} visited={visitedTabs}>
      {!isSuperadmin && <OwnBackupCard t={t} />}
      {isSuperadmin && (
      <div className="card mb-4">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
              <DatabaseBackup size={15} />
            </span>
            <h3 className="font-bold text-gray-700">{t("settings.dbBackupTitle")}</h3>
          </div>
          <button className="btn-primary" disabled={runningBackup} onClick={onRunBackup}>
            {runningBackup ? t("settings.creatingBackup") : t("settings.getInstantBackup")}
          </button>
        </div>
        <p className="text-xs text-gray-400 mb-4">
          {t("settings.backupDescription")}
        </p>
        {backupMsg && (
          <div className={`text-sm rounded-lg px-3 py-2 mb-4 ${backupMsg.type === "ok" ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" : "text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400"}`}>
            {backupMsg.text}
          </div>
        )}
        <button
          type="button"
          className="w-full flex items-center justify-between border border-gray-100 rounded-xl px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 transition"
          onClick={() => setBackupsOpen((v) => !v)}
        >
          <span className="font-bold">{t("settings.backupListToggle", { count: backups.length })}</span>
          <ChevronDown size={16} className={`transition-transform ${backupsOpen ? "rotate-180" : ""}`} />
        </button>
        {backupsOpen && (
          <div className="space-y-2 mt-2">
            {backups.map((b) => (
              <div key={b.filename} className="flex items-center justify-between border border-gray-100 rounded-xl px-4 py-3">
                <div>
                  <div className="font-mono text-sm text-gray-800">{b.filename}</div>
                  <div className="hint">
                    {formatDateTime(b.created_at, language)} — {formatBytes(b.size_bytes)}
                  </div>
                </div>
                <button
                  className="btn-secondary"
                  disabled={downloadingFile === b.filename}
                  onClick={() => onDownloadBackup(b.filename)}
                >
                  <Download size={14} /> {downloadingFile === b.filename ? "..." : t("settings.download")}
                </button>
              </div>
            ))}
            {backups.length === 0 && <div className="text-center text-gray-400 py-6 text-sm">{t("settings.noBackupsYet")}</div>}
          </div>
        )}

      </div>
      )}
      {isSuperadmin && (
      <>
      <DbHealthCard t={t} language={language} />
      {isSuperadmin && (
        <div className="card mb-4 border-red-200 dark:border-red-500/40" role="region" aria-labelledby="settings-restore-title">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-7 h-7 rounded-lg bg-red-50 text-red-600 dark:bg-red-500/10 dark:text-red-400 flex items-center justify-center shrink-0">
              <Upload size={15} />
            </span>
            <h3 id="settings-restore-title" className="font-bold text-red-700 dark:text-red-400">{t("settings.restoreDbTitle")}</h3>
          </div>
          <p className="text-sm rounded-lg px-3 py-2 mb-3 text-red-700 bg-red-50 dark:bg-red-500/10 dark:text-red-300">{t("settings.restoreDangerWarning")}</p>
          <p className="text-xs text-gray-400 mb-3">
            {t("settings.restoreDbDescription1")}<span dir="ltr">.db.gz</span> {t("settings.restoreDbDescription2")} <span dir="ltr">.db</span>{t("settings.restoreDbDescription3")}
          </p>
          {restoreMsg && (
            <div className={`text-sm rounded-lg px-3 py-2 mb-3 ${restoreMsg.type === "ok" ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" : "text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400"}`}>
              {restoreMsg.text}
            </div>
          )}
          <label className={`btn-secondary inline-flex cursor-pointer ${restoring ? "opacity-60 pointer-events-none" : ""}`}>
            <Upload size={14} aria-hidden="true" /> {restoring ? t("settings.uploadingRestoring") : t("settings.selectBackupFile")}
            <input type="file" multiple className="sr-only" onChange={onRestoreFile} disabled={restoring}
              aria-label={t("settings.selectBackupFile")} />
          </label>
        </div>
      )}
      </>
      )}
      </SettingsPanel>

      <SettingsPanel id="security" active={activeTab} visited={visitedTabs}>
      {isSuperadmin && (
      <>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <div className="card">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
              <KeyRound size={15} />
            </span>
            <h3 className="font-bold text-gray-700">{t("settings.apiKeysTitle")}</h3>
          </div>
          <button className="btn-primary" onClick={() => { setKeyError(""); setKeyModalOpen(true); }}>
            <Plus size={16} /> {t("settings.newKey")}
          </button>
        </div>

        <div className="text-xs text-gray-500 bg-gray-50 dark:bg-slate-800/60 rounded-xl p-3 mb-4 space-y-1 min-w-0">
          <div>{t("settings.apiBaseUrl", { value: "" })}<span dir="ltr" className="font-mono break-all">{apiBase}</span></div>
          <div>{t("settings.requiredHeader")} <span className="font-mono">X-API-Key: &lt;key&gt;</span></div>
          <div>{t("settings.docsHint")}</div>
        </div>

        <div className="space-y-2">
          {keys.map((k) => (
            <div key={k.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border border-gray-100 dark:border-slate-800 rounded-xl px-4 py-3">
              <div className="min-w-0">
                <div className="font-medium text-gray-800 text-sm">{k.label}</div>
                <div className="flex flex-wrap items-center gap-1 mt-1">
                  <span className="badge-neutral">{t(`settings.apiKeyType.${k.key_type}`)}</span>
                  {k.owner_admin_username && (
                    <span className="text-xs text-gray-500">{t("settings.apiKeyOwner", { owner: k.owner_admin_username })}</span>
                  )}
                  {k.key_type === "tenant_integration" && !k.scope_enforced && (
                    <span className="text-xs text-amber-600">{t("settings.apiKeyPendingPhaseC")}</span>
                  )}
                </div>
                <div className="text-xs text-gray-500 dark:text-gray-400 font-mono mt-1 flex flex-wrap items-center gap-1 min-w-0">
                  <span dir="ltr" className="break-all" data-testid={`api-key-value-${k.id}`}>
                    {revealedKeys.has(k.id) ? k.key : maskSecret(k.key)}
                  </span>
                  <button type="button" onClick={() => toggleRevealKey(k.id)} aria-pressed={revealedKeys.has(k.id)}
                    aria-label={t(revealedKeys.has(k.id) ? "settings.hideApiKey" : "settings.showApiKey", { label: k.label })}
                    className="p-2 rounded-lg text-gray-400 hover:text-brand-600 hover:bg-gray-50 dark:hover:bg-slate-800">
                    {revealedKeys.has(k.id) ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                  </button>
                  <button type="button" onClick={() => onCopyKey(k.id, k.key)} aria-label={t("settings.copyApiKey", { label: k.label })}
                    className="p-2 rounded-lg text-gray-400 hover:text-brand-600 hover:bg-gray-50 dark:hover:bg-slate-800">
                    <Copy size={14} aria-hidden="true" />
                  </button>
                  {copiedId === k.id && <span role="status" className="text-emerald-600">{t("userDetail.copied")}</span>}
                </div>
                <div className="text-xs text-gray-300 mt-1">
                  {t("settings.createdLabel", { created: formatDateTime(k.created_at, language), lastUsed: k.last_used_at ? formatDateTime(k.last_used_at, language) : t("settings.neverUsed") })}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <span className={`${k.enabled ? "badge-success" : "badge-neutral"}`}>
                  {k.enabled ? t("status.active") : t("status.disabled")}
                </span>
                {k.key_type === "tenant_integration" && !k.enabled ? (
                  <button
                    className="btn-secondary"
                    onClick={() => onActivateKey(k.id)}
                    title={t("settings.activateKeyHint")}
                  >
                    <ShieldCheck size={14} /> {t("settings.activateKey")}
                  </button>
                ) : (
                  <button
                    className="btn-secondary"
                    onClick={() => onToggleKey(k.id)}
                    title={k.enabled ? t("settings.disableKey") : t("settings.enableKey")}
                    aria-label={`${k.enabled ? t("settings.disableKey") : t("settings.enableKey")}: ${k.label}`}
                  >
                    <Power size={14} />
                  </button>
                )}
                <button type="button" className="btn-danger" onClick={() => onDeleteKey(k.id)}
                  aria-label={t("settings.deleteApiKey", { label: k.label })}>
                  <Trash2 size={14} aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
          {keys.length === 0 && <div className="text-center text-gray-400 py-6 text-sm">{t("settings.noKeysYet")}</div>}
        </div>
      </div>

      <div className="card">
        <div className="flex items-center gap-2 mb-2">
          <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
            <ShieldAlert size={15} />
          </span>
          <h3 className="font-bold text-gray-700">{t("settings.packageNodeScopeTitle")}</h3>
        </div>
        <p className="text-xs text-gray-400 mb-4">{t("settings.packageNodeScopeDescription")}</p>

        {packageNodeScopeError && (
          <div className="text-xs text-rose-600 bg-rose-50 dark:bg-rose-500/10 rounded-lg px-3 py-2 mb-3">
            {packageNodeScopeError}
          </div>
        )}

        <div className="flex items-center justify-between">
          <span className={packageNodeScopeEnabled ? "badge-success" : "badge-neutral"}>
            {packageNodeScopeEnabled ? t("status.active") : t("status.disabled")}
          </span>
          {packageNodeScopeEnabled ? (
            <button className="btn-secondary" disabled={packageNodeScopeBusy} onClick={onDisablePackageNodeScope}>
              {t("settings.packageNodeScopeDisable")}
            </button>
          ) : (
            <button className="btn-primary" disabled={packageNodeScopeBusy} onClick={onEnablePackageNodeScope}>
              <ShieldCheck size={14} /> {t("settings.packageNodeScopeEnable")}
            </button>
          )}
        </div>
      </div>
      </div>
      <IpBansCard t={t} language={language} />
      </>
      )}
      </SettingsPanel>

      <SettingsPanel id="ops" active={activeTab} visited={visitedTabs}>
      {isSuperadmin && (
      <>
      {isSuperadmin && <PanelSettingsLoadState t={t} loaded={settingsLoaded} error={settingsLoadError} onRetry={loadPanelSettings} />}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {isSuperadmin && <PanelUpdateCard t={t} />}
      {isSuperadmin && <TimezoneCard t={t} />}
      {isSuperadmin && (
        <div className="card mb-4">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
                <Repeat size={15} />
              </span>
              <h3 className="font-bold text-gray-700">{t("settings.haTitle")}</h3>
            </div>
            <span
              className={
                !ha.ha_enabled
                  ? "badge-neutral"
                  : ha.ha_standby_active
                  ? "badge-warn"
                  : "badge-success"
              }
            >
              {!ha.ha_enabled
                ? t("settings.haDisabled")
                : ha.ha_standby_active
                ? t("settings.haFailoverActive")
                : ha.ha_mode === "primary"
                ? t("settings.haRolePrimary")
                : t("settings.haRoleStandby")}
            </span>
          </div>
          <p className="text-xs text-gray-400 mb-3">
            {t("settings.haDescription1")}{" "}
            <b>{t("settings.haDescription1Bold")}</b> {t("settings.haDescription1After")}
          </p>
          <p className="text-xs text-gray-400 mb-4">
            {t("settings.haDescription2")}
          </p>

          {ha.ha_standby_active && (
            <div className="text-sm text-amber-700 bg-amber-50 dark:bg-amber-500/10 dark:text-amber-400 rounded-lg px-3 py-3 mb-4 space-y-2">
              <div>
                {t("settings.haFailoverWarning", {
                  promotedAt: ha.ha_promoted_at ? t("settings.haFailoverPromotedAt", { value: formatDateTime(ha.ha_promoted_at, language) }) : "",
                })}
              </div>
              <button className="btn-secondary" disabled={resolvingHa} onClick={onResolveHa}>
                {resolvingHa ? "..." : t("settings.confirmResetFailover")}
              </button>
            </div>
          )}

          {haMsg && (
            <div className={`text-sm rounded-lg px-3 py-2 mb-4 ${haMsg.type === "ok" ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" : "text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400"}`}>
              {haMsg.text}
            </div>
          )}

          {!settingsLoaded && (
            <div className="text-sm text-gray-400 mb-3">{t("common.loading")}</div>
          )}
          <form onSubmit={submitHa} className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2 flex items-center gap-2">
              <input
                type="checkbox"
                id="ha_enabled"
                disabled={!settingsLoaded}
                checked={!!ha.ha_enabled}
                onChange={(e) => setHa((h) => ({ ...h, ha_enabled: e.target.checked }))}
              />
              <label htmlFor="ha_enabled" className="text-sm text-gray-600">{t("settings.haEnabledLabel")}</label>
            </div>
            <div>
              <label htmlFor="set-thisServerRole" className="block text-sm text-gray-600 mb-1">{t("settings.thisServerRole")}</label>
              <select id="set-thisServerRole"
                className="input"
                disabled={!settingsLoaded}
                value={ha.ha_mode || "standby"}
                onChange={(e) => setHa((h) => ({ ...h, ha_mode: e.target.value }))}
              >
                <option value="primary">{t("settings.roleOptionPrimary")}</option>
                <option value="standby">{t("settings.roleOptionStandby")}</option>
              </select>
            </div>
            <div>
              <label htmlFor="set-peerServerAddress" className="block text-sm text-gray-600 mb-1">{t("settings.peerServerAddress")}</label>
              <input id="set-peerServerAddress"
                className="input"
                dir="ltr"
                disabled={!settingsLoaded}
                placeholder="http://1.2.3.4:8000"
                value={ha.ha_peer_url || ""}
                onChange={(e) => setHa((h) => ({ ...h, ha_peer_url: e.target.value }))}
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="set-peerApiKey" className="block text-sm text-gray-600 mb-1">{t("settings.peerApiKey")}</label>
              <input id="set-peerApiKey"
                className="input"
                dir="ltr"
                disabled={!settingsLoaded}
                value={ha.ha_peer_api_key || ""}
                onChange={(e) => setHa((h) => ({ ...h, ha_peer_api_key: e.target.value }))}
              />
            </div>
            <div className="md:col-span-2 text-xs text-gray-500 bg-gray-50 rounded-xl p-3 space-y-1">
              <div>{t("settings.lastSuccessfulSync", { value: ha.ha_last_sync_at ? formatDateTime(ha.ha_last_sync_at, language) : "—" })}</div>
              <div>{t("settings.lastHealthCheck", { value: ha.ha_last_health_ok_at ? formatDateTime(ha.ha_last_health_ok_at, language) : "—" })}</div>
              {ha.ha_last_error && <div className="text-red-500">{t("settings.lastErrorLine", { value: ha.ha_last_error })}</div>}
            </div>
            <div className="md:col-span-2">
              <button type="submit" disabled={savingHa || !settingsLoaded} className="btn-primary">
                {savingHa ? t("settings.saving") : t("settings.saveHaSettings")}
              </button>
            </div>
          </form>
        </div>
      )}
      {isSuperadmin && <LicenseCard t={t} language={language} />}
      <ProvisioningCard t={t} language={language} />
      <WalletCard t={t} />
      </div>
      </>
      )}
      </SettingsPanel>


      <Modal open={keyModalOpen} onClose={() => setKeyModalOpen(false)} title={t("settings.createApiKeyModalTitle")}>
        <form onSubmit={submitKey} className="space-y-4">
          <div>
            <label htmlFor="set-labelField" className="block text-sm text-gray-600 mb-1">{t("settings.labelField")}</label>
            <input id="set-labelField" className="input" required value={newLabel} onChange={(e) => setNewLabel(e.target.value)} />
          </div>
          <div>
            <label htmlFor="set-apiKeyTypeLabel" className="block text-sm text-gray-600 mb-1">{t("settings.apiKeyTypeLabel")}</label>
            <select id="set-apiKeyTypeLabel" className="input" value={newKeyType} onChange={(e) => setNewKeyType(e.target.value)}>
              <option value="tenant_integration">{t("settings.apiKeyType.tenant_integration")}</option>
              <option value="global_integration">{t("settings.apiKeyType.global_integration")}</option>
            </select>
          </div>
          {newKeyType === "tenant_integration" ? (
            <>
              <div className="text-sm rounded-lg px-3 py-2 bg-amber-50 text-amber-700 dark:bg-amber-500/10 dark:text-amber-300">
                {t("settings.apiKeyTenantDisabledWarning")}
              </div>
              <div>
                <label htmlFor="set-apiKeyOwnerLabel" className="block text-sm text-gray-600 mb-1">{t("settings.apiKeyOwnerLabel")}</label>
                <select id="set-apiKeyOwnerLabel" className="input" required value={newOwnerAdminId} onChange={(e) => setNewOwnerAdminId(e.target.value)}>
                  <option value="">{t("settings.apiKeyOwnerPlaceholder")}</option>
                  {keyOwners.map((owner) => (
                    <option key={owner.id} value={owner.id}>{owner.username} ({owner.role})</option>
                  ))}
                </select>
              </div>
              <div>
                <div id="set-apiKeyCapabilities" className="block text-sm text-gray-600 mb-2">{t("settings.apiKeyCapabilitiesLabel")}</div>
                <div role="group" aria-labelledby="set-apiKeyCapabilities" className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {API_KEY_CAPABILITIES.map((capability) => (
                    <label key={capability} className="flex items-start gap-2 text-sm text-gray-600 rounded-lg border border-gray-100 px-3 py-2 cursor-pointer">
                      <input
                        type="checkbox"
                        className="mt-0.5"
                        checked={newCapabilities.includes(capability)}
                        onChange={() => toggleNewCapability(capability)}
                      />
                      <span>{t(`settings.apiKeyCapability.${capability}`)}</span>
                    </label>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="text-sm rounded-lg px-3 py-2 bg-red-50 text-red-700 dark:bg-red-500/10 dark:text-red-300">
              {t("settings.apiKeyGlobalWarning")}
            </div>
          )}
          {keyError && <div className="text-sm text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400 rounded-lg px-3 py-2">{keyError}</div>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setKeyModalOpen(false)}>
              {t("common.cancel")}
            </button>
            <button type="submit" disabled={savingKey} className="btn-primary">
              {savingKey ? t("settings.creatingKey") : t("settings.createKey")}
            </button>
          </div>
        </form>
      </Modal>
    </Layout>
  );
}

// ---------------------------------------------------------------------
// Self-contained (own fetch/state) so they can be dropped into the "bot"/
// "data" tabs above without wiring their state into the giant Settings()
// component - a level-2 Admin's OWN dedicated bot and OWN scoped backup
// (3-tier hierarchy feature, see routers/telegram_bot_settings.py's
// /my-bot and routers/backup.py's my_router).

function OwnBotCard({ t }) {
  const [status, setStatus] = useState(null);
  const [token, setToken] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [enabled, setEnabled] = useState(true);
  const [onboarding, setOnboarding] = useState({ required_channel_id: "", required_channel_url: "", customer_terms_text: "" });
  const [saving, setSaving] = useState(false);
  const [restarting, setRestarting] = useState(false);
  const [msg, setMsg] = useState(null);

  // Restart only: nothing on the form is sent or saved, and the drafts on
  // screen are kept - only the status line is refreshed afterwards.
  const restart = async () => {
    if (restarting) return;
    setRestarting(true);
    setMsg(null);
    try {
      await restartMyBot();
      setMsg({ type: "info", text: t("settings.myBotRestartRequested") });
      for (let i = 0; i < 5; i += 1) {
        await new Promise((r) => setTimeout(r, 2000));
        const res = await fetchMyBot();
        setStatus((s) => ({ ...s, running: res.data.running, last_error: res.data.last_error, bot_username: res.data.bot_username }));
        if (res.data.running) {
          setMsg({ type: "ok", text: t("settings.myBotRestarted") });
          return;
        }
      }
    } catch (err) {
      setMsg({ type: "err", text: err?.response?.data?.detail || t("settings.myBotRestartError") });
    } finally {
      setRestarting(false);
    }
  };

  const load = () =>
    fetchMyBot().then((res) => {
      setStatus(res.data);
      setToken(res.data.bot_token || "");
      setEnabled(res.data.enabled);
      setOnboarding({ required_channel_id: res.data.required_channel_id || "", required_channel_url: res.data.required_channel_url || "", customer_terms_text: res.data.customer_terms_text || "" });
    });

  useEffect(() => {
    load();
  }, []);

  const save = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const res = await updateMyBot({ bot_token: token, enabled, ...onboarding });
      setStatus(res.data);
      setMsg({ type: "ok", text: t("settings.myBotSaved") });
    } catch (err) {
      setMsg({ type: "err", text: err?.response?.data?.detail || t("settings.myBotSaveError") });
    } finally {
      setSaving(false);
    }
  };

  if (!status) return null;

  return (
    <div className="card mb-4">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
            <Bot size={15} />
          </span>
          <h3 className="font-bold text-gray-700">{t("settings.myBotTitle")}</h3>
        </div>
        <span className={`${status.running ? "badge-success" : "badge-neutral"}`}>
          {status.running ? t("settings.botActiveStatus", { username: status.bot_username || "" }) : t("settings.botInactiveStatus")}
        </span>
      </div>
      <p className="text-xs text-gray-400 mb-4">{t("settings.myBotDescription")}</p>
      {!status.telegram_id_linked && (
        <div className="text-xs text-amber-600 bg-amber-50 dark:bg-amber-500/10 dark:text-amber-400 rounded-lg px-3 py-2 mb-4">{t("settings.myBotNoTelegramLinked")}</div>
      )}
      {status.last_error && <div className="text-sm text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400 rounded-lg px-3 py-2 mb-4">{status.last_error}</div>}
      <div className="space-y-3">
        <div>
          <label htmlFor="set-myBotToken" className="block text-sm text-gray-600 mb-1">{t("settings.botToken")}</label>
          <div className="relative">
            <input id="set-myBotToken"
              className="input pl-10"
              dir="ltr"
              type={showToken ? "text" : "password"}
              placeholder="123456789:AAxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx"
              value={token}
              onChange={(e) => setToken(e.target.value)}
            />
            <button
              type="button"
              className="absolute left-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-brand-600"
              onClick={() => setShowToken((v) => !v)}
              aria-label={showToken ? t("settings.hide") : t("settings.show")}
              aria-pressed={showToken}
              aria-controls="set-myBotToken"
            >
              {showToken ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-600">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          {t("settings.myBotEnabled")}
        </label>
        <div className="space-y-3 rounded-lg border border-gray-200 dark:border-gray-700 p-3">
            <div className="hint">{t("settings.myBotOnboardingHint")}</div>
            <label className="block text-sm text-gray-600">
              {t("settings.requiredChannelId")}
              <input className="input mt-1" dir="ltr" maxLength={255} placeholder="@my_channel or -1001234567890" value={onboarding.required_channel_id} onChange={(e) => setOnboarding((v) => ({ ...v, required_channel_id: e.target.value }))} />
            </label>
            <div className="hint">{t("settings.requiredChannelHint")}</div>
            <label className="block text-sm text-gray-600">
              {t("settings.requiredChannelUrl")}
              <input className="input mt-1" dir="ltr" maxLength={500} placeholder="https://t.me/my_channel" value={onboarding.required_channel_url} onChange={(e) => setOnboarding((v) => ({ ...v, required_channel_url: e.target.value }))} />
            </label>
            <label className="block text-sm text-gray-600">
              {t("settings.customerTerms")}
              <textarea className="input mt-1 min-h-40" maxLength={3500} rows={8} value={onboarding.customer_terms_text} onChange={(e) => setOnboarding((v) => ({ ...v, customer_terms_text: e.target.value }))} placeholder={t("settings.customerTermsPlaceholder")} />
            </label>
            <div className="hint">{t("settings.customerTermsHint")}</div>
        </div>
        {msg && (
          <div role={msg.type === "err" ? "alert" : "status"} className={`text-sm rounded-lg px-3 py-2 ${msg.type === "ok" ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" : msg.type === "info" ? "text-sky-700 bg-sky-50 dark:bg-sky-500/10 dark:text-sky-300" : "text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400"}`}>
            {msg.text}
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-primary" disabled={saving || restarting} onClick={save}>
            {saving ? t("common.saving") : t("settings.saveAndRestartMyBot")}
          </button>
          {status.enabled && (
            <button type="button" className="btn-secondary" disabled={saving || restarting} onClick={restart}>
              {restarting ? t("settings.myBotRestarting") : t("settings.restartMyBot")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// Per-Admin/Seller override of «تایید خودکار رسید» (see
// services/auto_approve.py, models.AdminUser.own_auto_approve_enabled) -
// independent card/save action from OwnBotCard above so saving one never
// touches the other's fields. `configured` tracks whether this reseller
// has ever saved their own override (enabled !== null) - while
// unconfigured, their customers' receipts follow the shared bot's global
// setting exactly like before this existed, and the card shows that
// plainly instead of a misleading unchecked box.
function OwnAutoApproveCard({ t }) {
  const [status, setStatus] = useState(null);
  const [enabled, setEnabled] = useState(false);
  const [ignoreHours, setIgnoreHours] = useState(false);
  const [fromHour, setFromHour] = useState(9);
  const [toHour, setToHour] = useState(23);
  const [maxAmount, setMaxAmount] = useState(0);
  const [returningOnly, setReturningOnly] = useState(true);
  const [saving, setSaving] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [msg, setMsg] = useState(null);

  const applyStatus = (data) => {
    setStatus(data);
    setEnabled(data.enabled === true);
    setIgnoreHours(!!data.ignore_hours);
    setFromHour(data.from_hour ?? 9);
    setToHour(data.to_hour ?? 23);
    setMaxAmount(data.max_amount ?? 0);
    setReturningOnly(data.returning_only !== false);
  };

  useEffect(() => {
    fetchMyAutoApprove().then((res) => applyStatus(res.data)).catch(() => {});
  }, []);

  const save = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const res = await updateMyAutoApprove({
        enabled,
        ignore_hours: ignoreHours,
        from_hour: fromHour,
        to_hour: toHour,
        max_amount: maxAmount,
        returning_only: returningOnly,
      });
      applyStatus(res.data);
      setMsg({ type: "ok", text: t("settings.myAutoApproveSaved") });
    } catch (err) {
      setMsg({ type: "err", text: err?.response?.data?.detail || t("settings.myAutoApproveSaveError") });
    } finally {
      setSaving(false);
    }
  };

  const resetToDefault = async () => {
    setResetting(true);
    setMsg(null);
    try {
      const res = await updateMyAutoApprove({ enabled: null });
      applyStatus(res.data);
      setMsg({ type: "ok", text: t("settings.myAutoApproveReset") });
    } catch (err) {
      setMsg({ type: "err", text: err?.response?.data?.detail || t("settings.myAutoApproveSaveError") });
    } finally {
      setResetting(false);
    }
  };

  if (!status) return null;
  const configured = status.enabled !== null;

  return (
    <div className="card mb-4">
      <div className="flex items-center gap-2 mb-4">
        <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
          <ShieldCheck size={15} />
        </span>
        <h3 className="font-bold text-gray-700">{t("settings.myAutoApproveTitle")}</h3>
      </div>
      <p className="text-xs text-gray-400 mb-4">{t("settings.myAutoApproveDescription")}</p>
      <div className="text-xs text-sky-600 bg-sky-50 dark:bg-sky-500/10 dark:text-sky-400 rounded-lg px-3 py-2 mb-4">
        {configured ? t("settings.myAutoApproveConfiguredHint") : t("settings.myAutoApproveFollowingSharedHint")}
      </div>

      <div className="rounded-xl border border-amber-200 dark:border-amber-500/30 bg-amber-50/60 dark:bg-amber-500/10 p-4">
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
          <span className="text-sm font-medium text-gray-800">{t("settings.autoApproveLabel")}</span>
        </label>
        <div className="text-xs text-gray-500 mt-1">{t("settings.autoApproveHint")}</div>

        <div className={`mt-4 ${enabled ? "" : "opacity-50 pointer-events-none"}`}>
          <label className="flex items-center gap-2 text-sm text-gray-700">
            <input type="checkbox" checked={ignoreHours} onChange={(e) => setIgnoreHours(e.target.checked)} />
            {t("settings.autoApproveIgnoreHours")}
          </label>
        </div>

        <div className={`grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4 ${enabled ? "" : "opacity-50 pointer-events-none"}`}>
          <div className={ignoreHours ? "opacity-40 pointer-events-none" : ""}>
            <label htmlFor="set-autoApproveFromHour-2" className="block text-xs text-gray-600 mb-1">{t("settings.autoApproveFromHour")}</label>
            <select id="set-autoApproveFromHour-2" className="input input-sm" value={fromHour} onChange={(e) => setFromHour(Number(e.target.value))}>
              {HOURS.map((h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
            </select>
          </div>
          <div className={ignoreHours ? "opacity-40 pointer-events-none" : ""}>
            <label htmlFor="set-autoApproveToHour-2" className="block text-xs text-gray-600 mb-1">{t("settings.autoApproveToHour")}</label>
            <select id="set-autoApproveToHour-2" className="input input-sm" value={toHour} onChange={(e) => setToHour(Number(e.target.value))}>
              {HOURS.map((h) => <option key={h} value={h}>{String(h).padStart(2, "0")}:00</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="set-autoApproveMaxAmount-2" className="block text-xs text-gray-600 mb-1">{t("settings.autoApproveMaxAmount")}</label>
            <MoneyInput id="set-autoApproveMaxAmount-2" small value={maxAmount} onChange={(v) => setMaxAmount(v === "" ? 0 : Number(v))} />
            <div className="hint">{t("settings.autoApproveMaxAmountHint")}</div>
          </div>
          <div className="flex items-start pt-5">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={returningOnly} onChange={(e) => setReturningOnly(e.target.checked)} />
              <span className="text-sm text-gray-700">{t("settings.autoApproveReturningOnly")}</span>
            </label>
          </div>
        </div>
        <div className={`text-xs text-gray-500 mt-3 ${enabled ? "" : "opacity-50"}`}>{t("settings.autoApproveWindowNote")}</div>
      </div>

      {msg && (
        <div className={`text-sm rounded-lg px-3 py-2 mt-4 ${msg.type === "ok" ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" : "text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400"}`}>
          {msg.text}
        </div>
      )}
      <div className="flex items-center gap-2 mt-4">
        <button type="button" className="btn-primary" disabled={saving} onClick={save}>
          {saving ? t("common.saving") : t("settings.myAutoApproveSave")}
        </button>
        {configured && (
          <button type="button" className="btn-secondary" disabled={resetting} onClick={resetToDefault}>
            {resetting ? t("common.saving") : t("settings.myAutoApproveResetButton")}
          </button>
        )}
      </div>
    </div>
  );
}

// services/ip_guard.py's block list - self-contained (own fetch/state) like
// OwnBotCard above. Superadmin-only in practice (it only renders inside the
// "server" tab, which is itself hidden from anyone else - see
// ALL_SETTINGS_TABS), but the fetch would 403 for a non-superadmin anyway
// (routers/ip_bans.py), so nothing relies on that alone.
function IpBansCard({ t, language }) {
  const confirm = useConfirm();
  const [bans, setBans] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [newIp, setNewIp] = useState("");
  const [newReason, setNewReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  const load = () => {
    setLoading(true);
    fetchIpBans()
      .then((res) => {
        setBans(res.data);
        setLoadError(false);
      })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, []);

  const onUnban = async (ip) => {
    if (!(await confirm({ message: t("ipBans.confirmUnban"), danger: true }))) return;
    removeIpBan(ip).then(load);
  };

  const submitBan = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSaveError("");
    try {
      await addIpBan(newIp.trim(), newReason.trim());
      setModalOpen(false);
      setNewIp("");
      setNewReason("");
      load();
    } catch (err) {
      setSaveError(err?.response?.data?.detail || t("ipBans.saveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="card mb-4">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
            <ShieldAlert size={15} />
          </span>
          <h3 className="font-bold text-gray-700">{t("ipBans.title")}</h3>
        </div>
        <button type="button" className="btn-primary" onClick={() => setModalOpen(true)}>
          <Plus size={16} /> {t("ipBans.addButton")}
        </button>
      </div>
      <p className="text-xs text-gray-400 mb-4">{t("ipBans.subtitle")}</p>

      {loadError && (
        <div className="text-sm text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400 rounded-lg px-3 py-2 mb-4">{t("ipBans.loadError")}</div>
      )}

      {/* دسکتاپ: جدول - از md به بالا نمایش داده می‌شود */}
      <div className="hidden md:block table-wrap !mx-0">
        <table>
          <thead>
            <tr>
              <th>{t("ipBans.colIp")}</th>
              <th>{t("ipBans.colReason")}</th>
              <th>{t("ipBans.colHitCount")}</th>
              <th>{t("ipBans.colSource")}</th>
              <th>{t("ipBans.colBannedAt")}</th>
              <th>{t("ipBans.colAction")}</th>
            </tr>
          </thead>
          <tbody>
            {bans.map((b) => (
              <tr key={b.ip}>
                <td className="font-mono text-gray-800 dark:text-gray-100" dir="ltr">{b.ip}</td>
                <td className="text-gray-500 dark:text-gray-400">{b.reason || "-"}</td>
                <td className="text-gray-500 dark:text-gray-400">{b.hit_count ?? "-"}</td>
                <td>
                  <span className={`badge ${b.is_manual ? "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400" : "bg-purple-50 text-purple-600 dark:bg-purple-500/10 dark:text-purple-400"}`}>
                    {b.is_manual ? t("ipBans.sourceManual") : t("ipBans.sourceAuto")}
                  </span>
                </td>
                <td className="text-gray-500 dark:text-gray-400">{b.banned_at ? formatDateTime(b.banned_at, language) : "-"}</td>
                <td>
                  <button className="btn-secondary" onClick={() => onUnban(b.ip)}>
                    <Trash2 size={14} /> {t("ipBans.unban")}
                  </button>
                </td>
              </tr>
            ))}
            {!loading && bans.length === 0 && (
              <tr>
                <td colSpan={6} className="empty-state">{t("ipBans.empty")}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* موبایل: کارت - زیر md نمایش داده می‌شود */}
      <div className="md:hidden divide-y divide-gray-100 dark:divide-slate-800 -mx-4">
        {bans.map((b) => (
          <div key={b.ip} className="px-4 py-3">
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-gray-800 dark:text-gray-100 text-sm" dir="ltr">{b.ip}</span>
              <span className={`badge ${b.is_manual ? "bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-400" : "bg-purple-50 text-purple-600 dark:bg-purple-500/10 dark:text-purple-400"}`}>
                {b.is_manual ? t("ipBans.sourceManual") : t("ipBans.sourceAuto")}
              </span>
            </div>
            {b.reason && <div className="text-xs text-gray-500 dark:text-gray-400 mt-1">{b.reason}</div>}
            <div className="flex items-center justify-between mt-2">
              <span className="text-xs text-gray-400">
                {b.banned_at ? formatDateTime(b.banned_at, language) : "-"}
                {b.hit_count != null && ` · ${b.hit_count}`}
              </span>
              <button className="btn-secondary" onClick={() => onUnban(b.ip)}>
                <Trash2 size={14} /> {t("ipBans.unban")}
              </button>
            </div>
          </div>
        ))}
        {!loading && bans.length === 0 && <div className="empty-state">{t("ipBans.empty")}</div>}
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={t("ipBans.addModalTitle")}>
        <form onSubmit={submitBan} className="space-y-4">
          <div>
            <label htmlFor="set-ipField" className="block text-sm text-gray-600 mb-1">{t("ipBans.ipField")}</label>
            <input id="set-ipField" className="input" dir="ltr" required value={newIp} onChange={(e) => setNewIp(e.target.value)} />
          </div>
          <div>
            <label htmlFor="set-reasonField" className="block text-sm text-gray-600 mb-1">{t("ipBans.reasonField")}</label>
            <input id="set-reasonField" className="input" value={newReason} onChange={(e) => setNewReason(e.target.value)} />
          </div>
          {saveError && <div className="text-sm text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400 rounded-lg px-3 py-2">{saveError}</div>}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn-secondary" onClick={() => setModalOpen(false)}>
              {t("common.cancel")}
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? t("ipBans.saving") : t("ipBans.save")}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

// Shared چند شماره کارت UI - used both by the global (superadmin) payment
// card below and by OwnPaymentCard (level-2 Admin/level-3 Seller's own
// pool) - same three modes either way (see services/payment_cards.py's
// module docstring), just pointed at a different pool via the fetch*/
// create*/update*/delete*/activate* functions passed in as props.
function PaymentCardsManager({
  t, cards, mode, activeCardId, threshold,
  onSaveModeThreshold, savingModeThreshold,
  onAdd, onDelete, onActivate, onToggleActive, onSetApprovalId,
}) {
  const [newNumber, setNewNumber] = useState("");
  const [newHolder, setNewHolder] = useState("");
  const [newApprovalId, setNewApprovalId] = useState("");
  const [adding, setAdding] = useState(false);
  const [localMode, setLocalMode] = useState(mode || "manual");
  const [localThreshold, setLocalThreshold] = useState(threshold || "");
  const [busyId, setBusyId] = useState(null);
  // Per-card approval id being edited right now - keyed by card id, so
  // typing in one card's box doesn't affect any other's. Seeded lazily
  // from each card's own approval_telegram_id the first time it's touched
  // (see the input's value fallback below), not on every render, so a
  // background reload while the admin is mid-edit doesn't stomp on what
  // they're typing.
  const [approvalDrafts, setApprovalDrafts] = useState({});

  useEffect(() => setLocalMode(mode || "manual"), [mode]);
  useEffect(() => setLocalThreshold(threshold || ""), [threshold]);

  const submitAdd = async (e) => {
    e.preventDefault();
    if (!newNumber.trim()) return;
    setAdding(true);
    try {
      const approvalId = newApprovalId.trim();
      await onAdd({
        card_number: newNumber.trim(),
        card_holder: newHolder.trim() || null,
        approval_telegram_id: approvalId ? Number(approvalId) : null,
      });
      setNewNumber("");
      setNewHolder("");
      setNewApprovalId("");
    } finally {
      setAdding(false);
    }
  };

  const saveApprovalId = async (cardId) => {
    const raw = (approvalDrafts[cardId] ?? "").trim();
    setBusyId(cardId);
    try {
      await onSetApprovalId(cardId, raw ? Number(raw) : null);
      setApprovalDrafts((d) => {
        const next = { ...d };
        delete next[cardId];
        return next;
      });
    } finally {
      setBusyId(null);
    }
  };

  const withBusy = (id, fn) => async () => {
    setBusyId(id);
    try {
      await fn();
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="mt-6 pt-6 border-t border-gray-100">
      <h4 className="font-bold text-gray-700 text-sm mb-1">{t("settings.multiCardTitle")}</h4>
      <p className="text-xs text-gray-400 mb-1">{t("settings.multiCardHint")}</p>
      <p className="text-xs text-gray-400 mb-4">{t("settings.cardApprovalIdHint")}</p>

      <div className="flex flex-wrap items-end gap-3 mb-4">
        <div>
          <label htmlFor="set-cardModeLabel" className="block text-xs text-gray-500 mb-1">{t("settings.cardModeLabel")}</label>
          <select id="set-cardModeLabel" className="input w-auto" value={localMode} onChange={(e) => setLocalMode(e.target.value)}>
            <option value="manual">{t("settings.cardModeManual")}</option>
            <option value="rotate">{t("settings.cardModeRotate")}</option>
            <option value="threshold">{t("settings.cardModeThreshold")}</option>
          </select>
        </div>
        {localMode === "threshold" && (
          <div>
            <label htmlFor="set-cardThresholdLabel" className="block text-xs text-gray-500 mb-1">{t("settings.cardThresholdLabel")}</label>
            <MoneyInput id="set-cardThresholdLabel"
              className="w-auto"
              placeholder={t("settings.cardThresholdPlaceholder")}
              value={localThreshold}
              onChange={setLocalThreshold}
            />
          </div>
        )}
        <button
          type="button"
          className="btn-secondary text-sm"
          disabled={savingModeThreshold}
          onClick={() => onSaveModeThreshold(localMode, localThreshold ? Number(localThreshold) : null)}
        >
          {savingModeThreshold ? t("settings.saving") : t("settings.cardModeSave")}
        </button>
      </div>
      {localMode === "threshold" && (
        <p className="text-xs text-gray-400 mb-4">{t("settings.cardThresholdHint")}</p>
      )}

      <div className="space-y-2 mb-4">
        {(!cards || cards.length === 0) && (
          <p className="text-xs text-gray-400">{t("settings.noCardsYet")}</p>
        )}
        {(cards || []).map((c) => (
          <div
            key={c.id}
            className={`rounded-lg border px-3 py-2 ${
              c.id === activeCardId
                ? "border-brand-300 bg-brand-50/40 dark:border-brand-500/40 dark:bg-brand-500/10"
                : "border-gray-200 dark:border-slate-700"
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <input
                  type="radio"
                  name="activePaymentCard"
                  checked={c.id === activeCardId}
                  disabled={!c.is_active || busyId === c.id}
                  onChange={withBusy(c.id, () => onActivate(c.id))}
                />
                <div>
                  <div className="text-sm font-mono" dir="ltr">{c.card_number}</div>
                  {c.card_holder && <div className="text-xs text-gray-400">{c.card_holder}</div>}
                </div>
                {c.id === activeCardId && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
                    {t("settings.cardActiveBadge")}
                  </span>
                )}
                {!c.is_active && (
                  <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-400 dark:bg-slate-800 dark:text-gray-500">
                    {t("settings.cardDisabledBadge")}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                {localMode === "threshold" && (
                  <span className="text-xs text-gray-400" dir="ltr">
                    {(c.accumulated_amount || 0).toLocaleString()} / {threshold ? Number(threshold).toLocaleString() : "-"}
                  </span>
                )}
                <button
                  type="button"
                  className="text-xs text-gray-500 hover:text-gray-700"
                  disabled={busyId === c.id}
                  onClick={withBusy(c.id, () => onToggleActive(c))}
                >
                  {c.is_active ? t("settings.cardDeactivate") : t("settings.cardActivateToggle")}
                </button>
                <button
                  type="button"
                  className="text-red-500 hover:text-red-600"
                  disabled={busyId === c.id}
                  onClick={withBusy(c.id, () => onDelete(c.id))}
                  title={t("settings.cardDelete")}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
            <div className="flex items-center gap-2 mt-2 pt-2 border-t border-gray-100">
              <label htmlFor="set-cardApprovalIdLabel" className="text-xs text-gray-500 whitespace-nowrap">{t("settings.cardApprovalIdLabel")}</label>
              <input id="set-cardApprovalIdLabel"
                type="text"
                inputMode="numeric"
                dir="ltr"
                className="input input-sm w-40"
                placeholder={t("settings.cardApprovalIdPlaceholder")}
                value={approvalDrafts[c.id] ?? (c.approval_telegram_id ?? "")}
                onChange={(e) => setApprovalDrafts((d) => ({ ...d, [c.id]: e.target.value }))}
              />
              <button
                type="button"
                className="btn-secondary text-xs px-2 py-1"
                disabled={busyId === c.id}
                onClick={() => saveApprovalId(c.id)}
              >
                {t("settings.cardApprovalIdSave")}
              </button>
            </div>
          </div>
        ))}
      </div>

      <form onSubmit={submitAdd} className="flex flex-wrap gap-2 items-end">
        <div>
          <label htmlFor="set-cardNumber-2" className="block text-xs text-gray-500 mb-1">{t("settings.cardNumber")}</label>
          <input id="set-cardNumber-2"
            className="input"
            dir="ltr"
            placeholder="6037-XXXX-XXXX-XXXX"
            value={newNumber}
            onChange={(e) => setNewNumber(e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="set-cardHolder-2" className="block text-xs text-gray-500 mb-1">{t("settings.cardHolder")}</label>
          <input id="set-cardHolder-2" className="input" value={newHolder} onChange={(e) => setNewHolder(e.target.value)} />
        </div>
        <div>
          <label htmlFor="set-cardApprovalIdLabel-2" className="block text-xs text-gray-500 mb-1">{t("settings.cardApprovalIdLabel")}</label>
          <input id="set-cardApprovalIdLabel-2"
            type="text"
            inputMode="numeric"
            dir="ltr"
            className="input"
            placeholder={t("settings.cardApprovalIdPlaceholder")}
            value={newApprovalId}
            onChange={(e) => setNewApprovalId(e.target.value)}
          />
        </div>
        <button type="submit" className="btn-primary text-sm" disabled={adding}>
          <Plus size={14} className="inline -mt-0.5 ml-1" />
          {t("settings.addCard")}
        </button>
      </form>
    </div>
  );
}

// This Admin's/Seller's OWN card-to-card payment info, shown to customers
// in THEIR OWN bot instead of the superadmin's global card (see routers/
// panel_settings.py's my_payment_router and models.AdminUser.
// own_payment_card_number's docstring). Any field left blank here falls
// back to the panel-wide default automatically - no need to duplicate the
// support text or leave a field "wrong" just to have something in it.
function OwnPaymentCard({ t }) {
  const confirm = useConfirm();
  const [form, setForm] = useState({ payment_card_number: "", payment_card_holder: "", payment_instructions: "", topup_presets: "", support_contact_text: "" });
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState(null);

  const load = () =>
    fetchMyPayment().then((res) => {
      setForm(res.data);
      setLoaded(true);
    });

  useEffect(() => {
    load();
  }, []);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const save = async () => {
    setSaving(true);
    setMsg(null);
    try {
      const res = await updateMyPayment(form);
      setForm(res.data);
      setMsg({ type: "ok", text: t("settings.myPaymentSaved") });
    } catch (err) {
      setMsg({ type: "err", text: err?.response?.data?.detail || t("settings.myPaymentSaveError") });
    } finally {
      setSaving(false);
    }
  };

  // This Admin's/Seller's own چند شماره کارت pool - same shape as the
  // global one on the superadmin's page, see PaymentCardsManager.
  const [savingCardMode, setSavingCardMode] = useState(false);
  const reloadCards = async () => {
    const res = await fetchMyPayment();
    setForm(res.data);
  };
  const saveCardModeThreshold = async (mode, threshold) => {
    setSavingCardMode(true);
    try {
      const res = await updateMyPayment({ payment_card_mode: mode, payment_card_switch_threshold: threshold });
      setForm(res.data);
    } finally {
      setSavingCardMode(false);
    }
  };
  const addCard = async (data) => {
    await createMyPaymentCard(data);
    await reloadCards();
  };
  const deleteCard = async (id) => {
    if (!(await confirm({ message: t("settings.confirmDeleteCard"), danger: true }))) return;
    await deleteMyPaymentCard(id);
    await reloadCards();
  };
  const activateCard = async (id) => {
    const res = await activateMyPaymentCard(id);
    setForm(res.data);
  };
  const toggleCardActive = async (card) => {
    await updateMyPaymentCard(card.id, { is_active: !card.is_active });
    await reloadCards();
  };
  const setCardApprovalId = async (cardId, approvalId) => {
    await updateMyPaymentCard(cardId, { approval_telegram_id: approvalId });
    await reloadCards();
  };

  if (!loaded) return null;

  return (
    <div className="card mb-4">
      <div className="flex items-center gap-2 mb-4">
        <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
          <CreditCard size={15} />
        </span>
        <h3 className="font-bold text-gray-700">{t("settings.myPaymentTitle")}</h3>
      </div>
      <p className="text-xs text-gray-400 mb-4">{t("settings.myPaymentDescription")}</p>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="set-cardNumber-3" className="block text-sm text-gray-600 mb-1">{t("settings.cardNumber")}</label>
          <input id="set-cardNumber-3"
            className="input"
            dir="ltr"
            placeholder="6037-XXXX-XXXX-XXXX"
            value={form.payment_card_number || ""}
            onChange={(e) => set("payment_card_number", e.target.value)}
          />
        </div>
        <div>
          <label htmlFor="set-cardHolder-3" className="block text-sm text-gray-600 mb-1">{t("settings.cardHolder")}</label>
          <input id="set-cardHolder-3"
            className="input"
            value={form.payment_card_holder || ""}
            onChange={(e) => set("payment_card_holder", e.target.value)}
          />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="set-extraInstructions-2" className="block text-sm text-gray-600 mb-1">{t("settings.extraInstructions")}</label>
          <textarea id="set-extraInstructions-2"
            className="input"
            rows={2}
            placeholder={t("settings.extraInstructionsPlaceholder")}
            value={form.payment_instructions || ""}
            onChange={(e) => set("payment_instructions", e.target.value)}
          />
        </div>
        <div className="md:col-span-2">
          <label htmlFor="set-topupPresets-2" className="block text-sm text-gray-600 mb-1">{t("settings.topupPresets")}</label>
          <input id="set-topupPresets-2"
            className="input"
            dir="ltr"
            placeholder="50000, 100000, 200000"
            value={form.topup_presets || ""}
            onChange={(e) => set("topup_presets", e.target.value)}
          />
          <p className="hint">{t("settings.topupPresetsHint")}</p>
        </div>
        <div className="md:col-span-2">
          <label htmlFor="set-supportContactLabel" className="block text-sm text-gray-600 mb-1">{t("settings.supportContactLabel")}</label>
          <textarea id="set-supportContactLabel"
            className="input"
            rows={2}
            placeholder={t("settings.supportContactPlaceholder")}
            value={form.support_contact_text || ""}
            onChange={(e) => set("support_contact_text", e.target.value)}
          />
          <p className="hint">{t("settings.supportContactHint")}</p>
        </div>
        {msg && (
          <div className={`md:col-span-2 text-sm rounded-lg px-3 py-2 ${msg.type === "ok" ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" : "text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400"}`}>
            {msg.text}
          </div>
        )}
        <div className="md:col-span-2">
          <button type="button" disabled={saving} className="btn-primary" onClick={save}>
            {saving ? t("settings.saving") : t("settings.savePaymentAndSupport")}
          </button>
        </div>
      </div>

      <PaymentCardsManager
        t={t}
        cards={form.payment_cards}
        mode={form.payment_card_mode}
        activeCardId={form.active_payment_card_id}
        threshold={form.payment_card_switch_threshold}
        savingModeThreshold={savingCardMode}
        onSaveModeThreshold={saveCardModeThreshold}
        onAdd={addCard}
        onDelete={deleteCard}
        onActivate={activateCard}
        onToggleActive={toggleCardActive}
        onSetApprovalId={setCardApprovalId}
      />
    </div>
  );
}

function OwnBackupCard({ t }) {
  const [backups, setBackups] = useState([]);
  const [running, setRunning] = useState(false);
  const [msg, setMsg] = useState(null);
  const [open, setOpen] = useState(false);

  const load = () => fetchMyBackups().then((res) => setBackups(res.data));

  useEffect(() => {
    load();
  }, []);

  const onRun = async () => {
    setRunning(true);
    setMsg(null);
    try {
      const res = await runMyBackup();
      downloadBlob(`mybackup_${Date.now()}.json.gz`, res.data);
      setMsg({ type: "ok", text: t("settings.myBackupCreated") });
      load();
    } catch (err) {
      setMsg({ type: "err", text: err?.response?.data?.detail || t("settings.myBackupError") });
    } finally {
      setRunning(false);
    }
  };

  const onDownload = async (filename) => {
    const res = await downloadMyBackup(filename);
    downloadBlob(filename, res.data);
  };

  return (
    <div className="card mb-4">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <span className="w-7 h-7 rounded-lg bg-brand-50 text-brand-600 dark:bg-brand-500/10 dark:text-brand-400 flex items-center justify-center shrink-0">
            <DatabaseBackup size={15} />
          </span>
          <h3 className="font-bold text-gray-700">{t("settings.myBackupTitle")}</h3>
        </div>
        <button className="btn-primary" disabled={running} onClick={onRun}>
          {running ? t("settings.creatingBackup") : t("settings.getInstantBackup")}
        </button>
      </div>
      <p className="text-xs text-gray-400 mb-4">{t("settings.myBackupDescription")}</p>
      {msg && (
        <div className={`text-sm rounded-lg px-3 py-2 mb-4 ${msg.type === "ok" ? "text-emerald-600 bg-emerald-50 dark:bg-emerald-500/10 dark:text-emerald-400" : "text-red-500 bg-red-50 dark:bg-red-500/10 dark:text-red-400"}`}>
          {msg.text}
        </div>
      )}
      <button
        type="button"
        className="w-full flex items-center justify-between border border-gray-100 rounded-xl px-4 py-3 text-sm text-gray-700 hover:bg-gray-50 transition"
        onClick={() => setOpen((v) => !v)}
      >
        <span className="font-bold">{t("settings.backupListToggle", { count: backups.length })}</span>
        <ChevronDown size={16} className={`transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="space-y-2 mt-2">
          {backups.map((b) => (
            <div key={b.filename} className="flex items-center justify-between border border-gray-100 rounded-xl px-4 py-3">
              <div>
                <div className="text-sm text-gray-700" dir="ltr">{b.filename}</div>
                <div className="text-xs text-gray-400">{formatBytes(b.size_bytes)} · {formatDateTime(b.created_at)}</div>
              </div>
              <button type="button" className="text-gray-400 hover:text-brand-600" onClick={() => onDownload(b.filename)}>
                <Download size={16} />
              </button>
            </div>
          ))}
          {backups.length === 0 && <div className="text-sm text-gray-400 text-center py-4">{t("settings.noBackupsYet")}</div>}
        </div>
      )}
    </div>
  );
}
