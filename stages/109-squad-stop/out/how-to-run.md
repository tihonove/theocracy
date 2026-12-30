# Как запустить и посмотреть

Правки поведения в этапе нет: порт совпал с эталоном (`research.md`). Добавлены сцены, тесты и слово в адресе лаборатории.

## Посмотреть в лаборатории
Дев-сервер: `cd port && npm run dev -- --port 5620`. Адрес сам входит в провинцию 25, шлёт отряд в марш и на такте 54 отдаёт
приказ. Открыть и нажать «пуск» (или «шаг: 1 такт»):

`http://localhost:5620/?view=play&modules=economy=original,combat=original,magic=original&state=built/s109-march&t=54&cmd=enterProvince:province=25&cmd=2@manMove:tribe=0,province=25,men=1643.,x=151,y=254&cmd=54@menOrder:tribe=0,province=25,men=1643.,order=stop,code=20`

| Состояние | Что видно |
|---|---|
| `built/s109-march` | врага нет; командир встал, часть отряда уходит вперёд, к цели марша |
| `built/s109-foe-far` | 4 мечника врага за проходом; в бой вступают постепенно |
| `built/s109-foe-near` | враг у выхода из прохода, встреча при растянутом строе |

- Hold вместо Stop: `order=holdpos,code=22`. Другой момент — число перед `@menOrder`.
- Клавиш и мыши вид `play` лаборатории не слушает. Чтобы нажать s / h самому: «сохранить .tsg», затем на
  `http://localhost:5620/play.html` «свой .tsg в слот» → Load → правый щелчок по провинции 25.

## Тесты (из `port/`)
`npx vitest run tests/squad-stop-109` — около 10 с.

| Файл | Что проверяет |
|---|---|
| `squad-stop-109-oracle.test.ts` | 7 записей эталона: люди, приказы, HP, ГСЧ по кадрам. Нужен `big.tsg`; есть полные записи — сверяет и их |
| `squad-stop-109.test.ts` | правила: куда собираться, раздача врагов, кто отвечает на удар |
| `squad-stop-109-input.test.ts` | сколько команд дают кнопка и клавиша |
| `squad-stop-109-lab.test.ts` | состояния каталога открываются по адресу из описания |

Перед слиянием — `npm run check:ci -- --maxWorkers=2` и `npm run check:sim` под блокировкой (`stages/79-check-sim/out/how-to-run.md`).

## Пересоздать записи и выжимку (из корня)
```
ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/109-squad-stop/src/oracle109.py setup
ORACLE_LOCK_TIMEOUT=10800 python3 -I stages/109-squad-stop/src/oracle109.py run stop-far hold-far stop-near hold-near stop-none stop-held stop-spam
python3 -I stages/109-squad-stop/src/oracle109.py manifest
python3 -I stages/109-squad-stop/src/digest109.py
```
Записи — `~/workspace/theocracy/work/109-squad-stop/oracle/`, в git только суммы и выжимка. Новая съёмка даст другие номера
кадров; тогда поправить `FIRST_SWING` и `RNG_OFF` в тесте.
