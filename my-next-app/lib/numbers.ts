const vietnameseNumber = new Intl.NumberFormat('vi-VN', { useGrouping: 'always', maximumFractionDigits: 6 });

export function formatNumber(value: number) {
  return vietnameseNumber.format(value);
}

export function formatMoney(value: number) {
  return formatNumber(value) + '\u00a0₫';
}

export function numberInputValue(value: string) {
  return value && value !== ',' ? Number(value.replace(/\./g, '').replace(',', '.')) : NaN;
}

export function formatNumberInput(value: string, decimal: boolean) {
  const cleaned = value.replace(decimal ? /[^0-9,]/g : /[^0-9]/g, '');
  const separator = cleaned.indexOf(',');
  const integer = (separator < 0 ? cleaned : cleaned.slice(0, separator)).replace(/^0+(?=\d)/, '');
  const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  if (separator < 0) return grouped;
  const fraction = cleaned.slice(separator + 1).replace(/,/g, '');
  return (grouped || '0') + ',' + fraction;
}
