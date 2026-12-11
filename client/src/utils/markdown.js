import { marked } from 'marked';
import DOMPurify from 'dompurify';

// Convert markdown text to HTML and sanitize it so unsafe tags/scripts are stripped.
export function renderSafeMarkdown(markdownText) {
  const rawHtml = marked.parse(markdownText || '', { breaks: true });
  return DOMPurify.sanitize(rawHtml);
}
