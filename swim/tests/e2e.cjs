// End-to-end check of the main flows in a real browser (Playwright, Chromium).
// Run: npm run build && npx vite preview --port 4173 & node tests/e2e.cjs
// Starts from an empty browser profile, so it never touches your own data.
const { chromium, devices } = require('playwright');
const assert = (c, m) => { if (!c) throw new Error('FAIL: ' + m); console.log('ok  -', m); };
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ ...devices['iPhone 14 Pro'], deviceScaleFactor: 1, acceptDownloads: true });
  const p = await ctx.newPage();
  p.setDefaultTimeout(6000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(String(e)));
  p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  const B = process.env.BASE_URL || 'http://localhost:4173/';
  await p.goto(B);
  await p.waitForTimeout(600);
  // Onboarding
  assert(await p.getByText('Twój profil').isVisible(), 'onboarding sheet shown on first launch');
  await p.getByRole('button', { name: 'Gotowe' }).click();
  await p.waitForTimeout(300);
  assert(await p.getByText('Podaj imię').isVisible(), 'profile validation: first name required');
  await p.getByLabel('Imię', { exact: true }).fill('Jan');
  await p.getByLabel('Nazwisko').fill('Testowy');
  await p.getByLabel('Data urodzenia').fill('2009-05-10');
  await p.getByLabel('Klub').fill('UKS Test');
  await p.getByRole('button', { name: 'Gotowe' }).click();
  await p.waitForTimeout(500);
  assert(await p.getByRole('heading', { name: /Jan/ }).isVisible(), 'greeting uses name');
  assert(await p.getByText('17 lat · UKS Test').isVisible(), 'age computed from birth date');

  // Add a swim training in the past, marked done
  await p.goto(B + '#/treningi');
  await p.getByRole('button', { name: 'Dodaj trening', exact: true }).click();
  await p.waitForTimeout(400);
  await p.getByLabel('Nazwa').first().fill('Test tlen');
  await p.getByLabel('Data', { exact: true }).fill('2026-12-15');
  await p.getByLabel('Dystans planowany').fill('abc');
  await p.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await p.waitForTimeout(300);
  assert(await p.getByText('Dystans 0–30 000 m').first().isVisible(), 'training validation shows distance error');
  await p.getByLabel('Dystans planowany').fill('5000');
  await p.locator('.sheet').getByRole('button', { name: 'Wykonany', exact: true }).click();
  await p.getByLabel('Dystans wykonany').fill('4800');
  await p.getByLabel('Spalone kalorie').fill('700');
  await p.getByRole('button', { name: 'Dodaj część treningu' }).click();
  await p.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await p.waitForTimeout(600);
  // Add a future planned one repeating 3 weeks
  await p.getByRole('button', { name: 'Dodaj trening', exact: true }).click();
  await p.waitForTimeout(300);
  await p.locator('.sheet .segmented button', { hasText: 'Na sucho' }).click();
  await p.getByLabel('Nazwa').first().fill('Siła');
  await p.getByLabel('Data', { exact: true }).fill('2026-12-16');
  await p.getByRole('button', { name: 'Dodaj ćwiczenie' }).click();
  await p.getByLabel('Nazwa ćwiczenia').fill('Przysiad');
  await p.locator('.sheet').getByRole('button', { name: 'Co tydzień' }).click();
  await p.getByLabel('Do dnia').fill('2026-12-30');
  await p.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await p.waitForTimeout(600);
  let st = await p.evaluate(() => JSON.parse(localStorage.getItem('swimelite:v1')));
  assert(st.trainings.length === 4, `saved 1 swim + 3 dry (repeat) = ${st.trainings.length}`);
  assert(st.trainings.find((t) => t.title === 'Test tlen').swim.actualDistance === 4800, 'actual distance stored');

  // Mark the 16 Dec dry session as missed (illness) from its detail page
  const dry = st.trainings.find((t) => t.date === '2026-12-16');
  await p.goto(B + '#/treningi/' + dry.id);
  await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'Opuszczony' }).click();
  await p.waitForTimeout(300);
  await p.getByRole('button', { name: 'Zapisz' }).click();
  await p.waitForTimeout(200);
  assert(await p.getByText('Wybierz powód').isVisible(), 'missed requires reason');
  await p.locator('.sheet').getByRole('button', { name: 'Choroba' }).click();
  await p.getByRole('button', { name: 'Zapisz' }).click();
  await p.waitForTimeout(500);
  await p.goto(B + '#/frekwencja');
  await p.waitForTimeout(500);
  const pct = await p.locator('.att-hero .metric').innerText();
  assert(pct.replace(/\s/g, '') === '50%', `attendance 1 done / 1 missed = ${pct.replace(/\s/g, '')}`);

  // Competition + two results -> PB detection
  await p.goto(B + '#/zawody');
  await p.getByRole('button', { name: 'Dodaj zawody' }).first().click();
  await p.waitForTimeout(300);
  await p.getByLabel('Nazwa').fill('Mityng Testowy');
  await p.getByLabel('Miasto').fill('Kraków');
  await p.getByLabel('Początek').fill('2026-11-10');
  await p.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await p.waitForTimeout(800);
  assert(p.url().includes('#/zawody/'), 'navigated to competition detail');
  for (const [t, place] of [['2:10.50', '3'], ['2:08,9', '1']]) {
    await p.getByRole('button', { name: 'Start', exact: true }).click();
    await p.waitForTimeout(300);
    await p.getByLabel('Czas', { exact: true }).fill(t);
    await p.getByLabel('Miejsce').fill(place);
    await p.getByRole('button', { name: 'Dodaj', exact: true }).click();
    await p.waitForTimeout(500);
  }
  st = await p.evaluate(() => JSON.parse(localStorage.getItem('swimelite:v1')));
  assert(st.results.length === 2 && st.results[1].timeMs === 128900, 'results saved, comma time parsed');
  await p.goto(B + '#/wyniki?pool=50');
  await p.waitForTimeout(500);
  assert(await p.locator('.metric.lg').first().innerText() === '2:08.90', 'PB on results page = 2:08.90');

  // Goal (time) with automatic progress
  await p.goto(B + '#/cele');
  await p.getByRole('button', { name: 'Dodaj cel', exact: true }).first().click();
  await p.waitForTimeout(300);
  await p.locator('.sheet').getByRole('button', { name: 'Cel czasowy' }).click();
  await p.getByLabel('Nazwa').fill('Złamać 2:07');
  await p.getByLabel('Czas docelowy').fill('2:06.90');
  await p.getByLabel('Czas wyjściowy').fill('2:10.90');
  await p.getByRole('button', { name: 'Dodaj', exact: true }).click();
  await p.waitForTimeout(500);
  assert(await p.locator('.goal-card').getByText('50%').isVisible(), 'time goal progress (2:10.90→2:06.90, PB 2:08.90) = 50%');

  // Persistence after reload + theme
  await p.goto(B + '#/ustawienia');
  await p.getByText('Ciemny', { exact: true }).click();
  await p.reload();
  await p.waitForTimeout(600);
  assert(await p.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'dark theme persists after reload');
  await p.goto(B + '#/');
  await p.waitForTimeout(500);
  assert(await p.getByText('4,8 km').first().isVisible(), 'dashboard season distance 4,8 km');

  // Export
  await p.goto(B + '#/ustawienia');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByText('Kopia zapasowa (JSON)').click()]);
  const path = await dl.path();
  const json = JSON.parse(require('fs').readFileSync(path, 'utf8'));
  assert(json.app === 'swim-elite-pro' && json.trainings.length === 4, 'JSON export contains data');
  const [dl2] = await Promise.all([p.waitForEvent('download'), p.getByText('Treningi (CSV)').click()]);
  const csv = require('fs').readFileSync(await dl2.path(), 'utf8');
  assert(csv.split('\r\n').length === 5 && csv.includes('Opuszczony;Choroba'), 'CSV export rows');

  // Digit-only time entry (phone keypad has no ":" key)
  await p.goto(B + '#/zawody/' + st.competitions[0].id);
  await p.getByRole('button', { name: 'Start', exact: true }).click();
  await p.waitForTimeout(300);
  const time = p.getByLabel('Czas', { exact: true });
  await time.pressSequentially('20534');
  assert((await time.inputValue()) === '2:05.34', 'digits 20534 become 2:05.34');
  await time.press('Backspace');
  assert((await time.inputValue()) === '20.53', 'backspace removes one digit');
  await time.fill('');
  await time.pressSequentially('1:02,5');
  await time.blur();
  assert((await time.inputValue()) === '1:02.50', 'typed separators still work');
  await p.getByRole('button', { name: 'Anuluj' }).click();
  await p.waitForTimeout(300);
  assert(await p.getByText('Odrzucić zmiany?').isVisible(), 'a filled form is not closed without asking');
  await p.getByRole('button', { name: 'Odrzuć zmiany' }).click();
  await p.waitForTimeout(400);

  // Delete trainings: from the "…" menu, then with the button on the card
  const [t1, t2] = st.trainings.filter((t) => t.title === 'Siła').slice(-2);
  const count = () => p.evaluate(() => JSON.parse(localStorage.getItem('swimelite:v1')).trainings.length);
  await p.goto(B + '#/treningi/' + t1.id);
  await p.waitForTimeout(400);
  await p.locator('.page-head').getByRole('button', { name: 'Więcej' }).click();
  await p.locator('.action-sheet').getByRole('button', { name: 'Usuń' }).click();
  await p.waitForTimeout(600);
  await p.locator('.action-sheet').getByRole('button', { name: /Usuń|Tylko ten/ }).click();
  await p.waitForTimeout(500);
  assert((await count()) === 3, 'training deleted from the menu');
  await p.getByRole('button', { name: 'Cofnij' }).click();
  await p.waitForTimeout(300);
  assert((await count()) === 4, 'deletion undone from the message');
  await p.goto(B + '#/treningi/' + t1.id);
  await p.getByRole('button', { name: 'Usuń trening' }).click();
  await p.waitForTimeout(300);
  await p.locator('.action-sheet').getByRole('button', { name: /Usuń|Tylko ten/ }).click();
  await p.waitForTimeout(500);
  await p.goto(B + '#/treningi/' + t2.id);
  await p.waitForTimeout(400);
  await p.getByRole('button', { name: 'Usuń trening' }).click();
  await p.waitForTimeout(300);
  await p.locator('.action-sheet').getByRole('button', { name: /Usuń|Tylko ten/ }).click();
  await p.waitForTimeout(500);
  assert((await count()) === 2, 'training deleted with the card button');

  // Delete competition cascades results
  const compId = st.competitions[0].id;
  await p.goto(B + '#/zawody/' + compId);
  await p.getByRole('button', { name: 'Edytuj zawody' }).click();
  await p.waitForTimeout(300);
  await p.getByRole('button', { name: 'Usuń zawody' }).click();
  await p.waitForTimeout(300);
  await p.locator('.action-sheet').getByRole('button', { name: 'Usuń' }).click();
  await p.waitForTimeout(600);
  st = await p.evaluate(() => JSON.parse(localStorage.getItem('swimelite:v1')));
  assert(st.competitions.length === 0 && st.results.length === 0, 'competition delete cascades to its results');

  // Calendar views
  for (const v of ['', '?view=week', '?view=day&d=2026-12-15']) {
    await p.goto(B + '#/kalendarz' + v);
    await p.waitForTimeout(300);
  }
  assert(await p.getByText('Test tlen').first().isVisible(), 'day view shows the training');
  console.log('page errors:', errors.length ? errors : 'none');
  await b.close();
})().catch((e) => { console.error(e.message); process.exit(1); });
