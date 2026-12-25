import { ArrowUpRight, Code2, Cpu, Lightbulb, Rocket, Sparkles } from 'lucide-react';
import { SUGGESTED_PROMPTS } from '../../utils/constants.js';
import { NexaLogo } from '../Common/NexaLogo.jsx';

const PROMPT_ICONS = {
  quantum: Sparkles,
  'python-sort': Code2,
  'startup-ideas': Rocket,
  'explain-ai': Cpu,
  'learn-tech': Lightbulb,
};

export function WelcomeScreen({ onSelectPrompt }) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-center justify-center px-4 py-10 sm:px-6">
      <NexaLogo size={44} className="mb-5" />
      <h1 className="text-center text-2xl font-semibold tracking-tight text-fg sm:text-3xl">
        What can I help you with?
      </h1>
      <p className="mt-2 text-center text-sm text-fg-muted sm:text-base">
        Ask anything. Explore ideas. Get things done.
      </p>

      <div className="mt-8 grid w-full max-w-2xl grid-cols-1 gap-2.5 sm:grid-cols-2">
        {SUGGESTED_PROMPTS.map((item, idx) => {
          const Icon = PROMPT_ICONS[item.id] || Sparkles;
          const spanClass = idx === SUGGESTED_PROMPTS.length - 1 && SUGGESTED_PROMPTS.length % 2 === 1
            ? 'sm:col-span-2'
            : '';

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectPrompt?.(item.prompt)}
              className={`group flex items-start justify-between gap-3 rounded-xl border border-border bg-surface/60 px-4 py-3 text-left transition-colors hover:border-accent/40 hover:bg-surface-hover ${spanClass}`}
            >
              <div className="flex items-start gap-3">
                <Icon className="mt-0.5 h-4 w-4 shrink-0 text-fg-subtle transition-colors group-hover:text-accent" />
                <span className="text-sm font-medium leading-snug text-fg">{item.title}</span>
              </div>
              <ArrowUpRight className="mt-0.5 h-4 w-4 shrink-0 text-fg-subtle opacity-0 transition-opacity group-hover:opacity-100" />
            </button>
          );
        })}
      </div>
    </div>
  );
}
