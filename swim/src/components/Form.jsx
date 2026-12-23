import { useMemo, useRef, useState } from 'react';
import { validate } from '../lib/validation.js';
import { formatSwimTime, maskSwimTime, parseSwimTime } from '../lib/time.js';
import { Icon } from './Icon.jsx';

/** Form state + validation. Errors appear after the first save attempt or after a field is left. */
export function useForm(initial, schema = {}) {
  const [values, setValues] = useState(initial);
  const [start] = useState(() => JSON.stringify(initial));
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const errors = useMemo(() => validate(values, typeof schema === 'function' ? schema(values) : schema), [values, schema]);
  const visible = useMemo(() => {
    if (submitted) return errors;
    const out = {};
    for (const k of Object.keys(errors)) if (touched[k]) out[k] = errors[k];
    return out;
  }, [errors, touched, submitted]);
  return {
    values,
    errors: visible,
    allErrors: errors,
    isValid: Object.keys(errors).length === 0,
    dirty: JSON.stringify(values) !== start,
    set: (field, v) => setValues((s) => ({ ...s, [field]: typeof v === 'function' ? v(s[field]) : v })),
    setMany: (patch) => setValues((s) => ({ ...s, ...patch })),
    touch: (field) => setTouched((t) => ({ ...t, [field]: true })),
    /** Returns true when valid (and marks all errors visible otherwise). */
    check() {
      setSubmitted(true);
      return Object.keys(errors).length === 0;
    },
    bind(field) {
      return {
        value: values[field] ?? '',
        onChange: (e) => setValues((s) => ({ ...s, [field]: e?.target ? e.target.value : e })),
        onBlur: () => setTouched((t) => ({ ...t, [field]: true })),
        'aria-invalid': visible[field] ? true : undefined,
      };
    },
  };
}

export function FGroup({ title, note, children }) {
  return (
    <>
      {title && <div className="fgroup-title">{title}</div>}
      <div className="fgroup">{children}</div>
      {note && <div className="fgroup-note">{note}</div>}
    </>
  );
}

export function FRow({ label, error, children, htmlFor }) {
  return (
    <>
      <div className={`frow ${error ? 'invalid' : ''}`}>
        <label htmlFor={htmlFor}>{label}</label>
        <div className="fcontrol">{children}</div>
      </div>
      {error && <div className="field-error">{error}</div>}
    </>
  );
}

export function FBlock({ label, error, children, htmlFor }) {
  return (
    <>
      <div className={`frow-block ${error ? 'invalid' : ''}`}>
        {label && <label htmlFor={htmlFor}>{label}</label>}
        {children}
      </div>
      {error && <div className="field-error">{error}</div>}
    </>
  );
}

let idSeq = 0;
const nextId = () => `f${++idSeq}`;

export function TextField({ label, error, placeholder, type = 'text', inputMode, suffix, autoFocus, ...bind }) {
  const [id] = useState(nextId);
  return (
    <FRow label={label} error={error} htmlFor={id}>
      <input id={id} className="input" type={type} inputMode={inputMode} placeholder={placeholder} autoFocus={autoFocus} {...bind} />
      {suffix && <span className="unit-suffix">{suffix}</span>}
    </FRow>
  );
}

/**
 * Swim time input. On the numeric keypad only digits are typed and ":" and "." appear by
 * themselves. Typing or pasting a separator (hardware keyboard) switches to free text.
 */
export function SwimTimeField({ value, onChange, onBlur, hint = true, ...rest }) {
  const freeText = useRef(false);
  const handle = (e) => {
    const next = e.target.value;
    const { data, inputType } = e.nativeEvent;
    if (!next) freeText.current = false;
    else {
      const inserted = data ?? (inputType?.startsWith('delete') ? '' : next);
      if (/[:.,]/.test(inserted)) freeText.current = true;
    }
    onChange(freeText.current ? next : maskSwimTime(next));
  };
  const leave = (e) => {
    const ms = parseSwimTime(value);
    if (ms != null) onChange(formatSwimTime(ms));
    freeText.current = false;
    onBlur?.(e);
  };
  return (
    <>
      <TextField {...rest} inputMode="numeric" autoComplete="off" value={value} onChange={handle} onBlur={leave} />
      {hint && <div className="field-hint">Wpisz same cyfry, np. 20534 → 2:05.34</div>}
    </>
  );
}

export function NumberField({ label, error, placeholder, suffix, decimal, ...bind }) {
  return <TextField label={label} error={error} placeholder={placeholder ?? '0'} inputMode={decimal ? 'decimal' : 'numeric'} suffix={suffix} {...bind} />;
}

export function DateField({ label, error, type = 'date', ...bind }) {
  const [id] = useState(nextId);
  return (
    <FRow label={label} error={error} htmlFor={id}>
      <input id={id} className="input" type={type} {...bind} />
    </FRow>
  );
}

export function SelectField({ label, error, options, placeholder, ...bind }) {
  const [id] = useState(nextId);
  return (
    <FRow label={label} error={error} htmlFor={id}>
      <select id={id} className="select" {...bind}>
        {placeholder && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={String(o.value)} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FRow>
  );
}

export function TextAreaField({ label, error, placeholder, rows = 3, ...bind }) {
  const [id] = useState(nextId);
  return (
    <FBlock label={label} error={error} htmlFor={id}>
      <textarea id={id} className="textarea" rows={rows} placeholder={placeholder} {...bind} />
    </FBlock>
  );
}

export function Switch({ checked, onChange, label }) {
  return (
    <span className="switch">
      <input type="checkbox" role="switch" checked={!!checked} aria-label={label} onChange={(e) => onChange(e.target.checked)} />
      <span />
    </span>
  );
}

export function SwitchField({ label, checked, onChange, sub }) {
  return (
    <div className="frow">
      <div className="flabel grow" style={{ maxWidth: 'none' }}>
        {label}
        {sub && <div className="t-footnote muted">{sub}</div>}
      </div>
      <Switch checked={checked} onChange={onChange} label={label} />
    </div>
  );
}

/** Row of numbered buttons, e.g. fatigue 1-10. Clicking the active value clears it. */
export function ScaleField({ label, value, onChange, max = 5, min = 1, color, labels, block }) {
  const items = [];
  for (let i = min; i <= max; i++) items.push(i);
  const control = (
    <div className="scale" style={{ '--c': color, justifyContent: block ? 'flex-start' : undefined }}>
      {items.map((i) => (
        <button key={i} type="button" className={Number(value) === i ? 'on' : ''} aria-pressed={Number(value) === i} aria-label={`${label}: ${i}`} onClick={() => onChange(Number(value) === i ? '' : i)} title={labels?.[i - min]}>
          {i}
        </button>
      ))}
    </div>
  );
  if (block)
    return (
      <FBlock label={label}>
        {control}
        {labels && value ? <div className="t-footnote muted" style={{ marginTop: 6 }}>{labels[value - min]}</div> : null}
      </FBlock>
    );
  return <FRow label={label}>{control}</FRow>;
}

export function Stepper({ value, onChange, min = 0, max = 999, step = 1 }) {
  const v = Number(value) || 0;
  return (
    <span className="stepper">
      <button type="button" aria-label="Mniej" onClick={() => onChange(Math.max(min, v - step))}>
        <Icon name="Minus" size={16} />
      </button>
      <button type="button" aria-label="Więcej" onClick={() => onChange(Math.min(max, v + step))}>
        <Icon name="Plus" size={16} />
      </button>
    </span>
  );
}
