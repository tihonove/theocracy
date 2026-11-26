# Источник музыки и проигрыватель (этап 22, часть Б)

Музыка — дорожки CD-DA 2–8 (44100 Гц, 16 бит, стерео, ≈ 22 мин). Это **необязательный** набор шва файлов игры:
«список дорожек + чтение дорожки по номеру». Нет музыки — пустой источник с причиной, не ошибка.

## Файлы
| Файл | Что |
|---|---|
| `port/src/platform/music.ts` | манифест, `MusicSource`, `memoryMusic`, `serverMusic`, `noMusic` |
| `port/src/platform/music-formats.ts` | заголовки WAV / FLAC (STREAMINFO) / Ogg (Opus, Vorbis), номер из имени |
| `port/src/platform/music-image.ts` | `.mds` (Alcohol), `.cue`, вырезание PCM из образа (`Blob.slice`) |
| `port/src/platform/music-import.ts` | «принеси свои»: узнать дорожку, сверить, сложить; `MusicStore` (+ в памяти), `storedMusic` |
| `port/src/platform/music-idb.ts` | `MusicStore` в IndexedDB (база `theocracy-music`, отдельно от файлов игры) |
| `port/src/platform/music-open.ts` | `openMusic(cfg)` — по настройке server/user; `userMusic` |
| `port/src/platform/webmusic.ts` | проигрыватель на `<audio>` (+ Gain WebAudio) |
| `port/src/platform/node/music-manifest.ts`, `node/music-plugin.ts` | сборка манифеста и сжатие; плагин Vite `/music/` |
| `port/scripts/gen-music.ts` | `npm run gen:music` |
| `port/tests/platform/music-*.test.ts` | тесты (52), покрытие новых файлов ≥ 96 % строк |

## Манифест — `out/music-manifest.json` (в git)
```
{ format: 1, source, codec: {name:'opus', container:'ogg', bitrateKbps:96, encoder},
  pcm: {rate:44100, channels:2, bits:16},
  image: {name:'THEOCRACY_DISC2.mdf', size:765053856, sectorSize:2352},       // известный образ — разрезка без .mds
  tracks: [{ track, samples, sectors, pcmSha256, pcmMd5, lba, imageOffset, file:'trackNN.opus', size, sha256 }] }
```
`pcmSha256`/`pcmMd5` — от PCM дорожки (данные чанка `data` в `raw/audio/trackNN.wav`, без заголовка). Тест
`music-server.test.ts` сверяет манифест с `raw/audio` и `work/22-music` (пропуск, если их нет).

Сжатые дорожки (Ogg Opus, VBR 96 кбит/с, `opusenc --bitrate 96 --vbr --comp 10 --serial <N>`), всего 16,4 МБ:

| Дорожка | Длина, с | Opus, байт |
|---|---|---|
| 2 | 247,85 | 3 217 218 |
| 3 | 127,44 | 1 602 918 |
| 4 | 168,31 | 2 037 610 |
| 5 | 287,79 | 3 751 893 |
| 6 | 126,11 | 1 548 223 |
| 7 | 108,27 | 1 311 529 |
| 8 | 247,05 | 2 935 465 |

**Пересоздать:** `sudo apt-get install -y opus-tools` → `cd port && npm run gen:music` (≈ 20 с; повтор — без
пересжатия: файл сверяется с sha256 манифеста). `node scripts/gen-music.ts --check` — только сверить, код 1 при расхождении.
Вывод `opusenc` воспроизводим (серийный номер потока = номер дорожки): одна версия opus-tools/libopus → те же байты.
Пути: `THEO_RAW_AUDIO` (`~/workspace/theocracy/raw/audio`), `THEO_MUSIC_MDS` (`raw/images/THEOCRACY_DISC2.mds`),
`THEO_MUSIC_DIR` (`~/workspace/theocracy/work/22-music` — вне git и dist), `THEO_MUSIC_MANIFEST`.

## Сервер
Плагин `musicPlugin()` (подключён в `vite.config.ts`) в дев-сервере и `vite preview`:
`GET /music/music-manifest.json` — манифест только с дорожками, чьи файлы лежат в `THEO_MUSIC_DIR` с нужным размером
(нет ни одной — 404 = «музыки нет»); `GET /music/trackNN.opus` — с `Range` (206). В сборку (обе: `build`, `build:user`)
кладётся только `music-manifest.json`; дорожек в `dist` нет — проверяет `tests/build.test.ts`.

## «Принеси свои»
Принимаются (`MUSIC_ACCEPT`): `.wav .flac .ogg .oga .opus`, образ `.mdf (+.mds)`, `.bin/.img (+.cue)`.
- **Какая дорожка:** по содержимому — точное число отсчётов (WAV, FLAC), длительность ± 0,25 с (Ogg), номер в TOC (образ);
  не узнано — номер из имени (`track02`, `02 - …`, `Track 2`). Не узнано никак — «отвергнут».
- **Сверка:** WAV и образ — sha256 PCM (побитно = `raw/audio`); FLAC — MD5 PCM из STREAMINFO + число отсчётов (без
  декодирования); Ogg — только длительность, статус `approx` «не сверено побитно». Не совпало — `bad` (хранится и играет).
- **Образ:** `.mdf+.mds` — по разметке (сектор 2352 или 2448 с субканалами); `.mdf` без `.mds` (и `.bin` без `.cue`) —
  по таблице манифеста, если размер = известному образу; `.bin+.cue` — от INDEX 01 до начала следующей дорожки (INDEX 00
  не входит, как в `.mdf`). Дорожка хранится как WAV: `new Blob([заголовок, срез образа])` — образ в кучу не грузится;
  в памяти только PCM одной дорожки на время sha256 (≤ 51 МБ).
- **Проверено на настоящем образе:** `THEOCRACY_DISC2.mdf` с `.mds` и без — все 7 дорожек = sha256 манифеста (тест,
  `openAsBlob`, ≈ 3 с). Настоящие WAV — `ok`, сжатые Opus — `approx` (узнаны по длительности).
- **Отчёт** (`MusicImportReport`): `accepted` (дорожка ← файл, статус, метод, `kept` — уже было лучше), `rejected`,
  `ignored`, `errors`; по хранилищу — `tracks`, `ok`, `approx`, `mismatched`, `missing`, `complete`.
  Загрузки копятся; дорожка заменяется, если новая сверена не хуже (ok > approx > bad).

## API для сборки
```ts
import { openMusic, userMusic } from '../platform/music-open.ts';
import { idbMusicStore } from '../platform/music-idb.ts';
import { filesAsMusic, MUSIC_ACCEPT } from '../platform/music-import.ts';
import { browserMusicPlayer } from '../platform/webmusic.ts';
import { gameFilesMode } from '../platform/open.ts';

const mode = gameFilesMode(import.meta.env.VITE_GAME_FILES);
const m = mode === 'server'
  ? await openMusic({ mode: 'server', base: '/music/' })
  : await openMusic({ mode: 'user', manifestUrl: new URL('music-manifest.json', document.baseURI).href, store: await idbMusicStore() });
// m.source.tracks() — пусто → «музыки нет» (m.source.origin — причина); m.user — загрузчик (режим user)

const player = browserMusicPlayer(m.source, {
  context: () => musicCtx,                 // необязательно: свой AudioContext (частота по умолчанию) — громкость через Gain (iOS)
  onMissing: (track, why) => { /* сказать «музыки нет» один раз */ },
  onEnded: track => { /* дорожка без повтора доиграла */ },
});
for (const ev of ['mousedown', 'keydown', 'touchstart']) addEventListener(ev, () => player.unlock(), { capture: true });
player.play(3, true); player.pause(); player.resume(); player.stop(); player.volume(0..255);
player.state(); // { status: none|playing|paused|completed|stopped|error, track, loop, position, duration, volume, unlocked, missing, origin }

// загрузчик музыки (user): <input type=file multiple accept=MUSIC_ACCEPT> / перетаскивание
const report = await m.user!.add(filesAsMusic(input.files!), p => progress(p.done, p.total, p.name));
player.setSource(await m.user!.source());
```
Интерфейс для логики — `MusicPlayer { play(track, loop); stop(); pause(); resume(); volume(v) }` (структурный, объявлен
в `webmusic.ts`; платформа игру не импортирует). Музыкальный контекст лучше **свой**, не общий с микшером эффектов:
микшер работает на 22050 Гц (`MIX_RATE`), через него музыка CD потеряла бы верх спектра.

## Правки чужих файлов (для «Входящих» 5-core)
- `port/vite.config.ts` — подключён `musicPlugin()` (одна строка импорта, один элемент в `plugins`).
- `port/package.json` — скрипт `gen:music`.
- `port/tests/build.test.ts` — ожидаемый список файлов сборки дополнен `music-manifest.json`; добавлена проверка, что
  ни один файл сборки не совпадает по sha256 со сжатыми дорожками.
Шов файлов игры (`files.ts`, `open.ts`, `upload.ts`, `store.ts`, `idb.ts`, `zip.ts`) не менялся.
