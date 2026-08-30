'use client';

import { useState, type ReactNode } from 'react';

export type Tone = 'neutral' | 'accent' | 'success' | 'danger' | 'warning';

const TONE_CLASSES: Record<Tone, string> = {
  neutral: 'badge-neutral',
  accent: 'badge-accent',
  success: 'badge-success',
  danger: 'badge-danger',
  warning: 'badge-warning',
};

const TONE_TEXT: Record<Tone, string> = {
  neutral: 'text-fg-low',
  accent: 'text-accent',
  success: 'text-ok',
  danger: 'text-danger',
  warning: 'text-warn',
};

/** A flat tinted chip for a label or a count. */
export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`badge ${TONE_CLASSES[tone]}`}>{children}</span>;
}

/**
 * A response status. Postman writes these as a coloured dot and the code itself
 * rather than as a chip, which keeps the strip readable when several sit in a
 * row and leaves the chip to mean "label".
 */
export function StatusBadge({ status, statusText }: { status: number; statusText?: string }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1.5 text-xs font-medium ${TONE_TEXT[statusTone(status)]}`}
    >
      <span className="status-dot" aria-hidden />
      {status || 'ERR'}
      {statusText && <span className="font-normal">{statusText}</span>}
    </span>
  );
}

const BUTTON_VARIANTS = {
  primary: 'bg-accent text-white hover:bg-accent-hi',
  default: 'border border-line-strong text-fg-hi hover:border-fg-low',
  ghost: 'text-fg-low hover:text-fg-hi',
} as const;

export function Button({
  children,
  onClick,
  variant = 'default',
  disabled,
  type = 'button',
}: {
  children: ReactNode;
  onClick?: () => void;
  variant?: keyof typeof BUTTON_VARIANTS;
  disabled?: boolean;
  type?: 'button' | 'submit';
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 rounded-xs px-2.5 py-1.5 text-sm font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${BUTTON_VARIANTS[variant]}`}
    >
      {children}
    </button>
  );
}

export function CopyButton({ value, label = 'Copy' }: { value: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="ghost"
      onClick={() => {
        void navigator.clipboard.writeText(value).then(() => {
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        });
      }}
    >
      {copied ? 'Copied' : label}
    </Button>
  );
}

export function Panel({
  title,
  subtitle,
  actions,
  children,
  className = '',
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`overflow-hidden rounded-md border border-line bg-surface ${className}`}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-line-subtle bg-chrome px-3.5 py-2.5">
          <div className="min-w-0">
            {title && <h2 className="panel-title truncate">{title}</h2>}
            {subtitle && <p className="mt-0.5 truncate text-sm text-fg-low">{subtitle}</p>}
          </div>
          {actions && <div className="flex shrink-0 items-center gap-1.5">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Collapsible({
  title,
  badge,
  defaultOpen = false,
  children,
}: {
  title: ReactNode;
  badge?: ReactNode;
  defaultOpen?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-line-subtle last:border-b-0">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left transition-colors duration-150 hover:bg-chrome"
      >
        <span
          className={`text-[9px] text-fg-faint transition-transform duration-150 ${open ? 'rotate-90' : ''}`}
          aria-hidden
        >
          ▶
        </span>
        <span className="flex-1 truncate font-mono text-sm text-fg-mid">{title}</span>
        {badge}
      </button>
      {open && <div className="px-3.5 pb-3.5">{children}</div>}
    </div>
  );
}

/** Read-only header or parameter table. */
export function KeyValueTable({
  entries,
  emptyLabel = 'None',
  highlight,
}: {
  entries: Record<string, string> | [string, string][];
  emptyLabel?: string;
  highlight?: (key: string) => boolean;
}) {
  const rows = Array.isArray(entries) ? entries : Object.entries(entries);
  if (rows.length === 0) {
    return <p className="py-2 text-sm text-fg-faint">{emptyLabel}</p>;
  }
  return (
    <table className="w-full table-fixed border-collapse font-mono text-sm">
      <tbody>
        {rows.map(([key, value]) => (
          <tr key={key} className="border-b border-line-subtle/70 align-top last:border-b-0">
            <td
              className={`w-[34%] py-[5px] pr-4 break-words ${
                highlight?.(key) ? 'text-accent' : 'text-fg-low'
              }`}
            >
              {key}
            </td>
            <td className="py-[5px] break-words text-fg-mid">{value}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * A labelled control. `wire` marks the label as a literal header name, which is
 * then typeset in mono at its real casing rather than shouted in uppercase.
 */
export function Field({
  label,
  wire = false,
  hint,
  children,
}: {
  label: string;
  wire?: boolean;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className={`mb-1.5 block ${wire ? 'wire-label' : 'text-sm text-fg-mid'}`}>{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-xs leading-[1.5] text-fg-faint">{hint}</span>}
    </label>
  );
}

export function Checkbox({
  label,
  checked,
  onChange,
}: {
  label: ReactNode;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2 text-sm text-fg-mid">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-[3px] size-3.5 shrink-0"
      />
      <span>{label}</span>
    </label>
  );
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

export function formatDuration(ms: number): string {
  return ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(2)} s`;
}

function statusTone(status: number): Tone {
  if (status >= 200 && status < 300) return 'success';
  if (status >= 300 && status < 400) return 'warning';
  if (status >= 400) return 'danger';
  return 'neutral';
}
