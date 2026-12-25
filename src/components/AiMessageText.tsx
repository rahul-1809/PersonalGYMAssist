import type { ReactNode } from 'react';

function renderInline(line: string): ReactNode[] {
  const parts = line.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-stone-50">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

export function AiMessageText({ text }: { text: string }) {
  const lines = text.split(/\r?\n/);
  const blocks: ReactNode[] = [];
  let listItems: string[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let keyCounter = 0;

  function flushList() {
    if (listItems.length === 0 || !listType) return;
    const key = `list-${keyCounter++}`;
    if (listType === 'ul') {
      blocks.push(
        <ul key={key} className="list-disc space-y-1 pl-5 text-stone-100">
          {listItems.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ul>,
      );
    } else {
      blocks.push(
        <ol key={key} className="list-decimal space-y-1 pl-5 text-stone-100">
          {listItems.map((item, i) => (
            <li key={i}>{renderInline(item)}</li>
          ))}
        </ol>,
      );
    }
    listItems = [];
    listType = null;
  }

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushList();
      continue;
    }

    const bulletMatch = /^[-*•]\s+(.*)$/.exec(trimmed);
    if (bulletMatch) {
      if (listType !== 'ul') flushList();
      listType = 'ul';
      listItems.push(bulletMatch[1]);
      continue;
    }

    const orderedMatch = /^\d+[.)]\s+(.*)$/.exec(trimmed);
    if (orderedMatch) {
      if (listType !== 'ol') flushList();
      listType = 'ol';
      listItems.push(orderedMatch[1]);
      continue;
    }

    flushList();

    const headingMatch = /^#{1,4}\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      blocks.push(
        <p key={`h-${keyCounter++}`} className="font-heading text-base font-bold uppercase tracking-wide text-orange-300">
          {renderInline(headingMatch[1])}
        </p>,
      );
      continue;
    }

    blocks.push(
      <p key={`p-${keyCounter++}`} className="leading-relaxed">
        {renderInline(trimmed)}
      </p>,
    );
  }

  flushList();

  return <div className="space-y-2">{blocks}</div>;
}
