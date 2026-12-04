import assert from "node:assert/strict";
import test from "node:test";
import { convert, parseLocaleNumber } from "../js/units.js";

const close = (actual, expected, eps = 1e-9) => {
  assert.ok(Number.isFinite(actual) && Math.abs(actual - expected) < eps, `${actual} !~ ${expected}`);
};

test("100 °C = 212 °F and the other temperature anchors", () => {
  assert.equal(convert("temperature", 100, "C", "F"), 212);
  assert.equal(convert("temperature", 32, "F", "C"), 0);
  assert.equal(convert("temperature", 0, "C", "F"), 32);
  assert.equal(convert("temperature", 0, "C", "K"), 273.15);
  assert.equal(convert("temperature", 273.15, "K", "C"), 0);
  assert.equal(convert("temperature", 212, "F", "C"), 100);
});

test("1 mile = 1.609344 km", () => {
  close(convert("length", 1, "mi", "km"), 1.609344, 1e-12);
  close(convert("length", 1.609344, "km", "mi"), 1, 1e-12);
  assert.equal(convert("length", 1, "in", "cm"), 2.54);
  assert.equal(convert("length", 1, "km", "m"), 1000);
});

test("mass, area, volume, speed, time and data", () => {
  assert.equal(convert("mass", 1, "kg", "g"), 1000);
  assert.equal(convert("mass", 1, "lb", "oz"), 16);
  assert.equal(convert("area", 1, "ha", "m2"), 10000);
  close(convert("volume", 1, "l", "ml"), 1000);
  close(convert("volume", 1, "gal", "l"), 3.785411784, 1e-12);
  close(convert("speed", 1, "mps", "kmh"), 3.6, 1e-12);
  assert.equal(convert("time", 1, "h", "s"), 3600);
  assert.equal(convert("time", 1, "min", "s"), 60);
  assert.equal(convert("time", 1, "yr", "d"), 365.25);
  assert.equal(convert("data", 1, "kB", "B"), 1000);
  assert.equal(convert("data", 1, "KiB", "B"), 1024);
  assert.equal(convert("data", 1, "GiB", "MiB"), 1024);
  assert.equal(convert("data", 8, "bit", "B"), 1);
});

test("identity and unknown units", () => {
  assert.equal(convert("length", 5, "m", "m"), 5);
  assert.throws(() => convert("length", 1, "m", "kg"));
  assert.throws(() => convert("nope", 1, "m", "km"));
});

test("locale number parsing", () => {
  assert.equal(parseLocaleNumber("1,5"), 1.5);
  assert.equal(parseLocaleNumber("1.5"), 1.5);
  assert.equal(parseLocaleNumber("1 234"), 1234);
  assert.equal(parseLocaleNumber("1.234,56"), 1234.56);
  assert.equal(parseLocaleNumber("1,234.56"), 1234.56);
  assert.equal(parseLocaleNumber("−2,5"), -2.5);
  assert.equal(parseLocaleNumber(""), null);
  assert.equal(parseLocaleNumber("abc"), null);
});
