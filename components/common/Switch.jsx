"use client";

/**
 * Switch aksesibel — role="switch" + aria-checked.
 * Dipakai untuk pengaturan on/off seperti "Akun privat".
 */
export default function Switch({
  checked,
  onChange,
  disabled = false,
  label,
  className = "",
}) {
  const on = Boolean(checked);
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange?.(!on)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-moki-accent/60 disabled:opacity-50 disabled:cursor-not-allowed ${
        on
          ? "bg-moki-accent border-moki-accent"
          : "bg-moki-bg border-moki-line"
      } ${className}`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-5 w-5 rounded-full bg-white shadow transform transition-transform ${
          on ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}
