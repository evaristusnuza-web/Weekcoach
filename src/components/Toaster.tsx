import { CheckCircle2, Info, TriangleAlert, X } from 'lucide-react';
import { useUI, type Toast } from '../state/UIContext';
import { useI18n } from '../i18n';

const tones = {
  info: { icon: Info, cls: 'bg-surface text-ink border-line' },
  success: { icon: CheckCircle2, cls: 'bg-success text-[#1E1B2E] border-transparent' },
  error: { icon: TriangleAlert, cls: 'bg-warn text-[#1E1B2E] border-transparent' },
} as const;

function ToastRow({ item }: { item: Toast }) {
  const { dismissToast } = useUI();
  const { t } = useI18n();
  const tone = tones[item.tone ?? 'info'];
  const Icon = tone.icon;

  return (
    <div
      role="status"
      className={`flex items-center gap-3 rounded-xl border px-4 py-3 shadow-lg anim-up ${tone.cls}`}
    >
      <Icon size={20} aria-hidden className="shrink-0" />
      <p className="min-w-0 flex-1 text-sm font-medium">{item.message}</p>
      {item.actionLabel ? (
        <button
          type="button"
          className="btn btn-quiet btn-sm shrink-0"
          onClick={() => {
            item.onAction?.();
            dismissToast(item.id);
          }}
        >
          {item.actionLabel}
        </button>
      ) : null}
      <button
        type="button"
        aria-label={t('common.close')}
        onClick={() => dismissToast(item.id)}
        className="shrink-0 rounded-full p-1 hover:bg-black/10"
      >
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}

/** Every action gives feedback (section 7). */
export function Toaster() {
  const { toasts } = useUI();
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-[60] flex flex-col items-center gap-2 px-4 pb-safe md:bottom-6 md:left-auto md:right-6 md:items-end md:px-0">
      {toasts.map((item) => (
        <div key={item.id} className="pointer-events-auto w-full max-w-md">
          <ToastRow item={item} />
        </div>
      ))}
    </div>
  );
}
