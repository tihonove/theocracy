# Этап 60 — разбор замечаний

## 26. Звук ползунка времени

**Итог:** у оригинала ползунок времени Realm при перетаскивании молчит ✅ (запись эталона). В порте звук убран, в обоих
режимах (веб и классика: путь оболочки один).

### Откуда звук в порте (было)
- `port/src/app/sound.ts`, `soundInput`: если `ShellState.sliderDrag` стал задан или снят — событие `{ kind: 'slider', on }`.
- `port/src/sound/index.ts`, `ui` → `case 'slider'`: петля `data/sounds/gadgets/slider3.wav` на сервере интерфейса, пока тянут.
- `sliderDrag` ставит только шкала времени Realm (`port/src/app/shell.ts`: нажали на дорожку `scaleAt` и тянут `scaleAtX`).
  Других ползунков с этим событием нет: ползунки окна Settings без звука ✅ уже с этапа 21 (settings-1), ползунок Trade
  события не шлёт. Ползунка времени в провинции нет: cVOTime (FUN_081ae4d0) создаёт только cRealm 📖.
- Этап 21 оставил звук шкале «❓ не сверено» — по коду (ниже).

### Оригинал: код 📖
- cVOTime (FUN_081ae4d0, `work/1-code-map/decomp/theocracy.real/cVOTime.c`): в нём встроен cVOSlider (+0x16c, пределы
  1…100). Его сервер и cAO (+0x94/+0x98 ползунка = +0x200/+0x204 cVOTime) сначала 0, в конце конструктора — сервер
  интерфейса `DAT_084c9304` и новый cAO с сэмплом `DAT_085c0b00` (= `gadgets/slider3.wav`, по журналу: `ev=load obj=085c0b00`).
- cVOSlider::vslot2 (0x82ceee0): на кадре (сообщение 0x40) PlayLoop, если в этом кадре пришло сообщение бегунка (+0x9c ставит
  cVOSlider::Notify), а в прошлом нет; Stop — наоборот.
- **Почему всё же тишина 📖:** vslot2 до кадрового события 0x40 не доходит. `cVObject::ProcessTree` (libmvos 0x8cb80) зовёт
  vslot2 (vtable+0x10) объекта, только если `(маска +0x54) & тип события ≠ 0`. Маска встроенного ползунка — `0x25`
  (`movw $0x25,0x54(%edi)` по 0x81ae74f; биты 0x01, 0x04, 0x20, без 0x40). Бит 0x40 конструктор ставит только самому cVOTime
  (`orb $0x40,0x54(%edx)` по 0x81aebef, для его собственного vslot2 — пересчёт шкалы по Realm+0x1408). Значит, ветка
  PlayLoop/Stop у ползунка времени недостижима: сервер и cAO заданы, но никто их не запускает. Ползунки окна Settings
  (cRealmMenu, FUN_08166950) устроены так же: сервер и cAO slider3 заданы (+0x94/+0x98 от базы 0x260), маска 0x25 — молчат
  ✅ settings-1 этапа 21.

### Видит ли журнал петли (контроль) ✅
Журнал `--soundlog` перехватывает `cSoundServer::PlayLoop` (libmvos 0x82ba0, строка `ev=loop`;
`stages/21-sound/out/oracle-soundlog.md`). Игра зовёт её через PLT, а LD_PRELOAD перехватывает именно вызовы через PLT.
Ползунок времени зовёт её тем же входом PLT: `0x82cef17: call 804f604 <PlayLoop__12cSoundServerR3cAO@plt>` (objdump
`theocracy.real`). Через этот же вход идут петли, которые журнал записал:
- **тот же сэмпл, петля:** `stages/21-sound/out/records/build-1.sound.log`, строки 63–64:
  `f=518 pf=104 … ev=loop srv=1 ch=4 file=data/sounds/gadgets/slider3.wav L=100 R=100 … ret=0x081a30a4` (выезд боковой
  панели, cVOSidePanel → FUN_081a3070, `0x81a309f: call 804f604 <PlayLoop…@plt>`), стоп — строка 85;
- **этот же прогон:** `f60-26-slider-1/sound.log`, строки 514–516: `ev=loop srv=1 … ambient/siksag2.wav … ret=0x081d5a24`
  (`0x81d5a1f: call 804f604 <PlayLoop…@plt>`).

Значит, если бы ползунок времени запустил петлю, журнал записал бы `ev=loop … slider3`. Тишина в записи — настоящая, и она
сходится с разбором кода (маска 0x25).

### Оригинал: запись эталона ✅
Скрипт `src/slider-oracle.sh` (сценарии `src/slider-time.txt`, `src/slider-time-2.txt`; `out/run menu prophecy province realm
<сценарий> --soundlog`), записи — `work/60-feedback-11/runs/f60-26-slider-{1,2}/`, манифест — `out/oracle-slider.sha256`.

| Прогон | Что делали | Журнал звуков |
|---|---|---|
| f60-26-slider-1 | время стоит (после провинции); бегунок от шкалы 6 вправо (до ~370 px), 1 с держим, обратно, отпустили; щелчок по дорожке; Pause | ни одной строки `slider3`, кроме `ev=load`; за всё время на Realm — только `message1` (сервер игры). Pause при запертом времени — Release без звука (как в порте) |
| f60-26-slider-2 | Pause (время пошло); бегунок мелкими шагами (2–3 px, 40 мс) до правого края, 1 с держим, обратно к левому, отпустили; Pause ещё раз | перетаскивание 8,3–14,7 с — ни одной строки; затем Pause — `f=8701 ev=play srv=0 file=events/button1.wav` (контроль: сервер интерфейса и журнал живы). Сутки Realm за время перетаскивания: 518059 → 518427 — шкала правда менялась |

Кадры `slider-mid.png` (прогон 1) и `slider-right.png` (прогон 2): бегунок сдвинут (середина и правый край).

### Что исправлено
- `port/src/app/sound.ts`: `soundInput` больше не шлёт `slider` (шкала времени Realm молчит). Событие `slider` модуля звука
  (`port/src/sound`) не тронуто — его просто никто не шлёт. Симуляция не менялась (это звук, слой «вид»).
- Тесты: `port/tests/feedback-60-26.test.ts` (оболочка: начали/тянем/отпустили — пусто; AppSession классика и веб 1280:
  бегунок туда и обратно — команды timeScale есть, `play`/`loop` и `slider3` нет); `port/tests/sound/webaudio.test.ts` —
  ожидание поправлено на пустое; e2e `port/tests/e2e/feedback-60-26-game.spec.ts` — `/play.html?classic` и `/play.html?web`
  (окно 1920×1080): журнал звуков страницы без `slider3` и без запусков на сервере интерфейса, контроль — Pause даёт `button1`.
