import MarkdownIt from 'markdown-it';
import DOMPurify from 'dompurify';
import hljs from 'highlight.js/lib/common';

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const md: MarkdownIt = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true,
  highlight(code: string, lang: string): string {
    if (lang && hljs.getLanguage(lang)) {
      try {
        return `<pre class="hljs"><code>${hljs.highlight(code, { language: lang, ignoreIllegals: true }).value}</code></pre>`;
      } catch {
        // 退回普通代码块
      }
    }
    return `<pre class="hljs"><code>${escapeHtml(code)}</code></pre>`;
  }
});

DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  }
});

/** Markdown 转为净化后的 HTML */
export const renderMarkdown = (source: string): string => {
  return DOMPurify.sanitize(md.render(source || ''), { USE_PROFILES: { html: true } });
};

const CITATION_TAG_RE = /<(kb|web)\b([^>]*?)\s*\/?>/gi;
const CITATION_ATTR_RE = /([\w-]+)\s*=\s*"([^"]*)"/g;
const PLACEHOLDER_RE = /\uE000(\d+)\uE001/g;
const INCOMPLETE_TAIL_RE = /<(?:k(?:b(?:\s[^>]*)?)?|w(?:e(?:b(?:\s[^>]*)?)?)?)?$/i;

const parseAttrs = (raw: string) => {
  const attrs: Record<string, string> = {};
  for (const match of raw.matchAll(CITATION_ATTR_RE)) {
    attrs[match[1]] = match[2];
  }
  return attrs;
};

const truncateMiddle = (value: string, limit = 16) => {
  if (value.length <= limit) return value;
  const head = Math.ceil((limit - 1) / 2);
  return `${value.slice(0, head)}…${value.slice(-(limit - 1 - head))}`;
};

const citationHtml = (tag: string, attrs: Record<string, string>): string => {
  if (tag === 'kb') {
    const doc = attrs.doc || '';
    if (!doc) return '';
    return `<span class="citation citation-kb" title="${escapeHtml(doc)}">${escapeHtml(truncateMiddle(doc))}</span>`;
  }
  const url = attrs.url || '';
  let host = '';
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    host = parsed.hostname;
  } catch {
    return '';
  }
  const title = attrs.title ? `${attrs.title}\n${url}` : url;
  return `<a class="citation citation-web" href="${escapeHtml(url)}" title="${escapeHtml(title)}">${escapeHtml(host)}</a>`;
};

/** 渲染 Bot 回答：把 WeKnora 的 <kb/>、<web/> 引用标记转为引用角标，并隐藏流式输出中未写完的标记 */
export const renderAnswerMarkdown = (source: string, suffix = ''): string => {
  const citations: string[] = [];
  const stripped = (source || '').replace(INCOMPLETE_TAIL_RE, '') + suffix;
  const prepared = stripped.replace(CITATION_TAG_RE, (_match, tag: string, raw: string) => {
    citations.push(citationHtml(tag.toLowerCase(), parseAttrs(raw)));
    return `\uE000${citations.length - 1}\uE001`;
  });
  const html = md.render(prepared).replace(PLACEHOLDER_RE, (_match, index: string) => citations[Number(index)] ?? '');
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
};
