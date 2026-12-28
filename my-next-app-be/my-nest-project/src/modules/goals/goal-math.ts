import Decimal from 'decimal.js';

type Entry = { operation?: string; amount: number };
type Target = { unit: string; target: number; entries: Entry[] };
export const maxGoalAmount = 1e15;
const Amount = Decimal.clone({ precision: 36 });

export function isVnd(unit: string) {
  return /^(vnđ|vnd|₫|đ|đồng)$/iu.test(unit.trim());
}

// Fold in recording order. Dates describe the work, never reorder a calculation.
export function goalProgress(goal: Target, entries = goal.entries) {
  const currency = isVnd(goal.unit);
  let total = new Amount(0);
  const balances = entries.map(entry => {
    const value = entry.amount;
    switch (entry.operation) {
      case 'subtract': total = total.minus(value); break;
      case 'multiply': total = total.times(value).toDecimalPlaces(currency ? 0 : 6); break;
      case 'divide':
        if (!value) throw new RangeError('Số chia phải lớn hơn 0.');
        total = total.div(value).toDecimalPlaces(currency ? 0 : 6);
        break;
      default: total = total.plus(value);
    }
    return total.toNumber();
  });
  const percent = total.div(goal.target).times(100);
  const reached = total.gte(goal.target);
  const ratio = percent.toDecimalPlaces(2).toNumber();
  return {
    total: total.toNumber(), balances, reached,
    difference: total.minus(goal.target).abs().toNumber(),
    percent: !reached && ratio === 100 ? 99.99 : ratio,
    bar: Math.max(0, Math.min(100, percent.toNumber())),
  };
}
