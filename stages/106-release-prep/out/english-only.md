# Сайт только на английском (критерий 9, замечание 77)

## Опись: где была кириллица (на `70c5b683`)
Построчно — `english-only-inventory.tsv` (разряд, файл, строка, текст). Собрана механически: три сборки сайта → кириллица в выходе →
исходники по картам кода.

| Разряд | Сколько | Где |
|---|---|---|
| **а.** Тексты для игрока | 597 строк | словарь лаунчера `app/launcher/i18n.ts` (205 ключей ru + en); `play.html`; вторая половина `privacy.html`; облако `app/cloud-saves.ts`; полоса «не сохранено» `app/save-alert.ts`; экран загрузки `lab/boot.ts` (общий с лабораторией, но на сайте — экран импорта `play.html`); музыка, ролики, место, итоги импорта — `platform/*` |
| **б.** Ошибки и метки в коде | 368 строк | симуляция и ядро ≈ 150 (отказы команд, разбор `.tsg`), `view/` ≈ 20, загрузчики этапа 2 ≈ 95, распаковщики `platform/` ≈ 95. Почти все игрок не видит; видны ошибки импорта и сохранения |
| **в.** Лаборатория | 118 файлов, ≈ 1600 строк | в `build:pages` и `build:cloudflare` её **нет** (ветку `?lab` вырезает `VITE_PAGES`); в `build` и `build:user` она **входила** |
| Манифесты | по одной строке | `game-manifest.json`, `music-manifest.json` — поле `source` |
| Комментарии | 6 мест | `index.html`, `play.html`, `cloudflare/_headers`, `_redirects`, шейдер `app/present.ts` |

Как выбирался язык: `?lang=ru|en` → `localStorage` `theocracy.lang` → `navigator.languages`; переключатель RU/EN — в шапке лаунчера;
страница игры брала язык только для иконки полного экрана, остальное на ней было по-русски.
В кадр игры порт русского сам не рисует: все строки кадра — из файлов игрока.

## Что сделано
- **Один язык.** Словарь лаунчера — `app/launcher/text.ts`, 197 английских строк. Переключатель, чтение `?lang`, `navigator.languages` и
  `theocracy.lang` удалены. Старая ссылка с `?lang=ru` открывается по-английски, остальные её параметры действуют. Ключ
  `theocracy.lang` в браузере игрока остаётся лежать, его никто не читает; из `privacy.html` он убран.
- **Страница игры, импорт, музыка, ролики, облако, полоса «не сохранено»** — по-английски. Кнопка Google просит английскую надпись (`locale: 'en'`).
- **Ошибки кода** (разряд «б») переведены тоже: их текст попадает в полосу ошибок и отчёт импорта. В симуляции менялись только строки
  сообщений, условия и числа — нет.
- **Числа** — с точкой: `1.5 KB`, а не `1,5 КБ`.
- **Лаборатория** осталась на русском, но в сборки больше не входит. Она есть на дев-сервере и в сборке с `VITE_LAB=1` (так собирают себя e2e,
  которые её проверяют). Раньше её отключала `VITE_PAGES`, только для сайта; переменная больше не нужна.
- **Принесённые файлы не теряются.** Версия хранилища у игрока — sha256 текста манифеста; русское поле `source` было его частью. Теперь
  манифест уходит на сайт без `source`, но с `id` от прежнего текста: `7f01c480…` до и после ✅.
- **Русские пометки, уже лежащие в браузере**, показываются по-английски; полный перечень — в разделе «Старые пометки в хранилище».

## Старые пометки в хранилище (заход 3, Д1)
Что код на `70c5b683` мог записать в браузер по-русски и что из этого новый сайт показывает. Прошёл все места записи (IndexedDB, localStorage)
и историю этих строк в git; затем прогнал старый импорт на синтетических образах (`.mdf` и `.bin` без разметки, `.bin` + `.cue`, `.iso`, папка)
и посмотрел, что легло в хранилище.

| Где лежит | Русское | Показывается | Что сделано |
|---|---|---|---|
| `theocracy-sets`, вид источника | `файлы`, `прежняя загрузка`, `… (дорожка данных).iso` | лаунчер `source: …`, строка `stored: …` | переводилось и раньше |
| там же | `образ CD` | там же | переводится: `CD image`. Старый импорт это слово в запись не ставил: у образа всегда уточнённый вид (`mdf`, `bin`, `mdf+mds`, `bin+cue`) ✅ прогон |
| там же, ролики | `сервер` | там же, но пишет его только дев-сервер | переводится: `server` |
| `theocracy-music`, имя источника дорожки | `THEO.mdf (таблица манифеста, дорожка 2)` — образ **без** `.mds`/`.cue` | подсказка у дорожки в лаунчере, таблица дорожек на `play.html` | **найдено сейчас**, раньше переводилась только `дорожка 2`; теперь `(track list, track 2)` |
| там же, имя с разметкой | `(disc.mds, дорожка 2)` | там же | переводилось и раньше |
| там же, `why` (почему не сверено) | `sha256 PCM не совпал` и другие | нет | не трогал |
| `theocracy-sets`, имя выбранного | `музыка`, `… и ещё 3` | нет | не трогал |
| `theocracy-game-files`, мета `origin` | та же цепочка | нет: отчёт показывает источник только после нового импорта, а тот пишет свой | не трогал |
| `theocracy-video`, `origin` и `error` | цепочка; текст ошибки | `origin` — через запись набора (выше); `error` — нет, только число ошибок | не трогал |

По-русски не писалось: `theocracy-saves` (имена позиций даёт игрок, в резервах те же байты), локальная копия дев-сервера (пути и sha256), все ключи
localStorage (коды режимов, номера слотов, токен, версии и время). `theocracy.lang` никто не читает. Имена файлов игрока не переводятся.

## Тест
`tests/lib/cyrillic.ts` ищет кириллицу во всех файлах сборки, и буквами, и кодами `\u04xx`; падает со строкой «файл: фрагмент». Идёт в
`check:ci` на сборках `server`, `user`, под `/theocracy/`, в корне, для Cloudflare и с пересылкой. Исключение одно: семь слов в кодах, по которым
узнаются старые пометки. В браузере то же проверяет `launcher-102-game.spec.ts`: русская локаль, `?lang=ru` и сохранённое «ru» разом.

## Вычитка: словарь лаунчера, было → стало
Изменены 100 из 197 строк; русская половина словаря удалена.

| Ключ | Было | Стало |
|---|---|---|
| `tagline` | An unofficial browser port of the strategy game Theocracy (2000) — the Prophecy mode: twelve missions, the Spaniards, the tutorial. | An unofficial browser port of the strategy game Theocracy (2000). Play the Prophecy mode: twelve missions, the Spanish invasion and the tutorials. |
| `need.text` | The game files are not on this site: bring your own copy of Theocracy — any of these three will do. | This site does not include the game files. You need your own copy of Theocracy, in any of these three forms. |
| `need.bring` | Bring game files | Add game files |
| `need.image.d` | .iso, .mdf + .mds or .bin + .cue — the installer is unpacked right here, the music comes from the CD audio tracks | .iso, .mdf + .mds or .bin + .cue — the installer is unpacked in your browser, and the music comes from the CD audio tracks |
| `need.folder.d` | the installed game — the folder that has data/ inside | the installed game: the folder with data/ inside |
| `need.zip.d` | an archive of that folder | a zip of that folder |
| `need.private` | Your files stay in this browser: they are checked against sha256 sums and kept in IndexedDB. Nothing is uploaded. | Your files stay in this browser: they are checked against sha256 checksums and stored in IndexedDB. Nothing is uploaded. |
| `drop.here` | Drop to import | Drop files to import |
| `imp.read` | Reading your selection | Reading the selected files |
| `imp.expand` | Unpacking the image and installer | Unpacking the disc image and installer |
| `imp.music` | Taking the music from the CD tracks | Importing music from the CD tracks |
| `imp.keep` | Keep this page open until the import is done. | Keep this page open until the import finishes. |
| `ready.title` | Ready | Ready to play |
| `ready.mode.classic` | classic, 800×600 | classic mode, 800×600 |
| `err.not-game.t` | These are not Theocracy files | No Theocracy files found |
| `err.not-game.d` | No game files were found in your selection. Use a disc image, the installed game folder (with data/ inside) or a zip of it. | Your selection contains no game files. Choose a disc image, the installed game folder (with data/ inside) or a zip of it. |
| `err.incomplete.d` | {ok} of {total} required files found, {missing} missing. Bring the whole folder or a disc image — what is already imported stays. | Found {ok} of {total} required files; {missing} missing. Choose the whole game folder or a disc image. Files already imported are kept. |
| `err.quota.t` | Out of storage space | Not enough storage space |
| `err.quota.d` | The browser ran out of space for the files. Free up disk space or delete the movies and music under “Game files”, then try again. | The browser ran out of space for the files. Free up disk space, or delete the movies and music under “Game files”, then try again. |
| `err.storage.d` | The browser does not let this site keep files (IndexedDB) — this happens in private windows. Open the site in a normal window. | The browser does not allow this site to store files (IndexedDB). This happens in private windows. Open the site in a regular window. |
| `err.other.d` | Something went wrong while reading the files. Try again or use another source. | Something went wrong while reading the files. Try again or choose another source. |
| `err.retry` | Bring files again | Choose files again |
| `sec.files.note` | what is loaded, music, movies, space | imported files, music, movies, storage |
| `sec.saves.note` | slots, your own .tsg, cloud | slots, .tsg files, cloud saves |
| `sec.about.note` | what this is | what this project is |
| `files.server` | from the development server (it serves a copy of the game) | from the development server (which serves a copy of the game) |
| `files.required` | required {ok} of {total} | {ok} of {total} required files |
| `files.differs` | different version: {n} differ | different version: {n} files differ (при одном — 1 file differs) |
| `files.local.reset` | Reset copy | Reset local copy |
| `files.forget.confirm` | Delete the game files from this browser? Saves, music and movies stay. | Delete the game files from this browser? Your saves, music and movies will be kept. |
| `files.music.note` | optional: without music the game still runs | optional: the game runs without it |
| `files.videos.current` | encoding “{name}” — {p} % | converting “{name}” — {p}% |
| `files.videos.pending` | waiting to be encoded: {n} | waiting to be converted: {n} |
| `files.videos.none` | none — they come with the disc image; the game runs without them | none yet — they are imported with the disc image; the game runs without them |
| `files.videos.noenc` | this browser cannot encode video — the game runs without movies | this browser cannot encode video, so the game runs without movies |
| `files.count`, `files.n`, `files.local` | {n} files | {n} files (при одном — 1 file) |
| `files.storage.unknown` | the browser does not report usage | the browser does not report storage use |
| `files.storage.persist` | persistent: the browser will not clear it | persistent: the browser will not clear it on its own |
| `files.storage.volatile` | not persistent: the browser may clear it when short of space | not persistent: the browser may clear it when space runs low |
| `saves.none` | No saves yet — they appear once you save a game (or put your own .tsg or .zip here). | No saves yet. They appear here once you save in the game or add your own .tsg or .zip file. |
| `saves.upload` | Put your own .tsg or .zip | Add a .tsg or .zip file |
| `saves.upload.into` | into slot | to slot |
| `saves.upload.first` | first empty | first empty slot |
| `saves.upload.full` | all slots are taken — pick a slot | all slots are in use — choose a slot to replace |
| `saves.upload.bad` | {file}: not a Theocracy save | {file} is not a Theocracy save |
| `saves.zip.ok` | {file}: saves added — {n}, already here — {same} | {file} — saves added: {n}, already here: {same} |
| `saves.zip.left` | ; not enough slots — {left} | ; no free slot for: {left} |
| `saves.zip.bad` | ; unreadable — {bad} | ; unreadable: {bad} |
| `saves.all.ok` | {n} files downloaded | files downloaded: {n} |
| `saves.broken` | Browser storage did not open — saves are NOT kept in this browser (private window or site data blocked). Open the site in a normal window. | Browser storage could not be opened, so your saves are NOT being kept in this browser (private window, or site data is blocked). Open the site in a regular window. |
| `saves.cloud` | Cloud | Cloud saves |
| `saves.cloud.note` | optional: sign in with Google to get the same saves on another device; without it saves stay in this browser | Optional: sign in with Google to use the same saves on your other devices. Without signing in, your saves stay in this browser only. |
| `screen.web.d` | full-window frame, smooth scrolling | fills the window, smooth scrolling |
| `screen.classic.d` | 800×600 frame, as in the original | 800×600, as in the original |
| `screen.scale` | Frame scaling (web) | Image scaling (web mode) |
| `screen.realmfill` | Side background (web) | Side background (web mode) |
| `screen.mute` | No sound or music | Mute sound and music |
| `screen.fs.d` | Alt+Enter in the game enters and leaves it. In full screen the mouse is captured by the game: edge scrolling works; Esc releases the mouse, click the screen to capture it again. | Press Alt+Enter in the game to enter or leave full screen. In full screen the game captures the mouse so that edge scrolling works; press Esc to release it and click the screen to capture it again. |
| `screen.keys.t` | Keys | Keyboard |
| `screen.keys.d` | Keyboard layout does not matter: keys are taken by position, as on an English keyboard (i, l, t, Alt+f …). Groups: Ctrl+digit stores, digit selects, Alt+digit adds; if the browser takes Ctrl/Alt+digit, add Shift. | Your keyboard layout does not matter: keys work by position, as on an English keyboard (i, l, t, Alt+f…). Groups: Ctrl+number assigns a group, the number selects it, and Alt+number adds it to the selection. If the browser takes over Ctrl/Alt+number, hold Shift as well. |
| `screen.more` | Full-screen and mouse-capture buttons are under the frame on the game page: | The full screen and mouse capture buttons are below the game on the game page: |
| `scale.area` | Smooth: even pixels | Smooth: area averaging |
| `scale.pixelated` | Crisp pixels (as before) | Crisp pixels |
| `about.text` | A fan reimplementation of the Prophecy mode of Theocracy (Philos Laboratories, 2000), not affiliated with the original authors. The game files are not on this site: you play with your own copy. | A fan reimplementation of the Prophecy mode of Theocracy (Philos Laboratories, 2000), not affiliated with the original authors. This site does not include the game files: you play with your own copy. |
| `about.privacy` | Privacy | Privacy policy |
| `about.lab` | Lab (dev server) | Lab (development server) |
| `about.direct` | Game page directly | Go straight to the game page |
| `music.tracks.none` | no tracks yet | no tracks imported |
| `music.have` | {n} of {total} present | {n} of {total} tracks |
| `music.complete` | all tracks present | all tracks imported |
| `music.user.d` | CD tracks 2–8: WAV, FLAC or OGG files, or a disc image (.mdf + .mds, .bin + .cue). Checked and kept only in this browser. A disc image brought as game files gives its music by itself. | CD tracks 2–8: WAV, FLAC or OGG files, or a disc image (.mdf + .mds, .bin + .cue). They are checked and stored in this browser only. If you import the game from a disc image, its music is added automatically. |
| `music.pick` | Choose tracks or an image | Choose tracks or a disc image |
| `music.last` | last import: {n} tracks accepted | last import: {n} tracks added (при одной — 1 track added) |
| `music.rejected` | files that did not fit: {n} | files not recognised: {n} |
| `music.st.bad` | mismatch (still plays) | does not match (still plays) |
| `cloud.gis.error` | could not load Google sign-in — the game works without the cloud | Could not load Google sign-in. The game works without the cloud. |
| `cloud.gis.blocked` | the browser did not let the Google window open — press again | The browser blocked the Google window. Press the button again. |
| `acc.title.gis-error` | No answer from Google | Google did not respond |
| `acc.title.gis-blocked` | Window did not open | The window was blocked |
| `acc.out` | saves without cloud | saves are not in the cloud |
| `acc.gis-error` | press again | try again |
| `acc.gis-blocked` | press again | press the button again |
| `acc.gis-press` | press the button | press the Google button |
| `acc.signin-error` | retry — | try again — |
| `acc.issues` | need attention: {n} — | saves that need attention: {n} — |
| `acc.synced` | saves in the cloud · {when} | saves synced · {when} |
| `acc.never` | saves not in the cloud yet | saves not synced yet |
| `cloud.delete` | Delete account | Delete account and cloud saves |
| `cloud.delete.confirm` | Delete the account and all saves on the cloud server? This cannot be undone. Saves in this browser stay. | Delete your account and all saves on the cloud server? This cannot be undone. The saves in this browser will be kept. |
| `cloud.here` | here | this device |
| `cloud.there` | in the cloud | cloud |
| `cloud.conflict` | Slot {n}: conflict — the save changed both here and on another device | Slot {n}: conflict — this save was changed both here and on another device |
| `cloud.take` | Take the cloud one | Use the cloud version |
| `cloud.deleted` | Slot {n}: deleted in the cloud (on another device), still here | Slot {n}: deleted from the cloud on another device, but still here |
| `cloud.broken` | Slot {n}: damaged in the cloud | Slot {n}: the cloud copy is damaged |
| `cloud.big` | Slot {n}: larger than the cloud limit — kept only here | Slot {n}: too large for the cloud — stored on this device only |
| `cloud.backups` | Backups — copies replaced by the cloud version: | Backups of saves replaced by the cloud version: |
| `cloud.expired` |  | Your sign-in has expired. Please sign in again; the saves on this device are safe. |

## Новые английские тексты (раньше были только по-русски)
Читать в первую очередь; остальное — в файлах, названных справа.

| Текст | Где |
|---|---|
| Your saves are NOT being kept in this browser … load it into a slot later (“Load a .tsg file into slot”) | `app/save-alert.ts` |
| the current game cannot be saved to a file: … | там же |
| last import: 3 of 5 files were game files (letter case fixed in 1 name) | `lab/boot.ts` |
| Stone across the window · Black bars (список на странице игры — как в лаунчере) | `app/web-mode.ts` |
| Saving to slot 3 FAILED — Browser storage is full. Free up some space with “Delete movies” below the game… | там же |
| Saving to slot 3 (“name”) FAILED: the game could not be written (format error: …) — This is a bug in the game, not a problem with your browser or storage space. Please report it… | там же |
| No Theocracy game files were found in your selection. Use the installed game folder (the one with data/ inside), a zip of it, a disc image (.iso, .mdf + .mds, .bin + .cue) or setup.exe from the disc. | `platform/import-any.ts` |
| Only some of the game files were found (…): 1 of 3 required; missing, for example: … Nothing was saved — files imported earlier are untouched. | там же |
| Not enough browser storage for the game files (…): at least 6.3 KB needed, 10 B free. Free up some space (delete other files or site data) or allow this site to store more. | `platform/quota.ts` |
| required for Prophecy: 3 of 3 match · The game will not start: required files missing: 1 (listed below). | `lab/boot.ts` |
| movies: 3 of 10 found; 3 copied — being converted in the background, no need to wait | `platform/video/` |
| No music (…). The game runs without it. | `app/music.ts` |
| can’t reach the cloud server (are you offline?) — will retry later · your sign-in has expired — please sign in again | `platform/cloud/sync.ts` |
| Slot 3: conflict — this save was changed both here and on another device. · Keep mine · Use the cloud version | `app/cloud-saves.ts` |
| Groups, mouse capture, full screen (подсказка под кадром) | `play.html` |

Все сообщения кода, было → стало, — `english-only-texts.tsv`.

## Что не тронуто
- Кадр игры: порт русского в него не рисует. Имена позиций и файлов игрока показываются как есть, в том числе русские.
- Лаборатория, комментарии кода, сообщения сборки и скриптов, документы, README.
