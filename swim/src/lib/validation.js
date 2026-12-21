import { parseDate } from './dates.js';
import { parseSwimTime } from './time.js';

// Tiny declarative validator: rules return an error message or ''.
export const rules = {
  required: (msg = 'To pole jest wymagane') => (v) => (v == null || String(v).trim() === '' ? msg : ''),
  date: (msg = 'Podaj poprawną datę') => (v) => (v && !parseDate(v) ? msg : ''),
  time: (msg = 'Format godziny: GG:MM') => (v) => (v && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(v) ? msg : ''),
  number: ({ min = -Infinity, max = Infinity, integer = false } = {}, msg) => (v) => {
    if (v === '' || v == null) return '';
    const n = Number(String(v).replace(',', '.'));
    if (!Number.isFinite(n)) return msg || 'Podaj liczbę';
    if (integer && !Number.isInteger(n)) return msg || 'Podaj liczbę całkowitą';
    if (n < min) return msg || `Minimum ${min}`;
    if (n > max) return msg || `Maksimum ${max}`;
    return '';
  },
  swimTime: (msg = 'Format czasu: 2:05.34 lub 58.12') => (v) => (v && parseSwimTime(v) == null ? msg : ''),
  maxLength: (n) => (v) => (v && String(v).length > n ? `Maksymalnie ${n} znaków` : ''),
  after: (getOther, msg = 'Data końca nie może być przed datą początku') => (v, values) => {
    const o = getOther(values);
    return v && o && v < o ? msg : '';
  },
};

/** schema: { field: [rule, rule] } -> { field: 'message' } (only failing fields). */
export function validate(values, schema) {
  const errors = {};
  for (const [field, list] of Object.entries(schema)) {
    for (const rule of list) {
      const msg = rule(values[field], values);
      if (msg) {
        errors[field] = msg;
        break;
      }
    }
  }
  return errors;
}

export const toNumber = (v) => {
  if (v === '' || v == null) return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
};
