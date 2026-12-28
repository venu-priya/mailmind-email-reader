import DOMPurify from "dompurify";
import type { PhishingFlag } from "../types/mail";

const ALLOWED_TAGS = [
  "a",
  "b",
  "blockquote",
  "br",
  "code",
  "div",
  "em",
  "h1",
  "h2",
  "h3",
  "h4",
  "hr",
  "i",
  "li",
  "mark",
  "ol",
  "p",
  "pre",
  "span",
  "strong",
  "table",
  "tbody",
  "td",
  "th",
  "thead",
  "tr",
  "u",
  "ul",
];

const ALLOWED_ATTR = ["href", "title", "target", "rel", "class", "colspan", "rowspan"];

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Defense-in-depth HTML sanitization for untrusted email bodies, plus safe link
 * destination inspection and optional inline phishing-excerpt highlighting.
 */
export function sanitizeAndHighlightEmailHtml(
  rawHtml: string,
  flags: PhishingFlag[] = [],
  suspiciousUrls: string[] = []
): string {
  const clean = DOMPurify.sanitize(rawHtml || "", {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    FORBID_TAGS: ["script", "iframe", "object", "embed", "style", "form", "input", "svg"],
    FORBID_ATTR: ["onerror", "onload", "onclick", "onmouseover", "style"],
    ALLOWED_URI_REGEXP: /^(?:https?|mailto):/i,
  });

  // Use DOMParser to safely harden <a> links and highlight text nodes without breaking markup
  const parser = new DOMParser();
  const doc = parser.parseFromString(clean, "text/html");
  const suspiciousSet = new Set(suspiciousUrls.map((u) => u.toLowerCase()));

  doc.querySelectorAll("a").forEach((anchor) => {
    const href = anchor.getAttribute("href") || "";
    anchor.setAttribute("target", "_blank");
    anchor.setAttribute("rel", "noopener noreferrer nofollow");

    const isRiskyUrl =
      suspiciousSet.has(href.toLowerCase()) ||
      /^http:\/\//i.test(href) ||
      /\.(xyz|click|top|loan)\b/i.test(href) ||
      /\/\/\d{1,3}(\.\d{1,3}){3}/.test(href);

    if (isRiskyUrl) {
      anchor.classList.add("suspicious-link");
      anchor.setAttribute(
        "title",
        `⚠ Suspicious destination: ${href} (verify before clicking)`
      );
    } else if (href) {
      anchor.setAttribute("title", `Opens external link: ${href}`);
    }
  });

  // Highlight suspicious excerpts in text nodes only
  const excerpts = flags
    .map((f) => f.excerpt?.trim())
    .filter((s): s is string => Boolean(s && s.length >= 6 && s.length <= 120));

  if (excerpts.length > 0) {
    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    let current = walker.nextNode();
    while (current) {
      if (current.nodeType === Node.TEXT_NODE && current.textContent?.trim()) {
        textNodes.push(current as Text);
      }
      current = walker.nextNode();
    }

    const pattern = new RegExp(`(${excerpts.map(escapeRegex).join("|")})`, "gi");
    for (const node of textNodes) {
      const text = node.textContent || "";
      if (!pattern.test(text)) continue;
      pattern.lastIndex = 0;

      const frag = doc.createDocumentFragment();
      let lastIdx = 0;
      let match: RegExpExecArray | null;
      while ((match = pattern.exec(text)) !== null) {
        if (match.index > lastIdx) {
          frag.appendChild(doc.createTextNode(text.slice(lastIdx, match.index)));
        }
        const mark = doc.createElement("mark");
        mark.className = "phish-highlight";
        mark.title = "Flagged by MailMind Phishing Detector";
        mark.textContent = match[0];
        frag.appendChild(mark);
        lastIdx = pattern.lastIndex;
      }
      if (lastIdx < text.length) {
        frag.appendChild(doc.createTextNode(text.slice(lastIdx)));
      }
      node.parentNode?.replaceChild(frag, node);
    }
  }

  return doc.body.innerHTML;
}

