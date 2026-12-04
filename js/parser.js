/**
 * Safe arithmetic parser for EDUW Számoló.
 * Tokenises and evaluates with a recursive descent parser. No eval, no Function.
 */

export class ExprError extends Error {
  constructor(code) {
    super(code);
    this.name = "ExprError";
    this.code = code;
  }
}

const FN = {
  sin: 1, cos: 1, tan: 1,
  asin: 1, acos: 1, atan: 1,
  sinh: 1, cosh: 1, tanh: 1,
  log: 1, log10: 1, ln: 1, log2: 1,
  sqrt: 1, cbrt: 1, abs: 1, exp: 1, fact: 1,
  mod: 2, atan2: 2,
};

const MAX_LEN = 500;
const MAX_DEPTH = 100;

function almost(a, b) {
  return Math.abs(a - b) < 1e-9;
}

function factorial(n) {
  if (!Number.isFinite(n) || n < 0 || Math.floor(n) !== n) throw new ExprError("factorial");
  if (n > 170) throw new ExprError("overflow");
  let r = 1;
  for (let i = 2; i <= n; i++) r *= i;
  return r;
}

function sinDeg(x) {
  const a = ((x % 360) + 360) % 360;
  if (almost(a, 0) || almost(a, 180)) return 0;
  if (almost(a, 90)) return 1;
  if (almost(a, 270)) return -1;
  return Math.sin((x * Math.PI) / 180);
}

function cosDeg(x) {
  const a = ((x % 360) + 360) % 360;
  if (almost(a, 90) || almost(a, 270)) return 0;
  if (almost(a, 0)) return 1;
  if (almost(a, 180)) return -1;
  return Math.cos((x * Math.PI) / 180);
}

function tanDeg(x) {
  const a = ((x % 180) + 180) % 180;
  if (almost(a, 90)) throw new ExprError("domain");
  if (almost(a, 0)) return 0;
  if (almost(a, 45)) return 1;
  if (almost(a, 135)) return -1;
  return Math.tan((x * Math.PI) / 180);
}

function tanRad(x) {
  const c = Math.cos(x);
  if (Math.abs(c) < 1e-12) throw new ExprError("domain");
  return Math.sin(x) / c;
}

function fromRad(rad, angle) {
  if (angle === "rad") return rad;
  const deg = (rad * 180) / Math.PI;
  const rounded = Math.round(deg);
  if (Math.abs(deg - rounded) < 1e-9) return rounded;
  return deg;
}

function tokenize(input) {
  const s = input;
  const tokens = [];
  const parenStack = [];
  let i = 0;

  const commaIsDecimal = (index) => {
    if (s[index] !== ",") return false;
    if (!/[0-9]/.test(s[index + 1] || "")) return false;
    const top = parenStack[parenStack.length - 1];
    if (top && top.kind === "call" && FN[top.name] > 1) return false;
    return true;
  };

  const readNumber = (start) => {
    let j = start;
    let sawDigit = false;
    let sawSep = false;
    const eatSep = () => {
      if (sawSep) return false;
      if (s[j] === ".") {
        sawSep = true;
        j++;
        return true;
      }
      if (s[j] === "," && commaIsDecimal(j)) {
        sawSep = true;
        j++;
        return true;
      }
      return false;
    };
    eatSep();
    while (/[0-9]/.test(s[j] || "")) {
      sawDigit = true;
      j++;
    }
    if (eatSep()) {
      while (/[0-9]/.test(s[j] || "")) {
        sawDigit = true;
        j++;
      }
    }
    if (!sawDigit) return null;
    if (s[j] === "e" || s[j] === "E") {
      let k = j + 1;
      if (s[k] === "+" || s[k] === "-") k++;
      const expAt = k;
      while (/[0-9]/.test(s[k] || "")) k++;
      if (k > expAt) j = k;
    }
    const raw = s.slice(start, j).replace(",", ".");
    const value = Number(raw);
    if (!Number.isFinite(value)) throw new ExprError("overflow");
    return { value, end: j };
  };

  const readIdent = (start) => {
    if (s[start] === "π") return { value: "π", end: start + 1 };
    if (!/[A-Za-z]/.test(s[start] || "")) return null;
    let j = start + 1;
    while (/[A-Za-z]/.test(s[j] || "")) j++;
    let k = j;
    while (/[0-9]/.test(s[k] || "")) k++;
    if (k > j && FN[s.slice(start, k).toLowerCase()]) {
      return { value: s.slice(start, k).toLowerCase(), end: k };
    }
    return { value: s.slice(start, j).toLowerCase(), end: j };
  };

  while (i < s.length) {
    const c = s[i];
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    if (c === "*" && s[i + 1] === "*") {
      tokens.push({ type: "op", value: "^" });
      i += 2;
      continue;
    }
    if (c === "√" || c === "∛") {
      tokens.push({ type: "prefix", value: c === "√" ? "sqrt" : "cbrt" });
      i++;
      continue;
    }
    if ("+-−–*/×·÷^!%".includes(c)) {
      const map = { "−": "-", "–": "-", "×": "*", "·": "*", "÷": "/" };
      tokens.push({ type: "op", value: map[c] || c });
      i++;
      continue;
    }
    if (c === "(") {
      const prev = tokens[tokens.length - 1];
      if (prev?.type === "ident" && FN[prev.value]) parenStack.push({ kind: "call", name: prev.value });
      else parenStack.push({ kind: "group" });
      tokens.push({ type: "lparen" });
      i++;
      continue;
    }
    if (c === ")") {
      parenStack.pop();
      tokens.push({ type: "rparen" });
      i++;
      continue;
    }
    if (/[0-9.]/.test(c) || (c === "," && commaIsDecimal(i))) {
      const num = readNumber(i);
      if (!num) throw new ExprError("invalid");
      tokens.push({ type: "num", value: num.value });
      i = num.end;
      continue;
    }
    if (c === "," || c === ";") {
      tokens.push({ type: "comma" });
      i++;
      continue;
    }
    const ident = readIdent(i);
    if (ident) {
      tokens.push({ type: "ident", value: ident.value });
      i = ident.end;
      continue;
    }
    throw new ExprError("invalid");
  }
  return tokens;
}

class Parser {
  constructor(tokens, angle) {
    this.tokens = tokens;
    this.i = 0;
    this.angle = angle;
    this.depth = 0;
  }

  peek() {
    return this.tokens[this.i];
  }

  next() {
    return this.tokens[this.i++];
  }

  parseExpr() {
    if (++this.depth > MAX_DEPTH) throw new ExprError("depth");
    try {
      return this.parseAdd();
    } finally {
      this.depth--;
    }
  }

  parseAdd() {
    let left = this.parseMul();
    for (;;) {
      const t = this.peek();
      if (t?.type !== "op" || (t.value !== "+" && t.value !== "-")) break;
      this.next();
      const right = this.parseMul();
      left = t.value === "+" ? left + right : left - right;
    }
    return left;
  }

  parseMul() {
    let left = this.parseUnary();
    for (;;) {
      const t = this.peek();
      if (t?.type === "op" && (t.value === "*" || t.value === "/")) {
        this.next();
        const right = this.parseUnary();
        if (t.value === "/" && right === 0) throw new ExprError("div0");
        left = t.value === "*" ? left * right : left / right;
        continue;
      }
      if (t?.type === "ident" && t.value === "mod" && this.tokens[this.i + 1]?.type !== "lparen") {
        this.next();
        const right = this.parseUnary();
        if (right === 0) throw new ExprError("div0");
        left = left % right;
        continue;
      }
      if (this.startsImplicit()) {
        const before = this.i;
        const right = this.parseUnary();
        if (this.i === before) throw new ExprError("invalid");
        left *= right;
        continue;
      }
      break;
    }
    return left;
  }

  startsImplicit() {
    const t = this.peek();
    if (!t) return false;
    if (t.type === "num" || t.type === "prefix" || t.type === "lparen") return true;
    if (t.type === "ident") {
      if (t.value === "mod" && this.tokens[this.i + 1]?.type !== "lparen") return false;
      return true;
    }
    return false;
  }

  parseUnary() {
    const t = this.peek();
    if (t?.type === "op" && (t.value === "+" || t.value === "-")) {
      this.next();
      const v = this.parseUnary();
      return t.value === "-" ? -v : v;
    }
    if (t?.type === "prefix") {
      this.next();
      const v = this.parseUnary();
      return this.applyFn(t.value, [v]);
    }
    return this.parsePower();
  }

  parsePower() {
    const left = this.parsePostfix();
    const t = this.peek();
    if (t?.type === "op" && t.value === "^") {
      this.next();
      const right = this.parseUnary();
      const v = left ** right;
      if (!Number.isFinite(v)) throw new ExprError("domain");
      return v;
    }
    return left;
  }

  parsePostfix() {
    let v = this.parsePrimary();
    for (;;) {
      const t = this.peek();
      if (t?.type === "op" && t.value === "!") {
        this.next();
        v = factorial(v);
        continue;
      }
      if (t?.type === "op" && t.value === "%") {
        this.next();
        v = v / 100;
        continue;
      }
      break;
    }
    return v;
  }

  parsePrimary() {
    const t = this.peek();
    if (!t) throw new ExprError("invalid");
    if (t.type === "num") {
      this.next();
      return t.value;
    }
    if (t.type === "lparen") {
      this.next();
      const v = this.parseExpr();
      if (this.peek()?.type !== "rparen") throw new ExprError("paren");
      this.next();
      return v;
    }
    if (t.type === "rparen") throw new ExprError("paren");
    if (t.type === "ident") {
      this.next();
      const name = t.value;
      if (FN[name]) return this.parseCall(name);
      if (name === "pi" || name === "π") return Math.PI;
      if (name === "e") return Math.E;
      if (name === "tau") return Math.PI * 2;
      throw new ExprError("unknown");
    }
    throw new ExprError("invalid");
  }

  parseCall(name) {
    const arity = FN[name];
    if (this.peek()?.type === "lparen") {
      this.next();
      const args = [];
      if (this.peek()?.type !== "rparen") {
        args.push(this.parseExpr());
        while (this.peek()?.type === "comma") {
          this.next();
          args.push(this.parseExpr());
        }
        if (this.peek()?.type !== "rparen") throw new ExprError("paren");
      }
      this.next();
      if (args.length !== arity) throw new ExprError("arity");
      return this.applyFn(name, args);
    }
    if (arity !== 1) throw new ExprError("arity");
    return this.applyFn(name, [this.parseUnary()]);
  }

  applyFn(name, args) {
    const angle = this.angle;
    const x = args[0];
    let v;
    switch (name) {
      case "sin":
        v = angle === "rad" ? Math.sin(x) : sinDeg(x);
        break;
      case "cos":
        v = angle === "rad" ? Math.cos(x) : cosDeg(x);
        break;
      case "tan":
        v = angle === "rad" ? tanRad(x) : tanDeg(x);
        break;
      case "asin":
        if (x < -1 || x > 1) throw new ExprError("domain");
        v = fromRad(Math.asin(x), angle);
        break;
      case "acos":
        if (x < -1 || x > 1) throw new ExprError("domain");
        v = fromRad(Math.acos(x), angle);
        break;
      case "atan":
        v = fromRad(Math.atan(x), angle);
        break;
      case "sinh":
        v = Math.sinh(x);
        break;
      case "cosh":
        v = Math.cosh(x);
        break;
      case "tanh":
        v = Math.tanh(x);
        break;
      case "log":
      case "log10":
        if (!(x > 0)) throw new ExprError("domain");
        v = Math.log10(x);
        break;
      case "ln":
        if (!(x > 0)) throw new ExprError("domain");
        v = Math.log(x);
        break;
      case "log2":
        if (!(x > 0)) throw new ExprError("domain");
        v = Math.log2(x);
        break;
      case "sqrt":
        if (x < 0) throw new ExprError("domain");
        v = Math.sqrt(x);
        break;
      case "cbrt":
        v = Math.cbrt(x);
        break;
      case "abs":
        v = Math.abs(x);
        break;
      case "exp":
        v = Math.exp(x);
        break;
      case "fact":
        v = factorial(x);
        break;
      case "mod":
        if (args[1] === 0) throw new ExprError("div0");
        v = x % args[1];
        break;
      case "atan2":
        v = fromRad(Math.atan2(x, args[1]), angle);
        break;
      default:
        throw new ExprError("unknown");
    }
    if (!Number.isFinite(v)) throw new ExprError("overflow");
    return v;
  }

  finish(value) {
    const t = this.peek();
    if (!t) return value;
    if (t.type === "rparen") throw new ExprError("paren");
    throw new ExprError("invalid");
  }
}

/**
 * Evaluate a calculator expression.
 * @param {string} input
 * @param {{ angle?: "deg" | "rad" }} [options]
 * @returns {number}
 */
export function evaluate(input, options = {}) {
  if (typeof input !== "string") throw new ExprError("invalid");
  const src = input.trim();
  if (!src) throw new ExprError("empty");
  if (src.length > MAX_LEN) throw new ExprError("invalid");
  const angle = options.angle === "rad" ? "rad" : "deg";
  const tokens = tokenize(src);
  if (!tokens.length) throw new ExprError("empty");
  const parser = new Parser(tokens, angle);
  const value = parser.parseExpr();
  const done = parser.finish(value);
  if (!Number.isFinite(done)) throw new ExprError("overflow");
  return Object.is(done, -0) ? 0 : done;
}
