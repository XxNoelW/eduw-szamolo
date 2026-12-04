/**
 * Currency conversion against European Central Bank reference rates
 * published by Frankfurter (no API key, CORS-friendly).
 *
 * Primary:  https://api.frankfurter.dev/v2/providers/ECB/rates?base=EUR
 * Fallback: https://api.frankfurter.dev/v1/latest?from=EUR
 */

export const RATE_URLS = [
  "https://api.frankfurter.dev/v2/providers/ECB/rates?base=EUR",
  "https://api.frankfurter.dev/v1/latest?from=EUR",
];

function isFiniteNumber(n) {
  return typeof n === "number" && Number.isFinite(n);
}

/**
 * Accept the Frankfurter v2 row list or the v1 `{ base, date, rates }` object.
 * Rates are "how many units of the quote equal 1 unit of the base".
 * @param {unknown} data
 */
export function normalizeRates(data) {
  const rates = {};
  const dates = {};
  let base = "EUR";

  if (Array.isArray(data)) {
    for (const row of data) {
      if (!row || typeof row.quote !== "string" || !isFiniteNumber(row.rate)) continue;
      rates[row.quote] = row.rate;
      if (typeof row.date === "string") dates[row.quote] = row.date;
      if (typeof row.base === "string") base = row.base;
    }
  } else if (data && typeof data === "object" && data.rates && typeof data.base === "string") {
    base = data.base;
    for (const [code, value] of Object.entries(data.rates)) {
      if (!isFiniteNumber(value)) continue;
      rates[code] = value;
      if (typeof data.date === "string") dates[code] = data.date;
    }
  } else {
    throw new Error("shape");
  }

  if (!isFiniteNumber(rates[base])) rates[base] = 1;
  if (!dates[base]) {
    const any = Object.values(dates)[0];
    if (any) dates[base] = any;
  }
  if (!isFiniteNumber(rates.EUR) || !isFiniteNumber(rates.HUF)) throw new Error("shape");
  const date = Object.values(dates).sort().at(-1) || "";
  if (!date) throw new Error("shape");
  return { base, date, dates, rates, provider: "ECB" };
}

export function isRateTable(table) {
  return Boolean(
    table &&
      table.rates &&
      typeof table.date === "string" &&
      isFiniteNumber(table.rates.EUR) &&
      isFiniteNumber(table.rates.HUF),
  );
}

/** Oldest observation among the two legs, so the label never outruns either rate. */
export function pairDate(table, from, to) {
  const list = [table?.dates?.[from], table?.dates?.[to]].filter(Boolean).sort();
  return list[0] || table?.date || "";
}

/**
 * @param {number} amount
 * @param {string} from
 * @param {string} to
 * @param {{ rates: Record<string, number> }} table
 * @returns {number | null}
 */
export function convertCurrency(amount, from, to, table) {
  if (!isFiniteNumber(amount) || !table?.rates) return null;
  const fromRate = table.rates[from];
  const toRate = table.rates[to];
  if (!isFiniteNumber(fromRate) || !isFiniteNumber(toRate) || fromRate === 0) return null;
  return (amount / fromRate) * toRate;
}

/**
 * Fetch fresh ECB rates. On failure, return the stored table when one exists.
 * @param {{ fetchImpl?: typeof fetch, storage?: { get: () => unknown, set: (v: unknown) => void }, urls?: string[] }} [opts]
 */
export async function loadRates({ fetchImpl = globalThis.fetch, storage, urls = RATE_URLS } = {}) {
  let cached = null;
  try {
    const raw = storage?.get?.();
    if (isRateTable(raw)) cached = raw;
  } catch {
    cached = null;
  }

  let lastError;
  for (const url of urls) {
    try {
      const res = await fetchImpl(url, {
        headers: { accept: "application/json" },
        signal: AbortSignal.timeout(8000),
      });
      if (!res?.ok) throw new Error("http");
      const table = normalizeRates(await res.json());
      const saved = { ...table, savedAt: new Date().toISOString() };
      try {
        storage?.set?.(saved);
      } catch {
        /* quota or private mode */
      }
      return { table: saved, source: "network" };
    } catch (error) {
      lastError = error;
    }
  }

  if (cached) return { table: cached, source: "cache", error: lastError };
  const err = new Error("unavailable");
  err.cause = lastError;
  throw err;
}
