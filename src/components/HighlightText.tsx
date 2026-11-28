import React from 'react';

export interface TextSegment {
  text: string;
  matched: boolean;
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function splitHighlightSegments(
  text: string,
  query: string
): TextSegment[] {
  const trimmed = query.trim();
  if (!trimmed || !text) {
    return text ? [{ text, matched: false }] : [];
  }

  const pattern = new RegExp(`(${escapeRegExp(trimmed)})`, 'gi');
  const parts = text.split(pattern);
  const lowerQuery = trimmed.toLowerCase();

  return parts
    .filter((part) => part.length > 0)
    .map((part) => ({
      text: part,
      matched: part.toLowerCase() === lowerQuery,
    }));
}

export function getSearchExcerpt(
  text: string,
  query: string,
  leadThreshold = 140,
  contextBefore = 48,
  singleLine = false
): string {
  const source = singleLine ? text.replace(/\s+/g, ' ').trim() : text;
  const trimmed = query.trim();
  if (!trimmed || !source) return source;

  const matchIndex = source.toLowerCase().indexOf(trimmed.toLowerCase());
  if (matchIndex === -1) {
    return source;
  }

  const beforeMatch = source.slice(0, matchIndex);
  const lineBreaksBefore = (beforeMatch.match(/\n/g) || []).length;

  if (matchIndex <= leadThreshold && lineBreaksBefore < 2) {
    return source;
  }

  let start = Math.max(0, matchIndex - contextBefore);
  if (!singleLine && lineBreaksBefore >= 2) {
    const currentLineStart = source.lastIndexOf('\n', matchIndex - 1) + 1;
    const prevLineStart =
      currentLineStart > 1
        ? source.lastIndexOf('\n', currentLineStart - 2) + 1
        : currentLineStart;
    if (matchIndex - prevLineStart <= leadThreshold) {
      start = prevLineStart;
    } else if (matchIndex - currentLineStart <= leadThreshold) {
      start = currentLineStart;
    }
  }

  // Snap forward to nearest whitespace boundary when cutting mid-word/mid-line
  if (start > 0 && source[start - 1] !== '\n') {
    const nextSpace = source.indexOf(' ', start);
    if (nextSpace !== -1 && nextSpace < matchIndex - 6) {
      start = nextSpace + 1;
    }
  }

  return start > 0 ? `…${source.slice(start)}` : source;
}

interface HighlightTextProps {
  text: string;
  query: string;
  highlightClassName?: string;
}

export const HighlightText: React.FC<HighlightTextProps> = ({
  text,
  query,
  highlightClassName = 'vault-search-highlight',
}) => {
  const segments = splitHighlightSegments(text, query);

  if (segments.length === 0) return null;

  return (
    <>
      {segments.map((segment, index) =>
        segment.matched ? (
          <mark key={index} className={highlightClassName}>
            {segment.text}
          </mark>
        ) : (
          <React.Fragment key={index}>{segment.text}</React.Fragment>
        )
      )}
    </>
  );
};
