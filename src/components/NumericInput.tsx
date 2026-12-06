import React, { useEffect, useState } from 'react';

interface NumericInputProps {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  placeholder?: string;
  className?: string;
  id?: string;
  disabled?: boolean;
  ariaLabel?: string;
}

/**
 * Natural numeric input that lets users clear the field, backspace freely,
 * and type multi-digit numbers without stuck leading '0' or 'NaN' glitches.
 */
export const NumericInput: React.FC<NumericInputProps> = ({
  value,
  onChange,
  min = 0,
  max = 999,
  placeholder,
  className = '',
  id,
  disabled = false,
  ariaLabel,
}) => {
  const [raw, setRaw] = useState<string>(String(value));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setRaw(String(value));
    }
  }, [value, focused]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = e.target.value;
    // Allow empty string or digits only while typing
    if (next === '' || /^\d+$/.test(next)) {
      if (next === '') {
        setRaw('');
        return;
      }
      const normalized = next.replace(/^0+(?=\d)/, '');
      const parsed = parseInt(normalized, 10);
      if (!Number.isNaN(parsed)) {
        if (parsed > max) {
          setRaw(String(max));
          onChange(max);
        } else {
          setRaw(normalized);
          if (parsed >= min) {
            onChange(parsed);
          }
        }
      }
    }
  };

  const handleBlur = () => {
    setFocused(false);
    if (raw.trim() === '') {
      const fallback = min;
      setRaw(String(fallback));
      onChange(fallback);
      return;
    }
    const parsed = parseInt(raw, 10);
    if (Number.isNaN(parsed)) {
      setRaw(String(value));
      return;
    }
    const clamped = Math.max(min, Math.min(max, parsed));
    setRaw(String(clamped));
    onChange(clamped);
  };

  return (
    <input
      id={id}
      type="text"
      inputMode="numeric"
      pattern="[0-9]*"
      disabled={disabled}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={raw}
      onFocus={() => setFocused(true)}
      onChange={handleChange}
      onBlur={handleBlur}
      className={`font-mono-tabular ${className}`}
    />
  );
};
