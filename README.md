# Theocracy web port

An unofficial browser port of the strategy game **Theocracy** (Philos Laboratories / Ubi Soft, 2000). It runs the game's Prophecy
mode: you manage your provinces on a strategic map, and build and fight inside them in real time.

**Play it at <https://theocracy.tihonove.dev>.** You need your own copy of the game: neither the site nor this repository includes
the game files.

## How to play

1. Open the site in a desktop browser. This is the start page, where you manage your game files, saves and settings. You need a
   mouse and a keyboard, so phones and tablets won't work.
2. Add your copy of the game in any of these forms:
   - **the game folder**: the installed game, with `data/` inside;
   - **a zip archive** of that folder;
   - **a disc image**: `.iso`, `.mdf` + `.mds` or `.bin` + `.cue`.
3. Wait for the import to finish, then press **Play**.

Your files are checked and stored in your browser, and are never uploaded. You only need to add them once in each browser, unless its
storage is cleared.

**Which copies work.** The port has been tested with an image of the second of the game's two original CDs (the one with `setup.exe`)
and, more briefly, with the [Steam release](https://store.steampowered.com/app/4834790/): import, the start of a Prophecy game, saving
and loading, in Chromium. For the Steam release, choose its installation folder. The first CD and the GOG release have not been tested.
An `.iso` image holds no CD audio tracks, so it brings no music. The port always uses the game's English text, and the site itself is in English only.

**Which browsers work.** The port has been tested most thoroughly in Chromium. In Firefox, only the pages and file selection have been
checked, not a full game, and it has not been tried in Safari itself.

## What works

- Prophecy, with its twelve missions, the Spanish invasion, victory and defeat.
- The tutorials: seven subtitled movies.
- Loading and saving, using the original `.tsg` save format. You can download your saves from the start page and add `.tsg` files to it.
- Intro, Help and Credits.
- Sound, music and movies. Prophecy runs without the music and movies if your copy doesn't include them, but the tutorials are movies
  and can't play without them. Your browser converts the movies after the import; if it cannot encode video, no movies will play.

Chronicles (the campaign), separate scenarios and multiplayer are **not** included, and there are no plans to add them. Their menu items
do nothing, and are greyed out in web mode.

## Web mode and classic mode

You can choose the mode on the start page, under “Display & controls”.

- **Web mode** is the default. The game fills the window, scrolls smoothly and can run in full screen (Alt+Enter). It also fixes some
  graphical flaws in the original and changes one diplomacy rule: an ally who is handing its provinces over to you will not declare
  war on you.
- **Classic mode** runs at 800×600 and aims to look and behave like the original.

## Cloud saves and privacy

By default, your saves stay in your browser. If you want them on your other devices too, you can sign in with Google to turn on cloud
saves. This is optional.

If you don't sign in, the site itself collects no data. There are no analytics, adverts or cookies. It is served through Cloudflare,
which, like any host, sees your IP address. The
[privacy policy](https://theocracy.tihonove.dev/privacy.html) explains what is stored and how to delete it.

Clearing the site's data in your browser also deletes the saves stored there. To keep a copy, use “Download all saves (.zip)” on the
start page.

## Reporting a problem

Please [open an issue](https://github.com/tihonove/theocracy/issues/new/choose) and fill in the bug report form. A save made just before
the problem helps a lot: download the `.tsg` file from the start page, zip it and attach it. Please don't attach any game files.

## Running it locally

You need Node.js 26, the version used in CI.

```sh
git clone https://github.com/tihonove/theocracy.git
cd theocracy/port
npm ci
npm run dev:user
```

Open <http://localhost:5173/> and add your copy of the game, just as you would on the site.

To build the site and preview the result at <http://localhost:4173/>:

```sh
npm run build:user
npx vite preview --outDir dist-user
```

`npm run check:ci` runs the type checks and the tests that don't need the game files. The full test suite, `npm run check`, needs a copy
of the game and recordings of the original, neither of which is in the repository.

## What's in the repository

| Path | Contents |
|---|---|
| `port/` | the port itself: TypeScript, built with Vite, with no runtime dependencies |
| `server/` | the cloud saves server |
| `deploy/` | Kubernetes manifests for that server |
| `stages/` | the project's working stages: research into the original, specifications, test results |
| `sprints/` | plans and progress notes |
| `re/` | a Ghidra script used to study the original |
| `docs/` | notes on the original game and how to run it |

The port's rules and numbers come from studying the original program and its data files. The results are checked against the original
Linux version of the game.

The working documents in `stages/` and `sprints/` are written in Russian, as are the notes in `docs/` and most code comments.

## Legal status

This is an unofficial fan project. It is not affiliated with the authors, publishers or rights holders of Theocracy. The game's name and
cover art belong to their respective owners.

The game files are not included in this repository or on the site. You need your own copy.

No licence has been chosen for the code in this repository. Until there is one, publishing it here does not give you permission to reuse it.
