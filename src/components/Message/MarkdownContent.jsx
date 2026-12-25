import { memo } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';
import { CodeBlock } from './CodeBlock.jsx';

/**
 * Validates URLs rendered inside Markdown links and images to block
 * `javascript:`, `vbscript:`, `data:` (for links), and other unsafe schemes.
 */
function sanitizeUrl(url) {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed, 'https://example.invalid');
    if (
      parsed.protocol === 'https:' ||
      parsed.protocol === 'http:' ||
      parsed.protocol === 'mailto:'
    ) {
      return trimmed;
    }
    return '';
  } catch {
    return '';
  }
}

const REMARK_PLUGINS = [remarkGfm];
const REHYPE_PLUGINS = [[rehypeHighlight, { detect: true, ignoreMissing: true }]];

const MARKDOWN_COMPONENTS = {
  pre({ children }) {
    const child = Array.isArray(children) ? children[0] : children;
    if (child && typeof child === 'object' && child.props) {
      return (
        <CodeBlock className={child.props.className || ''}>
          {child.props.children}
        </CodeBlock>
      );
    }
    return <CodeBlock>{children}</CodeBlock>;
  },
  code({ className, children, ...props }) {
    return (
      <code className={className} {...props}>
        {children}
      </code>
    );
  },
  a({ href, children }) {
    const safeHref = sanitizeUrl(href);
    if (!safeHref) {
      return <span className="text-fg-muted">{children}</span>;
    }
    return (
      <a href={safeHref} target="_blank" rel="noopener noreferrer">
        {children}
      </a>
    );
  },
  table({ children }) {
    return (
      <div className="nexa-scroll my-3 overflow-x-auto rounded-lg border border-border">
        <table>{children}</table>
      </div>
    );
  },
  img({ src, alt }) {
    const safeSrc = sanitizeUrl(src);
    if (!safeSrc || safeSrc.startsWith('mailto:')) return null;
    return (
      <img
        src={safeSrc}
        alt={alt || ''}
        loading="lazy"
        referrerPolicy="no-referrer"
        className="my-2 max-w-full rounded-lg border border-border"
      />
    );
  },
};

function MarkdownContentBase({ content, isStreaming = false }) {
  return (
    <div className={`nexa-prose ${isStreaming ? 'streaming-cursor' : ''}`}>
      <ReactMarkdown
        remarkPlugins={REMARK_PLUGINS}
        rehypePlugins={REHYPE_PLUGINS}
        components={MARKDOWN_COMPONENTS}
        urlTransform={sanitizeUrl}
        // Raw HTML is intentionally NOT enabled (no rehype-raw) to prevent XSS.
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}

export const MarkdownContent = memo(MarkdownContentBase);
