'use client';

import { useMemo, useState } from 'react';

import { Badge, Button, formatBytes } from './ui';

const CHUNK_CHARS = 120_000;
const MAX_MATCHES = 50;

type Match = { index: number; line: number; snippet: string; highlightStart: number };

function findMatches(text: string, query: string): { matches: Match[]; total: number } {
  if (query.length < 2) {
    return { matches: [], total: 0 };
  }
  const needle = query.toLowerCase();
  const haystack = text.toLowerCase();
  const matches: Match[] = [];
  let total = 0;
  let cursor = 0;
  let lastLineScan = 0;
  let line = 1;

  for (;;) {
    const index = haystack.indexOf(needle, cursor);
    if (index === -1) break;
    total += 1;
    if (matches.length < MAX_MATCHES) {
      // Count newlines incrementally so a multi-megabyte bundle stays responsive.
      for (let i = lastLineScan; i < index; i++) {
        if (text.charCodeAt(i) === 10) line += 1;
      }
      lastLineScan = index;
      const start = Math.max(0, index - 60);
      matches.push({
        index,
        line,
        snippet: text.slice(start, index + query.length + 60).replace(/\n/g, '⏎'),
        highlightStart: index - start,
      });
    }
    cursor = index + needle.length;
  }

  return { matches, total };
}

export function TextViewer({
  text,
  byteLength,
  truncated = false,
  fileName,
}: {
  text: string;
  byteLength: number;
  truncated?: boolean;
  fileName?: string;
}) {
  const [query, setQuery] = useState('');
  const [visibleChars, setVisibleChars] = useState(CHUNK_CHARS);

  const lineCount = useMemo(() => text.split('\n').length, [text]);
  const { matches, total } = useMemo(() => findMatches(text, query.trim()), [text, query]);

  const visible = text.slice(0, visibleChars);
  const hasMore = visibleChars < text.length;

  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <Badge>{formatBytes(byteLength)}</Badge>
        <Badge>{lineCount.toLocaleString()} lines</Badge>
        <Badge>{text.length.toLocaleString()} chars</Badge>
        {truncated && <Badge tone="warning">preview truncated</Badge>}
        <div className="ml-auto flex items-center gap-1.5">
          <input
            type="text"
            value={query}
            placeholder="Search in file…"
            onChange={(event) => setQuery(event.target.value)}
            className="!w-52 font-mono !text-[11.5px]"
          />
          {fileName && (
            <Button
              onClick={() => {
                const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
                const anchor = document.createElement('a');
                anchor.href = url;
                anchor.download = fileName;
                anchor.click();
                URL.revokeObjectURL(url);
              }}
            >
              Download
            </Button>
          )}
        </div>
      </div>

      {query.trim().length >= 2 && (
        <div className="max-h-64 overflow-y-auto border-b border-line bg-ink-900">
          <p className="px-3 py-1.5 text-[11px] text-fg-low">
            {total.toLocaleString()} {total === 1 ? 'match' : 'matches'}
            {total > MAX_MATCHES && ` · showing the first ${MAX_MATCHES}`}
          </p>
          {matches.map((match) => (
            <button
              key={match.index}
              type="button"
              onClick={() => setVisibleChars(Math.max(visibleChars, match.index + CHUNK_CHARS))}
              className="block w-full border-t border-line/60 px-3 py-1.5 text-left font-mono text-[11px] hover:bg-ink-950"
            >
              <span className="mr-2 text-fg-low">L{match.line}</span>
              <span className="text-fg-low">{match.snippet.slice(0, match.highlightStart)}</span>
              <mark className="bg-warn-tint text-warn">
                {match.snippet.slice(match.highlightStart, match.highlightStart + query.trim().length)}
              </mark>
              <span className="text-fg-low">
                {match.snippet.slice(match.highlightStart + query.trim().length)}
              </span>
            </button>
          ))}
        </div>
      )}

      <pre className="max-h-[60vh] overflow-auto px-3 py-2 font-mono text-[11px] leading-[1.55] break-all whitespace-pre-wrap">
        {visible}
      </pre>

      {hasMore && (
        <div className="border-t border-line px-3 py-2">
          <Button onClick={() => setVisibleChars((current) => current + CHUNK_CHARS)}>
            Load more ({formatBytes(text.length - visibleChars)} remaining)
          </Button>
        </div>
      )}
    </div>
  );
}
