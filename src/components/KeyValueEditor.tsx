'use client';

import { newEntry, type KeyValueEntry } from '@/lib/inspector-config';
import { Button } from './ui';

export function KeyValueEditor({
  entries,
  onChange,
  keyPlaceholder = 'name',
  valuePlaceholder = 'value',
}: {
  entries: KeyValueEntry[];
  onChange: (entries: KeyValueEntry[]) => void;
  keyPlaceholder?: string;
  valuePlaceholder?: string;
}) {
  function update(id: string, patch: Partial<KeyValueEntry>) {
    onChange(entries.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)));
  }

  return (
    <div className="space-y-1.5">
      {entries.map((entry) => (
        <div key={entry.id} className="flex items-center gap-1.5">
          <input
            type="checkbox"
            checked={entry.enabled}
            onChange={(event) => update(entry.id, { enabled: event.target.checked })}
            className="size-3.5 shrink-0 accent-[var(--accent)]"
            aria-label="Enabled"
          />
          <input
            type="text"
            value={entry.key}
            placeholder={keyPlaceholder}
            onChange={(event) => update(entry.id, { key: event.target.value })}
            className="font-mono !text-[11.5px]"
          />
          <input
            type="text"
            value={entry.value}
            placeholder={valuePlaceholder}
            onChange={(event) => update(entry.id, { value: event.target.value })}
            className="font-mono !text-[11.5px]"
          />
          <button
            type="button"
            onClick={() => onChange(entries.filter((other) => other.id !== entry.id))}
            className="shrink-0 px-1 text-fg-low hover:text-danger"
            aria-label="Remove"
          >
            ✕
          </button>
        </div>
      ))}
      <Button variant="ghost" onClick={() => onChange([...entries, newEntry()])}>
        + Add
      </Button>
    </div>
  );
}
