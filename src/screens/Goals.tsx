import { useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Circle,
  Flag,
  ListChecks,
  Pencil,
  Plus,
  Target,
  Trash2,
} from 'lucide-react';
import { Modal } from '../components/Modal';
import { NumberField, SelectField, TextField } from '../components/Field';
import { EmptyState } from '../components/Feedback';
import { MAX_GOALS, useWeek } from '../state/WeekContext';
import { useI18n } from '../i18n';
import { formatDuration, friendlyDate, todayISO } from '../lib/time';
import type { Goal, Priority, Task } from '../types';

interface GoalDraft {
  id?: string;
  title: string;
  priority: Priority;
}

interface TaskDraft {
  id?: string;
  goal_id: string;
  title: string;
  duration_minutes: number;
}

function GoalDialog({
  draft,
  onClose,
  onSave,
}: {
  draft: GoalDraft | null;
  onClose(): void;
  onSave(next: GoalDraft): Promise<boolean>;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState<GoalDraft>(draft ?? { title: '', priority: 1 });
  const [busy, setBusy] = useState(false);
  const titleError = !form.title.trim() ? t('common.required') : '';

  return (
    <Modal
      open={Boolean(draft)}
      title={form.id ? t('goals.editGoal') : t('goals.addGoal')}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-quiet flex-1" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-brand flex-1"
            disabled={Boolean(titleError) || busy}
            onClick={async () => {
              setBusy(true);
              const ok = await onSave(form);
              setBusy(false);
              if (ok) onClose();
            }}
          >
            {busy ? t('app.loading') : t('goals.saveGoal')}
          </button>
        </>
      }
    >
      <div className="grid gap-4">
        <TextField
          label={t('goals.goalTitle')}
          value={form.title}
          onChange={title => setForm({ ...form, title })}
          placeholder={t('goals.goalExample')}
          error={titleError}
        />
        <SelectField<Priority>
          label={t('goals.priority')}
          value={form.priority}
          onChange={priority => setForm({ ...form, priority })}
          options={[
            { value: 1, label: t('goals.priority1') },
            { value: 2, label: t('goals.priority2') },
            { value: 3, label: t('goals.priority3') },
          ]}
          hint={t('goals.priorityHelp')}
        />
      </div>
    </Modal>
  );
}

function TaskDialog({
  draft,
  onClose,
  onSave,
  goalTitle,
}: {
  draft: TaskDraft | null;
  goalTitle: string;
  onClose(): void;
  onSave(next: TaskDraft): Promise<boolean>;
}) {
  const { t } = useI18n();
  const [form, setForm] = useState<TaskDraft>(
    draft ?? { goal_id: '', title: '', duration_minutes: 60 },
  );
  const [busy, setBusy] = useState(false);
  const titleError = !form.title.trim() ? t('common.required') : '';
  const durationError =
    !Number.isFinite(form.duration_minutes) || form.duration_minutes < 5
      ? t('setup.durationHelp')
      : '';

  return (
    <Modal
      open={Boolean(draft)}
      title={`${t('goals.addTask')} · ${goalTitle}`}
      onClose={onClose}
      footer={
        <>
          <button type="button" className="btn btn-quiet flex-1" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-brand flex-1"
            disabled={Boolean(titleError || durationError) || busy}
            onClick={async () => {
              setBusy(true);
              const ok = await onSave(form);
              setBusy(false);
              if (ok) onClose();
            }}
          >
            {busy ? t('app.loading') : t('common.save')}
          </button>
        </>
      }
    >
      <div className="grid gap-4">
        <TextField
          label={t('goals.taskTitle')}
          value={form.title}
          onChange={title => setForm({ ...form, title })}
          placeholder={t('goals.taskExample')}
          error={titleError}
        />
        <NumberField
          label={t('goals.taskDuration')}
          value={form.duration_minutes}
          onChange={duration_minutes => setForm({ ...form, duration_minutes })}
          min={5}
          max={720}
          step={5}
          hint={t('goals.durationHelp')}
          error={durationError}
        />
      </div>
    </Modal>
  );
}

const priorityTone: Record<Priority, string> = {
  1: 'bg-brand text-brand-ink',
  2: 'bg-action text-[#1E1B2E]',
  3: 'bg-success text-[#1E1B2E]',
};

export function GoalsScreen() {
  const { goals, tasks, blocks, weekStart, setWeek, saveGoal, removeGoal, saveTask, removeTask } =
    useWeek();
  const { t, dayNames, months } = useI18n();
  const [goalDraft, setGoalDraft] = useState<GoalDraft | null>(null);
  const [taskDraft, setTaskDraft] = useState<TaskDraft | null>(null);

  const totalMinutes = tasks.reduce((sum, task) => sum + task.duration_minutes, 0);
  const names = { shortDays: dayNames.short, months };

  const doneCount = (goal: Goal) => {
    const taskIds = new Set(tasks.filter(task => task.goal_id === goal.id).map(task => task.id));
    return blocks.filter(block => taskIds.has(block.source_id) && block.status === 'done').length;
  };

  return (
    <div className="mx-auto grid w-full max-w-3xl gap-5 py-2">
      <header className="card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1>{t('goals.title')}</h1>
            <p className="mt-1 text-sm text-muted">
              {t('goals.weekOf', { date: friendlyDate(weekStart, names, todayISO()) })}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              className="btn btn-quiet min-h-12 w-12 rounded-full p-0"
              onClick={() => setWeek(-1)}
              aria-label={t('week.previous')}
            >
              <ChevronLeft size={20} aria-hidden />
            </button>
            <button
              type="button"
              className="btn btn-quiet min-h-12 w-12 rounded-full p-0"
              onClick={() => setWeek(1)}
              aria-label={t('week.next')}
            >
              <ChevronRight size={20} aria-hidden />
            </button>
          </div>
        </div>
        <p className="mt-3 text-sm text-muted">{t('goals.intro')}</p>
        <p className="pill mt-3 bg-brand-soft text-brand">
          <ListChecks size={14} aria-hidden />
          {goals.length} / {MAX_GOALS} · {t('goals.minutesNeeded', { n: totalMinutes })}
        </p>
      </header>

      {goals.length === 0 ? (
        <EmptyState
          icon={<Target size={22} aria-hidden />}
          title={t('goals.emptyGoals')}
          body={t('goals.carryNote')}
          action={
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setGoalDraft({ title: '', priority: 1 })}
            >
              <Plus size={20} aria-hidden />
              {t('goals.addGoal')}
            </button>
          }
        />
      ) : (
        <ul className="grid gap-4">
          {goals
            .slice()
            .sort((a, b) => Number(a.priority) - Number(b.priority))
            .map(goal => {
              const itsTasks = tasks.filter(task => task.goal_id === goal.id);
              const done = doneCount(goal);
              return (
                <li key={goal.id} className="card">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex flex-wrap items-center gap-2">
                        <span className={`pill ${priorityTone[goal.priority]}`}>
                          <Flag size={12} aria-hidden />P{goal.priority}
                        </span>
                        <span className="font-heading text-lg font-semibold">{goal.title}</span>
                      </p>
                      <p className="mt-1 text-sm text-muted">
                        {t('goals.goalProgress', { done, total: itsTasks.length })}
                      </p>
                    </div>
                    <div className="flex shrink-0">
                      <button
                        type="button"
                        aria-label={t('common.edit')}
                        className="btn btn-ghost min-h-10 w-10 rounded-lg p-0"
                        onClick={() =>
                          setGoalDraft({ id: goal.id, title: goal.title, priority: goal.priority })
                        }
                      >
                        <Pencil size={18} aria-hidden />
                      </button>
                      <button
                        type="button"
                        aria-label={t('common.delete')}
                        className="btn btn-ghost min-h-10 w-10 rounded-lg p-0 text-danger"
                        onClick={() => void removeGoal(goal.id)}
                      >
                        <Trash2 size={18} aria-hidden />
                      </button>
                    </div>
                  </div>

                  {itsTasks.length === 0 ? (
                    <p className="mt-3 rounded-xl bg-surface-2 px-3 py-2 text-sm text-muted">
                      {t('goals.noTasks')}
                    </p>
                  ) : (
                    <ul className="mt-3 grid gap-2">
                      {itsTasks.map((task: Task) => {
                        const block = blocks.find(
                          item => item.source_id === task.id && item.type === 'goal_task',
                        );
                        const finished = block?.status === 'done';
                        return (
                          <li key={task.id} className="list-row justify-between gap-2">
                            <span className="flex min-w-0 items-center gap-2">
                              {finished ? (
                                <Circle size={18} aria-hidden className="shrink-0 text-success" />
                              ) : (
                                <Circle size={18} aria-hidden className="shrink-0 text-muted" />
                              )}
                              <span
                                className={`truncate ${finished ? 'line-through opacity-70' : ''}`}
                              >
                                {task.title}
                              </span>
                            </span>
                            <span className="flex shrink-0 items-center gap-1">
                              <span className="text-sm text-muted">
                                {formatDuration(task.duration_minutes)}
                              </span>
                              <button
                                type="button"
                                aria-label={t('common.edit')}
                                className="btn btn-ghost min-h-10 w-10 rounded-lg p-0"
                                onClick={() =>
                                  setTaskDraft({
                                    id: task.id,
                                    goal_id: goal.id,
                                    title: task.title,
                                    duration_minutes: task.duration_minutes,
                                  })
                                }
                              >
                                <Pencil size={16} aria-hidden />
                              </button>
                              <button
                                type="button"
                                aria-label={t('common.delete')}
                                className="btn btn-ghost min-h-10 w-10 rounded-lg p-0 text-danger"
                                onClick={() => void removeTask(task.id)}
                              >
                                <Trash2 size={16} aria-hidden />
                              </button>
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}

                  <button
                    type="button"
                    className="btn btn-quiet btn-sm mt-3"
                    onClick={() =>
                      setTaskDraft({ goal_id: goal.id, title: '', duration_minutes: 60 })
                    }
                  >
                    <Plus size={16} aria-hidden />
                    {t('goals.addTask')}
                  </button>
                </li>
              );
            })}
        </ul>
      )}

      {goals.length > 0 ? (
        <button
          type="button"
          className="btn btn-primary"
          disabled={goals.length >= MAX_GOALS}
          onClick={() => setGoalDraft({ title: '', priority: 1 })}
        >
          <Plus size={20} aria-hidden />
          {t('goals.addGoal')}
        </button>
      ) : null}
      {goals.length >= MAX_GOALS ? (
        <p className="text-sm text-muted">{t('goals.limitReached')}</p>
      ) : null}

      {goalDraft ? (
        <GoalDialog
          key={goalDraft.id ?? 'new-goal'}
          draft={goalDraft}
          onClose={() => setGoalDraft(null)}
          onSave={async next => saveGoal(next)}
        />
      ) : null}

      {taskDraft ? (
        <TaskDialog
          key={taskDraft.id ?? 'new-task'}
          goalTitle={goals.find(goal => goal.id === taskDraft.goal_id)?.title ?? ''}
          draft={taskDraft}
          onClose={() => setTaskDraft(null)}
          onSave={async next => saveTask(next)}
        />
      ) : null}
    </div>
  );
}
