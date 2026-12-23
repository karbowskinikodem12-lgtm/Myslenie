# Swim Elite Pro

Osobisty system zarządzania karierą zawodnika pływania wyczynowego: sezon, plan treningów (woda, na sucho, regeneracja), dziennik, frekwencja, kalendarz, zawody, wyniki i rekordy życiowe, cele, statystyki i historia kariery. Wygląd w stylu iOS (Apple Fitness / Health / Calendar / Sports), motyw jasny, ciemny i systemowy.

**Link (po wdrożeniu na `main`):** https://karbowskinikodem12-lgtm.github.io/Myslenie/swim/
Na iPhonie otwórz w Safari, potem *Udostępnij › Do ekranu początkowego*. Działa offline.

## Moduły

| Ekran | Co robi |
|---|---|
| **Pulpit** | Profil i wiek, sezon, główny cel z postępem, najbliższe zawody z odliczaniem, najbliższy trening, pierścienie tygodnia (km, treningi, frekwencja), statystyki sezonu (wykonane, opuszczone, frekwencja, dystans, czas, kalorie), rekord i ostatni wynik na głównej konkurencji, wykres km. Przypomina o minionych treningach bez statusu. |
| **Treningi** | Plan tygodnia (nawigacja po tygodniach, kopiowanie planu na kolejny tydzień, dni odpoczynku), nadchodzące oraz dziennik z sumami miesięcy i filtrami: rodzaj, styl lub kategoria, status, zakres dat, wyszukiwanie. Powtarzanie w wybrane dni tygodnia, zmiana terminu, edycja i usuwanie jednego treningu albo reszty cyklu, cofnięcie usunięcia. |
| **Stałe grafiki** | Tygodniowy rozkład zajęć: dni, godziny, rodzaj, czas, basen i dystans, daty obowiązywania, przerwy (ferie). Treningi powstają same na 12 tygodni do przodu. Zmiana grafiku omija treningi wykonane, zmienione ręcznie i pojedynczo usunięte. Można mieć kilka grafików, wstrzymać je i wznowić. |
| **Przypomnienia** | Powiadomienia przed treningiem i startem, plan na jutro, uzupełnienie dziennika, zawody, terminy celów, samopoczucie. Aplikacja nie ma serwera, więc powiadomienia przychodzą, gdy jest otwarta lub działa w tle; na iPhonie wymagają dodania do ekranu początkowego. Przy zamkniętej aplikacji przypomina kalendarz telefonu: eksport planu do pliku .ics z alertami. |
| **Import ze SwimRankings** | Wklejenie skopiowanego profilu lub historii konkurencji: podgląd, wybór wyników, pomijanie już zapisanych, uzupełnianie zaplanowanych startów, cofanie. Strona nie ma API i blokuje automaty, dlatego aplikacja sama jej nie pobiera. |
| **Trening w wodzie** | Data, godzina, basen, 25/50 m, dystans planowany i wykonany, główne style, jednostka treningowa (rozgrzewka, część główna, technika, sprint, schłodzenie) z seriami: rundy × powtórzenia × metry, styl, start co, przerwa, uwagi. |
| **Na sucho** | Siła, stabilizacja, mobilność, koordynacja, ogólnorozwojowy; ćwiczenia z seriami, powtórzeniami, obciążeniem, czasem i notatkami. |
| **Regeneracja** | Fizjoterapia, masaż, rozciąganie, mobilność, regeneracja, wizyty kontrolne. |
| **Dziennik** | Czas, dystans, kalorie, tętno śr./maks., samopoczucie 1–5, zmęczenie 1–10, jakość 1–5, notatki, uwagi techniczne. Karta wykonanego treningu porównuje go z własną średnią z 30 dni. |
| **Frekwencja** | Zaplanowane, wykonane, opuszczone (z powodem), odwołane przez klub, przełożone, do uzupełnienia. Frekwencja = wykonane ÷ (wykonane + opuszczone): odwołania klubu i przełożenia jej nie obniżają, a opuszczonych zajęć nie trzeba nadrabiać. Regularność: serie tygodni, przerwy, mapa dni, rozkład na dni tygodnia. |
| **Kalendarz** | Widok miesiąca, tygodnia (siatka godzinowa) i dnia, kolory kategorii (basen, sucho, fizjoterapia, masaż, regeneracja, zawody, odpoczynek, inne), filtrowanie, wydarzenia powtarzane i kilkudniowe, zmiana terminu treningu. Te same rekordy co w dzienniku. |
| **Zawody** | Nazwa, miasto, obiekt, daty, basen, ranga (najważniejsze w sezonie są wyróżnione), starty z godzinami, rundy, wyniki, miejsca. Odliczanie na żywo, historia. Panel przygotowań: rekordy i cele startowe, objętość ostatnich 8 tygodni, lista rzeczy do zrobienia. |
| **Wyniki i rekordy** | 12 konkurencji + własne. Rekordy życiowe liczone automatycznie osobno dla 25 m i 50 m, wykres postępu, historia rekordów, najlepszy wynik sezonu. |
| **Cele** | Sezonu, na zawody, czasowe, miesięczne, techniczne, regularność. Nazwa, opis, termin, aktualny stan, poziom realizacji i status. Postęp liczony automatycznie (czas, frekwencja, km lub treningi w miesiącu) albo ręcznie. |
| **Statystyki** | Tydzień / miesiąc / sezon / całość: km tygodniowo i miesięcznie, liczba treningów, czas, kalorie, frekwencja, zawody, rekordy, zmiany wyników. Porównania tygodni, miesięcy (także dowolnych) i sezonów. Okres, który trwa, jest porównywany z taką samą liczbą dni. Osobne podsumowanie tygodnia i sezonu. |
| **Samopoczucie** | Jeden wpis dziennie: nastrój, energia, ból mięśni, stres, sen, tętno spoczynkowe. Średnie i wykres z własnych wpisów, bez ocen zdrowia. |
| **Historia kariery** | Oś czasu tworzona z ważnych zawodów, rekordów, osiągniętych celów, zakończonych sezonów i treningów oznaczonych jako ważne, plus własne wpisy. |
| **Profil i ustawienia** | Imię, nazwisko, zdjęcie, data urodzenia, klub, trener, główna konkurencja i styl, sezony. Motyw, cele tygodniowe, eksport JSON/CSV, scalanie lub przywracanie kopii, kopie automatyczne, dane przykładowe, usuwanie danych. |

Wszystkie statystyki wynikają wyłącznie z zapisanych danych. Gdy czegoś nie wpisano, aplikacja pokazuje „—” zamiast zera. Dane przykładowe (Ustawienia) są zapisywane osobno i nie ruszają własnych danych.

## Bezpieczeństwo danych

* Kopia automatyczna raz dziennie (7 ostatnich) i przed każdym zastąpieniem lub usunięciem danych (5 ostatnich), w IndexedDB tej przeglądarki.
* Uszkodzony zapis nie jest nadpisywany: aplikacja pokazuje ekran odzyskiwania. Pojedyncze nieczytelne wpisy trafiają na bok (`quarantine`), a nie do kosza.
* Dane i kopie automatyczne są tylko na tym urządzeniu. Wyczyszczenie danych przeglądarki usuwa jedno i drugie, więc warto regularnie pobierać plik JSON.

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
npx vite preview --port 4173 &  npm run e2e   # główne scenariusze w przeglądarce
npm run e2e:reminders   # powiadomienia i plik kalendarza
npm run e2e:data   # trwałość danych, zależności między modułami, wszystkie ekrany
```
