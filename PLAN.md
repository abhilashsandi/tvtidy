# TVTidy: plan

## Architecture

```
Browser ── Next.js 16 (server components + server actions) ── fetch ──> Fastify service (127.0.0.1:4000)
                                                                        │
                                       ┌────────────────────────────────┼──────────────────────────┐
                                       │                                │                          │
                                 lib/adb (adb CLI via execFile)   lib/explain (Claude or table)   lib/store (files)
                                       │                                                           │
                                     TV over network ADB                                .data/backups/*.json
                                                                                        .data/undo-log.jsonl
```

The UI never talks to adb. Server actions call the Fastify service, which owns the device, the safety rules and the log. That keeps every check in one place and lets the service be scripted with curl.

## ADB layer

- `AdbRunner` is one function: `(args) => stdout`. The real one is `execFile('adb', args)` with a 20 s timeout. The mock answers the same commands in the same output format, so parsing is tested too.
- `adb(run)` wraps the six commands TVTidy needs: `devices -l`, `connect`, `getprop`, `pm list packages [-s|-d]`, `pm disable-user --user 0`, `pm enable`.
- `adb shell` passes its arguments to the TV's shell, so `execFile` alone is not enough. Serials, hosts and package names are checked against strict patterns (`^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z0-9_]+)+$` for packages) before any command is built.
- Every change is checked afterwards with `pm list packages -d`.

## Data model

| File | Shape | Written |
| --- | --- | --- |
| `backups/<bk_id>.json` | `{id, at, serial, device{manufacturer, model, android}, packages[{name, system, enabled}]}` | before the first change of each disable batch |
| `undo-log.jsonl` | one `{id, batch, at, serial, package, action, ok, error, backup, undoOf}` per attempted change | after each batch, append-only |

Plain files, not a database: the owner can read them, copy them off and restore by hand with `adb shell pm enable`. A half-written last line is skipped on read. Explanations are cached in memory per TV.

## Safety rules

1. Rating = most careful of (TVTidy's rule, the explanation, the default of caution for unexplained system packages). A model can make a package stricter, never looser.
2. Keep: an exact list plus prefixes (`com.android.providers.`, input methods, network stack) and system packages whose names contain launcher, setupwizard, inputmethod or keyboard.
3. Caution: voice search, casting, ambient mode and recommendations, with the feature named.
4. The service refuses keep packages and needs `confirmCaution` for caution ones. The UI also makes keep rows unselectable and puts a checkbox in the dialog, but the service does not rely on that.
5. Disable only, for user 0. Turning things back on is always allowed. Undo never disables a protected package, and restoring a backup never disables anything.
6. At most 50 packages per batch, one adb call at a time.
7. The API binds to 127.0.0.1. Anyone who can reach it can turn apps off on every connected TV.

## Explanations

- `ExplanationSchema` (Zod) passed to `client.beta.messages.parse` with `betaZodOutputFormat`, so replies always parse. Effort low; a refusal or empty parse throws.
- The package list goes in a `<packages>` block and the system prompt says it is data. Results are grounded: invented packages and duplicates dropped, skipped ones filled as caution, text trimmed.
- Batches of 40 keep each reply small. With no key, a table of about 25 known TV packages, and a cautious default for the rest.

## Library choices

| Need | Choice | Why |
| --- | --- | --- |
| UI | Next.js 16, React 19 `useActionState` and `useTransition` | server actions keep the service URL off the client |
| Table | TanStack Table v9 with row sorting and row selection | per-row `enableRowSelection` makes keep rows unselectable |
| Dialogs | Radix `AlertDialog` and `ToggleGroup` | accessible confirm flow with focus handling |
| Service | Fastify 5 | small, fast `inject()` tests |
| Validation | Zod 4 | request bodies and the model's output schema |
| Model | Claude Opus 5.5 with structured outputs | explanations parse every time |
| Tests | Vitest with the mock adb | no TV needed in CI |

## Testing

Unit tests for parsing, the command layer and its input checks, safety rules, grounding and batching, operations (backup first, keep refused, caution confirmed, refusals logged, undo, restore) and the file store. API tests with Fastify `inject()` against the mock. The Claude explainer is tested with a fake client.
