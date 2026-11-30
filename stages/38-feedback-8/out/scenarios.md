# Этап 38 — сценарии против эталона

## Строка 19 (прокрутка блока значков каст)

| Что | Эталон (сценарий → прогон) | Порт | Результат |
|---|---|---|---|
| Боковая панель группы при прокрутке 0…4 и разных местах бегунка | `src/oracle/slider.txt` → e38-slider: кадры sel, track-right, arrows, right-end, left-end, mid, resel | `tests/feedback-38a-frames.test.ts` (то же выделение — 47 своих, 7 каст; значение и бегунок по ходу эталона) | 7 из 7: **87 360 / 87 360 пикс.** каждый |
| Бегунок тянут по 8 пикс.: значение по шагам | e38-slider d08…d121 (какие касты видны) | `tests/feedback-38a.test.ts` — те же события мыши через AppSession | 14 из 14 шагов (x 8…24 → 0, 32…48 → 1, 56…72 → 2, 80…96 → 3, 104 → 4; указатель ниже дорожки — тянется) |
| Дорожка, места стрелок | e38-slider track-right, arrows | то же | ничего не меняется, как у эталона |
| Колесо | нельзя снять (Xvfb: XTest 4/5 — BadValue); код libmvos_vvc_x — кнопки 1–3 | e2e: `mouse.wheel` — ничего | 📖 |
| Снять и выделить снова | e38-slider none → resel: бегунок у края, прокрутка 2 | `tests/feedback-38a.test.ts` | сошлось |
| Значение при входе | e38-slider sel, e38-reentry (вход ×3), e38-newload (загрузка сохранения новой партии) — прокрутка 1 | `tests/feedback-38a.test.ts` (вход и повторный вход) | сошлось |
| Значение при входе, s6-year | `src/oracle/s6load.txt` → e38-s6load: прокрутка 0 (и после повторного входа) | порт — 1 | **расхождение** ❓ — `assumptions.md` |
| Ввод мышью на `/play.html` | — (ход эталона) | `tests/e2e/feedback-38a-game.spec.ts` | см. how-to-run.md |

Перезапуск эталона: `cd stages/0-oracle && out/run menu prophecy province ../../../theocracy-worktrees/38-feedback-8/stages/38-feedback-8/src/oracle/slider.txt --id e38-slider`
(пути — от worktree; из основного каталога — `../38-feedback-8/src/oracle/slider.txt`), затем копия в
`work/38-feedback-8/oracle/<id>/`; манифест — `out/manifest-oracle.sha256`.

## Строка 20 (автоповтор зажатой кнопки мыши)

| Что | Эталон | Порт | Результат |
|---|---|---|---|
| «+/−» раба (cVOBldMIB): F кадров провинции → сообщений | research-20 §4: 30 замеров (`--speed 1` и `0.4`), `src/b20-oracle.py` → `work/38-feedback-8/b20/` | `tests/input-repeat.test.ts` — таблица F → сообщений; `abuttonFrame` | 30 из 30 по формуле 1 + max(0, F − 5) (у эталона 29 из 30 по трубе; «− 1200» — 11-е «−» без раба, не повтор) ✅ |
| Первое сообщение — при нажатии (b3 = 1) | cVOAButton::Process 0x472f0 📖; эталон — 1-е сообщение с кадра нажатия ✅ | `tests/feedback-38b.test.ts` (до отпускания назначено 1), e2e | сошлось |
| «+» вводом: F = 4, 6, 12 кадров | формула ✅ | `tests/feedback-38b.test.ts` (AppSession, кадр 83 334 мкс) | 1, 2, 8 |
| Кадр повтора — кадр провинции | цикл cProvince::Do 📖 ✅ (кадр 33 / 82,5 мс на эталоне) | 40 кадров оболочки без кадра провинции — ни одного повтора | сошлось |
| «−» касты выделенных (cVOManIcon) | — (📖, (4, 50, 20, 10000)) | `feedback-38b`: 8 кадров → 4 | 📖 |
| epm «выгнать» (cVOBldMen) | — (📖) | `feedback-38b`: пирамида a-pyr, 7 кадров → 3 manLeave | 📖 |
| М2: последовательность d и шагов | память эталона, s1 ▲ 2000 мс ✅ | `tests/input-repeat.test.ts` | d 36…1, шаги на кадрах 5, 9, 13, 16, 19, 22…, с 40-го +11 — сошлось |
| М2: Storage ▲ (Realm), кадры → Δ | 10 замеров research-20 §4 | `tests/input-repeat.test.ts` | 5 точно, 5 — ±11 (один кадр опроса памяти эталона) ✅ |
| Storage Limit: первый шаг на 5-м кадре | ✅ | `feedback-38b`: Province Info F = 4, 5, 10, 40 → +1, +2, +3, +61; Realm 20 → +6 | сошлось (до правки F = 5 → +1) |
| Trash, обучение, Tharm1 | — (📖) | `feedback-38b`: Trash 10 → +3; train count = value ± n; caravanCargo delta ±n (`realmPanelsRepeat`) | 📖 |
| Ввод мышью на `/play.html` | формулы М1 ✅ и М2 ✅ | `tests/e2e/feedback-38b-game.spec.ts`: «+» — при нажатии, щелчок 100 мс = 1, 1 с → 1 + max(0, F − 5) по F кадров провинции, снятому в странице; Storage ▲ 1 с → сумма М2 по числу тактов оболочки | 2 из 2, точно (до правки: «+» 1 с при F = 12 → 1 вместо 8; Storage — 270 вместо 281) |
| Прочие e2e после правки | — | feedback-37-game (2), feedback-38a-game, landing-game, win-game, camp-game, panels-province (2), panels-realm (2), trade-realm (2) | зелёные; trade-realm поправлен по существу (▲ груза — сумма М2 по F кадров щелчка); economy-panels-game падает и **до правки** (база 3fe3d738, шаг «b → панель людей») — не этот этап |

Эталон для мест без замера не снимался (недорого не вышло: новые ходы мышью и поиск объектов в памяти для каждого окна) — 📖 в
`assumptions.md`.
