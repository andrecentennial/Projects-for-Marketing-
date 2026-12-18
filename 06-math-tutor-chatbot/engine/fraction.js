// Exact fractions so 1/3 + 1/3 = 2/3, not 0.6666666667.
const gcd = (a, b) => (b === 0n ? (a < 0n ? -a : a) : gcd(b, a % b));

export class Fraction {
  constructor(num, den = 1n) {
    num = BigInt(num);
    den = BigInt(den);
    if (den === 0n) throw new MathError("You can't divide by zero — it's undefined.");
    if (den < 0n) { num = -num; den = -den; }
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
