# Консоль разработчика

## Коротко
- **Клавишей в одиночной игре не открывается** 📖 (разбор кода) — открываем обходом: команда сценария `console`
  (SIGURG игре → наш `dspshim` в начале кадра вызывает `cVOConsole::Edit` консоли разработчика) ✅.
- Ввод — обычные клавиши (`type stat`, `key Return`), закрыть — **Alt+C** ✅.
- Ответ консоль пишет только в своё окно; `dspshim` дублирует его в журнал игры строками **`console| …`** ✅.
- Работает в провинции (Province Shell) ✅; в Realm у консоли «другие команды» (так пишет `help`), не проверял ❓.

## Как открыть, ввести, прочитать
```
out/run menu prophecy province console          # сценарий out/scenarios/console.txt: stat, help, Alt+C
# или живой сеанс:
out/run menu prophecy province --session &
out/input --live console 'type stat' 'key Return' 'wait_log "^console\| LookAround" 5'
grep 'console|' <каталог прогона>/game.log
out/input --live quit
```
Журнал игры при этом: `dspshim: console: Edit__10cVOConsole(0x85c0fe0)`, `Console: Show console for editing.`,
на каждую команду `cConsoleVO::Key[ENTER] str[<команда>]`, затем строки ответа `console| …`; Alt+C — `Hide console.`
Проверка: `out/check console` (PASS/FAIL).

## Проверенные команды (провинция, начало партии) ✅
| Команда | Ответ в журнале |
|---|---|
| `stat` | `RouteSearch statistics:` / `Request delays:` / `Average: 0 frame  Maximal: 0 frame` / `LookAround statistics:` / … то же |
| `help` | `You can use the following developer commands:` `mitem, allspell, myspell, mannaking, getdump, setdump, clrdump, allcheat, onlycheat, printid, language, teleport, dragon, allbuilding, punt, guard, prof, stat, maninfo, mapbitmap, mapfill, killtribe, win, mapanim, mem.` / `You can use the following editor commands:` `edit, man, building, missionflag, values, move, destroy, delbld, resource, hero, anim, clearanim, saveanim, pos, canbuild, buildpercent, clear.` / `On realm screen you have different commands!` |
| `maninfo` | `Prints informations about focused or selected man.` (никто не выбран) |
| `mannaking 100` | `Mana of sun sphere : 100.` … `moon`, `stars`, `nature`, `soul` — по 100 |
| `mem` | в окне консоли `Unknown command` (в журнал не попадает: печать изнутри libmvos мимо перехвата) |

## Почему клавиши нет (📖, `theocracy.real` и `libmvos*.so`)
- `Console: ExtiKey set as (14:0x02)` печатает `cVOConsole::SetExitKey(eKeyCode, qualifier)` — это клавиша
  **закрытия**. eKeyCode — индекс в таблице `KeyTableConvert` драйвера `libmvos_keyboard_x.so`
  (1 Escape, 2–11 цифры, 12–37 a–z, 38–49 F1–F12, …): 14 = **C**. Квалификатор (`cConsoleVO::Process`):
  1 = Shift, 2 = **Alt**, 4 = Ctrl. Итого Alt+C закрывает консоль ✅ (проверено).
- Консолей две: чат 0x85c0f80 (окно 40,460,580,100, выход Alt+H) и разработчика 0x85c0fe0 (10,40,460,350, Alt+C;
  на Realm — 170,115,460,350). Открывает консоль только `cVOConsole::Edit`, и в игре он вызывается ровно в одном
  месте: обработчик клавиш провинции, клавиша **V**, объект — чат, и только если поднят флаг сетевой игры
  (`[*0x84c9610 + 0x2c]`, ставится при создании сетевой партии). Консоль разработчика `Edit`/`Show` не получает нигде.
- Обход в `src/env/shim/dspshim.c`: перехват `cScreen::BeginRefresh` (его зовёт главный цикл, тот же поток, что
  и обработка клавиш) и вызов настоящего `Edit__10cVOConsole(0x85c0fe0)` по флагу от SIGURG; перехват
  `cConsole::Print` — копия ответа в stderr. Адрес объекта можно сменить: `out/run --env THEO_CONSOLE_OBJ=0x…`.
- Раньше Alt не доходил вовсе: в раскладке woody-Xvfb нет Alt_L — теперь `oracle-start` добавляет его `xmodmap`.
