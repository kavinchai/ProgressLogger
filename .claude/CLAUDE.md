# Project Instructions

## Codebase Map

Use this to navigate straight to the relevant file instead of searching the whole tree. Paths are stable; line numbers are not — open the file to confirm specifics.

**Top level**
- `frontend/` — React + Vite SPA (Vitest tests)
- `backend/` — Spring Boot REST API, Gradle (JUnit tests)
- `e2e-tests/` — Playwright + TestNG, page-object pattern (Gradle)
- `mcp-server/` — Node MCP server exposing the app's data as tools (`server.js`)
- `docker-compose.yml`, `.github/workflows/` — deploy, DB backup, scheduled calendar jobs

**Frontend** (`frontend/src/`)
- `pages/` — one component per route (Today, History, Progress, Settings, Community, Login, ForgotPassword, Strength, Achievements, SharedCalendar, SplashPage, PrivacyPolicy, ClaudeSetup). Routing in `App.jsx`.
- `components/` — shared UI. Modals build on `Modal.jsx` (focus-trap + Esc + scroll-lock; `form` prop gives a Cancel · title · Save sheet with `SheetField` rows; in the iPhone app `native/sheetKeyboard` + `MainViewController.swift` hold the page still and lift only the sheet for the keyboard). Notables: `WorkoutBuilderModal` (closing keeps unsaved sets on the phone, `utils/workoutDraft`; Today offers to continue; tapping a template loads its exercises, and an exercise's ✕ deletes it with Undo), `TemplatesSheet` (create, edit, reorder and delete workout templates; opened from the workout sheet, from Edit by a day's template buttons, or from the workout's ••• menu), `TypoCheck` ("Did you mean" for weights, rules in `utils/typo`), `GoalsSetup` (new accounts' goals card), `ErrorBoundary` ("Something Went Wrong": around the pages in `App.jsx`, around the whole app in `main.jsx`; reports through `utils/crashReport`, which never sends text that could quote user data), `EditExerciseModal`, `WeightModal`, `StepsModal`, `SwipeRow` (tap to edit, swipe or long-press to delete) + `MoreMenu` (••• actions) with `hooks/useDeleteWithUndo` (delete now, Undo bar; `useUndoBar` for deletes inside a sheet that aren't saved yet), `StatusRow`/`AddRow` (check-mark log rows; `.status-rows` list + `.status-add-chip`), `ExerciseRow` (exercise name, weight and a pill per set), `MealCards` (Breakfast/Lunch/Dinner + extra meal rows that open `MealSheet`), `DayDetail` (one day's weight, steps, workout and meals — Today and History's day sheet both render it; with no workout yet, a swipeable row of template buttons starts one). `components/settings/` holds the Settings groups and forms, built on the `ios/Ios` `ListGroup`/`ListRow`.
- `hooks/` — data hooks (`useWorkouts`, `useNutrition`, `useWeightLog`, `useSteps`, `usePRs`, `useUserProfile`, `useWorkoutTemplates`), all fetching through `useFetch.js` (returns `{ data, loading, error, refetch }`; one shared in-memory cache per endpoint, shown instantly then revalidated, cleared on logout; also saved per user via `utils/offlineCache` so the app opens offline). Also `useDayActions` (Today's mutations), `useTheme` (cross-fades on switch), `useToday`, `useWeightUnit`, `useSwipe` (page swipes), `useEdgeSwipeBack` (iOS swipe back, wired into `PageHeader`).
- `store/` — Zustand stores: `authStore`, `unitStore`, `networkStore` (`offline`, set by the axios interceptor and online/offline events; drives `OfflineBanner`), `outboxStore` (saves waiting to upload, kept per user on the phone), `widgetTapStore` (the sheet a tapped iPhone widget asked for; `native/widget.js` → `App.jsx` → Today opens it).
- `api/index.js` — axios instance (`baseURL` `/api`, cookies, auto-logout on 401, offline tracking). Save errors go through `utils/errors.errorMessage` (offline wording, server message, fallback). Offline logging: `api/offline.js` (axios adapter) queues weight, steps, meal and workout saves that can't reach the server, `utils/pendingChanges` applies them to the data on screen, and `api/sync.js` uploads them in order. A 503 (the server can't reach its database, see `GlobalExceptionHandler`) queues saves the same way. A new endpoint for a day's data needs an entry in `pendingChanges`.
- `utils/` — pure helpers: `storage` (localStorage that never throws), `date`, `stats`, `history` (History page summaries/trends), `workout`, `constants`, `achievements` (badges and weight milestones, worked out from loaded data). Motion: `spring` (Apple springs → CSS `--spring-*` tokens and `linear()` curves), `press` (press-in on every control via `data-pressed`, installed in `main.jsx`).
- Achievements: `components/achievements/` (medal, milestone drawing, Progress card), milestones in `config/volumeMilestones.json`, drawings in `public/achievements/` (one swappable SVG per milestone).
- `styles/` — `variables.css` (design tokens) + `global.css` (buttons, section-box, notice, responsive).
- `test/` — Vitest + React Testing Library, mirrors the source tree.

**Backend** (`backend/src/main/java/com/kavin/fitness/`)
- `controller/` — REST endpoints, one per domain (Auth, Workout, WorkoutTemplate, Nutrition, Step, Weight, Progress, Leaderboard, SharedCalendar, Import, Undo). `GlobalExceptionHandler`, `UserResolver` shared.
- `service/` — business logic mirroring controllers; `UndoService` + `DeletionJournalService`/`PurgeJob` back the delete-undo feature. `WorkoutTemplateService` keeps each user's templates as one JSON list and starts them off with Push, Pull and Legs. `CrashReportService` emails each new app crash once per version.
- `repository/` — Spring Data JPA repos, one per entity.
- `model/` — JPA entities (User, WorkoutSession, ExerciseSet, NutritionLog, Meal, StepLog, WeightLog, DeletionJournalEntry).
- `dto/` — request/response DTOs (+ `dto/snapshot/` for undo snapshots).
- `security/` — JWT auth (`JwtFilter`, `JwtUtil`, `CookieUtil`, `SecurityConfig`).

**E2E** (`e2e-tests/src/test/java/com/kavin/fitness/e2e/`)
- `pages/` — page objects (selectors + actions), one per screen/modal.
- `tests/` — TestNG assertion classes, one per flow.
- `support/` — `BaseTest`, `Browsers`, `TestApiClient` (seeds data via the API).

## Think Before Coding

Don't assume. Don't hide confusion. Surface tradeoffs.

Before implementing:

- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them — don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

## Simplicity First

Minimum code that solves the problem. Nothing speculative.

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

## Surgical Changes

Touch only what you must. Clean up only your own mess.

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it — don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

## Test-Driven Development

When implementing a new feature or behavior change:

1. **Write tests first** — Before writing implementation code, create tests that describe the expected behavior. Tests should fail initially (red phase).
2. **Implement the feature** — Write the minimum code needed to make the new tests pass (green phase).
3. **Verify all tests pass** — Run the full test suite. The feature is NOT complete until all tests pass.
   - Frontend: `cd frontend && npx vitest run`
   - Backend:  `cd backend && gradle test`
   - E2E:      `cd e2e-tests && gradle test` (requires frontend dev server + backend running)
4. **Do not break existing tests** — If a new feature changes behavior that existing tests cover, do NOT silently modify those tests. Instead, ask the user for confirmation before updating any pre-existing test. Explain what changed and why the old test expectation is no longer valid.
5. **Review existing tests across all three layers on every change** — Whenever code is modified (feature, fix, refactor, rename, or UI tweak), audit the existing frontend, backend, AND e2e tests for updates they may need, then run all three suites (per item 3). This is about keeping existing tests correct, not about adding a test in every layer. Delegate this to the `test-reviewer` agent, which owns the detailed guidance — cross-layer impact, selectors/labels that *pass by coincidence*, `waitFor` visibility checks, and duplicate tests — along with its reporting rules.
6. **Use as much existing code as possible** — Look through the project for all existing code and try to reuse as much as possible before generating new code.

### Test expectations

Test each behaviour once, in the lowest layer that can catch the bug. This follows the test pyramid and the "testing trophy": most tests are fast component and service tests, and e2e stays a thin layer for critical journeys.

- **Frontend** (`frontend/src/test/`, Vitest + React Testing Library) — the default for UI behaviour. Every new user-facing feature gets at least one interaction test here (open modal → fill form → submit → verify the API call and what's shown).
- **Backend** (`backend/src/test/java/`, JUnit + Spring Boot Test) — service unit tests for logic; integration (`*FlowIT`) tests for API contracts, auth, permissions and data that crosses users.
- **E2E** (`e2e-tests/src/test/java/com/kavin/fitness/e2e/`, Playwright + TestNG, page objects in `pages/`, assertions in `tests/`) — only for:
  - critical journeys: sign in/up/out, logging data and seeing it after a reload, delete + Undo, sharing/privacy between two accounts, offline;
  - things jsdom can't check: real layout and sizing, cookies and sessions, real routing and redirects.
  Extend an existing e2e class before adding a new one. A new feature doesn't need an e2e test unless it fits one of these. Keep e2e to roughly 10% of all tests.
- Unit tests for utility functions when non-trivial logic is added.

**Don't write tests that:**
- only check that static text, a heading or a label renders (another test that uses the element already covers it);
- repeat a test in another layer or the same file — extend the existing test instead;
- check that a removed feature stays removed;
- re-test a shared helper's behaviour (e.g. `utils/errors` fallback wording) from every screen that uses it;
- assert CSS classes, animations or other implementation details instead of what the user sees or what gets saved.

### E2E page objects

When writing or reviewing e2e tests, use Playwright's `Locator.waitFor()` (not `count() > 0`) for visibility checks on async- or transition-dependent elements. See the `test-reviewer` agent for the full rationale and the `HistoryPage.awaitVisible` helper.

## Build tools

- This project uses **Gradle** (`build.gradle.kts`), not Maven. Never invoke `mvn` — always `gradle` or `./gradlew`.

## After Every Code Change

At the end of every response where code was modified, append a single-line suggested commit message summarizing what was changed. Format:

```
`<one-line commit message>`
```

## Misc

When my context-window usage crosses 89%, tell me before continuing so I can decide whether to `/clear` or compact.
