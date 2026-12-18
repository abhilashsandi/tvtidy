# TVTidy

See what every preloaded app on your Android or Google TV does, and turn off the ones you don't want. TVTidy connects over ADB, explains each package in plain words, rates it **safe**, **caution** or **keep**, and disables only what you pick, with a backup and an undo log for every change.

![Next.js 16](https://img.shields.io/badge/Next.js-16-black) ![React 19](https://img.shields.io/badge/React-19-61dafb) ![Fastify 5](https://img.shields.io/badge/Fastify-5-202020) ![TanStack Table](https://img.shields.io/badge/TanStack-Table-ff4154) ![Radix UI](https://img.shields.io/badge/Radix-UI-161618) ![Claude API](https://img.shields.io/badge/Claude-structured%20outputs-d97757)

No root, nothing uninstalled. TVTidy uses `pm disable-user --user 0`, which hides an app for the main user and is undone with `pm enable`.

## Try it

```bash
npm install
npm run dev      # service on :4000, UI on :3000
```

Out of the box it drives two pretend TVs (a Google TV Streamer and a TCL set), so you can click through everything safely. Connect the second one by typing `192.168.1.51`.

## Use it on your TV

1. On the TV: Settings › System › About, press **Android TV OS build** seven times. Then Settings › System › Developer options › turn on **USB debugging** (network debugging on some sets).
2. Install [Android platform-tools](https://developer.android.com/tools/releases/platform-tools) so `adb` is on your PATH.
3. Start TVTidy against real adb and type the TV's IP address:

```bash
TVTIDY_ADB=real npm run dev
```

The first time, accept the debugging prompt on the TV. Add `ANTHROPIC_API_KEY` for explanations of every package; without it a built-in table covers the common ones and the rest stay cautious.

## How it decides

| Rating | Means | TVTidy |
| --- | --- | --- |
| safe | Only hides this app | Turns it off when you pick it |
| caution | The TV keeps working, but a feature goes (voice search, casting, screensaver) | Asks you to tick "I understand" first |
| keep | The system, home screen, settings, keyboard or Play services need it | Never turns it off |

The final rating is the most careful of TVTidy's own rules and Claude's explanation. Claude can make a package stricter, never looser: if it calls Play services safe, it is still keep.

## Undo

- **Turn back on** any package from the table.
- **Undo** a whole batch from the undo log.
- **Restore a backup**: before every change TVTidy saves the full package list, and restoring turns back on everything that was on, and turns nothing off.

Real mode writes backups to `.data/backups/` and the log to `.data/undo-log.jsonl`. They're plain JSON, so you can also put a package back by hand with `adb shell pm enable <package>`.

## API

The UI calls a small Fastify service. It listens on 127.0.0.1 only: anyone who can reach it can turn apps off on your TVs.

| Method | Path | |
| --- | --- | --- |
| GET | `/api/devices` | Connected TVs |
| POST | `/api/devices/connect` | `{"host": "192.168.1.50"}` |
| GET | `/api/devices/:serial/packages` | Packages with ratings |
| POST | `/api/devices/:serial/explain` | Explain packages not explained yet |
| POST | `/api/devices/:serial/disable` | `{"packages": [...], "confirmCaution": true}` |
| POST | `/api/devices/:serial/restore` | `{"packages": [...]}` |
| GET | `/api/log` | Undo log, newest first |
| POST | `/api/log/:batch/undo` | Undo a batch |
| GET / POST | `/api/backups`, `/api/backups/:id/restore` | Backups |

## Built spec-first

[SPEC.md](SPEC.md) (stories, out of scope, acceptance criteria) → [PLAN.md](PLAN.md) (architecture, ADB layer, data model, safety rules, library choices) → [TASKS.md](TASKS.md) → [REVIEW.md](REVIEW.md). Tests use a mock adb that answers in real adb's output format, so CI needs no TV.

```bash
npm test         # 29 tests
npm run typecheck
```

## License

MIT
