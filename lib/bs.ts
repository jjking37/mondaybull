// Black-Scholes European option pricing for the quick premium estimator.

function erf(x: number) {
  // Abramowitz-Stegun 7.1.26
  const s = Math.sign(x);
  x = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * x);
  const y = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return s * y;
}
export const normCdf = (x: number) => 0.5 * (1 + erf(x / Math.SQRT2));

export function blackScholes(
  type: "put" | "call",
  spot: number,
  strike: number,
  dte: number,
  ivPct: number,
  r = 0.045
) {
  const T = Math.max(dte, 0.5) / 365;
  const sigma = Math.max(ivPct, 1) / 100;
  const d1 = (Math.log(spot / strike) + (r + (sigma * sigma) / 2) * T) / (sigma * Math.sqrt(T));
  const d2 = d1 - sigma * Math.sqrt(T);
  const price =
    type === "call"
      ? spot * normCdf(d1) - strike * Math.exp(-r * T) * normCdf(d2)
      : strike * Math.exp(-r * T) * normCdf(-d2) - spot * normCdf(-d1);
  const probOtm = type === "put" ? normCdf(d2) : normCdf(-d2); // prob. option expires worthless
  return { price: Math.max(price, 0), probOtm, delta: type === "call" ? normCdf(d1) : normCdf(d1) - 1 };
}
