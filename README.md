# ScienceNet

Portal naukowy (SPA) w architekturze **MVC + Singleton** wykorzystujący **FastAPI** (backend) oraz **Next.js 16 + React 19 + Tailwind CSS v4** (frontend).

## Główne funkcjonalności

- **Wyszukiwanie Cache-Aside (DB ↔ NASA API):**
  - Pierwsze odpytanie (pusta baza) pobiera dane z darmowego **NASA Image and Video Library API** i zapisuje je w lokalnej bazie SQLite.
  - Każde kolejne wyszukiwanie zaczyna od lokalnej bazy danych (`Źródło: Baza danych`) i odpytuje NASA API (`Źródło: NASA API`) tylko wtedy, gdy brak pasujących wyników.
- **Kosmiczny interfejs redakcyjny v2 (projekt Figma):** ciemny motyw gwiezdno-mgławicowy (`Space Grotesk` + `Inter`), sekcja **Polecane z kosmosu** z 6 kuratorowanymi artykułami i 6 tematami szybkiego startu, karty fotograficzne `16:9` oraz minimalistyczny czytelnik artykułów.
- **Pełny CRUD w jednym widoku SPA:** tworzenie, odczyt, edycja i usuwanie zasobów naukowych (`/api/items`) w jednym spójnym interfejsie bez zbędnych zakładek.
- **Tłumaczenie artykułów na język polski:** endpoint `POST /api/items/{id}/translate` (z zapisem tłumaczenia `title_pl` / `description_pl` w bazie danych i automatycznym unieważnianiem przy edycji) oraz przycisk `Przetłumacz na PL` / `Pokaż oryginał` z badge’em `PL` na kartach i w podglądzie szczegółów.
- **Strumieniowanie zdjęć (pojedynczo, asynchronicznie):** endpoint NDJSON (`GET /api/search/stream`) + proxy strumieniujące bajty obrazów (`GET /api/images/stream/{item_id}`) + niezależne komponenty zdjęć ze szkieletami ładowania.
- **Lazy Loading & SPA:** natywne `loading="lazy"` + `IntersectionObserver` (progresywne doczytywanie kart) oraz nawigacja po stronie klienta bez przeładowań strony.

## Struktura repozytorium

- `Backend/` — API w FastAPI (`app/models`, `app/controllers`, `app/services`, `app/views`, `tests/`)
- `Frontend/science-net/` — aplikacja Next.js 16.5.1 + Tailwind CSS v4 (`app/`, `src/models`, `src/services`, `src/controllers`, `src/views`, `src/__tests__/`)
- `e2e/` — testy E2E **Playwright (tryb headed)** oraz runner testów mutacyjnych AST dla Pythona
- `docs/` — [Specyfikacja projektu (MD)](docs/SPECYFIKACJA_PROJEKTU.md) / [Specyfikacja projektu (PDF)](docs/SPECYFIKACJA_PROJEKTU.pdf), diagram BPMN (Bizagi Modeler), Architektura + ERD (Draw.io), wireframe (Miro)

## Uruchomienie lokalne (Windows PowerShell)

### 1. Backend (FastAPI — `http://127.0.0.1:8000`)

```powershell
Set-Location Backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Dokumentacja Swagger UI dostępna jest pod adresem `http://127.0.0.1:8000/docs`.

### 2. Frontend (Next.js — `http://localhost:3000`)

```powershell
Set-Location Frontend\science-net
npm run dev
```

## Testy i jakość kodu

### Backend (pytest, Black, Flake8, testy mutacyjne AST — 100%)

```powershell
Set-Location Backend
.\.venv\Scripts\python.exe -m pytest -v
.\.venv\Scripts\python.exe -m black --check app tests
.\.venv\Scripts\python.exe -m flake8 app tests
.\.venv\Scripts\python.exe -u ..\e2e\scripts\run_backend_mutation_tests.py
```

### Frontend (Vitest, ESLint, Next build, Stryker — 100%)

```powershell
Set-Location Frontend\science-net
npm test
npm run lint
npm run build
npm run test:mutation
```

### Testy E2E Playwright (tryb headed — wymagają uruchomionego backendu i frontendu)

```powershell
Set-Location e2e
npm run typecheck
npm run test:e2e
```
