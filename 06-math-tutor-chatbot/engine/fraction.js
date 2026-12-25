// Exact fractions so 1/3 + 1/3 = 2/3, not 0.6666666667.
const gcd = (a, b) => { // a loop, not recursion: huge fractions would overflow the call stack
  while (b !== 0n) [a, b] = [b, a % b];
  return a < 0n ? -a : a;
};
// About 2,400 digits. Bigger than any homework answer, small enough to always be instant.
// Without a limit, stacked powers like ((9^1000)^1000)^30 freeze the page.
const MAX_BITS = 8000n;
const LIMIT = 1n << MAX_BITS;
const bits = (n) => BigInt((n < 0n ? -n : n).toString(16).length * 4);
const TOO_BIG = 'That number gets too big for me to write out.';

export class Fraction {
  constructor(num, den = 1n) {
    num = BigInt(num);
    den = BigInt(den);
    if (den === 0n) throw new MathError("You can't divide by zero — it's undefined.");
    if (den < 0n) { num = -num; den = -den; }
    if (num > LIMIT || num < -LIMIT || den > LIMIT) throw new MathError(TOO_BIG);
    const g = gcd(num, den) || 1n;
    this.num = num / g;
    this.den = den / g;
  }

  static parse(text) {
    if (!/^\d+(\.\d+)?$/.test(text)) throw new MathError(`"${text}" isn't a number I understand.`);
    const [whole, dec = ''] = text.split('.');
    return new Fraction(BigInt(whole + dec), 10n ** BigInt(dec.length));
  }

  add(o) { return new Fraction(this.num * o.den + o.num * this.den, this.den * o.den); }
  sub(o) { return new Fraction(this.num * o.den - o.num * this.den, this.den * o.den); }
  mul(o) { return new Fraction(this.num * o.num, this.den * o.den); }
  div(o) {
    if (o.num === 0n) throw new MathError("You can't divide by zero — it's undefined.");
    return new Fraction(this.num * o.den, this.den * o.num);
  }
  pow(o) {
    if (o.den !== 1n) throw new MathError('Fractional exponents (roots) are coming soon.');
    if (o.num > 1000n || o.num < -1000n) throw new MathError("That exponent is too big for me.");
    const n = o.num < 0n ? -o.num : o.num;
    if (o.num < 0n && this.num === 0n) throw new MathError("0 to a negative power is undefined.");
    // Check before raising, because the power itself is the slow part.
    const size = bits(this.num) > bits(this.den) ? bits(this.num) : bits(this.den);
    if (n > 1n && this.num !== 0n && (size - 4n) * n > MAX_BITS) throw new MathError(TOO_BIG);
    const r = new Fraction(this.num ** n, this.den ** n);
    return o.num < 0n ? new Fraction(r.den, r.num) : r;
  }
  neg() { return new Fraction(-this.num, this.den); }

  isInteger() { return this.den === 1n; }
  toString() { return this.isInteger() ? `${this.num}` : `${this.num}/${this.den}`; }
  toDecimal(places = 6) {
    const value = Number(this.num) / Number(this.den);
    return Number.isFinite(value) ? String(Number(value.toFixed(places))) : this.toString();
  }
}

export class MathError extends Error {}
