import { useRef, useState } from 'react';
import { useStore } from '../../data/store.jsx';
import { useUI } from '../../app/UIContext.jsx';
import { Sheet } from '../../components/Sheet.jsx';
import { DateField, FGroup, FRow, SelectField, TextField, useForm } from '../../components/Form.jsx';
import { Avatar, Button, Segmented } from '../../components/ui.jsx';
import { allEvents } from '../../data/schema.js';
import { eventName, STROKES } from '../../data/constants.js';
import { rules } from '../../lib/validation.js';
import { resizeImage } from '../../lib/image.js';
import { today } from '../../lib/dates.js';

export function ProfileEditor({ onClose, welcome }) {
  const { state, updateProfile, updateSettings } = useStore();
  const ui = useUI();
  const p = state.profile;
  const [photo, setPhoto] = useState(p.photo);
  const fileRef = useRef(null);
  const f = useForm(
    { firstName: p.firstName, lastName: p.lastName, birthDate: p.birthDate, club: p.club, coach: p.coach, mainEventId: p.mainEventId, mainPool: p.mainPool ?? 50, mainStroke: p.mainStroke, currentSeasonId: p.currentSeasonId },
    {
      firstName: [rules.required('Podaj imię'), rules.maxLength(60)],
      lastName: [rules.maxLength(80)],
      birthDate: [rules.date(), (v) => (v && v > today() ? 'Data urodzenia nie może być w przyszłości' : '')],
    },
  );

  const onPick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      setPhoto(await resizeImage(file));
    } catch (err) {
      ui.toast(err.message, { error: true });
    }
  };

  const onSave = () => {
    if (!f.check()) return false;
    const v = f.values;
    updateProfile({ ...v, firstName: v.firstName.trim(), lastName: v.lastName.trim(), club: v.club.trim(), coach: v.coach.trim(), mainPool: Number(v.mainPool), photo });
    if (welcome) updateSettings({ onboarded: true });
    ui.toast(welcome ? 'Witaj w Swim Elite Pro!' : 'Zapisano profil');
    return true;
  };

  const events = allEvents(state);
  return (
    <Sheet dirty={!welcome && (f.dirty || photo !== p.photo)} title={welcome ? 'Twój profil' : 'Edytuj profil'} onClose={() => { if (welcome) updateSettings({ onboarded: true }); onClose(); }} onSave={onSave} saveLabel={welcome ? 'Gotowe' : 'Zapisz'} cancelLabel={welcome ? 'Pomiń' : 'Anuluj'}>
      {welcome && (
        <div style={{ textAlign: 'center', padding: '6px 10px 4px' }}>
          <div className="brand-mark" style={{ width: 64, height: 64, borderRadius: 18, margin: '0 auto 12px' }}>
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M2 12c2 0 2-1.5 4-1.5S8 12 10 12s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5" /><path d="M2 17c2 0 2-1.5 4-1.5S8 17 10 17s2-1.5 4-1.5 2 1.5 4 1.5 2-1.5 4-1.5" /><circle cx="15" cy="5" r="2" /></svg>
          </div>
          <div className="t-title2">Swim Elite Pro</div>
          <p className="t-subhead muted" style={{ marginTop: 4 }}>Twoje prywatne centrum treningowe. Uzupełnij profil – wszystko zostaje na tym urządzeniu.</p>
        </div>
      )}
      <div className="profile-photo">
        <Avatar photo={photo} name={`${f.values.firstName} ${f.values.lastName}`} size={96} />
        <div className="row" style={{ justifyContent: 'center', gap: 6 }}>
          <Button size="sm" variant="tinted" icon="Camera" onClick={() => fileRef.current?.click()}>
            {photo ? 'Zmień zdjęcie' : 'Dodaj zdjęcie'}
          </Button>
          {photo && (
            <Button size="sm" variant="plain" onClick={() => setPhoto('')} style={{ color: 'var(--red)' }}>
              Usuń
            </Button>
          )}
        </div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={onPick} />
      </div>
      <FGroup title="Zawodnik">
        <TextField label="Imię" placeholder="Imię" error={f.errors.firstName} {...f.bind('firstName')} />
        <TextField label="Nazwisko" placeholder="Nazwisko" error={f.errors.lastName} {...f.bind('lastName')} />
        <DateField label="Data urodzenia" error={f.errors.birthDate} {...f.bind('birthDate')} />
        <TextField label="Klub" placeholder="np. UKS Delfin" {...f.bind('club')} />
        <TextField label="Trener" placeholder="Imię i nazwisko" {...f.bind('coach')} />
      </FGroup>
      <FGroup title="Specjalizacja">
        <SelectField label="Główna konkurencja" options={events.map((e) => ({ value: e.id, label: eventName(e) }))} {...f.bind('mainEventId')} />
        <FRow label="Basen głównej konk.">
          <Segmented value={Number(f.values.mainPool)} onChange={(x) => f.set('mainPool', x)} options={[{ value: 25, label: '25 m' }, { value: 50, label: '50 m' }]} style={{ width: 150 }} />
        </FRow>
        <SelectField label="Główny styl" options={STROKES.map((s) => ({ value: s.id, label: s.label }))} {...f.bind('mainStroke')} />
        <SelectField label="Aktualny sezon" options={state.seasons.map((s) => ({ value: s.id, label: s.name }))} {...f.bind('currentSeasonId')} />
      </FGroup>
    </Sheet>
  );
}
