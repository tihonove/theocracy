# Как посмотреть бой (этап 8)

Всё — из `port/`. Установка и файлы игры — как в [`stages/5-core/out/how-to-run.md`](../../5-core/out/how-to-run.md)
(`npm ci`; каталог игры эталона находится сам, иначе `THEO_GAME_DIR`).

```sh
cd port && PORT=5185 npm run dev   # дев-сервер ветки stage/8-combat; после приёмки — main, порт 5180 (окно play)
```

Коротко: (1) лаборатория `/?view=combat&state=built/fight-5v5&modules=combat=original&cmd=enterProvince:province=25` —
бой 5 на 5, «▶ пуск» — дерутся; (2) `/play.html` — Prophecy, выделить своего воина, правая кнопка — идёт; (3) проверки ниже.

## 1. Лаборатория: вид `combat` — бой в провинции

Слева — кадр провинции (вид этапа 6) **с боем**: люди листают анимации действий (ходьба, удар, выстрел, смерть — по шагу
анимации живого состояния), летят стрелы/копья/ядра; справа — боковая панель этапа 14: выделен один — панель человека
(cVOSelectedMan: имя, портрет, полосы XP/HP/ST/ATT/DEF, предметы, кнопки), несколько — панель группы. Числа панелей — поля
человека в ядре (их меняет бой). Под кадром после конца боя — **окно итогов** (cVOBattleStat). Справа от кадра — кнопки и
таблицы:

| таблица | что |
|---|---|
| `#cb-head` | провинция, владелец, реализация боя (`original`/`stub`), такт, открыта ли провинция, исход партии |
| `#cb-battle` | состояние боя провинции: враги есть, бой идёт, конец, кадров до конца, флаг конца, потери, снимок «до», снарядов в полёте |
| `#cb-men` | люди: #, племя, каста, клетка, HP/max, ST/max, ATT, DEF, XP, doing (стоит/идёт/удар/выстрел/умирает), mode/status, цель, приказ, здание, предметы; выделенные — строки `sel` |
| `#cb-events` | журнал: `manHit`, `manDied`, `itemsLost`, `battleBegin`, `battleEnd`, `surrender`, `outcome`, `buildingOwner`, `provinceOwner`, `manCaste`, `itemDropped`, `itemPicked`, `itemWarning`, вход/выход, `warning`, `unhandled` |

**Приказы.** На кадре: левая кнопка — выделить своего (Shift — добавить/убрать); **правая** — приказ выделенным: по
**клетке ног** врага — «атаковать» (`manAttack`), по лежащему предмету — «подобрать» (`manPickUp`), по постройке — «в здание» (`manToBuilding`; чужая — захват), иначе —
«идти» (`manMove`; нескольким без командира — каждому своя клетка, групповой приказ FUN_081c0fb0). Кнопки: «войти в
провинцию» / «выйти в Realm», «стоять» (`manStop`), «охранять» (`manGuard`), «Guard» (strict), «выйти из здания»
(`manLeave`), «выделить своих бойцов», «снять выделение». Каждая команда пишется в адрес (`cmd=такт@тип:…,men=1643.1644.`)
— ссылка воспроизводит сценарий. Шаги — штатные кнопки лаборатории (пуск, шаг, скорость).

Адрес: `view=combat`, `state`, `t`, `modules`, `cmd=…`; `men=1,2` — выделение (по умолчанию: есть враги — свои бойцы,
нет — последний добавленный свой, у отряда — командир); `x`, `y` — камера (по умолчанию — центр выделенных), `prov`.
Бой идёт только в **открытой** провинции — в адресах ниже первая команда `enterProvince`.

### Адреса (каждое состояние этапа; `M = &modules=combat=original&cmd=enterProvince:province=25`)
| состояние | адрес | что видно |
|---|---|---|
| `move-open` | `/?view=combat&state=built/move-open` + M | мечник на поле; правой кнопкой в любое место — идёт по пути |
| `move-around-building` | `/?view=combat&state=built/move-around-building` + M | раб у храма; приказ за храм — обходит постройку |
| `move-forest` | `/?view=combat&state=built/move-forest` + M | копейщик; через лес — медленнее |
| `move-squad` | `/?view=combat&state=built/move-squad` + M | выделен командир Comm1; приказ — подчинённые идут за ним |
| `move-enter-building` | `/?view=combat&state=built/move-enter-building` + M | раб; правой кнопкой по складу — входит (строка: здание), «выйти из здания» |
| `fight-1v1` | `/?view=combat&state=built/fight-1v1` + M + `&play=1&speed=4` | мечник против мечника; удары, смерть, окно итогов |
| `fight-5v5` | `/?view=combat&state=built/fight-5v5` + M + `&play=1&speed=4` | 5 на 5; панель группы |
| `fight-archers` | `/?view=combat&state=built/fight-archers` + M + `&play=1` | лучники стреляют — стрелы в полёте |
| `fight-10v10` | `/?view=combat&state=built/fight-10v10` + M + `&play=1&speed=4` | смешанный бой: мечники, лучники, копейщики |
| `fight-cannon` | `/?view=combat&state=built/fight-cannon` + M + `&play=1` | пушка по толпе: ядра |
| `fight-hero-item` | `/?view=combat&state=built/fight-hero-item` + M + `&play=1` | герой с Axe of Nature (значок предмета) против трёх |
| `squad-march` | `/?view=combat&state=built/squad-march` + M | отряд: командир Comm1 и 5 мечников в строю (выделен командир); правой кнопкой — марш: подчинённые Follow, «в ногу», строй сохраняется |
| `squad-vs-squad` | `/?view=combat&state=built/squad-vs-squad` + M + `&play=1&speed=4` | отряд против отряда: подчинённые дерутся (mode 4), командир в охране |
| `capture-palace` | `/?view=combat&state=built/capture-palace` + M | игрок сдался (здания — племени 1); мечник: правой кнопкой по дворцу — идёт, дворец становится племени игрока (событие `buildingOwner` в `#cb-events`) |
| `last-defender` | `/?view=combat&state=built/last-defender` + M + `&play=1&speed=4` | свой мечник с HP 20 против двух: гибнет → окно итогов «Defeat» → выход в Realm → исход `lost` (GAME OVER) в `#cb-head` |
| `surrender-fight` | `/?view=combat&state=built/surrender-fight` + M + `&play=1&speed=4` | мечник с Axe of Nature против раненого (HP 39): враг сдаётся — событие `surrender`, становится рабом игрока |

С приказом: `/?view=combat&state=built/move-open&modules=combat=original&cmd=enterProvince:province=25&cmd=1@manMove:tribe=0,province=25,men=1643.,x=117,y=234&play=1`
(номер «консольного» человека — в таблице `#cb-men`). Без `modules=combat=original` — заглушка боя: люди стоят, приказы `unhandled`.
Остальные модули (экономика, магия, Realm, ИИ, миссии) в этих адресах — заглушки; каждое состояние × вид проверяют
`tests/combat-lab.test.ts` (node) и e2e `tests/e2e/combat-lab.spec.ts` «каждое состояние этапа открывается».

**Правая кнопка по лежащему предмету** (cMitemObj — выпадает с убитого, у которого был предмет) — «подобрать» (`manPickUp`):
выделенный идёт к предмету и берёт его (не больше двух; раб и животные — предупреждение).

## 2. Лаборатория: вид `battle-stat` — окно итогов боя
`/?view=battle-stat&state=built/fight-10v10` — окно cVOBattleStat (фон победы/поражения, доска, 7 категорий × «до/после» для
своих и врагов, Ok). Боя не было — «до» = «после» = сейчас; `&win=0` — «Defeat». После боя:
`/?view=battle-stat&state=built/fight-1v1&modules=combat=original&cmd=enterProvince:province=25&t=300` — снимки боя.
Кадр совпадает с эталоном **100 %** (14 кадров: `summary.png` боёв B1, B2, B5, B6 и 4 кадра досъёмки).

## 3. Игра: `/play.html` — бой включён
<http://localhost:5185/play.html> — набор модулей по умолчанию `economy=original,combat=original` (`PLAY_MODULES`);
`?modules=economy=original` — без боя, `?modules=economy=stub` — без экономики и боя.
- Prophecy → Ok → провинция 25. **Пробел** (кнопка sp) — боковая панель. Левая кнопка по своему воину или рамка — выделение,
  панель человека/группы с его числами. **Правая кнопка** (ближний вид): по клетке ног врага — атаковать, по предмету — подобрать, по постройке — в
  здание, по земле — идти (группе — каждому своя клетка). Носильщики экономики ходят тем же путём.
- Бой: окно итогов после конца боя (провинция стоит, пока открыто; Return/Ok — закрыть), затем выход в Realm (как у
  оригинала). Партия проиграна — окно **GAME OVER** (cVOMissionInfo: «Defeat!», свиток, Ok/Pause/Replay; Ok — в меню);
  кадр совпадает с эталоном 100 %. Врагов в провинции 25 в начале Prophecy нет (армии приходят с ИИ — этап 11), поэтому
  на странице бой пока не случается сам; путь «Load сохранения с боем → вход → приказ → итоги → GAME OVER» проходит тест
  `tests/combat-game.test.ts` (то же приложение в node), а смотреть бой глазами — в лаборатории (раздел 1).
- Панель человека/группы: «стоп» и «держать позицию» — `menOrder` (исполняет модуль боя); **GROUP / UNGROUP** — `menGroup`
  (выделить командира и бойцов рамкой, пробел — панель, GROUP: отряд; дальше правой кнопкой ведёт командир). Правая кнопка
  по лежащему предмету — подобрать. «promote»/«demote» панели — не бой (экономика).

## 4. Проверки
```sh
cd port
npx vitest run tests/combat-lab.test.ts tests/combat-game.test.ts            # вид, действия, адрес, страница игры (node)
npx vitest run tests/combat-routes-oracle.test.ts tests/combat-battles-oracle.test.ts tests/combat-end.test.ts tests/combat-squad.test.ts tests/combat-capture.test.ts --silent=false   # против записей эталона
THEO_FULL=1 npx vitest run tests/combat-routes-oracle.test.ts tests/combat-battles-oracle.test.ts   # все повторы и длинные маршруты
npx vitest run tests/combat-battlestat-frames.test.ts tests/combat-gameover-frames.test.ts tests/combat-panels-frames.test.ts  # кадры против эталона
E2E_PORT=5240 npx playwright test tests/e2e/combat-lab.spec.ts tests/e2e/combat-game.spec.ts   # браузер
```
Кадры эталона — `~/workspace/theocracy/work/8-combat/{battles,gameover,panels}` (манифест `out/manifest-scenarios.sha256`);
нет их — сверка кадров пропускается.
