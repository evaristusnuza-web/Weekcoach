import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../i18n';

/**
 * A dialog that works with a keyboard and a screen reader:
 * focus moves inside, Escape closes, and the outside is inert.
 */
export function Modal({
  open,
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  open: boolean;
  title: string;
  onClose(): void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    const previous = document.activeElement as HTMLElement | null;
    const first = panel.current?.querySelector<HTMLElement>(
      'input, select, textarea, button:not([data-close])',
    );
    first?.focus();
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
      previous?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-0 sm:items-center sm:p-6 anim-fade">
      <button
        type="button"
        aria-label={t('common.close')}
        className="absolute inset-0 h-full w-full cursor-default"
        onClick={onClose}
        data-testid="modal-backdrop"
      />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative w-full rounded-t-3xl border border-line bg-canvas p-5 shadow-xl anim-up sm:rounded-card ${
          wide ? 'sm:max-w-2xl' : 'sm:max-w-md'
        }`}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="text-xl">{title}</h2>
          <button
            type="button"
            data-close
            onClick={onClose}
            aria-label={t('common.close')}
            className="btn btn-ghost min-h-10 w-10 rounded-full p-0"
          >
            <X size={20} aria-hidden />
          </button>
        </div>
        <div className="max-h-[70dvh] overflow-y-auto">{children}</div>
        {footer ? <div className="mt-5 flex gap-3">{footer}</div> : null}
      </div>
    </div>
  );
}
