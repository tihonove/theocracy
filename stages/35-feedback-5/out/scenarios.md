# Этап 35 — сверка с эталоном (реализатор А)

## Строка 13 — М1 «9 холмов»: жители после Finish
Живой эталон: сценарий `stages/35-feedback-5/src/oracle/capture.txt`, прогон `work/0-oracle/runs/e35-capture`, «до» —
`work/35-feedback-5/e35-capture/save00.tsg` (`src/make-saves.ts`: `arrived.tsg` записи С12 enter-19-win этапа 12 + 5 Lamal
у игрока), манифест `out/manifest-oracle-a.sha256`. Запуск:
`cd stages/35-feedback-5/src && node --import ./alias.mjs make-saves.ts && cd ../../0-oracle && out/run menu load
../35-feedback-5/src/oracle/capture.txt --saves ~/workspace/theocracy/work/35-feedback-5/e35-capture --id e35-capture`.
Касты по сохранениям — `node --import ./alias.mjs census.ts <tsg…>` (из `stages/35-feedback-5/src`).

| Что | Эталон | Порт | Итог |
|---|---|---|---|
| вход в 19 (Load, правый щелчок по 19, Ok окна s1) | `enter-info-19.png`, «Shell Changed to Province Shell» | вводом, `missionWins.modal` | ✅ |
| Check М1 | 5 × «You are captured a mission building.», «Mission complete», окно итога (`outcome.png`, LINES = 21) | 5 × `missionTargetCaptured`, окно итога | ✅ |
| Finish → ChangeOwner(19, 0, 1): жители | `save01.tsg`: у игрока Comm1 2, Spearman_Hero 1, Archer 8, Spearman 7, Swordsman 6, **Slave 118**, Lama 16; племени 7 — нет | `feedback-35a.test.ts`: та же таблица до числа (сравнивается и с файлом эталона) | ✅ после правки; до — Spearman 30, Archer 64, LamaDriver 4, Slave 35 ❌ |
| окно Victory | `battlestat.png`: ваши до 1/0/23/0/0/0/0, после 1/0/23/0/118/16/0; враги до 0/0/79/4/35/16/0, после 0 | `shell.windows.battleStat.cols` — те же 4 × 7 | ✅ |
| конец боя → Realm, 19 у игрока | «Battle situation end.», Ok → «Shell Restored to Realm Shell»; `save01.tsg` owner 0, 18 зданий у игрока | owner 0, Realm | ✅ |

Ещё ✅ (записи этапа 12, без запуска): `work/12-missions/scenarios/enter-19-win/after.tsg` — консоль `win`
(`Province_TransferTribe(…, 1)`) даёт ту же картину (118 рабов, 16 лам) — понижение и тем путём.

## Тесты и мутации
| Тест | Что | Результат |
|---|---|---|
| `port/tests/feedback-35a.test.ts` (7) | вводом от «до» эталона = записи; `built/fb35-m1-won` вводом; шов Realm → бой; каталог; лаборатория (`enterProvince` + 60 тактов → 118 рабов); кадры состояний | 7 из 7 |
| `port/tests/e2e/feedback-35a-game.spec.ts` (1) | `/play.html`, мышь: лаборатория → .tsg → Load → правый щелчок по 19 → Ok окон → 118 рабов, Victory, Realm | 1 из 1 (`E2E_PORT=5188 … --project=dev --workers=1`) |

Мутации (правка откатывалась в рабочей копии, тест запускался, правка возвращалась):
- `realm/province.ts`: шов не зовётся (`ops = null`) → `feedback-35a.test.ts` **4 из 7 красные** (вводом от эталона, вводом от
  fb35-m1-won, шов, лаборатория); e2e `feedback-35a-game` **красный** (`Slave` 35, ждали 118).
- `combat/tactics-ops.ts`: нет `changeOwnerMen` в шве → **3 из 7 красные** (оба прогона вводом, лаборатория).

Не сломаны (точечные прогоны после правки): см. раздел «Проверки» отчёта; записи и снимки существующих сценариев правка не
меняет (захват боем шёл кодом боя и раньше; Realm в закрытой провинции — как было).

## Проверки «нельзя ломать» (реализатор А, 2026-11-28)
- vitest (рабочая копия с правкой А): `combat-rng-exact`, `playthrough/play-chain`, `magic-exact`, `tests/sound/*`,
  `playthrough/p2-chain`, `c2-battle`, `win-path` — 21 файл, 248 из 248; кадровые `tests/*frames*`, `playthrough-lab`,
  `combat-game`, `app-frame-version` — 25 файлов, 467 из 467; `lab-catalog` — 597 из 597; `boundaries`, `balance-constants`,
  `combat-capture*`, `combat-owner-oracle`, `missions-*` (province, records-province, machine, daily), `late-fixes` — 147 из 147.
- e2e (`E2E_PORT=5188 --project=dev --workers=1`): `camp-game` ✅, `win-game` ✅; `landing-game` — ✅ на чистом worktree
  `34351279` (main + правка А, 4,1 мин); в общей рабочей копии вместе с правкой строки 14 (реализатор Б, `98771342` + его
  незакоммиченные `core/placemen.ts`, `economy/place.ts`) — ❌ (страница ушла в меню во время боя за 32, `theo.game` = null) —
  на стороне Б, передано менеджеру.
- `playthrough-assumptions` (сводка `stages/30-playthrough-2/out/assumptions-all.md`) отстаёт — пересобрать
  (`node --import stages/35-feedback-5/src/alias.mjs stages/30-playthrough-2/src/gen-assumptions-all.ts` из `port/`) после
  коммитов обоих реализаторов; сам не пересобирал, чтобы не втянуть незакоммиченное Б.
