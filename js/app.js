import { loadRates, convertCurrency, pairDate, isRateTable } from "./currency.js";
import { translate } from "./i18n.js";
import { evaluate } from "./parser.js";
import { DEFAULT_PAIR, UNIT_SYMBOL, categoryById, convert, parseLocaleNumber, unitIds } from "./units.js";

const KEY = {
  lang: "eduw-szamolo-lang",
  theme: "eduw-szamolo-theme",
  angle: "eduw-szamolo-angle",
  memory: "eduw-szamolo-memory",
  history: "eduw-szamolo-history",
  units: "eduw-szamolo-units",
  fx: "eduw-szamolo-fx",
  rates: "eduw-szamolo-rates",
};

const TABS = ["szamologep", "mertek", "valuta"];
const TAB_ALIAS = {
  calc: "szamologep", calculator: "szamologep", scientific: "szamologep",
  units: "mertek", unit: "mertek", convert: "mertek", atvalto: "mertek",
  currency: "valuta", fx: "valuta",
};
const NAMES = ["sin", "cos", "tan", "asin", "acos", "atan", "sinh", "cosh", "tanh", "log", "log10", "ln", "log2", "sqrt", "cbrt", "abs", "exp", "fact", "mod", "atan2", "pi", "e", "tau"];
const CONSTANTS = new Set(["pi", "e", "tau"]);
const PREFERRED = ["HUF", "EUR", "USD", "GBP", "CHF"];
const HINTS = { volume: "hint_volume", data: "hint_data", time: "hint_time", temperature: "hint_temp" };

const state = {
  lang: "hu",
  theme: "system",
  tab: "szamologep",
  angle: "deg",
  second: false,
  memory: 0,
  history: [],
  evaluated: false,
  resultValue: null,
  units: { cat: "temperature", from: "C", to: "F", value: "100" },
  fx: { from: "EUR", to: "HUF", value: "1" },
  fxTable: null,
  fxSource: null,
  fxError: false,
  unitRaw: null,
  fxRaw: null,
};

const $ = (id) => document.getElementById(id);
const ratesStorage = {
  get: () => readJSON(KEY.rates, null),
  set: (value) => writeJSON(KEY.rates, value),
};

function readRaw(key) {
  try { return localStorage.getItem(key); } catch { return null; }
}
function writeRaw(key, value) {
  try { localStorage.setItem(key, value); } catch { /* private mode */ }
}
function readJSON(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch { return fallback; }
}
function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* quota */ }
}
function t(key) { return translate(state.lang, key); }
function locale() { return state.lang === "hu" ? "hu-HU" : "en-GB"; }
function fill(template, vars) {
  return template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? "");
}

function formatCalc(n) {
  if (!Number.isFinite(n) || Object.is(n, -0)) return "0";
  const rounded = Number(n.toPrecision(12));
  const abs = Math.abs(rounded);
  if (rounded !== 0 && (abs >= 1e12 || abs < 1e-6)) {
    const s = rounded.toExponential(6).replace(/\.?0+e/, "e").replace("e+", "e");
    return state.lang === "hu" ? s.replace(".", ",") : s;
  }
  return new Intl.NumberFormat(locale(), { maximumSignificantDigits: 12 }).format(rounded);
}

function formatCanonical(n) {
  if (!Number.isFinite(n) || Object.is(n, -0) || n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e15 || abs < 1e-6) return n.toExponential(12).replace(/\.?0+e/, "e").replace("e+", "e");
  let s = n.toFixed(12);
  if (s.includes(".")) s = s.replace(/0+$/, "").replace(/\.$/, "");
  return s;
}

function formatQuantity(n) {
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  if (n !== 0 && (abs >= 1e9 || abs < 1e-6)) {
    const s = n.toExponential(6).replace(/\.?0+e/, "e").replace("e+", "e");
    return state.lang === "hu" ? s.replace(".", ",") : s;
  }
  return new Intl.NumberFormat(locale(), { maximumSignificantDigits: 10 }).format(n);
}

function formatRate(n) {
  if (!Number.isFinite(n)) return "—";
  return new Intl.NumberFormat(locale(), { maximumSignificantDigits: 8 }).format(n);
}

function formatMoney(n, currency) {
  if (!Number.isFinite(n)) return "—";
  const abs = Math.abs(n);
  let max = 2;
  if (n !== 0 && abs < 0.01) max = 6;
  else if (abs < 1) max = 4;
  try {
    return new Intl.NumberFormat(locale(), {
      style: "currency",
      currency,
      minimumFractionDigits: Math.min(2, max),
      maximumFractionDigits: max,
    }).format(n);
  } catch {
    return `${formatQuantity(n)} ${currency}`;
  }
}

function formatDay(iso) {
  const [y, m, d] = String(iso).split("-").map(Number);
  if (!y || !m || !d) return iso;
  return new Intl.DateTimeFormat(locale(), { dateStyle: "long", timeZone: "UTC" }).format(new Date(Date.UTC(y, m - 1, d)));
}

function formatWhen(iso) {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return "";
  return new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeStyle: "short" }).format(dt);
}

function currencyName(code) {
  try {
    return new Intl.DisplayNames([state.lang === "hu" ? "hu" : "en"], { type: "currency" }).of(code) || code;
  } catch {
    return code;
  }
}

function effectiveTheme() {
  const set = document.documentElement.dataset.theme;
  if (set === "dark" || set === "light") return set;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function applyTheme(theme) {
  state.theme = theme === "light" || theme === "dark" ? theme : "system";
  if (state.theme === "system") delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = state.theme;
  writeRaw(KEY.theme, state.theme);
  const dark = effectiveTheme() === "dark";
  document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
    meta.content = dark ? "#131513" : "#f2f0ea";
  });
  const btn = $("theme-btn");
  btn.setAttribute("aria-label", dark ? t("theme_to_light") : t("theme_to_dark"));
  btn.setAttribute("aria-pressed", dark ? "true" : "false");
  $("icon-moon").hidden = dark;
  $("icon-sun").hidden = !dark;
}

function applyI18n() {
  document.documentElement.lang = state.lang;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const value = t(el.dataset.i18n);
    if (value) el.textContent = value;
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    el.setAttribute("aria-label", t(el.dataset.i18nAria));
  });
  const meta = document.querySelector('meta[name="description"]');
  if (meta) meta.content = t("meta_desc");
  document.title = t(`doc_${state.tab}`);
  $("lang-hu").setAttribute("aria-pressed", state.lang === "hu" ? "true" : "false");
  $("lang-en").setAttribute("aria-pressed", state.lang === "en" ? "true" : "false");
}

function setLang(lang) {
  state.lang = lang === "en" ? "en" : "hu";
  writeRaw(KEY.lang, state.lang);
  applyI18n();
  renderSecond();
  applyTheme(state.theme);
  renderMemory();
  renderHistory();
  renderUnits();
  renderFx();
}

function tabFromHash() {
  const hash = decodeURIComponent(location.hash.replace(/^#/, "")).toLowerCase();
  if (TABS.includes(hash)) return hash;
  return TAB_ALIAS[hash] || "szamologep";
}

function showTab(id, { hash = true } = {}) {
  const tab = TABS.includes(id) ? id : "szamologep";
  state.tab = tab;
  document.querySelectorAll('[role="tab"]').forEach((button) => {
    const on = button.dataset.tab === tab;
    button.setAttribute("aria-selected", on ? "true" : "false");
    button.tabIndex = on ? 0 : -1;
  });
  document.querySelectorAll('[role="tabpanel"]').forEach((panel) => {
    panel.hidden = panel.dataset.tab !== tab;
  });
  document.title = t(`doc_${tab}`);
  if (hash && location.hash !== `#${tab}`) {
    history.pushState({ tab }, "", `${location.pathname}${location.search}#${tab}`);
  }
}

function unfinished(expr) {
  if (/[+\-−–×÷*/^.(,;√∛]$/.test(expr)) return true;
  let depth = 0;
  for (const ch of expr) {
    if (ch === "(") depth++;
    else if (ch === ")") depth--;
  }
  if (depth > 0) return true;
  const match = expr.match(/[A-Za-z]+$/);
  if (!match) return false;
  const word = match[0].toLowerCase();
  if (CONSTANTS.has(word)) return false;
  if (NAMES.includes(word)) return true;
  return NAMES.some((name) => name.startsWith(word));
}

function hideError() {
  const el = $("calc-error");
  el.hidden = true;
  el.textContent = "";
}

function showCalcError(code) {
  const el = $("calc-error");
  el.hidden = false;
  el.textContent = t(`err_${code}`) || t("err_invalid");
}

function renderResult(value, { pending = false } = {}) {
  const el = $("calc-result");
  el.textContent = value == null ? "0" : formatCalc(value);
  el.classList.toggle("pending", pending);
}

function announce(text) {
  const live = $("calc-live");
  live.textContent = "";
  requestAnimationFrame(() => { live.textContent = text; });
}

function preview() {
  const trimmed = $("expr").value.trim();
  if (!trimmed) {
    state.resultValue = null;
    hideError();
    renderResult(null);
    return;
  }
  if (unfinished(trimmed)) {
    hideError();
    renderResult(state.resultValue, { pending: true });
    return;
  }
  try {
    const value = evaluate(trimmed, { angle: state.angle });
    state.resultValue = value;
    hideError();
    renderResult(value);
  } catch (error) {
    state.resultValue = null;
    renderResult(null, { pending: true });
    showCalcError(error.code || "invalid");
  }
}

function commitEquals() {
  const trimmed = $("expr").value.trim();
  if (!trimmed) {
    showCalcError("empty");
    announce(t("err_empty"));
    return;
  }
  try {
    const value = evaluate(trimmed, { angle: state.angle });
    state.resultValue = value;
    state.evaluated = true;
    hideError();
    renderResult(value);
    const shown = formatCalc(value);
    announce(`${t("result")}: ${shown}`);
    pushHistory(trimmed, value);
  } catch (error) {
    state.evaluated = false;
    state.resultValue = null;
    showCalcError(error.code || "invalid");
    announce(t(`err_${error.code || "invalid"}`));
  }
}

function continues(text) {
  return /^[+\-×÷−*/^!%]/.test(text);
}

function insert(text) {
  const input = $("expr");
  if (state.evaluated && Number.isFinite(state.resultValue)) {
    const canon = formatCanonical(state.resultValue);
    state.evaluated = false;
    if (/^[√∛]/.test(text)) {
      input.value = text + canon;
      preview();
      return;
    }
    input.value = continues(text) ? canon : "";
  }
  state.evaluated = false;
  if (document.activeElement === input && input.selectionStart != null) {
    const start = input.selectionStart;
    const end = input.selectionEnd;
    input.value = input.value.slice(0, start) + text + input.value.slice(end);
    const pos = start + text.length;
    input.setSelectionRange(pos, pos);
  } else {
    input.value += text;
  }
  preview();
}

function backspace() {
  const input = $("expr");
  state.evaluated = false;
  if (document.activeElement === input && input.selectionStart != null) {
    const start = input.selectionStart;
    const end = input.selectionEnd;
    if (start !== end) {
      input.value = input.value.slice(0, start) + input.value.slice(end);
      input.setSelectionRange(start, start);
    } else if (start > 0) {
      input.value = input.value.slice(0, start - 1) + input.value.slice(start);
      input.setSelectionRange(start - 1, start - 1);
    }
  } else {
    input.value = input.value.slice(0, -1);
  }
  preview();
}

function clearExpr() {
  state.evaluated = false;
  state.resultValue = null;
  $("expr").value = "";
  hideError();
  renderResult(null);
}

function toggleSign() {
  const input = $("expr");
  if (state.evaluated && Number.isFinite(state.resultValue)) {
    state.evaluated = false;
    input.value = formatCanonical(-state.resultValue);
    preview();
    return;
  }
  const value = input.value;
  const match = value.match(/^(.*?)([−-]?)(\d+(?:[.,]\d+)?(?:e[+\-]?\d+)?)$/i);
  if (match) {
    input.value = match[1] + (match[2] ? "" : "-") + match[3];
  } else if (!value.trim()) {
    input.value = "-";
  } else if (value.startsWith("-(") && value.endsWith(")")) {
    input.value = value.slice(2, -1);
  } else {
    input.value = `-(${value})`;
  }
  state.evaluated = false;
  preview();
}

function renderSecond() {
  document.querySelectorAll("[data-label2]").forEach((button) => {
    const on = state.second;
    const face = button.querySelector(".key-face");
    const alt = button.querySelector(".key-alt");
    if (face) face.textContent = on ? button.dataset.label2 : button.dataset.label;
    if (alt) alt.textContent = on ? button.dataset.label : button.dataset.label2;
    const key = on && button.dataset.aria2 ? button.dataset.aria2 : button.dataset.i18nAria;
    if (key) button.setAttribute("aria-label", t(key));
  });
  $("second-btn").setAttribute("aria-pressed", state.second ? "true" : "false");
}

function setAngle(angle) {
  state.angle = angle === "rad" ? "rad" : "deg";
  writeRaw(KEY.angle, state.angle);
  document.querySelectorAll("[data-angle]").forEach((button) => {
    button.setAttribute("aria-pressed", button.dataset.angle === state.angle ? "true" : "false");
  });
  $("angle-flag").textContent = state.angle.toUpperCase();
  if ($("expr").value.trim()) preview();
}

function renderMemory() {
  const on = state.memory !== 0;
  $("mem-flag").hidden = !on;
}

function persistMemory() {
  writeRaw(KEY.memory, String(state.memory));
  renderMemory();
}

function currentValue() {
  const trimmed = $("expr").value.trim();
  if (!trimmed) return null;
  try { return evaluate(trimmed, { angle: state.angle }); } catch { return null; }
}

function adjustMemory(sign) {
  const value = currentValue();
  if (value == null) return;
  state.memory += sign * value;
  if (!Number.isFinite(state.memory) || Math.abs(state.memory) < 1e-12) state.memory = 0;
  persistMemory();
}

function pushHistory(expr, value) {
  state.history.unshift({ expr, value, angle: state.angle });
  if (state.history.length > 30) state.history.length = 30;
  writeJSON(KEY.history, state.history);
  renderHistory();
}

function renderHistory() {
  const list = $("history");
  const empty = $("history-empty");
  list.replaceChildren();
  empty.hidden = state.history.length > 0;
  for (const item of state.history) {
    if (!item || typeof item.expr !== "string" || !Number.isFinite(item.value)) continue;
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    const expr = document.createElement("span");
    expr.className = "h-expr";
    expr.textContent = item.expr;
    const meta = document.createElement("span");
    meta.className = "h-meta";
    meta.textContent = item.angle === "rad" ? "RAD" : "DEG";
    const result = document.createElement("span");
    result.className = "h-res num";
    result.textContent = `= ${formatCalc(item.value)}`;
    button.append(expr, meta, result);
    button.setAttribute("aria-label", fill(t("hist_use"), { expr: item.expr }));
    button.addEventListener("click", () => {
      $("expr").value = item.expr;
      setAngle(item.angle === "rad" ? "rad" : "deg");
      state.evaluated = true;
    });
    li.append(button);
    list.append(li);
  }
}

function runAct(act) {
  if (act === "clear") clearExpr();
  else if (act === "back") backspace();
  else if (act === "sign") toggleSign();
  else if (act === "eq") commitEquals();
  else if (act === "second") {
    state.second = !state.second;
    renderSecond();
  } else if (act === "mc") {
    state.memory = 0;
    persistMemory();
  } else if (act === "mr") insert(formatCanonical(state.memory));
  else if (act === "madd") adjustMemory(1);
  else if (act === "msub") adjustMemory(-1);
}

async function copyText(text, button) {
  if (!text || text === "—") return;
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-999px";
    document.body.append(area);
    area.select();
    try { document.execCommand("copy"); } catch { /* ignore */ }
    area.remove();
  }
  const span = button.querySelector("[data-i18n='copy']");
  if (span) span.textContent = t("copied");
  button.setAttribute("aria-label", t("copied"));
  clearTimeout(button._copyTimer);
  button._copyTimer = setTimeout(() => {
    if (span) span.textContent = t("copy");
    const key = button.dataset.i18nAria || "copy";
    button.setAttribute("aria-label", t(key));
  }, 1400);
}

function renderCategories() {
  document.querySelectorAll("#unit-cats [data-cat]").forEach((button) => {
    const on = button.dataset.cat === state.units.cat;
    button.setAttribute("aria-checked", on ? "true" : "false");
    button.tabIndex = on ? 0 : -1;
  });
}

function fillUnitSelect(select, selected) {
  const ids = unitIds(state.units.cat);
  select.replaceChildren();
  for (const id of ids) {
    const option = document.createElement("option");
    option.value = id;
    option.textContent = `${UNIT_SYMBOL[id]} — ${t(`u_${id}`)}`;
    select.append(option);
  }
  select.value = ids.includes(selected) ? selected : ids[0];
}

function renderUnits() {
  renderCategories();
  fillUnitSelect($("unit-from"), state.units.from);
  fillUnitSelect($("unit-to"), state.units.to);
  const hint = HINTS[state.units.cat];
  $("unit-hint").textContent = hint ? t(hint) : "";
  convertUnits();
}

function convertUnits() {
  const raw = $("unit-amount").value;
  const from = $("unit-from").value;
  const to = $("unit-to").value;
  state.units.from = from;
  state.units.to = to;
  state.units.value = raw;
  const symbolFrom = UNIT_SYMBOL[from] || from;
  const symbolTo = UNIT_SYMBOL[to] || to;
  if (!raw.trim()) {
    state.unitRaw = null;
    $("unit-result").textContent = "—";
    $("unit-detail").textContent = symbolTo;
    $("unit-amount").removeAttribute("aria-invalid");
    return;
  }
  const value = parseLocaleNumber(raw);
  if (value == null) {
    state.unitRaw = null;
    $("unit-result").textContent = "—";
    $("unit-detail").textContent = t("unit_invalid");
    $("unit-amount").setAttribute("aria-invalid", "true");
    return;
  }
  $("unit-amount").removeAttribute("aria-invalid");
  const result = convert(state.units.cat, value, from, to);
  state.unitRaw = result;
  $("unit-result").textContent = formatQuantity(result);
  $("unit-detail").textContent = `${symbolTo} · ${formatQuantity(value)} ${symbolFrom}`;
}

function persistUnits() {
  writeJSON(KEY.units, {
    cat: state.units.cat,
    from: $("unit-from").value,
    to: $("unit-to").value,
    value: $("unit-amount").value,
  });
}

function setCategory(cat) {
  if (!categoryById(cat) || cat === state.units.cat) {
    renderCategories();
    return;
  }
  state.units.cat = cat;
  const ids = unitIds(cat);
  if (!ids.includes(state.units.from) || !ids.includes(state.units.to)) {
    [state.units.from, state.units.to] = DEFAULT_PAIR[cat];
  }
  renderUnits();
  persistUnits();
}

function swapUnits() {
  const from = $("unit-from").value;
  const to = $("unit-to").value;
  $("unit-from").value = to;
  $("unit-to").value = from;
  if (Number.isFinite(state.unitRaw)) $("unit-amount").value = formatCanonical(state.unitRaw);
  convertUnits();
  persistUnits();
}

function orderedCodes(table) {
  const codes = Object.keys(table.rates);
  const pref = PREFERRED.filter((code) => codes.includes(code));
  const rest = codes.filter((code) => !pref.includes(code));
  const loc = state.lang === "hu" ? "hu" : "en";
  rest.sort((a, b) => currencyName(a).localeCompare(currencyName(b), loc));
  return [...pref, ...rest];
}

function fillCurrencySelect(select, selected) {
  select.replaceChildren();
  if (!state.fxTable) {
    const option = document.createElement("option");
    option.value = "";
    option.textContent = "…";
    select.append(option);
    select.disabled = true;
    return;
  }
  select.disabled = false;
  const codes = orderedCodes(state.fxTable);
  for (const code of codes) {
    const option = document.createElement("option");
    option.value = code;
    option.textContent = `${code} — ${currencyName(code)}`;
    select.append(option);
  }
  select.value = codes.includes(selected) ? selected : (codes.includes("EUR") ? "EUR" : codes[0]);
}

function renderFx() {
  fillCurrencySelect($("fx-from"), state.fx.from);
  fillCurrencySelect($("fx-to"), state.fx.to);
  const notice = $("fx-offline");
  const meta = $("fx-meta");
  if (!state.fxTable) {
    notice.hidden = !state.fxError;
    $("fx-offline-text").textContent = state.fxError ? t("fx_error") : "";
    meta.textContent = state.fxError ? "" : t("fx_loading");
    $("fx-result").textContent = "—";
    $("fx-detail").textContent = "";
    state.fxRaw = null;
    return;
  }
  notice.hidden = state.fxSource !== "cache";
  $("fx-offline-text").textContent = t("fx_offline");
  convertFx();
}

function renderFxMeta(from, to) {
  const day = formatDay(pairDate(state.fxTable, from, to));
  const when = state.fxTable.savedAt ? formatWhen(state.fxTable.savedAt) : "";
  const meta = $("fx-meta");
  if (state.fxSource === "cache") {
    meta.textContent = [fill(t("fx_saved"), { date: day }), when ? fill(t("fx_saved_when"), { when }) : ""].filter(Boolean).join(" · ");
  } else {
    meta.textContent = [fill(t("fx_date"), { date: day }), when ? fill(t("fx_updated"), { when }) : ""].filter(Boolean).join(" · ");
  }
}

function convertFx() {
  if (!state.fxTable) return;
  const raw = $("fx-amount").value;
  const from = $("fx-from").value;
  const to = $("fx-to").value;
  state.fx.from = from;
  state.fx.to = to;
  state.fx.value = raw;
  if (!from || !to) return;
  renderFxMeta(from, to);
  const one = convertCurrency(1, from, to, state.fxTable);
  const rateLine = one == null ? "" : `1 ${from} = ${formatRate(one)} ${to}`;
  if (!raw.trim()) {
    state.fxRaw = null;
    $("fx-result").textContent = "—";
    $("fx-detail").textContent = rateLine;
    $("fx-amount").removeAttribute("aria-invalid");
    return;
  }
  const amount = parseLocaleNumber(raw);
  if (amount == null) {
    state.fxRaw = null;
    $("fx-result").textContent = "—";
    $("fx-detail").textContent = t("unit_invalid");
    $("fx-amount").setAttribute("aria-invalid", "true");
    return;
  }
  $("fx-amount").removeAttribute("aria-invalid");
  const result = convertCurrency(amount, from, to, state.fxTable);
  state.fxRaw = result;
  $("fx-result").textContent = result == null ? "—" : formatMoney(result, to);
  $("fx-detail").textContent = rateLine;
}

function persistFx() {
  writeJSON(KEY.fx, { from: $("fx-from").value, to: $("fx-to").value, value: $("fx-amount").value });
}

function swapFx() {
  const from = $("fx-from").value;
  const to = $("fx-to").value;
  if (!from || !to) return;
  $("fx-from").value = to;
  $("fx-to").value = from;
  if (Number.isFinite(state.fxRaw)) $("fx-amount").value = formatCanonical(state.fxRaw);
  convertFx();
  persistFx();
}

async function refreshRates() {
  const panel = $("panel-valuta");
  panel.setAttribute("aria-busy", "true");
  try {
    const { table, source } = await loadRates({ storage: ratesStorage });
    state.fxTable = table;
    state.fxSource = source;
    state.fxError = false;
  } catch {
    if (isRateTable(state.fxTable)) {
      state.fxSource = "cache";
      state.fxError = false;
    } else {
      state.fxError = true;
      state.fxSource = null;
    }
  } finally {
    panel.removeAttribute("aria-busy");
    renderFx();
  }
}

function bind() {
  $("lang-hu").addEventListener("click", () => setLang("hu"));
  $("lang-en").addEventListener("click", () => setLang("en"));
  $("theme-btn").addEventListener("click", () => applyTheme(effectiveTheme() === "dark" ? "light" : "dark"));
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if (state.theme === "system") applyTheme("system");
  });

  $("tablist").addEventListener("click", (event) => {
    const tab = event.target.closest('[role="tab"]');
    if (tab) showTab(tab.dataset.tab);
  });
  $("tablist").addEventListener("keydown", (event) => {
    const tabs = [...document.querySelectorAll('[role="tab"]')];
    const index = tabs.findIndex((tab) => tab.getAttribute("aria-selected") === "true");
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = tabs.length - 1;
    else return;
    event.preventDefault();
    tabs[next].focus();
    showTab(tabs[next].dataset.tab);
  });
  window.addEventListener("hashchange", () => showTab(tabFromHash(), { hash: false }));
  window.addEventListener("popstate", () => showTab(tabFromHash(), { hash: false }));

  $("expr").addEventListener("input", () => {
    state.evaluated = false;
    preview();
  });
  $("calc-keys").addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.dataset.angle) {
      setAngle(button.dataset.angle);
      return;
    }
    if (button.dataset.act) {
      runAct(button.dataset.act);
      return;
    }
    const text = state.second && button.dataset.insert2 ? button.dataset.insert2 : button.dataset.insert;
    if (text) insert(text);
  });
  document.addEventListener("keydown", (event) => {
    if (state.tab !== "szamologep") return;
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const el = document.activeElement;
    const tag = el?.tagName;
    const inCalc = el === document.body || el?.closest?.("#panel-szamologep");
    if (!inCalc) return;
    if ((tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") && el.id !== "expr") return;
    if (event.key === "Escape") {
      event.preventDefault();
      clearExpr();
      return;
    }
    if (el?.id === "expr") {
      if (event.key === "Enter") {
        event.preventDefault();
        commitEquals();
      }
      return;
    }
    if ((tag === "BUTTON" || tag === "A") && (event.key === "Enter" || event.key === " ")) return;
    if (event.key === "Enter") {
      event.preventDefault();
      commitEquals();
      return;
    }
    if (event.key === "Backspace") {
      event.preventDefault();
      backspace();
      return;
    }
    if (event.key.length === 1) {
      event.preventDefault();
      insert(event.key);
    }
  });
  $("hist-clear").addEventListener("click", () => {
    state.history = [];
    writeJSON(KEY.history, []);
    renderHistory();
  });
  $("calc-copy").addEventListener("click", () => {
    if (!Number.isFinite(state.resultValue)) return;
    copyText(formatCalc(state.resultValue), $("calc-copy"));
  });

  $("unit-amount").addEventListener("input", () => {
    convertUnits();
    persistUnits();
  });
  $("unit-from").addEventListener("change", () => { convertUnits(); persistUnits(); });
  $("unit-to").addEventListener("change", () => { convertUnits(); persistUnits(); });
  $("unit-swap").addEventListener("click", swapUnits);
  $("unit-cats").addEventListener("click", (event) => {
    const button = event.target.closest("[data-cat]");
    if (button) setCategory(button.dataset.cat);
  });
  $("unit-cats").addEventListener("keydown", (event) => {
    const buttons = [...document.querySelectorAll("#unit-cats [data-cat]")];
    const index = buttons.findIndex((button) => button.getAttribute("aria-checked") === "true");
    let next = index;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % buttons.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + buttons.length) % buttons.length;
    else return;
    event.preventDefault();
    buttons[next].focus();
    setCategory(buttons[next].dataset.cat);
  });
  $("unit-copy").addEventListener("click", () => {
    if (!Number.isFinite(state.unitRaw)) return;
    const symbol = UNIT_SYMBOL[$("unit-to").value] || "";
    copyText(`${formatQuantity(state.unitRaw)} ${symbol}`.trim(), $("unit-copy"));
  });

  $("fx-amount").addEventListener("input", () => { convertFx(); persistFx(); });
  $("fx-from").addEventListener("change", () => {
    state.fx.from = $("fx-from").value;
    renderFx();
    persistFx();
  });
  $("fx-to").addEventListener("change", () => {
    state.fx.to = $("fx-to").value;
    renderFx();
    persistFx();
  });
  $("fx-swap").addEventListener("click", swapFx);
  $("fx-refresh").addEventListener("click", refreshRates);
  $("fx-copy").addEventListener("click", () => {
    const text = $("fx-result").textContent;
    if (text && text !== "—") copyText(text, $("fx-copy"));
  });
}

function boot() {
  const savedLang = readRaw(KEY.lang);
  state.lang = savedLang === "en" ? "en" : "hu";
  const savedTheme = readRaw(KEY.theme);
  state.theme = savedTheme === "light" || savedTheme === "dark" ? savedTheme : "system";
  state.angle = readRaw(KEY.angle) === "rad" ? "rad" : "deg";
  const memory = Number(readRaw(KEY.memory));
  state.memory = Number.isFinite(memory) ? memory : 0;
  const savedHistory = readJSON(KEY.history, []);
  state.history = Array.isArray(savedHistory) ? savedHistory.filter((item) => item && typeof item.expr === "string" && Number.isFinite(item.value)) : [];
  const units = readJSON(KEY.units, null);
  if (units && categoryById(units.cat) && unitIds(units.cat).includes(units.from) && unitIds(units.cat).includes(units.to)) {
    state.units = { cat: units.cat, from: units.from, to: units.to, value: String(units.value ?? "") };
  }
  const fx = readJSON(KEY.fx, null);
  if (fx && typeof fx.from === "string" && typeof fx.to === "string") {
    state.fx = { from: fx.from, to: fx.to, value: String(fx.value ?? "1") };
  }
  const cached = ratesStorage.get();
    if (isRateTable(cached)) {
    state.fxTable = cached;
    state.fxSource = "saved";
  }
  $("unit-amount").value = state.units.value;
  $("fx-amount").value = state.fx.value;
  bind();
  setLang(state.lang);
  setAngle(state.angle);
  const initial = tabFromHash();
  const next = `${location.pathname}${location.search}#${initial}`;
  if (`${location.pathname}${location.search}${location.hash}` !== next) {
    history.replaceState({ tab: initial }, "", next);
  }
  showTab(initial, { hash: false });
  refreshRates();
}

boot();
