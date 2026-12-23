import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { reconcileSchedule, upcomingOf } from '../../data/schedules.js';
import { trainingsWord } from '../training/actions.js';

export function useScheduleActions() {
  const { state, apply } = useStore();
  const ui = useUI();

  /** Saves a schedule and brings the future plan in line with it. */
  const saveSchedule = (before, next, done = 'Zapisano grafik') => {
    const r = reconcileSchedule(state.trainings, before, next);
    apply([
      { type: 'upsert', collection: 'schedules', item: r.schedule },
      ...r.remove.map((id) => ({ type: 'remove', collection: 'trainings', id })),
      { type: 'upsertMany', collection: 'trainings', items: [...r.add, ...r.update] },
    ]);
    const parts = [
      r.add.length && `dodano ${trainingsWord(r.add.length)}`,
      r.update.length && `zmieniono ${trainingsWord(r.update.length)}`,
      r.remove.length && `usunięto ${trainingsWord(r.remove.length)}`,
      r.skipped && `pominięto zajęte terminy: ${r.skipped}`,
      r.kept && `bez zmian zostały edytowane ręcznie: ${r.kept}`,
    ].filter(Boolean);
    ui.toast([done, ...parts].join(', '));
  };

  const removeSchedule = async (schedule) => {
    const upcoming = upcomingOf(state.trainings, schedule.id);
    const choice = await ui.choose({
      title: `Usunąć „${schedule.name}”?`,
      message: 'Wykonane i minione treningi zostaną w dzienniku.',
      options: upcoming.length
        ? [
            { value: 'all', label: `Usuń grafik i ${trainingsWord(upcoming.length)} z planu`, destructive: true },
            { value: 'keep', label: 'Usuń grafik, zostaw treningi' },
          ]
        : [{ value: 'keep', label: 'Usuń grafik', destructive: true }],
    });
    if (!choice) return false;
    const undo = apply([{ type: 'remove', collection: 'schedules', id: schedule.id }, ...(choice === 'all' ? upcoming.map((t) => ({ type: 'remove', collection: 'trainings', id: t.id })) : [])]);
    ui.toast('Usunięto grafik', { icon: 'Trash2', action: 'Cofnij', onAction: undo });
    return true;
  };

  return { saveSchedule, removeSchedule };
}
