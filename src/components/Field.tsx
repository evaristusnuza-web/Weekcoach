import { useId, type ReactNode } from 'react';
import { CheckCircle2, Circle } from 'lucide-react';
import { useI18n } from '../i18n';
import { WEEKDAYS, toMinutes } from '../lib/time';
import type { Weekday } from '../types';

/** A label + control + help text, so every form looks the same. */
function Wrapper({
  label,
  hint,
  error,
  htmlFor,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string;
  htmlFor: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label className="label" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="mt-1 text-sm font-medium text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={`${htmlFor}-hint`} className="mt-1 text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  hint,
  error,
  autoComplete,
  inputMode,
  maxLength = 80,
}: {
  label: string;
  value: string;
  onChange(next: string): void;
  placeholder?: string;
  hint?: ReactNode;
  error?: string;
  autoComplete?: string;
  inputMode?: 'text' | 'email' | 'numeric';
  maxLength?: number;
}) {
  const id = useId();
  return (
    <Wrapper label={label} hint={hint} error={error} htmlFor={id}>
      <input
        id={id}
        className={`field ${error ? 'field-error' : ''}`}
        type="text"
        value={value}
        placeholder={placeholder}
        autoComplete={autoComplete}
        inputMode={inputMode}
        maxLength={maxLength}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        onChange={event => onChange(event.target.value)}
      />
    </Wrapper>
  );
}

export function TimeField({
  label,
  value,
  onChange,
  hint,
  error,
}: {
  label: string;
  value: string;
  onChange(next: string): void;
  hint?: ReactNode;
  error?: string;
}) {
  const id = useId();
  return (
    <Wrapper label={label} hint={hint} error={error} htmlFor={id}>
      <input
        id={id}
        className={`field ${error ? 'field-error' : ''}`}
        type="time"
        value={value}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        onChange={event => onChange(event.target.value)}
      />
    </Wrapper>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min = 1,
  max = 999,
  step = 1,
  hint,
  error,
}: {
  label: string;
  value: number;
  onChange(next: number): void;
  min?: number;
  max?: number;
  step?: number;
  hint?: ReactNode;
  error?: string;
}) {
  const id = useId();
  return (
    <Wrapper label={label} hint={hint} error={error} htmlFor={id}>
      <input
        id={id}
        className={`field ${error ? 'field-error' : ''}`}
        type="number"
        inputMode="numeric"
        value={Number.isFinite(value) ? value : ''}
        min={min}
        max={max}
        step={step}
        aria-invalid={Boolean(error)}
        onChange={event => onChange(Number(event.target.value))}
      />
    </Wrapper>
  );
}

export function SelectField<T extends string | number>({
  label,
  value,
  onChange,
  options,
  hint,
}: {
  label: string;
  value: T;
  onChange(next: T): void;
  options: { value: T; label: string }[];
  hint?: ReactNode;
}) {
  const id = useId();
  return (
    <Wrapper label={label} hint={hint} htmlFor={id}>
      <select
        id={id}
        className="field"
        value={String(value)}
        onChange={event => {
          const raw = event.target.value;
          const match = options.find(option => String(option.value) === raw);
          if (match) onChange(match.value);
        }}
      >
        {options.map(option => (
          <option key={String(option.value)} value={String(option.value)}>
            {option.label}
          </option>
        ))}
      </select>
    </Wrapper>
  );
}

/** Pick the days a duty repeats on. Buttons stay pressed, so colour is not the only clue. */
/**
 * A yes/no row that is 48px tall, says its state in words as well as in colour,
 * and works with a keyboard (role="switch").
 */
export function SwitchField({
  label,
  help,
  checked,
  onChange,
  onLabel,
  offLabel,
}: {
  label: string;
  help?: ReactNode;
  checked: boolean;
  onChange(next: boolean): void;
  onLabel: string;
  offLabel: string;
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-xl border border-line bg-surface p-3">
      <span className="min-w-0">
        <span className="block font-medium">{label}</span>
        {help ? <span className="mt-1 block text-sm text-muted">{help}</span> : null}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`flex min-h-12 shrink-0 items-center gap-2 rounded-full border px-3 text-sm font-semibold transition ${
          checked
            ? 'border-transparent bg-success text-[#1E1B2E]'
            : 'border-line bg-surface-2 text-muted'
        }`}
      >
        {checked ? <CheckCircle2 size={16} aria-hidden /> : <Circle size={16} aria-hidden />}
        {checked ? onLabel : offLabel}
      </button>
    </div>
  );
}

export function DayPicker({
  label,
  selected,
  onChange,
  error,
}: {
  label: string;
  selected: Weekday[];
  onChange(next: Weekday[]): void;
  error?: string;
}) {
  const { dayNames } = useI18n();
  const toggle = (day: Weekday) =>
    onChange(
      selected.includes(day)
        ? selected.filter(item => item !== day)
        : ([...selected, day].sort((a, b) => a - b) as Weekday[]),
    );

  return (
    <fieldset>
      <legend className="label">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {WEEKDAYS.map(day => {
          const on = selected.includes(day);
          return (
            <button
              key={day}
              type="button"
              aria-pressed={on}
              onClick={() => toggle(day)}
              className={`min-h-12 min-w-14 rounded-xl border px-3 text-sm font-semibold transition ${
                on
                  ? 'border-brand bg-brand text-brand-ink'
                  : 'border-line bg-surface text-ink hover:bg-surface-2'
              }`}
            >
              {dayNames.short[day]}
              {on ? (
                <span className="ml-1" aria-hidden>
                  ✓
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      {error ? (
        <p role="alert" className="mt-1 text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

/** "22:00 to 01:00" -> 180 min, and honest about passing midnight. */
export function timeRangeError(start: string, end: string, t: (key: string) => string): string {
  const s = toMinutes(start);
  const e = toMinutes(end);
  if (Number.isNaN(s) || Number.isNaN(e)) return t('common.invalidTime');
  if (s === e) return t('common.endAfterStart');
  return '';
}
