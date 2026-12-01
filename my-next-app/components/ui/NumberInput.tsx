'use client';

import { useLayoutEffect, useRef, type ComponentPropsWithoutRef } from 'react';
import { formatNumberInput, formatNumber, numberInputValue } from '@/lib/numbers';

type Props = Omit<ComponentPropsWithoutRef<'input'>, 'type' | 'inputMode' | 'value' | 'onChange' | 'min' | 'max'> & {
  value: string;
  onValueChange: (value: string) => void;
  decimal?: boolean;
  min?: number;
  max?: number;
};

export default function NumberInput({ value, onValueChange, decimal = false, min = 0, max = Number.MAX_SAFE_INTEGER, onKeyDown, ...props }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const formatted = formatNumberInput(value, decimal);

  useLayoutEffect(() => {
    const parsed = numberInputValue(formatted);
    input.current?.setCustomValidity(formatted && (!Number.isFinite(parsed) || parsed < min || parsed > max)
      ? `Nhập số từ ${formatNumber(min)} đến ${formatNumber(max)}.` : '');
    if (caret.current === null) return;
    input.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [formatted, min, max]);

  return (
    <input {...props} ref={input} type="text" inputMode={decimal ? 'decimal' : 'numeric'} value={formatted}
      onKeyDown={event => {
        onKeyDown?.(event);
        const field = event.currentTarget;
        const start = field.selectionStart;
        if (event.defaultPrevented || start === null || start !== field.selectionEnd) return;
        if (event.key === 'Backspace' && formatted[start - 1] === '.') field.setSelectionRange(start - 1, start - 1);
        if (event.key === 'Delete' && formatted[start] === '.') field.setSelectionRange(start + 1, start + 1);
      }}
      onChange={event => {
        const field = event.target;
        if (/[-−]/.test(field.value)) return;
        const value = formatNumberInput(field.value, decimal);
        const digits = field.value.slice(0, field.selectionStart ?? field.value.length).replace(decimal ? /[^\d,]/g : /\D/g, '').length;
        let position = 0;
        let remaining = digits;
        while (position < value.length && remaining > 0) {
          if (value[position] !== '.') remaining--;
          position++;
        }
        if (value === formatted) {
          field.value = formatted;
          field.setSelectionRange(position, position);
        } else {
          caret.current = position;
          onValueChange(value);
        }
      }}
    />
  );
}
