# TVTidy: spec

## Problem

Android and Google TVs ship with apps the owner never asked for: the maker's store, a cleaner, demo banners, a second music app, channels full of ads. Some run in the background and slow the TV down. Turning them off takes ADB and a list of package names nobody can read, and getting one wrong can leave the TV without a home screen.

## Goal

A local app that connects to a TV over ADB, lists every package with a plain explanation and a rating (safe, caution or keep), and turns off the ones the owner picks. Every change is backed up and logged, so any of it can be undone in one click.

## Users

- A TV owner who knows what an IP address is but not what `com.google.android.katniss` does.
- Someone who looks after the TVs in a household and wants to tidy several the same way.

## User stories

1. As an owner, I connect to my TV by its IP address and see it in a list of TVs.
2. As an owner, I see every installed package with the name I know it by, what it does and whether it is safe to turn off.
3. As an owner, I pick packages and turn them off, and I'm asked to confirm when one of them turns off a feature.
4. As an owner, I can never turn off something the TV needs, even by mistake.
5. As an owner, I turn a package back on, undo a whole batch, or put the TV back how it was before a change.
6. As an owner, I can read what was changed, when, and what the TV refused.

## Requirements

### Must

1. Connect over network ADB (`adb connect host[:5555]`); list connected, unauthorized and offline devices.
2. List packages with system and disabled flags (`pm list packages`, `-s`, `-d`) and device info (`getprop`).
3. Explain packages with Claude structured outputs in batches of 40: label, what it does, rating, reason. Without an API key, use a built-in table of known packages.
4. The final rating is the most careful of TVTidy's own rules and the explanation. A protected list (system UI, settings, Play services and store, launchers, keyboards, providers, package installer, WebView) is always keep. Unexplained system packages count as caution.
5. Disable with `pm disable-user --user 0`, one package at a time, and check the result with `pm list packages -d`, because `pm` can print an error and still exit 0.
6. Refuse keep packages. Require explicit confirmation for caution packages.
7. Before the first change in a batch, save the full package list as a backup file.
8. Append every attempted change, worked or refused, to an undo log with its batch, backup and the TV's error.
9. Turn packages back on (`pm enable`), undo a batch, and restore a backup (turn on everything that was on; never turn anything off).
10. Validate every serial, host and package name against a strict pattern before it reaches adb, and run adb with `execFile`, never a shell.
11. Next.js 16 UI: device picker and connect form, a sortable, filterable and searchable table with row selection (TanStack Table), a confirm dialog (Radix AlertDialog), an undo log page.
12. Runs out of the box against two mock TVs; real adb only with `TVTIDY_ADB=real`.

### Should

1. Explanations are cached per TV and only new packages are explained again.
2. The API listens on loopback only by default.

## Out of scope

- Root. Everything TVTidy does works with plain ADB debugging.
- Uninstalling. `pm uninstall --user 0` is harder to reverse and can break updates; disabling is enough.
- Installing apps, sideloading, launchers or tweaks.
- Running on the TV itself, or a cloud service. This is a local tool.
- USB ADB setup help beyond pointing at the TV's settings.

## Acceptance criteria

- **AC1** Given a TV at 192.168.1.51, when I connect to `192.168.1.51`, then TVTidy runs `adb connect 192.168.1.51:5555` and the TV appears in the device list.
- **AC2** Given a connected TV, when I open it, then I see every package with its system flag, on/off state and a rating.
- **AC3** Given packages with no explanation, when I press Explain, then each one gets a label, a sentence and a rating, and packages the model invented or skipped are dropped or marked caution.
- **AC4** Given an explanation that rates Play services safe, when the list is rated, then Play services is still keep and cannot be selected.
- **AC5** Given a selection with a keep package, when the disable request reaches the service, then it is refused and nothing on the TV changes.
- **AC6** Given a selection with a caution package, when I confirm without ticking "I understand", then nothing is disabled; when I tick it, they are.
- **AC7** Given any disable, when the first package changes, then a backup with every package's state already exists on disk.
- **AC8** Given a package the TV refuses to disable, when the batch runs, then that package is logged as failed with the TV's reason and the rest still go through.
- **AC9** Given a batch in the log, when I press Undo, then exactly the packages it changed successfully are changed back, and the undo is logged.
- **AC10** Given a backup, when I restore it, then every package that was on in the backup and is off now is turned on, and nothing is turned off.
- **AC11** Given a package name like `com.x; reboot`, when it is sent to any endpoint, then the request is refused and adb is never called.
- **AC12** Given adb is not installed, when real mode starts a command, then the API answers 503 saying how to install it.
