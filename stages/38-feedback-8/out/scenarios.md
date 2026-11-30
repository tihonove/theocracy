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
