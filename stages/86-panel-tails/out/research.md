# Этап 86 — исследование (оглавление)

Пометки: ✅ эталон, 📖 код, ❓ предположение.

- **А. Province Info и кадры провинции** — `research-a.md`. У оригинала окно — модальный цикл `FUN_0807b7e0` без
  `cProvince::Do` 📖; эталон: 10 с под окном — кадров провинции 0, ГСЧ не двигается ✅. Порт приведён к оригиналу
  (`AppSession.infoStill`); таблица окон «идёт ли игра под окном» — §3; замер до/после — там же.
- **Б. Звук нажатия** — `research-b.md`. Таблица кнопок (SetSoundSrv по коду), запись эталона `b86-sound-1` ✅
  (Governor, Realm, Settings, Province Info); письмо, Trade, TeamHandler — 📖.
- **В. Шаткий e2e** — `research-v.md`. Причина — щелчок по едущей боковой панели; ожидание условия, 20 из 20.

Допущения — `assumptions.md`, отличия от оригинала — `differences.md`, запуск — `how-to-run.md`.
Записи эталона и замеры — `~/workspace/theocracy/work/86-panel-tails/` (манифесты `manifest-a.sha256`, `oracle-b.sha256`).
