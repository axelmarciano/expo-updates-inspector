'use client';

import { useState } from 'react';

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

function Primitive({ value }: { value: Exclude<Json, Json[] | object> }) {
  if (typeof value === 'string') {
    const isUrl = /^https?:\/\//.test(value);
    return isUrl ? (
      <a href={value} target="_blank" rel="noreferrer" className="text-blue-300 underline decoration-dotted">
        &quot;{value}&quot;
      </a>
    ) : (
      <span className="text-ok">&quot;{value}&quot;</span>
    );
  }
  if (typeof value === 'number') return <span className="text-blue-300">{value}</span>;
  if (typeof value === 'boolean') return <span className="text-warn">{String(value)}</span>;
  return <span className="text-fg-low">null</span>;
}

function Node({
  name,
  value,
  depth,
  defaultDepth,
  isLast,
}: {
  name?: string;
  value: Json;
  depth: number;
  defaultDepth: number;
  isLast: boolean;
}) {
  const isContainer = value !== null && typeof value === 'object';
  const [open, setOpen] = useState(depth < defaultDepth);

  const label = name !== undefined && <span className="text-fg-low">&quot;{name}&quot;: </span>;

  if (!isContainer) {
    return (
      <div style={{ paddingLeft: depth * 14 }}>
        {label}
        <Primitive value={value as Exclude<Json, Json[] | object>} />
        {!isLast && <span className="text-fg-low">,</span>}
      </div>
    );
  }

  const isArray = Array.isArray(value);
  const entries: [string | undefined, Json][] = isArray
    ? (value as Json[]).map((item) => [undefined, item])
    : Object.entries(value as { [key: string]: Json });
  const [openBrace, closeBrace] = isArray ? ['[', ']'] : ['{', '}'];

  return (
    <div>
      <div style={{ paddingLeft: depth * 14 }}>
        <button
          type="button"
          onClick={() => setOpen((current) => !current)}
          className="mr-1 w-3 text-left text-fg-low hover:text-fg-hi"
          aria-label={open ? 'Collapse' : 'Expand'}
        >
          {open ? '▾' : '▸'}
        </button>
        {label}
        <span className="text-fg-low">{openBrace}</span>
        {!open && (
          <button type="button" onClick={() => setOpen(true)} className="mx-1 text-fg-low hover:text-fg-hi">
            … {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
          </button>
        )}
        {!open && (
          <>
            <span className="text-fg-low">{closeBrace}</span>
            {!isLast && <span className="text-fg-low">,</span>}
          </>
        )}
      </div>
      {open && (
        <>
          {entries.map(([key, item], index) => (
            <Node
              key={key ?? index}
              name={key}
              value={item}
              depth={depth + 1}
              defaultDepth={defaultDepth}
              isLast={index === entries.length - 1}
            />
          ))}
          <div style={{ paddingLeft: depth * 14 }}>
            <span className="text-fg-low">{closeBrace}</span>
            {!isLast && <span className="text-fg-low">,</span>}
          </div>
        </>
      )}
    </div>
  );
}

export function JsonViewer({ value, defaultDepth = 2 }: { value: unknown; defaultDepth?: number }) {
  return (
    <div className="overflow-x-auto font-mono text-[11.5px] leading-[1.6]">
      <Node value={value as Json} depth={0} defaultDepth={defaultDepth} isLast />
    </div>
  );
}
