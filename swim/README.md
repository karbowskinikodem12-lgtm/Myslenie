# Swim Elite Pro

Osobisty system zarządzania karierą zawodnika pływania wyczynowego: sezon, plan treningów (woda, na sucho, regeneracja), dziennik, frekwencja, kalendarz, zawody, wyniki i rekordy życiowe, cele, statystyki i historia kariery. Wygląd w stylu iOS (Apple Fitness / Health / Calendar / Sports), motyw jasny, ciemny i systemowy.

**Link (po wdrożeniu na `main`):** https://karbowskinikodem12-lgtm.github.io/Myslenie/swim/
Na iPhonie otwórz w Safari, potem *Udostępnij › Do ekranu początkowego*. Działa offline.

## Moduły

| Ekran | Co robi |
|---|---|
| **Pulpit** | Profil i wiek, sezon, główny cel z postępem, najbliższe zawody z odliczaniem, najbliższy trening, pierścienie tygodnia (km, treningi, frekwencja), statystyki sezonu (wykonane, opuszczone, frekwencja, dystans, czas, kalorie), rekord i ostatni wynik na głównej konkurencji, wykres km. Przypomina o minionych treningach bez statusu. |
| **Treningi** | Plan tygodnia (nawigacja po tygodniach, kopiowanie planu na kolejny tydzień, dni odpoczynku) oraz dziennik z filtrami: rodzaj, status, zakres dat, wyszukiwanie. Każdy trening ma własną kartę. |
| **Trening w wodzie** | Data, godzina, basen, 25/50 m, dystans planowany i wykonany, główne style, jednostka treningowa (rozgrzewka, część główna, technika, sprint, schłodzenie) z seriami: rundy × powtórzenia × metry, styl, start co, przerwa, uwagi. |
| **Na sucho** | Siła, stabilizacja, mobilność, koordynacja, ogólnorozwojowy; ćwiczenia z seriami, powtórzeniami, obciążeniem, czasem i notatkami. |
| **Regeneracja** | Fizjoterapia, masaż, rozciąganie, mobilność, regeneracja, wizyty kontrolne. |
| **Dziennik** | Czas, dystans, kalorie, tętno śr./maks., samopoczucie 1–5, zmęczenie 1–10, jakość 1–5, notatki, uwagi techniczne. |
| **Frekwencja** | Zaplanowane, wykonane, opuszczone (z powodem), odwołane przez klub, przełożone, do uzupełnienia. Frekwencja = wykonane ÷ (wykonane + opuszczone): odwołania klubu i przełożenia jej nie obniżają, a opuszczonych zajęć nie trzeba nadrabiać. |
| **Kalendarz** | Widok miesiąca, tygodnia (siatka godzinowa) i dnia, kolory kategorii (basen, sucho, fizjoterapia, masaż, regeneracja, zawody, odpoczynek), filtrowanie, dodawanie, edycja i usuwanie. |
| **Zawody** | Nazwa, miasto, obiekt, daty, basen, ranga (najważniejsze w sezonie są wyróżnione), starty z godzinami, rundy, wyniki, miejsca. Odliczanie na żywo, historia. |
| **Wyniki i rekordy** | 12 konkurencji + własne. Rekordy życiowe liczone automatycznie osobno dla 25 m i 50 m, wykres postępu, historia rekordów, najlepszy wynik sezonu. |
| **Cele** | Sezonu, na zawody, czasowe, miesięczne, techniczne, regularność. Nazwa, opis, termin, aktualny stan, poziom realizacji i status. Postęp liczony automatycznie (czas, frekwencja, km lub treningi w miesiącu) albo ręcznie. |
| **Statystyki** | Tydzień / miesiąc / sezon / całość: km tygodniowo i miesięcznie, liczba treningów, czas, kalorie, frekwencja, zawody, rekordy, zmiany wyników. |
| **Historia kariery** | Oś czasu tworzona z ważnych zawodów, rekordów, osiągniętych celów, zakończonych sezonów i treningów oznaczonych jako ważne, plus własne wpisy. |
| **Profil i ustawienia** | Imię, nazwisko, zdjęcie, data urodzenia, klub, trener, główna konkurencja i styl, sezony. Motyw, cele tygodniowe, eksport JSON/CSV, przywracanie kopii, dane przykładowe, usuwanie danych. |

Wszystkie statystyki wynikają wyłącznie z zapisanych danych. Dane przykładowe (Ustawienia) są opcjonalne i służą tylko do obejrzenia aplikacji.

## Technologia

* React 19 + Vite, czysty CSS z tokenami (bez frameworka UI), ikony lucide, wykresy SVG napisane od zera.
* Architektura: `src/data` (schemat, migracje, reducer, adaptery zapisu), `src/lib` (czasy pływackie, daty, statystyki, walidacja, eksport), `src/components` (UI w stylu iOS), `src/features/*` (ekrany i formularze).
* **Zapis danych:** `localStorage` przez adapter (`src/data/storage.js`). Aplikacja korzysta tylko z interfejsu `load / save / clear / subscribe`, więc konto użytkownika i synchronizację w chmurze dodaje się jako kolejny adapter. Rekordy mają `id`, `createdAt`, `updatedAt`, a usunięcia są zapisywane w `meta.deleted` – to, czego potrzebuje synchronizacja z łączeniem zmian. Dane mają wersję schematu i miejsce na migracje.
* PWA: manifest, ikony, service worker (offline).

## Uruchomienie

```bash
cd swim
npm install
npm run dev        # http://localhost:5173
npm test           # testy jednostkowe (czasy, daty, frekwencja, rekordy, cele, reducer)
npm run build      # wersja produkcyjna w dist/
npx vite preview --port 4173 &  npm run e2e   # test całych scenariuszy w przeglądarce
```
