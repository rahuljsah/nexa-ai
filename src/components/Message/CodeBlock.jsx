import { Check, Copy } from 'lucide-react';
import { useState } from 'react';

function extractText(node) {
  if (typeof node === 'string') return node;
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (node && typeof node === 'object' && node.props?.children !== undefined) {
    return extractText(node.props.children);
  }
  return '';
}

export function CodeBlock({ className = '', children }) {
  const [copied, setCopied] = useState(false);

  const match = /language-([\w-]+)/.exec(className || '');
  const language = match ? match[1] : 'text';
  const rawCode = extractText(children).replace(/\n$/, '');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(rawCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      /* clipboard permission denied */
    }
  };

  return (
    <div className="my-3 overflow-hidden rounded-xl border border-border bg-code-bg">
      <div className="flex items-center justify-between border-b border-border bg-code-header px-3.5 py-2">
        <span className="font-mono text-xs font-medium text-fg-muted">{language}</span>
        <button
          type="button"
          onClick={handleCopy}
          aria-label={copied ? 'Code copied' : 'Copy code'}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-fg-muted transition-colors hover:bg-surface-hover hover:text-fg"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-500" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <div className="nexa-scroll overflow-x-auto p-3.5">
        <pre className="m-0 bg-transparent p-0 font-mono text-[0.83rem] leading-relaxed">
          <code className={className}>{children}</code>
        </pre>
      </div>
    </div>
  );
}
