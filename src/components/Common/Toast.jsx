import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { useApp } from '../../context/AppContext.jsx';

export function Toast() {
  const { toast, dismissToast } = useApp();
  if (!toast) return null;

  const isError = toast.variant === 'error';
  const isSuccess = toast.variant === 'success';
  const isWarning = toast.variant === 'warning';

  const Icon = isError || isWarning ? AlertCircle : isSuccess ? CheckCircle2 : Info;
  const iconClass = isError
    ? 'text-red-500'
    : isWarning
      ? 'text-amber-500'
      : isSuccess
        ? 'text-emerald-500'
        : 'text-accent';

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-50 flex max-w-sm items-start gap-2.5 rounded-xl border border-border bg-surface-elevated px-3.5 py-2.5 text-sm text-fg shadow-lg"
    >
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconClass}`} />
      <span className="leading-snug">{toast.message}</span>
      <button
        type="button"
        onClick={dismissToast}
        aria-label="Dismiss notification"
        className="ml-1 rounded-md p-0.5 text-fg-subtle transition-colors hover:bg-surface-hover hover:text-fg"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
