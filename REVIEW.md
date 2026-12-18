# TVTidy: review checklist

## Safety

- [ ] No package, serial or host reaches adb without matching its pattern; adb runs through `execFile`.
- [ ] Keep packages are refused by the service, not only hidden by the UI.
- [ ] Caution packages need `confirmCaution` in the request.
- [ ] A backup is written before the first change of every disable batch.
- [ ] Undo and backup restore never disable a protected package; restore never disables anything.
- [ ] Nothing uninstalls, and nothing needs root.
- [ ] The API binds to 127.0.0.1 by default.
- [ ] Package names sent to Claude are fenced as data; model output is grounded before use.

## Correctness (acceptance criteria)

- [ ] AC1 to AC12 in SPEC.md each have a test.
- [ ] Every attempted change, refused ones included, is in the undo log with the TV's reason.

## Code

- [ ] `npm run typecheck`, `npm test` and `npm run build` pass.
- [ ] `lib/adb`, `lib/ops` and `lib/store` take their I/O as dependencies.
- [ ] No `.data/` folder or API key is committed.
