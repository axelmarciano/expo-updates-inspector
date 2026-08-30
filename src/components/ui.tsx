'use client';

import { useState, type ReactNode } from 'react';

export type Tone = 'neutral' | 'accent' | 'success' | 'danger' | 'warning';

const TONE_CLASSES: Record<Tone, string> = {
  neutral: 'border-line text-fg-low',
  accent: 'border-blue-500/35 bg-blue-900/50 text-blue-300',
  success: 'border-ok/30 bg-ok-tint text-ok',
  danger: 'border-danger/30 bg-danger-tint text-danger',
  warning: 'border-warn/30 bg-warn-tint text-warn',
};

export function Badge({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-xs border px-1.5 py-px font-mono text-[10.5px] leading-[1.5] ${TONE_CLASSES[tone]}`}
    >
      {children}
    </span>
  );
}

const BUTTON_VARIANTS = {
  primary: 'bg-blue-600 text-white hover:bg-blue-500',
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
      className={`inline-flex items-center justify-center gap-1.5 rounded-xs px-2.5 py-1.5 text-[11.5px] font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${BUTTON_VARIANTS[variant]}`}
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
    <section className={`overflow-hidden rounded-md border border-line bg-ink-950 ${className}`}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-line-subtle bg-ink-900 px-3.5 py-2.5">
          <div className="min-w-0">
            {title && <h2 className="panel-title truncate">{title}</h2>}
            {subtitle && <p className="mt-0.5 truncate text-[11.5px] text-fg-low">{subtitle}</p>}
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
        className="flex w-full items-center gap-2.5 px-3.5 py-2.5 text-left transition-colors duration-150 hover:bg-ink-900"
      >
        <span
          className={`text-[8px] text-fg-faint transition-transform duration-150 ${open ? 'rotate-90' : ''}`}
          aria-hidden
        >
          ▶
        </span>
        <span className="flex-1 truncate font-mono text-[11.5px] text-fg-mid">{title}</span>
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
    return <p className="py-2 text-[12px] text-fg-faint">{emptyLabel}</p>;
  }
  return (
    <table className="w-full table-fixed border-collapse font-mono text-[11.5px]">
      <tbody>
        {rows.map(([key, value]) => (
          <tr key={key} className="border-b border-line-subtle/70 align-top last:border-b-0">
            <td
              className={`w-[34%] py-[5px] pr-4 break-words ${
                highlight?.(key) ? 'text-blue-300' : 'text-fg-low'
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
      <span className={`mb-1.5 block ${wire ? 'wire-label' : 'text-[12px] text-fg-mid'}`}>{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-[11px] leading-[1.5] text-fg-faint">{hint}</span>}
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
    <label className="flex cursor-pointer items-start gap-2 text-[12px] text-fg-mid">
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

export function statusTone(status: number): Tone {
  if (status >= 200 && status < 300) return 'success';
  if (status >= 300 && status < 400) return 'warning';
  if (status >= 400) return 'danger';
  return 'neutral';
}
