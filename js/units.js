/**
 * Unit conversion for EDUW Számoló.
 * Linear units convert through a single base. Temperature is affine.
 * Length base is metres, so 1 mile (1609.344 m) is 1.609344 km.
 */

export const CATEGORIES = [
  {
    id: "length",
    units: [
      { id: "mm", factor: 0.001 },
      { id: "cm", factor: 0.01 },
      { id: "m", factor: 1 },
      { id: "km", factor: 1000 },
      { id: "in", factor: 0.0254 },
      { id: "ft", factor: 0.3048 },
      { id: "yd", factor: 0.9144 },
      { id: "mi", factor: 1609.344 },
    ],
  },
  {
    id: "mass",
    units: [
      { id: "mg", factor: 0.001 },
      { id: "g", factor: 1 },
      { id: "kg", factor: 1000 },
      { id: "t", factor: 1_000_000 },
      { id: "oz", factor: 28.349523125 },
      { id: "lb", factor: 453.59237 },
    ],
  },
  {
    id: "temperature",
    units: [{ id: "C" }, { id: "F" }, { id: "K" }],
  },
  {
    id: "area",
    units: [
      { id: "mm2", factor: 1e-6 },
      { id: "cm2", factor: 1e-4 },
      { id: "m2", factor: 1 },
      { id: "ha", factor: 10_000 },
      { id: "km2", factor: 1e6 },
      { id: "in2", factor: 0.00064516 },
      { id: "ft2", factor: 0.09290304 },
      { id: "acre", factor: 4046.8564224 },
    ],
  },
  {
    id: "volume",
    units: [
      { id: "ml", factor: 0.001 },
      { id: "l", factor: 1 },
      { id: "m3", factor: 1000 },
      { id: "tsp", factor: 0.00492892159375 },
      { id: "tbsp", factor: 0.01478676478125 },
      { id: "floz", factor: 0.0295735295625 },
      { id: "cup", factor: 0.2365882365 },
      { id: "pt", factor: 0.473176473 },
      { id: "qt", factor: 0.946352946 },
      { id: "gal", factor: 3.785411784 },
    ],
  },
  {
    id: "speed",
    units: [
      { id: "mps", factor: 1 },
      { id: "kmh", factor: 1000 / 3600 },
      { id: "mph", factor: 1609.344 / 3600 },
      { id: "kn", factor: 1852 / 3600 },
      { id: "fps", factor: 0.3048 },
    ],
  },
  {
    id: "time",
    units: [
      { id: "ms", factor: 0.001 },
      { id: "s", factor: 1 },
      { id: "min", factor: 60 },
      { id: "h", factor: 3600 },
      { id: "d", factor: 86400 },
      { id: "wk", factor: 604800 },
      { id: "yr", factor: 31_557_600 },
    ],
  },
  {
    id: "data",
    units: [
      { id: "bit", factor: 1 / 8 },
      { id: "B", factor: 1 },
      { id: "kB", factor: 1000 },
      { id: "MB", factor: 1e6 },
      { id: "GB", factor: 1e9 },
      { id: "TB", factor: 1e12 },
      { id: "KiB", factor: 1024 },
      { id: "MiB", factor: 1024 ** 2 },
      { id: "GiB", factor: 1024 ** 3 },
      { id: "TiB", factor: 1024 ** 4 },
    ],
  },
];

export const UNIT_SYMBOL = {
  mm: "mm", cm: "cm", m: "m", km: "km", in: "in", ft: "ft", yd: "yd", mi: "mi",
  mg: "mg", g: "g", kg: "kg", t: "t", oz: "oz", lb: "lb",
  C: "°C", F: "°F", K: "K",
  mm2: "mm²", cm2: "cm²", m2: "m²", ha: "ha", km2: "km²", in2: "in²", ft2: "ft²", acre: "acre",
  ml: "ml", l: "l", m3: "m³", tsp: "tsp", tbsp: "tbsp", floz: "fl oz", cup: "cup", pt: "pt", qt: "qt", gal: "gal",
  mps: "m/s", kmh: "km/h", mph: "mph", kn: "kn", fps: "ft/s",
  ms: "ms", s: "s", min: "min", h: "h", d: "d", wk: "wk", yr: "yr",
  bit: "bit", B: "B", kB: "kB", MB: "MB", GB: "GB", TB: "TB",
  KiB: "KiB", MiB: "MiB", GiB: "GiB", TiB: "TiB",
};

export const DEFAULT_PAIR = {
  length: ["km", "m"],
  mass: ["kg", "g"],
  temperature: ["C", "F"],
  area: ["ha", "m2"],
  volume: ["l", "ml"],
  speed: ["kmh", "mph"],
  time: ["h", "min"],
  data: ["GB", "MB"],
};

export function categoryById(id) {
  return CATEGORIES.find((c) => c.id === id) || null;
}

export function unitIds(categoryId) {
  const cat = categoryById(categoryId);
  return cat ? cat.units.map((u) => u.id) : [];
}

function toCelsius(value, from) {
  if (from === "C") return value;
  if (from === "F") return ((value - 32) * 5) / 9;
  if (from === "K") return value - 273.15;
  return null;
}

function fromCelsius(celsius, to) {
  if (to === "C") return celsius;
  if (to === "F") return (celsius * 9) / 5 + 32;
  if (to === "K") return celsius + 273.15;
  return null;
}

/**
 * @param {string} categoryId
 * @param {number} value
 * @param {string} fromId
 * @param {string} toId
 * @returns {number}
 */
export function convert(categoryId, value, fromId, toId) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    throw new TypeError("value");
  }
  const cat = categoryById(categoryId);
  if (!cat) throw new TypeError("category");
  if (categoryId === "temperature") {
    const c = toCelsius(value, fromId);
    const out = c == null ? null : fromCelsius(c, toId);
    if (out == null || !Number.isFinite(out)) throw new TypeError("unit");
    return out;
  }
  const from = cat.units.find((u) => u.id === fromId);
  const to = cat.units.find((u) => u.id === toId);
  if (!from || !to || !to.factor) throw new TypeError("unit");
  return (value * from.factor) / to.factor;
}

/**
 * Parse a user-typed number. Comma or dot may be the decimal mark.
 * If both appear, the last one is the decimal mark. Spaces are grouping.
 * @param {string} input
 * @returns {number | null}
 */
export function parseLocaleNumber(input) {
  if (typeof input !== "string") return null;
  let s = input.trim().replace(/[\s\u00a0\u202f]/g, "").replace("−", "-");
  if (!s || s === "-" || s === "+" || s === "." || s === ",") return null;
  const comma = s.lastIndexOf(",");
  const dot = s.lastIndexOf(".");
  if (comma >= 0 && dot >= 0) {
    if (comma > dot) s = s.replace(/\./g, "").replace(",", ".");
    else s = s.replace(/,/g, "");
  } else if (comma >= 0) {
    s = s.replace(",", ".");
  }
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
