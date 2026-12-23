import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { followingInSeries } from '../../data/trainingOps.js';
import { plural } from '../../lib/dates.js';

export const trainingsWord = (n) => `${n} ${plural(n, ['trening', 'treningi', 'treningów'])}`;

/** Asks whether a change concerns one session or also the later planned ones of its series. */
export function useSeriesScope() {
  const { state } = useStore();
  const ui = useUI();
  return async (t, title, { destructive = false } = {}) => {
    const later = followingInSeries(state.trainings, t);
    if (!later.length) return { later: [], cancelled: false, asked: false };
    const scope = await ui.choose({
      title,
      message: 'Trening należy do cyklu. Wykonane i opuszczone treningi pozostaną bez zmian.',
      options: [
        { value: 'one', label: 'Tylko ten trening', destructive },
        { value: 'all', label: `Ten i ${later.length} ${plural(later.length, ['następny', 'następne', 'następnych'])}`, destructive },
      ],
    });
    return { later: scope === 'all' ? later : [], cancelled: !scope, asked: true };
  };
}

/** Deletes a training (or the rest of its series) with a possibility to undo. */
export function useDeleteTraining() {
  const { removeMany } = useStore();
  const ui = useUI();
  const ask = useSeriesScope();
  return async (t) => {
    const { later, cancelled, asked } = await ask(t, 'Usunąć trening z cyklu?', { destructive: true });
    if (cancelled) return false;
    if (!asked && !(await ui.confirm({ title: 'Usunąć trening?', message: 'Zaraz po usunięciu możesz to cofnąć.' }))) return false;
    const undo = removeMany('trainings', [t.id, ...later.map((x) => x.id)]);
    ui.toast(later.length ? `Usunięto ${trainingsWord(later.length + 1)}` : 'Usunięto trening', { icon: 'Trash2', action: 'Cofnij', onAction: undo });
    return true;
  };
}

/** Confirmation + delete + undo for any other record. Resolves to true when deleted. */
export function useDeleteRecord() {
  const { remove } = useStore();
  const ui = useUI();
  return async (collection, id, { title, message, done = 'Usunięto' }) => {
    if (!(await ui.confirm({ title, message }))) return false;
    const undo = remove(collection, id);
    ui.toast(done, { icon: 'Trash2', action: 'Cofnij', onAction: undo });
    return true;
  };
}
