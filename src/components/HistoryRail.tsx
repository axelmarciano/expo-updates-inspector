'use client';

import type { HistoryEntry } from '@/lib/inspector-config';
import { Badge, Button, statusTone } from './ui';

function shortUrl(url: string): string {
  try {
    const parsed = new URL(url);
    return `${parsed.host}${parsed.pathname}`;
  } catch {
    return url;
  }
}

/**
 * Past requests, newest first. Clicking one re-opens it: its configuration goes
 * back into the request bar and its response back into the result view. Making a
 * new request is the Fetch button's job, so nothing here duplicates a row.
 */
export function HistoryRail({
  history,
  activeId,
  onOpen,
  onClear,
}: {
  history: HistoryEntry[];
  activeId: string | null;
  onOpen: (entry: HistoryEntry) => void;
  onClear: () => void;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex shrink-0 items-center justify-between gap-2 border-b border-line px-3 py-2.5">
        <h2 className="font-display text-[12.5px] font-medium text-fg-hi">History</h2>
        <div className="flex items-center gap-1.5">
          <Badge>{history.length}</Badge>
          {history.length > 0 && (
            <Button variant="ghost" onClick={onClear}>
              Clear
            </Button>
          )}
        </div>
      </header>

      {history.length === 0 ? (
        <p className="p-3 text-[11.5px] leading-[1.6] text-fg-faint">
          Every request you run is saved here. Click one to re-open it with the exact same headers.
        </p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {history.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                onClick={() => onOpen(entry)}
                title={`Open ${entry.url}`}
                className={`w-full border-b border-line-subtle px-3 py-2.5 text-left transition-colors duration-150 hover:bg-ink-850 ${
                  entry.id === activeId ? 'bg-ink-850' : ''
                }`}
              >
                <span className="flex items-center gap-2">
                  <Badge tone={statusTone(entry.status)}>{entry.status || 'ERR'}</Badge>
                  <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-fg-mid">
                    {shortUrl(entry.url)}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-fg-faint">
                    {new Date(entry.at).toLocaleTimeString(undefined, {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </span>

                <span className="mt-1 flex flex-wrap items-center gap-x-1.5 font-mono text-[10.5px] text-fg-faint">
                  <span>{entry.platform}</span>
                  {entry.runtimeVersion && (
                    <>
                      <span aria-hidden>·</span>
                      <span>rv {entry.runtimeVersion}</span>
                    </>
                  )}
                  {entry.channelName && (
                    <>
                      <span aria-hidden>·</span>
                      <span>{entry.channelName}</span>
                    </>
                  )}
                </span>

                {entry.updateId && (
                  <span className="mt-0.5 block truncate font-mono text-[10.5px] text-blue-300/80">
                    {entry.updateId}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
