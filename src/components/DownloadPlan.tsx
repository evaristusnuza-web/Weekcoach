import { useState } from 'react';
import { CalendarDays, Download, FileSpreadsheet, Printer } from 'lucide-react';
import { Modal } from './Modal';
import { useWeek } from '../state/WeekContext';
import { useI18n } from '../i18n';
import { useUI } from '../state/UIContext';
import { downloadTimetable, type PlanFormat, type TimetableLabels } from '../lib/timetable';

/**
 * "Download my timetable" (a softcopy of the finished week).
 * Three honest choices, each explained in plain words, then one button.
 */
const FORMATS: { value: PlanFormat; icon: typeof Printer; titleKey: string; helpKey: string }[] = [
  { value: 'html', icon: Printer, titleKey: 'download.html', helpKey: 'download.htmlHelp' },
  { value: 'ics', icon: CalendarDays, titleKey: 'download.ics', helpKey: 'download.icsHelp' },
  { value: 'csv', icon: FileSpreadsheet, titleKey: 'download.csv', helpKey: 'download.csvHelp' },
];

export function DownloadPlanDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  const { blocks, weekStart, profile } = useWeek();
  const { t, dayNames, lang } = useI18n();
  const { toast } = useUI();
  const [format, setFormat] = useState<PlanFormat>('html');

  const labels: TimetableLabels = {
    app: t('app.name'),
    weekOf: t('download.weekOf'),
    days: dayNames.long,
    type: {
      obligation: t('plan.typeObligation'),
      goal_task: t('plan.typeGoalTask'),
      activity: t('plan.typeActivity'),
    },
    date: t('download.date'),
    title: t('download.titleHeading'),
    typeHeading: t('download.typeHeading'),
    duration: t('download.duration'),
    start: t('download.start'),
    end: t('download.end'),
    status: t('download.status'),
    moved: t('plan.movedBlock'),
    done: t('common.done'),
    planned: t('download.planned'),
    sleep: t('setup.sleepTitle'),
    emptyDay: t('today.empty'),
    print: t('download.print'),
    printHint: t('download.printHint'),
    madeWith: t('download.madeWith'),
  };

  const run = () => {
    downloadTimetable(
      {
        weekStart,
        blocks,
        labels,
        lang,
        person: profile?.name || undefined,
        sleep: profile ? { start: profile.sleep_start, end: profile.sleep_end } : undefined,
      },
      format,
    );
    toast({
      message: format === 'html' ? t('download.openedToast') : t('download.doneToast'),
      tone: 'success',
    });
    onClose();
  };

  return (
    <Modal open={open} title={t('download.title')} onClose={onClose} wide>
      <p className="text-sm text-muted">{t('download.intro')}</p>

      {blocks.length === 0 ? (
        <p className="mt-4 rounded-xl bg-surface-2 px-4 py-6 text-center text-sm text-muted">
          {t('download.empty')}
        </p>
      ) : (
        <fieldset className="mt-4 grid gap-2 border-0 p-0">
          <legend className="sr-only">{t('download.title')}</legend>
          {FORMATS.map(item => {
            const Icon = item.icon;
            const active = format === item.value;
            return (
              <label
                key={item.value}
                className={`flex min-h-16 cursor-pointer items-start gap-3 rounded-xl border p-3 transition ${
                  active ? 'border-brand bg-brand-soft/50' : 'border-line bg-surface'
                }`}
              >
                <input
                  type="radio"
                  name="plan-format"
                  value={item.value}
                  checked={active}
                  onChange={() => setFormat(item.value)}
                  className="mt-1 h-5 w-5 accent-[#4338CA]"
                />
                <Icon
                  size={20}
                  aria-hidden
                  className={`mt-0.5 shrink-0 ${active ? 'text-brand' : 'text-muted'}`}
                />
                <span className="min-w-0">
                  <span className="block font-semibold">{t(item.titleKey)}</span>
                  <span className="block text-sm text-muted">{t(item.helpKey)}</span>
                </span>
              </label>
            );
          })}
          <p className="mt-1 text-sm text-muted">
            {t('download.count', { n: blocks.length })} · {t('download.filesNote')}
          </p>
        </fieldset>
      )}

      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          className="btn btn-primary"
          disabled={blocks.length === 0}
          onClick={run}
        >
          <Download size={18} aria-hidden />
          {format === 'html' ? t('download.open') : t('download.get')}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onClose}>
          {t('common.cancel')}
        </button>
      </div>
    </Modal>
  );
}
