import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { evaluate, ExprError } from "../js/parser.js";

const close = (actual, expected, eps = 1e-9) => {
  assert.ok(Math.abs(actual - expected) < eps, `${actual} !~ ${expected}`);
};

test("arithmetic and precedence", () => {
  assert.equal(evaluate("2+2"), 4);
  assert.equal(evaluate("10-3"), 7);
  assert.equal(evaluate("6*7"), 42);
  assert.equal(evaluate("8/2"), 4);
  assert.equal(evaluate("2+3*4"), 14);
  assert.equal(evaluate("(2+3)*4"), 20);
  assert.equal(evaluate("((2+3)*2)"), 10);
});

test("powers are right-associative and looser than unary minus", () => {
  assert.equal(evaluate("2^10"), 1024);
  assert.equal(evaluate("2**10"), 1024);
  assert.equal(evaluate("2^3^2"), 512);
  assert.equal(evaluate("-2^2"), -4);
  assert.equal(evaluate("(-2)^2"), 4);
  assert.equal(evaluate("2^-2"), 0.25);
  assert.equal(evaluate("81^(1/2)"), 9);
});

test("roots", () => {
  assert.equal(evaluate("sqrt(16)"), 4);
  assert.equal(evaluate("√9"), 3);
  assert.equal(evaluate("√(4+5)"), 3);
  assert.equal(evaluate("cbrt(27)"), 3);
  assert.equal(evaluate("∛8"), 2);
  assert.equal(evaluate("cbrt(-8)"), -2);
});

test("trig in degrees by default", () => {
  assert.equal(evaluate("sin(90)"), 1);
  assert.equal(evaluate("cos(0)"), 1);
  assert.equal(evaluate("tan(45)"), 1);
  assert.equal(evaluate("sin(270)"), -1);
  assert.equal(evaluate("cos(180)"), -1);
  assert.equal(evaluate("asin(1)"), 90);
  assert.equal(evaluate("acos(0)"), 90);
  assert.equal(evaluate("atan(1)"), 45);
  assert.throws(() => evaluate("tan(90)"), (e) => e instanceof ExprError && e.code === "domain");
});

test("trig in radians", () => {
  close(evaluate("sin(pi/2)", { angle: "rad" }), 1);
  close(evaluate("cos(0)", { angle: "rad" }), 1);
  close(evaluate("sin(π/2)", { angle: "rad" }), 1);
});

test("log, ln, exp and constants", () => {
  assert.equal(evaluate("log(100)"), 2);
  assert.equal(evaluate("log10(1000)"), 3);
  close(evaluate("ln(e)"), 1);
  assert.equal(evaluate("log2(8)"), 3);
  close(evaluate("exp(1)"), Math.E);
  close(evaluate("pi"), Math.PI);
  close(evaluate("2π"), 2 * Math.PI);
  close(evaluate("2e"), 2 * Math.E);
  assert.equal(evaluate("abs(-5)"), 5);
  assert.equal(evaluate("abs(-3+1)"), 2);
});

test("factorial, percent and mod", () => {
  assert.equal(evaluate("5!"), 120);
  assert.equal(evaluate("0!"), 1);
  assert.equal(evaluate("3!^2"), 36);
  assert.equal(evaluate("2^3!"), 64);
  assert.equal(evaluate("50%"), 0.5);
  assert.equal(evaluate("200*10%"), 20);
  assert.equal(evaluate("mod(7, 4)"), 3);
  assert.equal(evaluate("mod(7;4)"), 3);
  assert.equal(evaluate("7 mod 4"), 3);
  assert.equal(evaluate("1,5 mod 2"), 1.5);
});

test("decimal comma and dot, scientific notation, juxtaposition", () => {
  assert.equal(evaluate("1,5+1,5"), 3);
  assert.equal(evaluate("1.5+1.5"), 3);
  close(evaluate("sin(1,5)", { angle: "rad" }), Math.sin(1.5));
  assert.equal(evaluate("2e3"), 2000);
  close(evaluate("2e"), 2 * Math.E);
  assert.equal(evaluate("2(3+4)"), 14);
  assert.equal(evaluate("(2)(3)"), 6);
  assert.equal(evaluate("(2+3)(4+1)"), 25);
  assert.equal(evaluate("sin90"), 1);
  assert.equal(evaluate("2sin(90)"), 2);
  assert.equal(evaluate("sin 90"), 1);
});

test("unicode operators and whitespace", () => {
  assert.equal(evaluate("8 ÷ 2"), 4);
  assert.equal(evaluate("3 × 4"), 12);
  assert.equal(evaluate("5 − 2"), 3);
  assert.equal(evaluate("  2 + 2  "), 4);
});

test("errors", () => {
  assert.throws(() => evaluate(""), (e) => e.code === "empty");
  assert.throws(() => evaluate("   "), (e) => e.code === "empty");
  assert.throws(() => evaluate("1/0"), (e) => e.code === "div0");
  assert.throws(() => evaluate("mod(1, 0)"), (e) => e.code === "div0");
  assert.throws(() => evaluate("(2+3"), (e) => e.code === "paren");
  assert.throws(() => evaluate("2)"), (e) => e.code === "paren");
  assert.throws(() => evaluate("sqrt(-1)"), (e) => e.code === "domain");
  assert.throws(() => evaluate("ln(0)"), (e) => e.code === "domain");
  assert.throws(() => evaluate("log(-2)"), (e) => e.code === "domain");
  assert.throws(() => evaluate("asin(2)"), (e) => e.code === "domain");
  assert.throws(() => evaluate("1.5!"), (e) => e.code === "factorial");
  assert.throws(() => evaluate("(-1)!"), (e) => e.code === "factorial");
  assert.throws(() => evaluate("foo"), (e) => e.code === "unknown");
  assert.throws(() => evaluate("mod(1)"), (e) => e.code === "arity");
  assert.throws(() => evaluate("2+"), (e) => e.code === "invalid");
});

test("source does not evaluate arbitrary code", () => {
  const src = fs.readFileSync(new URL("../js/parser.js", import.meta.url), "utf8");
  assert.doesNotMatch(src, /\beval\s*\(/);
  assert.doesNotMatch(src, /\bnew\s+Function\b/);
  assert.doesNotMatch(src, /\bFunction\s*\(/);
});
