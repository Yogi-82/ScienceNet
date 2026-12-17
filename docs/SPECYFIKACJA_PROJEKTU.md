# Specyfikacja Projektu — ScienceNet

**Wersja dokumentu:** 2.0 (Cosmic Editorial Portal)  
**Data aktualizacji:** 2026-12-17  
**Repozytorium GitHub:** https://github.com/Yogi-82/ScienceNet  
**Tablica Jira (Kanban):** https://kacperg187.atlassian.net/jira/software/projects/SCI/boards  
**Projekt UI w Figmie:** https://www.figma.com/design/nlMq8ZVE76hQaC6RlxwGvt  

---

## 1. Cel i opis systemu

**ScienceNet** to nowoczesny portal naukowy typu **Single Page Application (SPA)** umożliwiający wyszukiwanie, przeglądanie, tłumaczenie na język polski oraz pełne zarządzanie (CRUD) zasobami i fotografiami z misji kosmicznych NASA.

System realizuje wzorzec **Cache-Aside (Baza danych ↔ NASA API)**:
1. Przy pierwszym wyszukiwaniu danej frazy (lub gdy baza jest pusta) backend odpytuje darmowe **NASA Image and Video Library API**, zapisuje pobrane artykuły w lokalnej bazie SQLite i strumieniowo przesyła je do przeglądarki.
2. Każde kolejne wyszukiwanie rozpoczyna się od lokalnej bazy danych (`source = "database"`). Zewnętrzne API NASA (`source = "nasa_api"`) jest wywoływane wyłącznie wtedy, gdy baza nie zawiera pasujących wyników.

---

## 2. Wymagania funkcjonalne

| ID | Nazwa wymagania | Opis realizacji |
| :--- | :--- | :--- |
| **RF-01** | Wyszukiwanie Cache-Aside (DB → NASA API) | Pierwsze zapytanie odpytuje NASA API i utrwala wyniki w SQLite; kolejne wyszukiwania odpytują najpierw bazę lokalną i przechodzą do NASA API tylko w przypadku braku trafień. |
| **RF-02** | Pełny CRUD w jednym widoku SPA | Tworzenie (`POST`), odczyt listy i szczegółów (`GET`), edycja (`PUT`/`PATCH`) oraz usuwanie (`DELETE`) zasobów naukowych w jednym spójnym widoku bez podziału na osobne zakładki. |
| **RF-03** | Strumieniowanie zdjęć (pojedynczo, asynchronicznie) | Wyniki wyszukiwania są przesyłane strumieniowo jako `application/x-ndjson` (`GET /api/search/stream`), a każde zdjęcie jest pobierane niezależnie i asynchronicznie w porcjach bajtów przez proxy (`GET /api/images/stream/{item_id}`). |
| **RF-04** | Lazy Loading obrazów i siatki | Zastosowano natywny atrybut `loading="lazy"` na elementach `<img>` oraz `IntersectionObserver` w komponencie `LazyItemGrid` do progresywnego renderowania kart podczas przewijania. |
| **RF-05** | Technologia SPA | Wszystkie operacje (wyszukiwanie, podgląd artykułu, tłumaczenie, formularze CRUD, powrót do polecanych) odbywają się po stronie klienta bez przeładowania dokumentu przeglądarki. |
| **RF-06** | Tłumaczenie artykułów na język polski | Endpoint `POST /api/items/{item_id}/translate` tłumaczy tytuł i opis na język polski, zapisuje wynik w kolumnach `title_pl` i `description_pl`, automatycznie unieważnia cache tłumaczenia przy edycji wpisu i udostępnia przełącznik `PL` / oryginał na kartach oraz w czytelniku. |
| **RF-07** | Strona startowa „Polecane z kosmosu” | Widok startowy prezentuje **6 kuratorowanych polskich artykułów** (Mars/Perseverance, James Webb, Apollo 11, Mgławica Carina, Pierścienie Saturna, ISS) oraz **6 tematów** szybkiego wyszukiwania (`Mars`, `Apollo 11`, `Hubble`, `James Webb`, `Saturn`, `Mgławice`). |
| **RF-08** | Kosmiczny interfejs redakcyjny v2 | Minimalistyczny design oparty o makietę Figma v2 — ciemne tło gwiezdno-mgławicowe, karty fotograficzne `16:9` bez zbędnych technicznych metadanych oraz czytelny modal artykułu. |

---

## 3. Wymagania pozafunkcjonalne

- **Architektura:** ścisły rozdział warstw **MVC (Model–View–Controller)** oraz wzorzec **Singleton** (wspólne usługi, konfiguracja, połączenie DB i stan aplikacji), z zachowaniem zasad **DRY** oraz **SOLID**.
- **Jakość i czystość kodu:** brak martwego kodu, 100% zgodności z linterami (`black`, `flake8`, `ESLint`, `TypeScript strict`), kod i identyfikatory w języku angielskim, interfejs użytkownika w języku polskim.
- **Testowalność:** pokrycie testami jednostkowymi, integracyjnymi, E2E (Playwright w trybie headed) oraz **testami mutacyjnymi na poziomie 100% (0 przeżytych mutantów)** dla backendu i frontendu.
- **Bezpieczeństwo danych:** walidacja wszystkich żądań za pomocą **Pydantic v2**, zapytania parametryzowane **SQLAlchemy 2 ORM** (ochrona przed SQL Injection), kontrolowana polityka **CORS** oraz obsługa błędów HTTP (404, 422, 502).
- **Responsywność i wydajność:** układ responsywny (`mobile` / `tablet` / `desktop`), animowane szkielety ładowania (`.cosmic-shimmer`) podczas strumieniowania obrazów, zoptymalizowany build produkcyjny Next.js Turbopack.

---

## 4. Stos technologiczny i narzędzia projektowe

### Warstwa aplikacji
| Obszar | Technologia / Biblioteka | Wersja |
| :--- | :--- | :--- |
| **Backend** | Python, FastAPI, Uvicorn, Pydantic v2, httpx | FastAPI `>=0.115`, SQLAlchemy `>=2.0.36`, httpx `>=0.28` |
| **Baza danych** | SQLite (ORM: SQLAlchemy 2.0 Declarative) | SQLite 3 (plik `Backend/sciencenet.db`) |
| **Frontend** | Next.js (App Router, Turbopack), React, TypeScript | Next.js `16.5.1`, React `19.3.1`, TypeScript `5` |
| **Stylizacja** | Tailwind CSS v4 (`@tailwindcss/turbopack`), Google Fonts (`Space Grotesk`, `Inter`) | Tailwind CSS `4.3.3` |
| **API zewnętrzne** | NASA Image and Video Library API (`images-api.nasa.gov/search`), Google Translate GTX API | Darmowe / bez klucza |

### Testy i kontrola jakości
| Warstwa | Narzędzia |
| :--- | :--- |
| **Backend** | `pytest`, `black`, `flake8`, własny runner testów mutacyjnych AST (`e2e/scripts/run_backend_mutation_tests.py`) |
| **Frontend** | `Vitest 5.1.2`, `@testing-library/react 16.3.3`, `ESLint 10`, `Stryker Mutator 10.1.1` |
| **End-to-End** | `Playwright` (tryb headed — systemowy Google Chrome), TypeScript `tsc --noEmit` |

### Narzędzia projektowe i analityczne
- **Jira** — tablica Kanban projektu `SCI` (`SCI-1`–`SCI-16`)
- **Bizagi Modeler (BPMN 2.0)** — [docs/sciencenet-bpmn.bpmn](sciencenet-bpmn.bpmn)
- **Draw.io** — diagram architektury systemu i ERD: [docs/sciencenet-architektura-erd.drawio](sciencenet-architektura-erd.drawio)
- **Miro** — makieta wstępna wireframe: [docs/sciencenet-wireframe.svg](sciencenet-wireframe.svg)
- **Figma** — finalny projekt UI v2 (*Cosmic Editorial Portal*): `nlMq8ZVE76hQaC6RlxwGvt`
- **GIT / GitHub & VS Code** — wersjonowanie kodu z historią commitów w języku polskim

---

## 5. Architektura systemu (MVC + Singleton)

### Diagram komponentów i przepływu danych

```mermaid
flowchart TD
    User["Użytkownik (Przeglądarka SPA)"]
    Next["Frontend: Next.js 16.5.1 (MVC + Singleton Store)"]
    FastAPI["Backend: FastAPI (MVC + Singleton Services)"]
    DB[("SQLite: sciencenet.db")]
    NASA["NASA Image and Video Library API"]
    Translate["Google Translate API (PL)"]

    User <-->|"SPA / NDJSON / Chunked Image Stream"| Next
    Next <-->|"HTTP REST & Streaming (/api/*)"| FastAPI
    FastAPI <-->|"SQLAlchemy 2 ORM"| DB
    FastAPI -->|"Fallback przy braku wyników w DB"| NASA
    FastAPI -->|"POST /api/items/{id}/translate"| Translate
```

### Sekwencja wyszukiwania Cache-Aside i strumieniowania obrazów

```mermaid
sequenceDiagram
    participant U as Przeglądarka (Next.js)
    participant API as FastAPI (/api/search/stream)
    participant DB as SQLite (sciencenet.db)
    participant NASA as NASA Images API

    U->>API: GET /api/search/stream?q=Mars
    API->>DB: Szukaj po query_tag / title / description
    alt Wyniki istnieją w bazie
        DB-->>API: Lista ScienceItem (source="database")
    else Brak wyników w bazie (np. pierwsze zapytanie)
        API->>NASA: GET /search?q=Mars&media_type=image
        NASA-->>API: Kolekcja zasobów NASA
        API->>DB: Zapis SearchQuery + ScienceItem (deduplikacja po nasa_id)
        DB-->>API: Zapisane rekordy (source="nasa_api")
    end
    API-->>U: NDJSON chunk 1: {"type":"meta","source":"...","total":N}
    loop Dla każdego artykułu osobno
        API-->>U: NDJSON chunk: {"type":"item","item":{...}}
        U->>API: GET /api/images/stream/{item_id} (asynchronicznie, lazy)
        API-->>U: Strumień bajtów obrazu (StreamingResponse)
    end
    API-->>U: NDJSON chunk końcowy: {"type":"done"}
```

### Podział modułów (MVC + Singleton)

#### Backend (`Backend/app/`)
- **Singleton & Infrastruktura:**
  - `singleton.py` — metaklasa `SingletonMeta` (bezpieczna wątkowo z `threading.RLock`)
  - `config.py` — `Settings` *(Singleton)*
  - `database.py` — `DatabaseManager` *(Singleton)* + generator sesji `get_db()`
- **Model (`app/models/`):**
  - `orm.py` — modele ORM `SearchQuery`, `ScienceItem`
  - `schemas.py` — kontrakty Pydantic (`ScienceItemCreate`, `ScienceItemUpdate`, `ScienceItemResponse`, `SearchResponse`)
- **Serwisy (`app/services/`):**
  - `nasa_client.py` — `NasaClient` *(Singleton)* do odpytywania NASA API i strumieniowania bajtów obrazów
  - `search_service.py` — `SearchService` *(Singleton)* realizujący logikę Cache-Aside (DB → NASA API)
  - `translation_service.py` — `TranslationService` *(Singleton)* obsługujący tłumaczenia EN → PL
- **Kontrolery (`app/controllers/`):**
  - `item_controller.py` — `ItemController` *(Singleton)* (CRUD + tłumaczenie z unieważnianiem cache)
  - `search_controller.py` — `SearchController` *(Singleton)* (wyszukiwanie JSON, NDJSON stream, proxy obrazów)
- **Widoki / Routery HTTP (`app/views/`):**
  - `health_view.py`, `item_view.py`, `search_view.py`

#### Frontend (`Frontend/science-net/src/`)
- **Model (`src/models/`):**
  - `scienceItem.ts` — typy domenowe i helpery (`ScienceItem`, `SearchSource`, `ScienceItemPayload`)
  - `suggestedArticles.ts` — `TOPIC_PILLS` (6 tematów) oraz `SUGGESTED_ARTICLES` (6 kuratorowanych artykułów)
- **Serwisy (`src/services/`):**
  - `appConfig.ts` — `AppConfig` *(Singleton)* (konfiguracja URL API)
  - `apiClient.ts` — `ApiClient` *(Singleton)* (CRUD, NDJSON reader, `/translate`, URL proxy obrazów)
- **Kontroler (`src/controllers/`):**
  - `scienceNetStore.ts` — `ScienceNetStore` *(Singleton)* (reaktywny stan SPA, widok polecanych, strumień wyników, modale)
  - `useScienceNetController.ts` — hook React (`useSyncExternalStore`) łączący widoki z kontrolerem
- **Widoki (`src/views/`):**
  - `ScienceNetApp.tsx`, `HeaderNav.tsx`, `SearchBar.tsx`, `SuggestedArticlesSection.tsx`, `StreamStatusBar.tsx`, `LazyItemGrid.tsx`, `ItemCard.tsx`, `AsyncCardImage.tsx`, `ItemDetailModal.tsx`, `ItemFormModal.tsx`, `ConfirmDeleteModal.tsx`

---

## 6. Model bazy danych (ERD)

```mermaid
erDiagram
    search_queries ||--o{ science_items : "groups (SET NULL)"
    search_queries {
        INTEGER id PK
        VARCHAR(150) query_text UK
        INTEGER results_count
        DATETIME fetched_at
        VARCHAR(20) origin
    }
    science_items {
        INTEGER id PK
        INTEGER search_query_id FK
        VARCHAR(100) nasa_id UK
        VARCHAR(255) title
        TEXT description
        VARCHAR(255) title_pl
        TEXT description_pl
        VARCHAR(500) image_url
        VARCHAR(150) query_tag
        VARCHAR(50) date_created
        VARCHAR(20) source
        DATETIME created_at
        DATETIME updated_at
    }
```

### Szczegóły tabel (`Backend/app/models/orm.py`)
1. **`search_queries`** — rejestr wykonanych zapytań wyszukiwania (`query_text` unikalne, `results_count`, `fetched_at`, `origin`).
2. **`science_items`** — główna tabela artykułów i zasobów naukowych:
   - Relacja `search_query_id` → `search_queries.id` (`ON DELETE SET NULL`).
   - `nasa_id` (unikalny klucz zewnętrzny z NASA, `NULL` dla wpisów ręcznych).
   - `title`, `description` (treść oryginalna) oraz `title_pl`, `description_pl` (cache tłumaczenia PL, zerowany przy zmianie oryginału).
   - `image_url`, `query_tag` (indeksowany), `date_created`, `source` (`"nasa_api"` lub `"manual"`), `created_at`, `updated_at`.

---

## 7. Specyfikacja API REST i strumieniowania

Dokumentacja interaktywna OpenAPI / Swagger UI dostępna jest pod adresem `http://127.0.0.1:8000/docs`.

| Metoda | Ścieżka | Status | Opis |
| :--- | :--- | :---: | :--- |
| `GET` | `/api/health` | `200` | Sprawdzenie stanu usługi (`{"status": "ok"}`). |
| `GET` | `/api/items` | `200` | Lista zasobów z paginacją i filtrowaniem (`skip`, `limit`, `q`, `source`). |
| `POST` | `/api/items` | `201` | Utworzenie nowego własnego artykułu w bazie danych (`source = "manual"`). |
| `GET` | `/api/items/{item_id}` | `200` | Pobranie szczegółów pojedynczego artykułu po ID (`404` jeśli brak). |
| `PUT` | `/api/items/{item_id}` | `200` | Aktualizacja artykułu (automatyczne unieważnienie `title_pl` / `description_pl`). |
| `PATCH` | `/api/items/{item_id}` | `200` | Częściowa aktualizacja pól artykułu (z unieważnieniem cache tłumaczenia). |
| `DELETE` | `/api/items/{item_id}` | `204` | Trwałe usunięcie artykułu z bazy danych. |
| `POST` | `/api/items/{item_id}/translate` | `200` | Tłumaczenie tytułu i opisu na język polski z zapisem w bazie (kolejne wywołanie zwraca cache z DB). |
| `GET` | `/api/search` | `200` | Wyszukiwanie JSON Cache-Aside (`q`, `limit`) zwracające źródło (`database` / `nasa_api`) i listę wyników. |
| `GET` | `/api/search/stream` | `200` | Strumieniowe wyszukiwanie NDJSON (`application/x-ndjson`): ramki `meta`, pojedyncze `item`, końcowa `done`. |
| `GET` | `/api/images/stream/{item_id}` | `200` | Asynchroniczne proxy strumieniujące obraz w porcjach bajtów (`aiter_bytes()`). |

---

## 8. Projekt interfejsu użytkownika (Figma v2 — Cosmic Editorial Portal)

Projekt wizualny powstał w Figmie na stronie `v2 — Cosmic Editorial Portal` w pliku `ScienceNet — UI Design` (`https://www.figma.com/design/nlMq8ZVE76hQaC6RlxwGvt`):
- **Estetyka kosmiczna:** głębokie tło obsydianowe (`#050816`) z subtelną mgławicą, polem gwiazd i łukami orbitalnymi (`.cosmic-orbit-backdrop`), typografia **`Space Grotesk`** (nagłówki) + **`Inter`** (treść).
- **Minimalistyczny nagłówek:** orbitalny emblemat `ScienceNet` (kliknięcie wraca do widoku startowego bez przeładowania) oraz przycisk `+ Dodaj wpis`.
- **Ekran startowy „Kosmos w obiektywie NASA”:** pływająca wyszukiwarka pill, 6 tematów szybkiego wyboru oraz asymetryczna siatka **Polecane z kosmosu** z 6 polskimi artykułami i lokalnymi grafikami SVG w `Frontend/science-net/public/cosmic/`:
  - `orbital-emblem.svg`, `artwork-mars.svg`, `artwork-jwst.svg`, `artwork-apollo.svg`, `artwork-carina.svg`, `artwork-saturn.svg`, `artwork-iss.svg`.
- **Karty artykułów i czytelnik:** fotografie w proporcji `16:9`, pływający badge `PL` widoczny wyłącznie po przetłumaczeniu, pojedynczy wiersz przycisków (`Czytaj`, `PL`, `Edytuj`, `Usuń`), brak zbędnych pól technicznych, pełnoekranowy modal czytelnika w stylu magazynu naukowego.

---

## 9. Konfiguracja i uruchomienie lokalne

### Zmienne środowiskowe (`Backend/app/config.py`)
| Zmienna | Domyślna wartość | Opis |
| :--- | :--- | :--- |
| `DATABASE_URL` | `sqlite:///./sciencenet.db` | Adres połączenia SQLAlchemy |
| `CORS_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Dozwolone źródła CORS |
| `NASA_IMAGES_API_URL` | `https://images-api.nasa.gov/search` | Endpoint NASA Image and Video Library |
| `NASA_API_TIMEOUT` | `15.0` | Timeout żądań HTTP do NASA (sekundy) |
| `STREAM_ITEM_DELAY_MS` | `0` | Opcjonalne opóźnienie między ramkami NDJSON (ms) |
| `TRANSLATE_API_URL` | `https://translate.googleapis.com/translate_a/single` | Endpoint API tłumaczeń EN → PL |
| `NEXT_PUBLIC_API_BASE_URL` | `http://127.0.0.1:8000` | Adres backendu po stronie Frontendu |

### Uruchomienie (Windows PowerShell)
```powershell
# 1. Backend (FastAPI — http://127.0.0.1:8000)
Set-Location Backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000

# 2. Frontend (Next.js — http://localhost:3000)
Set-Location Frontend\science-net
npm run build
npm run start
```

---

## 10. Strategia testowania i wyniki weryfikacji jakości

| Warstwa | Zestaw testów / Bramka | Wynik | Szczegóły |
| :--- | :--- | :---: | :--- |
| **Backend** | `pytest -v` (unit + integracja API) | **52/52 PASS** | CRUD, Cache-Aside, streaming NDJSON/obrazów, tłumaczenia PL, Singleton `RLock` |
| **Backend** | `black --check` + `flake8` | **0 błędów** | Pełna zgodność ze standardem formatowania i lintingu |
| **Backend** | Testy mutacyjne AST (Python) | **100,00%** | 0 przeżytych mutantów (260/260 bazowe + 177/177 moduły tłumaczeń) |
| **Frontend** | `Vitest` (unit + integracja SPA) | **59/59 PASS** | 9 plików testowych (`models`, `services`, `controllers`, `views`) |
| **Frontend** | `ESLint` + `next build` | **PASS (0/0)** | 0 błędów, 0 ostrzeżeń, pomyślny build produkcyjny Turbopack |
| **Frontend** | **Stryker Mutator** | **100,00%** | **905 mutantów** w 17 plikach (**897 zabitych, 3 timeout, 0 przeżyło**) |
| **E2E** | **Playwright (headed Chrome)** | **6/6 PASS** | `24.1s`, `tsc --noEmit` 0 błędów (NASA API → DB → PL → CRUD → SPA/Lazy → Polecane) |

---

## 11. Plan prac i realizacja w Jirze (`SCI`)

Wszystkie **4 Epiki** oraz **12 Zadań** w projekcie Kanban `SCI` zostały zrealizowane i oznaczone statusem **Gotowe**:

| Klucz | Typ | Podsumowanie | Status |
| :--- | :--- | :--- | :---: |
| `SCI-1` | Epik | Epik 1: Analiza, projektowanie i setup środowiska (1,5h) | Gotowe |
| `SCI-2` | Epik | Epik 2: Backend – FastAPI, Baza Danych i NASA API (4h) | Gotowe |
| `SCI-3` | Epik | Epik 3: Frontend – Next.js (SPA), CRUD i optymalizacja mediów (3,5h) | Gotowe |
| `SCI-4` | Epik | Epik 4: Integracja, testy końcowe i dokumentacja (1h) | Gotowe |
| `SCI-5` | Zadanie | Analiza, diagramy Draw.io, Miro, tablica zadań [0,75h] | Gotowe |
| `SCI-6` | Zadanie | Konfiguracja GIT, VS Code i szkieletu projektu (FastAPI + Next.js) [0,75h] | Gotowe |
| `SCI-7` | Zadanie | Model bazy danych i pełny CRUD w FastAPI [1,5h] | Gotowe |
| `SCI-8` | Zadanie | Integracja z NASA API i logika wyszukiwania (DB → NASA API) [1,5h] | Gotowe |
| `SCI-9` | Zadanie | Asynchroniczne strumieniowanie zdjęć w FastAPI [1h] | Gotowe |
| `SCI-10` | Zadanie | Architektura SPA w Next.js, layout ScienceNet i wyszukiwarka [1h] | Gotowe |
| `SCI-11` | Zadanie | Interfejs pełnego CRUD po stronie frontendu [1,25h] | Gotowe |
| `SCI-12` | Zadanie | Strumieniowy odbiór zdjęć (pojedynczo, async) i Lazy Loading [1,25h] | Gotowe |
| `SCI-13` | Zadanie | Testy E2E wymagań, weryfikacja DevTools, README i finalizacja GIT [1h] | Gotowe |
| `SCI-14` | Zadanie | Tłumaczenie artykułów NASA na język polski (endpoint `/translate` i cache w bazie) | Gotowe |
| `SCI-15` | Zadanie | Nowy kosmiczny interfejs redakcyjny v2 (Figma), Polecane z kosmosu i przełącznik PL | Gotowe |
| `SCI-16` | Zadanie | Rozszerzenie testów E2E Playwright (6 scenariuszy headed) i finalny push na GitHub | Gotowe |

---

## 12. Struktura katalogów repozytorium

```text
ScienceNet/
├── README.md                              # Instrukcja szybkiego startu i testów
├── Backend/
│   ├── requirements.txt                   # Zależności Python (FastAPI, SQLAlchemy, httpx)
│   ├── app/                               # Kod backendu (MVC + Singleton)
│   │   ├── main.py, config.py, database.py, singleton.py
│   │   ├── models/                        # orm.py, schemas.py
│   │   ├── services/                      # nasa_client.py, search_service.py, translation_service.py
│   │   ├── controllers/                   # item_controller.py, search_controller.py
│   │   └── views/                         # health_view.py, item_view.py, search_view.py
│   └── tests/                             # 52 testy pytest
├── Frontend/science-net/
│   ├── app/                               # layout.tsx, page.tsx, globals.css (Next.js App Router)
│   ├── public/cosmic/                     # 7 kosmicznych grafik SVG z projektu Figma v2
│   └── src/                               # Kod frontendu (MVC + Singleton)
│       ├── models/                        # scienceItem.ts, suggestedArticles.ts
│       ├── services/                      # appConfig.ts, apiClient.ts
│       ├── controllers/                   # scienceNetStore.ts, useScienceNetController.ts
│       ├── views/                         # 11 komponentów UI (Cosmic Editorial v2)
│       └── __tests__/                     # 59 testów Vitest (Stryker 100%)
├── e2e/
│   ├── playwright.config.ts               # Konfiguracja Playwright (chromium-headed)
│   ├── helpers/                           # testConfig.ts, scienceNetPage.ts
│   ├── tests/sciencenet.spec.ts           # 6 scenariuszy E2E
│   └── scripts/run_backend_mutation_tests.py
└── docs/
    ├── SPECYFIKACJA_PROJEKTU.md           # Niniejsza specyfikacja projektu
    ├── sciencenet-bpmn.bpmn               # Diagram BPMN (Bizagi Modeler)
    ├── sciencenet-architektura-erd.drawio # Architektura i ERD (Draw.io)
    └── sciencenet-wireframe.svg           # Makieta wstępna (Miro)
```
