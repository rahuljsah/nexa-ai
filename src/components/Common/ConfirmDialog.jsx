import { useEffect, useId, useRef } from 'react';

/**
 * Accessible confirmation modal built on the native <dialog> element.
 * Focuses the safe Cancel action by default for destructive confirmations.
 */
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  destructive = false,
  onConfirm,
  onCancel,
}) {
  const dialogRef = useRef(null);
  const titleId = useId();
  const descId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleClose = () => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const action = dialog.returnValue;
    dialog.returnValue = '';
    if (action === 'confirm') {
      onConfirm?.();
    } else {
      onCancel?.();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      aria-describedby={descId}
      onClose={handleClose}
      className="m-auto w-[min(92vw,26rem)] rounded-2xl border border-border bg-surface-elevated p-0 text-fg shadow-xl"
    >
      <form method="dialog" className="p-5">
        <h1 id={titleId} className="text-base font-semibold tracking-tight text-fg">
          {title}
        </h1>
        <p id={descId} className="mt-2 text-sm leading-relaxed text-fg-muted">
          {description}
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="submit"
            value="cancel"
            autoFocus
            className="rounded-lg border border-border bg-bg px-3.5 py-2 text-sm font-medium text-fg transition-colors hover:bg-surface-hover"
          >
            {cancelLabel}
          </button>
          <button
            type="submit"
            value="confirm"
            className={`rounded-lg px-3.5 py-2 text-sm font-medium text-white transition-colors ${
              destructive
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-accent hover:bg-accent-hover'
            }`}
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
