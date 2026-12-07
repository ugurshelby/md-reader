import { HighlightItem } from "./types";

interface TextNodeOffset {
  node: Text;
  start: number;
  end: number;
}

/**
 * Unwraps any previously injected <mark class="reader-mark"> elements
 * so we can cleanly re-apply the current highlight set without corrupting text nodes.
 */
export function clearRenderedMarks(container: HTMLElement) {
  const marks = container.querySelectorAll("mark.reader-mark");
  marks.forEach((mark) => {
    const parent = mark.parentNode;
    if (!parent) return;
    while (mark.firstChild) {
      parent.insertBefore(mark.firstChild, mark);
    }
    parent.removeChild(mark);
    parent.normalize();
  });
}

function collectTextNodes(container: HTMLElement): {
  fullText: string;
  nodes: TextNodeOffset[];
} {
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      const tag = parent.tagName;
      if (tag === "SCRIPT" || tag === "STYLE" || tag === "BUTTON" || tag === "TEXTAREA") {
        return NodeFilter.FILTER_REJECT;
      }
      if (!node.nodeValue || node.nodeValue.length === 0) {
        return NodeFilter.FILTER_REJECT;
      }
      return NodeFilter.FILTER_ACCEPT;
    },
  });

  const nodes: TextNodeOffset[] = [];
  let fullText = "";
  let current = walker.nextNode();
  while (current) {
    const textNode = current as Text;
    const val = textNode.nodeValue ?? "";
    const start = fullText.length;
    fullText += val;
    nodes.push({ node: textNode, start, end: fullText.length });
    current = walker.nextNode();
  }
  return { fullText, nodes };
}

function findBestMatchIndex(
  fullText: string,
  quote: string,
  prefix: string,
  suffix: string
): number {
  if (!quote) return -1;
  const indices: number[] = [];
  let pos = fullText.indexOf(quote);
  while (pos !== -1) {
    indices.push(pos);
    pos = fullText.indexOf(quote, pos + 1);
  }
  if (indices.length === 0) return -1;
  if (indices.length === 1) return indices[0];

  // Score candidate matches by prefix & suffix context similarity
  let bestIdx = indices[0];
  let bestScore = -1;
  for (const idx of indices) {
    let score = 0;
    if (prefix) {
      const actualPre = fullText.slice(Math.max(0, idx - prefix.length), idx);
      if (actualPre === prefix) score += 100;
      else if (actualPre.endsWith(prefix.slice(-20))) score += 50;
    }
    if (suffix) {
      const actualSuf = fullText.slice(idx + quote.length, idx + quote.length + suffix.length);
      if (actualSuf === suffix) score += 100;
      else if (actualSuf.startsWith(suffix.slice(0, 20))) score += 50;
    }
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  }
  return bestIdx;
}

/**
 * Extracts selected quote along with surrounding prefix/suffix context
 * relative to the reading container for robust re-anchoring.
 */
export function extractSelectionContext(
  container: HTMLElement,
  selection: Selection
): { quoteText: string; prefixText: string; suffixText: string; rect: DOMRect } | null {
  if (selection.rangeCount === 0 || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  if (!container.contains(range.commonAncestorContainer)) return null;

  const quoteText = selection.toString().trim();
  if (quoteText.length < 2) return null;

  const rect = range.getBoundingClientRect();
  if (rect.width === 0 && rect.height === 0) return null;

  const { fullText } = collectTextNodes(container);
  // Compute rough offset via range from container start
  let approxOffset = -1;
  try {
    const preRange = document.createRange();
    preRange.selectNodeContents(container);
    preRange.setEnd(range.startContainer, range.startOffset);
    approxOffset = preRange.toString().length;
  } catch {
    approxOffset = fullText.indexOf(quoteText);
  }

  // Refine exact match near approxOffset
  let exactIdx = fullText.indexOf(quoteText, Math.max(0, approxOffset - 20));
  if (exactIdx === -1) exactIdx = fullText.indexOf(quoteText);

  const prefixText =
    exactIdx > 0 ? fullText.slice(Math.max(0, exactIdx - 60), exactIdx) : "";
  const suffixText =
    exactIdx >= 0
      ? fullText.slice(exactIdx + quoteText.length, exactIdx + quoteText.length + 60)
      : "";

  return { quoteText, prefixText, suffixText, rect };
}

/**
 * Non-destructively wraps persisted highlights/underlines in semantic <mark> tags.
 * Applies each highlight slice-by-slice across text nodes so nested formatting (bold/links/code)
 * is never broken.
 */
export function applyHighlightsToContainer(
  container: HTMLElement,
  highlights: HighlightItem[],
  onClickHighlight?: (highlightId: string) => void
) {
  clearRenderedMarks(container);
  if (!highlights.length) return;

  for (const hl of highlights) {
    const { fullText, nodes } = collectTextNodes(container);
    const startIdx = findBestMatchIndex(
      fullText,
      hl.quoteText,
      hl.prefixText,
      hl.suffixText
    );
    if (startIdx === -1) continue;
    const endIdx = startIdx + hl.quoteText.length;

    const overlapping = nodes.filter((n) => n.end > startIdx && n.start < endIdx);
    for (const item of overlapping) {
      const localStart = Math.max(0, startIdx - item.start);
      const localEnd = Math.min(item.node.length, endIdx - item.start);
      if (localEnd <= localStart) continue;

      try {
        const range = document.createRange();
        range.setStart(item.node, localStart);
        range.setEnd(item.node, localEnd);

        const mark = document.createElement("mark");
        mark.className = "reader-mark";
        mark.dataset.highlightId = hl.id;
        mark.dataset.color = hl.color;
        mark.dataset.style = hl.style;
        if (hl.note) {
          mark.title = `Not: ${hl.note}`;
        }
        if (onClickHighlight) {
          mark.addEventListener("click", (e) => {
            e.stopPropagation();
            onClickHighlight(hl.id);
          });
        }
        range.surroundContents(mark);
      } catch {
        // Ignore partial cross-boundary edge cases
      }
    }
  }
}

/**
 * Highlights live in-document find matches using CSS Custom Highlight API when supported.
 */
export function applyLiveFindHighlights(container: HTMLElement, term: string): number {
  const hasCustomHighlight =
    typeof CSS !== "undefined" && "highlights" in CSS && typeof Highlight !== "undefined";

  if (hasCustomHighlight) {
    CSS.highlights.delete("reader-find");
  }

  const cleanTerm = term.trim().toLowerCase();
  if (!cleanTerm || cleanTerm.length < 2) return 0;

  const { nodes } = collectTextNodes(container);
  const ranges: Range[] = [];

  for (const item of nodes) {
    const lower = (item.node.nodeValue ?? "").toLowerCase();
    let idx = lower.indexOf(cleanTerm);
    while (idx !== -1) {
      const r = new Range();
      r.setStart(item.node, idx);
      r.setEnd(item.node, idx + cleanTerm.length);
      ranges.push(r);
      idx = lower.indexOf(cleanTerm, idx + cleanTerm.length);
    }
  }

  if (hasCustomHighlight && ranges.length > 0) {
    CSS.highlights.set("reader-find", new Highlight(...ranges));
  }

  return ranges.length;
}
