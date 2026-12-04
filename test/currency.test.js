import assert from "node:assert/strict";
import test from "node:test";
import { convertCurrency, loadRates, normalizeRates, pairDate } from "../js/currency.js";

const v2 = [
  { date: "2026-12-03", base: "EUR", quote: "EUR", rate: 1 },
  { date: "2026-12-03", base: "EUR", quote: "HUF", rate: 400 },
  { date: "2026-12-03", base: "EUR", quote: "USD", rate: 1.1 },
  { date: "2026-12-02", base: "EUR", quote: "GBP", rate: 0.85 },
];

const v1 = {
  amount: 1,
  base: "EUR",
  date: "2026-12-03",
  rates: { HUF: 400, USD: 1.1, GBP: 0.85 },
};

test("normalises Frankfurter v2 rows and v1 objects", () => {
  const a = normalizeRates(v2);
  const b = normalizeRates(v1);
  assert.equal(a.rates.HUF, 400);
  assert.equal(a.rates.EUR, 1);
  assert.equal(a.provider, "ECB");
  assert.equal(b.rates.EUR, 1);
  assert.equal(b.date, "2026-12-03");
  assert.equal(pairDate(a, "USD", "GBP"), "2026-12-02");
  assert.throws(() => normalizeRates({ rates: { USD: 1 }, base: "EUR", date: "2026-12-03" }));
});

test("converts through the euro base", () => {
  const table = normalizeRates(v1);
  assert.equal(convertCurrency(1, "EUR", "HUF", table), 400);
  assert.equal(convertCurrency(400, "HUF", "EUR", table), 1);
  assert.equal(convertCurrency(1, "USD", "HUF", table), 400 / 1.1);
  assert.equal(convertCurrency(0, "EUR", "HUF", table), 0);
  assert.equal(convertCurrency(1, "EUR", "JPY", table), null);
});

test("uses the network, then the cached table when the network fails", async () => {
  const stored = [];
  const storage = {
    get: () => stored[0] ?? null,
    set: (v) => {
      stored[0] = v;
    },
  };
  const live = await loadRates({
    storage,
    urls: ["https://rates.example/ecb"],
    fetchImpl: async () => ({ ok: true, json: async () => v1 }),
  });
  assert.equal(live.source, "network");
  assert.equal(live.table.rates.HUF, 400);
  assert.ok(stored[0].savedAt);

  const offline = await loadRates({
    storage,
    urls: ["https://rates.example/ecb"],
    fetchImpl: async () => {
      throw new Error("offline");
    },
  });
  assert.equal(offline.source, "cache");
  assert.equal(offline.table.rates.HUF, 400);
  assert.equal(convertCurrency(2, "EUR", "USD", offline.table), 2.2);
});

test("fails clearly when there is no network and no cache", async () => {
  await assert.rejects(
    () =>
      loadRates({
        storage: { get: () => null, set: () => {} },
        urls: ["https://rates.example/ecb"],
        fetchImpl: async () => ({ ok: false, json: async () => ({}) }),
      }),
    /unavailable/,
  );
});
