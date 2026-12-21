# Допущения всех этапов — сводный список

Собрано скриптом `stages/49-playthrough-3/src/gen-assumptions-all.ts` из `out/assumptions.md` этапов 5–55 — не править руками (раздел «Самое важное» — `src/assumptions-player.md`). Пометки: ✅ сверено в эталоне, 📖 только по коду, ❓ предположение; счётчики — число пометок в документе этапа. Документа нет у этапов: 42, 43, 44, 45, 46.

## Самое важное для играющего

Что в порте заметно отличается от оригинала, сделано по предположению (❓) или с эталоном не сверено — по `assumptions.md`
этапов 5–55 (состояние на конец спринта 5). Подробности — в разделах этапов ниже и по ссылкам. Раздел ведёт этап 49
(`stages/49-playthrough-3/src/assumptions-player.md`); прежние выпуски — сводки этапов 13 (спринт 3) и 30 (спринт 4).

**Снято в спринте 4** (сводка этапа 30): звук (21) и музыка с CD (22); дракон М6, лодка испанцев, молния, Wonderbow (23); окно
еды, Days left, предупреждения, полоса сообщений, выезд боковой панели, палатка лагеря (24, 31); анимации карты и построек (25);
бой кадр в кадр на 7 записях (26); 33 заклинания кадр в кадр (27); миссии 2–12, голод, победа, поражение, испанцы (28); строй,
группы и TeamHandler (32); титры после YOU WIN (30); замечания человека 1–20 (29, 33–38).

**Снято в спринте 5** (сделано и сверено с эталоном):
- **Вход и выход из провинции** (этапы 39, 50): работники при входе в своих постройках или идут носильщиками, строители готовой
  школы — у неё, доигрывание подбора предмета и входа в постройку при выходе, палатки при смене владельца нейтральные
  (`stages/39-province-enter/out/how-to-run.md`); воин в чужой постройке через 0,5–2 с сам выходит, носильщики трогаются не
  все разом, «−» постройки выводит вошедшего первым, «труба» кнопок панели (`stages/50-province-enter-2/out/assumptions.md`,
  п. 10–16). Частота кадров провинции 12 в секунду — верна по коду (`cProvince::Do`), 30 у эталона под `out/run` — артефакт
  Linux-сборки (там же, п. 14).
- **Оболочка** (этап 40): звуки кнопок и событий, подсказки полосы Realm и окна торговли, подсветка провинции под отрядом,
  прокрутка списка отрядов и ползунки TeamHandler, автоповтор Tharm1 и «−» касты, второй спрайт Stars3, заклинание правой
  кнопкой в дальнем виде (`stages/40-shell-tails-3/out/assumptions.md`).
- **Досверка** (этапы 41, 51): мирное присоединение (замечание 13), успех миссий с наградами, стена М11 (пролом, проходимость и
  анимация обрушения), туман в М3, ягуары Nature6, магия на отряд (`stages/41-verify-tails/out/assumptions.md`, «Снято»);
  расстановка в рамке края мира М7/М8 (misi008 60 из 60), автобой с флагом 1 (победа и поражение), счёт тумана по событиям,
  туман у целей заклинаний и курсора, призрак неквадратной постройки, ягуары логова в отряде
  (`stages/51-verify-tails-2/out/assumptions.md`, «Снятые и опровергнутые»).
- **Логово лам** (этап 47, замечание 21): обучение погонщика, прирост лам, места логова, выход отрядом при входе в провинцию
  (`stages/47-feedback-9/out/assumptions.md`, п. 1–4, 6–8).

**Нет совсем**
- **Ролики** (`josda.mpg`, `end.mpg`) не проигрываются — так решено для порта; вместо них текст брифинга.
- **Exit** главного меню ничего не делает ❓ (этап 6); Tutorials, Chronicles, Multiplay, Help, Credits, Intro — тоже (так
  задумано: только Prophecy и Load).
- **Свой ИИ** (этапы 43–46) откатан из `main` и отложен человеком до подтверждения оригинала; в игре только оригинальный ИИ
  (`sprints/sprint-5.md`, решение 2026-12-01; наработка — тег `s5-43-ai2-design`).
- **Своё порта, не из оригинала:** на `/play.html` под экраном — «свой .tsg в слот» (этап 30), переключатели веб-режима (ниже).

**Веб-режим `/play.html` — нарочно не как у оригинала** (решение человека 2026-12-02; как было — `/play.html?classic`)
- Плавная прокрутка провинции каждый кадр браузера; скорости — установившийся шаг оригинала × 12 кадров/с 📖, разгон, предел
  шага и порог остановки — свои ❓ (`stages/52-smooth-scroll/out/assumptions.md`, `differences.md`).
- Кадр во всё окно, широкий обзор провинции (ширина 800–1440 ❓ своё), чёрные поля у экранов 800×600, полный экран Alt+Enter,
  захват курсора; под Province Info, окном построений и итогами боя прокрутка правым краем не работает
  (`stages/53-wide-screen/out/assumptions.md`; 5 вопросов человеку — `sprints/sprint-5.md`, «Вопросы человеку»).
- Сглаживание при увеличении: по умолчанию «ровные пиксели» (`area`), переключатель под кадром; скорость WebGL на настоящей
  видеокарте не замерена ❓ (`stages/55-scale-filter/out/assumptions.md`); замечание 22 ждёт оценки человека (`sprints/bugs.md`).

**Звук и музыка — по предположению или не сверено**
- Звук (этап 21, оболочка — этап 40): громкость, панорама, каналы сверены журналом эталона ✅; звуки оболочки — строка в строку
  вне боя и магии ✅. По предположению ❓: горячие клавиши прочих кнопок, звук выбора не мышью, порядок стопа при выходе из
  провинции (`stages/40-shell-tails-3/out/assumptions.md`). Партия этапа 49 против эталона: из 13 отклонений этапа 30 осталось 5,
  новых нет — З-3 (граница кадра записи ввода) и З-10 (интервал сообщений Realm по реальному времени) — не порт, М-1 — снимок
  памяти эталона, З-6 (громкость фона в кадре конца боя) и Б-1 — этап 42, остановлен
  (`stages/49-playthrough-3/out/scenarios.md`, «Отклонения»).
- Музыка (этап 22): окна миссий — только по коду 📖; ползунок громкости CD в Settings — своё место порта ❓; Safari старше 18.4
  музыку с сервера не играет ❓.

**Упрощено**
- Скорость разгона ящиков ▲/▼ (Storage Limit, груз каравана, Trash, обучение) — по кадру браузера ❓, у оригинала зависела от
  машины; шаги разгона = оригиналу ✅ (`stages/40-shell-tails-3/out/assumptions.md`; вопрос человеку).
- Ctrl/Alt + цифра (группы) браузер может перехватывать — обход Shift ❓ (этап 34; вопрос человеку).
- Остаток «трубы» кнопок при входе в другую провинцию и при Load отбрасывается ❓ (`stages/50-province-enter-2/out/assumptions.md`,
  п. 12; вопрос человеку).
- Анимации (этап 25): фаза слоёв построек и воды может отличаться; вспышки пушки и мушкетёра кадром не сверены ❓.

**Может играться иначе (с эталоном не сверено или расходится)**
- **Бой кадр в кадр до конца** не доведён: этап 42 остановлен человеком 2026-12-02 (`sprints/sprint-5.md`); b32 — эталон 2358
  кадров, порт 2369, последние ~300 кадров расходятся ❓ (Б-1, этап 30); ГСЧ визита в провинцию в сценах миссий расходится
  (`stages/51-verify-tails-2/out/scenarios.md`, «Остаток», п. 1).
- **Остаток этапа 51** — 13 пунктов, не заведены (`sprints/sprint-5.md`, «Предложенные этапы»): по коду 📖 — отряд хозяина
  ягуаров у ИИ, командир в постройке, Escape и третьи племена при Emulate, порядок окон при выходе по флагу, круги Nature1,
  Nature4/Soul6 при исчезнувшей жертве, туман у края карты; **тактический ИИ порта уводит стоящие чужие отряды мечников, у эталона
  консольные отряды стояли** ❓ (`stages/51-verify-tails-2/out/scenarios.md`, «Остаток», п. 8).
- **Логово лам**: какая из лам займёт освободившееся место и клетки лам в первые 12 кадров входа зависят от ГСЧ — сдвиг на 1–3
  кадра ❓ (`stages/47-feedback-9/out/assumptions.md`, п. 9); в веб-режиме логово проверено дымом на готовых
  состояниях ✅ (`feedback-47-web-game.spec.ts`), щелчки по логову и «+» панели в широкой раскладке — нет.
- **Вход в постройку**: учёт мест у работников экономики и боевого ИИ — только по коду 📖 (вопрос человеку); экономика не
  отказывает во входе «враги + постройка-выход» ❓ (`stages/50-province-enter-2/out/assumptions.md`, п. 11).
- **Замечание 12** спринта 4 (приказы в дальнем виде F2) не воспроизвелось — ждёт шагов или `.tsg` человека
  (`sprints/sprint-5.md`, «Вопросы человеку»).
- **Камера входа** (этап 29): вход к своим из вида «карта» и камера в сохранении провинции — ❓.
- Клавиши скорости при осаде не проверены ❓; место высадки испанцев сверено на одном раскладе ✅, прочие — по коду 📖 (этап 28).

## Оглавление

| этап | файл | ❓ | 📖 | ✅ |
|---|---|---|---|---|
| [5-core](#этап-5-core) | [`stages/5-core/out/assumptions.md`](../../../stages/5-core/out/assumptions.md) | 152 | 44 | 26 |
| [6-shell](#этап-6-shell) | [`stages/6-shell/out/assumptions.md`](../../../stages/6-shell/out/assumptions.md) | 104 | 10 | 16 |
| [7-economy](#этап-7-economy) | [`stages/7-economy/out/assumptions.md`](../../../stages/7-economy/out/assumptions.md) | 129 | 53 | 42 |
| [8-combat](#этап-8-combat) | [`stages/8-combat/out/assumptions.md`](../../../stages/8-combat/out/assumptions.md) | 157 | 44 | 43 |
| [9-magic](#этап-9-magic) | [`stages/9-magic/out/assumptions.md`](../../../stages/9-magic/out/assumptions.md) | 190 | 92 | 115 |
| [10-realm](#этап-10-realm) | [`stages/10-realm/out/assumptions.md`](../../../stages/10-realm/out/assumptions.md) | 52 | 9 | 6 |
| [11-ai](#этап-11-ai) | [`stages/11-ai/out/assumptions.md`](../../../stages/11-ai/out/assumptions.md) | 31 | 6 | 8 |
| [12-missions](#этап-12-missions) | [`stages/12-missions/out/assumptions.md`](../../../stages/12-missions/out/assumptions.md) | 67 | 13 | 25 |
| [13-playthrough](#этап-13-playthrough) | [`stages/13-playthrough/out/assumptions.md`](../../../stages/13-playthrough/out/assumptions.md) | 20 | 4 | 2 |
| [14-panels](#этап-14-panels) | [`stages/14-panels/out/assumptions.md`](../../../stages/14-panels/out/assumptions.md) | 136 | 37 | 38 |
| [15-economy-panels](#этап-15-economy-panels) | [`stages/15-economy-panels/out/assumptions.md`](../../../stages/15-economy-panels/out/assumptions.md) | 11 | 5 | 8 |
| [16-panels-rest](#этап-16-panels-rest) | [`stages/16-panels-rest/out/assumptions.md`](../../../stages/16-panels-rest/out/assumptions.md) | 39 | 15 | 14 |
| [17-ai-tactics](#этап-17-ai-tactics) | [`stages/17-ai-tactics/out/assumptions.md`](../../../stages/17-ai-tactics/out/assumptions.md) | 31 | 9 | 10 |
| [18-feedback](#этап-18-feedback) | [`stages/18-feedback/out/assumptions.md`](../../../stages/18-feedback/out/assumptions.md) | 6 | 5 | 1 |
| [19-frame-pacing](#этап-19-frame-pacing) | [`stages/19-frame-pacing/out/assumptions.md`](../../../stages/19-frame-pacing/out/assumptions.md) | 2 | 2 | 0 |
| [20-fixes](#этап-20-fixes) | [`stages/20-fixes/out/assumptions.md`](../../../stages/20-fixes/out/assumptions.md) | 8 | 0 | 1 |
| [21-sound](#этап-21-sound) | [`stages/21-sound/out/assumptions.md`](../../../stages/21-sound/out/assumptions.md) | 59 | 25 | 25 |
| [22-music](#этап-22-music) | [`stages/22-music/out/assumptions.md`](../../../stages/22-music/out/assumptions.md) | 21 | 8 | 10 |
| [23-mechanics](#этап-23-mechanics) | [`stages/23-mechanics/out/assumptions.md`](../../../stages/23-mechanics/out/assumptions.md) | 26 | 11 | 15 |
| [24-ui-tails](#этап-24-ui-tails) | [`stages/24-ui-tails/out/assumptions.md`](../../../stages/24-ui-tails/out/assumptions.md) | 41 | 33 | 43 |
| [25-animations](#этап-25-animations) | [`stages/25-animations/out/assumptions.md`](../../../stages/25-animations/out/assumptions.md) | 31 | 15 | 11 |
| [26-battle-exact](#этап-26-battle-exact) | [`stages/26-battle-exact/out/assumptions.md`](../../../stages/26-battle-exact/out/assumptions.md) | 15 | 4 | 5 |
| [27-verify-magic](#этап-27-verify-magic) | [`stages/27-verify-magic/out/assumptions.md`](../../../stages/27-verify-magic/out/assumptions.md) | 15 | 15 | 12 |
| [28-verify-late](#этап-28-verify-late) | [`stages/28-verify-late/out/assumptions.md`](../../../stages/28-verify-late/out/assumptions.md) | 9 | 2 | 10 |
| [29-feedback-2](#этап-29-feedback-2) | [`stages/29-feedback-2/out/assumptions.md`](../../../stages/29-feedback-2/out/assumptions.md) | 6 | 2 | 0 |
| [30-playthrough-2](#этап-30-playthrough-2) | [`stages/30-playthrough-2/out/assumptions.md`](../../../stages/30-playthrough-2/out/assumptions.md) | 8 | 5 | 8 |
| [31-ui-tails-2](#этап-31-ui-tails-2) | [`stages/31-ui-tails-2/out/assumptions.md`](../../../stages/31-ui-tails-2/out/assumptions.md) | 30 | 21 | 32 |
| [32-teamhandler](#этап-32-teamhandler) | [`stages/32-teamhandler/out/assumptions.md`](../../../stages/32-teamhandler/out/assumptions.md) | 22 | 19 | 39 |
| [33-feedback-3](#этап-33-feedback-3) | [`stages/33-feedback-3/out/assumptions.md`](../../../stages/33-feedback-3/out/assumptions.md) | 11 | 7 | 4 |
| [34-feedback-4](#этап-34-feedback-4) | [`stages/34-feedback-4/out/assumptions.md`](../../../stages/34-feedback-4/out/assumptions.md) | 11 | 3 | 5 |
| [35-feedback-5](#этап-35-feedback-5) | [`stages/35-feedback-5/out/assumptions.md`](../../../stages/35-feedback-5/out/assumptions.md) | 11 | 5 | 2 |
| [36-feedback-6](#этап-36-feedback-6) | [`stages/36-feedback-6/out/assumptions.md`](../../../stages/36-feedback-6/out/assumptions.md) | 7 | 8 | 3 |
| [37-feedback-7](#этап-37-feedback-7) | [`stages/37-feedback-7/out/assumptions.md`](../../../stages/37-feedback-7/out/assumptions.md) | 6 | 0 | 1 |
| [38-feedback-8](#этап-38-feedback-8) | [`stages/38-feedback-8/out/assumptions.md`](../../../stages/38-feedback-8/out/assumptions.md) | 8 | 9 | 6 |
| [39-province-enter](#этап-39-province-enter) | [`stages/39-province-enter/out/assumptions.md`](../../../stages/39-province-enter/out/assumptions.md) | 6 | 1 | 2 |
| [40-shell-tails-3](#этап-40-shell-tails-3) | [`stages/40-shell-tails-3/out/assumptions.md`](../../../stages/40-shell-tails-3/out/assumptions.md) | 22 | 12 | 7 |
| [41-verify-tails](#этап-41-verify-tails) | [`stages/41-verify-tails/out/assumptions.md`](../../../stages/41-verify-tails/out/assumptions.md) | 31 | 25 | 23 |
| [47-feedback-9](#этап-47-feedback-9) | [`stages/47-feedback-9/out/assumptions.md`](../../../stages/47-feedback-9/out/assumptions.md) | 7 | 3 | 10 |
| [48-feedback-10](#этап-48-feedback-10) | [`stages/48-feedback-10/out/assumptions.md`](../../../stages/48-feedback-10/out/assumptions.md) | 7 | 4 | 2 |
| [49-playthrough-3](#этап-49-playthrough-3) | [`stages/49-playthrough-3/out/assumptions.md`](../../../stages/49-playthrough-3/out/assumptions.md) | 8 | 1 | 4 |
| [50-province-enter-2](#этап-50-province-enter-2) | [`stages/50-province-enter-2/out/assumptions.md`](../../../stages/50-province-enter-2/out/assumptions.md) | 15 | 28 | 16 |
| [51-verify-tails-2](#этап-51-verify-tails-2) | [`stages/51-verify-tails-2/out/assumptions.md`](../../../stages/51-verify-tails-2/out/assumptions.md) | 47 | 28 | 22 |
| [52-smooth-scroll](#этап-52-smooth-scroll) | [`stages/52-smooth-scroll/out/assumptions.md`](../../../stages/52-smooth-scroll/out/assumptions.md) | 3 | 1 | 3 |
| [53-wide-screen](#этап-53-wide-screen) | [`stages/53-wide-screen/out/assumptions.md`](../../../stages/53-wide-screen/out/assumptions.md) | 15 | 0 | 0 |
| [54-e2e-stable](#этап-54-e2e-stable) | [`stages/54-e2e-stable/out/assumptions.md`](../../../stages/54-e2e-stable/out/assumptions.md) | 5 | 6 | 1 |
| [55-scale-filter](#этап-55-scale-filter) | [`stages/55-scale-filter/out/assumptions.md`](../../../stages/55-scale-filter/out/assumptions.md) | 5 | 0 | 0 |
| **всего** | 46 документов | 1643 | 649 | 676 |

<a id="этап-5-core"></a>

## Этап 5-core

Источник: [`stages/5-core/out/assumptions.md`](../../../stages/5-core/out/assumptions.md).

### Этап 5 — допущения

Всё, что взято с ❓ или не сверено с эталоном. Пометки: ✅ эталон / 📖 код (декомпилят, дизассемблер, документы этапов 1–4) /
❓ предположение. **Правило чтения:** всё в коде `port/src`, `port/states` с пометкой 📖 или без пометки — **не сверено с
эталоном**, кроме перечисленного в разделе «Что сверено с эталоном». Строки кода с ❓ перечислены в последнем разделе
(генерируется, тест `port/tests/assumptions.test.ts`).

#### Что сверено с эталоном ✅
Только это (остальное — 📖/❓):
- **Байты сохранения:** `запись(чтение(x)) ≡ x` на 9 `init.dat` и всех `.tsg` из `work/` (213+; прогоны эталона и копии
  этапа 3); «загрузка → сохранение» оригинала = порт с 0x40 на 8 состояниях × 2 цикла + 3 свежих прогона (С1–С3, С7, С10);
  `init.dat` → новая партия → сохранение: список изменённых полей фиксирован (С6). См. [scenarios.md](../../5-core/out/scenarios.md).
- **Поля против экрана** (25 наборов «состояние × кадр», 9 состояний, С8): дата `realm.day` (`formatDay`), казна
  `tribes[0].jewel`, «Stored» ×6, «Storage capacity», люди по кастам (живые), постройки по типам (готовые); мана
  `tribes[0].mana` — ответ консоли `mannaking` (С9); +20 рабов = «20 men created» (С9).
- **Календарь:** старт 1419/07/04, месяцы 13…19, 1419/19/05 → 1420/01/01 (`verified.md` п. 4); 10 суток за 10 с
  при 1000 мс/сутки (п. 3); время стоит после загрузки (п. 7); `msPerDay` = 1000 во всех образцах.
- **Параметры:** 933 значения = колонка `effective` `params.tsv` — её считал этап 4 по коду (📖), с экраном не сверено.
- **`.gamesettings`** (С5): 78 байт пишутся/читаются; value51 = Scroll Speed (80 → 200); загрузка берёт +0x51 из настроек (Д-20).

#### Сохранение (`port/src/core/save/`)
- **Раскладка потока** — по загрузчику этапа 2 (`savestate`, 📖 декомпилят; уровень 2 ✅ — границы родных Read). Порт её
  не перепроверял по коду, проверена тождеством записи на всех образцах (выше).
- **Не встречались в данных** (раскладка только 📖, проверена записью ↔ чтением собранных кодом объектов): сообщения панели
  (`BarMsg`, все 6 типов), `cMitemObj` с предметом на земле, `cUnitCMD*`, Armourer, Bossbld, Jaguarlair/Lamal, сетки человека
  в части каст. `cRealmUnit` встречается в части `.tsg` (по одному).
- Строки (`cMsgString`, метки классов) всегда кончаются `\0` — проверяется при чтении, иначе ошибка ❓ (в образцах так).
- **Учёт байтов** (`readSaveWithStats`, `init.dat` и `save00.tsg`, по 550 831 байт): именованные поля 337 114 (61,2 %), служебные
  (счётчики, метки, флаги «есть», `\0`, сигнатура) 16 194 (2,9 %), разобрано без смысла 194 531 (35,3 %), непрозрачно 2992 (0,5 %,
  `cSpellStat`). «Именованное» = есть имя по `structs.md` (📖), не значит «сверено». Поля `unk*` и непрозрачные переносятся как есть.
- **Д-1 повторён ✅:** загрузка оригинала переворачивает порядок членов каждого отряда (`cManList::Load` FUN_08147540 📖);
  порт — `loadNormalize`, применяется в `loadGame`. Заголовок 0x00–0x3f после `\0` (мусор памяти оригинала) не повторяем:
  порт пишет имя + `\0` + нули (`withTitle`) или заголовок как прочитан; имя + `\0` совпадают побайтно (тест С1).
- Ошибка оригинала, которую порт **не повторяет**: повторная загрузка в том же процессе удваивает `enterPositions` провинций (С5, Y2).

#### Имена полей и числа «как на экране» (`save/types.ts`, `query.ts`)
- **Имена полей** — по `stages/4-balance/out/structs.md` (📖); сверено с экраном только перечисленное выше.
- ❓ `gameInfo.playerTribe` (+0x2d): в `.tsg` 0 ✅, в `init.dat` 7 — значение редактора; игрок в Prophecy — племя 0.
- ❓ `realm.msPerDay` (+0x1408): имя по `time.md` (📖 «пишется в сохранение»), значение 1000 во всех образцах; что это то же поле,
  которое меняет ползунок, — не сверено (шкалу в сохранениях эталона не меняли).
- ❓ Индексы ресурсов 4 и 5 = золото, нефрит (в `structs.md` названы 0–3 и 6); `RESOURCE_NAMES` в `query.ts`. На экране сверены только нули.
- ❓ Порядок пар в пирамиде: `(victimsLeft[i], manaPerVictim[i])` чередуются; хвост пирамиды 3×u32 (`manaClock`, `sacrificePeriod`, ?) — без имён.
- ❓ У шахт первое поле добавки — `progress` (+0x18c), второе — `deposit` (+0x188, 📖; 6000 у каменоломни — то же, что у этапа 4).
- ❓ `cAIProvince` (22 байта в потоке): имена `army, armyRemainder, days, capitalArmy, fadeDays, realmUnit, transferTimer` — по порядку
  полей объекта, не по коду записи; в учёте байтов — «без смысла», кроме `realmUnit`.
- ❓ `Man.heroId` у `Comm1` — каста подчинённых (`structs.md`); `Man.voidPosReason` читается одним байтом при int-поле.
- ❓ `Man.casteField` = `caste` — ✅ для людей игрока в `init.dat` (тест), для прочих не проверено.
- ❓ `Province.men[i]` — люди племени i (📖 `structs.md`); у людей игрока `tribe` = 0 ✅ (тест).
- **Province Info** (`provinceInfo`, `summary` в `query.ts` — одна реализация на порт; тест сверки зовёт её):
  - «Stored» = Σ `stock` всех построек провинции (в т. ч. строящихся) ✅ **+ Σ `cargo` её людей — только 📖**
    (`Province_RecountResources`, `production.md` §3): во всех 37 файлах сохранений эталона (`work/5-core/saves`) груз людей = 0, правило груза
    эталоном не проверено (тест `oracle-fields` это фиксирует);
  - «Storage capacity» = Σ 6 ресурсов в складах / Σ `capacity` складов (Store1/2/3, Mstore) ✅;
  - люди — только живые (`doing ≠ 10`; s6-year: 103 в списке, 97 на экране) ✅; постройки — без строящихся (s1-orders) ✅;
  - провинция Province Info — первая с `owner` = племя игрока (Halls of Freedom, map25) — так во всех образцах ✅.
- ❓ **Значки каст и построек на Province Info не распознаём:** сравниваются наборы чисел (мультимножества). Порядок панели
  на образцах — Slave, Comm1, Swordsman, Spearman, Archer, Spy, Spearman_Hero, но это не проверка соответствия «значок → каста».
- ❓ Казна во всех 9 состояниях = 450 (партия её не тратит); другое значение сверено только в С3 (порт записал 777 — оригинал показал 777).
- ❓ `missions.day` = 0, пока время Realm ни разу не шло; потом = день Realm − 1 (по записям ✅, смысл не разобран).
- ❓ Старт новой партии из `init.dat` (С6): мана племён ИИ 0 → 70000, `scenarioFlag` 1 → 0, `unk40a30` 1 → 0 у 31 провинции —
  записано по факту, кода не смотрели; это старт кампании (этап миссий/Realm), не загрузка.

#### `.gamesettings` (Д-20; `save/gamesettings.ts`)
- Раскладка 📖 (Д-20), 78 байт ✅; назван только `value51` (✅ Scroll Speed) и `volume` (📖); прочие поля ❓ (перечень ниже).
- Нет файла — `settings: null`, поле из сохранения не трогаем; какие умолчания у игры без файла — ❓.

#### Параметры (`port/src/core/params/`)
- Значение = `strtol`/`strtod` строки из `selap.txt` (секция `cls` + ключ), нет ключа — `default` (.data) — 📖 по `params.tsv`
  этапа 4; все 933 совпали с колонкой `effective` (её считал этап 4, не эталон).
- `strtol` — 32-битный `long` (i386), переполнение — насыщение ❓ (в `selap.txt` переполнений нет).

#### Календарь (`port/src/core/calendar.ts`; таблица — [formulas.md](../../5-core/out/formulas.md))
- Формулы 📖 `time.md` §4; с эталоном сверены переходы дат и печать (выше).
- Операции cTomyTime (сдвиг, разность, сравнение) и единицы `FUN_080b7b00` — 📖.
- «Игровые секунды» `(дата − прошлая)·86400` — u32 с переносом по `FUN_081db7e0` 📖; у `cProvince::vslot57` тип не проверен ❓.
- `EMPTY_WORLD_DATE` 1323/07/04 и `DEFAULT_TIME_SCALE` 6 — мир без сохранения (📖 `FUN_081fb5b0`), в Prophecy не используются.

#### ГСЧ (`port/src/core/random.ts`, `x87.ts`)
- Последовательность и `Rnd(a,b)`/`Random(u16)` — 📖 **по дизассемблеру** `libmvos.so.0.9` + нативный x87 (те же инструкции на
  настоящем FPU, `port/scripts/rng-x87.c`). С живой игрой числа не сверялись (ГСЧ не виден на экране и не пишется в `.tsg`).
- Предполагается точность FPU «extended» (PC=11, умолчание Linux) — игра её не меняет ❓ (fldcw ставит только RC перед fistp).
- Состояние ГСЧ в `.tsg` не пишется; после «Load Game»/«Single Player» RandomServer = зерно 0x2a (cApplication.c:4409/4459) 📖.
  Порт держит его в `GameState.rng`; значит, две загрузки одного `.tsg` в оригинале дают одинаковое будущее — не проверено ❓.
- Звуковой поток `DAT_0864826c` — зерно 0x2a при старте программы (cCDPlayer.c:431) 📖; при загрузке не сбрасывается в оригинале ❓,
  порт сбрасывает (на правила не влияет).

#### Ход времени и такт (`port/src/core/time.ts`, `step.ts`)
- Таймер Realm в порте — накопленные мкс от шва часов, а не отметка `gettimeofday`; при запирании оригинал запоминает прошедшее
  в целых мс, порт — в мкс (расхождение < 1 мс) ❓.
- `cGameTimer::Unlock()` у незапертого таймера: оригинал печатает ошибку и портит начало отсчёта (`начало = сейчас − начало` →
  следующий кадр Realm даст 10 суток); порт только шлёт `warning` и ничего не меняет ❓ (путь ошибки).
- После загрузки таймер заперт один раз (время стоит ✅ эталон п. 7); каким вызовом оригинал запирает его при старте — ❓.
- Бюджет 21 мс реального времени на проход провинций (`FUN_081faba0`) в порт не переносится (недетерминирован): модуль
  экономики проходит все провинции ❓ (курсоры прохода realm+0x5c4…0x5c6 — дело этапа 7).
- Таймер мыши 33 мс (`SIGALRM`, `time.md` §1) не переносится: в нём нет логики игры 📖.
- Цикл суток идёт, пока `flow = 'playing'`; в оригинале условие — флаг «игра идёт» `*(realm+0x140c)+0x4f4` ❓ (связь с исходом миссий не сверена).
- Кадр провинции: не больше одного за такт, отставание не догоняется (как ограничитель `cProvince::Do`, который только спит);
  первый кадр — сразу после входа ❓. Порядок бой → магия → ИИ боя внутри кадра ❓ (уточнят этапы 8, 9, 11).
- ИИ зовётся за племена 0…7 ≠ игрок без проверки флага `DAT_084c9da6` (что он значит — ❓; в Prophecy ИИ идёт ✅ эталон).
- `FUN_081fa6a0` (после прохода провинций, со случайностью) отдан шву миссий (`afterDays`) ❓.
- Шкала из ползунка ограничена 1…100 (`clampTimeScale`); значения вне диапазона ползунок не даёт, порт их обрезает.
- Сутки за кадр: `(ushort)n > 10` — причуда 16 бит повторена 📖; `мс_на_сутки = 0` — в оригинале деление на 0, в порте 0 суток.
- Команды племени (`build`, `setJob`, `train`, `march`, `diplomacy`, `cast`, `trade`, `demolish`) — **заготовки** полей ❓:
  ядро их не исполняет, уточнят этапы 7–11 (расширение — `CommandMap`, `out/seams.md`).

#### Файлы игры от пользователя (`port/src/platform/zip.ts`, `upload.ts`, `store.ts`, `idb.ts`, `open.ts`; `lab/boot.ts`)
Здесь не правила игры, а решения порта; с эталоном сверять нечего.
- **Манифест сборки «принеси свои»** (`game-manifest.json`, 7193 строки, 820 КБ, gzip 300 КБ) — только файлы `data/`
  из `manifest-install.sha256` этапа 0: порт читает лишь `data/` (исполняемые, `Setup.exe`, `ReadME.txt` не нужны).
- **«Обязательные для Prophecy»** (601) = пути `data/` из `prophecy-files.txt` (579) + 22 файла `data/`, найденные этапом 3
  сверх него (`c-files.tsv`: открыт = «чтение», в принятом списке = «нет»; Д-15). Список снят прогонами эталона, а не
  полным прохождением 12 миссий ❓ — миссии могут открывать ещё файлы; когда станет известно — пополнить источник списка.
  Все 601 есть в манифесте установки (тест).
- **Регистр имён** не учитывается при сопоставлении с манифестом (копии под Windows/FAT); в манифесте нет путей,
  различающихся только регистром (проверяется при разборе). В хранилище и в `GameFiles` — написание манифеста.
- **Корень игры** в папке/архиве — префикс, после отбрасывания которого больше всего путей совпадает с манифестом
  (при равенстве — короче); якорных файлов не требуется. Файлы вне корня и не из манифеста — «лишние», игнорируются.
- **Отличающиеся по sha256** файлы тоже кладутся в хранилище (помечены `bad`) и попадают в `GameFiles`, если пользователь
  нажал «продолжить с неполным набором»: другая версия/патч игры может работать ❓. Без этого согласия неполный набор не открывается.
- Загрузки копятся (вторая дополняет первую); смена манифеста (sha256 его текста) — хранилище очищается.
- При повторном заходе файлы из IndexedDB не пересверяются (сверены при загрузке).
- zip: stored/deflate (`DecompressionStream('deflate-raw')`), zip64, имена — UTF-8 по флагу, иначе CP437; CRC-32 и размер
  сверяются. Шифрование, многотомные архивы, прочие методы (LZMA, deflate64…) — ошибка с объяснением.
- Перетаскивание каталога (`webkitGetAsEntry`) и File System Access (`showDirectoryPicker`) в Playwright не проверены
  (синтетическое перетаскивание даёт только файл; проверено перетаскивание zip); `<input webkitdirectory>` и zip — проверены.

#### Каталог состояний и лаборатория (`port/src/lab/`, `port/states/built/`)
- **Собранные кодом состояния** (`port/states/built/index.ts`) — правки именованных полей `init.dat`, не правила игры;
  что получится дальше — дело модулей экономики/Realm/миссий. Касаются провинций с `owner` = 0 (племя игрока ✅ в `.tsg`;
  в `init.dat` поле `playerTribe` = 7 ❓ — лаборатория показывает племя 0, адрес `tribe=`).
  - `stores-full`: у построек с `capacity` > 0 сумма `stock` доведена до `capacity`, разница — кукурузой (`stock[0]`) ❓ выбор ресурса.
  - `stores-empty`: `stock` всех построек = 0 (груз людей не тронут). `treasury-0`: `tribes[0].jewel` = 0. `mana-300`: `tribes[0].mana` = 300 (как `mannaking 300` ✅).
  - `year-edge`: `realm.day` = 1419/19/05 ✅ (календарь); `missions.day` сдвинут на ту же разницу ❓; прочие даты
    (сообщения, `modification` отношений, `lastEmulateDay`/`lastEatDay` провинций) не тронуты ❓ — модули, которые их читают, увидят «скачок».
  - `no-people`: пусты `men` всех племён; у построек `workers`, `menInside`, `assignedMen` обнулены. Отряды Realm и
    прочие ссылки на номера людей не тронуты ❓.
- **Сохранения эталона в каталоге**: вариант по умолчанию — `X` (сохранение самой игры в этот момент); `Y`/`Z`/`W` — через
  `state=<имя>@Y`. Если в описании есть `gamesettings`, он передаётся в `loadGame` как настройки.
- **Лаборатория не читает настенных часов**: каждый шаг — `runner.stepBy(dt)` с фиксированным `dt` (по умолчанию 83 333 мкс),
  «пуск» — `speed` таких шагов раз в `dt/1000` мс настоящего времени. Аспект `clock` набора модулей лабораторией не используется
  (его берёт только `runner.tick()` для страницы игры).
- **Старт времени**: после `loadGame` время Realm заперто ✅; лаборатория по умолчанию (`game=run`) шлёт `resume` в первом такте,
  иначе на заглушках дата бы не менялась. Первый такт таймер не копит (заперт до команды) — сутки при 1000 мс/сутки на 14-м такте.
- **Вид `table`** — числа как на Province Info (`query.ts`: «Stored», склады, живые люди, готовые постройки); рядом — сырые суммы
  с подписью «сырое» (Σ stock построек без груза, груз людей, Σ capacity всех построек) и призраки/строящиеся отдельно. Вид — отладочный, не экран игры.
- **Сохранение человека** (`human/<файл>`) живёт в `sessionStorage` вкладки (base64): закрыли вкладку — пропало. Каталог
  `work/0-oracle/human/` (если появится) пока не подключён.

#### Проверки: сторож чисел и покрытие
- **Сторож чисел баланса** (`port/tests/balance-constants.test.ts`, критерий 2): в модулях слоя sim (`core`, `states` и
  будущие модули аспектов) каждое число, кроме 0 и 1 и индекса `a[2]`, требует на своей строке пометку `число: <почему не баланс>`.
  Не проверяются, с причиной: `*.gen.ts` (таблица параметров — сам модуль параметров) и `src/core/save/` (кодек формата:
  числа — размеры, смещения, пределы раскладки). Слои platform, lab (app) — не симуляция, сторож их не смотрит. Что сторож
  ловит подложенный литерал — тест «механика» в том же файле.
- **Покрытие** (`port/vitest.config.ts`): порог 90 % строк на каждый модуль — `src/core`, `states`, `src/platform`, `src/lab`.
  Исключены — только браузер (DOM, IndexedDB, выбор файлов): `src/platform/idb.ts`, `src/platform/pick.ts`, `src/lab/main.ts`,
  `src/lab/boot.ts`; их проходит Playwright (`npm run e2e`: лаборатория, обе сборки, загрузка папки и zip).

#### Как снимались числа эталона
- OCR (`stages/5-core/src/ocr.ts`): только точное совпадение глифов шрифтов игры; читает цифры и `/`; у поля имени в окне
  сохранения первая «1» не находится (рамка поля задевает глиф) — это поле не используем.
- Дата на кадре Realm **до** сохранения однажды отстала на сутки (s5-play-a4) — поэтому дата и казна берутся с кадра
  **после** сохранения (`*-saved.png`).

#### ❓ в коде
Каждая строка `port/src/**/*.ts`, `port/states/**/*.ts` с ❓ (это поля и решения без источника; объяснение — сам комментарий
и разделы выше) — из модулей этапа 5 (ядро, платформа, лаборатория, состояния, корневые файлы `src/`). ❓ модулей других
этапов (`src/modules.ts`, поле `stage`) — в `out/assumptions.md` своего этапа (вид, ввод, приложение — `stages/6-shell`).
Блок пересоздаёт `npm run gen:assumptions`; отстал от кода — падает `npm run check`.

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/core/fog.ts` — `// «3·обзор от своих» ❓. Теперь вид и миссии считают одним кодом; что откуда — шапка view/province/fog.ts (разбор этапов 6, 33).`
- `port/src/core/fog.ts` — `/** Круги Nature1 — после людей ❓ порядок. */`
- `port/src/core/fog.ts` — `*  трогаются); иначе — снятие старого и постановка нового (FUN_08075620 ±1). Порядок клеток внутри списка — обход таблицы ❓. */`
- `port/src/core/fog.ts` — `* Пропущен кадр или сменились постройки/сетка/игрок — заново (liveFogNew). ❓ Порядок внутри кадра — люди, затем круги Nature1;`
- `port/src/core/fog.ts` — `*  (её держит экономика); совпадает с маской +0x5c, если в прямоугольник не заходит след соседней постройки ❓ (как`
- `port/src/core/man.ts` — `*  каст vslot3 пустой (cMan::vslot3 0x80adce0) 📖, этап 48 (замечание 25). Длину анимации (FUN_0809bef0) не трогает ❓. */`
- `port/src/core/query.ts` — `/** Ресурсы по индексу (structs.md, cBuilding+0x1a) 📖; 4, 5 = золото, нефрит ❓ (assumptions.md). */`
- `port/src/core/save/codec.ts` — `/** cCollection<T>::Load мира (0x82db440 и др.): u32 count, u32 ❓, count × зарегистрированный объект. */`
- `port/src/core/save/gamesettings.ts` — `mouse: number;        // u8 ❓ настройка мыши`
- `port/src/core/save/gamesettings.ts` — `slots: number[];      // 17 × u32 ❓ (DAT_0859b984) — в эталоне все 0xffffffff, кроме первого`
- `port/src/core/save/gamesettings.ts` — `unkLast: number;      // u8 ❓`
- `port/src/core/save/types.ts` — `// Пометки: ✅ эталон, 📖 код, ❓ предположение. Поле unk* — структурно разобрано, смысла нет; переносится как есть.`
- `port/src/core/save/types.ts` — `playerTribe: number;         // u8 +0x2d 📖 племя игрока (в .tsg 0 ✅; в init.dat 7 ❓ — значение редактора)`
- `port/src/core/save/types.ts` — `scenarioFlag: number;        // u8 iScenario+0xc ❓ «игра уже инициализирована»`
- `port/src/core/save/types.ts` — `unkRect: number[];           // 4 × u32 (FUN_080b7ed0) ❓`
- `port/src/core/save/types.ts` — `unkFlag: number;             // u8 → cGameInfo+0x2e+i ❓`
- `port/src/core/save/types.ts` — `day: number;                 // u32 cTomyTime 📖 (номер дня; в .tsg = день Realm − 1 ✅ по образцам ❓ смысл)`
- `port/src/core/save/types.ts` — `tail?: number;               // u16 только S4, S6 ❓`
- `port/src/core/save/types.ts` — `export interface MissionTimer { day: number; flags: number[] /* 3 × u8 ❓ */; extra: number[] /* Spain +4, S5_0 +1, S7_0 +2 байт ❓ */ }`
- `port/src/core/save/types.ts` — `export interface Mission { day: number; flags: number[] /* 5 × u8 ❓ */; extra: number[] /* WallChecker +1 ❓ */ }`
- `port/src/core/save/types.ts` — `unk5c0: number;              // u32 ❓ (счётчик осад, structs.md cProvince+0x40a31)`
- `port/src/core/save/types.ts` — `unk5c4: number[];            // 3 × u8 ❓`
- `port/src/core/save/types.ts` — `unk838: number;              // u32 ❓`
- `port/src/core/save/types.ts` — `/** cCollection<T>: u32 count, u32 ❓ (шаг роста), count × объект. */`
- `port/src/core/save/types.ts` — `globalTable: number[];       // 58 байт → глобальная таблица 0x865a760 ❓ (общая для провинций)`
- `port/src/core/save/types.ts` — `storageLimit: number[];      // 7 × u32 +0x40f4c ❓ «Storage Limit» по ресурсам`
- `port/src/core/save/types.ts` — `unk40a30: number;            // u8 ❓`
- `port/src/core/save/types.ts` — `underAttack: number;         // u8 +0x40a31 ❓`
- `port/src/core/save/types.ts` — `voidPosReason: number;       // u8 → +0xfc ❓ (int в объекте: 0 родился, 1 из Realm, 2 из здания, 3 нет)`
- `port/src/core/save/types.ts` — `unk100: number;              // u16 +0x100 ❓ хэндл`
- `port/src/core/save/types.ts` — `patrol: number[];            // u8 +0x189, u8, 16 байт (+0x18b, +0x194) 📖 патруль между двумя точками ❓ раскладка`
- `port/src/core/save/types.ts` — `unk87: number;               // u8 ❓`
- `port/src/core/save/types.ts` — `unk1a0: number;              // u32 ❓`
- `port/src/core/save/types.ts` — `casteField: number;          // u8 +0xb3 📖 каста в объекте (= caste ❓)`
- `port/src/core/save/types.ts` — `unkB1: number;               // u8 ❓ (обзор текущий?)`
- `port/src/core/save/types.ts` — `unkDa: number;               // u16 ❓`
- `port/src/core/save/types.ts` — `unkDc: number;               // u16 ❓`
- `port/src/core/save/types.ts` — `unkF8: number; unkFa: number; unk1bc: number; unk1bd: number; // ❓`
- `port/src/core/save/types.ts` — `unk1be: number[];            // 8 × u32 ❓`
- `port/src/core/save/types.ts` — `unk28: number;               // u32 ❓`
- `port/src/core/save/types.ts` — `unk1fe: number[];            // 8 байт ❓`
- `port/src/core/save/types.ts` — `grids: ManGrids | null;      // FUN_081903c0 по флагу ❓ локальная карта`
- `port/src/core/save/types.ts` — `heroId?: number;             // cHero u8 +0x27c 📖 (у Comm1 — каста подчинённых ❓)`
- `port/src/core/save/types.ts` — `unkC: number;                // u32 ❓`
- `port/src/core/save/types.ts` — `unk19: number;               // u8 ❓`
- `port/src/core/save/types.ts` — `unkB9: number;               // u8 ❓`
- `port/src/core/save/types.ts` — `progress?: number;           // cProdBuilding u32 +0x185 📖; у шахт +0x18c ❓`
- `port/src/core/save/types.ts` — `pyramid?: { unk230: number; victimsLeft: number[]; manaPerVictim: number[]; tail: number[] }; // ❓ порядок пар`
- `port/src/core/save/types.ts` — `unkA4: number[];             // 0x1c байт ❓`
- `port/src/core/save/types.ts` — `province: number;            // u32: 0 или номер провинции + 1 ❓`
- `port/src/core/save/types.ts` — `id: number;                  // u32 ❓ id отряда`
- `port/src/core/save/types.ts` — `fields: number[];            // 14 полей ❓ (размеры — UNIT_FIELDS)`
- `port/src/core/save/types.ts` — `unk28: number[]; unk2e: number[]; // 6 + 6 байт ❓`
- `port/src/core/save/types.ts` — `tail: number[];              // u32, u32, u8, u8, u8 ❓`
- `port/src/core/save/types.ts` — `units: Coll<{ unit: number; point: number[] }>; // cRoadUnitItem: u32 id отряда, 2 × u32 ❓`
- `port/src/core/save/types.ts` — `fields: number[];            // 5 × u32 ❓`
- `port/src/core/save/types.ts` — `province: number;            // u32 ❓`
- `port/src/core/save/types.ts` — `fields: number[];            // 2 × u32 ❓`
- `port/src/core/save/types.ts` — `provListTribe: number;       // u8 → +0x4c ❓`
- `port/src/core/save/types.ts` — `/** cAIProvince (0x80537b0, 22 байта в потоке). Имена ❓ — по порядку полей объекта (structs.md). */`
- `port/src/core/seams.ts` — `*  неё), этап 51: живой туман (core/fog.ts fogSync). Нет — по флагам карты (maskFromFlags ❓). */`
- `port/src/core/seams.ts` — `/** Текущий обзор (Man_UpdateVision, cMan +0x84 ❓ имя) — база дальности cSpell::GetRange = 3·обзор − 3. */`
- `port/src/core/seams.ts` — `*  (производство за игровые секунды), EatHealBirth (FUN_081db7e0), третий проход ❓. */`
- `port/src/core/seams.ts` — `*  удаляются — деструкторы заклинаний), до экономики выхода ❓ порядок. Нет — ничего. Этап 9. */`
- `port/src/core/seams.ts` — `/** После прохода провинций — FUN_081fa6a0 (❓ события сценария со случайностью). */`
- `port/src/core/state.ts` — `/** Настройки игрока; null — файла нет (игра берёт свои умолчания ❓). */`
- `port/src/core/state.ts` — `/** Партия идёт или кончилась (флаг «игра идёт» *(realm+0x140c)+0x4f4 и исход миссий ❓). */`
- `port/src/core/state.ts` — `*  где именно ставится запирание при старте — ❓), экран Realm. */`
- `port/src/core/step.ts` — `//        ai.provinceFrame — из кадра боя на шаге 14 (SimContext.provinceAi, этап 17; ❓ в порте раньше миссий).`
- `port/src/core/step.ts` — `// осаде не отклоняется: время и так заперто осадой (кнопка в этот миг показана нажатой — оболочка шлёт 'resume') ❓.`
- `port/src/core/step.ts` — `mods.magic.provinceLeave?.(s, p, ctx); // ChangeToRealMode жрецов и удаление ufoList: деструкторы заклинаний (этап 9) ❓ порядок`
- `port/src/core/step.ts` — `*  игрока — в списках провинции или в точках входа (подчинённые — только при живом командире ❓ упрощено: все живые).`
- `port/src/core/step.ts` — `// боя, т. е. раньше миссий ❓ (этап 17: миссии в кадре видят ИИ того же кадра; ГСЧ миссий кадра не тратят)`
- `port/states/built/ai-tactics.ts` — `const PCT = 100; // число: качество 100 %, если у племени нет записи ❓`
- `port/states/built/ai-tactics.ts` — `*  cMan::cMan (manExtraOf), характеристики — Man_RecalcStats новичка с качеством племени ❓ (сытость, направление — раба). */`
- `port/states/built/anim.ts` — `*  характеристики — как у консольного человека этой касты (Man_RecalcStats, новичок) ❓. */`
- `port/states/built/anim.ts` — `recalcStats(m, s.save.game.tribes[PLAYER]?.unkRect ?? [100, 100, 100, 100], env!.params); // число: качество 100 %, если записи нет ❓`
- `port/states/built/anim.ts` — `'(полупрозрачно) 📖; рядом mocsar (ключ). С эталоном не сверено ❓ (в сценах w25/h25/k25 роя в окне не было).',`
- `port/states/built/anim.ts` — `'(5464, 1877) — Alfa и ключ вместе 📖. С эталоном не сверено ❓.',`
- `port/states/built/anim.ts` — `'разные спрайты data/mapanim (ключ и Alfa) 📖. С эталоном не сверено ❓.',`
- `port/states/built/anim.ts` — `'внутри (их нет). Племя построек провинции — как в новой партии (палитра слоя по племени) ❓.',`
- `port/states/built/anim.ts` — `'кадров) в точке клетки цели (cBullet::vslot2 📖). С эталоном кадром не сверено ❓.',`
- `port/states/built/anim.ts` — `'по живой цели — musketboom.spn (9 кадров) 📖. С эталоном не сверено ❓.',`
- `port/states/built/anim.ts` — `'сверено ❓.',`
- `port/states/built/feedback-34b.ts` — `'мест выхода (сборка без карты ❓). Смотреть: view=play&cmd=enterProvince:province=25 — у дворца; на странице игры — ' +`
- `port/states/built/feedback-84.ts` — `'(cVOManPanel::vslot2 0x80c18a0: блок +0x70 показывается при любом числе выделенных; кадра с группой нет ❓). ' + look('at=112,184'),`
- `port/states/built/feedback-84.ts` — `'Рамка — тем же кодом по окну широкого кадра, блок — в панели у правого края (веб-режим, сверять не с чем ❓ — out/differences.md). ' + look('fw=1280&at=1011,290'),`
- `port/states/built/feedback-85.ts` — `recalcStats(m, s.save.game.tribes[m.tribe]?.unkRect ?? [100, 100, 100, 100], p); // число: качество 100 %, если записи нет ❓`
- `port/states/built/index.ts` — `// и комментарии src/core/save/types.ts; пометки ✅ эталон / 📖 код / ❓ предположение). Каждое состояние проходит`
- `port/states/built/index.ts` — `/** Племя игрока в Prophecy: 0 (✅ .tsg эталона: playerTribe = 0; в init.dat поле = 7 ❓ — значение редактора). */`
- `port/states/built/index.ts` — `'(iMissionHandler, 📖 = день Realm − 1 по образцам ❓) сдвинута на столько же. Прочие даты (события, отношения) не тронуты ❓.',`
- `port/states/built/index.ts` — `'(workers, menInside 📖) и назначенные (assignedMen 📖). Другие ссылки на людей (отряды Realm, manByIndex) не тронуты ❓.',`
- `port/states/built/index.ts` — `'Realm перекрашена (цвет — таблица племён DAT_085a1fc0); одна провинция игрока — его (иначе GAME OVER). Люди и постройки не тронуты ❓ (только для вида).',`
- `port/states/built/index.ts` — `'(FUN_081d6140, состояние FUN_081d6300 = 2) 📖. Боя нет — только флаг ❓.',`
- `port/states/built/index.ts` — `'из сохранения эталона s4-console ❓ с племенем 0 (поле 4) и точкой (поля 10, 11) у города провинции игрока. ' +`
- `port/states/built/index.ts` — `'Людей в нём нет ❓ — только значок на карте.',`
- `port/states/built/magic.ts` — `const QUALITY_100 = [100, 100, 100, 100]; // число: качество 100 %, если у племени нет записи ❓ (как states/built/combat.ts)`
- `port/states/built/magic.ts` — `*  (сфера, обзор, сопротивление — CASTE_PROPS), характеристики — Man_RecalcStats новичка ❓ (как states/built/combat.ts). */`
- `port/states/built/missions.ts` — `'колец Ring (флаг 2; Man.building = номер здания ❓ подмостки). Вход → первый Check: кольца соединяются (cMI_RingTogether), успех.',`
- `port/states/built/realm-panels.ts` — `const fields = [PROV_25 + 1, 0, 0, 0, TRIBE, 1, 4, 0, 78, 0, c[0] + UNIT_DX, c[1], 1, 0]; // число: поля отряда oracle/s3-built (UNIT_FIELDS ❓), сдвиг от города`
- `port/states/built/tails-74.ts` — `'Клетки и жрецы — свои (подмостки) ❓. Смотреть: view=play, cmd=enterProvince:province=25.',`
- `port/states/built/tails3.ts` — `'поля, не командами ❓.',`
<!-- ❓ в коде: конец -->

<a id="этап-6-shell"></a>

## Этап 6-shell

Источник: [`stages/6-shell/out/assumptions.md`](../../../stages/6-shell/out/assumptions.md).

### Этап 6 — допущения

Пометки: ✅ сверено с эталоном / 📖 только по коду (в эталоне не проверялось) / ❓ предположение (своё решение, источника нет).
Здесь — всё, что взято с ❓, и всё, что не сверено с эталоном (📖). Сверенное ✅ перечислено для полноты: где и чем сверено —
[scenarios.md](../../6-shell/out/scenarios.md); раскладка и её тесты — [layout.md](../../6-shell/out/layout.md). В конце — перечень строк кода с ❓
(генерируется, `npm run gen:assumptions`; отстал от кода — падает `npm run check`).

#### Главное (что порт делает не так, как оригинал, и почему)
| Что | Как в оригинале | Как в порте | Почему / последствия |
|---|---|---|---|
| **Load** главного меню | загрузка партии есть только в главном меню (в Realm — только Save) | работает вместе с Prophecy | **Решено без человека:** на стартовом экране, кроме Prophecy, работает Load — в оригинале загрузка есть только в главном меню (в Realm только Save), без него не выполнить критерий 12; остальные пункты (Tutorials, Chronicles, Multiplay, Help, Credits, Intro, Exit) нарисованы и не реагируют. Тесты: `tests/app-shell.test.ts`, e2e `tests/e2e/game.spec.ts` |
| **Exit** главного меню | окно «Are you sure you want to quit?» (cConfirmVO), выход из программы | ничего не делает ❓ | вкладку скрипт закрыть не может, «выход в никуда» бесполезен. **Решено без человека** (кусок А). Exit в Realm — сразу в главное меню, без окна ❓ |
| **Старт новой партии** | при старте кампании: `playerTribe` 7 → 0, удаление ИИ чужих племён `FUN_081f9bb0`, мана ИИ 0 → 70000, `scenarioFlag` 1 → 0, `unk40a30` у 31 провинции (С6 этапа 5) | ядро грузит `init.dat` как есть; вид берёт племя игрока Prophecy = 0 ❓ | сохранение **новой партии порта** эталон грузит, но снова показывает заставку кампании и **падает при входе в провинцию** (`Fatal: cAITeam::SetupFormation … tribe : 0`) — [scenarios.md](../../6-shell/out/scenarios.md), Ш12. Сохранения из загруженных партий эталон принимает целиком. Шов этапов 5/12 (старт кампании) |
| **Люди без места** при входе в провинцию | `FUN_081ca040` (из cProvince 0x81c81d0, после AIPlaceWorkers) ставит на карту людей с местом 0xffff (voidPosReason 0 — родился, 1 — из Realm, 2 — из постройки) | не расставляются, вид их не рисует (места нет) | правило симуляции, не вида: записано во «Входящие» этапа 7. В кадрах s3-built (1 человек) и s6-year (7) — объяснённый остаток (Ш7–Ш9) |
| **Видимость (туман)** | живёт в клетках карты, меняется по ходу (идущие люди открывают и закрывают клетки) | пересчитывается при рисовании из сохранения ❓ (порядок как при загрузке: постройки по списку, затем люди), кэшируется на объект провинции | в сохранении её нет. Остаток дальних кадров — край тумана у идущих людей (Ш8) |
| **Сдвиг ГСЧ радара** | зерно земли карты провинции (типы 2, 3, 6) — RandomServer: сколько вызовов было с загрузки до входа (1361 у новой партии, 1509 / 1449 у сохранений — найдено перебором по кадрам) | берёт 0 ❓ (`rngDither`) | оригинал число не хранит; рисунок зерна другой, цвета и места клеток те же. Тест подбирает сдвиг по кадру (Ш9) |
| **Анимации не идут** | вода (таблицы тайлов 0x85a0760 / 0x85a06e0), анимации построек (bldanims, проход 2), анимации карты (+0x40e08), «НЛО» (птицы, ящерицы, змеи — `ufoList`), бегущие подсказки нижней полосы, шаг анимации людей, мигание племени 9 на радаре | неподвижны: вода — тайл 0, постройки — без анимаций, НЛО нет, люди — шаг 0 и направление из сохранения, подсказок нет ❓ | движутся по настоящему времени (Д-39), в сохранении их нет. В тестах кадров — маски (анимации построек, строка) и объяснённый остаток (НЛО); позы людей тесты подбирают перебором |
| **Не сделанные панели** | боковые панели провинции (постройки, люди, Province Info — cVOJobWindow, cVOStatisticPanel, cVOEducation, cVOStorePanel, cVOBirthPanel, построитель 0x807b7e0), панели Realm (Info, Storage, Diplomacy, Settings), окно выхода из провинции с врагами (cVOProvExit), кнопка боя (610, 2) | не открываются; боковая панель — фон `fopanel2.raw`; кнопки рисуются | в критерии этапа не входят (панели ресурсов и даты — есть, 100 %); вынесено в предложенный этап «панели оболочки» (`sprints/sprint-3.md`). **Решено без человека** |
| **Строка ввода имени** (`cVOEditRow`) | рамка, курсор, выделение, Raw2Char | текст строки со сдвигом (1, 2), подобранным по кадру ❓; печатные клавиши по KeyTableConvert, Shift — заглавные, BackSpace | не разобрана; в кадре `save-name` строка ввода и лента слота 2 — маска (ровно два прямоугольника, 14 208 пикс., Ш6) |
| **Свиток заставки** | `cScrollTextVO` едет **вертикально** (снизу вверх) | так же ✅ | в `stages/0-oracle/out/prophecy.md` написано «справа» — неточность входа (кадры эталона: текст едет вверх) |
| Ролик и музыка | `josda.mpg` перед заставкой, CD-дорожка 7 | не проигрываются | корневой CLAUDE.md: роликов нет, звук — поздний этап |

#### Кусок А: каркас, меню, заставка
Кадры эталона — `stages/6-shell/src/frames.py`, наборы `menu`, `intro`.

##### Сверено с эталоном ✅
- Формат кадра RGB565, палитра → 565 отбрасыванием младших бит, вывод ⌊v·255/31⌋ / ⌊v·255/63⌋ — кадры меню и заставки
  совпали на 480 000 из 480 000 пикселей (`tests/view-menu.test.ts`, `tests/view-intro.test.ts`).
- Меню: фон, 9 пунктов (menu.cfg + english.sdb + menu.mft), размер кнопки, центрирование текста, сдвиг нажатой 2,2;
  подсветки под курсором нет (кадр `hover` = меню + курсор). Кадр меню = кадр `menu` этапа 0 (sha256 пикселей).
- Курсор: `pointer/arrow.spn`, кадр по cSprClick (держим кнопку — последний кадр 4; отпустили — 0).
- Заставка: s1.raw без прозрачности, s1b.raw с ключом 0, кнопки (play.mft), свиток (small_1pix.mft, палитра 8,
  строки через 5 пикс.). Положение свитка в кадре эталона зависит от настоящего времени — ищется перебором; при
  найденном положении кадр совпадает целиком. Скорость ≈15 пикс/с (между кадрами 3 с и 8 с — в пределах 75…85 пикс.).
- Пауза останавливает свиток (два кадра через 2 с одинаковы); Replay — к началу; Back — в меню.
- Нажатие в том же кадре, что перемещение мыши, не нажимает новую кнопку (фокус кнопок — раз в кадр, сообщение 0x40):
  кадр `ok-pressed` (move + down без паузы — Ok не нажата).
- **Ok заставки ведёт в провинцию №25** (`FUN_082cc6b0(…, 0x19)`; эталон: Ok → «Shell Changed to Province Shell»), а не в
  Realm: цепочка критерия 10 в порте — старт → Prophecy → провинция → Realm → …

##### Только по коду 📖
- Режимы вывода add / sub / alfa (`LFB16_PutBitmap8Add`/`C1_Add`, `Sub`, `Alfa`) — формулы по дизассемблеру; кадров
  с ними нет (заклинания, Д-35). sub — у недоступной кнопки верхней полосы провинции («mo») ✅ в кадрах.
- Горячие клавиши: Ok — Enter (0x48), Back — Escape (1), Pause — BackSpace (0x36), Replay — пробел (0x51), Help — h
  с Shift (0x13, модификатор 1); перевод клавиш браузера → eKeyCode по KeyTableConvert, модификаторы — SetQualifierState.
  В эталоне клавишами на заставке не пользовались.
- Остановка свитка в конце (`StopScroll`): scroll ≥ H − высота окна. До конца текста эталон не доводили.
- Строки свитка длиннее 59 символов режутся ReadLine(60) (60-й символ теряется) — у Prophecy строк длиннее нет.

##### Предположения ❓
- Остальные пункты меню (Tutorials, Chronicles, Multiplay, Help, Credits, Intro) нарисованы и не реагируют
  (CLAUDE.md: работает только Prophecy). Load работает (экран «Load Game») — решено без человека, см. «Главное».
- **Скорость кадров и анимация курсора.** cSprClick меняет кадр курсора раз в 3 кадра экрана; частота кадров порта —
  requestAnimationFrame (обычно 60 Гц), у оригинала — своя (не измерялась). Скорость анимации курсора может отличаться;
  конечные состояния (кадр 0 / последний) — как в эталоне.
- **Предел dt кадра 250 мс** на странице игры (`src/app/main.ts`): вкладка в фоне не даёт скачка свитка. В оригинале
  при пропуске кадра база времени сбрасывается (`cScrollTextVO::vslot2`, проверка счётчика кадров) — близко по смыслу.
- **Экран игры без провинции** (на кадр-два, пока грузятся файлы провинции после Ok или правого клика в Realm) — чёрный
  фон и надпись «Province N дата» (`paintGameStub`); в оригинале в это время — экран загрузки.
- Кадр заставки «сразу после клика» строится без промежуточных кадров загрузки партии (в оригинале между меню и
  заставкой — загрузка init.dat и спрятанный ролик).
- Страница игры — `play.html`, не `game.html`: адрес `/game…` перехватывает раздача файлов игры `/game/` дев-сервера.

#### Кусок Б: Realm, экраны Load/Save
Кадры эталона — наборы `realm-s0-start`, `realm-s2-days`, `realm-s4-console`, `realm-s6-year`, `realm-s7-days`, `load-empty`
(сохранение каталога `oracle/<состояние>@X` в слот 1, `s1-orders@X` в слот 5 → Load → Realm на паузе, курсор 760,300;
списки — курсор 60,560). Тесты — `port/tests/realm-view.test.ts`, `saveload-view.test.ts`, `realm-lab.test.ts`.

##### Сверено с эталоном ✅
- **Realm целиком: 480 000 из 480 000 пикселей** для 5 состояний каталога, а также кадров `realm-back` и `realm-run`
  (время пущено, кнопка Pause отжата — `6.raw`; на паузе — `6b.raw`). `realm-paused` — всё, кроме даты (маска на дате:
  время шло по настоящим секундам).
- Маска провинций — по коду загрузки Realm FUN_081fb170: номера провинций по порядку пикселей-«городов», трассировка
  дорог от перекрёстков с заменой «на месте», затем оставшиеся «город»/«дорога». Наивная маска «цвет − 210» неверна; без
  трассировки дорог расходились 2 пикселя, с ней — 0.
- Цвет провинции: (карта + цвет владельца) >> 1 (PutBitmapAlfa_I), город kisvaros.raw — тоже Alfa.
- **cVOTime стоит в (0x100, 0)**, а не (0x10a, 0) из конструктора cRealm: cRealmMenu переставляет его.
- Кувшин маны: уровень = (1 − G/(G+мана))·11 **с отсечением** (мана 300 → 2; округление дало бы 3 — не совпадает).
- Отряд Realm (s4-console): спрайт `realm/caravanbabu/nepeseg.spn` кадр 0, привязка (9, 0x11), палитра = племя отряда (5).
- Курсор в Realm и на экранах Load/Save — `pointer/move.spn`.
- Load/Save: 10 слотов, все пиксели совпали (пустой список, списки с двумя сохранениями для 3 состояний — Load и Save);
  подпись слота — имя позиции из первых 64 байт файла; пустой — «Empty slot.».
- `.tsg` порта (имя позиции + нули вместо мусора памяти в заголовке) эталон загружает, подпись слота — имя порта (Ш12).

##### Только по коду 📖
- Подсветка провинции сложением (FUN_081d6140), если осада (+0x40a31) или +0x40aa8 ≠ 0: в кадрах эталона таких нет.
- Горячие клавиши Realm (Escape — выход, F5 — Save, i/p/d/o — панели, BackSpace — Pause) — поле +0xbc кнопок.
- Ползунок: x бегунка = доля (значение − 1)/99 × (ширина дорожки − бегунка); в кадрах эталона значения 1 и 50 (Ш12).
- Окно имени: надпись «SaveName» серединой в (0xa8, 0x16), кнопки Ok/Cancel (0x6a/0xad, 0x4e) — сверено вне маски (Ш6).

##### Предположения ❓
- **Условие рисования провинции** (+0x40a30 / DAT_084c9d8e / cGameInfo+0x50): в эталоне закрашены все 44, хотя +0x40a30 = 1
  лишь у четырёх; какой флаг включён — не найдено. Рисуем все.
- **Отряд Realm**: точка — поля 10 и 11 записи cRealmUnit, племя — поле 4 (подобрано по одному кадру s4-console);
  рисуем все отряды (в оригинале — свои и видимые, флаг +0x48); значки грузов caravanbabu/nepeseg?.raw не рисуем.
- **+0x40aac** (третье условие подсветки) в сохранении нет — не учитывается.
- **Племя игрока в Prophecy = 0** для верхней полосы (казна, мана): в init.dat поле +0x2d = 7 (см. «Старт новой партии»).
- ~~**Ползунок по мс/сутки**: значение = round(1000 / мс на сутки); клик по дорожке ставит середину бегунка в точку клика~~ —
  снято этапом 82 (замечание 51): значение ⌊1000/мс⌋ или последнее значение ползунка (cVOTime::vslot2), дорожка — ничего,
  бегунок за точку нажатия (stages/82-feedback-19/out/research.md).
- **Пустой слот в Load** — клик ничего не делает (в оригинале не проверяли).
- **Сохранения порта** — IndexedDB `theocracy-saves`, пути `save/saveNN.tsg`, байты `saveGame` ядра с именем позиции в
  заголовке (`withTitle`, остаток заголовка — нули, у оригинала — мусор памяти).
- Виды лаборатории Load/Save: в слоте 1 — само состояние каталога, остальные пусты (для вида).

#### Кусок В и В2: экран провинции, туман, карта провинции
Кадры эталона — наборы `province-new` (Ok заставки → провинция 25), `province-select` и `province-<состояние>` (сохранение
каталога `oracle/<состояние>@X`: Load → Realm → правый клик по своей провинции), `frames.py`. Сверка —
`port/tests/province-view.test.ts` (25 кадров), `province-radar.test.ts` (6 кадров карты), `province-panel.test.ts`
(полосы), `province-fog.test.ts`, `province-unit.test.ts`. Таблицы построек, анимаций людей и тумана — из кода оригинала
скриптом `stages/6-shell/src/province_tables.py` (→ `port/src/view/province/tables.gen.ts`).

##### Сверено с эталоном ✅
- **Земля ближнего вида** (FUN_08075f40): клетка 96×60, шахматная сетка, атлас `data/8/terrainb.spn`; окно карты
  (0, 30, 800×546), с боковой панелью — 640×546.
- **Постройки** (FUN_081b0a10, FUN_081b0bf0): прямоугольник по клетке и размеру, сдвиг картинки по маске занятых клеток
  (+0x5c из .data бинарника), картинка `[стадия·2]` набора +0x6c, палитра `2·племя + (засвечена ? 0 : 1)`.
- **Люди** (FUN_08148720, cMan::Paint 0x8099c00): матрица людей 32×20, центр клетки, кадр `idx[шаг]·8 + направление`,
  палитра племени; место каждого — из сохранения.
- **Порядок рисования** (cProvince::Paint 0x81d93b0): земля → постройки (проход 1) → люди по строкам матрицы →
  украшения рамки (f1, d1, d2, dd2) → полосы. Интерфейс в остатке всех 25 кадров — 0 пикселей.
- **Камера**: при входе — из сохранения (`Coord1` журнала эталона), смена вида — FUN_081d8c30 / FUN_081d8970, границы
  BoundCoord1/2 у провинций с рамкой (+0x40e80 ≠ 0): дальний вид y = 192 = 12·16.
- **Дальний вид** (FUN_08076d50, FUN_081b16c0, FUN_08148d00): клетка 18×12, атлас `terrains.spn`, картинки построек
  `[стадия·2+1]`, люди — точки 2×2 цвета племени с кольцом; province-s0-start/far — 100 %.
- **Полосы** (FUN_080bc060): `fopanel1.raw`, 11 кнопок, «mo» недоступна (вычитание серого 0x60), дата, драгоценности,
  кувшины маны (с отсечением); нижняя `fopanel3.raw`; боковая `fopanel2.raw`. 5 кадров по отдельности — 100 %.
- **Туман войны**: видимость от своих людей (радиус min(обзор касты, CAP_VISION = 20), в лесу ·VRADIUS_PERCENT_IN_FOREST/100)
  и построек (из средней клетки, радиус 11 + max(w, h)/2); круг FUN_080746e0; край — маски `vv*/svv*.raw` в режиме LMask;
  постройка, у которой видна клетка, засвечивает кольцо (FUN_081b6310). Дальний вид: без тумана 88–90 %, с ним 99,3–100 %.
  Клетки построек (байт [0] |= 0x40) землёй не рисуются.
- **Карта провинции (вид 2)**: пергамент, полоса Fill, украшения, радар 3 + 4W × 4 + 2H по центру окна, ромб из 8 пикселей,
  палитра `data/radar/palette.raw`, люди и постройки цветом племени, край мира (FUN_08077f70), видимые клетки +0x80, край
  тумана +0x40; кнопки вида 2 («sp» нажата, не темнеет). 6 кадров 99,956–99,977 %, вне радара 100 %.
- **Выделение** (`province-select`): ближний вид — `data/8/select.raw` в (центр − (12, 24)) под человеком, дальний — точка
  цвета выделенного своего (0x85a1fc0).
- Выход из провинции в журнале эталона — «Shell Restored to Realm Shell»; бит выделения cMan +0xf8 снят после выхода (Ш11).

##### Только по коду 📖
- Выделение у Dragonkiller — `selectdragonkiller.raw`, (−20, −6); у выделенного в отряде — полупрозрачно.
- Знак верховного жреца `data/8/gl<сфера>.sp1` над головой (Add), значок предмета `data/8/jel.raw` (центр − (5, 45)).
- Рамка человека для попадания — таблица касты 0x85a2000 (FUN_080991d0).
- Размер мира для границ камеры — cMap::SetSize FUN_080781d0; правая/нижняя граница в кадрах эталона не проверялась.
- Рамка выбора точки на радаре (0x30ff30) не рисуется — в кадрах её нет.
- Точка (744, 575) в виде 2 не рисуется ничем (в кадрах эталона там пиксель прошлого кадра — маска теста).
- Ночи в провинции нет: у тайлов две палитры (0 — видно, 1 — туман), третьей в коде рисования нет.
- **Прокрутка провинции** (FUN_081e76e0 + FUN_081e75b0): стрелки — x ∓ ⌊S·32/100⌋, y ∓ ⌊S/5⌋ за кадр провинции; курсор
  в крайнем столбце/строке экрана — ∓⌊S/2⌋; S = `settings51` сохранения (✅ 80 в `.gamesettings` эталона).
- **Клавиши провинции** (FUN_081e2330): F1 — ближний с центром в курсоре, F2 — дальний, F3 — карта, Escape — выход.
  Цифры (группы), F5, F8, BackSpace и клавиши 0x45…0x62 не сделаны.
- **Кнопки верхней полосы**: w1 «ближний» в дальнем/карте — режим «выбор точки», следующий клик по карте — ближний вид в
  точке; w2, w3; 5.raw — выход в Realm. Остальные кнопки (map, sound, form, sator, build, sp) — панели, не сделаны.
- **Выделение** (FUN_081e0510): рамка ≥ 10×10 (ближний) / 4×4 (дальний) — свои в рамке (с Shift — добавить), иначе щелчок:
  свой человек — только он (Shift — переключить), иначе своя постройка — она, иначе — снять. Тянется только вправо-вниз.
  В эталоне выделение проверено кадрами `province-select` и `selbit` (люди с кольцами).
- **Клавиши скорости Realm** (cBigMap::Notify 0x81a9780): b → speedKey(1), n → 50, m → 100.

##### Предположения ❓
- Люди-враги в тумане (Man_IsVisibleToPlayer = 1/2) в ближнем и дальнем виде рисуются, как свои; на радаре — скрыты.
- Люди «в постройке» (Man.building ≠ 0) не рисуются; при совпадении клеток матрицы рисуется последний из списков.
- Камера в виде 2 не меняется; с карты провинции ближний/дальний по точке — камера прежняя (радар +0x13c…+0x150 не разобран).
- **Упор мыши в край.** Оригинал ставит скорость по «перебегу» указателя за край экрана X; в браузере перебега нет:
  страница прижимает точку к краю экрана игры — курсор за canvas даёт прокрутку ∓S/2 за кадр.
- **settings51 новой партии порта = 50** (из `init.dat`; `.gamesettings` у порта нет, эталон ставит 80): прокрутка в новой
  партии порта медленнее (стрелки 16/10 пикс за кадр, край 25; у эталона 25/16 и 40).
- **Попадание**: человек — рамка касты; люди в рамке — центры клеток в рамке; постройка — непрозрачный пиксель картинки;
  клетка — ромб (свои обращения проекции, функции попадания оригинала FUN_081dd510 / FUN_081dde10 / FUN_0813bde0 не
  разобраны). Снимается ли выделение постройки щелчком по пустому — снимаем. Окна поиска вокруг точки щелчка
  (`port/src/app/province-input.ts`, `manAtWorld` / `buildingAtWorld`): **0x100** для людей и **0x200** для построек — свои
  числа ❓ (источника нет: функции попадания оригинала не разобраны); окно только ограничивает перебор и взято с запасом —
  рамки людей (таблица 0x85a2000) и картинки построек меньше, так что на результат не влияет.
- ~~**Ползунок шкалы** — перетаскивание: значение по x курсора (cVODragBox не разобран)~~ — снято этапом 82: разобран
  (точка взятия + Bound + GetXX · Notify, stages/82-feedback-19/out/research.md).
- **realm+0x5c0** (условие клавиш скорости) считаем 0 — похоже, флаг сетевой игры.
- Рамка выделения и курсоры режимов («выбор точки», «атака») не рисуются.
- Правая кнопка в провинции (приказы людям) ничего не делает — приказы — этапы 7, 8.
- Escape в провинции с врагами (vslot43 hostilesPresent) у оригинала открывает окно cVOProvExit — в порте выход сразу.

#### ❓ в коде
<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/app/hover-help.ts` — `//   несут её в 'button.help' (view/panels); прочие элементы панелей подсказки у порта не несут ❓ (out/assumptions.md, кусок В).`
- `port/src/app/hover-help.ts` — `* панели ❓. null — вне всех объектов (не бывает внутри 800×600).`
- `port/src/app/hover-help.ts` — `// у прочих GetHelpText = 0 ❓ (родитель — окно без строки)`
- `port/src/app/info-help.ts` — `// +0x7c = 10: то же правило, что FUN_080bb590 провинции (msgBarHover). Process полосы (0x40) — раз в кадр экрана ❓.`
- `port/src/app/keysel.ts` — `*  FUN_081e2330. cProvince +0x400f8 считается ненулевым (провинция на экране) ❓. */`
- `port/src/app/lab-views.ts` — `* состояние (подпись — имя позиции из заголовка, у init.dat — мусор ✅), остальные пусты ❓ (вид лаборатории).`
- `port/src/app/magic-orders.ts` — `// spellNo (Man +0x1b4) в .tsg нет и в живом состоянии ядра не хранится: его держит приложение (SpellSelection) ❓ — у`
- `port/src/app/magic-orders.ts` — `if (!under && !onMap(c, cell)) return []; // ❓ вне карты: 0x22 у оригинала уходит, порт не колдует за край (как было)`
- `port/src/app/magic-view.ts` — `//     у light и stars2po её нет ❓ — палитра экрана) в точке posX/posY (+0x3b1) объекта, номер кадра — frame (+0x3d0) по`
- `port/src/app/magic-view.ts` — `//     влияют») — точка и номер кадра — ❓ out/assumptions.md этапа 9; режим вывода — по классу (spellBlit, ниже);`
- `port/src/app/magic-view.ts` — `*  (режим 'add') остался для сравнения «до». Без вызовов cGD ❓ — сложение (stages/24-ui-tails/out/assumptions.md). */`
- `port/src/app/magic-view.ts` — `* ❓ — не повторяем, рисуем только фазу 3 (решено без человека: stages/71-feedback-15/out/research-40.md §1).`
- `port/src/app/magic-view.ts` — `/** Сдвиг кадра эффекта по человеку: у оригинала — адрес объекта cMan (param_9), у порта — номер человека ❓`
- `port/src/app/magic-view.ts` — `*  поверх, снятие — только своего); в порте — позднее в списке заклинаний провинции ❓. */`
- `port/src/app/magic-view.ts` — `*  фаза 3 — кадр[i], фаза 4 — min((EndTime + 36 + delay − frame) >> 1 (u32), кадр[i]) (угасание) 📖. Без Params в фазе 4 — кадр[i] ❓.`
- `port/src/app/magic-view.ts` — `*  пишет его сам, с −5 при рождении); у порта — по кадрам игры: −5 + (frame − кадр рождения) ❓ (рисование каждого кадра). До`
- `port/src/app/magic-view.ts` — `out.push(...wallSprites(p)); // этап 51: обрушение стены М11 (cWallDestruct — в хвост ufoList при ключе у стены; после лодки ❓ порядок со снарядами)`
- `port/src/app/magic-view.ts` — `out.push(...animUfoSprites(p.combat?.anims)); // этап 25: cAnimUFO (у оригинала — в ufoList по порядку вставки; здесь — после всех ❓)`
- `port/src/app/magic-view.ts` — `*  (screen.ts FogContext.eyes → fog.ts computeVisibility). Этап 33: до этапа вид их не читал ❓ — шапка nature1.ts говорила`
- `port/src/app/msgbar.ts` — `// Process (сообщение 0x40, раз в кадр провинции ❓ — тот же 0x40, что прокрутка FUN_081e76e0): FUN_0818c590 — часы += 10,`
- `port/src/app/pipe.ts` — `*  Щелчок по человеку (8: снять у племени человека и добавить его) при входе выделил бы его снова — у порта отброшен ❓`
- `port/src/app/pipe.ts` — `*  Вход в другую провинцию — остаток отброшен ❓ (у оригинала его разберёт Do новой провинции с глобальными номерами — не`
- `port/src/app/province-input.ts` — `//     +0x1c/+0x20) в режиме 1 ставит mv = перебег, если он больше по модулю: в браузере перебега нет ❓ (assumptions.md).`
- `port/src/app/province-input.ts` — `*  2 — края нет. Перебег за край (сообщение 2: в 0 и 2 — скорость += перебег·S/400) в браузере не приходит ❓. */`
- `port/src/app/province-input.ts` — `// с карты (вид 2) ближний/дальний — по точке на пергаменте (радар +0x13c…+0x150, не разобран ❓): камера та же`
- `port/src/app/province-input.ts` — `* радару — не разобран ❓) — камера та же. ✅ эталон c2 этапа 13: «Set View 1», «Change View to 1 from 2», «Coord1 0;3714»,`
- `port/src/app/session.ts` — `/** Провинция, в которой наполнялась труба (вход в другую — остаток отброшен, app/pipe.ts pipeOnEnter ❓). */`
- `port/src/app/session.ts` — `// полоса: Process 0x40, затем подсказка фокуса (цикл FUN_081a67a0: курсор сдвинулся или сообщений нет) ❓ порядок — как провинция`
- `port/src/app/session.ts` — `if (!this.game || !c || i === null || this.shell.screen !== 'game' || this.shell.team || c.panels?.info || windowsOpen(this.shell.windows)) return HOVER_NONE; // модальное окно, Province Info — никого ❓ (assumptions.md этапа 84)`
- `port/src/app/session.ts` — `/** Этап 50 (п. 12): новая партия (старт, загрузка) — остаток трубы прошлой отброшен ❓ (у оригинала труба глобальная и её`
- `port/src/app/session.ts` — `// FUN_081f93f0) 📖, точная цепочка вызовов ❓`
- `port/src/app/session.ts` — `// у эталона дважды за кадр входа (тот же AO: ch 0, затем ch 1 was=0 ✅ enter-22, enter-31, views-1); второй вызов ❓`
- `port/src/app/session.ts` — `*  DAT_0865a66a = 0 — до проверки. true — команда съедена. В Realm — полоса Realm (DAT_084c9130), её порт не рисует ❓. */`
- `port/src/app/session.ts` — `// help_frames.py — Process ставит 9 после неё, значит она — позже Process и до рисования ❓)`
- `port/src/app/session.ts` — `// её поставленной постройке командой setEducation (экономика: educate) — в следующем такте ❓`
- `port/src/app/session.ts` — `/** Ввод окна конца партии: Ok (Return) — в главное меню ❓ (у оригинала после кода 0/1 — не разобрано; код 2 — FUN_08145920,`
- `port/src/app/shell.ts` — `*  n (0x19) → 50, m (0x18) → 100 — если realm+0x5c0 = 0 (FUN_081fcb40; ❓ флаг сетевой игры — в Prophecy 0). */`
- `port/src/app/shell.ts` — `*  передаёт; «подобрать» 0x19 — исполнитель читает флаг за концом сообщения ❓ — assumptions.md. */`
- `port/src/app/shell.ts` — `// Add (FUN_081c03f0) — счётчик Tab := −1: цифра (Clear + набор) с людьми, иначе — если кто-то добавлен ❓ (повторный Add`
- `port/src/app/shell.ts` — `*  ограничителя кадра (Realm FUN_081a67a0, Province Info) 📖, у порта — часы кадров окна ❓ (до этапа 83 — кадр браузера)`
- `port/src/app/shell.ts` — `const live = new Map(pc.province.men.flatMap(menOf).map(m => [m.index, m])); // в постройке — остаётся (снимает только смерть ❓)`
- `port/src/app/video-cues.ts` — `//   • звук ролика — канал микшера cVolume(100, 100) из 256 под мастером Soundfx (п. 9 📖 ❓);`
- `port/src/app/warnings.ts` — `case 'warning': return x.text === GROUP_NOT_ALL ? 'warning_group_manypeople' : x.text && WARNING_KEYS.has(x.text) ? x.text : null; // GROUP — племя в событии нет ❓`
- `port/src/app/warnings.ts` — `*  warning_noman2assign. Порт: одиночки игрока ❓ (обход отрядов перед ними — FUN_080e1f70 ранее — не разобран). */`
- `port/src/app/warnings.ts` — `*  посланных (кроме тех, кто уже здесь) — у игрока warning_manytobld. Посланные — выделенные, не внутри этой постройки ❓`
- `port/src/app/web-mode.ts` — `/** Период кадра 0x40 окна, мкс. ❓ У оригинала числа нет (зависит от машины): 1/60 с — частота, при которой ящики сверены и`
- `port/src/input/buttons.ts` — `/** Этап 38, М1: кнопка с повтором и её счётчик удержания k (+0xe5); накопитель acc (+0xe9) — по кнопке, живёт с экраном ❓. */`
- `port/src/input/keys.ts` — `* молчала (этап 34, замечания человека 4, 5, 8). Своё порта: в оригинале (X) keysym зависит от раскладки ❓ — порт берёт место`
- `port/src/view/province/anim.ts` — `//            вызова (в порте — кадров провинции в ближнем виде, out/anim.md §1 ❓);`
- `port/src/view/province/anim.ts` — `/** RandomServer в начале подготовки карты при входе (Screen.prepRng); нет — стартовые кадры 0 ❓. */`
- `port/src/view/province/anim.ts` — `*  пересчёт по людям провинции (живой не игрока и не племени 9 и живой игрока), как вход (core/step.ts) ❓. */`
- `port/src/view/province/anim.ts` — `*  cMap+0x10 = pf после рисования). У оригинала счётчик — с создания cProvince, порт — с входа (out/anim.md §1 ❓). */`
- `port/src/view/province/anim.ts` — `/** Есть живые враги и живые свои в провинции (списки людей; точки входа к этому кадру уже на карте) ❓. */`
- `port/src/view/province/birds.ts` — `if (!fr || !fr.width) continue; // кадр ≥ числа кадров (Rnd = 1) — у оригинала чтение за таблицей ❓`
- `port/src/view/province/bldanim.ts` — `//   пауза +5/+7 (только Vampire, слой 1) — замкнутая формула «цикл кадров + пауза» ❓ (out/assumptions.md).`
- `port/src/view/province/bldanim.ts` — `// Порт (решено без человека, out/assumptions.md ❓): у вида своего состояния нет, поэтому фаза — функция кадров провинции:`
- `port/src/view/province/bldanim.ts` — `/** Фаза слоя (счётчик +3 и сдвиг «адрес >> 4»); в игре — кадров провинции и номер постройки ❓, в сверке — из памяти`
- `port/src/view/province/bldanim.ts` — `*  слоя — замкнутая формула: цикл «кадров + пауза» по кадрам провинции, в паузе слой не рисуется ❓. */`
- `port/src/view/province/fog.ts` — `/** Круги Nature1 (FogEye) — после людей ❓ порядок. */`
- `port/src/view/province/geometry.ts` — `* выбор между соседями по расстоянию в метрике ромба |dx|/(cw/2) + |dy|/(ch/2). Своё решение (❓ функцию попадания`
- `port/src/view/province/geometry.ts` — `*  запуске — здесь та же клетка находится геометрией: ромб карты, содержащий центр людской клетки) 📖❓. */`
- `port/src/view/province/hit.ts` — `//   нарисованный позже (ниже на экране) ❓.`
- `port/src/view/province/hit.ts` — `//   Постройка — непрозрачный пиксель её картинки (кадр 0) под точкой; из нескольких — нарисованная позже ❓`
- `port/src/view/province/hit.ts` — `//   Клетка — ромб, содержащий точку (geometry.cellAt, ❓ своё обращение проекции, проверено тестом как обратная).`
- `port/src/view/province/hit.ts` — `*  у оригинала — пересечение рамки человека FUN_080991d0 с рамкой выделения ❓ в порте не так). */`
- `port/src/view/province/hit.ts` — `* (туман, ≠ 2) — 'o.sight' (этап 33); клетки вне карты не проверяются ❓.`
- `port/src/view/province/panel.ts` — `export const BAR_TEXT: Rect = { x: 0x9a, y: 0x241, w: 0x1e6, h: 0x16 }; // число: внутренность полосы между украшениями (по кадру fopanel3.raw) ❓`
- `port/src/view/province/panel.ts` — `*  если у обработчика миссий есть что показать, FUN_0820f1f0 — ❓ в порте не считается; ✅ в кадрах — недоступна). */`
- `port/src/view/province/people.ts` — `// карте (так строит матрицу ❓ — проверено кадрами: люди в постройках не видны); призрак (doing = 10) — не рисуется.`
- `port/src/view/province/people.ts` — `//   кадров провинции по модулю 6 (cProvince::Do, конец такта); адреса объекта у порта нет — фаза по номеру человека ❓.`
- `port/src/view/province/people.ts` — `// даёт поза снаружи (по умолчанию шаг 0 и без сдвига, ❓ assumptions.md); тесты кадров ищут шаг перебором (Д-39).`
- `port/src/view/province/people.ts` — `/** Анимация человека: .spn и .idx для касты, варианта, действия (действия нет — стоит ❓). */`
- `port/src/view/province/people.ts` — `/** Матрица людей: клетка (x, y) → человек; в клетке один человек (последний из списков ❓ — совпадений в образцах нет).`
- `port/src/view/province/radar.ts` — `//      (Man_IsVisibleToPlayer ≠ 2); племя 9 мигает (яркость ·2 в нечётных кадрах экрана — в порте не мигает ❓).`
- `port/src/view/province/radar.ts` — `//     8 вызовов на клетку) — состояние ГСЧ при входе в провинцию в сохранении нет (assumptions.md ❓);`
- `port/src/view/province/radar.ts` — `*  сколько вызовов было до входа в провинцию, оригинал не хранит (❓ порт берёт 0; кадры эталона: 1361 у новой партии,`
- `port/src/view/province/screen.ts` — `*  (значение редактора ❓), поэтому для кампании берём 0 всегда. */`
- `port/src/view/province/screen.ts` — `// племя игрока: в .tsg — playerTribe (0 ✅); в init.dat поле = 7 (значение редактора ❓) — тогда Prophecy-племя 0`
- `port/src/view/province/screen.ts` — `/** Земля радара строится один раз при входе (FUN_08124a80 → FUN_08125e80); ГСЧ-сдвиг — с зерна (❓ rngDither). */`
- `port/src/view/realm/map.ts` — `//     44 (✅ кадры), поэтому рисуем все (❓ какой из флагов включён — assumptions.md).`
- `port/src/view/realm/realm.ts` — `/** Точка отряда Realm (+0x52/+0x56 объекта) — поля 10 и 11 записи cRealmUnit ❓ (по кадру s4-console ✅). */`
- `port/src/view/realm/realm.ts` — `/** Племя отряда — поле 4 (u8) ❓; палитра спрайта = племя ✅ (s4-console: отряд племени 5 — палитра 5). Рисуются все`
- `port/src/view/realm/realm.ts` — `*  отряды (в оригинале — свои и видимые, флаг +0x48 ❓). */`
- `port/src/view/realm/realm.ts` — `* у племени 0); в init.dat поле = 7 (значение редактора ❓), где оригинал ставит 0 при старте кампании — не найдено ❓.`
- `port/src/view/saveload/saveload.ts` — `//     (0x16, 0x2c) 0x126 × 0x16 шрифтом small_black.mft (cVOEditRow libmvos: рамка и курсор — не разобраны ❓);`
- `port/src/view/saveload/saveload.ts` — `/** Текст строки ввода: сдвиг (1, 2) — подобран по кадру save-name ❓ (cVOEditRow::Paint не разобран). */`
<!-- ❓ в коде: конец -->

<a id="этап-7-economy"></a>

## Этап 7-economy

Источник: [`stages/7-economy/out/assumptions.md`](../../../stages/7-economy/out/assumptions.md).

### Этап 7 — допущения

Всё, что в коде этапа взято с пометкой ❓ или не сверено с эталоном. Пометки: ✅ эталон / 📖 код / ❓ предположение.
Каждый пункт: что, почему не сверено, чем грозит. Таблица всех формул со статусами — [formulas.md](../../7-economy/out/formulas.md);
сценарии против эталона — [scenarios.md](../../7-economy/out/scenarios.md). Блок «❓ в коде» в конце пересоздаёт `npm run gen:assumptions`
(сторож `tests/assumptions.test.ts`).

#### Главное
- **Сверено в эталоне** (✅): 39 проверок этапа 4 (`verified.md`, кроме I1, BI1, K1 — этап 8); 35 сценариев этапа 7: еда,
  голод, смерть, рождение по календарю, выработка, склады (в т. ч. полные), стройка, снос, обучение, наместник (раздача,
  ползунки), лечение (без больницы и с Hosp2), ювелирка и казна, груз ламы, «Stored» Province Info, старт новой партии,
  расстановка людей без места.
- **Не сверено, по коду** (📖) — главное: квоты обучения наместника и Education Centre, логова животных, пирамиды (обучение
  по счётчику), истощение шахты, потеря излишка при полных складах, переход пустой провинции к нейтралам (эталон раньше
  показывает GAME OVER), груз членов отряда. Грозит: расхождение числа в редком случае; правится по сценарию без смены
  устройства модуля.
- **Не восстановить по сохранению** (❓): номер вызова ГСЧ у новорождённых (направление и начальная сытость), нарезка суток по
  кадрам на шкале времени до упора (сытость). Грозит: сытость и направление новорождённого отличаются от эталона; на
  выработку, рождаемость и смертность не влияет (сверено).
- **Не сделано в этапе**: подключение к боковым панелям этапа 14 (этап 14 ещё не в `main` — критерии 4 и 8 закрыты видом
  лаборатории `economy` и командами, решение менеджера спринта); предупреждения `warning_governor1/2`
  (`Province_GovernorWarning` 0x81d86d0 — окно интерфейса, состояние не меняет — этап 14); ходьба людей по пути (поиск пути
  и занятость клеток — этап 8; в порте жадный шаг); `info.health.*` панели.
- **Вне этапа** (`STAGE.md` «Вне этапа»): торговля и караваны (еда каравана — этап 10), мана пирамид и верховный жрец (этап 9),
  Wonderbow и Hall of Wonders (этап 8), окно планирования еды и панели (этап 14), смена владельца провинции целиком (Realm,
  ИИ — этапы 10, 11), миссии (готовность построек по проценту — этап 12).

#### Экономика (`port/src/economy/`)

Сверено в эталоне (этап 4, `stages/4-balance/out/verified.md`) и воспроизведено портом: 39 проверок из 42
(`port/tests/economy-verified.test.ts`); I1, BI1 (предметы), K1 (бой) — этап 8 (критерий 10 этапа 8), в тесте `todo`.
Ниже по каждому аспекту — что сверено сценариями этапа 7 (✅), что только по коду (📖) и что предположено (❓):

1. **Еда, голод, смерть** (`food.ts`, Province_EatHealBirth 0x81db7e0) — ✅ сверено сценариями этапа 7
   (`out/scenarios.md`: Э0, Э1, Э5, Э6): «сытость −сутки → ест (≤1 единицы) → голод/лечение», выбор мясо/кукуруза
   (сытость каждого человека по номеру), −6 HP в сутки при сытости 0, смерть, работник фермы не умирает, массовый голод
   (254 → 16 живых за 480 суток) — разница 0. **Лечение** сытого раненого (+NO_HOSPITAL_HEAL) ✅ Э14 (20 → 10 раненых за 30
   суток). **Больницы** — см. Э18 в `scenarios.md`. **Несколько суток за кадр** (шкала до упора) ✅ Э15: всё, кроме сытости и
   запаса еды, как посуточно; сытость зависит от нарезки суток по кадрам (EatHealBirth кормит ≤ 1 единицы за вызов) — у
   эталона она от настенного времени, по сохранению не восстановить ❓ (порт режет суток за кадр так же, как FUN_081f97e0).
2. **Смерть от голода** — HP 0 → призрак (`doing = 10`), снятие с работы 📖; призрак без ссылок удаляется на следующих
   сутках в Province_EatHealBirth (vslot 8, `manRefs` = 0) ✅ (Э0 s6-year/s7-days, Э6); номер умершего освобождается и
   достаётся новорождённому ✅ (Э6: №56, №276). Ссылки `manRefs` порт не ведёт: в закрытой провинции на мёртвых их нет ❓.
3. **Рождение рабов** (накопитель) ✅ по календарю: сутки рождения, номер, каста, HP, место — 28 рождений в Э1, Э3, Э4, Э5, Э6
   (разница 0). **ГСЧ не сверен:** направление и начальная сытость новорождённого зависят от номера вызова RandomServer,
   а его у эталона между загрузкой и рождением тратят кадры Realm и ИИ — по сохранению не восстановить; тест берёт эти два
   числа у эталона (совместимы с формулой и диапазонами) ❓. **Новый человек** (кусок В1): cMan::cMan 0x8093df0 +
   Man_RecalcStats 0x80937f0 по свойствам касты (`core/castes.gen.ts` из бинарника, `stages/7-economy/src/gen_castes.py`)
   и качеству племени (`Tribe.unkRect`) 📖 ✅ (max сошёлся у всех пересчитанных людей 8 сохранений эталона; рождённые рабы
   s3–s7 — все поля, кроме номера/направления/сытости, ✅; наместник К3 — ✅ по сравнению этапа 7 В2); направление ⌊8·Rnd⌋,
   сытость ⌊Rnd·121 + 130⌋ (fldcw — усечение) 📖, диапазоны ✅; в конец одиночек (FUN_081d7c50) 📖 ✅; номер — первый
   свободный с 1 📖 ✅. Не сделано/❓: patrolIdx (+0x18a) и x, y созданного «в здании» — мусор памяти у оригинала, в порте
   0 / 0xffff ❓; сетки и unk1be = 5 у наследников cFormationLeader не строятся ❓; Rnd = 1.0 даёт dir 8 / сытость 251 ❓;
   ветеран торговца (32) в .data (10000, 140) — похоже на перестановку, взято как есть ❓.
4. **Обучение** (Man_CloneAsCaste 0x81bed40) 📖: FUN_0809c410 переносит cur/max (затем пересчёт: HP и ST — та же доля),
   сытость, опыт (только касте-бойцу), предметы, направление, яд; номера меняются местами; новый — «в точке» (−1, −1):
   причина **3** ✅ (e7-build: мечник из казармы — номер старого, характеристики, сытость, направление, опыт 0, причина 3,
   x = y = 0xffff; было 0 — исправлено, сценарий Р-Э3), +0x100 = 0; в конец одиночек. Rnd звука кадра в Man_GoToWork
   (FUN_0809fec0, зависит от анимации касты) — порт не берёт ❓.
5. **Логова**: животное хозяину — хозяин-одиночка становится лидером отряда ❓ (Man_AddInferior, перестройка списков).
6. **Наместник** (кусок В1): `Governor_Run` 0x80ba970 со всеми частями (снять, школы, включённость, нормировка, квоты,
   раздача по зданиям), Governor_Enable, SetJobKeepSum — по коду 📖; ✅ Э9 (включение, 0/1/10 суток) и Э13 (ползунки:
   веса SetJobKeepSum, раздача сразу после движения ручки — Governor_Run из FUN_08085480, 0/1/10 суток). Ползунок шлёт
   положение в процентах ×100, и при нажатии — текущее (это ввод: вид/этап 14 должен слать две команды `jobSlider`) ✅.
   Квоты обучения (eduQuota, Education Centre) в эталоне не сверены ❓.
   ❓: «скучающие» в закрытой провинции — особая клетка считается заданной (0, 0) (так после загрузки; после посещения
   провинции у оригинала остаётся клетка карты — порт не помнит); в открытой — идут к самой клетке (поиск места
   FUN_08151160 — этап 8); проверка «идёт в Tent/RoadStone» (mode 1, +0x174) не делается; квоты CalcJobQuotas — точные
   дроби вместо long double/double (расхождение возможно только на почти-равенствах). Покупка — человек в дворце ✅ К3.
7. **Бюджет 21 мс** прохода провинций (FUN_081faba0) — в порте каждый цикл проходит все провинции, курсоры
   `Realm.unk5c4` делают полный круг ❓.
8. `+0x400fa` провинции и `gameInfo.flag50` — в Prophecy 0 (пишут только сценарии S3–S7) 📖; в порте не хранятся.
9. **Пустая провинция** уходит нейтралам: только `owner = 7` — остальное Province_ChangeOwner (Realm, ИИ) не делается ❓.
10. **Мана пирамид** (Building_Emulate → vslot14) и **Hall of Wonders** (катапульты) в суточном проходе не считаются —
    модули магии/боя.
11. **Команды**: место фундамента и хэндл — раздел «Кусок Г2»; стрелка панели берёт свободных работников по порядку одиночек ❓; изучаемая каста новой
    школы/казармы/дворца 📖, логова и пирамиды — их единственная каста ❓; поля пирамиды нового здания — нули ❓.
12. **Вытеснение раба мастером** (AssignMan): «первого раба оставить» (носильщик) — признак «у здания есть склад провинции» ❓
    (на число не влияет ✅ L10).
13. **Сообщения** 4, 6, 7 — смысл по коду, текст в игре не сверен ❓: сообщения провинции рисуются на экране, в журнале игры
    их нет. Грозит: не тот текст/повод на панели сообщений (этап 14); на состояние не влияет.
14. **Открытая провинция** (кусок В1, `work.ts`): выработки/стройки/обучения в кадре нет — время Realm заперто 📖 ✅
    (time.md этапа 1). Носильщики и походы работников — только места людей и картинка груза 📖. Упрощено ❓: путь —
    жадный шаг (шов `moveToward`, поиск пути и занятость клеток — этап 8); выход из здания — раздел «Кусок Г2»;
    вход без проверки мест (vslot7: menInside < room); длина анимации ходьбы E = 8 для всех; источники здания — при входе
    (у оригинала — при Place и сносе); q носильщиков — по назначенным (+0xbe); рыба (shape 6) не различается; враги в
    провинции (prov+0x40e7c) не учитываются; TRANSPORT_PERCENT у непроизводящих зданий — 0. Выход из провинции
    (cProvince::vslot2, шов `provinceLeave?`): снесённые постройки удаляются ✅ Э10, Governor_Run 📖; ChangeToEmuMode (сброс
    команд рабов) и место выселенных из снесённой постройки (Building_EvictMen ставит их у выхода) — не сделаны ❓.
15. **Снос** (`demolish`, Building_Demolish 0x81b8800) ✅ Э10: запас пропадает, подвезённое на стройку не возвращается,
    работники свободны, постройка — «Under Demolition» до выхода из провинции. Снос в закрытой провинции (ИИ) — та же
    функция; удаление тогда — при следующем выходе из неё ❓ (ИИ провинцию не «покидает» — этап ИИ).
16. **«Stored» Province Info** = запас готовых складов (resInStores) ✅ П2 (не «постройки + груз»): ядро `storedInStores`.
17. **Склады полны** ✅ Э11: выработка лесопилки при полных складах ждёт места (еду съедают — место освобождается), шахта при
    FreeStoreSpace = 0 — в свой склад. Потеря излишка (полны и склады, и здание-производитель, и места не освобождается)
    в эталоне не наступила ❓ (по коду — AddResource: что не влезло, пропадает 📖).
18. **Груз людей** ✅ Э17 только у одиночки-ламы (не тратится, в «Stored» не входит); груз членов отряда (SubResource берёт
    его первым) — по коду 📖, не сверен ❓ (погонщика с отрядом лам в начале Prophecy нет, консоль отряд не собирает).
19. **Education Centre** (кнопка дворца, команда `upgradePalace`, Palace_UpgradeToECenter 0x8290900): казна −JEWEL_TO_ECENTER,
    `upgraded` = 1 📖; отказ улучшенному дворцу — по cVOBldPalace::Update (кнопки нет) 📖; в эталоне не нажималась ❓
    (Education Centre нужен только квотам обучения наместника, они тоже не сверены). Грозит: неверная цена/флаг — видно
    сразу по казне.
20. **Предупреждения наместника** `warning_governor1/2` (Province_GovernorWarning 0x81d86d0) — не сделаны: это окно
    `cWarningMsg` раз в 100 кадров при ручном назначении, состояние игры не меняет; место — панели этапа 14.
21. **Логова и пирамиды** — по коду 📖, в эталоне не сняты: логов и пирамид в начале Prophecy нет, консоль `building`
    ставит готовую постройку, но хозяина зверей/жреца учить годами. Грозит: срок/условие рождения зверя или жреца.

#### Кусок А: старт новой партии, люди без места при входе

| Что | Оригинал | Порт | Статус |
|---|---|---|---|
| `scenarioFlag` новой партии | в памяти 1 до записи; iScenario::vslot2 пишет cGameInfo+0x50 (0) | 0 сразу в `startNewGame` (заставку ведёт приложение) | 📖 ✅ Y.tsg |
| `settings51` без `.gamesettings` | FUN_0817b410 ставит 0x50 при любой загрузке | только в `newGame`; `loadGame` ядра оставляет значение файла (запись во «Входящие» 5-core) | 📖 ✅ Y.tsg |
| Открытые провинции `unk40a30` | FUN_081f9ff0 при каждой перерисовке карты Realm | пересчёт только при старте партии; при ходе игры (захват провинций, отряды) — дело Realm (этап 10) | 📖 ✅ 34 .tsg |
| Поле провинции отряда Realm (+0x24) | указатель (из номера при загрузке) | `RealmUnit.fields[0]` как номер провинции | ❓ (у игрока в образцах отрядов нет) |
| Тип клетки матрицы людей (cManDiamond) | кто пишет байт типа — не найдено (создаётся с 2) | = байт [0] клетки карты под ней (+0x40 постройки, +0x80 край, 0xb анимации) | ❓; ✅ места 9 рабов (s3-built 2, s6-year 7) = оригиналу |
| Люди С местом при входе | встают по очереди тем же FUN_081cd500 (занятая клетка → поиск) | стоят как в сохранении, занимают клетки до расстановки | ❓ |
| Причина 2 «из постройки», выселение из построек (+0xe9), работники (Building_CanTakeWorker), члены отрядов (FUN_081cdb20) | FUN_081ca040, FUN_081ce810 | не сделано | ❓ не сделано |
| Проходы 1…5 у одиночек | таблица переходов 0x8389274 | по коду лидеров (проверен случай 0 — рабы) | ❓ |
| Кольца FUN_081508e0 | без предела | до 256 | ❓ |
| Постройки на карте к FUN_081ca040 | Place всех построек (FUN_0813c120) в cProvince::vslot1 до FUN_081ca040 | флаг 0x40 из списка построек по маске +0x5c (`economy/place.ts`) | 📖 |
| Люди ходят в провинции | 2–4 с в эталоне — идущие сдвигаются | заглушки: время в провинции не идёт | остаток Н1/Н3 |

#### Кусок Г: лаборатория, действия, play.html

| Что | Как в порте | Статус |
|---|---|---|
| Клетки новых построек в состояниях econ-* и в форме «построить» | клетки карты провинции 25, проходящие проверку места (`tests/economy-place.test.ts`) | 📖 (кусок Г2) |
| Состояния без команды игрока | склады наполнены/опустошены, 90 «консольных» рабов (копии раба, номера — следующие после наибольшего в провинциях и отрядах Realm), раны (HP = max/2), пустая провинция — правкой полей | ❓ (характеристики копий — образца; P1 ✅ только по числу взрослых) |
| «In province stores» (`bld.inStores`) | `recount().inStores[ресурс]` (cProvince::vslot67 0x81d3300 — resInStores) | 📖; оригинал держит поле пересчитанным на Emulate/EatHealBirth — в открытой провинции может отставать ❓ |
| «Days left» в виде и адаптере | без сброса таймера, который делает School_DaysLeft при не-учёбе (вид не меняет состояние) | ❓ (в оригинале панель сбрасывает таймер) |
| `bld.need` | строкой «ресурс n» по ненулевой цене; что именно рисует cVOBldConstr — решит этап 14 | ❓ формат |
| `info.health.*` (место панели этапа 14) | не дано: в коде Province Info «health» не найдено | не сделано |
| Действия лаборатории | от имени владельца провинции (`tribe = owner`), не `playerTribe` (у `init` он 7) | своё (лаборатория) |
| Вместимость после загрузки | хук `EconomyModule.loaded` в `createRunner`: `capacity` всех построек из selap (Store1_InitCommon ✅ B2); у заглушки — как в файле | 📖 ✅ B2; на стандартном selap разницы нет (0 построек) |
| `/play.html` | по умолчанию `economy=original`; боковых панелей (назначить, построить) нет — этап 14 | — |

#### Кусок Г2: постановка здания (`economy/place.ts`)

Сделано по коду 📖: проверка места cBuilding::vslot5 0x81b3900 (прямоугольник в мире FUN_081b0610, трава под следом, соседи
без построек, связность проходимых соседей, люди под следом, поля карты у построек ИИ) и cBld_Hut/Boathouse::vslot5 (лес/вода
по маске +0x18c, HUT/BOATHOUSE_MIN_DISTANCE), след — маска +0x5c (`footprints.gen.ts`, генератор
`stages/7-economy/src/gen_footprints.py`; тот же источник у `app/terrain.ts` → `core/placemen.ts`), хэндл — первый
свободный в buildingByIndex[1…0x1fff] (cBuilding::cBuilding 0x81b4db0), ничего не списывается (needLeft = цена),
перемешивание мест выхода типа при постановке (FUN_081b0410, RandomServer — n вызовов), выход FUN_081b4360.
✅ эталон: обе постройки, поставленные в игре во всех .tsg `work/` (Hut (24, 75), Store1 (33, 103) провинции 25), проходят
проверку; клетки людей 3×3 под маской (FUN_081b2d80) = клетка карты по таблице DAT_0865a420 (модель `placemen.ts`).

| Что | Оригинал | Порт | Статус |
|---|---|---|---|
| Нет карты провинции (шов World не дан или файлы карты не загружены — закрытая провинция лаборатории) | игрок ставит только в открытой провинции | `build` ставит без проверки места (как раньше) | ❓ решено без человека: тесты и состояния без карты остаются рабочими; в приложении провинция открыта — карта есть |
| Порядок мест выхода типа | список общий для типа, перемешан при статической инициализации и каждым Place с начала процесса (в .tsg нет) | начальный — порядок построения FUN_081b0060; перемешивание — только при `build` | ❓ |
| Place всех построек при входе в провинцию (FUN_0813c120 → FUN_081b0410: Rnd на каждое место выхода каждой постройки; перед ним Rnd птиц) | есть | не делается: ГСЧ при входе не тратится | ❓ (ГСЧ не сверен) |
| Человек на месте выхода (других нет) | отталкивается (FUN_0809c070) | место занимается без толчка | ❓ |
| Люди под следом | матрица людей есть только у открытой провинции | проверяются всегда: живые на карте, не в здании; умирающие/призраки не мешают | ❓ |
| Тип клетки людей у места выхода | байт матрицы людей | байт клетки карты под ней (как `placemen.ts`) | ❓ (для клеток построек ✅ совпадает с FUN_081b2d80) |
| Доступность кнопки постройки | `globalTable` (0x865a760, 58 байт сохранения, по типу; ≠ 0 — кнопка есть; меняют миссии и чит allbuilding) | `build` не проверяет | ❓ (панель — этап 14, миссии — 12) |
| Постройки ИИ | путь cEmpireAI не разбирался | поля карты ИИ в vslot5 — да | ❓ |
| Постройки карты (init.dat) | ставятся Place без vslot5 | правилам места не подчиняются (часть не прошла бы: напр. Farm1 463 провинции 25 — «Cannot close down areas») | 📖 |
| Чит быстрой стройки (DAT_084c9124 и Intuition+0x74: стадия 2 сразу), FUN_081b6100 (+0x11 по клеткам), туман FUN_081b0880, биты племени клеток | есть | не сделано (вид, туман, чит) | — |
| Цель похода к зданию | — | клетка людей в центре клетки (x + w/2, y + h/2); «дошёл» — шаг в след по маске | ❓ |

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/app/economy-values.ts` — `*  провинции, как monthlyOf ювелирки ❓ (что берёт JewelRecipe здания — запас провинции или свой — не разобрано); не ювелирка — null. */`
- `port/src/app/economy-values.ts` — `/** Ювелирка (cVOBldProcessor): рецепт — сколько золота, нефрита берёт и сколько драгоценностей даёт (jewelRecipe) 📖 ❓. */`
- `port/src/core/newgame.ts` — `// 📖 код, ❓ предположение. Сверка — tests/newgame.test.ts (С6 этапа 5: init.dat → новая партия эталона → Y.tsg).`
- `port/src/core/newgame.ts` — `*  3) провинция, где стоит отряд Realm игрока (FUN_0812c1e0 +0x20 — племя, FUN_0812c490 +0x24 — провинция ❓ номер).`
- `port/src/core/placemen.ts` — `// проверен objdump: тот же код, что у лидеров отрядов). Пометки: ✅ эталон, 📖 код, ❓ предположение.`
- `port/src/core/placemen.ts` — `// Что в порте упрощено (❓, stages/7-economy/out/assumptions.md):`
- `port/src/core/placemen.ts` — `const RING_MAX = 0x100; // число: предел колец порта (у оригинала цикл без предела) ❓`
- `port/src/core/placemen.ts` — `/** FUN_0814fd20 (BattleOps.menReach). Нет — путь считается найденным ❓. */`
- `port/src/core/placemen.ts` — `*  без места (у оригинала затем Man_PlaceOnMap: «on wrong position» и смерть ❓ не сделано) 📖 этап 35. На карту не ставит.`
- `port/src/core/placemen.ts` — `/** FUN_081cd500: поставить человека (без места из Realm — FUN_081ce810 причина 1, ❓ не сделано). */`
- `port/src/core/placemen.ts` — `if (!inDiamond(n.x, n.y)) break; // у оригинала — Fatal «GetManDiamond : Wrong position» ❓`
- `port/src/core/placemen.ts` — `*  (оригинал ставит их на сырую точку и разводит при входе ❓); в открытой — ringFreeCell (cProvince::vslot5, этап 28). */`
- `port/src/core/placemen.ts` — `* (DAT_084c9320). Нет — null (оригинал: (−1, −1), «VOID_POS»). Тип клетки — модель порта (байт карты под ней) ❓. 📖`
- `port/src/core/placemen.ts` — `// тип клетки людей ❓ (шапка) = байт [0] клетки карты под ней`
- `port/src/core/placemen.ts` — `if (!st) return null; // у оригинала кольца не кончаются (в провинции такого не бывает) ❓`
- `port/src/economy/cargo.ts` — `if (room < k) k = Math.max(0, room); // ❓ переполненная постройка (room < 0): у оригинала — ushort-перенос, не воспроизводим`
- `port/src/economy/commands.ts` — `*  дворец — торговец (cBld_Bossbld: SetEducatedType(0x20)) 📖; логова и пирамиды — их единственная каста ❓. */`
- `port/src/economy/commands.ts` — `b.pyramid = { unk230: 0, victimsLeft: new Array<number>(CASTE_COUNT).fill(0), manaPerVictim: new Array<number>(CASTE_COUNT).fill(0), tail: [0, 0, 0] }; // поля пирамиды — модуль магии ❓`
- `port/src/economy/commands.ts` — `*  порядку списка одиночек ❓ (кого берёт стрелка панели — не разбирали). Мастер вытесняет раба (AssignMan) 📖 ✅ L9, L10. */`
- `port/src/economy/commands.ts` — `*  командире в наборе пропускается (у оригинала ещё условие vtable+0x98 командира ❓ — здесь его нет). Только в открытой`
- `port/src/economy/commands.ts` — `// проверка места (cBuilding::vslot5 и Hut/Boathouse) — по карте провинции; карты нет — без проверки ❓`
- `port/src/economy/emulate.ts` — `// Пометки: 📖 код, ✅ эталон, ❓ предположение. construction.md, production.md.`
- `port/src/economy/emulate.ts` — `*  vslot14 (мана пирамиды — модуль магии, этап 9: здесь не считается ❓), vslot15 (логово) 📖. */`
- `port/src/economy/emulate.ts` — `if (nS === 0 && nB === 0) break; // в оригинале деление на 0 (нет работников, но материал в здании) — не бывает ❓`
- `port/src/economy/events.ts` — `/** Номера сообщений провинции (balance/*.md; ❓ у 4, 6, 7 — смысл по коду, текст в игре не сверен). */`
- `port/src/economy/events.ts` — `storeFull: 4,        // число: свободно в складах < 10 ❓ смысл (FUN_081d4510)`
- `port/src/economy/events.ts` — `noResource: 6,       // число: стройке нечего взять, и ресурс никто не производит ❓`
- `port/src/economy/events.ts` — `noProduction: 7,     // число: стройке нечего взять ❓`
- `port/src/economy/events.ts` — `noSlaves: 8,         // число: стройке нечего взять, рабов нет ❓`
- `port/src/economy/food.ts` — `// эталон держит призраков со ссылками (этап 20, Р-4); держатели ссылок, которых порт не ведёт (ИИ боя), — ❓`
- `port/src/economy/food.ts` — `p.owner = NEUTRAL_TRIBE; // Province_ChangeOwner — остальное (Realm, ИИ) не делается ❓ (этапы 10, 12)`
- `port/src/economy/food.ts` — `*  если отряд пуст ❓ (смерть лидера с живыми членами — модуль людей, этап 8). */`
- `port/src/economy/food.ts` — `/** Man_AddHP 0x80988c0: HP += d в [0, max]. HP 0 — смерть: в порте сразу призрак (doing = 10) и снятие с работы ❓`
- `port/src/economy/food.ts` — `*  ❓ (поиск клетки vslot52 без карты не делается; трасса суток мест не сверяет). Этап 28, решено без человека. */`
- `port/src/economy/formulas.ts` — `// псевдокод work/4-balance/readable/theocracy.real). Пометки: ✅ эталон (verified.md), 📖 код, ❓ предположение.`
- `port/src/economy/formulas.ts` — `*  3 — HOSPITAL3_Heals (Province_EatHealBirth) 📖 food.md. Лечение не умножается на сутки ❓ (так в коде: один раз за вызов) 📖. */`
- `port/src/economy/frame.ts` — `*  Building_EvictMen 0x81b8a00 (люди внутри выходят; их место на карте — модуль людей ❓) и FUN_0813bd40 (удалить из списка);`
- `port/src/economy/governor.ts` — `if (st.screen.kind === 'province' && st.screen.province === index) leaveBuildingOpen(st, index, p, gov, ctx); // userCmd 5 ❓ кадр`
- `port/src/economy/governor.ts` — `*  и нажимается при vslot27 📖 — порт отказывает и улучшенному. В эталоне не сверено ❓ (assumptions.md). */`
- `port/src/economy/governor.ts` — `*  назначен (vslot 0xf0 = 0) 📖. Проверка «идёт в Tent/RoadStone» (mode 1, +0x174) — поля нет в сохранении ❓ (не делается). */`
- `port/src/economy/governor.ts` — `*  ближайшему свободному месту у неё (FUN_08151160; в порте — к самой клетке ❓, поиск места — этап 8). Закрытая: поле`
- `port/src/economy/governor.ts` — `*  посещения (остаётся от карты) — порт не помнит, считает (0, 0) ❓. */`
- `port/src/economy/men.ts` — `*  источник/склад для переноски, +0x114/+0x130 — runtime, в порте ❓ «есть склад провинции» для добывающих). */`
- `port/src/economy/men.ts` — `*  «есть готовый склад провинции» ❓ (на число вытесненных не влияет — только на то, какой раб уйдёт). */`
- `port/src/economy/men.ts` — `*  Поля, которых конструктор не пишет (patrolIdx +0x18a; x, y у созданного в здании), — 0 / 0xffff ❓. У наследников`
- `port/src/economy/men.ts` — `*  cFormationLeader: leadPct = (100, STAMINA/ATTACK/DEFENSE_MUL_IN_FORMATION), сетки (+0x1e0, unk1be = 5) — не строятся ❓. */`
- `port/src/economy/men.ts` — `*  ссылок; порт убирает сразу ❓ (ссылки manRefs не ведутся). Rnd звука кадра в Man_GoToWork (FUN_0809fec0) — не берётся ❓. */`
- `port/src/economy/pass.ts` — `// бюджета не имеет: каждый цикл проходит все провинции, курсор делает полный круг и остаётся на месте ❓ (assumptions.md).`
- `port/src/economy/place.ts` — `// _other/081a0000…, _other/081b0000…) 📖. Пометки: 📖 код, ✅ эталон, ❓ предположение.`
- `port/src/economy/place.ts` — `*  построек из сохранения считается выполненным ❓ (этап 26). Затем палатки — FUN_0813c010 (placeTents, этап 35). */`
- `port/src/economy/place.ts` — `*  человека, можно встать); иначе первое, где можно встать, но стоит человек (оригинал его отталкивает — FUN_0809c070 ❓`
- `port/src/economy/school.ts` — `*  становится лидером отряда ❓ (как список лидеров/одиночек меняется при этом — не разбирали). */`
- `port/src/economy/stock.ts` — `/** Свободно в готовых складах: Σ(capacity − Σ6 ресурсов) (FUN_081d4510(prov, 1)) — сообщение 4, если < 10 ❓ смысл 📖. */`
- `port/src/economy/work.ts` — `// Что в порте упрощено (❓, stages/7-economy/out/assumptions.md):`
- `port/src/economy/work.ts` — `//     начальный порядок — порядок построения ❓; человека на занятом месте оригинал отталкивает (FUN_0809c070) — нет ❓;`
- `port/src/economy/work.ts` — `//     вход — без проверки мест (vslot7: menInside < room) ❓;`
- `port/src/economy/work.ts` — `const E = 8; // число: длина анимации ходьбы (endFrame) ❓ — у оригинала из .idx касты (FUN_0809bef0)`
- `port/src/economy/work.ts` — `*  (рыба 6 — по флагу здания ❓ не сделано; драгоценности — нет в таблице ❓ 0). */`
- `port/src/economy/work.ts` — `/** Середина здания — цель похода (клетка людей в центре клетки (x + w/2, y + h/2)) ❓. */`
- `port/src/economy/work.ts` — `*  ❓ (поиск пути cRouteSearch, обход препятствий — этап 8 подставит свою функцию). */`
- `port/src/economy/work.ts` — `*  (Armourer_InitCommon 0x827e9c0, носят дерево — этап 23) 📖; у прочих — 0 ❓. */`
- `port/src/economy/work.ts` — `*  мастера (Building_DispatchCarriers) 📖. Числа — назначенные (+0xbe) ❓. */`
- `port/src/economy/work.ts` — `*  d = (Δx)² + (Δ(y + h/2))² >> 2 📖. В порте — при входе в провинцию и по требованию (у оригинала — при Place и сносе) ❓. */`
- `port/src/economy/work.ts` — `if (!ok(t) || consumes(t, r) || !(t.stock[r] !== 0 || produces(t, r))) continue; // темп выработки > 0 ❓ — «производит»`
- `port/src/economy/work.ts` — `*  +0xfc = 3 «стоит», +0x100 = 0 📖. Места нет — остаётся внутри (оригинал: return 0), false. Нет карты — «можно встать» везде ❓.`
- `port/src/economy/work.ts` — `*  карте, «можно встать» — байт клетки карты (нет карты — везде ❓); предпочтение — x, y человека (+0xef/+0xf3 = место до входа:`
- `port/src/economy/work.ts` — `const q = manToMapCell(c.x, c.y); // тип клетки людей = байт клетки карты под ней ❓ (как core/placemen.ts)`
- `port/src/economy/work.ts` — `*  следующий шаг к цели 📖 (путь — шов moveToward ❓). */`
- `port/src/economy/work.ts` — `/** Идти к клетке (FUN_080a85d0; «скучающие» наместника) — к самой клетке ❓ (поиск свободного места FUN_08151160 — этап 8). */`
- `port/src/economy/work.ts` — `*  +0x40b98), затем одиночки (+0x40bb0) 📖; порядок списков в кадре ❓. Этап 47 (замечание 21): без командиров готовый`
- `port/src/economy/work.ts` — `// сходятся покадрово); у оригинала один автомат cMan::Process — шов модулей ❓ (stages/76-pyramid-priest/out/assumptions.md)`
- `port/states/built/economy.ts` — `/** Наибольший номер человека в сохранении (провинции и отряды Realm) — новые «консольные» люди берут следующие ❓. */`
- `port/states/built/economy.ts` — `'(Province_AddResource 📖), сообщение 4 (мало места ❓ смысл).',`
- `port/states/built/economy.ts` — `'нет; характеристики — копии ❓); 1 сутки Realm. Births per year = 10 ✅ P1 verified.md.',`
- `port/states/built/economy.ts` — `description: 'Новая партия; у 10 рабов HP (cur[0] +0x60 ✅) — половина максимума (правка поля: ран без боя не бывает ❓); ' +`
<!-- ❓ в коде: конец -->

<a id="этап-8-combat"></a>

## Этап 8-combat

Источник: [`stages/8-combat/out/assumptions.md`](../../../stages/8-combat/out/assumptions.md).

### Этап 8 — допущения

Всё, что в коде этапа взято с пометкой ❓ или не сверено с эталоном. Пометки: ✅ эталон / 📖 код / ❓ предположение.
Каждый пункт: что, почему не сверено, чем грозит. Таблица формул со статусами — [formulas.md](../../8-combat/out/formulas.md); сценарии против
эталона с числами — [scenarios.md](../../8-combat/out/scenarios.md) (сводная таблица сверху); разбор кода — [mechanics.md](../../8-combat/out/mechanics.md).
Блок «❓ в коде» в конце пересоздаёт `npm run gen:assumptions` (сторож `tests/assumptions.test.ts`); в него входят
`port/src/combat/**` и файлы этапа 8 в чужих модулях (`src/app/combat-*.ts`, `states/built/combat.ts`, `src/core/gameend.ts` —
таблица `FILE_STAGE` в `port/scripts/gen-assumptions.ts`).

#### Главное
- **Сверено в эталоне** (✅, записи `work/8-combat/`, срезы `records/`): урон удара и выстрела (361 из 366, остаток — яд/серьга
  в том же кадре), опыт за удар и убийство (79 из 79), выносливость (ходьба, покой, удар, выстрел, пороги 80 %/50 %),
  I1, BI1, K1; **маршруты** — 32 записи R1–R11 (×2–3): клетки и время прибытия (или клетки без прибытия), разница 0
  кадров; **бои** — 13 из 23 записей B1…B9 кадр в кадр до конца записи (3 — с подстановкой исхода «переминания», ГСЧ),
  10 — до первого отскока лучника (ГСЧ; в т. ч. B4 р1 — после исправления жадного пути, кусок И), досъёмка **B4x ×11** — до
  отскока кадр в кадр с фазами из записи (без подбора) и с совпадением памяти эталона: осмотр, очередь, цены шага 18,
  цели, пути; предметы Axe of Nature, Immortal Shield, Four
  Winds, Earring of Life, Snake Bow; проценты командира и максимумы под командиром; марш отряда кадр в кадр (0 из 942);
  исход боя отряда; окна итогов (5 боёв по числам, 14 кадров — 100 %); GAME OVER (B3 р1, `gameover/rep1`; 3 кадра — 100 %);
  капитуляция (B4 р1, B5 р2/р3 — с кадром проверки из записи); **сдача игрока и захват дворца — порт по записи
  `capture/surrender` р1/р2 кадр в кадр (захват +69/+70 кадров от приказа)**; **атака по приказу и бег — порт по записям
  A1/A2 ×2 кадр в кадр** (бег ×1,5 с кадра записи, первый удар); **смена владельца провинции к врагу — порт по досъёмке
  `owner/rep1`** (кадр, здания, драгоценности); панели человека и группы — кадры 100 %.
- **Только по коду** (📖, в эталоне не наблюдалось): смена владельца провинции **к игроку** (вход отряда в чужую провинцию —
  поход через Realm не снят, этап 10; сам `Province_ChangeOwner` сверен в обратную сторону); захват здания врагом (делает
  только боевой ИИ — этап 11); выпадение предмета в конкретную клетку; K34 (ST 80 % патрульного — патруля в порте нет);
  ядро пушки и ракета; яд/оглушение/страх/ослепление сверх Snake Bow; герои.
  Грозит: расхождение в редком случае; правится по сценарию без смены устройства модуля.
- **Не восстановить** (❓): состояние ГСЧ эталона (птицы, радар, консоль, интерфейс тратят вызовы) — случайные исходы
  (отскок лучника, переминание стоящих, кадр проверки капитуляции) у порта другие; фаза анимации стояния каждого человека
  и сдвиг общего счётчика кадров — в трассах B1…B9 и `.tsg` их нет, при сверке **подбираются** (п. 10); в B4x фаза снята
  (кадр анимации +0x120) — подбора нет.
- **Не сделано / не решено**: бой после первого случайного события (отскок лучника) не сверяется — исход и потери там
  не проверяются (п. 4); бой строем упрощён (п. 6); сдвиг идущего между клетками и взрывы на кадре не рисуются (п. 9); одичание ягуара,
  Wonderbow (каста 40) — свой осмотр; патруль (mode 8) и с ним K34 (п. 1); призраки из сохранения порт убирает раньше
  эталона (п. 7).
- **Вне этапа** (`STAGE.md`): заклинания и мана, верховный жрец (этап 9); автобой и походы через Realm (этап 10); тактический
  ИИ сверх «стоит и отвечает», захват зданий врагом (этап 11); точки входа и условия миссий (`missions.check`, этап 12);
  цвет критических чисел панели (этап 14).

#### 1. Движение (`move.ts`, `frame.ts`)
- ✅ Шаг по клеткам, скорость касты · ST/STmax, лес 60 %, пустыня 75 %, ST при ходьбе и в покое — R1–R11 (32 записи): с
  прибытием (R1–R5, R8, 18 записей) — время прибытия разница 0 кадров, без прибытия — те же клетки (допуск теста ±3 кадра,
  эталон между повторами ±1 — обоснование в шапке `tests/combat-routes-oracle.test.ts`).
- ✅ **Атака по приказу и бег в атаку — порт по записям A1 р1/р2, A2 р1/р2** (`tests/combat-orders-oracle.test.ts`, кусок З2):
  приказ `manAttack` в кадр приказа эталона → кадр начала бега (300/310/298/315), скорость 97 → 145 (×1,5), смены клетки
  до удара (12–13 шагов) и первый удар (345/348/338/355) — кадр в кадр; оба бойца по кадрам (клетка, направление,
  mode/status/doing, HP, ST, у своего — скорость и бег) совпадают до конца записи, кроме направления стоящего после боя
  (@450–461 — переминание, ГСЧ). Свободных параметров нет (фаза стояния — как в порте; подбор её лучше не делает).
- ✅ Порог бега (условие — по коду, кадр — по записям): `Man_UpdateSpeed` 0x80995f0 (readable `cMan.c`): `runBonus := 0x32`, если mode 4, status 4, цель жива,
  ST ≥ `RUN_STAMINA_PERCENT`·STmax/100 и `FUN_080add00(this, цель) < 0xb`; `FUN_080add00` — расстояние `manDistance`
  (`grid.ts`: ряды y считаются парами), отсюда «16–20 рядов» записей = 8–10 клеток. Кадр начала бега у порта = эталону во
  всех 4 записях.
- ❓ `VM_GetFrameCounter` — у оригинала общий счётчик игры; порт считает кадры с входа + сдвиг `vmBase` (п. 10). Грозит:
  фаза событий «раз в 10/100 кадров» (яд, attackers).
- 📖 Вход в здание (R8 — у эталона внутрь не вошёл, `building 0`; в порте — тест «в здание» по складу); вслед за командиром
  в здание (`Man_CmdToBuilding`) — не сделано ❓.
- 📖 **K34 «ST := 80 %» — только у патрульного:** в `Man_PlaceOnMap` 0x8095860 (readable `cMan.c`) присваивание
  `st = maxSt·MIN_WALK_STAMINA_PERCENT/100` стоит в конце ветки `patrol ≠ 0` (случайная точка патруля). **Не сделано**:
  патруль (mode 8) в порте не ходит — патрульный стоит; точки патруля приходят из сохранений миссий. Грозит: патрульный
  после входа в провинцию с полной ST вместо 80 %.
- Длинные маршруты R1, R6, R9 (≈ 4500 кадров) — только в `check:full` (`THEO_FULL`), решено менеджером этапа.

#### 2. Поиск пути и очередь путей (`route.ts`, `requests.ts`)
- ✅ Жадная прямая, затем волна: клетки пути и время прибытия — R1–R5, R8 (`tests/combat-routes-oracle.test.ts`); без прибытия
  (недостижимая цель R7, занятая R9, свой человек R11, закрытый проход R10, вода R6) — те же клетки за время записи и кадр
  последней смены клетки в допуске. R1, R6, R9, R10 (до ~4500 кадров) — только в `check:full`.
- ✅ / ❓ **Очередь путей и сервер осмотра: 30 мс настенных часов.** У оригинала обслуживание идёт квотой 40000 и добором по
  10000, пока не прошло 30 мс настенного времени (📖 `cProvince::Do` 0x81dafc1…0x81db122); порт считает, что всегда
  успевает (добор — пока вызов что-то делает). Решено менеджером этапа без человека. ✅ На 11 записях B4x (кусок И) число
  вызовов сервера осмотра в каждом кадре (по убыванию задержек всех запросов очереди), очередь и цены `DAT_0865aa84/88`
  совпали с портом во всех кадрах до отскока — обрезания по времени не было ни разу. ❓ Остаётся: на медленной машине
  оригинал может отложить запрос на кадр — порт нет (не наблюдалось). К расхождениям боёв отношения не имеет (B4 р1 — п. 2
  ниже).
- ❓ Предел колец волны `RING_MAX` (у оригинала цикл без предела); барьер — из текущего байта карты; след постройки — по
  флагам (§3.2 mechanics.md). Грозит: на больших картах путь может не найтись там, где оригинал найдёт.
- ✅ **Жадная прямая (FUN_0814f540 по людям, FUN_08151a10 по карте): план FUN_0814eea0 пересчитывается только после шага в
  обход** (план сбрасывает флаг, обход ставит; шаг по b/s лишь уменьшает счётчик) — исправлено куском И; до этого порт
  пересчитывал каждый шаг, и в толпе путь по людям «не находился» (B4 р1 @185: у 284 грубый [4] вместо точного). Доказано
  на B4x р7 и р11 (тот же кадр появления врагов, что в B4 р1): путь 284 в кадре 183 в памяти эталона `[1,2,4,5,4,3]` —
  теперь и у порта; пути всех людей B4x р8–р11 (снят массив пути +0x158) = эталону до отскока; маршруты R1–R11 — без
  изменений.

#### 3. Осмотр (`look.ts`)
- ✅ Задержка запросов считается вызовами сервера, а не кадрами; порядок «путь/осмотр» — по цене прошлого кадра. Напрямую —
  B4x ×11 (кусок И): у каждого живого человека в каждом кадре до отскока «в очереди», задержка, «готов», найденный, цель
  погони `targetX/Y`, а также очередь сервера по порядку и цены шага 18 — как в памяти эталона.
- ❓ Типы осмотра 2–5, 7–9 не разобраны (осмотр строя — перебор прямоугольника; ИИ — этап 11); `FUN_0814aea0` (спирали) —
  без предела числа; Wonderbow (каста 40, `FUN_08065d00`) — как у всех. Грозит: другой выбор цели в бою строем и у
  Wonderbow.
- ❓ Глобальная дальность `lookRange` (0x85a5870) без флага охраны — что пишет, не найдено.

#### 4. Бой: удар, ответ, смерть (`fight.ts`, `damage.ts`, `battle.ts`)
- ✅ Урон, опыт, ST, кадр удара по событию анимации, период 18–19 кадров, смерть и призрак, конец боя через 50 кадров,
  флаг боя — бои кадр в кадр (сводка `scenarios.md`).
- ❓ **Отскок лучника** `trunc(9·Rnd − 4)` и переминание стоящих берут ГСЧ; состояние ГСЧ порта ≠ эталона (п. 10) → B3 ×3,
  B4 ×3, B4x ×11, B6 ×2, B8 ×2 сходятся только до первого отскока; **после отскока бой не сверяется вовсе**: тест проверяет
  смерти до отскока (те же люди в те же кадры), а исход и потери после отскока не сравниваются (теста на распределение
  исходов нет). Грозит: исход длинного боя с лучниками у порта может отличаться от эталона при «том же» старте.
- ✅ B5 р2/р3 после капитуляции (@217/@199): разобрано куском З1 — «переминание» стоящего победителя (ГСЧ); с подстановкой
  исхода эталона кадр в кадр до конца записи; окно итогов B5 р2 совпадает (повтор HP).
- ❓ Счётчик потерь `losses` — порта (у оригинала его нет; окно итогов считает по переписи до/после ✅).
- ❓ Fear/blind/stun-таймеры (K46–K48): ставятся по коду, что запрещают — не разобрано, в поведение не превращены.
  Грозит: Bone Horn и Mask of the Snake в порте не мешают врагу.
- ❓ Урон по заклинателю без заклинателя (`damage.ts`) — проверка «враг» не делается; заклинания — этап 9.

#### 5. Снаряды (`missiles.ts`)
- ✅ Стрела летит ⌈длина/ARROW_SPEED⌉ кадров, не промахивается, урон по снимку ATT; Snake Bow — яд −10 раз в 10 кадров (B6).
- 📖 Копьё, ядро пушки (клетка 100 %, кольца 50/25 %), ракета — в эталоне не сняты. Классы `cHeroArrow`/`cHeroSpear` ❓.
- ❓ `cLightningUFO` (Spears of Lightning) — не сделано.

#### 6. Строй и отряд (`squad.ts`, `formation-fight.ts`)
- ✅ Вступление (`Man_AddInferior`), проценты командира [100, 150, 125, 135], максимумы 120/18000/50/40, марш (Follow,
  +15 в ногу, +17 шаг командира, +90 прибытие, сдвиг строя) — кадр в кадр. Бой отряда — **исход и режимы** (Victory ×2,
  подчинённые mode 4, командир 7/6) ✅, кадры — нет.
- ❓ **Бой строем упрощён:** осмотр строя (`FUN_08065930`) заменён перебором клеток прямоугольника (порядок ❓, цены в квоте
  нет); заклинания жрецов строя (`FUN_080afdd0`) и свой удар командира (`Man_AttackInFormation`) не делаются; сброс пути
  командира без назначений — нет. Грозит: в бою отряда другой порядок целей и потери (исход в двух записях — тот же).
- ❓ Раскладка по 4 сеткам (S2) и повороты строя (S3) — 📖, кадрами GROUP сверены только места после марша.
- ❓ У врагов ИИ-племени при появлении ST 14400, ATT 44 (не 12000/40) — множители ИИ-племени не разбирались; в сверке
  поля берутся из трассы.

#### 7. Захват, капитуляция, конец боя, GAME OVER (`battle.ts`, `capture.ts`, `core/gameend.ts`)
- ✅ Окно итогов (Victory = есть свои живые или владелец — игрок, 7 категорий × до/после) — 5 боёв; GAME OVER — B3 р1,
  `gameover/rep1`; капитуляция (перевес ≥ 10, переход в раба с HP/ST по доле, призрак старого номера) — B4 р1, B5 р2/р3.
- ✅ **Сдача игрока и захват дворца — порт по записи `capture/surrender` р1/р2** (`tests/combat-capture-oracle.test.ts`,
  кусок З2): новая партия → провинция 25 → люди трассы в кадры их появления → приказ «в дворец» обоим выделенным в кадр
  приказа эталона. Сдача: в кадр начала боя (515/516) «Player surrenders» — все 20 зданий и раб → племя 1, владелец 0;
  флаги боя (battleSituation, battleStatFrames 50 → 16 и стоп при появлении разведчика, hostilesPresent) — по кадрам как у
  эталона. Захват: дворец → племя 0 в кадр **939/942 = +69/+70 от приказа — как у эталона**; клетки разведчика и мечника с
  кадром каждой смены — точно; захватил первый дошедший (р1 — мечник: Guard 7/13, р2 — разведчик: Rest 6/13), внутрь не
  вошёл; остальные 19 зданий — племени 1; владелец 0. Все люди трассы (раб, cMitemObj, враг, разведчик, мечник) — без
  расхождений от первого кадра трассы до захвата. Свободные параметры (в трассе В2 их нет): направление двух выделенных и
  врага на кадр приказа, фаза стояния врага — подбор (полное совпадение: р1 — 2 пары направлений из 64, р2 — 1).
  После захвата (бой 1 на 1 с подошедшим врагом и т. д.) сверка не держится: р1 — разведчик @956, р2 — мечник @960 (шаг
  на кадр позже/раньше, подход к уже своему дворцу), враг — @1063/@993; это вне захвата, причина не разбиралась ❓.
- ❓ **Кадр проверки капитуляции** задаёт ГСЧ эталона (счётчик `DAT_084ca13d`) — при сверке берётся из записи; «сильный»
  враг (≥ 20 при герое/верховном жреце, vslot 0x5c/0x8c) — не разобран; начальное значение счётчика и сброс при входе ❓.
- ✅ **Смена владельца провинции к врагу** (`Province_ChangeOwner` 0x81d6570 из `FUN_081c94c0` в конце боя) — досъёмка
  `owner/rep1` (кусок З2, `src/owner.py`) и порт по ней (`tests/combat-owner-oracle.test.ts`): старт — `battles/B1/start.tsg`,
  где игроку отдана ещё провинция 32 (`src/owner_save.ts`, кодек порта; иначе после потери 25 — сразу GAME OVER и
  сохранить нельзя); враг консолью → `killtribe 0` → 50 кадров → провинция 25 племени 1 в кадр **350 — у порта тот же**;
  флаги боя по кадрам, все 20 зданий → 1, драгоценности 450/2833 → **225/3058** (доля jewel/число провинций старого
  владельца = 450/2), живые люди (враг, 2 cMitemObj), `emptyDays` — как в `after.tsg` эталона.
- 📖 **Смена владельца к игроку** (тот же `Province_ChangeOwner(this, игрок, 1)`, ветка «свои есть, провинция чужая») и
  захват через поход — не сняты: в чужую провинцию с Realm правым кликом не войти (проба куска З2), а кнопки панели приказов
  каравана не нажимаются (кусок В2, причина ❓). Код смены тот же, что сверен выше (направление — параметр); не сверены
  только ветка «игрок пришёл в чужую провинцию» в `FUN_081d7e40` и всё, что до неё (поход, вход, автобой) — это Realm,
  этап 10. Грозит: ошибка в условии «чужая провинция → бой» при входе отряда.
- ❓ **Призраки из сохранения** (doing 10, HP 0): эталон держит их в списках провинции весь бой и при смене владельца
  переводит новому (owner/rep1: 111 призраков из `start.tsg` → племя 1 в `after.tsg`); порт убирает их в первом же кадре
  (`frame.ts`: у призрака нет ссылок → удалить). Призраки, умершие в этом бою, сходятся (B2 р1). Почему эталон не убирает
  загруженных — не разобрано (вероятно, `manRefs` после загрузки). Грозит: другие номера новых людей (первый свободный)
  и списки в сохранении после боя.
- 📖 **Захват здания врагом** — только боевой ИИ (`cBattleAI::Process`, этап 11); в порте модуль боя умеет захват любым
  бойцом, но враг без ИИ к зданиям не идёт (как эталон без ИИ).
- ❓ Вход в провинцию с чужими зданиями при своём владельце — у эталона SIGSEGV (`capture/reenter-crash/`); в порте не
  проверялся (в живой игре такого состояния нет, кроме этой лазейки консоли).
- ❓ Окно GAME OVER: Ok — в главное меню (у оригинала после кода 0/1 — не разобрано); точки входа и миссии (№43,
  `MissionList_AnyKeepsBattle`, `AllowAutoBattle`) — этап 12; `realmGameEnd` зовётся тактом, если `missions.check` вернул null.
- ❓ Строка «People» окна итогов — сумма категорий; бежавшие из автобоя — 0 (автобой — этап 10).

#### 8. Предметы и герои (`items.ts`, `heroes.ts`, `drop.ts`, `pickup.ts`)
- ✅ Axe of Nature (I1), Immortal Shield (потолок 300), Shield of Four Winds (стрелы — 0), Earring of Life (+1 HP/кадр), Snake
  Bow (яд); BI1 — изменённым `selap.txt`; K1.
- 📖 Остальные из 50 предметов и все герои — по коду (`tests/combat-heroes-items.test.ts`), в эталоне не сняты. Расхождения
  кода с документами этапа 4 (Garkuna, Shibiri, Night Blade, Shield of Lonely Star, король вампиров) — по коду, записаны во
  «Входящие» этапа 4.
- ❓ `MagicItem.flag` сохранения = «надет»; начальные счётчики предметов (Moon Shield, Mask of the Snake) = 0; Mask of GOD
  (отладочный) — как в коде.
- 📖 **Выпадение предмета** с убитого — соседняя свободная клетка (`FUN_08151160`): у эталона B6 р1 предмет лёг в (119,241)
  у убитого в (119,242), но порт до этого кадра не доходит (B6 расходится @195 по ГСЧ) — **место не сверено**.
- ❓ Подбор (`manPickUp`, правая кнопка по предмету): идёт первый из выделенных (`FUN_081c0b20` не разобран); предупреждения
  `warning_*mitem` — событием.

#### 9. Вид и ввод (`src/app/combat-*.ts`)
- ✅ Окно итогов `cVOBattleStat` — 14 кадров 100 % (маска — указатель мыши); GAME OVER — 3 кадра 100 %; панели человека —
  100 %, группы — 100 % с маской бегунка (❓ этапа 14).
- ❓ Идущий рисуется в своей клетке: сдвиг между клетками (`FUN_080997e0`) не разобран — на кадре идущий «прыгает» по
  клеткам. Взрывы (ядро, ракета) не рисуются. Направление снаряда — 32 доли, округление ❓.
- ❓ Выбор «атаковать/идти/подобрать» правой кнопкой — по клетке ног под точкой ✅ (досъёмка: по спрайту выше — «идти»);
  как UI оригинала выбирает (курсор, `FUN_081e0510`) — не разобрано. Групповой приказ (`FUN_081c0fb0`): «клетка цели
  непроходима — смещение 0» проверяется только как «вне карты».
- Бой на `/play.html` сам не возникает: врагов в начале Prophecy нет, армии приводит ИИ (этап 11).

#### 10. Сверка с эталоном (метод)
- Трасса — поля людей из памяти игры по счётчику кадров провинции, только чтение; пропуски 0–4 кадра на запись; точность
  ±1 кадр. Врагов эталон ставит консолью (настенное время) — порт ставит их **в кадр записи** (`frameOrder`), с полями из
  трассы.
- ❓ **Подбор свободных параметров** (их нет ни в трассе, ни в `.tsg`): (1) фаза анимации стояния каждого человека на кадр
  его появления — из кандидатов, согласных с первым кадром логики человека в трассе (с учётом пропущенных кадров трассы:
  смена могла быть в любом из них), подбор по 60 кадрам после появления каждой группы врагов; так же для марша отряда — и
  направления на кадр приказа из трассы. Источник у эталона 📖 — ГСЧ: `Man_GoToWork(1)` (`frame := trunc(Rnd·endFrame)`) у
  врагов, переминание и кадр стояния с входа у своих; в трассах B1…B9 поля кадра анимации (+0x120) нет. В досъёмке B4x
  (кусок И) оно снято: фазы берутся из записи без подбора, и все 11 записей сходятся кадр в кадр до отскока — подбор в
  B1…B9 не маскирует ошибок правил (и тот же вывод дала мутация валидатора); (2) сдвиг общего счётчика кадров
  (`vmBase`) в боях с ядом (B6) — `VM_GetFrameCounter` считает кадры с запуска игры, в `.tsg` и трассе его нет; (3) кадр проверки капитуляции — из записи (в записи без капитуляции порт её не проверяет вовсе); (4) в окнах итогов — «повтор HP» по трассе
  (погибший у эталона — `Man_Die` в порте). Грозит: «кадр в кадр» доказывает правила кадра, но не начальное состояние
  анимаций; в живой игре фазы задаёт ГСЧ.
- ❓ **ГСЧ порта ≠ ГСЧ эталона**: у эталона вызовы тратят птицы, радар, контрольная сумма кадра, звук анимации, консоль и
  интерфейс — порт их не воспроизводит. Поэтому «бой N на N при том же зерне» сходится кадр в кадр там, где случайность не
  участвует до конца боя, и до первого случайного события в остальных (9 записей — отскок лучника `Man_TakeMeleeHit`). Исход
  «переминания» стоящего в Rest (FUN_0809c340: 1/101 → `dir − 1`) сверка подставляет из трассы (B2 р3 ×2, B5 р2, р3 ×1):
  он узнаётся однозначно (обе стороны в Rest/0xd, та же клетка, отличается только направление на 1). Повторы эталона с
  одним кадром появления врагов тождественны (B2 р1 = р2 во всех 350 кадрах) — эталон детерминирован при том же старте.
- Разобрано куском З1 (✅, были ошибки сверки, не порта): B2 р3 @147 — в трассе пропущен кадр 150, подбор фаз считал
  смену статуса врагов в 151; B4 р2/р3 @264/@250 — третья группа врагов, поставленная консолью в идущий бой, у эталона
  сразу в Guard (`Man_GoToWork(1)` → FUN_080a0400 «надо охранять»: в провинции враги), а сверка ставила Rest с целью (0, 0).
- Разобрано куском И (✅, ошибка порта): **B4 р1 @185** — не осмотр и не 30 мс, а жадный путь по людям (п. 2). Досъёмка B4x
  р7 и р11 (враги в кадр 134, как в B4 р1) повторила старую трассу кадр в кадр по 275 (дальше — вторая группа врагов,
  у B4x она @258/259, у B4 р1 — @276), вместе с поворотом 284 @184–186; в памяти эталона в кадре 183 у 284 `targetX/Y` = (122, 237) (как у порта — осмотр взят), а путь —
  `[1,2,4,5,4,3]` (у порта был грубый `[4]`). После исправления B4 р1 сходится до отскока @363 без подстановок.
  Прежняя версия «добор осмотра по 30 мс» опровергнута: в B4x число вызовов сервера в каждом кадре = порту, а перебор
  «без добора» в любых кадрах 174…183 B4 р1 не сводил.
- ❓ **ГСЧ в B4x** (снят RandomServer {count, x}): число вызовов за кадр у порта = эталону, кроме +1 у эталона раз в
  20…50 кадров (похоже на счётчик капитуляции шага 16, который сверка у порта отключает; значение `trunc(20 + 31·Rnd)` по
  снятому x не сошлось — не разобрано). Подстановка состояния ГСЧ эталона в начале каждого кадра отскок @307 (р1) делает
  тем же, но через 3 кадра лучник поворачивает иначе; в р2/р3/р5 не помогает — после отскока порт не сверяется.
- Длинные записи и все повторы боёв — только в `check:full` (`THEO_FULL`); обычный `check` — rep1 каждого боя и короткие
  маршруты.

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/app/combat-orders.ts` — `*  «подобрать» (0x19; пустой cMitemObj — у порта «идти» в его клетку ❓: что делает 0x19 без предмета, не разобрано); чужой — не игрок, не союзник (отношение 5), не племя 9 — и кто-то из выделенных`
- `port/src/app/combat-orders.ts` — `*     игрок, не союзник (отношение 5), не племя 9 — «атаковать» (0x1e) ❓ условие FUN_081c20c0 (набор выделенных) не разобрано;`
- `port/src/app/combat-orders.ts` — `/** Постройка, чей след занимает клетку карты (FUN_0813bde0 по списку построек провинции) 📖; из нескольких — первая ❓. */`
- `port/src/app/combat-view.ts` — `//     точки к новой на 32 направления (угол от «вверх» по часовой; округление ⌊n·θ/2π + 0.5⌋ ❓ — режим FPU не задан явно).`
- `port/src/app/combat-view.ts` — `/** FUN_08146500: направление от a к b (0 — вверх, по часовой), 32 доли ❓ округление. */`
- `port/src/combat/animufo.ts` — `//   считается без вспышек — как было до этапа 25 ❓). Правило «шагает ли узел в кадре создания» (обход берёт следующий ДО`
- `port/src/combat/battle.ts` — `// переход людей — capture.ts; GAME OVER — ядро (core/gameend.ts) при выходе в Realm. Пометки: ✅ эталон / 📖 код / ❓.`
- `port/src/combat/battle.ts` — `// точки входа (cEnterPosition с людьми) — этап 12 ❓. Миссии (этап 51) 📖: провинция 0x2b с нерешённой миссией — «враг»`
- `port/src/combat/battle.ts` — `*  игрока начинается с DAT_0865a980 (бежавшие из автобоя — в тактическом бою 0). Строка People — сумма ❓ (рисует вид).`
- `port/src/combat/battle.ts` — `/** Капитуляция (cProvince::Do шаг 16) 📖: при враге счётчик DAT_084ca13d −1 (начальное 1, при входе не сбрасывается ❓ —`
- `port/src/combat/battle.ts` — `if (sum.e[3] === 0 || sum.p[3] === 0) return null; // у оригинала сюда не доходит (слоты 13/14 миссий одни и те же) ❓`
- `port/src/combat/capture.ts` — `// FUN_080a83b0 + cProvince::vslot52 0x81d0150 (предмет падает — cMitemObj). Пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/combat/capture.ts` — `*  с новым номером (уходит, когда на него нет ссылок). Смерть старого (Man_Die: выход из отряда и пр.) не зовётся ❓ —`
- `port/src/combat/capture.ts` — `if (m.caste === before && m.isHighPriest === high) break; // защита от зацикливания (Comm1 без troopCaste) ❓`
- `port/src/combat/capture.ts` — `/** Province_ChangeOwner 0x81d6570 📖: (1) игрок → нейтралы — сообщение 10 ❓ текст (событие provinceOwner); (2) оба < 6`
- `port/src/combat/capture.ts` — `*  здания → новому (FUN_081b0680); к испанцам — vslot 0xf4 зданий и объекты миссий ❓ (этап 12); (4) люди нового племени —`
- `port/src/combat/cast.ts` — `// тело людей для заклинаний (SpellBody). Пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/combat/cast.ts` — `if (!inMen(c.g, x, y) || !freeCell(c.g, x, y)) return null; // CreateMan: занята или непроходима (клетка рамки — тоже ❓)`
- `port/src/combat/cast.ts` — `leaveTeam(c, m); // Man_Die старого (FUN_080974d0): выход из отряда — как при смерти ❓ (прочее Man_Die не делается)`
- `port/src/combat/cast.ts` — `if (x < 0 || y < 0) return null; // ❓ отрицательные: у оригинала индекс таблицы DAT_0865a420 вне её — не бывает в провинции`
- `port/src/combat/cast.ts` — `*  клетке (lightning.ts); нет — «Teleport is unsuccessful», остаётся. Затем Man_GoToWork(0). Шестой аргумент FUN_08151160 (0) — радиус по умолчанию ❓. */`
- `port/src/combat/cast.ts` — `/** cMan_ChPriest::vslot29 0x8245040: convertTimer := *(u16*)0x84c8b4d (= 1 в .data, в selap нет ❓ — перезаписывается ли`
- `port/src/combat/damage.ts` — `*  заклинателю (int)(d·SPELLHIT_TO_EXPERIENCE_PERCENT/100.0) (= 0) 📖. Без заклинателя проверка «враг» не делается ❓`
- `port/src/combat/drop.ts` — `// для Man_CloneAsCaste). Пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/combat/enter.ts` — `const RING_LIMIT = 0x100; // число: предел колец порта (у оригинала цикл без предела) ❓`
- `port/src/combat/fight.ts` — `// Пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/combat/fight.ts` — `const CASTE_DRAGONKILLER = 40; // число: каста Wonderbow — свой осмотр охраны FUN_08065d00 (тип 8) ❓`
- `port/src/combat/fight.ts` — `// каста 40 (Wonderbow) — FUN_08065d00 (тип 8) ❓ не разобран; здесь — как у всех`
- `port/src/combat/fight.ts` — `*  работы (prov vslot 0xfc = cProvince::vslot61); запрос пути снят. Потери для порта — счётчик losses ❓ (у оригинала окно`
- `port/src/combat/fight.ts` — `/** Man_Vaporize 0x80989c0: doing 10, убрать из сетки; осмотр снят ❓ (у оригинала запрос живёт до удаления объекта) 📖. */`
- `port/src/combat/fighter.ts` — `// Пометки: ✅ эталон / 📖 код / ❓ предположение. Источники — stages/4-balance/out/balance/combat.md, heroes-items.md.`
- `port/src/combat/fighter.ts` — `/** Состояние магического предмета вне сохранения (cMagicItem +0xc счётчик кадров, +0x18 «каждый второй»; начальное 0 ❓). */`
- `port/src/combat/fighter.ts` — `*  0x8095690 обнуляет таймеры) 📖, tireCounter 0, vision = обзор касты ❓. */`
- `port/src/combat/fighter.ts` — `/** +0xc8 оглушение, +0xca ослепление, +0xcc «страх» ❓ смысл (кадры). */`
- `port/src/combat/fighter.ts` — `/** +0xe8 «в лесу» ❓ имя (FUN_080adb60: ставит и hideTime = 1). */`
- `port/src/combat/fighter.ts` — `/** Man_SetFear 0x8098d30: таймер +0xcc := n, если он 0 (Bone Horn) 📖; что он запрещает — ❓ (в поведение не превращаем). */`
- `port/src/combat/formation-fight.ts` — `// Бой строем — cFormationLeader::vslot17 0x80aef30 «FormationAttack», mechanics.md §5.5. Упрощённо (❓, список — в`
- `port/src/combat/formation-fight.ts` — `// (порядок обхода ❓, цены в квоте осмотра нет), заклинания жрецов (FUN_080afdd0) и свой удар командира (Man_AttackInFormation`
- `port/src/combat/formation-fight.ts` — `// (attackState := 1 из FUN_080b0440) — не делается ❓ (строевые командиры в записях — не стрелки)`
- `port/src/combat/formation-fight.ts` — `// FUN_080afdd0 (заклинания жрецов строя) — не делается ❓`
- `port/src/combat/formation-fight.ts` — `if (issue) liveOf(m).mv.userCmd = { cmd: CMD_ATTACK, man: t.index, flag: true }; // у жреца (sphere ≠ 5) — FUN_080a90d0 ❓ как атака`
- `port/src/combat/formulas.ts` — `// 0x80a0c60 по objdump (таблицы переходов 0x8317100, 0x8317168 из .rodata). Пометки: 📖 код, ❓ предположение.`
- `port/src/combat/formulas.ts` — `*  ST < 0 или maxSt < 0 — 10000 📖. maxSt = 0 в коде — деление на 0 (не встречается ❓, здесь — как ST = 0). */`
- `port/src/combat/formulas.ts` — `*  cMan::Process не убывают ❓ — здесь не трогаются. */`
- `port/src/combat/formulas.ts` — `*  convertTimer = 0 ❓, здесь — да) / прочих 2; без флага — глобальная 'lookRange' (0x85a5870, что пишет — ❓). Итог —`
- `port/src/combat/frame.ts` — `// осмотр) — точки расширения куска Д (хуки MoveHooks и пометки «кусок Д» ниже). Пометки: ✅ / 📖 / ❓.`
- `port/src/combat/frame.ts` — `quality: i => t[i]?.unkRect ?? [100, 100, 100, 100], // число: качество по умолчанию 100 % ❓ (племя без записи)`
- `port/src/combat/frame.ts` — `*  задан ключ цели goalKey) ❓ — у оригинала один автомат cMan, экономика — vslot52 в нём. Приказ (userCmd) ждёт — движет`
- `port/src/combat/frame.ts` — `*  у командира trunc(Rnd·(2k+1) − k) по x и y, k = ⌊2√n⌋ ❓ (у оригинала 2√n в x87 без округления); затем идти (0xf). */`
- `port/src/combat/frame.ts` — `/** Конец логики кадра (0x80a6ac0) 📖: Man_UpdateVision; не в здании — у соседей другой стороны засвет 20 (cTribe::IsSameSide ❓`
- `port/src/combat/frame.ts` — `if (m.caste === C_CHPRIEST) chPriestLook(c, m); // vslot52 иезуита (база cMan::vslot52 0x80ac5b0 в бою не разобрана ❓)`
- `port/src/combat/frame.ts` — `*  стоп (Man_CmdStop — приказ 0xd) 📖 / ❓ (порядок «вокруг»). */`
- `port/src/combat/frame.ts` — `if (frame === 1) for (const { man } of menOfFrame(c.p)) if (man.patrol[0] && onMap(man)) patrolPlace(c, man); // Man_PlaceOnMap, ветка патруля (K34) ❓ момент: у оригинала — в vslot1 до первого кадра`
- `port/src/combat/frame.ts` — `const vm = frame + (provLive(c.p).vmBase ?? 0); // VM_GetFrameCounter ❓ — общий счётчик игры; порт: кадры с входа + сдвиг`
- `port/src/combat/grid.ts` — `// порт строит их заново (кэш на кадр, занятость — по запросу). Пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/combat/grid.ts` — `*  флаг 0x40 ставится по той же маске, поэтому совпадает, если в прямоугольник не заходит след соседней постройки ❓. */`
- `port/src/combat/heroes.ts` — `/** cMan_Shadow::vslot53 0x8240f00 (тень Stars6, этап 9) 📖: gameInfo.flag50 = 0 ❓ и healOn = 1 (ctor 0x8240e60) — таймер`
- `port/src/combat/items.ts` — `*  строки), люди в радиусе (cLookAroundInterface FUN_08065e10; порядок обхода — как в оригинале ❓), направление от`
- `port/src/combat/items.ts` — `/** MG Mask of GOD: свой урон ×10, урон по владельцу (любой) 0 ❓ отладочный. */`
- `port/src/combat/items.ts` — `*  начальный флаг 0 ❓). */`
- `port/src/combat/items.ts` — `*  счётчик 0. Смысл fearTimer — ❓. */`
- `port/src/combat/items.ts` — `/** Надет (cMagicItem +2 equipped; в сохранении — MagicItem.flag ❓ соответствие). */`
- `port/src/combat/live.ts` — `/** Выход (5), поставленный самим MoveTo порта (идти из здания ❓, orders.ts moveTo), — с работы не снимает. */`
- `port/src/combat/live.ts` — `/** Потери по ходу боя (смерти в кадре боя, счётчик порта ❓ — у оригинала его нет): игрок, враги. */`
- `port/src/combat/live.ts` — `/** Сдвиг общего счётчика кадров игры (VM_GetFrameCounter: яд раз в 10 кадров, attackers раз в 100) от кадров провинции ❓ —`
- `port/src/combat/look.ts` — `// Пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/combat/look.ts` — `l.ready = true; // ❓ типы 2–5, 7–9 (кроме колбэка иезуита) (осмотр строя — в порте перебором прямоугольника, formation-fight.ts; ИИ — этап 11)`
- `port/src/combat/missiles.ts` — `// (cBullet::vslot2 0x8257fc0). Пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/combat/missiles.ts` — `if (!s) return; // ❓ у оригинала — обращение к стрелку без проверки`
- `port/src/combat/move.ts` — `// FUN_0809c340. Скорость — Man_UpdateSpeed куска Б (formulas.ts). Пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/combat/move.ts` — `/** Что движению нужно от кадра провинции (шов к бою, куску Д): «надо охранять» (FUN_080a0400 — в провинции враги ❓),`
- `port/src/combat/move.ts` — `/** Кадр провинции (VM_GetFrameCounter ❓ — кадры с входа), события, мир предметов (кадр боя). */`
- `port/src/combat/move.ts` — `/** Анимация касты по (shape, doing) — таблица anims.gen.ts; нет такого doing у касты — анимация стояния ❓. */`
- `port/src/combat/orders.ts` — `*  командира не в атаке (mode 4) — PrepareTeamMove (userCmd 6), иначе тот же приказ 📖 (рекурсия у этих приказов не сверена ❓). */`
- `port/src/combat/orders.ts` — `// (FUN_080a8b60(1) — «выйти» с флагом: вышел — снят с работы), затем 0xf (снять выделение) — выделение не трогаем ❓`
- `port/src/combat/orders.ts` — `if (m.building) mv.userCmd = { cmd: CMD.leave, flag: true, keepWork: true }; // из здания — сначала выйти ❓ (оригинал: UI шлёт «выйти»); с работы не снимает, как до этапа 37`
- `port/src/combat/orders.ts` — `/** Выделенные люди племени в провинции по номерам, в порядке номеров команды (набор выделения cSelectedMen ❓ — порядок). */`
- `port/src/combat/orders.ts` — `*  (vslot40 у всех классов 0 — «не ниже» всегда), отходит сам (рекурсия с тем же dir). Вне карты — «занято» ❓ (у оригинала`
- `port/src/combat/orders.ts` — `*  клетки человека FUN_08151160 (need 1, через постройки) ❓, как до этапа 50. */`
- `port/src/combat/orders.ts` — `/** Место выхода без шва экономики: первое свободное у клетки человека (FUN_08151160) ❓; места нет (−1, −1): так у вернувшихся`
- `port/src/combat/orders.ts` — `*  1633) — от клетки постройки (3x + (~ly & 1), 3·ly), ly = y + h/2, как FUN_081ce810 ❓. */`
- `port/src/combat/patrol.ts` — `*  строевой — vtable+0x48 (сброс боя строем ❓ — в порте нет), Man_GoToWork(0) → mode 8 (status 0xd, findRouteCounter 30). */`
- `port/src/combat/patrol.ts` — `if (IS_LEADER_CASTE[m.caste]) for (const x of groupOf(c, m)?.members ?? []) { sx += x.x; sy += x.y; n++; } // флаг +0xf8 & 0x80 ❓ — не проверяется`
- `port/src/combat/pickup.ts` — `// FUN_080a8120 (не больше 2), надеть — FUN_080a81f0 (класс предмета cMI_* +4 и маска касты vslot7). Пометки: ✅ / 📖 / ❓.`
- `port/src/combat/pickup.ts` — `*  иначе взять и убрать предмет с карты (cProvince vslot53, cMitemObj без предмета — Man_Vaporize). Предмета нет — в простой ❓. */`
- `port/src/combat/pickup.ts` — `*  cMitemObj (племя 9, каста 5); идёт первый из выделенных 'men' ❓ (FUN_081c0b20 — выбор не разобран). */`
- `port/src/combat/route.ts` — `// читается с конца: шаг = path[i] ^ 4 (как у оригинала). Пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/combat/route.ts` — `const RING_MAX = 0x100; // число: предел колец порта (у оригинала цикл без предела) ❓`
- `port/src/combat/route.ts` — `*  жадный путь 9 клеток к скале — цена 19, без волны); окно при раннем отказе уровень не трогает ❓. */`
- `port/src/combat/route.ts` — `for (let i = 0; i < size; i++) if (X[i] >= 0) dist[i] = passable(g.map[i]) ? FREE : BARRIER; // барьер — из текущего байта карты (FUN_08154340) ❓ см. §3.2`
- `port/src/combat/route.ts` — `const d = DIRS[py & 1][b & 7]; // число: & 7 — b = 8 у оригинала читает за таблицей ❓ (не встречается: b задан при py ≠ t.y)`
- `port/src/combat/route.ts` — `/** FUN_0814ffa0: точный поиск к постройке — блок 3w×3h с углом (3·bx + (~by&1), 3·by − 2) по следу 📖 (след — по флагам ❓). */`
- `port/src/combat/squad.ts` — `// ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/combat/squad.ts` — `if (isAlive(m)) recalc(fighterFor(c, m), c.env); // мёртвому пересчёт снова позвал бы смерть ❓ (у оригинала — Man_RecalcStats без смерти при hp 0)`
- `port/src/combat/squad.ts` — `/** Man_GoToWork вне открытой провинции — живое состояние создаётся заново при входе (Rest) ❓. */`
- `port/src/combat/stay.ts` — `// Пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/combat/stay.ts` — `/** cBuilding::vslot11 — пускает ли постройка 'b' человека 'm' (место работы — vslot 0xf0 ❓ = workBuilding). */`
- `port/src/combat/tactics-ops.ts` — `// Пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/combat/tactics-ops.ts` — `// для людей точки входа — в декомпиляте не найдено ❓ (как Man_PlaceOnMap у прочих людей — combatEnter, frame.ts)`
- `port/src/combat/tactics-ops.ts` — `m.building = 0; // место у выхода (FUN_081b4360) не ставится ❓ — человека без места ставит Init`
- `port/src/core/gameend.ts` — `// миссий (этап 12) — реагирует на исход (у оригинала — vslot +0x18 обработчика миссий с кодом). Пометки: ✅ / 📖 / ❓.`
- `port/src/view/province/missiles.ts` — `//   cBullet (мушкет, пушка): data/8/bullet/bullet.raw (2×2) в ту же точку ❓ (vslot3 cBullet не разобран — как cArrow`
- `port/src/view/province/missiles.ts` — `/** Палитра экрана — у спрайтов снарядов своей нет (SPR1 ❓ как у знаков жрецов) — people.ts SCREEN_PALETTE. */`
- `port/src/view/province/missiles.ts` — `*  таблицы читался бы вне границ ❓; такие точки — за барьером края мира). Нет карты — проверки нет. */`
- `port/states/built/combat.ts` — `/** Наибольший номер человека в сохранении — новые «консольные» люди берут следующие ❓ (как states/built/economy.ts). */`
- `port/states/built/combat.ts` — `*  (сфера, обзор, сопротивление, лишние поля класса — manExtraOf), характеристики — Man_RecalcStats (новичок) ❓. */`
- `port/states/built/combat.ts` — `recalcStats(m, s.save.game.tribes[0]?.unkRect ?? [100, 100, 100, 100], P); // число: качество 100 %, если у племени нет записи ❓`
- `port/states/built/combat.ts` — `recalcStats(m, s.save.game.tribes[tribe]?.unkRect ?? [100, 100, 100, 100], P); // число: качество 100 %, если записи нет ❓`
- `port/states/built/combat.ts` — `const MIX_FOE: Side = [...FOE5, [AR, 124, 238, 4], [AR, 124, 240, 1], [AR, 125, 240, 0], [SP, 123, 236, 5], [SP, 124, 238, 2]]; // число: B4 ❓ (у эталона лучники и копейщики врага появились позже)`
- `port/states/built/combat.ts` — `recalcStats(m, s.save.game.tribes[tribe]?.unkRect ?? [100, 100, 100, 100], P, L.leadPct); // число: качество 100 % ❓`
- `port/states/built/combat.ts` — `'У эталона (squad/fight: отряд против 5 мечников) — Victory ×2 ✅; порт — Victory ✅; кадры не сверены (осмотр строя ❓).',`
- `port/states/built/combat.ts` — `recalcStats(me, s.save.game.tribes[0]?.unkRect ?? [100, 100, 100, 100], P); // число: качество 100 % ❓`
- `port/states/built/combat.ts` — `'поставлены консолью позже — здесь сразу ❓).',`
- `port/states/built/combat.ts` — `'и кольца 1, 2 — на 50 и 25 % (cBullet::vslot2). С эталоном не сверено ❓.',`
- `port/states/built/combat.ts` — `'С эталоном (B5 — обычный мечник с топором) — по формулам; сам бой героя не сверен ❓.',`
- `port/states/built/combat.ts` — `recalcStats(h, s.save.game.tribes[0]?.unkRect ?? [100, 100, 100, 100], env!.params); // число: качество 100 % ❓`
<!-- ❓ в коде: конец -->

<a id="этап-9-magic"></a>

## Этап 9-magic

Источник: [`stages/9-magic/out/assumptions.md`](../../../stages/9-magic/out/assumptions.md).

### Этап 9 — допущения (критерий 6)

> **Этап 27 (2026-11-26), строгая сверка с эталоном:** было 211 ❓ (на старте этапа 27; 201 строка перед его куском Г),
> стало **181** строк со знаком; из них 38 — легенды, заголовки и цитаты уже сверенного (✅), 28 — блок «❓ в коде» (строки кода, по причинам — таблица
> в разделе «Почему не сверено»), остальные 115 помечены причиной: [Н] не наблюдаемо 31, [В] только вид 19, [П] падение
> оригинала 17, [С] нужен иной стенд 46, [Р] решение о коде 2. Записью этапа 27 сняты: все 33 заклинания (в т. ч. Vampire1/2,
> ChPriest), 10 ошибок оригинала (`original-bugs.md`), формы областей на клетках с людьми, ГСЧ призыва и ламы, звук без ГСЧ —
> сцены и тесты: [`stages/27-verify-magic/out/scenarios.md`](../../9-magic/../27-verify-magic/out/scenarios.md).

Всё, что в коде этапа взято с пометкой ❓ или не сверено с эталоном. Пометки: ✅ эталон / 📖 код / ❓ предположение.
Разделы: (а) допущения поведения — где порт решил сам; (б) **не сверено с эталоном** — поимённо; (в) что сверено ✅ —
ссылкой; «Лаборатория и панели»; в конце — блок «❓ в коде» (каждая строка кода с ❓ в модуле этапа), его пересоздаёт
`npm run gen:assumptions`, совпадение с кодом проверяет `tests/assumptions.test.ts` («9-magic: перечень в out/assumptions.md
совпадает с кодом»). Ошибки оригинала, которые порт повторяет, — [`original-bugs.md`](../../9-magic/out/original-bugs.md) (там же — какие
из них только 📖).

#### (а) Допущения поведения
**Замены падений оригинала** (порт не падает; `original-bugs.md`):
- `SUN3_DIV0` — Daemon Ball в клетку жреца: у оригинала деление на ноль; порт — шар стоит на месте (`spells/sun3.ts`) ❓ **[П]**.
  Пропускает ли интерфейс такой приказ — не проверено.
- `SOUL1_DIV0` — Daemon of Blood при `Rnd == 0`: порт удаляет объект на кадре 1 фазы 2, ударов нет (`spells/soul1.ts`) ❓ **[П]**.
- `STARS6_EDGE` / Moon6 / Nature6 у правого и нижнего края: клетка вне сетки «свободна» (как в оригинале), но тело
  человека не создаёт — призванного нет (у оригинала — возможное разыменование null) ❓ (`base.ts` `findFreeCell`) **[П]**.

**Состояние и порядок:**
- Туман войны Nature1 — **живое состояние** (`Province.magic`, в `.tsg` не пишется), в симуляции тумана нет; влияет ли туман
  на ИИ/симуляцию оригинала — ❓ (`mechanics.md` §7.4 Nature1 п. 10). `NATURE1_FOG_LEAK` повторён на счётчиках вида. **[В]**: сцена `nature1` (без ИИ) сошлась без тумана в симуляции.
- Живые заклинания (`ufoList`, `currentSpell`, `spellNo`, таймеры) в `.tsg` не пишутся — как у оригинала 📖
  (`mechanics.md` §3.6); сохранение посреди заклинания его теряет.
- Выход из провинции: деструкторы заклинаний зовутся до экономики выхода ❓ (порядок внутри `cProvince::vslot2`), список
  очищается (`magic/cast.ts` `leaveProvinceSpells`) **[С]** (выход посреди заклинания не снимался).
- Порядок `ufoList` при снятии заклинания иезуитом после `Spell_Finish` цели ❓ (`mechanics.md` §7.2 «Не разобрано») **[С]**:
  в сценах `chpriest`/`chpriest2` иезуит всегда снимал Sun1 в фазе 0 (до списания маны) — кадр в кадр; снятие после
  `Spell_Finish` не случилось (нужна цель с долгой фазой 1/2).
- Δt притока пирамид — `(сегодня − lastEmulateDay)·86400`, но не больше суток этого кадра ❓: у оригинала они совпадают, а
  на заглушке экономики `lastEmulateDay` не двигается (`pyramid.ts` `pyramidsPass`) — **устарело**: ограничение снято этапом 20 (✅ c6 этапа 13, «Входящие» `STAGE.md`).
- Призрак жертвы (`men.ts` `dieInBuilding`): убирается из списков провинции сразу ❓, выпадение предметов не делается ❓
  (у рабов предметов нет) **[С]** (жертва — стенд этапа 9).
- Ягуары Nature6 — без `FollowMaster` (cMan_Jaguar::vslot52 0x823f5c0 — зовётся в cMan::Process каждый кадр перед
  Man_ProcessUserCommand 📖; в порте нет ❓ **[С]** — нужен приказ жрецу «идти» в стенде; уход/смерть хозяина не сверены). Доля HP после `Man_AddBonusHP` у нового ягуара —
  полный (HP 300/300) ✅ этап 27, сцена `nature6`; там же ягуары стоят 620 кадров и гибнут кадр в кадр.
- Иезуит `CHPRIEST_IDLE_RESET` — ✅ этап 27, сцена `chpriest` (осмотр никого не нашёл → найденный 0 → `CastAt(0)` → простой,
  кадр в кадр; попутно исправлен осмотр порта: «не нашёл» держал прежнего найденного, FUN_0814aea0 пишет 0). `0x84c8b4d`
  (перезарядка иезуита `convertTimer`) = 1 из `.data`, перезаписывается ли при загрузке ❓ **[Н]**: таймер влияет только на
  vslot30 «готов», которым путь иезуита (свой осмотр → userCmd 10) не пользуется — в сценах `chpriest`/`chpriest2` не
  различим; порт — 1.
- `GetRange` базы (вампиры, иезуит): обзор берётся текущий (`rt.vision` боя) ❓ **[С]**: в сценах `vampire*`/`chpriest*`
  цель была в дальности при любом из вариантов (текущий = родной обзор), различит только сцена с изменённым обзором.
- Статистика `realm.spellStat`: раскладка 11 × 34 × {count, damage} (u32 LE) с +4 объекта ❓ — эталоном не сверена **[С]** (статистику трасса не снимает).
- Цена вампиров `Vampire*_MannaCost` — читает только панель ❓ **[В]** (панель кадром не сверялась); что в объект цена не
  пишется (`VAMPIRE_FREE`) — ✅ этап 27, `vampire1`/`vampire2`/`vampire1b` (мана и опыт вампира кадр в кадр).
- Сфера ≥ 5 в `Tribe_GetMana`/`AddMana` — 0 / ничего ❓ (у оригинала — за массивом); качество племени без записи — 100 % ❓ **[П]**.
- Кувшин маны `ROUND` — к чётному по x87 ❓ (только вид) **[В]**. √ в `Spell_SetFlightDistance` и `FUN_08157ee0` — **к нулю**
  (fistpl при RC = 11) ✅ этап 27 (сцена `sun3`: цель 4112, не 4108; порт исправлен).
- Звуки заклинаний (`FUN_08158520`), `effectSpell` (+0x1b0, только рисование) и картинки-эффекты в симуляции не ведутся
  (звук — отдельный этап; ГСЧ они не берут — ✅ этап 27: ГСЧ всех 42 сцен совпал с портом без них, `mechanics.md` §5).

**Не разобрано в оригинале** (`mechanics.md` «Не разобрано» по разделам; на механику порта не влияет или выбран вариант):
- смысл vslot7 у заклинаний; `doing 9` у тени и `*(u16*)0x84c891d` (перезарядка тени); `gameInfo.flag50` (отключает
  угасание тени); Stars6 при сохранении и уходе жреца из провинции;
- бит 18 `tribeMask` («виден») у скрытых Moon5 — действуют ли Stars5/Soul6/Nature4 на невидимых (порт: невидимые не
  осматриваются); биты 0x50000 взяты из `look.ts` этапа 8;
- момент исполнения `userCmd 4` (телепорт Soul5) — ✅ этап 27, сцена `soul5` (жрец-одиночка, кадр в кадр); порядок людей
  при перестановке отряда — ❓ не снят **[С]**; племя 6 для правила `Man_Die` **[С]**;
- таблица категорий ИИ-жреца `FUN_08058410`, флаг `0x12` в BloodThirst, `prov.vslot36` после церемонии, начальное
  `spellNo` нового жреца;
- может ли жрец оказаться внутри пирамиды при жертве (по коду — погибнет, `SACRIFICE_ALL`), Sun4 на чужой отряд.

#### (б) Не сверено с эталоном (только 📖)
**Заклинания целиком:**
- **Stars4 Dark Flower** — ✅ этап 27, сцена `stars4`: снят. Причина неудачи этапа 9 — точка экрана съёмки (`scr`) на
  нечётной строке была на 32 px правее фигуры, наведение (FUN_080991d0) человека не находило, правый щелчок = «идти в
  клетку». Приказ по всаднику врага, DEF/ATT −10 на кадре фазы 1, умирающая цель (doing 2) объект не снимает — кадр в кадр.
  Отряд цели (командир + подчинённые), `STARS4_ANY` (свой отряд) и снятие на кадре 540 — 📖 (цель — одиночка, погибла раньше).
- **Vampire1/2, ChPriest** (иезуит) — ✅ этап 27, сцены `vampire1`, `vampire2`, `vampire1b`, `chpriest`, `chpriest2` (кадр в
  кадр до конца записи): автоатака вампира из охраны, 3 удара по цели (30 / 60) и соседям клетки приказа, перезарядка
  `VAMPIRE_GUARD_DELAY` (второй каст `vampire1b` — кадр в кадр), `VAMPIRE_FREE`; осмотр иезуита раз в 10 кадров, приказ на
  колдующего, бросок и отмена на первом такте (`CHPRIEST_ALWAYS`, 15 из 15), `CHPRIEST_IDLE_RESET`, `CHPRIEST_ANY_TRIBE`
  (свой жрец, `chpriest2`). Объект ChPriest в снимках не виден (создан и удалён внутри одного кадра) — он доказан броском
  ГСЧ `cSpell_ChPriest::vslot8` и отменой. Не снято 📖: двойной удар вампира по цели, ушедшей в соседнюю клетку **[С]**.
- **Nature4** — превращение в ламу ✅ этап 27, сцена `nature4` (10 прижатых всадников в ≈4 клетках, всадник №327 → лама
  племени 0, кадр в кадр: броски отбора, ГСЧ конструктора ламы, доля HP, племя). `NATURE4_SQUAD` (жертва в отряде),
  предметы и опыт жертвы — 📖.

**Части заклинаний:**
- Формы областей, проверенные только по коду: Moon3 (расписание 78 ударов), Stars1 (клетки), Stars2, Soul3, Nature3 —
  (**Moon1, Moon3, Stars1, Stars2, Stars3 — ✅ этап 27**, сцены `moon1`/`moon3`/`stars1`/`stars2`/`stars3`: удары по людям
  кадр в кадр — расписание Moon3 и клетки Stars1/Stars3 сверены там, где стояли люди; полная рамка — 📖) —
  таблица в [`areas.md`](../../9-magic/out/areas.md) «В порте и проверка» (там же — что у них сверено: урон, фазы). **Sun2, Sun3, Sun5, Sun6 —
  ✅ этап 27**: сцены `sun2`/`sun3`/`sun5`/`sun6` сошлись с эталоном кадр в кадр до конца записи (ГСЧ, HP каждого человека в
  каждом кадре, объект ufoList) — форма сверена на клетках, где стояли люди сцены (`stages/27-verify-magic/out/scenarios.md`);
  клетки без людей (полная рамка) — по-прежнему 📖.
- Число ударов площадных по всадникам в записях этапа 9 (Moon3 39, Soul3, Nature3 26/37/38) — зависит от расстановки и
  ГСЧ боя, тестом не сверяется. Nature3 и Soul3 — ✅ этап 27 (сцены `nature3`, `soul3`: корни/клин душ, их ГСЧ и 82/85 ударов
  по людям кадр в кадр; форма — на клетках с людьми). Sun6 — ✅ этап 27 (сцена `sun6`: каждый
  удар по 5 всадникам и 5 каменным воинам кадр в кадр).
- Sun5: слепота нейтралов (`SUN5_NEUTRAL`) — 📖. Ослепление врагов (бросок `trunc(101·Rnd) ≥ сопр.`, `blind` 240, −1 за
  кадр) и блуждание слепого (`Man_BlindWander` 0x80a7fa0 — добавлено этапом 27) — ✅ этап 27, сцена `sun5`.
- Moon2: ближний урон по жрецу под щитом — ✅ этап 27 (сцена `moon2`: 4 за удар при meleeRes 80, 22 удара мечников кадр в
  кадр); `MOON2_MELEE_SUB` — ✅ этап 27 (сцена `moon2b`: родной 30 → 100 (урон 0) → **20** после снятия, урон 17 за удар).
  При `meleeRes` −80 (два щита) — 📖.
- Soul2 `missileRes` 30 → 100 → 20 (родной > 20) — ✅ этап 27, сцена `soul2b` (родной 30 правкой `.tsg`: 30 → 100 → 20).
- Moon5: убывание `hideTime` (240 → 0 по 1 за кадр) — ✅ этап 27 (`moon5`); невидимость в бою — ✅ (`moon5b`: всадник врага бьёт
  видимого жреца, а не невидимого мечника, который рубит его; на кадре, где `hideTime` стал 0, переключается на мечника —
  кадр в кадр). Сам `revealTime` трасса не пишет — сверен только через поведение ❓ **[Н]** (поведение — кадр в кадр).
- Stars2: конец на кадре 720 фазы 3 (`Star2_EndTime`) — ✅ этап 27, сцена `stars2b` (врагов нет, объект дожил до конца).
  Sun2 на нечётной строке (`SUN2_PARITY`) — ✅ этап 27, `sun2b` (жрец в (118,241), огни бьют мечников в (118,240) и (118,242)).
- Stars6: лечение тени от удара `Star6_HitHealPercent` — ✅ этап 27 (`stars6`: тень №308 34 → 40 после своего удара, угасание
  −1 раз в 13 кадров у пяти теней — кадр в кадр).
- Soul6: в племя **жреца** (`SOUL6_ANY_TRIBE`) — в записи жрец игрока, различить нельзя **[С]** (нужен жрец ИИ: этап 11).
- Ритм охраны жреца Звёзд — ✅ этап 27 (`stars1`: касты охраны на кадрах 259 и 359; Луна `moon1`: 249, 357, 474 — кадр в кадр).
- Жрец в охране при малой мане: в разведке жрец Луны с маной 100 не колдовал охраной (с 1000 — колдует), причина ❓, не
  повторялось **[С]** (сцены этапа 27 — с маной 1000).
- Кадр удаления Soul3 — зависит от ГСЧ (число душ); ✅ этап 27, сцена `soul3` (объект кадры 377…638 кадр в кадр).

**Мана и пирамиды:**
- Срез [`records/mana.json`](../../9-magic/out/records/mana.json) читает `magic-oracle-mana.test.ts` (приток, жертва, церемония по суткам/шагам).
- Церемония: жрец выходит из пирамиды (`cProvince::LeaveBuilding` по коду `DoCeremony` 0x81ba2f0) ❓ — в записи `m-ceremony`
  остался внутри; вероятно, не нашлось клетки у двери (`GetLeavingPos` 0x81b4360). Порт выводит. **[С]**: этап 27 стенд пирамиды
  не переснимал (дорого: стройка пирамиды и опыт жреца 1000 — сцена этапа 9).
- `SACRIFICE_ALL` (жрец в жертве), `SACRIFICE_AVG` (остаток деления), `MANA_TO_PLAYER` — 📖; в записи были только рабы.
- H10 (`cHero::vslot22`, Vatlar) — мёртвый код (`VATLAR_DEAD`), формула 📖.
- ИИ-жрецы (`AI_PriestCastSpells`, `mechanics.md` §2.8) и мана ИИ (+1 000 000 при входе в провинцию; 70000 в `.tsg`) —
  этап 11, в модуле магии нет. В записях ИИ-жрец Луны колдует охраной Moon1 — это общий код жреца (сверено фазами
  `e-res-*`).

**Ошибки оригинала только по коду** — в `original-bugs.md` все строки без ✅ в столбце «эталон» (25 из 52; почему — пометки в разделе 4 перечня ниже).

#### (в) Сверено с эталоном ✅
Всё сверенное — [`scenarios.md`](../../9-magic/out/scenarios.md), раздел «Сверка порта с эталоном»: 42 записи из 43 сошлись; цена и опыт —
29 заклинаний; эффект — 24; приток маны (малая, High), жертва, церемония; концентрация по касте 50/79/72/79/56.

**Этап 27 (строгая сверка, кадр в кадр с трассой ГСЧ):** Sun1…Sun6 — сцены `stages/27-verify-magic/out/scenarios.md`,
тест `port/tests/magic-exact.test.ts`: ГСЧ, все люди провинции (клетка, HP/ST/ATT/DEF, опыт, режим, бонусы, сопротивления,
оглушение/слепота), объекты ufoList (фаза, кадр фазы, урон, цель, позиция) и мана — до конца записи ✅. Сняты допущения и 📖 по Sun
в разделе (б) и `round√` (раздел (а)); перечень ниже («собран скриптом») этапом 27 не пересобирался — его строки по Sun2/Sun3/
Sun5/Sun6 и `formulas.md:52/55` (удары Sun2, слепота Sun5) теперь сверены записями `sun2`, `sun5`.

**Этап 27, Moon и Stars:** сцены `moon1`…`moon6`, `stars1`…`stars6` и вторые `moon2b`, `moon5b`, `moon6b`, `stars5b` —
кадр в кадр до конца записи ✅ (`stages/27-verify-magic/out/scenarios.md`, «Итог Moon и Stars»): Moon1 (клетка цели и 8
соседей, охрана), щит Moon2 (урон под щитом), White Wind (частицы, общий таймер, позиция), Moon4 DEF +20, Moon5 hideTime и
невидимость в бою, Moon6 (8 воинов спиралью, 2 Rnd на воина, 2880 кадров, гибель в деструкторе), Stars1 (150 Rnd, звезда 0
раз в 3 кадра), Stars2 (кольцо 20 клеток), Stars3 (ГСЧ блуждания), Stars4 (DEF/ATT −10), Stars5 (оглушение смотрящих на
центр, ГСЧ после проверки взгляда), Stars6 (5 теней, угасание, лечение от удара, объект не кончается). Подтверждены этим:
`MOON1_FIXED_CELL` (удар соседям), `MOON2_MELEE_SUB` (`moon2b`), `MOON3_SHARED_TIMER`, `MOON6_SPIRAL_PARITY`,
`STARS1_ONE_STAR`, `STARS5_FACING`, `STARS6_ENDLESS`. Строки перечня ниже по ним (`formulas.md:66` Stars4, `MOON2_MELEE_SUB`,
`MOON3_SHARED_TIMER`, `STARS4_ANY` «не снят») этапом 27 не пересобирались — читать с поправкой этого абзаца; `STARS4_ANY`
(свой отряд) по-прежнему 📖. Не задето: `MOON3_ORIGIN` (угол карты пуст — удар по (0,0) клеток без людей), `MOON5_NO_REMOVE`
(досрочный конец), `STARS5_RELEASE_ALLIES` (бой кончился до кадра 361 поля), бит 18 у невидимых для Stars5.

**Этап 27, Nature и Soul:** сцены `nature1`…`nature6`, `soul1`…`soul6` — кадр в кадр до конца записи ✅
(`stages/27-verify-magic/out/scenarios.md`, «Итог Nature и Soul»): блуждание глаза Nature1 (ГСЧ), Ring of Love (70 → −70,
лечение), корни Nature3, превращение в ламу Nature4, лечение Nature5, ягуары Nature6, Soul1 (задержка ГСЧ, 5 ударов,
лечение жреца), Protecting Veil (missileRes 0 → 80 → 0, magicRes 80 → −80, лучники), клин душ Soul3 (залпы, конец по ГСЧ), бонус Soul4 (кадры 240…481), телепорт
Soul5, переход Soul6 (2 из 8). Подтверждены этим: `NATURE2_RES_ZERO`, `SOUL2_RES_ZERO`, `SOUL4_HALF`, `SOUL5_ROW` (сдвиг
кадр в кадр), `NATURE_NO_GUARD` (жрец Природы в сценах охраной не бил), позиция групповых Nature5/Soul4/Soul5 (FUN_08155070).

**Этап 27, кусок Г (вне сфер и вторые сцены):** `vampire1`, `vampire2`, `chpriest` — заклинания №31…33 кадр в кадр до конца
записи; вторые сцены `vampire1b` (перезарядка), `chpriest2` (`CHPRIEST_ANY_TRIBE`), `soul2b` (`SOUL2_MISSILE`), `sun2b`
(`SUN2_PARITY`), `stars2b` (конец Stars2 на 720) — тоже ✅. Итого **33 из 33** заклинаний сверены строго (`stages/27-verify-magic/out/scenarios.md`,
сводная таблица). Подтверждены: `VAMPIRE_FREE`, `CHPRIEST_ALWAYS`, `CHPRIEST_IDLE_RESET`, `CHPRIEST_ANY_TRIBE`, `SOUL2_MISSILE`,
`SUN2_PARITY`, `NATURE3_STAT` (номинал 40 в `totalDamage`), `NATURE_NO_GUARD` — `original-bugs.md` (столбец «эталон»).

#### Лаборатория и панели
Виды `magic` и `magic-pyramid` — [`how-to-run.md`](../../9-magic/out/how-to-run.md). Не сверено с эталоном (кадров эталона для них нет):
- ❓ **[В]** **Рисование заклинания** по коду не разобрано: порт рисует кадр `.sp0` в точке объекта, номер кадра — счётчик по
  модулю числа кадров, режим — сложение; в фазе 0 заклинание не рисуется; у `light` и `stars2po` своей палитры нет —
  берётся палитра экрана. Точная анимация — вне этапа (`STAGE.md`, «Вне этапа»).
- ❓ **[В]** **Выбранная кнопка заклинания** жреца (у оригинала поле `cMan+0x1b4`) хранится в приложении, не в состоянии ядра.
- ❓ **[В]** Правая кнопка колдует только при одном выделенном жреце; «враг» для курсора `spellcast` — любое чужое племя
  (союз не проверяется).
- 📖 Кнопки Ceremony и Sacrifice панели `cVOBldPyramid` — места и надписи по коду; кадров эталона панели пирамиды и
  курсора `spellcast` нет.
- Не сделано (вид этапа 16, записано в его «Входящие»): число рабов на обучение со стрелками ±, подсказки Ceremony
  (NoPriest / NoXP / NoJewel), подпанель `cVOBldSacrifice`.
- На заглушке боя приказ заклинания не исполняется (жрец-заклинатель живёт в автомате человека модуля боя): вид `magic`
  открывается и показывает состояние, для применения нужен `combat=original`.

#### Почему не сверено (этап 27)
Каждая оставшаяся строка перечня ниже помечена причиной (этап 27, 2026-11-26):
- **[Н]** не наблюдаемо: внутреннее поле, смысл слота vtable, мёртвый код — на ГСЧ, людей, заклинания и ману не влияет
  (в 42 сценах этапа 27 всё это сверено кадр в кадр); порт — как по коду.
- **[В]** только вид: рисование, туман, панель, курсор, звук — симуляцию не меняет; кадров эталона для них нет; порт — по коду.
- **[П]** падение или неопределённость оригинала (деление на ноль, чтение/запись за массивом, разыменование null) — сцена
  невозможна или роняет оригинал; порт не падает, вариант — в строке.
- **[С]** нужен иной стенд (жрец ИИ, пирамида и жертва, отряд-цель, два наложения подряд, нейтралы, сохранение или выход
  посреди заклинания, край карты, изменённый обзор) — дороже куска Г; порт — по коду.
- **[Р]** решение о раскладке кода или предложение починки — не допущение о поведении.
- **[Л]** строка-легенда или заголовок: знак в ней — обозначение, не допущение.

Блок «❓ в коде» (в конце файла, его сверяет `tests/assumptions.test.ts`; править нельзя — строки кода) — по строкам:
| файл | строки блока | причина |
|---|---|---|
| `base.ts` | легенда; «вне сетки — свободно» | [Л]; [П] |
| `cast.ts` | легенда; раскладка `spellStat`; кнопка панели без заклинателя | [Л]; [С] (статистика в трассе не снималась); [В] |
| `commands.ts` | панель пирамиды у готового здания; доступность Sacrifice | [В] (панель) |
| `mana.ts` | легенда; сфера ≥ 5 (2 строки); ulp кувшина; кто зовёт vslot22; потерянный Ghidra аргумент | [Л]; [П]; [В]; [Н] (Vatlar — мёртвый код); [Н] |
| `men.ts` | легенда; качество 100 %; призрак жертвы и предметы; место на карте | [Л]; [С] (пирамида, синтетика) ×3 |
| `pyramid.ts` | легенда; чтение за массивом; кнопка Begin sacrifice; выход жреца после церемонии | [Л]; [П]; [В]; [С] |
| `spells/nature1.ts` | туман в симуляции | [В] (`nature1` сошлась без тумана) |
| `spells/nature6.ts` | хозяин ягуара / FollowMaster | [С] (нужен приказ жрецу «идти» — в `nature6` жрец стоял, ягуары сошлись кадр в кадр) |
| `spells/soul1.ts`, `spells/sun3.ts` | `SOUL1_DIV0`, `SUN3_DIV0` | [П] |
| `spells/sun6.ts` | недостижимая фаза 1 | [Н] (`sun6`: фаза 1 → 3 кадр в кадр) |
| `spells.ts` | цена вампиров только у панели; какое поле обзора | [В] (`VAMPIRE_FREE` ✅); [С] |

#### Полный перечень несверенного и ❓ (собран скриптом)
**Этап 27 правил перечень руками** (2026-11-26; `stages/9-magic/src/gen_unverified.py` — чужой `src/`, не перезапускался):
сверенное переведено в ✅ со ссылкой на сцену, у остального — причина в квадратных скобках (см. выше). Перезапуск
скрипта вернёт исходный текст без пометок этапа 27.
Чтобы ничего не потерялось между документами: перечень ниже собирает `python3 -I stages/9-magic/src/gen_unverified.py`
(из корня репозитория) — механически, из `formulas.md`, `areas.md`, `original-bugs.md`, из всех строк с ❓ в `out/` и из
строк с ❓, которые коммиты этапа внесли **вне** `port/src/magic/` (жрец-заклинатель, тело людей, тень и иезуит живут в
модуле боя, швы — в ядре, виды — в приложении; `git diff f5636ee HEAD`). Строки с ❓ самого модуля — в блоке «❓ в коде»
в конце файла (его проверяет `tests/assumptions.test.ts`). Разделы (а), (б) выше — то же по смыслу, словами.

<!-- несверенное: начало (stages/9-magic/src/gen_unverified.py) -->
##### 1. Формулы без сверки с эталоном (`formulas.md`: статус 📖 или ❓)
- `formulas.md:20` — Параметры: `MANA_TO_EXPERIENCE_PERCENT` 33 — ✅ этап 27 (опыт жреца за каст кадр в кадр во всех сценах); `MAX_MANA` 70000, `MANA_GRADIENT` 1000, `START_MANA` 0 — 📖 **[С]** (потолок и старт маны сценами не задевались)
- `formulas.md:21` — Запас: `AddMana` — прибавка с потолком `MAX_MANA`; сфера ≥ 5 — ничего — 📖 **[П]**
- `formulas.md:24` — Кувшин маны: `ROUND((1 − G/(G + mana))·h)` (x87, к чётному) — 📖 **[В]**
- `formulas.md:25` — Пирамиды: сфера (a Soul, b Nature, c Sun, d Moon, e Stars), High («2») — 📖 **[С]**
- `formulas.md:28` — Проход провинций: только провинции игрока, готовые; Δt = (сегодня − `lastEmulateDay`)·86400, не больше суток кадра — 📖 (ограничение Δt — ❓ `assumptions.md`) **[С]**
- `formulas.md:33` — Команды `sacrifice`, `ceremony` — 📖 **[С]**
- `formulas.md:34` — H10 Vatlar: мана за жертву только у героя №13 (вызова в игре нет — `VATLAR_DEAD`) — 📖 **[С]**
- `formulas.md:36` — `Man_AddXP`: потолок 1000, пересчёт максимумов, мёртвому — ничего — 📖 — ✅ этап 27 (опыт жреца за каст и подход/дальность — во всех сценах кадр в кадр; потолок 1000 — 📖 **[С]**)
- `formulas.md:39` — Приказ и подход: в дальности — в `ufoList`, `doing 7`; дальше — идёт — 📖 — ✅ этап 27 (опыт жреца за каст и подход/дальность — во всех сценах кадр в кадр; потолок 1000 — 📖 **[С]**)
- `formulas.md:66` — **Stars4 Dark Flower**: ATT/DEF −10 цели — ✅ этап 27, `stars4`; отряд цели и снятие на 540 — 📖 **[С]** (цель-одиночка погибла раньше)
- `formulas.md:81` — **Vampire1 Daemon Touch** — ✅ этап 27, `vampire1`, `vampire1b` (удары, соседи, без цены, автоатака, перезарядка)
- `formulas.md:82` — **Vampire2 Advanced Daemon Touch** — ✅ этап 27, `vampire2`
- `formulas.md:83` — **ChPriest** (иезуит) — ✅ этап 27, `chpriest`, `chpriest2` (осмотр, приказ, бросок, отмена; свой жрец)

##### 2. Формулы, сверенные частично (`formulas.md`: в статусе есть и ✅, и 📖/❓)
- `formulas.md:23` — `SetMana` (`mannaking`) с обрезкой; `GetMana` — ✅ обрезка `mannaking` — этапом 4 (mana.md §6); `GetMana`, сфера ≥ 5 — 📖 **[П]**
- `formulas.md:32` — Церемония: High, жрец сферы с xp ≥ `HIGHPRIEST_MINXP` 1000, драгоценности ≥ `EGY_DB_FOPAP_ARA` 200 → −200, верховный, фл… — ✅ `m-ceremony` 450 → 250; выход жреца из здания ❓ (в записи остался, `scenarios.md`) **[С]**
- `formulas.md:52` — **Sun2 Arms of the Father** — ✅ фазы; удары — ✅ этап 27, `sun2`, `sun2b` (чётная и нечётная строка)
- `formulas.md:55` — **Sun5 Flash of Sun** — ✅ фазы; 42 Rnd, слепота и блуждание — ✅ этап 27, `sun5`; нейтралы — 📖 **[С]**
- `formulas.md:59` — **Moon3 White Wind** — ✅ урон, фазы; расписание — ✅ этап 27, `moon3` (93 удара по людям кадр в кадр); клетки без людей — 📖 **[Н]**
- `formulas.md:64` — **Stars2 Cloud of Sparks** — ✅ длительность (этап 27, `stars2b`: 720); удары — ✅ этап 27, `stars2` (14 ударов)
- `formulas.md:69` — **Nature1 Winged Eye** — ✅ фазы; блуждание глаза (ГСЧ) — ✅ этап 27, `nature1`; туман — 📖 **[В]** (в симуляции тумана нет — ГСЧ и люди сцены совпали без него)
- `formulas.md:71` — **Nature3 Sprouting of Roots** — ✅ фазы; 30 корней, 90 + 3·n Rnd, удары — ✅ этап 27, `nature3` (82 удара кадр в кадр)
- `formulas.md:77` — **Soul3 Charge of Souls** — ✅ фазы; клин, залпы, конец по ГСЧ — ✅ этап 27, `soul3` (85 ударов кадр в кадр)

##### 3. Формы областей без сверки (`areas.md`: строки таблиц с 📖)
- `areas.md:39` — **Sun3** Daemon Ball — ✅ этап 27, `sun3` (удары каждого кадра полёта по людям кадр в кадр); клетки без людей — 📖 **[Н]**
- `areas.md:40` — **Sun5** Flash of Sun — ✅ этап 27, `sun5` (квадрат: ослепление каждого из 5 всадников кадр в кадр); клетки без людей — 📖 **[Н]**
- `areas.md:41` — **Sun6** Ring of Flame — ✅ этап 27, `sun6` (удары по 10 людям кадр в кадр); клетки без людей — 📖 **[Н]**
- `areas.md:42` — **Moon3** White Wind — ✅ этап 27, `moon3`; клетки без людей — 📖 **[Н]**
- `areas.md:43` — **Stars1** Charge of the Stars — ✅ ритм и урон; клетки — ✅ этап 27, `stars1` (87 ударов); клетки без людей — 📖 **[Н]**
- `areas.md:44` — **Soul3** Charge of Souls — ✅ этап 27, `soul3`; клетки без людей — 📖 **[Н]**
- `areas.md:45` — **Nature3** Sprouting of Roots — ✅ этап 27, `nature3`; клетки без людей — 📖 **[Н]**
- `areas.md:52` — Sun2 (кольцо) — ✅ этап 27, `sun2`, `sun2b` (на клетках мечников); остальные клетки кольца — 📖 **[Н]**
- `areas.md:54` — Stars2 (20 клеток вокруг жреца) — ✅ этап 27, `stars2` (на клетках мечников); остальные — 📖 **[Н]**

##### 4. Ошибки оригинала без подтверждения эталоном (`original-bugs.md`: столбец «эталон» без ✅)
- `MANA_TO_PLAYER` — мана пирамиды и жертвы идёт **племени игрока**, а не владельцу пирамиды — эталон: 📖 **[С]**
- `SACRIFICE_ALL` — «Begin sacrifice» убивает **всех** в пирамиде, кроме первых `min(educateCount, назначено рабов)` рабов — и не-рабов (жрецов) — эталон: 📖 (в `m-sacrifice` были только рабы) **[С]**
- `SACRIFICE_AVG` — мана жертвы копится по кастам и делится на число жертв касты с отсечением — эталон: 📖 **[С]**
- `VATLAR_DEAD` — способность героя Vatlar (№13) «мана за жертву» (H10) не вызывается — эталон: 📖 **[Н]**
- `SPELLSTAT_PHANTOM` — статистика заклинаний (`cSpellStat`, в `.tsg`) считает и несостоявшиеся — эталон: 📖 (раскладка ❓) **[С]**
- `NATURE_NO_GUARD` — ✅ этап 27 (`nature1`…`nature6`: охраной не бил)
- `SPELLNO_RESET` — после приказа колдовать выбор возвращается на 1-ю кнопку — эталон: 📖 **[С]**
- `VAMPIRE_FREE` — ✅ этап 27 (`vampire1`/`vampire2`/`vampire1b`)
- `SUN2_PARITY` — ✅ этап 27 (`sun2b`: жрец на нечётной строке)
- `SUN3_DIV0` — Daemon Ball в собственную клетку — деление на ноль — эталон: ❓ (пропускает ли UI такой приказ — не проверено) **[П]**
- `SUN5_NEUTRAL` — Flash of Sun слепит всех, кроме своих, союзников (5) и племени 9 — нейтралов тоже — эталон: 📖 (в `e-sun5` только враги) **[С]**
- `MOON2_MELEE_SUB` — ✅ этап 27 (`moon2b`: 30 → 100 → 20)
- `MOON3_ORIGIN` — White Wind: удар на возрасте 0 по точке (0,0) — кадры 1 и 40 бьют угол карты — эталон: 📖 **[Н]**
- `MOON3_SHARED_TIMER` — ✅ этап 27 (`moon3`)
- `MOON5_NO_REMOVE` — Shroud of the Moon: `hideTime += 240` без проверки «жив»; конец невидимость не снимает — эталон: 📖 (+240 ✅ `e-moon5`; снятие — нет) **[С]**
- `CHPRIEST_ALWAYS` — ✅ этап 27 (`chpriest`: 15 бросков — 15 отмен)
- `CHPRIEST_IDLE_RESET` — ✅ этап 27 (`chpriest`)
- `CHPRIEST_ANY_TRIBE` — ✅ этап 27 (`chpriest2`)
- `NATURE1_FOG_LEAK` — Winged Eye: при отмене `RevealFog(−1)` не зовётся — круг тумана открыт навсегда — эталон: 📖 **[В]**
- `NATURE2_DTOR_ANY_PHASE` — деструктор Ring of Love ставит −70 в любой фазе (отмена по мане) — эталон: 📖 (тот же механизм у Moon2 ✅ `MOON2_NOMANA`) **[С]**
- `RES_OVERWRITE` — конец первого Ring of Love / Protecting Veil затирает действующий второй — эталон: 📖 **[С]**
- `NATURE3_STAT` — ✅ номинал 40 (этап 27, `nature3`: `totalDamage` 200 = 5 × 40); «по своим» — 📖 **[Н]** (не различить в сцене)
- `NATURE4_SQUAD` — лама — через `Man_CloneAsCaste`: опыт теряется, предметы падают, из отряда — эталон: 📖 (`e-nature4*`: лам 0 — объяснено, `scenarios.md`) **[С]**
- `NATURE6_DEAD_CHECK` — проверка `frame == 150` в Yellow Death недостижима — эталон: 📖 **[Н]**
- `SOUL2_MISSILE` — ✅ этап 27 (`soul2b`: 30 → 100 → 20)
- `SOUL4_LEAK` — командир-цель стал призраком или погиб жрец — объект удаляется **без снятия** бонусов — эталон: 📖 **[С]**
- `CASTER_DEATH_NO_UNDO` — смерть жреца отменяет заклинание, деструкторы Soul2/Soul4 эффект не снимают — эталон: 📖 **[С]**
- `SOUL3_ORIGIN` — Charge of Souls: в первой непустой партии души 1…cnt−1 остаются в (0,0) — эталон: 📖 **[Н]**
- `SOUL6_ANY_TRIBE` — (замысел ❓) Souls of Betrayal и White Collar переводят **в племя заклинателя**; ИИ-жрец переманивает людей игрока — эталон: 📖 (`e-soul6-far`: 1 всадник → племя 0 = племя жреца-игрока; различить нельзя) **[С]**
- `SOUL1_DIV0` — Daemon of Blood: при `Rnd == 0` (delay −10) — деление на ноль — эталон: 📖 ❓ **[П]**
- `STARS4_ANY` — Dark Flower не проверяет «враг» и сопротивление — эталон: 📖 (Stars4 эталоном не снят) **[С]**
- `STARS5_RELEASE_ALLIES` — `Release` снимает оглушение со всех не своих (и союзников) — эталон: 📖 **[С]**
- `STARS5_CENTER` — (не ошибка, уточнение) клетку центра поля осмотр тип 9 не обходит — спираль `FUN_08149690` с d = 1; стоящий в центре не оглушается — эталон: 📖 **[С]**
- `STARS6_EDGE` — клетка за правым/нижним краем сетки считается свободной — эталон: 📖 ❓ **[П]**
- `WARP_MEDALLION` — предмет Warp Medallion (№46): надел — сопротивление `:= 100`, снял — `:= −100` — эталон: 📖 **[С]**

##### 5. Строки с ❓ в документах `out/`
- `mechanics.md:12` — Пометки: ✅ эталон, 📖 по коду, ❓ предположение/не разобрано. Без пометки — 📖. Эталон в куске А не запускался. **[Л]**
- `mechanics.md:55` — +0x356 | `unk_356` | =1 только у сценарного броска (1.8); деструктор тогда убивает «заклинателя» ❓ | **[С]**
- `mechanics.md:61` — +0x398 | `unk_398` | =1 в конструкторе; геттер `FUN_08159900` ❓ | **[Н]**
- `mechanics.md:81` — 7 | 0x81598e0 → 0 | у классов свои значения ❓ смысл (раздел 7) | **[Н]**
- `mechanics.md:126` — вставленное в `ufoList` телом человека (шаг 11) исполняется в этом же кадре — ✅ этап 27, `chpriest` (бросок ChPriest в кадре приказа, в снимках объекта нет) и все касты охраны
- `mechanics.md:154` — держит это заклинание — `currentSpell := 0`; при `unk_356` — жрец получает vslot0(3) ❓ (сценарий); список +0x388 **[С]**
- `mechanics.md:169` — сетке людей] == 0` (**проходимость не проверяет** 📖); вне сетки — индекс 0, то есть «свободно» ❓. Курсор сохраняется — **[П]**
- `mechanics.md:281` — Сфера списания — **сфера заклинания** (+0x350), племя — **текущее племя жреца** (могло смениться — Soul6/Nature4 ❓). **[С]**
- `mechanics.md:294` — проверка «цель в `GetRange`» (тип 6 ❓ флаг); в дальности → поворот; смотрит → в `ufoList`, `status 0x17`, `SetDoing(7)`; **[С]**
- `mechanics.md:310` — `FUN_08058410(сфера, кнопка)` ∈ 0…6 (7 — нет); отмечаются доступные категории ❓ (таблица `сфера × кнопка → категория` **[С]**
- `mechanics.md:315` — 2 «на своего»: доля врагов в осмотре `r` > 30 % → `(5r − 150)·20/70`; цель — человек из `FUN_08054f40` (свой отряд ❓); **[С]**
- `mechanics.md:318` — колдует) ❓; **[С]**
- `mechanics.md:339` — `Tribe_ManaJugFill(s, h)` 0x815a0a0 | кувшин: `trunc ❓((1 − G/(G + mana))·h)`, `G = MANA_GRADIENT = 1000` (вид) | **[В]**
- `mechanics.md:387` — не-рабы, в т. ч. жрецы**) умирают 📖 ❓ (может ли жрец быть внутри во время жертвы — проверить в эталоне; церемонии он **[С]**
- `mechanics.md:402` — `hasHighPriest[сфера] := 1` у племени-владельца пирамиды; если кандидат в здании — `prov.vslot36(чел)` ❓ (обновление). **[Н]**
- `mechanics.md:410` — этим путём не модуль магии ❓ (решит менеджер этапа). **[Р]**
- `mechanics.md:414` — vslot22 зовётся у другого объекта с числом 0…100) ❓ — способность Vatlar мертва. В порт не переносить; отметить в **[Н]**
- `mechanics.md:427` — **не сохраняется** | `ufoList` (живые заклинания), `currentSpell`, `effectSpell`, `spellNo` (+0x1b4), `hideTime`, таймеры оглушения/слепоты, `sacrificePeriod` | после загрузки заклинаний нет, `spellNo… **[С]**
- `mechanics.md:436` — же) или шов «шаг cUFO» у боя — решение за менеджером этапа (правка чужого модуля — через «Входящие») ❓. **[Р]**
- `mechanics.md:445` — `cMan::ctorNew` призыва — 2 Rnd на человека (без третьего за сытость) — ✅ этап 27, `moon6`/`nature6`/`stars6` (ГСЧ кадр в кадр)
- `mechanics.md:460` — звуки заклинаний ГСЧ не берут — ✅ этап 27: во всех 42 сценах ГСЧ порта (без звука в симуляции) совпал с эталоном
- `mechanics.md:472` — `install/data/spell/sun*.sp0`; рамки кадров — `libmvos/LastChance_SPR0.c` (MakeAnimBitmap). Всё 📖, если не помечено ❓. **[Л]**
- `mechanics.md:508` — 3. GetRange = `Sun1_Range`; vslot7 = 1 (❓ смысл). **[Н]**
- `mechanics.md:553` — 3. GetRange = `Sun2_Range` (1); vslot7 = 1 ❓. **[Н]**
- `mechanics.md:605` — 3. GetRange = `Sun3_Range` (12); vslot7 = 2 ❓. **[Н]**
- `mechanics.md:635` — шагов). Шар исчезает, если жрец стал призраком (общая проверка Process). ❓ Если цель — клетка самого жреца, `dir=0` → **[П]**
- `mechanics.md:676` — 9. Странности: проверки «свой» нет — ❓ можно ли наложить на чужой отряд (зависит от UI/приказа). Бонус, наложенный на **[С]**
- `mechanics.md:696` — 3. GetRange = `Sun5_Range` (20); vslot7 = 1 ❓. **[Н]**
- `mechanics.md:740` — 3. GetRange = `Sun6_Range` (16); vslot7 = 2 ❓. **[Н]**
- `mechanics.md:782` — Sun3 (поправка к `spells.md`): удар каждый кадр полёта 1…30 по рамке — ✅ этап 27, `sun3`
- `mechanics.md:785` — Sun6 (поправка к `spells.md`): удары каждый кадр 1…29 — ✅ этап 27, `sun6`
- `mechanics.md:787` — Не разобрано / ❓ **[Л]**
- `mechanics.md:798` — `_other/`; спорные места сверены с `theocracy.real.objdump` (отмечено «asm»). Всё 📖, если не помечено ❓. **[Л]**
- `mechanics.md:824` — vslot7: у Moon1 → 1, Moon3 → 4, Vampire1/2 → 1, у остальных этой группы база → 0. Смысл ❓ (у «боевых» ненулевой: **[Н]**
- `mechanics.md:906` — +80, +20 (обрезка) → 100; снятие −80, −80 → **−60**: ближний урон по нему ×1,6 навсегда. ❓ Не сверено в эталоне. **[С]**
- `mechanics.md:1191` — списана) или такт фазы 1/2 до отцепления (мана уже списана, эффект фазы 1 мог примениться) — ❓ зависит от порядка ufoList. **[С]**
- `mechanics.md:1195` — маска осмотра иезуита — все племена — ✅ этап 27, `chpriest2` (иезуит племени 0 снимает заклинание своего жреца)
- `mechanics.md:1199` — `vslot29`: `convertTimer (+0x20c) = *(u16*)0x84c8b4d` (в .data = **1**, в selap нет ❓), `new cSpell_ChPriest`. **[Н]**
- `mechanics.md:1218` — перезарядка `convertTimer` = 1 (.data) ❓. **[Н]**
- `mechanics.md:1222` — ❓ Не разобрано **[Л]**
- `mechanics.md:1235` — Пометки: 📖 по коду, ❓ догадка. Всё ниже 📖, если не сказано иное. **[Л]**
- `mechanics.md:1253` — vslot7: Stars1/2/3 возвращают 1, Stars4/5/6 — база (0). Смысл ❓ (как в брифе). **[Н]**
- `mechanics.md:1326` — если клетка карты под ней открыта (`cell+4 & 0x1fff ≠ 0` ❓ туман). **[В]**
- `mechanics.md:1515` — взгляда: нужен взгляд на центр; (б) под осмотр попадают только «видимые» (бит 18; невидимые ❓ — скорее всего **[С]**
- `mechanics.md:1567` — появление призванных — `doing 9` (анимация), не режим — ✅ этап 27, `moon6`/`stars6`/`nature6` (doing кадр в кадр)
- `mechanics.md:1577` — умирает на 40-й потере: кадр 1 + 39·13 = **508**-й своей жизни (не 520). `gameInfo.flag50` ≠ 0 — угасания нет (❓ смысл). **[Н]**
- `mechanics.md:1582` — записи касты 3, заполняемое при загрузке ❓; когда вызывается vslot8 у человека — ❓. **[Н]**
- `mechanics.md:1584` — vslot18 = 1, vslot2 = 1, vslot37 → база, тексты vslot1/44, данные vslot6/48/49) — смысл ❓, к заклинанию не относятся. **[Н]**
- `mechanics.md:1595` — клетку вне карты (`pbVar3 = null` → разыменование null ❓ краш в оригинале, если провинция текущая); **[П]**
- `mechanics.md:1600` — Не разобрано (❓) **[Л]**
- `mechanics.md:1617` — Пометки: 📖 — по коду, ❓ — догадка. Всё, что ниже без пометки, — 📖. **[Л]**
- `mechanics.md:1640` — Слот 7 (`+0x24`): у всех база (`cSpell::vslot7` 0x81598e0 → 0), **кроме Nature3 → 1** (0x826eda0) ❓ смысл. **[Н]**
- `mechanics.md:1685` — `FUN_081b6540(bld, d)`: счётчик видимости здания +0x11 (переход 0↔1 → `FUN_081b6310` ❓). **[В]**
- `mechanics.md:1686` — На людей не действует, урона нет. Влияет ли туман на симуляцию — ❓ (у этапа 9 это, по-видимому, вид; но счётчик **[В]**
- `mechanics.md:1701` — нет (`FUN_080759b0` для клеток у края идёт медленной веткой `FUN_08075620` ❓ без падения). **[П]**
- `mechanics.md:1702` — Если племя жреца сменится во время действия (Soul6/Nature4 на жреца) — ±1 станут несимметричны ❓ (крайний случай). **[С]**
- `mechanics.md:1704` — **10. ❓** Влияние счётчиков тумана на ИИ/симуляцию; `FUN_081b6310`. **[В]**
- `mechanics.md:1759` — `Nature2_MagicResPercent`=70. **7. ГСЧ** — нет. **10. ❓** — нет. **[Л]**
- `mechanics.md:1776` — **3.** GetRange = 20; vslot7 = 1 ❓. **[Н]**
- `mechanics.md:1833` — Nature3 (поправка к `spells.md`) — ✅ этап 27, `nature3`
- `mechanics.md:1837` — **10. ❓** Смысл vslot7 = 1. **[Н]**
- `mechanics.md:1888` — невидимые по Moon5 ❓ не выбираются). **[С]**
- `mechanics.md:1928` — отряда) ❓ — для Nature4 нужно снять жертву из отряда как при смерти. **[С]**
- `mechanics.md:1934` — ГСЧ конструктора ламы (2 вызова), `Man_SetTribe` и `Man_GoToWork` ламы без ГСЧ — ✅ этап 27, `nature4` (ГСЧ кадр в кадр)
- `mechanics.md:1948` — ГСЧ ламы — ✅ этап 27 (`nature4`); бит 18 и вывод жертвы из отряда — **[С]**
- `mechanics.md:1964` — интерфейсе приказа ❓). **[С]**
- `mechanics.md:2004` — **10. ❓** Есть ли фильтр «только свои» в приказе (не в этом классе). **[С]**
- `mechanics.md:2086` — доля HP нового ягуара после `AddBonusHP` — полный (300/300) — ✅ этап 27, `nature6`
- `mechanics.md:2108` — клетка вне сетки считается свободной (тогда `CreateManAt` ❓ может разыменовать null — `pbVar3` вне карты). **[П]**
- `mechanics.md:2111` — доля HP ягуара — ✅ этап 27 (`nature6`); `FollowMaster` — **[С]** (нужен приказ жрецу «идти» в стенде)
- `mechanics.md:2137` — Пометки: 📖 — по коду, ❓ — догадка. Все заклинания Души передают в базу сферу **4** (`magicRes[4]`, +0x90). **[Л]**
- `mechanics.md:2174` — **Адреса:** ctor 0x8271fe0; vslot6 GetRange 0x8273ee0 (`Soul1_Range`); vslot7 0x8273ef0 (возвращает **1** ❓ смысл); **[Н]**
- `mechanics.md:2258` — **Адреса:** ctor 0x8274a10; vslot6 0x82765d0 (`Soul3_Range = 15`); vslot7 0x82765e0 (1 ❓); vslot8 0x8275630; **[Н]**
- `mechanics.md:2329` — конец Soul3 по ГСЧ — ✅ этап 27, `soul3` (кадры 377…638 кадр в кадр)
- `mechanics.md:2459` — 0x50000 у видимых — ✅ этап 27 (`stars5b`, `soul6`, `nature4`); невидимые — **[С]**
- `mechanics.md:2480` — 2. `posFlags & 0x80` → FUN_081c0570 (снять с подобъекта провинции ❓); `vslot61` — снять с работы в здании **[Н]**
- `mechanics.md:2481` — (`cBuilding::UnassignMan`); если `realMode` и не в здании и не призрак → `vslot33` (убрать с сетки/тумана ❓). **[Н]**
- `mechanics.md:2484` — на сетку/туман ❓) при тех же условиях. **[Н]**
- `mechanics.md:2485` — 5. **`scenarioId == 0` (Prophecy) и `t == 6` → `Man_Die`** (и подчинённым) ❓ племя 6. **[С]**
- `mechanics.md:2509` — Soul3: общий таймер урона (поправка к `spells.md`) — ✅ этап 27, `soul3`
- `mechanics.md:2510` — Soul3: длительность до `total > 400` и смерти душ — ✅ этап 27, `soul3`
- `mechanics.md:2520` — В Prophecy переход в племя 6 убивает ❓. **[С]**
- `mechanics.md:2523` — 9. Не разобрано ❓ **[Л]**
- `mechanics.md:2527` — названиям «поставить/убрать с сетки» ❓. **[Н]**
- `areas.md:189` — конец Soul3 — ✅ этап 27, `soul3`
- `original-bugs.md:8` — Пометки: ✅ подтверждено эталоном (запись куска В, `scenarios.md`) / 📖 только по коду / ❓ не проверено. **[Л]**
- `original-bugs.md:13` — Пунктов **52**: ошибок 49, «не ошибка, замысел/уточнение» 3 (`NATURE_NO_GUARD`, `SOUL6_ANY_TRIBE` ❓ замысел, `STARS5_CENTER`). **[С]**
- `original-bugs.md:30` — VATLAR_DEAD | способность героя Vatlar (№13) «мана за жертву» (H10) не вызывается | `cHero::vslot22` 0x80b2730 — вызовов `vtable+0x60` у людей нет | маны с убитых нет | `src/magic/mana.ts` `heroSacrif… **[Н]**
- `original-bugs.md:31` — SPELLSTAT_PHANTOM | статистика заклинаний (`cSpellStat`, в `.tsg`) считает и несостоявшиеся | `~cSpell` 0x8158ee0 → `FUN_081590e0` | `count` завышен (нет маны, новая автоцель) | `src/magic/cast.ts` `d… **[С]**
- `original-bugs.md:40` — VAMPIRE_FREE — ✅ этап 27 (`vampire1`/`vampire2`); столбец «починка» (писать `manaCost`) — предложение, не допущение **[Р]**
- `original-bugs.md:45` — SUN3_DIV0 | Daemon Ball в собственную клетку — деление на ноль | `Spell_SetFlightDistance` 0x8157530 | падение оригинала | **не повторено: падения нет** — `src/magic/spells/sun3.ts` (`L === 0` → шар с… **[П]**
- `original-bugs.md:56` — CHPRIEST_IDLE_RESET — ✅ этап 27, `chpriest`
- `original-bugs.md:58` — NATURE1_FOG_LEAK | Winged Eye: при отмене `RevealFog(−1)` не зовётся — круг тумана открыт навсегда | `cSpell_Nature1` 0x826ce40 | только вид ❓ | `src/magic/spells/nature1.ts` | `magic-nature.test.ts`… **[В]**
- `original-bugs.md:71` — SOUL6_ANY_TRIBE | (замысел ❓) Souls of Betrayal и White Collar переводят **в племя заклинателя**; ИИ-жрец переманивает людей игрока | `Soul6_SelectVictim` 0x8279340, `Man_SetTribe` | | `src/magic/spel… **[С]**
- `original-bugs.md:72` — SOUL1_DIV0 | Daemon of Blood: при `Rnd == 0` (delay −10) — деление на ноль | `cSpell_Soul1` 0x8271fe0 | падение оригинала (вероятность ~0) | **не повторено: падения нет** — `src/magic/spells/soul1.ts`… **[П]**
- `original-bugs.md:73` — SOUL5_ROW — ✅ итог и сдвиг кадр в кадр, этап 27 `soul5`
- `original-bugs.md:81` — STARS6_EDGE | клетка за правым/нижним краем сетки считается свободной | `Spell_FindFreeCell` 0x8157160 | возможное падение оригинала ❓ | **повторено «свободно», падение не повторено**: `src/magic/base… **[П]**
- `scenarios.md:3` — Пометки: ✅ эталон, 📖 код, ❓ предположение / не объяснено. **[Л]**
- `scenarios.md:196` — колдует); причина ❓, не повторял. **[С]**
- `scenarios.md:232` — одно объяснено не до конца ❓ — выход жреца из пирамиды после церемонии (строка `m-ceremony` ниже). **[С]**
- `scenarios.md:252` — m-ceremony | 450 → 250 драгоценностей, `hasHighPriest`, `isHighPriest`; второй раз — ничего | `magic-oracle-mana.test.ts` «до → после → через 3 с → второй щелчок…» (по срезу), «❓ выход жреца из пирами… **[С]**
- `formulas.md:21` — Запас: `AddMana` — прибавка с потолком `MAX_MANA`; сфера ≥ 5 — ничего | `Tribe_AddMana` 0x815a100 | mana.md §1 | `src/magic/mana.ts` `addMana` | `magic-mana.test.ts` «AddMana: прибавка с потолком MAX_… **[П]**
- `formulas.md:28` — Проход провинций: только провинции игрока, готовые; Δt = (сегодня − `lastEmulateDay`)·86400, не больше суток кадра | шов `MagicModule.provincesPass` | mana.md §2 | `pyramid.ts` `pyramidsPass` | `magic… **[С]**
- `formulas.md:32` — Церемония: High, жрец сферы с xp ≥ `HIGHPRIEST_MINXP` 1000, драгоценности ≥ `EGY_DB_FOPAP_ARA` 200 → −200, верховный, флаг сферы; второй — нельзя | `CanCeremony` 0x81ba0d0, `FindHighPriestCandidate` 0… **[С]**
- `README.md:18` — [assumptions.md](../../9-magic/out/assumptions.md) | допущения, не сверенное с эталоном, блок «❓ в коде» (критерий 6) | **[Л]**
- `README.md:32` — 6 | `assumptions.md` полон: всё с ❓ и всё, что не сверено | [assumptions.md](../../9-magic/out/assumptions.md): (а) допущения поведения, (б) не сверено с эталоном поимённо, (в) сверено — ссылкой; блок «❓ в коде» — стор… **[Л]**
- `README.md:41` — после церемонии: порт выводит (по коду), в записи остался — ❓, `scenarios.md` «m-ceremony». **[С]**

##### 6. Строки с ❓, внесённые этапом вне `port/src/magic/` (бой, ядро, приложение, состояния, тесты, скрипты)
- `port/src/app/magic-orders.ts` — `// spellNo (Man +0x1b4) в .tsg нет и в живом состоянии ядра не хранится: его держит приложение (SpellSelection) ❓ — у` **[В]**
- `port/src/app/magic-orders.ts` — `// при одном выделенном (как курсор) ❓. Союзников (отношение 5) курсор не считает врагами — здесь «враг» = чужое племя ❓.` **[В]**
- `port/src/app/magic-view.ts` — `//     у light и stars2po её нет ❓ — палитра экрана) в точке posX/posY (+0x3b1) объекта, номер кадра — frame (+0x3d0) по` **[В]**
- `port/src/app/magic-view.ts` — `//     влияют») — точка, номер кадра и режим вывода (ключ, как у снарядов) — ❓ out/assumptions.md этапа 9;` **[В]**
- `port/src/app/magic-view.ts` — `//   заклинание в фазе 0 (жрец ещё колдует) не рисуется ❓; без анимации (Moon5, Soul5, ChPriest) — ничего.` **[В]**
- `port/src/app/magic-view.ts` — `/** Режим вывода кадра заклинания: сложение ❓ (фон кадров .sp0 — тёмные ненулевые цвета; ключ даёт тёмный прямоугольник). */` **[В]**
- `port/src/combat/cast.ts` — `// тело людей для заклинаний (SpellBody). Пометки: ✅ эталон / 📖 код / ❓ предположение.` **[Л]**
- `port/src/combat/cast.ts` — `if (!inMen(c.g, x, y) || !freeCell(c.g, x, y)) return null; // CreateMan: занята или непроходима (клетка рамки — тоже ❓)` **[С]**
- `port/src/combat/cast.ts` — `leaveTeam(c, m); // Man_Die старого (FUN_080974d0): выход из отряда — как при смерти ❓ (прочее Man_Die не делается)` **[С]**
- `port/src/combat/cast.ts` — `if (x < 0 || y < 0) return null; // ❓ отрицательные: у оригинала индекс таблицы DAT_0865a420 вне её — не бывает в провинции` **[П]**
- `port/src/combat/cast.ts` — `*  старой клетке (cLightningUFO — вид ❓, в ufoList не кладётся), FUN_0809c5e0 (путь и цель-точка сняты), цель := клетка,` **[В]**
- `port/src/combat/cast.ts` — `*  is unsuccessful», остаётся. Затем Man_GoToWork(0). Шестой аргумент FUN_08151160 (0) — радиус по умолчанию ❓. */` — ✅ этап 27, `soul5` (клетка телепорта кадр в кадр)
- `port/src/combat/cast.ts` — `/** cMan_ChPriest::vslot29 0x8245040: convertTimer := *(u16*)0x84c8b4d (= 1 в .data, в selap нет ❓ — перезаписывается ли` **[Н]**
- `port/src/combat/frame.ts` — `if (m.caste === C_CHPRIEST) chPriestLook(c, m); // vslot52 иезуита (база cMan::vslot52 0x80ac5b0 в бою не разобрана ❓)` **[С]**
- `port/src/combat/heroes.ts` — `/** cMan_Shadow::vslot53 0x8240f00 (тень Stars6, этап 9) 📖: gameInfo.flag50 = 0 ❓ и healOn = 1 (ctor 0x8240e60) — таймер` **[Н]**
- `port/src/combat/look.ts` — `l.ready = true; // ❓ типы 2–5, 7–9 (кроме колбэка иезуита) (осмотр строя — в порте перебором прямоугольника, formation-fight.ts; ИИ — этап 11)` **[С]**
- `port/src/core/seams.ts` — `/** Текущий обзор (Man_UpdateVision, cMan +0x84 ❓ имя) — база дальности cSpell::GetRange = 3·обзор − 3. */` **[Н]**
- `port/src/core/seams.ts` — `*  удаляются — деструкторы заклинаний), до экономики выхода ❓ порядок. Нет — ничего. Этап 9. */` **[С]**
- `port/src/core/step.ts` — `mods.magic.provinceLeave?.(s, p, ctx); // ChangeToRealMode жрецов и удаление ufoList: деструкторы заклинаний (этап 9) ❓ порядок` **[С]**
- `port/states/built/magic.ts` — `const QUALITY_100 = [100, 100, 100, 100]; // число: качество 100 %, если у племени нет записи ❓ (как states/built/combat.ts)` **[С]**
- `port/states/built/magic.ts` — `*  (сфера, обзор, сопротивление — CASTE_PROPS), характеристики — Man_RecalcStats новичка ❓ (как states/built/combat.ts). */` **[С]**
- `port/tests/magic-cast.test.ts` — `it('вампиры и иезуит: цена в объекте 0 (конструктор не пишет +0x3a0 ❓), дальность — 3·обзор − 3 (cSpell::vslot6)', () => {` — ✅ этап 27, `vampire1`/`vampire2`/`chpriest` (поле цены объекта 0 кадр в кадр)
- `port/tests/magic-cast.test.ts` — `it('cSpellStat: stat[племя][номер] += {1, урон} (u32 LE, 11 × 34 × 8 байт ❓ раскладка)', () => {` **[С]**
- `port/tests/magic-mana.test.ts` — `it('AddMana: сфера ≥ 5 — ничего ❓ (оригинал пишет за массив)', () => {` **[П]**
- `port/tests/magic-oracle-mana.test.ts` — `// Расхождение ❓ (объяснено не до конца): Pyramid_DoCeremony 0x81ba2f0 зовёт у провинции +0x98 — cProvince::LeaveBuilding` **[С]**
- `port/tests/magic-oracle-mana.test.ts` — `it('❓ выход жреца из пирамиды: в записи — остался, порт — вышел (LeaveBuilding по коду)', () => {` **[С]**
- `port/tests/magic-pyramid.test.ts` — `// недоступна. Выход жреца из здания — по коду (LeaveBuilding); в записи жрец остался ❓ — magic-oracle-mana.test.ts` **[С]**
- `port/tests/magic-soul.test.ts` — `it('порт не падает: объект удаляется на кадре 1 фазы 2 (❓ замена падения), ударов нет', () => {` **[П]**
- `port/tests/magic-sun.test.ts` — `it('ошибка SUN3_DIV0: точка — клетка жреца (у оригинала деление на 0) — порт: шар стоит ❓', () => {` **[П]**
- `port/tests/magic-vampire.test.ts` — тест CHPRIEST_IDLE_RESET — ✅ этап 27, `chpriest` (название теста исправлено)
- `stages/9-magic/src/tsgedit.ts` — `//         {"xp": {"<номер человека>": опыт}} — опыт (cMan+0x80; максимумы пересчитает игра ❓ — пишем только xp).` **[Н]**
<!-- несверенное: конец -->

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/magic/base.ts` — `// поверх этого. Живое состояние — Province.magic (в .tsg не пишется). Пометки: ✅ эталон, 📖 код, ❓ предположение.`
- `port/src/magic/base.ts` — `*  сетке никого (вне сетки — «свободно» ❓; проходимость не проверяется). Курсор сохраняется. */`
- `port/src/magic/cast.ts` — `// Команда cast (приказ игрока/ИИ) — проверка и приказ жрецу через тело (SpellBody.order). Пометки: ✅ эталон, 📖 код, ❓.`
- `port/src/magic/cast.ts` — `*  +4 объекта ❓ раскладка по коду, эталоном не сверена). */`
- `port/src/magic/cast.ts` — `// Кнопка панели «выбрать заклинание» без заклинателя — выбор, а не приказ; вид — кусок Д ❓`
- `port/src/magic/commands.ts` — `if (b.underConstruction) return reject('пирамида строится'); // панель пирамиды — у готового здания ❓`
- `port/src/magic/commands.ts` — `if (!canSacrifice(p, b)) return reject('некого принести в жертву'); // FUN_081b9d20 — доступность кнопки ❓`
- `port/src/magic/mana.ts` — `// Пометки: ✅ эталон, 📖 код, ❓ предположение.`
- `port/src/magic/mana.ts` — `/** Tribe_GetMana 0x815a080: mana[s] 📖. Сфера ≥ 5 — 0 ❓ (у оригинала — чтение за массивом). */`
- `port/src/magic/mana.ts` — `*  Сфера ≥ 5 — ничего ❓ (оригинал пишет за массив; пирамиды и жертвы дают только 0…4). */`
- `port/src/magic/mana.ts` — `*  половине, где 64-битная мантисса могла уйти на ulp ❓. */`
- `port/src/magic/mana.ts` — `*  Кто и когда зовёт vslot22 (cMan vtable +0x60), в разборе не найдено ❓; в какую сферу идёт мана — третий аргумент`
- `port/src/magic/mana.ts` — `*  Tribe_AddMana Ghidra потеряла ❓. Поэтому здесь только число; место вызова — кусок «33 заклинания»/бой. */`
- `port/src/magic/men.ts` — `// Свои копии того, что делают экономика и бой (модули друг друга не видят — только ядро). Пометки: ✅ эталон, 📖 код, ❓.`
- `port/src/magic/men.ts` — `const PCT = 100; // число: качество племени по умолчанию 100 % ❓ (племя без записи; так же экономика и бой)`
- `port/src/magic/men.ts` — `*  сразу ❓ (как экономика в cloneAsCaste: ссылки manRefs не ведутся). Выпадение предметов (FUN_080a83b0) не делается ❓ —`
- `port/src/magic/men.ts` — `*  порт так не делает ❓ (место на карте — расстановка людей ядра/боя). */`
- `port/src/magic/pyramid.ts` — `// Пометки: ✅ эталон, 📖 код, ❓ предположение.`
- `port/src/magic/pyramid.ts` — `if (c >= NO_CASTE) break; // ❓ у оригинала — чтение за массивом; при sacrificing очередь не пуста`
- `port/src/magic/pyramid.ts` — `/** FUN_081b9d20: есть ли кого принести в жертву (кнопка «Begin sacrifice» на панели cVOBldSacrifice ❓) 📖. */`
- `port/src/magic/pyramid.ts` — `*  ❓ В записи эталона m-ceremony жрец после церемонии остался внутри (поле здания +0xe9 не сброшено): вероятно,`
- `port/src/magic/spells/betray.ts` — `if (!m) continue; // у оригинала manByIndex[номер] — объект жив до удаления заклинания ❓ (порт: человека нет — узел стоит)`
- `port/src/magic/spells/nature1.ts` — `// Тумана войны в симуляции порта нет ❓: счётчики видимости Nature1_RevealFog (FUN_080759b0, клетки карты, счётчик зданий`
- `port/src/magic/spells/soul1.ts` — `// ❓ d = 0 (Rnd == 0 → delay −10, кадр 1) — у оригинала деление на ноль, падение (SOUL1_DIV0); порт не падает: объект`
- `port/src/magic/spells/sun3.ts` — `if (L === 0) return; // ❓ SUN3_DIV0: точка — клетка жреца → у оригинала деление на ноль (падение); порт — шар стоит на месте`
- `port/src/magic/spells/sun6.ts` — `case PHASE.act: setPhase(sp, PHASE.act2); break; // недостижимо (фаза 1 → 3) ❓ — у оригинала трактует target как клетку`
- `port/src/magic/spells.ts` — `*  'Vampire*_MannaCost' читает только панель (cVOSelectedMan 0x80d…, 'panelCostKey') ❓ spells.md считает иначе. */`
- `port/src/magic/spells.ts` — `/** Дальность приказа (vslot6 GetRange): '*_Range' или база 3·обзор − 3 (обзор заклинателя — поле cMan, какое ❓: берётся`
<!-- ❓ в коде: конец -->

<a id="этап-10-realm"></a>

## Этап 10-realm

Источник: [`stages/10-realm/out/assumptions.md`](../../../stages/10-realm/out/assumptions.md).

### Этап 10 — допущения

Всё, что в коде этапа взято с пометкой ❓ или не сверено с эталоном. Пометки: ✅ эталон / 📖 код / ❓ предположение.
Таблица формул со статусами — [formulas.md](../../10-realm/out/formulas.md). Блок «❓ в коде» в конце пересоздаёт `npm run gen:assumptions`.

#### Главное
- **Сверено с эталоном** (тесты `port/tests/realm-oracle-*.test.ts`, [scenarios.md](../../10-realm/out/scenarios.md) «Сверка порта»): походы
  М1–М4 и Е0 по суткам, дипломатия Д1–Д6, автобой А1×3, А2, А3, А4 побитово, время В1–В3. Что осталось 📖/❓ — ниже и в
  [formulas.md](../../10-realm/out/formulas.md) (статус не ✅).
- **Не сверено в эталоне** (не снято): маршрут через **чужой** город (союзный и отказ пути сверены — М5 ✅); союз 10 лет (`ALLIED_JOIN_YEARS`,
  Province_Annex); знакомство соседей (когда); торговый договор, открыть границы, помощь (кнопок нет в окне Diplomacy);
  гибель отряда от голода; одиночные ягуары в автобое; вход отряда ИИ в провинцию игрока; отряд > 500 людей.
- **Е1/Е2 (вход в провинцию Axocopan с её армией)** — ход боя побитово не сверен: кадры эталона не дают порядка людей в
  списках провинции (армию людьми ставит ИИ, этап 11; группы по командирам — ❓ порядок), от него зависит, в кого попадает
  удар. Сверено: один ход, «Before 24:157», все 24 гибнут, итог (владелец, казна) — точно.
- **Шов ИИ (этап 11)**: вход армии в провинцию ИИ (`aiUnitEnters` — AttackedProvince + AddForce), армия домой (`aiAddForce`),
  армия → люди перед входом в провинцию игрока (`aiArmyToUnit`), вливание союзника (`aiSpawnArmy`, `aiPlaceWorkers`) —
  команды; с заглушкой ИИ — `unhandled`, армия-число пропадает, отряд ИИ (армия ≥ 2) входит в провинцию игрока без людей.
- **Вариант B автобоя** (`cProvince::BattleEmulation`, `scenarioId ≠ 0`) — вне Prophecy, не сделан.

#### Realm (`port/src/realm/`)
- Вход отряда в СВОЮ провинцию (`Realm_EnterOwnProvince`): палатка Tent (0, 0) с людьми внутри — ✅ М4 (after-enter.tsg).
  Склад отряда пропадает с отрядом (палатка его не берёт) 📖 — в М4 склад был пуст, не сверено.
- Ответ Declare War выбирается по отношению ДО объявления (`answer_<allied|friendly|neutral|hostile>`) — ✅ только neutral (Д1);
  прочие ❓ (этап 14, `answerKey`).
- Карта Realm (знакомство соседних держав `FUN_081fc350`, обзор `+0x40a30` `FUN_081f9ff0`): в оригинале — при рисовании карты
  после `FUN_081f9b80` (смена владельца/отношений) и после загрузки; в порте — в начале каждых суток Realm и сразу после
  смены владельца/отношений ❓. До первых суток после загрузки знакомства нет.
- Сообщение 0xe «отряд пришёл» (`FUN_0812d830`, поле +8 не в сохранении) — не выдаётся ❓.
- Смерть человека (HP 0) — призрак (`doing` = 10), как у этапа 7 ❓ (Man_RecalcStats — этап 8).
- `cProvince::vslot47` (смена племени человека в `Province_TransferTribe`): порт меняет племя и выводит из постройки;
  переходы каст `FUN_081bf000` не разобраны ❓. Перебор Province_ChangeOwner — племена 0…7 (8, 9, 10 остаются) 📖.
- Province_Annex: `Governor_Run` (шов экономики) не зовётся ❓; `Man_CmdStop` людей нового владельца (тактика) — нет.
- Отряд из 500+ людей (`FUN_081e9f00`, случайная выбраковка) — не сделано ❓ (событие warning).
- Emulate: «особая клетка» карты неизвестна без карты провинции (шов World.terrain = null) — порт считает, что она есть
  (люди игрока остаются в провинции «без места») ❓.
- ChPriest как «жрец» у врага: `convertTimer` (не в сохранении) считается 0 ❓.
- Погрузка каравана: местный склад «запаса провинции» в оригинале — на стеке, предел (+0x20) не задан (мусор стека); порт —
  без предела. ✅ К1 (погрузка до полного в 25 и 31 совпала), но при другом мусоре стека оригинал мог бы грузить меньше ❓.
- Команда `march` (не в оригинале — там поход идёт через постройку-выход): люди по номерам или первые по списку, отряды
  целиком; к своей/союзной цели — GoTown + Wait, к чужой — Enter ❓. Выход через постройку-выход (`provinceLeave`,
  FUN_081fa220) — как в коде 📖, но член отряда вне постройки выходит из отряда одиночкой ❓ (`FUN_080a7870`).
- `caravanCargo`, `caravanDump` (Tharm1) — не исполняются (unhandled): код окна этапом 4 не разобран ❓ (этап 16).
- Предложение ИИ игроку (письмо-вопрос `FUN_08162390`) — ИИ таких не делает (diplomacy.md §3); порт отвечает отказом.
- Нет файла tribe%d.dsc (шов World.tribeDescr) — ИИ отказывает в мире и союзе ❓.
- Storage Realm и Province Info из Realm берут вместимость складов из ядра (`storage()` — по сохранению), не `storageOf`
  экономики — решено без человека (на кадрах этапа 15 совпадают).
- Константы автобоя — `.data` 0x84c81fc…0x84c8218 (не selap), помечены «число:» в `src/realm/autobattle.ts` (`AB`), как у
  этапа 7 `FOOD_MAX`.

#### Состояния каталога (`port/states/built/realm.ts`)
- Правки полей «для показа» (❓, не правила): вторая своя провинция 31 / 22, «консольные» люди, отношения, отряд-армия ИИ
  на дороге (армия 60). Сами поход, караван и итог Emulate — командами модуля Realm.

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/realm/autobattle.ts` — `/** Константы автобоя (.data, имена ❓ по месту чтения — names/globals.combat.tsv) 📖. */`
- `port/src/realm/autobattle.ts` — `*  два предмета героя на земле — этап 41); без него — сразу призрак ❓. */`
- `port/src/realm/castes.ts` — `*  (поле не в сохранении: после загрузки 0 ❓ → считается жрецом) 📖. */`
- `port/src/realm/commands.ts` — `*  целиком, затем одиночки) ❓ (в оригинале — те, кто зашёл в постройку-выход: provinceLeave). */`
- `port/src/realm/commands.ts` — `// своя/союзная цель — GoTown + Wait (cUnitCMDReq 1), иначе — Enter (cUnitCMDReq 4, маршрут режима 1) ❓ выбор`
- `port/src/realm/daily.ts` — `//   (Province_Annex). Перед этим — «перерисовка карты» (FUN_081f9ff0 обзор, FUN_081fc350 знакомство соседей) ❓ когда:`
- `port/src/realm/daily.ts` — `*  переходит игроку (Province_Annex: ИИ — армию в людей и рабочих, шов; смена владельца без доли казны; наместник ❓) 📖. */`
- `port/src/realm/daily.ts` — `*  владельца (флаг 0); Governor_Run — шов экономики ❓ (не зовётся). */`
- `port/src/realm/diplomacy.ts` — `*  Цена — из tribe%d.dsc по номеру файла cEmpireAI+1 (нет файла — отказ ❓). */`
- `port/src/realm/diplomacy.ts` — `*  решает игрок письмом-вопросом (FUN_08162390) — в порте ИИ таких предложений не делает (diplomacy.md §3), отказ ❓. */`
- `port/src/realm/events.ts` — `// SpawnArmy, PlaceWorkers); без ИИ (заглушка) — событие unhandled, армия пропадает ❓ (assumptions.md).`
- `port/src/realm/leave.ts` — `// порядок — слоты постройки; люди «в постройке» без слота (состояния, собранные кодом) — следом, в порядке списков ❓`
- `port/src/realm/leave.ts` — `l.singles.push(...stay); // FUN_080a7870 — член не в постройке выходит из отряда ❓`
- `port/src/realm/model.ts` — `// с ❓ там разобраны здесь по Load/Save оригинала и названы аксессорами (входящие этапу 5, 2026-11-14) 📖:`
- `port/src/realm/model.ts` — `/** Номера 'RealmUnit.tail': +0x34 провинция A + 1, +0x38 провинция B + 1, +0x3c кормить в A, +0x3d кормить в B, +0x3e ❓. */`
- `port/src/realm/province.ts` — `*  из списка убирает сразу (как экономика ❓). Падение предметов у не-бойца (лама/ягуар/раб) — не делается ❓. */`
- `port/src/realm/province.ts` — `*  побеждённого — рабы, лама — лама; закрытая без флага и открытая без шва (бой — заглушка) — перенос в список без понижения ❓. */`
- `port/src/realm/province.ts` — `if (m.caste === before) break; // защита от зацикливания (Comm1 без troopCaste) ❓`
- `port/src/realm/province.ts` — `*  стадия 3), запасы 0, needLeft := min(needLeft, 70 % полной цены +0x15c) — полной цены в .tsg нет, needLeft не трогается ❓`
- `port/src/realm/province.ts` — `*  (как Dragon1 модуля миссий); люди внутри выходят. Подклассы (шахты, хижины миссий…) со своим vslot59 — как база ❓.`
- `port/src/realm/province.ts` — `// Man_CloneAsCaste); нет шва (бой — заглушка или нет карты) — только перенос в список без понижения ❓ (как до этапа 35).`
- `port/src/realm/units.ts` — `/** Человек (с членами отряда, если лидер) из провинции в отряд (FUN_081e9d90): из постройки, место пустое ❓, учёт. */`
- `port/src/realm/units.ts` — `/** Man_AddHP 0x80988c0: HP в [0, max]; 0 — смерть: призрак (doing 10) ❓ (смерть — модуль боя). */`
- `port/src/realm/units.ts` — `else if (!u.cmds.items.includes(cmd) && cmd.unk14 === 0) u.currentCmd++; // команды заменены — индекс сдвигается так же ❓`
- `port/src/realm/units.ts` — `if (cls === CMD.wait) { keep(rc, cross, u); return 1; } // cUCMDWait::vslot5 → vslot2 (FUN_0812d830 — сообщение 0xe ❓ нет)`
- `port/states/built/realm.ts` — `/** Вторая своя провинция (правка: owner = 0, люди и постройки прежнего владельца остаются ❓ показ). */`
- `port/states/built/realm.ts` — `description: 'Провинция 31 — своя (правка owner ❓ показ); команда march: ${N.march} мечников из 25 в 31 (GoTown + Wait), ' +`
- `port/states/built/realm.ts` — `description: 'Как realm-caravan-cargo, затем у людей каравана сытость 0 и склад отряда пуст (правка ❓ показ): со следующих суток — ' +`
- `port/states/built/realm.ts` — `description: 'В провинции 31 (Axocopan) — ${N.battle} мечников игрока и ${N.battle} мечников племени 1 (правка, «консоль» ❓ показ): ' +`
<!-- ❓ в коде: конец -->

<a id="этап-11-ai"></a>

## Этап 11-ai

Источник: [`stages/11-ai/out/assumptions.md`](../../../stages/11-ai/out/assumptions.md).

### Этап 11 — допущения

Всё, что в порте ИИ державы (`port/src/ai/`) взято с ❓ или не сверено с эталоном. Пометки: ✅ эталон / 📖 код /
❓ предположение. Формулы со статусами — [formulas.md](../../11-ai/out/formulas.md); сверка — [scenarios.md](../../11-ai/out/scenarios.md), «Сверка порта»;
заметки — [notes-A.md](../../11-ai/out/notes-A.md), [notes-B.md](../../11-ai/out/notes-B.md), [notes-V1.md](../../11-ai/out/notes-V1.md), [notes-V2.md](../../11-ai/out/notes-V2.md), [notes-V3.md](../../11-ai/out/notes-V3.md).
Блок «❓ в коде» в конце пересоздаёт `npm run gen:assumptions`.

#### ❓ Предположения (в порт взяты, в эталоне не проверены)
| что | как в порте | почему так / чем проверить |
|---|---|---|
| Обработчик миссий: «можно ли ИИ трогать провинцию» (missionObj +0x40aa4, vslot 0x4c) | параметр `originalAi(allows)`, по умолчанию «миссий нет — разрешено»; список миссионных провинций {2,5,11,19,23,25,26,28,38,43} — из кода (✅ С4: 19, 28 ИИ пропустил) | шва в ядре нет — этап 12 (во «Входящих» этапа 12) |
| Флаги `DAT_084c9da6` («ИИ включён») и `gameInfo+0x50` | ИИ включён, флаг 0 | в каждой строке `ai.jsonl` Prophecy `aiOn = 1`; иных режимов в записях нет |
| Нет файла `tribe%d.dsc` | ИИ племени ничего не делает | в оригинале Fatal; в Prophecy файлы есть у всех 1…7 |
| Призраки после MenToArmy | убираются из списка сразу | ✅ после шага 0 в провинциях ИИ людей нет (save00, t03.tsg); после визита игрока эталон ещё держит мёртвых (after.tsg Е1: 205 с HP 0) — когда убирает, не снято. Номера людей при **немедленном** повторном входе могут разойтись |
| Груз героев при ArmyToUnit | в склад отряда не перекладывается | у новых людей и героев ИИ груза нет (✅ С4: 296 людей = arr.tsg, груз нулевой) — не проверено для героя с грузом |
| Рабы сверх мест при PlaceWorkers в реальном режиме | остаются «без места», их ставит расстановка людей без места при входе | оригинал ищет клетку у постройки (FUN_08151160) и ставит человека на карту (FUN_080965a0); в С7–С9 расход ГСЧ на рабочих — ровно по 2 вызова на человека подряд (✅), место — не сверено |
| Таймер переброски: живая метка «отряд послан» (`GameState.aiSentUnits`, вне .tsg — как указатель оригинала) | ставится при посылке и каждые сутки в начале шага, если у записи есть отряд | ✅ С2, С3. После Load метки строятся из сохранённых индексов (как указатель оригинала из индекса); если отряд из сохранения погибнет в первые сутки после Load до шага ИИ — метки нет, таймер тикнет на шаг раньше ❓ |
| ГСЧ входа в провинцию «не ИИ» | порт не тратит: 2 вызова до SpawnArmy (❓ чьи — до vslot1 или обработчик миссий) и 1682 / 1333 вызова подготовки карты (31 / 32) между SpawnArmy и PlaceWorkers | ядро/вид и этап 12 (notes-V2.md); тест сверки вставляет их. Без них номера и касты людей те же, опыт и сытость — другие |
| ГСЧ +4 в кадре после автобоя с армией ИИ (Е1) | порт не тратит | вероятно, конец тактического ИИ в vslot2 (этап 8); ход боя и итог совпадают |
| ГСЧ +4 на сутках 518661 → 518662 (С2, смерть героя игрока от голода в закрытой провинции 25) | порт не тратит; тесты `ai-oracle-records`, `ai-oracle-trace` вставляют 4 вызова (`HERO_DEATH`) | не ИИ — экономика/смерть героя (scenarios.md, Д-В2-1); без поправки расходится ровно ГСЧ на 4 вызова, память ИИ и люди 25 равны (тест) |
| Comm1 и «мёртвые при появлении» в кадре провинции ИИ | порт их не делает: кадр провинции — сразу после SpawnArmy/PlaceWorkers, до первого шага тактического ИИ | 📖 это cBattleAI (scenarios.md, Д-В2-4) — этап 17; «Hero is arrived» в журнале дважды при одном герое — причина не разобрана ❓ |

#### Не сверено с эталоном (📖 по коду; в записях случая нет)
- **Естественный поход** — за 829 суток ни одно племя не дошло до Σпотолков; походы сняты на правленом «до» (армии = потолку).
- **Поход ИИ на ИИ** (обе стороны < 6, война) — войну между ИИ без правки не получить.
- **Испанцы**: балл ⌊101·Rnd⌋ (+ SPANISH_ATTACK_PLAYER_CHANCE), размер SPANISH_ATTACKER_ARMY, рост выключен, без PlaceWorkers —
  испанцев за 829 суток не было (их приводит миссия, этап 12).
- **Бой числом «защита устояла»** (армия −= n·q_нап/q_защ) и **AddForce в случайную свою** (провинция −1).
- **Захват пустой провинции игрока отрядом ИИ — состояние после** (С6: GAME OVER в том же кадре; порт: 25 → Axocopan, армия 25 =
  остаток отряда — AddForce 📖).
- **Дипломатия тип 2 с кандидатами** (война ⌊Rnd·k⌋-му) и тип 3 (Fatal) — у Iztahuacan/Teotitlan сосед только нейтралы.
- **Флаг верховного жреца** (первый жрец сферы с пирамидой 2-го уровня) — расход ГСЧ сверен, сам флаг в кадре не снят.
- **SpawnArmy в провинции миссии** (армия = 0) и n > 1500.
- **Тактический ИИ** (cBattleAI): Comm1, отряды по командирам, пирамида — этап 8 (scenarios.md, Д-В2-4).
- **Темп** (msPerDay) в записях правлен (только темп; ИИ шагает по суткам, кадры Realm ГСЧ не тратят — ✅ трассы).

#### Игрушечный ИИ и `economy=withPeople` — поведение порта, не оригинала
Доказательство шва (критерий 9). С эталоном **не сверены и свериться не могут**: в оригинале суточная экономика ведёт только
провинции игрока (cProvince::Emulate, Province_EatHealBirth: `owner == playerTribe` 📖), ИИ держит людей армией-числом и
зданий не строит. Формул и чисел баланса в них нет — правила (место, цена, вместимость, стройка, школа) у модуля экономики.
- **`ai=toy`** (`port/src/ai/toy.ts`) — весь выбор «что делать» — выбор порта:
  - раз в сутки за племя — только **первая своя провинция** (по номеру); армий-чисел, походов, дипломатии, входа в провинцию нет;
  - порядок: (1) нет своего недостроенного Farm1 (`TOY_BUILDING` — выбор игрушки) — `build` у своего Farm1 / дворца / первого
    здания; место — окно травы `WIN` 5×5 в радиусе `REACH` 30, ближние первыми, перебор `TRIES` 8 мест по суткам
    (`day % число мест`); судья — экономика (отказ — завтра следующее); (2) свободные живые рабы — `assignWorkers` на свой
    фундамент; (3) остальные — в первую готовую свою школу (в сутки, когда ставит фундамент, — никуда); (4) школе — `educate`
    её касты, (5) квота наместника — `train` на ту же касту;
  - после постройки ставит следующий фундамент (рабы фермы остаются её работниками);
  - **наместника у ИИ нет**: игрушка его не покупает, а Governor_Run порта зовётся только в провинции игрока с наместником
    (`economy/frame.ts`, `commands.ts`) — квота `train` лишь записывается.
- **`economy=withPeople`** (`port/src/economy/runs.ts`, реестр `src/registry.ts`):
  - экономика ведёт провинции игрока **и** все, где у хозяина есть **живые люди** (`cur[0] > 0`) — условие выбрано портом;
    провинции без своих людей заморожены, как в оригинале (иначе пустая ушла бы нейтралам за 10 суток);
  - ведёт и **нейтралов** с людьми (еда, лечение, рождения) — оригинал их не ведёт;
  - сообщения экономики (`economyMessage`) о провинциях не игрока **глушатся** (`quietFor`): оригинал о них не шлёт, т. к. не ведёт;
  - в игре не включён: `PLAY_MODULES` = `economy=original,…,ai=original`; умолчание `originalEconomy()` (`playerOnly`) — побитово
    прежнее (тесты экономики против записей зелёные без правок).
- ❓ **показ** в `port/tests/ai-toy.test.ts`: Axocopan получает правкой **30 рабов** в провинции 22 (копии раба игрока из 25) —
  в `init.dat` у держав людей нет, лабораторного состояния с людьми ИИ тоже нет. Дальше — только команды игрушки и правила
  экономики; числа теста (8 рабов на стройке, 168 суток, школа 150 суток, 1 ученик) — следствие правил экономики порта,
  не эталона.

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/ai/descr.ts` — `/** Разобрать числа описания (null — нет файла: ИИ племени не работает, в оригинале — Fatal ❓). */`
- `port/src/ai/index.ts` — `/** ИИ оригинала. 'allows' — ответ обработчика миссий (шва в ядре нет; по умолчанию миссий нет ❓). */`
- `port/src/ai/men.ts` — `*  мёртвых в списке (after.tsg Е1: 205 с HP 0) и убирает их, когда нет ссылок — когда именно, не снято ❓. */`
- `port/src/ai/men.ts` — `*  склад отряда не перекладывается: у новых людей и героев ИИ груза нет ❓. */`
- `port/src/ai/men.ts` — `*  остаётся без места, его ставит расстановка людей без места при входе ❓). В конец одиночек племени. */`
- `port/src/ai/provinces.ts` — `*  нет; заглушка: миссий нет → разрешено ❓. */`
- `port/states/built/ai.ts` — `// правила порта. Правкой полей (с пометкой ❓ показ) — то, что иначе ждать долго или случайно: армии на потолке, излишек,`
- `port/states/built/ai.ts` — `/** Армии всех провинций ИИ = capitalArmy (≥ потолка: потолок ≤ capitalArmy) — рост срежет до потолка ❓ показ. */`
- `port/states/built/ai.ts` — `description: 'ai-start, затем армия каждой провинции ИИ = capitalArmy (правка ❓ показ: иначе рост до потолка — годы). Ближайший ' +`
- `port/states/built/ai.ts` — `description: 'ai-start, война 0 ↔ 1 (правка ❓ показ), отряд ИИ: ${N.army} армии из 31 в 25 (aiSendUnit — как поход ИИ) и сутки ' +`
- `port/states/built/ai.ts` — `description: 'ai-start; у Huatepec шаг автомата = 1 (рост) и армия столицы 6 = потолок + ${N.extra} (правка ❓ показ): на ' +`
- `port/states/built/ai.ts` — `description: 'ai-start; у Axocopan таймеры переброски всех записей = 0 (правка ❓ показ; шаг автомата уже 4): на следующих ' +`
- `port/states/built/ai.ts` — `'пишется ❓ notes-V1.md). Сам «игрок внутри» — адресом: cmd=enterProvince:province=31 (how-to-run.md).',`
- `port/states/built/ai.ts` — `'(правки ❓ показ): на следующих сутках Yaxuna (тип «война всем») объявляет войну соседям, с кем мир дольше 4 лет — ' +`
- `port/states/built/ai.ts` — `description: 'ai-start; провинция 32 — испанцев (правка ❓ показ: в Prophecy их приводит миссия, этап 12), отряд испанцев ' +`
- `port/tests/ai-lab.test.ts` — `expect(b.description, b.id).toMatch(/📖|✅|❓/);`
- `port/tests/ai-oracle-enter.test.ts` — `//    псевдокоду это до vslot1 или обработчик миссий +0xc ❓);`
- `port/tests/ai-oracle-enter.test.ts` — `const BEFORE_SPAWN = 2; // число: вызовов ГСЧ до AISpawnArmy при входе (не ИИ, ❓ чьи)`
- `port/tests/ai-oracle-enter.test.ts` — `// в т. ч. перешедших к Axocopan людей игрока), порт убирает призраков сразу ❓ (assumptions.md); умиравший до боя шпион №621`
- `port/tests/ai-oracle-enter.test.ts` — `it('ГСЧ: кадр «после» эталона — на 4 вызова дальше порта (выход из провинции в реальном режиме, ❓ не ИИ: MenToArmy ГСЧ не тратит)', () => {`
- `port/tests/ai-toy.test.ts` — `/** ❓ показ: в провинциях ИИ людей нет (ИИ оригинала держит их армией-числом) — даём Axocopan 30 рабов в 22 (копии раба`
<!-- ❓ в коде: конец -->

<a id="этап-12-missions"></a>

## Этап 12-missions

Источник: [`stages/12-missions/out/assumptions.md`](../../../stages/12-missions/out/assumptions.md).

### Этап 12 — допущения, несверенное, нереализованное

Всё, что в модуле миссий (`port/src/missions/`), его окнах (`port/src/view/missions/`, `port/src/app/missions/`) и состояниях
взято с ❓ или не сверено с эталоном. Пометки: ✅ эталон / 📖 только по коду / ❓ предположение. Формулы и правила со
статусами и тестами — [coverage.md](../../12-missions/out/coverage.md) (разбор кода — [formulas.md](../../12-missions/out/formulas.md)); сверка — [scenarios.md](../../12-missions/out/scenarios.md),
«Сверка порта». Блок «❓ в коде» в конце пересоздаёт `npm run gen:assumptions` (тест `tests/assumptions.test.ts`).

#### 1. Что сверено с эталоном (для контраста) ✅
- **Даты запуска** М1, М2, М3, М4, М6, М7, М9, М10, М11 и таймеров Dragon0/Dragon1, Spain0/Spain1 — по суткам трассы
  (С1–С6, С9, С11); **брифинги** М1, М3, М9, М11 и окна при входе М1, М5, М8 — кадры.
- **Вход и исход в провинции**: М1 (успех, С12), М3 (успех С15, провал выходом С2), М5 (успех С13, провал выходом С7 — подмостки
  владения), М8 (провал «нет живых», С14); задержка развязки — 26 кадров в 4 исходах из 4.
- **Испанцы**: высадки 1–6 (даты, сила 80/100, 1 Rnd, `realm+0x838`), ранний приход (d = 912, С8).
- **Победа** ✅ — YOU WIN на 6-й высадке при 0 испанских провинций (С9, С17; до 6-й — нет). **Поражение** ✅ — GAME OVER
  (AZTEC) естественным путём (С10), GAME OVER (SPAIN) правкой `.tsg` (С16). После конца партии — главное меню (С16, С17).

#### 2. Не сверено с эталоном (в порте — по коду 📖)
| что | в порте | почему не сверено |
|---|---|---|
| **успех М2, М4, М6, М7, М8, М10, М11** | по коду (тесты на собранных состояниях — [coverage.md](../../12-missions/out/coverage.md) §2) | не снимали (время): М2/М7 — как М1 (захват зданий), М8 — надо внести две половины кольца в дом колец, М11 — стена, М4/М6/М10 — до срока годы |
| **провал** М1 (f1), М2, М4, М6, М7, М10, М11; провал М3 «вор дошёл» | по коду | не снимали; провал выходом снят только у М3, М5 |
| **срабатывание** М2, М4, М6, М7, М10 (брифинги, расстановка `misi004`/`misi010`, автовход) | по коду | сняты только даты; до срабатывания — годы игрового времени |
| **Dragon0 / Dragon1 — срабатывание** (окно о Змее; Dragon1: руины, гибель людей, 43 → нейтралам) | по коду | сняты только даты взвода (С4, С15) |
| **высадки 7–8** (Spain0 D+270, Spain1 D+315) | по коду (тест `missions-spain` «8 высадок») | в эталоне до 7-й не дойти без испанской провинции к 6-й (иначе победа на 6-й ✅ С17) |
| место высадки при испанских провинциях / нескольких провинциях игрока | по коду (тест «таблица {15, 25, 32, 5}») | в С9 у игрока одна провинция из таблицы (25) — выбор тривиален; 1 Rnd ✅ |
| ГСЧ раннего прихода: порядок 1 вызова относительно 6 вызовов шага ИИ в сутках | после шагов ИИ (как С8 d = 912) | ❓ порядок; итог ✅ |
| **поражение SPAIN естественным путём** (испанцы берут последнюю провинцию в бою) | то же условие ядра `realmGameEnd` | С16 — правкой `.tsg`; кнопки окна выхода щелчком не нажимались (С11) |
| провал выходом М5/М8 после **чистого** входа | по коду | снят только при подмостках владения (С7) |
| М8 при входе ИИ/испанцев в 11 | по коду | не снимали |
| окна М2, М4, М6, М7, М10 (брифинги, при входе, итоги), М11 при входе и итог, текст о Змее, окно первой высадки при выигранной М10 (`missionSpain_info_0`) | таблица по коду 📖; картинки есть в файлах игры (тест) | кадров нет |
| окно целей с выполненной целью (галка `pipa.raw`) | по коду | кадров нет |
| высадка на Realm в кадре (отряд у города) | спрайт отряда, палитра 6 | в эталоне отряд у провинции игрока на карте не виден дольше кадра (С9) |
| Dragon0 гасится взятием 43 — место в DailyTick | по коду (п. 11) | ✅ факт (С4), место в коде ❓ |
| `Start` при повторном входе снова ставит людей (М5, М8, М11) и вора (М3) | по коду | в эталоне повторный вход не снимали |

#### 3. Не реализовано (с причиной)
- **Дракон М6** (`cDragon`, `cDragonBall`: ИИ, урон, ГСЧ) — нет примитива в порте (бой этапа 8 драконов не знает). Миссия шлёт
  событие `missionDragon` (spawn в (35,35), toCave); цель, успех и провал — по коду (провал — «нет живых людей игрока»).
- **Туман войны** — в порте нет: М3 «невидимые игроку» = не найденные осмотром в радиусе 3·обзор от живых людей игрока ❓;
  без модуля боя видимых нет (гибнут все враги). М11 «тайл открыт игроку» — считается открытым ❓.
- **Стена М11/М12 и проходимость**: карта провинции в порте статическая (`World.terrain`); смену тайлов (FUN_08215c30) модуль
  отмечает у М12 (+0x3c) и событием `wallDestroyed` для вида; проходимость для боя не меняется. Центр тайла в клетках людей —
  (3x + (~y & 1), 3y), «8 соседних» — клетки ±1 ❓ (таблица prov+0x400bc не разобрана); анимация cWallDestruct (10 кадров) —
  считается проверками Check ❓.
- **Надетые предметы героев**: предмет герою (FUN_080a8120) кладётся в слот **не надетым** (flag 0) — надевание с прибавками
  (FUN_080a81f0) — правило модуля боя (`combat/pickup.ts`), модули друг друга не видят; хэндл предмета 0 ❓.
- **Сдвиг предметов на земле**: у эталона М8 — (−2,−2) от координат кода (обе половины кольца, С14), М5 — соседние клетки вокруг
  (150,150) (С13). Поиск клетки `cMitemObj` (бой, `freePositions`) миссиям недоступен — порт кладёт в точку кода / ближайшую
  свободную ❓.
- **Лодка `cPunt`** в провинции высадки (15/25/32, formulas §7.5) — не рисуется: условие vslot +0xe0 не разобрано ❓.
- **Ролики** (`scroll.mpg`, `dragon.mpg`, `armory.mpg`, `spain.mpg`, `tworings.mpg`, `end.mpg`) и **титры** после YOU WIN
  (`data/credits/1…9.raw`, ✅ С17) — вне этапа (STAGE.md «Вне этапа»): вместо ролика — текст брифинга, после YOU WIN Ok → меню.
- **Запросы для боя и окна выхода** (`keepsBattle`, `allowAutoBattle`, `allowSurrender`, `allDone`, `battleAiAllowed` — vslot5):
  функции есть в `src/missions/machine.ts`, в бой не подключены (тактика ИИ — этап 17, окно выхода — этап 14).
- **Province_ResetBattle** (М9): поля боя +0x40e7c… не в `.tsg` и не в порте — событие `provinceBattleReset`.
- **Отряд М4**: объект отряда Realm (FUN_0812aaa0) не создаётся — 186 человек сразу в точку входа (правило EnterUnit с
  направлением 4 из `realm/enter.ts`); их вход в провинцию — модуль боя.
- **Dragon1 / cBuilding::vslot59**: needLeft := min(needLeft, 70 % полной цены +0x15c) не сделан — полной цены нет в `.tsg` ❓.
- 2 вызова ГСЧ при входе в провинцию до AISpawnArmy (вопрос этапа 11) — **не миссии** (formulas.md §6б): обработчик миссий
  ГСЧ не тратит ✅ (С1, брифинги); порт их не тратит.

#### 4. Решения порта без источника ❓ (решено без человека)
1. **Две копии обработчика.** Модуль меняет `save.game.missions` и в конце каждого входа копирует его в `realm.missions2`
   (`sync`). Оригинал при загрузке берёт вторую копию; если в чужом сохранении копии различаются, порт работает от первой ❓
   (в сохранениях эталона равны ✅).
2. **Живое состояние вне `.tsg`** — `GameState.missionsLive`: `finished` (+0x38), `endDelay` (+0x34), поля подклассов, список
   открытой провинции; создаётся лениво значениями конструктора (finished = 1, endDelay = `MISSION_END_SHOW_DELAY`) 📖 §3.3.
3. **Запрос ИИ «держит провинцию»** — через реестр: `originalAi(missionAllows)`; чистая функция над обработчиком в сохранении,
   поэтому ИИ видит блокировку и при `missions=stub`. Разница с «миссий нет» — только для миссионных провинций игрока.
4. **Захват испанцами** — ядро передаёт событие `provinceOwner` в `missions.ownerChanged`; у оригинала сброс — внутри
   `Province_ChangeOwner` до пересборки списка ❓ порядок относительно прочих дел смены владельца.
5. **Смена владельца миссией** — команда `provinceChangeOwner` (исполняет Realm); третий аргумент оригинала (флаг
   `Province_TransferTribe`) не передаётся ❓. На заглушке Realm — `unhandled`.
6. **Список провинции строится в конце входа** (вместе с `Start`), а не до `AISpawnArmy`: между ними список читает только
   vslot5 (боевой ИИ, этап 17) 📖.
7. **Вход по требованию миссии** (М3, М4, М10) — команда ядра `enterProvince` из суток; остаток суточного шага — после выхода
   игрока (`live.resume`, ✅ даты М4 С2 и Dragon0 С15). ИИ и Realm того же дня в порте идут **до** игры в провинции (у
   оригинала — после) ❓; М10: перенос игрока в 38 — ❓ (как М3 ✅).
8. **Литералы кода** (не параметры): М9 и М11 — 15 суток, Dragon0 — 10 лет / 1 год, М6 — +1 мес. 10 сут., пороги > 5 / > 4,
   таблица высадки {15, 25, 32, 5}, месяц/день первой высадки (3, 7) 📖 — помечены «число: …» в коде.
9. **«Постройка открыта»** (М1 0xc, М2 8, М7 6) — байт глобальной таблицы; порт ставит его в `globalTable` всех провинций ❓
   (✅ М1: 0 → 1, С12). Смысл байтов (Llama Lair / Jaguar Lair / Armoury) — по текстам ❓.
10. **Отряд испанцев**: поля как у отряда ИИ (`ai/realm-ops.ts spawnUnit`): армия — поле 12, направление — поле 6; команда
    `cUCMDEnter` режима 1 📖 — третья копия помощника «новый отряд Realm в городе» (`spain.ts landUnit`) ❓ совпадение.
11. **Живой человек**: `hp > 0` и `doing ∉ {2, 10}` 📖 (смысл doing 2 ❓). Новый человек вне боя — конструктор ядра
    `createManObject` (2 Rnd, тест против копии ИИ); число Rnd в конструкторах героев/кастовых ❓.
12. **Гибель без модуля боя**: HP 0, командир — люди в одиночки, призрак (doing 10); Dragon1 (закрытая 43): призраки сразу
    убираются ❓ (когда оригинал удаляет — не снято).
13. **Клетка у точки** (prov vslot +0x1c, аргумент 0xf): тот же поиск, что у людей без места (`freeCellNear`), предел 0xf не
    повторён ❓; у закрытой провинции порт разводит людей сразу (оригинал — при входе) ❓. Без карты — точка файла как есть
    (✅ С13: 19 из 20 в точных клетках файла; двое на одной клетке — у эталона второй в соседней).
14. **Вор М3**: «стоит» = нет приказа (`manOrdered`) ❓ вместо mode 6 / status 0xd; без модуля боя вор не ходит.
15. **Кольцо в пещере (М6) и в доме колец (М8)**: оригинал ставит флаг здания при входе человека (vslot51); порт проверяет в
    Check, есть ли такой человек в здании (`Man.building`) ❓.
16. **М8 и испанцы**: Realm порта переводит людей племён 0…7 новому владельцу **до** ManList_KillAll испанцев ❓ (порядок кода
    0x821c920; успех М8 в эталоне не снят).
17. **Файлы `.man`** — шов `World.gameText`: игра (`app/session.ts`) и лаборатория (`lab/world.ts`) грузят их заранее; нет
    файла — предупреждение `missionWarning`, людей нет.
18. **Окна** (кусок Г): пока окно открыто, порт не шагает партию вовсе (как модальный цикл ✅ С2, Б2); после Ok время идёт
    (✅ С3); запирает ли `MissionInfo_Show` таймер навсегда — ❓, порт таймер не трогает. Окно открывается после такта, в
    котором пришло событие (при большой скорости за такт — больше суток) ❓. Окно целей модально ❓ (как окно итогов боя).
    Нет картинки ('') — чёрный фон ❓ (в таблице таких не осталось). Выравнивание текста окна целей — «выравнивание 0» 📖,
    подтверждено 4 кадрами ✅. Кнопка «mo» — по `objectivesButton`; на заглушке миссий серая.
19. **Ветки `*_e1`/`*_f1`** (вход раньше срока) у М1, М2, М7 — те же фон и накладка, что e0/f0 ❓ (✅ у М1 e1 — кадр С12).
20. **Ворота провинции на заглушке боя**: люди отряда у ворот (`enterPositions`) в порте в списки провинции не переходят
    (это делает кадр провинции оригинала — бой); тест сверки С12–С14 переносит их сам (scenarios.md «Сверка порта», Д-Д-1).

#### 5. Расхождения документов с эталоном
С `4-balance/out/balance/missions.md` — scenarios.md «Расхождения с missions.md» п. 1–10 (М1 — срок от 1-го суточного шага;
окна активации М3, при входе, итога; Dragon0 гасится взятием 43; испанцы у входа останавливают время Realm; люди М3 — в день
брифинга; провал выходом показывает итог сразу; после итога партии — меню; окно в `Start` до расстановки; сдвиг предметов;
испанцы в 11 с начала партии). Порт сделан по эталону/коду, не по `missions.md`.

С [formulas.md](../../12-missions/out/formulas.md) этого этапа (исправлено в документе, пометка ✅ и ссылка на сценарий):
- §5 «после конца игры в меню не выходит, партия замерзает на Realm» — **опровергнуто** (С16, С17): Ok → меню. Порт — по эталону.
- §7.1 таймер Realm после `MissionInfo_Show` «вероятно, стоит до снятия паузы ❓» — эталон: время идёт после Ok (С2, С3).
- §7.1 М5: e0 «не разобран», f0 `t1+vlb` — по кадрам e0 = `n1+v1b`, f0 = `t1+sl2b` (С13, С7).
- §2.8 предметы-половины М8 — координаты кода; эталон кладёт со сдвигом (−2,−2) (С14) — в порте не повторено (§3 выше).
- §1.4 задержка развязки 📖 → ✅ (26 кадров, С12–С15).

#### 6. Особые события, названные человеком (критерий 10)
**Не названы** — запись менеджера спринта во «Входящих» `STAGE.md` этапа 12, п. 5 («особых событий человек не называл —
записать „не названы“»). Искать нечего; всё, что есть в коде обработчика миссий сверх `missions.md` (окно активации М3,
окна при входе и итога, гашение Dragon0 взятием 43, остановка времени испанцами у входа), — в formulas.md и scenarios.md.

#### 7. ❓ в коде
<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/app/missions/windows.ts` — `//     модальное (+0x6e) — провинция под ним стоит ❓ (у окна свой цикл не разобран; как у cVOBattleStat — стоит).`
- `port/src/app/missions/windows.ts` — `//     таймер запирает, а отпирает ли — по коду ❓ (formulas.md §7.1) — порт не запирает (окно и так останавливает кадры).`
- `port/src/missions/body.ts` — `// провинции (World.terrain); нет карты — сырая точка файла. Пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/missions/body.ts` — `*  поиском FUN_08151160 (его расстановка при входе людей с местом не двигает) ❓. Нет карты — сама точка. */`
- `port/src/missions/body.ts` — `*  bonus HP/ATT = HERO10_MOD + AN_HP/AN_ATT ✅ (этап 41, b-m2). Без модуля боя (провинция закрыта/заглушка) — ненадетым ❓. */`
- `port/src/missions/body.ts` — `/** prov vslot +0xd8: предмет на землю у точки карты — cMitemObj (каста 5, племя 9) с предметом ❓ (как выпадение`
- `port/src/missions/daily.ts` — `*  70 % полной цены +0x15c) — полной цены в .tsg нет, needLeft не трогается ❓; люди внутри выходят); пещера (флаг 2)`
- `port/src/missions/daily.ts` — `if (!isOpen(s, PROV.dragon)) { // закрытая провинция: призраки без ссылок исчезают (Man_Vaporize) ❓ когда`
- `port/src/missions/descr/m02.ts` — `const JAGUAR_LAIR = 8; // число: байт 0x865a768 = таблица[8] (Jaguar Lair ❓)`
- `port/src/missions/descr/m02.ts` — `// Man_Die + Man_Vaporize: живые одиночки касты 2 (ягуары ❓) племён 0…10, кроме 9 (списки одиночек +0x40bb0)`
- `port/src/missions/descr/m04.ts` — `*  пустеет (люди — в точку входа) ❓. Возврат — число людей. */`
- `port/src/missions/descr/m07.ts` — `const ARMOURY = 6; // число: байт 0x865a766 = таблица[6] (Armoury ❓)`
- `port/src/missions/descr/m08.ts` — `*  людей в здании (Man.building) ❓ (у оригинала — в момент входа). */`
- `port/src/missions/descr/m09.ts` — `// в порте (бой этапа 8 их не держит) ❓: событие`
- `port/src/missions/descr/m10.ts` — `// переносит в 38 ❓ (как автовход М3 ✅ С2)`
- `port/src/missions/descr/m10.ts` — `setFlag(c.m, COMPLETE, RESULT.fail); // Finish не выполнится — текста нет ❓`
- `port/src/missions/descr/m11.ts` — `*  людям на карте по клеткам, tests/verify-41g-fog.test.ts; это не туман: до этапа 41 порт считал его «тайл открыт игроку» ❓ и`
- `port/src/missions/descr/m11.ts` — `*  порт брал «±1 по x и y» ❓ — с (x±1, y∓1) не тех и без (x, y±2)); центр тайла (x, y) — (3x + (~y & 1), 3y) 📖. */`
- `port/src/missions/events.ts` — `*  data/mission/text/english/…), фон и накладка — data/mission/<имя>.raw ('' — не найдено ❓). mission 0 — не миссия`
- `port/src/missions/events.ts` — `*  в порте; событие для модуля боя/вида ❓. */`
- `port/src/missions/events.ts` — `*  в порте нет ❓ (assumptions.md, «Не реализовано»). */`
- `port/src/missions/handler.ts` — `// stages/12-missions/out/formulas.md §1 (поля, номера), §3 (раскладка .tsg). Пометки: ✅ эталон / 📖 код / ❓ догадка.`
- `port/src/missions/mancfg.ts` — `/** Путь файла миссии N (sprintf «misi%03d.man» ❓ формат — по именам файлов игры). */`
- `port/src/missions/people.ts` — `const DOING_DYING = 2, DOING_GHOST = 10; // число: значения doing +0x11c (2 — умирает ❓, 10 — призрак)`
- `port/src/missions/windows.ts` — `// Имена — файлы data/mission/<имя>.raw. Ветки *_e1/*_f1 у М1, М2, М7 — тем же вызовом, что e0/f0 ❓. Текст —`
- `port/src/view/missions/info.ts` — `/** Путь картинки по имени из события ('' — нет картинки ❓: не разобрано в коде). */`
- `port/src/view/missions/info.ts` — `/** Кадр окна миссии (cVOMissionInfo::vslot1). Нет картинки ('') — чёрный фон / без накладки ❓. */`
- `port/src/view/missions/info.ts` — `fill(f, 0); // нет фона — чёрный экран ❓`
<!-- ❓ в коде: конец -->

<a id="этап-13-playthrough"></a>

## Этап 13-playthrough

Источник: [`stages/13-playthrough/out/assumptions.md`](../../../stages/13-playthrough/out/assumptions.md).

### Этап 13 — допущения (что взято без сверки с эталоном или с пометкой ❓)

Пусто здесь — значит ничего не выдумано. Блок «❓ в коде» в конце пересоздаёт `npm run gen:assumptions`. Сводный список
допущений всех этапов — [`assumptions-all.md`](../../13-playthrough/out/assumptions-all.md).

#### Партия
Первоисточник — [`scenarios.md`](../../13-playthrough/out/scenarios.md) (что сверено, чем, результат); здесь — что в партии подстроено или не сверено.

**Подмостки эталона** (записаны в `meta.json` → `edited` и событиях `console` записей `work/13-playthrough/play/`)
| что | как | почему |
|---|---|---|
| Темп Realm 200 мс/сутки (c1) | правка `.tsg` (только скорость); в порте (`play-chain`) — тот же `msPerDay` из `c1/before.tsg` после Load c0 порта | ускорить съёмку 49 суток похода; на логику не влияет 📖 (трасса c1 цепочки = эталону каждые сутки) |
| Армия Axocopan в 32 = 6 (c2) | правка `.tsg` (`cAIProvince` 32); порт делает ту же правку (`play-chain`, `c2-battle`) | иначе 91 воин против 45 — поражение, а нужен бой со сменой владельца к игроку |
| Жрец Солнца и мана 100 (c3) | консоль эталона `man sunpriest 0 1`, `mannaking 100`; в порте (`play-chain`) жрец **перенесён из `prespell.tsg` эталона** (тот же человек, номер), мана — присваиванием 100 | у игрока в начале нет пирамиды и жрецов; консоли у порта нет |
| Годы (c6) | консоль Realm `date`; в порте — **сменой `realm.day`** на день вехи | ✅ эталон: веха сразу после `date` отличается от прежней только датой (`c6-years`) |

**Что сверяется**
| что | как | почему / не сверено |
|---|---|---|
| Вехи после c0 | по `control()` (`port/tests/playthrough/lib/control.ts`): дата, владельцы, казна/мана/отношения 8 племён, ИИ (шаг, рост, армии своих провинций), отряды Realm, миссии и таймеры; по провинциям игрока — живые люди по кастам, число записей, номера живых, постройки, запасы, квоты и школы, дни эмуляции/еды/родов | **не сравниваются**: порядок людей в списках, опыт, HP, позиции и занятия людей, провинции ИИ подробно (только армии) — «шум» кадров провинции; c0 сверен целиком сохранением |
| Трасса по суткам | ГСЧ, владельцы, казна/отношения/давность, мана, ИИ всех племён (в git — сжато: хеш ИИ и отношений) | 📖 сжатие — `lib/play.ts` `compact()` |
| Бой c2 | только **исход** (сдача, победа, владелец 32) и **длительность ±10 %** (порт 1451 кадр, эталон 1394) | кадр в кадр не сверяется: ГСЧ входа эталона ~65 600 вызовов на подготовку карты (Д-В2-3 этапа 11), повышение Comm1 перенумеровывает бойцов (Д-В2-4); состав победителей другой |

**Расхождения первого захода (Р-1…Р-4) после этапа 20** — по факту тестов; подробно — [`scenarios.md`](../../13-playthrough/out/scenarios.md),
«Расхождения», и [`stages/20-fixes/out/fixes.md`](../../13-playthrough/../20-fixes/out/fixes.md)
| № | что | сейчас |
|---|---|---|
| Р-1 | лагерь (Tent, клавиша L) | закрыто этапом 20: c0 = c0.tsg без фильтра; партия целиком (`play-chain`) начинается с c0 порта |
| Р-2 | мана Звёзд после `date` | закрыто этапом 20: = эталону на 4 вехах c6 и каждые сутки трассы |
| Р-3 | ГСЧ суток 518786 | не расхождение порта ✅ (строка трассы эталона снята посреди прохода; событие `message` тех же суток = порт); что задерживает кадр после окна «Starving» — по коду не разобрано ❓ (этап 20), на числа не влияет |
| Р-4 | «призраки» после боя | механизм ссылок сделан этапом 20 (ссылки ведут только поля боя ❓ — узлы ИИ боя ссылок не держат, этап 20); остались следствия боя c2: записи 32 (won 27 / 38, won2 25 / 33), номера людей 32 и новорождённых 25 |

**Партия целиком своим состоянием (`play-chain`): оставшиеся расхождения вех** — узкий список `KNOWN` (каждое правило
обязано сработать): состав 32 после боя (+1 воин, −1 раб, живых поровну — проверяется), число записей 32 (призраки), номера
людей 32 и 25, еда 32 ±1. Кроме боя c2, на номера влияет **порядок членов отряда после лагеря c0** — у порта люди входят в
палатку в своём порядке (поля `.tsg` вне `control()`, как и позиции людей 25 после 30 кадров порта против секунд эталона);
проверено: с членами отряда из c0.tsg цепочка даёт ровно прежние расхождения (2026-11-15). Жрец c3 по-прежнему переносится из
`prespell.tsg` эталона (у порта нет консоли).

**Найдено и не сверено с эталоном**
| что | как | почему |
|---|---|---|
| Падение боя `manToMapCell(−1, −1)` | человек «в покое» после «стоп» с целью-постройкой запрашивал путь к (−1, −1), такт провинции падал | найдено автопрогоном; **исправлено этапом 20** (`stages/20-fixes/out/fixes-a.md`, кр. 1); `soak-known.test.ts` перевёрнут (такт из состояния перед падением не бросает), `lib/soak-known.ts` пуст; часовые прогоны сидов 1–3 — 0 падений ([`soak.md`](../../13-playthrough/out/soak.md)) |
| Порт без действий игрока вымирает от голода | к 1420/14…18 запасы 25 кончаются, к 1421/13 провинция пуста → поражение | с эталоном напрямую не сверено ❓; в партии эталона 25 тоже потеряна голодом после 1421 (c6, «Halls of Freedom: Starving») |
| Нереализованные формулы | Spears of Lightning (I18 этапа 8), цикл оружейной Wonderbow (E10 этапа 7) | ❓ не разобраны этапом 4 — см. «Формулы без кода порта» ниже |
| Ссылки «формула → тест» | 29 ссылок (таблица этапа 9 и одна — этапа 17) указывают не на тот файл (тест есть в другом) | неточность таблиц этапов, не отсутствие теста (`formulas-all.test.ts`) |

#### Что нужно для полного `npm run check`
| что | как | почему |
|---|---|---|
| Общий `work/` (`~/workspace/theocracy/work/`, или `THEO_WORK`) | записи партии `work/13-playthrough/play/` (манифест [`manifest-play.sha256`](../../13-playthrough/out/manifest-play.sha256)), дамп падения `work/13-playthrough/soak/crash1-13174.json.gz` ([`manifest-soak.sha256`](../../13-playthrough/out/manifest-soak.sha256)); пересоздать — [`scenarios.md`](../../13-playthrough/out/scenarios.md), «Как пересоздать», и `soak-dump.test.ts` | без `work/` куски c0…c6 и `play-chain` **пропускаются** (`describe.skipIf`), `soak-known.test.ts` **падает** с понятной ошибкой «Нет … work/» (`work/` читают и тесты других этапов — 63 файла вне `tests/playthrough`, `tests/full`), а покрытие модуля `tests/playthrough/lib` — **67,65 % строк < 90 %** (замер 2026-11-15, `THEO_WORK=/nonexistent`: `play.ts` 20,8 %, `control.ts` 6,4 %, `c0.ts` 24 %) — порог не проходит. С `work/` — см. итог `check` в журнале этапа. На чистой машине без `work/` полный `check` не зелёный — это свойство всего порта, не только этапа 13 |

#### Сохранение человека (критерий 8)
| что | как | почему |
|---|---|---|
| Загрузка сохранения человека из поздней игры и год хода против эталона | **нет, критерий не проверялся** | сохранений человека нет: `~/workspace/theocracy/work/0-oracle/human/` пуст (2026-11-15) |

#### Автопрогон (критерий 9)
| что | как в порте | почему / чем проверить |
|---|---|---|
| «Час игры на обычной скорости» | 43 200 тактов по 83 333 мкс (кадр провинции, 12 в секунду) = час настоящего времени; скорость Realm выбирает сам прогон (шкала 1…10 в 4 случаях из 5, иначе до 100; клавиши b/n/m) | своё толкование критерия ❓: «обычная скорость» — настоящее время, а не шкала Realm |
| Допустимые команды | команды игрока над тем, что у него есть (свои провинция, постройка, люди, отряд), поля — в пределах интерфейса; клетка постройки — как водит игрок: до 40 попыток найти место, которое пропускает проверка места экономики | генератор — `port/tests/playthrough/lib/soak-gen.ts`; отказы исполнителя (серые кнопки, занятое место) считаются, не ошибка |
| Чем не покрыто в node | смена вида провинции (F1–F3), окна панелей и миссий, ввод мышью — это оболочка, не команды ядра | покрыто браузерным прогоном `tests/e2e/soak-game.spec.ts` (случайные клики и клавиши) |
| Сохранение → загрузка | байты `.tsg`: `saveGame → loadGame → saveGame` равны с учётом Д-1 (`loadNormalize`); после загрузки партия идёт из загруженного (ГСЧ с зерна 0x2a, время заперто) — как Load у игрока | живое состояние модулей вне `.tsg` (`Realm.combat`, `Province.combat`, `Man.combat`, экономика `work`) при загрузке теряется — так и у оригинала 📖 |
| Игрок без провинций | 3 600 тактов (5 минут игры) без своих провинций (только отряды Realm) — прогон начинает новую партию («сдался») | своё правило прогона, чтобы час не уходил на бродящие отряды |
| Падения такта | прогон их переживает: партия — с последней хорошей точки (байты `.tsg` пакета); тесты роняет любое падение, кроме перечисленных в `lib/soak-known.ts` (**список пуст** после этапа 20) | бывшее падение боя — `tests/playthrough/soak-known.test.ts` (перевёрнут: такт не падает) |

#### Состояния лаборатории (критерий 4)
| что | как | почему |
|---|---|---|
| Сборка состояний без карт провинций | проверка места постройки, расстановка людей без места и бой в провинции при сборке не идут ❓ | мир каталога лаборатории (`src/lab/build-env.ts`) карт не грузит; клетки построек `pt-built` проверены по карте 25 тестом (`tests/playthrough-lab.test.ts`); бой — в лаборатории адресом с `t=…` (у сессии лаборатории карты есть) |
| `pt-emulated`, `pt-escape`: вход в 31 при сборке | люди отряда остаются в точке входа (расстановки нет без карты), автобой / бегство считаются по людям и армии ❓ | автобой (`Province_EmulatedBattle`) карты не требует 📖 |
| `pt-famine`: голод через ~1,5 года без действий игрока | порт: к 1420/14…18 запасы 25 кончаются, люди мрут (`starved`), к 1421/13 провинция пуста → нейтралам → поражение (то же с наместником) ❓ | длинная партия без действий с эталоном не сверялась; проверить консолью `date` эталона (2 года) — передано менеджеру |
| Мир состояний `pt-*` | `readSave(saveGame(…))` в конце сборки — без живого состояния модулей | так состояние проходит проверку каталога «saveGame → loadGame без потерь» |

#### Формулы без кода порта (критерий 1)
Сводная проверка `port/tests/playthrough/formulas-all.test.ts`: 437 строк таблиц этапов 5, 7–12, 17; с кодом и тестом — 414;
без кода — 23, у каждой причина в таблице этапа (печатаются тестом). Из них без переноса в другой этап и с ❓:
| строка | что | причина |
|---|---|---|
| 8-combat I18 | Spears of Lightning: молния `cLightningUFO` в клетке цели при попадании | не реализовано, `cLightningUFO` не разобран ❓ (урон удара не меняет) |
| 7-economy E10 | Wonderbow: 5 рабов + 50 дерева за 480 ч | механику цикла этап 4 не разобрал ❓ |
| 5-core | бюджет 21 мс на проход провинций; таймер мыши 33 мс | не переносится: недетерминировано / не логика игры |
| 10-realm A9 | вариант B автобоя (`BattleEmulation`) | вне Prophecy |
Остальные — «вне» с этапом-исполнителем (панели — 14/16, магия — 9, караваны — 10, ИИ — 11) или «нет в коде оригинала» (старения
нет, урона по зданиям нет, курса обмена нет, `vslot25/26`). Ссылок на тест «в другом файле» (тест есть, но не в названном файле
таблицы или имя it.each записано значениями) — 29, все в таблице этапа 9 и одна у этапа 17 — неточность таблиц, не отсутствие теста.

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/states/built/playthrough.ts` — `// (проверка места постройки, расстановка людей без места, бой в провинции), при сборке пропускаются ❓ — клетки построек`
- `port/states/built/playthrough.ts` — `const FAR = 39; // число: провинция 39 — Axocopan, дальше 31 (дорога через 31) ❓ путь`
- `port/states/built/playthrough.ts` — `famine: 600,  // число: суток до голода без действий игрока (1420/18 — наблюдение прогона порта ❓, с эталоном не сверено)`
- `port/states/built/playthrough.ts` — `'места при сборке пропущена ❓, без карты), assignWorkers — по 8 рабов, сутки до готовности лесопилки; школа и склад ' +`
- `port/states/built/playthrough.ts` — `'партия без действий не сверялась ❓ (assumptions.md этапа 13).',`
<!-- ❓ в коде: конец -->

<a id="этап-14-panels"></a>

## Этап 14-panels

Источник: [`stages/14-panels/out/assumptions.md`](../../../stages/14-panels/out/assumptions.md).

### Этап 14 — допущения: всё с ❓ и всё, что не сверено с эталоном

Пометки: ✅ сверено с эталоном / 📖 только по коду / ❓ предположение. Кадры и остатки — [scenarios.md](../../14-panels/out/scenarios.md);
перечень панелей, команд и мест — [panels.md](../../14-panels/out/panels.md). В конце — строки кода с ❓ (генерируется `npm run gen:assumptions`;
отстал от кода — падает `tests/assumptions.test.ts` в `npm run check`).

#### Главное
- **Панели не исполняют действий.** Кнопка шлёт команду-заготовку ядра (28 команд, [panels.md](../../14-panels/out/panels.md) §3); имена и поля
  ❓ — уточнят исполнители (этапы 7–10). Без исполнителя — `unhandled`, партия не меняется ✅ тестами.
- **Числа правил не считаются**: 14 групп мест расчётных чисел ([panels.md](../../14-panels/out/panels.md) §4) пусты; на кадрах эталона под
  ними маски ровно на поле числа. Province Info показывает состояние как есть — догон провинции при открытии (Emulate,
  EatHealBirth, UpdateBirthRate, Governor_Run) — команда `openProvinceInfo` этапу 7.
- **Сверено кадрами** 100 % вне масок: все панели и окна, кроме перечисленных ниже как «не сверено»; объяснённые остатки —
  стройка 155 / 158 пикс. (люди выходят из постройки в первую секунду — правила этапов 7–8) и пробы группы 3 / 15 пикс.
  (знаменатель полосы HP ❓).
- **Не сверено с эталоном (только по коду 📖)**: Tharm1/Tharm2 торговли (нужен свой отряд с ламами — в сохранениях каталога
  его нет), подпанель пирамиды и особые постройки Scroll/Monsta/Tent/Oracle/Ring/Vampire (консолью не ставятся на открытом
  месте), указатели spellcast и patrol, панель верховного жреца (кнопки 5–6), груз ламы ≠ 0, нажатый строй ≠ 0, Settings
  закрытие клавишами, кнопки действий Diplomacy при союзе/договоре (в сохранениях — только нейтралитет и война), окно
  выхода с серой Emulate.
- **Одно состояние вместо двух** (критерий 10): указатели no / attack / lens (`cursors-new`; спрайт и точка привязки от
  состояния не зависят 📖), выход из главного меню (меню одно).
- **Модальность**: пока окно открыто, ввод получает только оно ❓ (в оригинале Settings и Storage не модальны).
- **Настройки** пишет приложение, а не команда ядра (настройки — не правила игры, Д-20) ❓ решение.

#### Не сделано
Сверено с кодом на день куска Г (`port/src/view/panels`, `port/src/app/panels`).

| Что | Где в оригинале | Почему | Кому / критерий |
|---|---|---|---|
| Подпанели cVOBldScroll, cVOBldMonsta, cVOBldMen (Tent), cVOBldSacrifice — у особых построек рисуются только кнопки базы cVOBldSuper (`bld-other.ts`: `default: return []`) | FUN_080f9120 | нет сохранения с такими постройками (консоль ставит их только на травяной равнине), кода вида не разбирали | предложенный этап: кадры + подпанели (критерии 7, 10) |
| Подпанель пирамиды: кнопки Ceremony/Sacrifice, cVOAdjustableNumber, число рабов — поля `todo:`; кадров нет | cVOBldPyramid 0x80efe60 | то же | то же |
| Панель людей постройки cVOBldMen (кнопки emp / 0xea — ui `bld-men`, ничего не открывают) | FUN_080f6200 | не разобрана | то же |
| Caravan Command Panel (cUnitCMDReq: щелчок по провинции при выделенном отряде), список отрядов в точке (cUnitReq), выделение нескольких отрядов (Shift) | FUN_081ab710 | нужен свой отряд с ламами в эталоне; Tharm2 в порте открывается только адресом лаборатории / тестом | предложенный этап: торговля (кадры Tharm1/2, критерии 8, 10) + этап 10 |
| Кадры Tharm1 / Tharm2 и числа c2NumberVO (TradeTharm1Sum1/2, TradeTharm2Sum1 — не рисуются) | FUN_080b8150, FUN_081d4510 | то же | то же |
| Ответ ИИ на предложение Diplomacy (accept/reject, окно cDipTextBox) | cEmpireAI::AcceptPeace / AcceptAlliance | нужен результат исполнителя (событие) | этапы 10–11 |
| Замок работы (+0x11) окна работ наместника — только рисуется; ввод ползунков (нажатие и ведение бегунка → `jobSlider`, cJobHandler::SetJobKeepSum) сделан этапом 15 (`app/panels/input.ts` `jobSliderInput`, `info-windows.ts` `jobKnobAt` / `jobSliderPercent`) | FUN_080b9020 | вид и ввод замка не разобраны; экономика замок не исполняет | этап 16 |
| Окно подтверждения «понизить» (BLDTEXT_DemoteConfirm) — `menOrder demote` шлётся сразу | cConfirmVO | не сделано (окно сноса — сделано куском А6, тот же механизм `WindowsState.confirm`) | этап 14 / 7 |
| patrol — режим мыши (mouseState = 1): кнопка шлёт ui `man-patrol`, режима нет | cVOCommandPanel::Notify | режимы мыши провинции — ввод этапа 8 | этап 8 |
| Кнопка Limit в Province Info **провинции** (в Realm — открывает Storage Limit) | provinfo_limit 0x801 | окно Realm в провинции не подключено | этап 14 |
| Settings из провинции (cVOProvince case 0xba) | FUN_08166950 | аргумент «запирать время» не разобран | этап 14 |
| Режим 3 Info Realm (выбран отряд, eUnitCMD); сообщение «No information available on this province» (полоса сообщений) | FUN_081a9500 | отряды Realm — этап 10; полоса сообщений не реализована | этап 10 / 6 |
| Флаг `menSliderGone` (ползунок блока значков при ≤ 3 кастах снимается историей интерфейса) — оболочка его не ставит | FUN_080cd200 | когда ставить — не разобрано ❓ | — |
| Выезд боковой панели (по 0xf пикс. за кадр) — сразу конечное место | FUN_080fd0e0 | — | — |
| Рамка VIEWBOX (mouseState 2…4), анимация cSprABitmap указателей (кадр 0) | cProvince::Paint, cSprABitmap | не разобрано | — |
| Подсказки нижней полосы, подсветка провинции под курсором в Realm | cBigMap FUN_081f9300 | вид этапа 6 (маски кадров) | этап 6 |
| Части hostilesPresent и «Emulate серая» про миссии | MissionList_AnyKeepsBattle | списка миссий провинции (+0x40aa4) в сохранении ядра нет | этап 12 |
| Своего вида лаборатории у окна подтверждения сноса нет (тот же cConfirmVO — вид `win-exit-menu`) | — | — | этап 14 |
| Звук окон (канал 15 при открытии и др.) | FUN_081a30b0 | звук — поздний этап | звук |

#### Сверено с эталоном ✅
- Сетка построек 3×7 и страница пирамид — 100 % (6 + 3 состояния).
- Пустая боковая панель = фон fopanel2.raw — 3 состояния, 100 %.
- **Один человек** cVOSelectedMan (имя, kker.raw, портрет фон+значок, 5 полос cVOManValue, повысить/понизить, командная
  панель) — кадры `man` и `side-after`, 3 состояния (разведчик, копейщик…), 100 %. Строки 0x85…0x88 mote.raw под
  прямоугольником cVOManInfo не видны (без отсечения — 608 пикс.).
- **Выделенная постройка (дворец)**: шапка, счётчики cVOLittleManCounter (видимость FUN_080c2ea0, числа: раб — рабы
  внутри, места — `PALACE_ROOM_FOR_PEOPLE` из selap), подпанель cVOBldPalace (Next …, Days left, cVOBldMIB, портрет
  обучаемой касты, радио spy/trader, Governor/Upgrade, dem.raw) — 3 состояния, 100 % вне маски числа дней.
- **Группа**: рамка kker2, блок значков каст cVOManBar (портреты cVOManPic, числа, «−», ползунок), кнопка GROUP (panels-new:
  один лидер — Spearman_Hero), подписи и полосы HP/ST/XP, cVOMotePanel, командная панель — 100 % у трёх состояний
  (s6-year — после А5: за краем блока ещё Spy и герой, два лидера — GROUP нет ✅ пробами a5-s6-year).
- **Кусок А5** (наборы a5-new, a5-s6-year — 100 %): GROUP/UNGROUP группы и одного, панель строя ведущего, заклинания
  жреца (нажата 0 у нового), предметы (mibor, Alfa без флага), погонщик cVOLamaDriverPanel (числа груза — 0 у новых; панель одиночной ламы cVOLamaPanel2 — только по коду 📖: кадра нет, код общий с погонщиком), пустые значки
  хвоста очереди, ползунок при 5 кастах (бегунок слева, без стрелок), окно работ наместника и кнопка наместника в
  Province Info; портрет касты снимает касту; рамка вокруг отряда выделяет только ведущего.
  Выделение для сверки — по кастам и числам с кадра (рамка в живом эталоне выделяет не тот набор, что у порта).
- **Province Info**: фон, заголовок, кнопки, полоса сообщений, список построек и **список людей** (места FUN_0807f4a0, кадры
  people.spn по vtable+0xac), числа cVONumberWindow, **полосы прокрутки** (cVOSlider + cVODragBox по cGD::Box/FrameAlpha,
  высота бегунка FUN_082cf1b0) и **окна** (здоровье, рождаемость — подпись, таблица работ Slaves/Workers/Capacity/Stored/
  Trash, обучение, еда — подпись и строки едоков, склады «Storage capacity» used / total) — 6 кадров, 100 % вне полей чисел
  правил этапа 7.
- **Realm** (кусок Б): Settings (3 состояния + смена значений, `.gamesettings` = эталону байт в байт), Storage Limit и курсор
  режима (3), Info — режим и курсор (3), Diplomacy — нейтралитет и война (2: список, выбор, SureBox, JewelBox, ответ),
  Transportation Panel Tharm0 (2); Diplomacy и Info запирают время и не отпирают.
- **Окна** (кусок В): cVOExit (3), cVOProvExit + cConfirmVO (2 + кнопка), cConfirmVO меню (1), cVOEditRow (24 кадра × 2),
  рамка выделения (2), указатели move (2), no / attack / lens (1).
- **Подпанели построек** (куски А4, А6): 10 классов по 2 состояния, окно сноса (2) — 100 % вне полей чисел правил, кроме
  стройки (остаток 155 / 158 объяснён).

#### Только по коду 📖
- Переходы боковой панели, горячие клавиши b / пробел / i, OK Province Info — Enter/Escape/i (кусок А).
- Таблица каст MAN_CLASSES (имя, портрет, боец, ведёт строй, понизить/повысить, кадр people.spn) — из vtable cMan_<Класс>
  генератором; проверены в кадрах только разведчик/копейщик/… трёх состояний.
- Таблица классов построек BLD_CLASSES (подпанель по слотам vtable cBld_<Тип>, ресурс, ключ мест) и .data: места значков
  MIB (DAT_084c9000), мастер по ресурсу (DAT_084c8f62), пределы полос CAP_* (0x84c861d).
- Счётчики шапки у прочих построек: мастер — `assignedMen[MASTER_BY_RESOURCE[ресурс]]` (стройка и не производящие —
  `assignedMen[8]`), перевозчики — назначенные рабы (+0xf0 = assignedMen[25]) минус рабы внутри (в декомпиляте счёт
  потерян — вычитаемое ❓), места — `<ТИП>_ROOM_FOR_PEOPLE` (у типа без ключа — счётчик не рисуется ❓).
- Province Info только по коду (в трёх состояниях нет наместника): кнопка наместника cVOGovernorEnabler (видна при
  Province_HasGovernor, нажата при governorOn), Slaves/Workers из полей работы cJob (+0x14/+0x18) при наместнике,
  обучение из eduQuota и доступность кнопок ± (наместник, governorOn, школа касты; при Bossbld.upgraded), красный шрифт
  складов при «полно», полоса еды по значению (цвета Paint), лама/ягуар в окне еды. Окно работ cVOJobWindow ✅ (А5, бегунки
  0 % и 100 %; промежуточное положение — по формуле FUN_08084180 📖); замок работы (+0x11, Job.flag) — вид не разобран ❓.
- Отказ GROUP по CanLead (LEADS) — только по коду (✅ — отказ по двум лидерам). Предел подчинённых (LAMADRIVER_INFERIORS…) 📖.
- Доп. панели одного (А5) 📖: заклинания верховного жреца (кнопки 5–6), числа груза ламы ≠ 0, второй предмет с флагом / без,
  нажатый переключатель строя ≠ 0 (Man+0x1bc = unk1bc загрузчика), кнопки j/b — сверены только видом (0 у новых людей).
- Команды кнопок (заготовки, поля уточнят этапы 7–8): `setGovernor`, `trashResource`, `train` (± обучения), `menGroup`, `menOrder` (stop 0x14, holdpos 0x16, promote 0x23, demote 0x24 —
  коды трубы команд cProvince), `setEducation`, `buyGovernor`, `upgradePalace`, `assignMen`, `build`, `demolish`,
  `openProvinceInfo`/`closeProvinceInfo`.

#### Предположения ❓
##### Провинция (куски А–А6)
- **Имена и поля команд** — заготовки; patrol — режим мыши (mouseState = 1), порт только шлёт ui `man-patrol` (не исполняет).
  Понизить в оригинале сначала спрашивает подтверждение (cConfirmVO BLDTEXT_DemoteConfirm) — порт шлёт команду сразу.
- **Расчётные числа** — места без источника (values.ts): `bld.monthlyProduction`, `bld.inStores`, `bld.buildPercent`,
  `bld.finishIn` (Building_FinishInDays — стройка), `bld.need`, `bld.recipe.gold / jade / jewel` (JewelRecipe — ювелирная),
  `bld.storeMonthly.0…5` (Province_RatePerPeriod — склад), `bld.daysLeft` (School_DaysLeft — школы, пирамиды, HWeap, Animal; у эталона «----» — маска кадра), `province.jewels` (казна —
  доступность Governor/Upgrade; без источника кнопки доступны), `info.birthsPerYear` (Province.birthsPerYear
  пересчитывается Province_UpdateBirthRate при открытии), `info.monthly.0…6` (Province_RatePerPeriod), `info.food.people /
  lama / jaguar` (FoodWindow_RecalcBalance) — рисуются пустыми (маски ровно на поле числа). `info.health.*` — если источник
  есть, заменяет процент полосы здоровья; по умолчанию процент из состояния (Σ HP / Σ max) ✅. **Числа Province Info при
  открытии** в оригинале считаются после догона провинции (Emulate, EatHealBirth, UpdateBirthRate, Governor_Run) — порт
  показывает состояние как есть; догон — команда `openProvinceInfo` (этап 7).
- **Мигание полос** человека ниже CRITICAL_*_PERCENT (счётчик анимации DAT_085a3400) — порт рисует исходный цвет.
- **Группа s6-year** (кусок А5): остаток 0 — выделение эталона восстановлено пробами (5 каст; мечники 778/781/1621 — по
  длине полосы HP, единственный подходящий набор). Пробы only-comm / only-sword — остаток 3 / 15 (конец полосы HP, ни один
  набор целых HP не даёт все четыре длины) ❓.
- **Ползунок блока значков при ≤ 3 кастах** (А5): FUN_080cd200 помечает его к снятию, снимается позже — по кадрам: виден сразу
  после входа (men наборов panels-*), не виден после консоли или Province Info (кадры А5). Порт: `PanelUi.menSliderGone`
  (по умолчанию нет); оболочка его не ставит — когда именно ставить, не разобрано ❓.
- **Spell по умолчанию** (А5): Man.spellNo (+0x1b4) не в сохранении; у нового жреца — 0 ✅; после загрузки — 0 ❓.
- **Команды А5** (заготовки, имена ❓): `leaveSquad` (UNGROUP одного, труба 0x2c), `formation` (строй 0x2f, поворот 0x31/0x32),
  `cast` (выбор заклинания, труба 0x20 — команда ядра), `dropItem` (бросить предмет — в оригинале без трубы, FUN_080a83b0).
  Ползунок окна работ (cJobHandler::SetJobKeepSum) — ввод сделан этапом 15 (команда `jobSlider`); замок работы — нет (рисуется только) ❓.
- **Портрет касты** (А5): обычный щелчок снимает касту ✅; «оставить только касту» (параметр сообщения ≠ 1 — какой кнопкой
  мыши, не разобрано) — у порта нет ❓.
- **Синий средней строки полосы здоровья** (d0 0f ??) — по кадру (8…15 дают тот же пиксель).
- **Полоса еды** у эталона на 1 пикс. левее x + 2 (cGD::Frame не разобран) — поле маски расширено на 1 пикс. влево.
- **Предупреждение работы** (красные Slaves/Workers, cJob +0x1c) — не в сохранении, порт рисует чёрным.
- **Выделение кастой из блока значков** (портрет — оставить касту, «−» — убрать) меняет выделение оболочки сразу; в
  оригинале — сообщение 0x10 трубы провинции (исполняется в такте).
- **Подпанели классов постройки** (кусок А4, `province/bld-*.ts`): выбор — FUN_080f9120 по слотам vtable 📖; кнопки
  базы — по vslot6 каждой подпанели 📖 (tkhg — «внутри кто-то есть»: непустые слоты +0x94 = длина `workers` сохранения ❓
  пустых слотов в потоке нет; dem — не шахта, не особая +0xc8, нет чужих hostilesPresent). **dem** — окно cConfirmVO
  «BLDTEXT_DemConfirm» по центру (cVOBldPanel::Notify 0xc3; ✅ кадры dem-922 на 2 состояниях), Yes — команда `demolish`
  (в оригинале FUN_080fa880 + vtable+0xf8 + FUN_080f9120 — исполнит этап 7), No/Escape — закрыть; **tkhg** —
  команда-заготовка `leaveBuilding` (имя ❓; в оригинале труба 8 + 0x1b по каждому человеку, затем 3/0xf); **emp** (пирамида)
  и 0xea открывают панель людей cVOBldMen — не сделана ❓ (ui `bld-men`).
- **Кадры А4/А6** ([scenarios.md](../../14-panels/out/scenarios.md)): у казармы Barracka1 радио-кнопка обучаемой касты не нажата — FUN_080f9120
  жмёт кнопку из списка School3 (+0x3d54), а не своего (+0x3dd4) 📖✅; у стройки рабов внутри у эталона 4, у порта 8 —
  остаток 155/158 записан: число MIB — снимок +0x94 при выделении, эталон через 1/16/46 с после входа показывает 4 ✅,
  список меняют люди в первую секунду кадров провинции (правила 7–8; порт показывает файл сохранения); точка щелчка
  лодочной снята с кадра (ближний вид у края карты у эталона и порта разный ❓ — камера этапа 6); Pyramid, Scroll, Monsta,
  Tent, Oracle/Ring/Vampire без кадров.
- **Касты MIB** — +0xba из .data конструктора типа (`BLD_CLASSES.castes`; у Store/Hosp/особых не задано — «*»), стройка
  [строитель, —, раб], школы/казармы [—, —, раб], дворец — как раньше. «Всегда парой» (+0x71) у раба — FUN_081b7870:
  стройка, cProdBuilding/cMineBuilding (ресурс < 7), ювелирная 📖.
- **Стройка**: строки ресурсов — только если цена selap (`BLD_CLASSES.cost`, ключи из конструкторов типа) ≠ 0; число —
  needLeft (не больше цены); полоса cVOBldConstrLine: первые две картинки — копия, третья — AMask (конструктор частично
  выброшен декомпилятором ❓); линия доли — цвет 0xff → (ff, 00, 00) ❓ (кадра со стройкой, где доля ≠ 0, см. scenarios.md).
- **Ювелирная**: картинка рецепта hweap/w1…w4 выбирается по числам JewelRecipe (правило) — без источника не рисуется
  (маска); запас золота/нефрита провинции — `provinceStock` ядра (cProvince vslot68 resTotal) 📖.
- **Склад**: Σ запаса — по 7 ресурсам постройки (+0x1a…+0x32), «%d/%d» с местами +0xae (у стройки — Σ цены ❓, склад-стройка
  показывает cVOBldConstr, поэтому не встречается).
- **Hosp / Weap / HWeap / Animal** (кусок А6, из состояния по vslot2, ✅ кадры 100 % без масок `todo:`): полосы здоровья —
  Σ HP / Σ max HP (cur[0] / max[0]) живых людей племени игрока (HP > 0, действие ≠ 2 и ≠ 10) по кастам войска
  (FUN_080e3ab0 +0x348, 14 байт) и жителей (+0x358, 8 байт); циклы идут по 16 и 9 байт — байты +0x356, +0x357, +0x360
  конструктор не пишет ❓ (считаем, что ни с кем не совпадают; если там 0 — жрец касты 0 считался бы трижды); у Hosp
  SetValue раньше SetMax (значение прижимается к прошлому максимуму — порт берёт установившееся min(cur, max)); воины Weap
  — мечники/копейщики/лучники только подчинённые и одиночки (лидеры — нет), герои — все; HWeap — поля cArmouryBuilding
  (`armoury[0]` slavesUsed, `[1]` woodUsed) и рецепт из параметров (H_ARMOURER_WoodToCatapult / _SLAVE_IN_CATAPULT), число
  (0x6e, 0x164) — vslot62 «может работать» (0/1); Animal — число лам (каста 0x1c) внутри и у логова ягуаров (так в коде),
  рисуется под MIB (на кадрах не видно).
- **Сделаны частично** (поля `todo:…` — маски сверки): Pyramid — кнопки Ceremony/Sacrifice (доступность —
  Pyramid_CanCeremony и флаги племени), cVOAdjustableNumber. **Не сделаны**: cVOBldScroll, cVOBldMonsta, cVOBldMen (Tent),
  cVOBldSacrifice (панель жертвы пирамиды) — у особых построек рисуются только кнопки базы cVOBldSuper.
- **Выезд боковой панели** не рисуется; **Province Info открыт** — клавиши провинции молчат; **постановка постройки** —
  только в ближнем виде; щелчок по постройке — по непрозрачному пикселю (кусок А).

- ❓ **Точка щелчка лодочной (`CLICK_FIX`, `port/tests/lib/bld-sets.ts`)**: у постройки у верхнего края карты ближний вид эталона после подхода другой, чем у порта (прижатие камеры к краю карты — вид этапа 6); точка щелчка снята с кадра эталона, а не посчитана портом. Сама подпанель сверена 100 % (`scenarios.md` §2).

##### Realm (кусок Б)
- ❓ **Поля отряда Realm (`UNIT_FIELDS`, `port/states/built/realm-panels.ts`)**: состояние `built/realm-caravan` собирает свой отряд, копируя 14 полей отряда из `oracle/s3-built`; смысл части полей не разобран (модель ядра, этап 5 — генератор относит эту строку в `stages/5-core/out/assumptions.md`). В эталоне такое состояние не проверено: окно торговли сверено на отряде эталона, сделанном своим через консоль `tribe 5`.
###### Общее
- ❓ **Модальность.** Пока открыто окно Realm, ввод получает только верхнее окно; кнопки, клавиши, правый клик Realm молчат.
  В оригинале Diplomacy и диалоги модальны (+0x6e = 1 📖), а Settings и Storage — нет (кнопки Realm, вероятно, работают). Не снято.
- ❓ Подсветка кнопки в фокусе у **нажатой** кнопки — тоже Add (8, 8, 8) (по коду libmvos не разобрано); у отпущенной ✅.
- Подсказки нижней полосы (строка состояния: «Game Settings (O)», имя провинции под курсором) — не реализованы видом этапа 6;
  кадры сверяются без нижней полосы (24 пикс.).
- Подсветка провинции под курсором (cBigMap, FUN_081f9300 → prov+0x40aac) — вид Realm этапа 6 её не рисует; на кадрах режимов
  Info/Storage — маска 69×42 вокруг города под курсором (мигает: в части кадров её нет).
- 📖 Команды-заготовки (`setStoreLimit`, `diplomacyOffer`, поля `diplomacy.action`) — имена и поля ❓, уточнят этапы 7, 10, 11.

###### Settings
- ❓ Настройки пишет **приложение**, не команда ядра: это не правила игры (Д-20); `GameState.settings` сразу (громкости, флажки,
  скорости сообщений — как Notify 0x816a990), по OK — ещё `save.game.settings51` и файл `.gamesettings` в хранилище
  (FUN_0817b230); при загрузке слота и новой партии файл читается (FUN_0817b410). В оригинале файл пишется в домашний каталог.
  Предложение ядру (этап 5): команда `setSettings` в CoreCommands, если понадобится воспроизводимость в записи такта.
- ❓ Без `.gamesettings` окно показывает: громкости 0 (звуковой карты нет — как эталон, «FX: 0 Ambient: 0» ✅), scroll — `settings51`,
  сообщения — все «не меняется», кроме «Starving» (стоп) ✅ файл эталона, CD Tracks вкл ✅, Trap Mouse выкл.
- 📖 Trap Mouse нажат при открытии, только если мышь захвачена (VMouse +0x1c) — в Realm никогда ✅ (settings-reopen).
- ❓ Перетаскивание бегунка (cVODragBox) — обратная формула значения по доле 0..0xffff (📖), захват — за бегунок; клик по
  дорожке ничего не меняет ✅. Звуки ползунков и кнопок — нет (звук — поздний этап).
- ❓ Где читается скорость сообщения (+0x40 таблицы FUN_0806b1a0) — не разобрано (этапу писем/сообщений).
- 📖 Закрытие клавишами o / Escape / Return (Process 0x816a930) — как OK; кадр закрытия клавишей не снят.
- ❓ Окно из провинции (cVOProvince case 0xba → FUN_08166950) — не подключено (аргумент «запирать время» не разобран).

###### Storage Limit
- 📖 Cancel (0x125, 0x14a) — за краем окна (293 + 55 > 311): не рисуется и не нажимается; кадр окна без неё — 100 % ✅.
- ❓ «Stored» — Σ stock складов (тип Store1/2/3, Mstore — `isStore` ядра) готовых, `unkB9 = 0`; в оригинале — vslot 0xa8 ≠ 0
  (не разобран). ✅ числа на двух состояниях.
- ❓ Автоповтор ▲/▼ (vslot2 0x8080740) — раз в кадр оболочки, пока кнопка нажата (событие 0x40 — кадр экрана). Этап 38:
  общий М2 (`port/src/input/repeat.ts`), последовательность шагов ✅ эталон, первый шаг на 5-м кадре (было — на 6-м); частота
  кадра оболочки — ❓ (`stages/38-feedback-8/out/assumptions.md`).
- 📖 Escape и Return тоже записывают лимиты (Process 0x82d86a0).

###### Info
- ❓ Сообщение «No information available on this province» при клике по чужой — не выводится (полоса сообщений не реализована);
  ✅ окно не открывается, кадр = Realm.
- 📖→✅ timeLock при клике (и по чужой) без timeUnlock: Realm после Province Info стоит (кадры `dipwar-s3-built/after-info-0/3`).
- ❓ Режим 3 (eUnitCMD, выбран отряд: DAT_085bece0) после клика — не сделан (отряды Realm — этап 10).
- Догон провинции при открытии — команда `openProvinceInfo` (кусок А); что она делает при дне, равном последнему расчёту, — ❓.

###### Diplomacy
- 📖→✅ timeLock без timeUnlock (кадры `dip-s3-built/after-dip-0/3`: дата стоит, Pause нажата).
- ✅ Заголовок SureBox «SureBox» создан, но не вставлен — не виден (кадр dip-sure).
- ❓ Поле суммы JewelBox: cViewedSlider::Process 0x816fda0 зовётся на каждое событие ввода — в порте раз в кадр, пока ▲/▼ нажата;
  в эталоне три клика дали 81 (разгон за время удержания), в порте — по 1 за кадр нажатия. Кадр с суммой — маска поля.
- ❓ Ответ на предложения с суммой (accept/reject — решение ИИ) не показывается: нужен результат исполнителя (событие, этап 10/11).
  Ответ без согласия (Declare War, Break Alliance, Terminate Trade Treaty, Close Borders) — сразу, по отношению до действия ✅
  (Declare War, кадр dip-answer).
- 📖 Request Aid, Offer Trade Treaty, Close Borders — объекты есть, кнопки не вставляются (FUN_0815f450): в порте не видны.
- ❓ Надпись cTextButton у нажатой кнопки — сдвиг +0x118/+0x11c (аргумент конструктора не разобран) — не рисуется.
- ❓ Клавиша d при открытом диалоге ничего не делает (Process диалога не разобран).
- Находка эталона: консольная `tribe N` (N = 1…5) + Diplomacy → `Fatal: cTribe::IsKnown : It's me!!!` (аварийный выход);
  `tribe 6` (испанцы) → «GAME OVER» (у игрока нет провинций). Второе состояние Diplomacy снято действием в игре (Declare War).

###### Торговля (Transportation Panel)
- ✅ Tharm0 (отряд без лам): окно 100 % (кадры `dipwar-s3-built/unit-click2/3`, консолью `tribe 5`). Tharm1 (ламы) и Tharm2
  (торговля с провинцией через Caravan Command Panel) — 📖 только по коду, кадров нет (нужен свой отряд с ламами).
- 📖 Портреты и числа людей отряда (cClient), полоса здоровья при pct > 0, ширина бегунка при непустом отряде — не сверены.
- ❓ Прокрутка области людей (cVOSlider::Notify 0x2a) не разобрана — бегунок слева.
- ❓ Числа c2NumberVO (TradeTharm1Sum1/2, TradeTharm2Sum1: FUN_080b8150, FUN_081d4510) не разобраны — не рисуются.
- 📖 Tharm1::Process 0x82d67b0 переносит груз между отрядом и провинцией каждый такт — это симуляция; вид шлёт `caravanCargo`.
- ❓ Ящики Tharm1 недоступны при unit+0x10 = 0 (FUN_08080a50) — не сделано; «выбросить» в Tharm2 — та же `caravanDump` (в Notify Tharm2 нет обработки 0x6f+i).
- ❓ Имена полей отряда (fields[0] = subject +0x24, номер + 1 ✅ кадр; [1..3] счётчики лам/ягуаров/людей; [9] грузоподъёмность; [13] назначение) и команд `caravanCargo`, `caravanDump`, `caravanTrade` (последняя — деструктор Tharm2: флаги, cUCMDTrade ×2, cUnitCMDLast).
- ❓ Кнопки Tharm `trade-pinfo` (Province Info subject), `trade-pinfo2`, `trade-price1/2` (Storage Limit) — в порте ничего не открывают (окно торговли — верхнее; порядок окон под ним не сделан).
- ❓ Выделение отряда: один отряд (в оригинале — набор DAT_085becd8, Shift); клик мимо отряда при выделенном — снимает выделение
  (в оригинале — Caravan Command Panel cUnitCMDReq по провинции, FUN_081ab710) — **не сделано**; список отрядов в точке (cUnitReq) — не сделан.
- ❓ В Prophecy игрок — племя 0, своих отрядов в сохранениях каталога нет: в порте окно проверено состоянием `built/realm-caravan`
  и видом `realm-trade`; в новой партии своего отряда нет — e2e кладёт его в партию (как `built/realm-caravan`) и открывает окно двумя щелчками ❓ (не путь игрока).

##### Окна (кусок В)
###### Окна выхода
- ❓ **Главное меню, Yes.** В оригинале Yes cConfirmVO меню (сообщение 8) — выход из программы; страница браузера себя не
  закрывает — Yes закрывает окно, экран остаётся меню (решено без человека; этап 6 записал «Exit ничего не делает» — теперь окно
  открывается и закрывается как в оригинале ✅ кадр menu-exit).
- 📖 **Yes/Escape подтверждений провинции** — команды-заготовки `provinceEscape` / `provinceEmulate` (имена ❓); исполнит модуль боя
  (Province_EmulatedEscape 0x81eb0f0 / Province_EmulatedBattle 0x81eb450). Как провинция покидается после них — не снято
  (рецепт — notes/windows-exit.md п. 5); с заглушкой игрок остаётся в провинции.
- ❓ **hostilesPresent без миссий.** Части «провинция 0x2b с невыполненной миссией» и MissionList_AnyKeepsBattle не считаются:
  списка миссий провинции (+0x40aa4) в сохранении ядра нет (модуль миссий, этап 12). Люди: «список не пуст» (призраки
  считаются ❓ — FUN_08147e70 не разобран до конца).
- ❓ **Emulate серая**: только «Prophecy и люди племени 6» 📖; часть «не все миссии провинции выполнены» — модулю миссий.
  Кадра с серой Emulate нет (рецепт `man cortes 6 3` не снят); подсказка «You must complete the mission!» в нижней полосе не рисуется.
- 📖 `DAT_084c9125` (запрет Escape в провинции — флаг консоли/ввода) — не учтён (в порте консоли нет).
- ❓ Окно провинции модально: карта, клавиши и панели провинции под ним молчат; прокрутка у края (provTick) идёт.
- 📖 Звук канала 15 при открытии (FUN_081a30b0) — нет (звук — поздний этап).
- ❓ Фокус кнопок окон выхода — подсветка Add (8, 8, 8), как у cVOAButton окон Realm; на кадрах кнопки в фокусе не сняты.

###### Строка ввода cVOEditRow
- ✅ Рамка FrameAlpha: линии на 1 короче прямоугольника (углы — по кадрам), шрифт, сдвиг (1, 2), курсор 2×15 в (0, 1).
- ❓ **Яркость курсора**: общий счётчик libmvos +5 на каждую перерисовку строки; порт шагает раз в кадр оболочки (браузер —
  60 к/с; частота перерисовки окна в эталоне не измерена). Сверка кадров берёт яркость из кадра (значение проверяется: из ряда
  0…155).
- 📖 Прокрутка при длинном имени, клик мышью (ближайшая граница), Insert (замена), Delete, предел 40, Shift-знаки — по коду,
  кадров нет (рецепты — notes/windows-editrow.md).
- ❓ Escape в окне имени закрывает его (как Cancel) — так было у этапа 6; у Ok/Cancel оригинала горячих клавиш нет 📖, не снято.
- ❓ Лента слота под окном имени светлее (фокус кнопки списка застыл под модальным окном) на кадре этапа 6 save-name, но не на
  кадрах editrow-* (тот же клик) — зависит от того, успел ли кадр обработать кнопку; вид этапа 6 фокус списка не рисует (маска
  ленты в `saveload-view.test.ts`).

###### Рамка выделения и указатели
- ✅ Рамка: 2 пикс., SELECTBOX, |курсор − начало|, ближний и дальний вид, только пока кнопка нажата.
- 📖 Рамка VIEWBOX (mouseState 2…4) — не рисуется (что за прямоугольник — не разобрано).
- ❓ Указатель пересчитывается каждый кадр оболочки, в оригинале — на кадре провинции (раз в 83 мс).
- ✅ move (кадры нажатия 0…4), no, attack, lens — спрайты и точки привязки по кадрам. 📖 patrol (mouseState 1 — приказ «патруль»,
  в порте нет), spellcast — не сняты (вампир консолью не выделился); вторая картинка spellcast — сложением ❓; анимация
  cSprABitmap (patrol 5 кадров, spellcast 17) — кадр 0 ❓.
- 📖 «Может бить» — касты с переопределёнными cMan::vslot18/19 (FUN_081c20c0), проверено, что переопределения возвращают 1, у части
  классов. ❓ Тип цели заклинания жрецов JudasPriest1…5 (vslot32 по номеру заклинания) — 0, пока модуль магии не даст
  `spellTarget`; вампиры и ChPriest — 2 📖.
- ❓ Дальний вид: человек под курсором не ищется (попадание по людям в дальнем виде не разобрано) — сразу клетка.
- ❓ Окно поверх провинции ставит move (FUN_081e72f0) и держит его, пока открыто (FUN_081e76e0 под модальным окном — не проверено).

###### Торговля (второе состояние)
- ✅ Transportation Panel на oracle/s5-days@X — 100 %. Tharm1/2 (ламы) — не сняты (отряда с ламами нет в каталоге; рецепт дороже
  часа) → «Предложенные этапы».

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/app/panels/cursors.ts` — `*  (spellNo в сохранении ядра не разобран ❓ — 0, пока модуль магии не даст своё через spellTarget); прочие — 0. */`
- `port/src/app/panels/cursors.ts` — `if (kind === 'spellcast') { // cSprABitmapAdd: вторая картинка — сложением, тем же кадром +0x60 (пиксели сложения с кадром не сверены ❓)`
- `port/src/app/panels/input.ts` — `// обучения — это правила (этап 7), поэтому открытие и закрытие — команды-заготовки ядра (поля уточнит этап 7) ❓ имена.`
- `port/src/app/panels/input.ts` — `/** Клавиша i (FUN_081e2330 case 0x14 → FUN_0807b7e0). Province Info открыт — клавиши провинции молчат ❓. */`
- `port/src/app/panels/lab.ts` — `const MEN_DEFAULT = 12; // число: сколько своих выделять по умолчанию (вид лаборатории ❓)`
- `port/src/app/panels/realm-lab.ts` — `const t = { ...tradeUiOf(state, i, params ?? { CORNSTRENGTH: 1, MEATSTRENGTH: 1 }, o.dest ?? -1), ...o.tscroll }; // число: без параметров ❓`
- `port/src/app/panels/realm.ts` — `//                         Ok / p / Escape / Return — команда setStoreLimit и timeUnlock; Cancel недостижим (за краем окна ❓).`
- `port/src/app/panels/realm.ts` — `/** Параметры selap.txt (торговля: CORNSTRENGTH, MEATSTRENGTH — дни корма; Province Info — места в постройках); нет — 1 ❓ (лаборатория). */`
- `port/src/app/panels/realm.ts` — `/** Доступность кнопки Caravan Command Panel (условия исполнителя Realm — canOrder, FUN_081ab710); нет — все доступны ❓ (заглушка Realm). */`
- `port/src/app/panels/realm.ts` — `const NO_PARAMS = { CORNSTRENGTH: 1, MEATSTRENGTH: 1 }; // ❓ лаборатория без параметров`
- `port/src/app/panels/realm.ts` — `// режим 2: построитель FUN_0807b7e0 — timeLock до проверки владельца; чужая — «No information…» в полосу (❓ не рисуем)`
- `port/src/app/panels/windows.ts` — `/** Emulate выключена (cVOProvExit, Disable) 📖: Prophecy (scenarioId 0) и есть люди племени 6 (❓ смысл; миссии — ❓ см. выше). */`
- `port/src/view/panels/province/bld-common.ts` — `/** Прямоугольник объекта cVOGadgetNumber: (x, y), ширина значка + фона, высота — большая из двух ❓ (размер объекта`
- `port/src/view/panels/province/bld-common.ts` — `const area = help ? [helpArea(c => { const i = c.res.has(bg0) ? c.res.image(bg0) : { width: 0, height: 0 }; return { x, y, w: i.width, h: i.height }; }, help)] : []; // размер — фон портрета ❓`
- `port/src/view/panels/province/bld-constr.ts` — `if (h) out.push(helpArea(imgAt(RES_ICONS[k]!, ICON_X, ny), h[0]), helpArea(imgAt(CONSTR_LINE, LINE_X, ly), h[1])); // размер объектов — по картинкам ❓`
- `port/src/view/panels/province/bld-other.ts` — `// доступностью (пирамида) — поля «todo:…» (маски сверки, out/assumptions.md ❓). Расчётные числа правил — места 'bld.*' / 'info.*'.`
- `port/src/view/panels/province/bld-other.ts` — `// объекты: числа — gadgetObjRect, полосы cVOGadgetValueLine — фон kcs1.raw, значки больницы — картинка ❓ размер объекта.`
- `port/src/view/panels/province/bld-other.ts` — `*  байты +0x356, +0x357, +0x360 конструктор не пишет ❓ — считаем, что ни с кем не совпадают). */`
- `port/src/view/panels/province/bld-other.ts` — `if (bg) out.push(helpArea(imgRect(bg, 0x14, 0x149), 'HTLE_GT_Bld_AnimalPic')); // число: cVOManPic (0x14, 0x149) — размер фона ❓`
- `port/src/view/panels/province/bld-select.ts` — `//     без перестройки: что осталось с прошлого раза ❓ (порт — как после конструктора).`
- `port/src/view/panels/province/bld-work.ts` — `//     w2; ничего — w4) — от правила, без источника не рисуется ❓. База: tkhg, dem.`
- `port/src/view/panels/province/bld-work.ts` — `const cap = b.underConstruction ? 0 : b.capacity; // ❓ у стройки — Σ цены (нет в сохранении; склад-стройка показывает cVOBldConstr)`
- `port/src/view/panels/province/build.ts` — `const GRID_HELP_H = 0x170; // число: ❓ высота области «Buildings» (память эталона: 0x168 < h ≤ 0x174)`
- `port/src/view/panels/province/build.ts` — `*  оригинала — по кнопке; здесь — по ценам selap ❓ ✅ память эталона на 31 кнопке). */`
- `port/src/view/panels/province/build.ts` — `// ❓ — между 0x168 и 0x174 по памяти эталона (ниже — фон «NULL»)`
- `port/src/view/panels/province/building.ts` — `/** Готовность постройки, %: у готовой 100; у стройки — нужна цена (selap *_WOOD…) — место правил 'bld.buildPercent' ❓. */`
- `port/src/view/panels/province/building.ts` — `if (workersShown) counter(2, COUNTER_X[2], (b.assignedMen[SLAVE] ?? 0) - slaves); // число: перевозчики = назначенные рабы (+0xf0) − рабы внутри ❓ счёт по коду неполон`
- `port/src/view/panels/province/info-help.ts` — `// Фокус — самый глубокий объект под курсором; среди соседей — подключённый раньше (InfoHelpNode); ребёнок отсечён родителем ❓.`
- `port/src/view/panels/province/info-windows.ts` — `//     (small_red, cVONumberWindow +0x76) у Slaves/Workers — предупреждение работы cJob +0x1c (не в сохранении ❓ — чёрный).`
- `port/src/view/panels/province/info.ts` — `//   заголовок cVOHeader (0x62, 8): PutText small_black.mft — имя провинции (FUN_081d4ee0; строка provincename_<номер> ❓);`
- `port/src/view/panels/province/info.ts` — `//     prizebutton.raw / prizebuttondn.raw (0x1de, 2), provinfo_limit (окно Storage Limit — панели Realm, не здесь ❓);`
- `port/src/view/panels/province/info.ts` — `// Не сделано (❓, out/assumptions.md): здоровье (FUN_08086cc0), cVOJobWindow, cVOStatisticPanel, cVOEducation,`
- `port/src/view/panels/province/man-extra.ts` — `//     нового жреца — 0 ✅ кадр priest; после загрузки — 0 ❓ (память объекта не разобрана). Полоса маны cVOSelectedShortSumLine построена, но в дерево не`
- `port/src/view/panels/province/man-extra.ts` — `//     Paint 0x80d1e20 — без флага item+2 (MagicItem.flag ❓) Alfa, иначе copy; сообщения 0xeb / 0xec — бросить предмет.`
- `port/src/view/panels/province/man-extra.ts` — `// этап 24, кусок В2: +0x50 чисел груза — panel_lama_* (✅ память эталона a5 driver); прямоугольник — значок + фон × высота ❓`
- `port/src/view/panels/province/man.ts` — `//       кадр недетерминирован; порт рисует фазу 0 = исходный цвет ❓).`
- `port/src/view/panels/province/man.ts` — `//   cVOMagicItemPanel FUN_080d2430 (0x16, 0xcf): рамки mibor.raw появляются только с предметами (vslot2 0x80d2a20) ❓ не сделано.`
- `port/src/view/panels/province/man.ts` — `if (d.name === null && m.caste === MITEM && !m.mitem?.item) [name, icon] = MITEM_EMPTY; // с предметом — картинка предмета ❓`
- `port/src/view/panels/province/man.ts` — `*  без отсечения — 608 пикс.): дети cVObject отсекаются прямоугольниками соседей поверх ❓ (механизм отсечения не разобран). */`
- `port/src/view/panels/province/man.ts` — `// этап 24, кусок В2: портрет cVOManPicOb — manpanel_charinfo («%s - Click here…», имя vslot44); размер — фон портрета ❓`
- `port/src/view/panels/province/man.ts` — `// пишется — −1); значения — FUN_080c6080 (XP — опыт; HP, ST, ATT, DEF — текущее и Man.max ❓ какое из полей — +0x17d / +0x181)`
- `port/src/view/panels/province/man.ts` — `// подпись +0x74 — полная (manpanel_manvalue_*_full), ST — в сотых (FUN_080c6080: /100 ❓ по памяти эталона: 13000 → 130)`
- `port/src/view/panels/province/man.ts` — `out.push(...lamaElements(m)); // хвост списка детей cVOSelectedMan (+0x1c) ❓ порядок`
- `port/src/view/panels/province/men.ts` — `//     (FUN_081c3f70 / FUN_081c42a0), XP — Σ опыта / FUN_081c43b0 ❓ (знаменатель не разобран — берём n·1000, предел`
- `port/src/view/panels/province/men.ts` — `//     длиннее эталона — +0x70 в живом оригинале, видимо, пересчитан после загрузки ❓);`
- `port/src/view/panels/province/men.ts` — `const XP_MAX = 1000; // число: предел опыта Man.xp 0..1000 (stages/4-balance/out/structs.md) — знаменатель XP ❓`
- `port/src/view/panels/province/men.ts` — `/** Параметры полос (selap [OtherValues]); вид получает их через PanelCtx.values (имена 'param.*') ❓ — по умолчанию из selap. */`
- `port/src/view/panels/province/palace.ts` — `//   база FUN_080e3ab0: dem.raw (0x2f, 0x1f5) — если не шахта (+0x7c), не +0xc8 и не провинция +0xb4 ❓; tkhg.raw (7, 0x1f5)`
- `port/src/view/panels/province/palace.ts` — `//     — если внутри есть люди (vslot6: счётчик по +0x94) ❓ условие счёта не разобрано — берём «есть кто-то».`
- `port/src/view/panels/province/palace.ts` — `// Не сделано (❓): cVOAdjustableNumber (0x62, 0x1a0) и cVOGadgetValueLine (0x61, 0x172) создаются, но в дерево не входят.`
- `port/src/view/panels/province/palace.ts` — `out.push(helpArea(x => { const i = x.res.has(bg0) ? x.res.image(bg0) : { width: 0, height: 0 }; return { x: 0x14, y: 0x149, w: i.width, h: i.height }; }, 'HTLE_GT_Bld_SchoolManPic')); // число: (0x14, 0x149) — размер фона ❓`
- `port/src/view/panels/province/side.ts` — `// Выезд панели (FUN_080fd0e0 / FUN_080fcfd0, vslot2: по 0xf пикс. за кадр) порт не рисует — сразу конечное место ❓.`
- `port/src/view/panels/realm/common.ts` — `*  PutText в (+0x122, +0x126); у нажатой — ещё сдвиг +0x118/+0x11c (аргумент конструктора ❓ не разобран — не рисуем). */`
- `port/src/view/panels/realm/diplomacy.ts` — `// ядра 'diplomacy' / 'diplomacyOffer' (исполнит этап 10/11; ответ ИИ — окно cDipTextBox — по событию, ❓ не сделано).`
- `port/src/view/panels/realm/diplomacy.ts` — `*  Offer Alliance, Request Aid) — заготовка ❓ имя; 'diplomacy' ядра — без суммы (cDipSureBox). Исполнит этап 10/11. */`
- `port/src/view/panels/realm/diplomacy.ts` — `* Поле суммы cViewedSlider::Process 0x816fda0 — вызывается на каждое событие ввода, в порте — раз в кадр (❓), пока ▲/▼`
- `port/src/view/panels/realm/diplomacy.ts` — `*  У действий JewelBox ответ — accept/reject по решению ИИ (cEmpireAI) — в порте ждёт события исполнителя (❓ не сделано). */`
- `port/src/view/panels/realm/settings.ts` — `* Настройки без файла .gamesettings (FUN_0817b410 «Using Default» ❓): scroll — поле сохранения +0x51; громкости — умолчание`
- `port/src/view/panels/realm/storage.ts` — `/** Лимиты складов провинции (cPricesPanel Ok: prov+0x40f4c[i] = значение, i = 0..5) — заготовка ❓ имя; исполнит этап 7/10. */`
- `port/src/view/panels/realm/storage.ts` — `/** «Stored» строки i: FUN_081d45c0(prov, i, 1) — Σ stock складов (vslot 0xa8; Store1/2/3, Mstore ❓), готовых (+0xb8 = 0) и +0xb9 = 0.`
- `port/src/view/panels/realm/storage.ts` — `// Cancel (0x125, 0x14a) выходит за окно (293 + 55 > 311): отсечён окном ❓ — на кадре полоска 18 пикс. — резьба рамки (не рисуем)`
- `port/src/view/panels/realm/trade.ts` — `*  команды cUCMDTrade(subject), cUCMDTrade(destination), cUnitCMDLast) — заготовка ❓ имя; исполнит этап 10. */`
- `port/src/view/panels/realm/trade.ts` — `const ptr = (v: number) => v - 1; // указатель на провинцию в .tsg — номер + 1, 0 — нет ❓ (✅ кадр unit-click2: 1 → provincename_0)`
<!-- ❓ в коде: конец -->

<a id="этап-15-economy-panels"></a>

## Этап 15-economy-panels

Источник: [`stages/15-economy-panels/out/assumptions.md`](../../../stages/15-economy-panels/out/assumptions.md).

### Этап 15 — что взято без сверки с эталоном или осталось пустым

Пометки: ✅ эталон / 📖 код оригинала / ❓ предположение. Кусок А (связка `port/src/app/economy-panels.ts`,
адаптер `port/src/app/economy-values.ts`). Кусок Б (кадры против эталона, `out/scenarios.md`) сверил места чисел с кадрами — пометки ниже обновлены.

#### Места чисел (`PanelValueMap`)
| место | источник | пометка |
|---|---|---|
| `bld.monthlyProduction`, `bld.inStores`, `bld.buildPercent`, `bld.finishIn`, `info.birthsPerYear` | адаптер этапа 7 | ✅ кадры (Monthly 0/2/3/8/11, Finish in 99/137/140/464, полоса %, Births 0…13) |
| `bld.daysLeft` | `schoolDaysLeft` (школы, казармы, дворец, логова) | ✅ 79 (казарма с учеником), «----» без ученика; у оружейной (Wonderbow) — **пусто**: цикла нет в экономике (formulas.md E10 «вне»), у эталона «----» — остаток 24 пикс. ❓ |
| `bld.need`, `province.jewels` | адаптер этапа 7 | на панели построек как место не рисуются (Need — из состояния, вид этапа 14 ✅ 71, 257/37); казна — 📖 |
| `info.monthly.0…6`, `bld.storeMonthly.0…5` | `provinceRate(p, r, params, L)` — целая часть суммы дробных RatePerPeriod (FUN_081d6a10) | ✅ после правки экономики `f2b59e0` (e7-build t3 «7», e7-jewel «11», склад a4-s3 «3» — отсечение). Рецепт ювелирки в сумме — по `L.total` ❓ (vtable+0x118 провинции не разобран: total или в складах — на кадрах совпадает) |
| `bld.recipe.gold/.jade/.jewel` | `jewelRecipe` по запасам провинции (`Ledger.total`), как у `monthlyOf` | ✅ кадр econ-jewel-t2/bld-629 (2 + 2 → 6, картинка рецепта); источник запаса (total или склады) ❓ — на кадре оба по 50 |
| `info.food.people/.lama/.jaguar` | **пусто** | функции FoodWindow_RecalcBalance 0x808a560 в экономике нет (formulas.md F11 «вне») — не выдумываем |
| `info.health.villagers/.army` | без источника — панель берёт из состояния (как этап 14) | не экономика; источник не нужен |

#### Команды панелей → экономика
| команда панели | что делает связка | пометка |
|---|---|---|
| `build`, `demolish`, `buyGovernor`, `upgradePalace`, `train` | как есть (имена и поля совпадают) | — |
| `assignMen {caste, add}` | `assignWorkers`, count = назначено (`workersPanel`) ± 1 | ❓ стрелка оригинала (vslot60/61) — одного человека; кого берёт — как `assignWorkers` этапа 7 |
| `setEducation {caste}` | `educate`, count = прежний `school.educateCount` | ❓ радио счётчик не меняет |
| `setGovernor {on}` | `governor {on}` | — |
| `openProvinceInfo` | новая команда экономики `provinceInfo` (Emulate + EatHealBirth за сегодня) | 📖 FUN_0807b7e0; vtable+0x110 (после UpdateBirthRate) не повторён ❓. Кадрами (78 Info этапа 7) догон **не проверен**: на всех вехах провинция уже эмулирована за сегодня — догон пустой, числа совпали ✅ |
| `closeProvinceInfo` | **без исполнителя** (unhandled) | закрытие применяет Trash (FUN_080853f0 → vtable+0x128) — не разобрано |
| `trashResource` | **без исполнителя** | formulas.md P22: «Trash» не разобран |
| `setStoreLimit` | **без исполнителя** | поле `storageLimit` есть в сохранении; функции экономики нет (этап 7/10) |
| `leaveBuilding` (tkhg) | **без исполнителя** | в оригинале труба 8 + 0x1b по каждому человеку — команда людей не разобрана |
| `menOrder` promote/demote | **без исполнителя** | повышения/понижения в экономике нет |

На заглушке экономики (`economy=stub`) связка ничего не переводит, места пусты.

#### Ползунок работ наместника и e2e `/play.html` (кусок В)
| что | как сделано | пометка |
|---|---|---|
| ввод ползунка окна работ (Province Info) | `app/panels/input.ts` `jobSliderInput`; геометрия — `view/panels/province/info-windows.ts` (`jobKnobAt`, `jobKnobBound`, `jobSliderPercent`, `jobSliderWeight`) по cVOLittleDragBox::Process 0x8082b60, cVODragBox::Bound 0x82cf590 / GetXX 0x82cf720, cVOLittleSlider::Notify 0x80832a0, cVOJobWindow::Notify 0x8084370; вес считает экономика (`jobSlider` → SetJobKeepSum) | 📖; кадрами ввод не сверен |
| нажатие на бегунке шлёт `jobSlider` с текущим положением | в коде Process нажатие только берёт бегунок, положение шлёт первое движение (если проценты ≠ act); эталон e7-govslide этапа 7 (Э13) — две записи SetJobKeepSum (текущее, новое); порт шлёт текущее при нажатии всегда | ❓ при нажатии без движения оригинал, возможно, ничего не шлёт |
| act ползунка (+0x118) | порт держит последнее посланное значение; оригинал каждый кадр (0x40, FUN_08084180) ставит act и бегунок по состоянию — расходится, только если SetJobKeepSum урезал значение | ❓ |
| положение → проценты | x бегунка по весу (FUN_08084180) и обратно (GetXX) теряет до 2 % на усечениях — так и в оригинале | 📖 |
| замок работы (`Job.flag`, +0x11, FUN_080b9020; событие ползунка sInput 4/2 в cVOLittleSlider::vslot2 0x8083360) | **не сделан** — экономика его не исполняет, вид замка не разобран; этапу 16 (критерий 7) | — |
| догрузка картинок построек (`AppSession.provinceFiles`) | картинки построек и панелей грузились только при входе в провинцию — поставленная из сетки School1 не рисовалась и не выделялась; теперь при смене подписи построек (тип, стадия, улучшение) файлы догружаются асинхронно — постройка видна через кадр-другой после установки | своё (правка связки, не правило) |
| e2e: мастер | в новой партии мастеров нет (рабы, воины, шпионы): земледельца учит поставленная School1 (обучение по умолчанию — земледелец); мастер назначается на **готовую** Farm1 (мастер стройки — строитель — учится только в School3: 180 драгоценностей в провинции нет) | не обход: всё щелчками |
| e2e: «выработка идёт» | Farm1 (кукуруза): Monthly панели 0 → 8, Province Info Monthly кукурузы 0 → 8, Stored кукурузы **изменился** (убывает: 110 едоков съедают больше одной фермы). Растущий Stored дало бы дерево (Hut), но в видимой части карты место для лесопилки проверка места не пропускает | не обход |
| e2e: точки на карте | места School1 (235, 370) и Farm1 (635, 540) найдены перебором точек экрана в node (проверка места — `economy/place.ts`) и вписаны в тест | — |
| e2e: правка состояния | **нет**: казна новой партии (450) покрывает наместника (150), время — m / BackSpace в Realm; состояние и числа панелей только читаются (`window.theo`) | — |

#### Остатки кадров (критерий 3; подробно — `out/scenarios.md`)
| что | где | почему не сходится | пометка |
|---|---|---|---|
| «кто внутри» (n в n(m), счётчики шапки) | 9 кадров панелей построек с людьми | эталон при входе в провинцию выпускает носильщиков (Building_DispatchCarriers, 50 %), порт рисует файл; это люди, не экономика | ✅ видно на кадрах |
| Days left оружейной | bld-a4-*/bld-921 | цикл Wonderbow не в экономике (E10) | ❓ |
| полосы еды | все Info | `info.food.*` без источника (FoodWindow_RecalcBalance нет) — маска | ❓ |

<a id="этап-16-panels-rest"></a>

## Этап 16-panels-rest

Источник: [`stages/16-panels-rest/out/assumptions.md`](../../../stages/16-panels-rest/out/assumptions.md).

### Этап 16 — допущения и «не сделано»

Пометки: ✅ сверено с эталоном / 📖 только по коду / ❓ предположение или не сверено. Разделы по кускам; раздел куска А —
его исполнитель. Строки кода с ❓ — блок в конце (`npm run gen:assumptions`, сторож `tests/assumptions.test.ts`).

#### А. Особые постройки и пирамиды (критерий 3)

##### Сверено с эталоном ✅
- Пирамида: число рабов cVOAdjustableNumber (mker1 + «%d», конец строки в x + 0x1d; kk31 / kk32), Inc/Dec по стрелкам
  (+1 до назначенных рабов, −1 до 0); Ceremony серая — надпись темнеет вместе с кнопкой (DPal вычитается после надписи —
  поправлено в общем `view/panels/panel.ts`); полоса cVOGadgetValueLine (0x61, 0x168) не рисуется (в дерево не вставлена).
- cVOBldMen: фон, ряды, значки, числа (cVOGadgetNumber без фона: x + 3·ширина «0» − (ширина текста + 8)), epm, tkhg, emv, фокус.
- Палатка: cVOBldMen сразу, без emv; мест 500 — константа конструктора cBld_Tent (0x827af40), не selap.
- Scroll / Monsta: своих элементов нет (пустые — кадры `scroll`, `monsta` 100 %); cVOBldSacrifice у оригинала не показывается.
- Scroll / Monsta с человеком внутри (кнопка tkhg) — **составной** кадр эталона: `a-pyr/scroll|monsta` вне tkhg + `a-tent/tent-in`
  в прямоугольнике tkhg (40×29) — 100 % (тест «Scroll / Monsta с человеком внутри»). Настоящего кадра нет — у оригинала
  состояние не держится (ниже, 📖).
- Подсказки Ceremony: NoPriest (кадры), NoXP (живой сеанс), текст `HTLE_GT_Bld_Back` у emv.

##### Только по коду 📖 / не сверено ❓
- Подсказка `HTLE_GT_Bld_CeremonyB` (цена) — ✅ досъёмка В2: состояние «Ceremony доступна» (кадр этапа 9 `panel-before`, 100 %),
  текст `button.help` из того же состояния. `_NoJewel` (жрец с опытом, драгоценностей < 200) — кадра нет ❓ (по vslot6);
  NoXP — глазами, не попиксельно.
  Полосу подсказок провинции (cVOProvMsgBar) порт не рисует — подсказка доступна как `button.help` (вид её не выводит) ❓.
- Кнопка next (0xda) и страницы cVOBldMen — ✅ досъёмка В2 (набор v2-tent: 11 каст в палатке, страницы 0 → 9 → 0, 100 %).
- Повтор кнопок epm и стрелок при удержании (SetRepeatValues 5, 750, 40, 3000 мс) — у порта один щелчок = одна команда ❓.
- «Выгнать» (труба 8 + 0x1b + 3/0xf): порт шлёт только `manLeave` (флаг 1); выделения этого человека (труба 8) нет ❓.
  У эталона выгнанный раб теряет назначение (after.tsg: назначено 6 → 5), у порта (`combat/orders.ts`: после выхода —
  goToWork) возвращается на работу — расхождение модулей боя/экономики, их правка вне куска (во «Входящие» этапа 8) ❓.
- Предупреждение `warning_noslaveedu` (Inc при числе = назначенным рабам, у игрока) — нет ❓.
- Липкость cVOBldMen: у оригинала после палатки (FUN_080f9120 ставит cVOBldMen и дальше возвращается сразу) панель людей
  остаётся и у следующей выделенной постройки; у порта палатка показывает cVOBldMen сама, у других — только после emp ❓.
- **Scroll / Monsta: от чего зависит панель** (📖, подробно — `scenarios.md` § А): cVOBldScroll 0x80f4f80 / cVOBldMonsta
  0x80f4fd0 — vslot1/2 пустые, vslot6 = cVOBldSuper::vslot6 0x80e41e0: tkhg — непустые слоты +0x94; emp — только пирамида;
  dem — никогда (vslot48 +0xc8 = 1: 0x82e7bc0, 0x82940e0). Шапка готовой своей постройки одна (готовность 100 — vslot21 не
  переопределён; счётчиков нет — FUN_080c2ea0); стройка — другая панель (cVOBldConstr), цен Scroll / Monsta в selap нет.
  Различимых состояний два: пусто / люди внутри. Кадры `scroll-after`, `monsta-after` — та же панель (разница 0 пикс.).
- **Человек в готовой Scroll / Monsta не держится** (📖): cMan::Process 0x80a1838…0x80a1863 → FUN_081b4140(здание, человек)
  → у своей готовой постройки vslot11 (+0x34): cBld_Scroll 0x82e7b50, cBld_Monsta 0x82943f0 — 0 (у cBuilding 0x81be720 — 1)
  → FUN_080a8b60(человек, 1) — userCmd 5 «выйти». Вход (EnterBuilding cProvince::vslot35 0x81d2b70) пускает при свободном
  месте (мест по 1 — `MONSTA_ROOM_FOR_PEOPLE`, `SCROLLHOUSE_ROOM_FOR_PEOPLE`). Согласуется с эталоном ✅ (раб и мечник —
  s16v2-live, 5 мечников — s16a-explore4: подходят к своей Dragon Cave №777 и стоят, mode 6, status 13, `menInside` = 0), но
  сам момент входа-выхода кадром не пойман ❓; что правка сохранения (человек в +0x94) тоже не даст кадра — по коду ❓, не
  пробовал. Порт (бой, `combat/frame.ts`) человека не выгоняет — во «Входящие» этапа 8; состояние каталога
  `special-monsta-men` — только порта (сверено составным кадром).
- Знак верховного жреца `gl<сфера>.sp1` (палитра ❓) — не трогал (кусок В).
- **Остаток неназначенного жреца** (тест требует ровно эти числа): **50 пикс.** на 4 кадрах пирамиды (`pyr-in`, `pyr-in-hint`,
  `pyr-edu2`, `pyr-edu1` — MIB: «1» жрецов вместо «0») и **1979 пикс.** на 3 кадрах cVOBldMen (`men-open`, `men-back-hint`,
  `men-out1` — лишнее место жреца). В сохранении a-pyr лунный жрец №320 стоит в списке пирамиды (+0x94, building = 714), но
  не назначен; эталон при входе в провинцию его выпускает, порт рисует сохранение как есть. Причина — движение людей при входе
  (экономика / бой, этапы 7–8; то же, что «n(m)» этапа 15), по коду не разобрана ❓; тест доказывает только, что весь остаток —
  этот человек (без неназначенного в списке — 0 пикс.).

#### Б. Торговля целиком (критерий 4)

##### Сверено с эталоном ✅
- Список отрядов в точке cUnitReq (FUN_081aa540, Paint 0x82d9710): фон le3.raw по центру, строки (0x19, 0x14 + 0x1b·k) — кадр
  0 nepeseg.spn (палитра племени) со смещением кадра, значки отряда по кастам (nepesegp/h/l/s/t, FUN_0812bfd0 / FUN_0812bf60),
  «Caravan» в (0x30, 0x1a + 0x1b·k), вертикальный ползунок le3a/slitext при n ≤ 5 — 4 кадра (3 и 4 отряда).
- Выбор: левый клик по своим отрядам (FUN_081a8f60) — один: выделить (режим 3 «eUnitCMD»), выделенный — Transportation Panel;
  несколько — снять выделение, список (timeLock); строка: левая — выделить и закрыть, правая — Transportation Panel поверх списка.
- Caravan Command Panel cUnitCMDReq: место всегда (0xb4, 0x78) (FUN_081ae3e0), кнопки (0x1e + 0x36k, 0x1b), Cancel (0x6a, 0x55);
  серые — по условиям исполнителя Realm (canOrder этапа 10) — 4 кадра (T → 31, T → 19, W → 32, L → 31).
- Transportation Panel Tharm1: ящики груза, числа c2NumberVO Sum1 = занято/вместимость, Sum2 = запас/(запас + свободно)
  складов провинции (Process 0x82d67b0); Tharm2: Sum1, переключатели AMask, pinfo2, price — кадры 2 отрядов (L, T) и 2 целей (31, 19).
- Storage Limit из Tharm2 (0x2f5c / 0x2beb) — ребёнок окна торговли: MoveToCenter относительно окна → (317, 165); Province Info
  из Tharm (0x2bcc / 0x2bcd) — обычный FUN_0807b7e0 (весь экран) — кадры 25 и 19.
- Исполнители `caravanCargo` (±1 в пределах ящика, перенос отряд ↔ склады провинции отряда) и `caravanDump` — склад отряда после
  каждого нажатия (11 точек) и состояние в моменты 3 сохранений эталона = эталону.
- Окно приказа «exchange goods» → Tharm2 (отряд, провинция); Exit → caravanTrade; время: окно запирает, закрытие отпирает.

##### Только по коду 📖
- cTradeVOTharm2::Notify 0x82d6cd0 не обрабатывает 0x6f + i: «выбросить» в Tharm2 ничего не делает (в порте — кнопка без команды).
- FUN_0812cbb0 ставит предел склада отряда +0xc4 = вместимости +0x4e (исполнитель делает это перед пересчётом пределов).
- Отряд на дороге (+0x10 = 0): стрелки ящиков Tharm1 серые (FUN_08080a50), переноса нет (исполнитель отклоняет `caravanCargo`).
- cUnitReq: Escape (событие 8, код 1) закрывает; средняя кнопка и кнопки 3, 5 строк не трогают.
- Правый клик в режиме 3: FUN_081a9500(…, 0) — окно приказа (вход в свою провинцию — только в режиме 0), затем снять выделение, режим 0.

##### Не сделано / предположения ❓
- ~~**Автоповтор стрелок ящика Tharm1**~~ — **снято этапом 38** (строка 20): ящики груза разгоняются общим М2
  (`port/src/input/repeat.ts`, кадр оболочки ❓ — `stages/38-feedback-8/out/assumptions.md`), шаг кадра — `caravanCargo delta ±n`.
- **Ползунок cUnitReq при > 5 отрядах**: высота бегунка (h − 4)·5/n (FUN_082cf1b0) и место при прокрутке не сверены; прокрутка
  перетаскиванием бегунка (сообщение ползунка → +0x130) не сделана — `scroll` только в лаборатории.
- **Предупреждение cWarningMsg** вместо окна приказа, если у провинции +0x400fa ≠ 0 — флага нет в сохранении, не делается.
- **Заглушка Realm**: кнопки окна приказа все доступны (условия — у исполнителя), приказ — событие `unhandled`.
- **Лаборатория без параметров**: окна торговли и Province Info Realm без selap берут CORNSTRENGTH = MEATSTRENGTH = 1 и места
  построек 1 (`app/panels/realm.ts` NO_PARAMS, `realm-lab.ts`) ❓ — только вид лаборатории на заглушках; в игре — selap.
- **Карта Realm (вид этапов 6/10)**: выделенный отряд в оригинале рисуется с рамкой `data/8/select.raw`, свой отряд — со значками
  каст (nepeseg*.raw, FUN_0812cc80) — порт их на карте не рисует (сверяли только окна). Предложение — этапу вида Realm.
- **Подсказки наведения** (help-текст в нижней полосе) не рисуются — маска на кадрах Province Info.
- **e2e**: в новой партии лам нет (лагерь Caravan Camp и ламы у эталона — консолью), поэтому `tests/e2e/trade-realm.spec.ts`
  кладёт в партию отряд (торговец + 3 ламы) у города 25 и делает 31 своей, дальше — путь игрока мышью.
- **Состояния каталога** `built/trade-*` собраны командой `march` (25 → 25) и сутками в городе: `march` порта считает
  вместимость до добавления последнего человека/группы, сутки (RealmUnit_FeedDays — пересчёт) доводят её до суммы, как у
  эталона после лагеря (C0: L — 200 ✅) — **во «Входящие» этапа 10**.
- **Одиночная лама cVOLamaPanel2 и груз ламы ≠ 0** — кадры не сняты (нужна провинция с ламой у эталона и тот же вид
  провинции в порте) → кусок В.
- Имя subject у отряда в пути («on road», FUN_0812c490 = 0) — по коду; кадра отряда в пути нет.

#### В1. Хвосты ввода провинции (критерий 7, часть)

##### Сверено с эталоном ✅ (кадры `work/16-panels-rest/v1/`, `scenarios.md` § В1)
- **Замок работы** (cVOLittleSlider::vslot2 0x8083360 — нажатие правой в прямоугольнике ползунка; cVOJobWindow::Notify
  0x8084370, параметр 0xffff; FUN_080b9020 — Job.flag ^= 1): вид — бегунок Alfa (cVOLittleDragBox::Paint 0x8082d90, cGD +0x20),
  запертый не берётся (Process 0x8082b60); «осталась одна незапертая — запереть и её» и обратно. 7 кадров 100 %, Job.flag
  после сцены = сохранению эталона. Исполнитель `jobLock` — экономика (`economy/commands.ts`).
- **Окно «понизить»**: одного — `BLDTEXT_DemoteConfirm` (cVOSelectedMan::Notify 0x80c8c00), группы — `BLDTEXT_DemoteConfirm2`
  (cVOSelectedMen::Notify 0x80cfb10), cConfirmVO по центру; Yes — `menOrder demote` (труба 0x24), No — ничего. 2 окна 100 %.
- **Limit в Province Info провинции** (сообщение 0x801 → FUN_081ac4b0): Storage Limit по центру поверх Info; под окном фокус
  Info застыл на Limit (кнопка светлее) — 2 кадра 100 % (весь экран вне полей правил).
- **«Оставить только касту»**: отпускание правой на портрете (cVOManPic::Process 0x80d6910, sInput 4/3 → параметр 2;
  cVOManBar::Notify 0x80cc880 — снять все прочие касты) — кадр 100 %.
- **patrol**: кнопка → mouseState 1 (cVOCommandPanel::Notify 0x12); указатель patrol.spn; правая по карте — труба 0x18 и
  mouseState := 0 (после приказа указатель — обычный: кадр cur-patrol3 — no над непроходимой клеткой); левая — сброс.
- **Указатели, второе состояние**: no (cur-no2, cur-patrol3), attack (v1-cur/cur-attack2), lens (cur-lens2, cur-lens3),
  move2 (cur-after-patrol), окно выхода меню с фокусом на Yes (menu-exit-yes) и без (menu-exit-2) — 100 % (непрозрачные
  пиксели спрайта в точке мыши; no и attack — по одному кадру).
- **patrol и spellcast** (v1-new/cur-patrol, cur-patrol2; v1-hp/cur-hp-spell2 — верховный жрец, Moon3, тип цели 4): вывод
  порта с анимацией таймера (ниже) при 18…23 тиках — 0 пикс. на всех трёх снимках; без анимации (кадр 0) — остаток patrol 163
  из 625, spellcast 109 из 240; при номинальных 0,8 с (24 тика, кадр 4) — patrol 155 из 659, spellcast 241 из 379. Число тиков
  до снимка — допущение (ниже ❓).
- **Верховный жрец**: панель одного — 6 кнопок, имя/портрет верховного (2 кадра); знак на карте `gl<сфера>.sp1` — **своей
  палитрой** .sp1 (была палитра экрана — «шумный квадрат»): 870 из 1209 пикселей знака на кадре, остальные — под телом жреца и
  соседями; правка `view/province/people.ts` (вид этапов 6/9) и снимков `magic-lab`.
- **Груз ламы**: погонщик Σ (0 и ≠ 0), одна лама cVOLamaPanel2 с грузом; **строй ≠ 0** (переключатель 3gombb нажат: щелчком
  и из сохранения) — 100 %.
- **Ползунок блока значков**: группа после одиночки (≤ 3 касты) — ползунка нет (2 кадра).

##### Только по коду 📖 / не сверено ❓
- **Ползунок блока значков** (`app/panels/men-slider.ts`): правило по кадрам, а не по механизму — помеченный (FUN_080cd200,
  ≤ 3 касты) снимается при модальном окне (консоль, Province Info) и при новом подключении панели группы после панели одного;
  при входе помечен ❓ (иначе не объяснить «виден у первой группы после входа» этапа 14 и «снят после консоли»). RemoveTree
  libmvos найден (0x9cdd0, Begin/EndRefresh экрана), почему в провинции он не доходит до ползунка каждый кадр — не разобрано.
  Пять каст после консоли (кадры grp5, ms-d) попиксельно не сведены: двое из пятерых (раб, строитель) к концу прогона ушли в
  постройки и в сохранении под другими номерами — выделение не восстановить (ползунок на кадрах есть ✅ глазами).
- **Замок**: +0x94 / +0x98 окна конструктор не пишет — порт 9 («нет») ❓; прежнее +0x94 вне 0…8 — у оригинала мусор, порт
  ничего не отпирает ❓. Вид замков живёт в окне (при новом открытии Province Info — отперты, Job.flag — как был): так в коде.
- **Анимация cSprABitmap / cSprABitmapAdd** (patrol 5 кадров, spellcast и spellcast_add — 17) — правило по коду 📖
  (`scenarios.md` § В1): Process зовёт таймер cIntuition::TimerProc 0x8d640 (setitimer 0x21 мс), кадр +1 на каждый 6-й тик
  (общий счётчик класса), при смене указателя не сбрасывается; порт — `pointerAnimTick` (`app/panels/cursors.ts`) в
  `shellFrame`. ❓ **Сколько тиков до снимка эталона** — настоящее время, записью не задано: на снимках кадр 3 = 18…23 тика
  (0,59…0,79 с при `sleep 0.8`; номинал — 24 тика, кадр 4); проверка правила — круг из 5 кадров patrol между двумя снимками
  (≈ 1 с = 30 тиков) — тот же кадр 3 ✅. Пиксели второй картинки spellcast_add (сложение с фоном) не сверяются ❓.
- **cSprClick** (move, lens, стрелка меню) у порта идёт по кадру экрана (`cursorProcess`, этап 6), у оригинала — тем же
  таймером 0x21 мс 📖 — во «Входящие» этапа 6.
- **Маски кадров В1:** бегущая строка нижней полосы, курсор на полосе, поля чисел правил Province Info (`infoValueRects`);
  кадры провинции — не весь экран (люди ходят): окна, боковая панель или пиксели указателя (`scenarios.md` § В1).
- **Storage Limit в провинции**: автоповтор ▲/▼ при удержании — как у окна Realm (кадр оболочки; этап 38: общий М2, первый шаг на
  5-м кадре ✅ research-20); `click` сценария держит
  кнопку 50 мс — у эталона два щелчка дали +10 (автоповтор), у порта счёт по кадрам браузера ❓. Окно модально (немодальность —
  кусок В2). timeLock окна (FUN_081f93f0) в провинции не моделируется (время Realm в провинции и так стоит) ❓.
- **Понизить**: исполнителя нет ни у экономики, ни у боя (`combat/capture.ts` понижает только при сдаче) — `menOrder demote`
  уходит в такт и получает `unhandled` (заготовка). Повысить (0xd, труба 0x23) — то же.
- **patrol**: исполнителя нет (этап 17) — `manPatrol` (клетка людей под точкой, выделенные) — заготовка. Клетка в дальнем виде —
  пересчётом в мир ближнего (как FUN_081e0510), кадром не сверена.
- **Высокий жрец — кнопка 5** при нехватке маны: выбор не меняется (полоса «You do not have enough mana») — полосу подсказок
  порт не рисует.
- Окно «понизить» после Yes у эталона не снято (исполнителя нет).

#### В2. Settings из провинции, модальность, записи этапа 15, досъёмка А (критерии 3, 7, 8)

##### Сверено с эталоном ✅ (кадры `work/16-panels-rest/frames/v2-*`, `scenarios.md` § В2)
- **Модальность (критерий 8).** Settings и Storage Limit в оригинале **модальны** — обоснованного «отказа» не нужно: построители
  ставят окну +0x6e = 1 (раскрытый cIntuition::AddRequester(p, true): Settings — cRealmMenu::Notify 0x8191d20 и
  cVOProvince::Notify case 0xba 0x80c0f3a; Storage — FUN_081ac4b0, обе ветки), а cVObject::ProcessTree (libmvos 0x8cb80)
  после такого ребёнка событие дальше не несёт — ни мышь, ни клавиши, ни кадр 0x40. Запись этапа 14 «Settings и Storage не
  модальны» (его `assumptions.md`, «Модальность» и «Realm») — ошибка разбора (cOptionsPanel/cPricesPanel::Process возвращают 0,
  но остановку делает флаг +0x6e). Эталон: под открытым Settings кнопка Info, клавиши p / o / i, правый клик по провинции под
  окном и вне его, курсор у края карты провинции — ничего (кадры равны до пикселя или отличаются только людьми); под Storage —
  клавиша o, кнопка Info, правые клики — ничего. Порт: Realm так и был модален; провинции — окно в `WindowsState` (модально).
- **Прокрутка у края под Settings** не идёт (кадр 0x40 не доходит): контроль без окна — курсор в столбце 799 прокручивает
  (395 507 пикс. разницы), с окном — 566 (люди). Порт под Settings `provTick` не зовёт.
- **Settings из провинции (критерий 7):** кнопка sound (0x6c, 3; сообщение 0xba), клавиша o (+0x12798 = 0x1a); окно то же, что в
  Realm, (119, 102); времени не запирает (FUN_08166950(p, 0)); o / Escape / Return / OK — записать и закрыть; флажок CD — сразу
  (6 кадров, 2 состояния: CD вкл/выкл, и после закрытия-открытия выкл сохранился).
- **«n» в «n(m)»** (запись этапа 15 (а)): путь эталона — enterProvince и один кадр cProvince::Do (носильщики,
  Building_DispatchCarriers) — 7 кадров этапа 15 — 100 % без масок.
- **Trash Province Info** (запись этапа 15 (в)): ± меняют только окно (0…Stored; ниже 0 — нет ✅), закрытие —
  Province_SubResource (FUN_080853f0 → vtable+0x128); склады после = `trash.tsg` эталона.
- **Storage Limit (Ok) → `setStoreLimit`** (запись этапа 15 (в)): исполнитель Realm этапа 10; склады и пределы = сохранению
  эталона `trade19.tsg` (кусок Б).
- **Досъёмка А:** вторая страница cVOBldMen и next по кругу (v2-tent); Ceremony доступна и подсказка с ценой, пирамида после
  церемонии (кадры этапа 9).

##### Только по коду 📖 / не сверено ❓
- Предел Trash сверху = Stored строки: FUN_08082a80 пишет в +0x834 (max cVOValueBox +0x2cc) тот же параметр, что в число Stored
  (+0x408) 📖; сверху на кадрах не упирались. Нижний предел 0 — ✅. Автоповтор ± при удержании — **есть с этапа 38** (общий М2 по кадру оболочки, 📖 для Trash).
- Порядок при закрытии Info: Trash (FUN_080853f0), затем квоты наместника (`closeProvinceInfo`) — по коду 📖; закрытие
  Province Info в Realm время не отпирает (`app/panels/realm.ts` closeInfo) — по коду 📖, кадром не проверял.
- Остальные модальные окна провинции (cVOProvExit, cConfirmVO, итоги боя) по тому же механизму (+0x6e) тоже должны глушить
  прокрутку у края — у порта она под ними идёт (этап 14) ❓, эталоном не проверял.
- «n(m)» у стройки (bld-s1-orders, bld-s2-days, лесопилка №629): после входа у эталона 4 раба внутри и 4 несут («4(8)»), у
  порта все 8 несут («0(8)») — остаток 1297 пикс.; носильщики стройки — экономика этапа 7 (во «Входящие» этапа 7).
- После церемонии порт выводит жреца из пирамиды (DoCeremony → LeaveBuilding по коду), у эталона он внутри — остаток 4445 пикс.
  кадра `panel-after` (известный ❓ этапа 9); с жрецом внутри — 100 %.
- Полосы еды `info.food.*` (FoodWindow_RecalcBalance 0x808a560 в экономике нет, formulas.md F11 «вне») и «Days left» оружейной
  (цикл Wonderbow, E10 «вне») — формулы экономики/боя, не панели; без них не выдумываем — маски остаются (этапы 7, 8) ❓.
- Подсказка `_NoJewel` — без кадра (см. А).

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/app/panels/job-lock.ts` — `//   не пишет ❓ (порт: 9 — «нет»). Выключение наместника (сообщение 0x802): FUN_08084130 снимает вид замков (+0x10c := 0), а`
- `port/src/app/panels/job-lock.ts` — `other = last < JOB_NONE ? last : undefined; // ❓ прежнее +0x94 вне 0…8 — в оригинале мусор; порт — ничего`
- `port/src/app/panels/realm-orders.ts` — `// undefined (все кнопки доступны, приказ — событие unhandled ❓).`
- `port/src/view/panels/realm/unitcmd.ts` — `// (FUN_082cc030(DAT_085becd8, 0)), иначе — предупреждение cWarningMsg (в сохранении флага нет ❓ — не делаем).`
- `port/src/view/panels/realm/unitcmd.ts` — `/** Доступность кнопок 1…4 (go, tent, trade, enter) — по условиям исполнителя Realm; нет исполнителя — все доступны ❓. */`
- `port/states/built/trade.ts` — `description: '7 отрядов (L, S, W, T и 3 раба): в cUnitReq 5 строк из 7, бегунок высотой (h − 4)·5/7 (FUN_082cf1b0 📖, не сверено ❓); scroll=2 — с третьей строки.',`
- `port/states/built/trade.ts` — `'в пути — ❓), Caravan Command Panel: exchange серая.',`
<!-- ❓ в коде: конец -->

<a id="этап-17-ai-tactics"></a>

## Этап 17-ai-tactics

Источник: [`stages/17-ai-tactics/out/assumptions.md`](../../../stages/17-ai-tactics/out/assumptions.md).

### Этап 17 — допущения (что взято без сверки с эталоном или с пометкой ❓)

Пусто здесь — значит ничего не выдумано. Блок «❓ в коде» в конце пересоздаёт `npm run gen:assumptions`.

#### Тактический ИИ (куски В1, В2)
| что | как в порте | почему / чем проверить |
|---|---|---|
| Защита убежищ и патрули групп (`cAIGroup` типы 0 и 2) | не реализованы | мёртвый код оригинала: установщики 0x805b950/0x805bd40 не вызываются (notes-battleai.md §9) — решение менеджера этапа |
| SetupBattleAI в порте зовётся после PlaceWorkers (в оригинале — между SpawnArmy и PlaceWorkers) | порядок другой | ГСЧ между ними в порте нет (подготовка карты не подключена); разжалование при свежей армии ничего не делает — результат тот же 📖 |
| Подготовка карты и радар при входе (`FUN_0813c120` 758 Rnd, птицы, анимации карты — до Init) | не делаются | не ИИ; тесты ставят ГСЧ эталона перед Init (enter-*, B1–B3, K1) — в живой игре ГСЧ порта после входа идёт иначе, чем у оригинала ❓ |
| Разрешение боевого ИИ обработчиком миссий (`cMissionHandler::vslot5` 0x8217cd0) | подключено: `withTactics(…, battleAiAllowed)` в `registry.ts` (функция этапа 12; вне Prophecy — «можно») | 📖 по коду этапа 12; записи с запретом (провинции 2, 5, 11, 19, 23, 26, 28, 43) нет ❓ |
| Порядок шагов кадра провинции: миссии (`MissionList_TickResults`, шаг 13) и боевой ИИ (шаг 14) | ИИ — внутри кадра боя (`SimContext.provinceAi`), миссии — после кадра боя и магии, т. е. ИИ раньше миссий ❓ | ГСЧ миссии в кадре не тратят; разница — миссия видит ИИ этого же кадра |
| Нет карты провинции (`SimContext.battleOps` null) | боевого ИИ нет | порт без файлов игры |
| Нападающий: волна к метке не дошла ни до одного кластера / в Place волна вернула (−1, −1) | цель 0, центр — точка входа | у оригинала центр (−3 + 1, −3) — за картой ❓; в K1 не встречается |
| Вход в убежище (`prov.vslot35`) | без проверки вместимости и без ГСЧ | ✅ 20/20 и 34/34 рабочих и рабов — в Star Pyramid, как в кадре; ГСЧ `Building_CanTakeWorker` ❓ |
| Человек ИИ без места после Init (оригинал: `Man_PlaceOnMap` «on wrong position» → `Man_Die`) | остаётся без места | в записях таких нет ❓ |
| Живое состояние после Init (режимы Guard/Rest) | стирается на кадре 1 (`combatEnter`) | у оригинала то же: «Battle situation begin» → `Man_GoToWork(всех, 0)` — Comm1 Guard / члены Rest и у порта (дымовой прогон) 📖; теряется только отложенный `Man_CmdStop(1)` из AddInferior ❓ |
| Люди точек входа (`FUN_081c6500`): подчинённые при мёртвом командире, мёртвые | мёртвые — без места; порядок — отряды в конец списка (члены, затем командир), одиночки | ✅ 24/24 в enter-*; мёртвых и отрядов без командира в записях нет ❓ |
| `hostilesAtEntry` (край без рамки): подчинённые учитываются при любом командире | упрощено ❓ | `FUN_081d7e40` берёт подчинённых только живого командира; на записях не различается |
| Метки карты (`markMapAnims`) при крае без рамки | рамка как прежде ❓ | анимации карты — вид, не ИИ |
| Жрецы ИИ: кадр (`VM_GetFrameCounter`) — кадры с входа | важна только разность (таймеры кнопок); первый вызов — все кнопки готовы, как у оригинала (счётчик ≫ 0) 📖 | ✅ B3 (кадры 206, 466) |
| Жрецы ИИ: категория 2 при командире-призраке (CastAt(0)) | приказ не даётся ❓ | у оригинала userCmd 10 без цели — исполнитель сбрасывает приказ; не встречалось |
| Жрецы ИИ: категория 3 «лечение» | как в коде: при Σ HP < Σ макс. потеря считается 0 (`max := hp`, 0x8058d50), выбор только при HP выше максимума; приказа нет — только кнопка и перерыв (2 Rnd) | 📖 ошибка оригинала, повторена; ✅ ни разу в B1–B3, K1 |
| Темп боя в живом прогоне (`ai-tactics-play`): первые потери игрока позже, чем в B3 (204) | порт медленнее ❓ | до этапа 18/полного кадра боя: путь, скорость, звуки (ГСЧ людей) — модуль боя; ГСЧ самого ИИ по кадрам сверен (B1–B3, K1) |
| Повтор Process в тестах: биты tribeMask «жив/виден» людей ставятся по HP снимка | ❓ скрытых (невидимых) в записях нет | кадров боя тест не крутит (только автомат ИИ) |
| K1: сравнение Process — по циклам, до кадра 1716 | расхождение после — пропущенный снимок 1732 (эталон исполнил состояние 5 на 96 людях, порт — на снимке 1733 с 95) | артефакт записи (снимок дольше кадра), scenarios.md |
| Подбор предметов (состояние 12, `PickUpItems`) | по коду 📖 | в записях подборов нет |
| Формулы, сверенные только по коду (юнит-тест, записи эталона нет или величина в записи не видна): Т5 (рамка кластера), Т8 (переход номера кластера), Т9 (цель группы), Т18 (подтягивание строя), Т22 (путь группы — только косвенно через ГСЧ) | как в коде 📖 (formulas.md) | ГСЧ Process по кадрам сходится (B1–B3, K1) — эти шаги в нём участвуют косвенно |

#### Капитуляция, вход, патруль, лаборатория (куски Б, Б′, Г, Д)
| что | как в порте | почему / чем проверить |
|---|---|---|
| Капитуляция при миссии (`MissionList_*`, 0x820f100 / 0x820f150) | проверка обработчика — модуль миссий (этап 12) | в 6 записях С-1…С-6 миссий нет; с эталоном при активной миссии не сверено |
| Счётчик проверки капитуляции при повторном входе в провинцию | как после загрузки | ✅ только после свежей загрузки (первая проверка — первый кадр с врагами); повторный вход не снят ❓ |
| 2 вызова ГСЧ до `SpawnArmy` | порт не тратит; тест сверки вставляет | ✅ шим: `cVOManInfo::cVOManInfo` (вариант картинки ⌊3·Rnd⌋) — вид; во «Входящих» этапа 6 |
| Подготовка карты 1682 / 1333 вызова (31 / 32) | формула в `port/tests/lib/enter-rng.ts`, в порт не подключена | ✅ выведено из кода и совпало (notes-enter-rng.md); шаг — ядро/вид, не ИИ |
| Радар при входе: 8 вызовов на клетку типов {2, 3, 6} (31 — 102704) | порт не тратит | ✅ шим; счёт по `.map` расходится на 7 клеток ❓ (вероятно, клетки под анимациями карты) — побитовый ГСЧ после входа в живом прогоне недостижим, тесты ставят ГСЧ записи |
| «+4» Е1 — предметы погибшего в автобое (2 Rnd на предмет) | `realm/autobattle.ts` предметы не роняет | ✅ шим (notes-rnd-shim.md); доделка — этап 10 (во «Входящих») |
| «+4» на сутках 518662 (этап 11, смерть героя от голода) | — | ❓ вероятно, та же причина (2 предмета героя); шимом не снято |
| Армия ИИ без лучников | записи B1–B3 с лучниками | в Prophecy у всех племён с доступным входом в весах есть стрелки; ход боя после первого отскока лучника не сверяется (этап 8), Process сверен по вызывающим ГСЧ |
| Момент `patrolPlace` (K34 при входе) | кадр 1 | у оригинала — `Man_PlaceOnMap` в vslot1 до первого кадра: порядок ГСЧ входа другой, ST получает отдых того же кадра ❓ |
| Патруль: `posFlags`, `voidPosReason := 3`, флаг `+0xf8 & 0x80`, сброс боя строем у строевого (vtable+0x48) | не делаются / не проверяются ❓ | в P1–P3 не проявились (0 расхождений) |
| «Понизить» (труба 0x24 → `Man_CloneAsCaste`) | по коду 📖 | записью эталона не сверено |
| Запись K1: 1783 кадра из 2089 | сверка по циклам автомата | снимок ~400 людей не успевает за кадром |
| Лаборатория `ai-surrender` | набег одного мечника на 25, а не «армия 1» в 31 | SpawnArmy при армии 1 может выдать героя (порог 20) — выбор состояния, не правило |
| e2e `/play.html` «вход отрядом в провинцию ИИ → бой» | нет; есть тест через такт ядра `ai-tactics-play` (PLAY_MODULES) и e2e лаборатории | не сделано; в e2e лаборатории отфильтрована ошибка повторной загрузки ресурсов (этап 6, во «Входящих») |

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/ai/tactics/init.ts` — `if (!ops) return false; // нет карты — боевого ИИ нет (порт) ❓`
- `port/src/ai/tactics/init.ts` — `// Man_PlaceOnMap остальным (людей без места оригинал губит «on wrong position») — в порте они остаются без места ❓`
- `port/src/ai/tactics/init.ts` — `for (let tries = 0; tries <= teams.length; tries++, k++) { // круговой перебор с прошлого места ❓ (у оригинала — без обхода конца)`
- `port/src/ai/tactics/init.ts` — `// волна — на каждую команду (метки те же — тот же ответ); не дошла — (−1, −1) → клетка (−3 + 1, −3) у оригинала ❓ (порт: точка входа)`
- `port/src/ai/tactics/priests.ts` — `// этот кусок (В2). Пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/ai/tactics/priests.ts` — `const frame = e.s.screen.kind === 'province' ? e.s.screen.frames : 0; // VM_GetFrameCounter ❓ — кадры с входа (важна разность)`
- `port/src/ai/tactics/priests.ts` — `case FRIEND: ops.selectSpell(m, button); if (leader && leader.doing !== GHOST) ops.castAt(m, leader); break; // призрак — CastAt(0) ❓ не делается`
- `port/tests/ai-tactics-play.test.ts` — `for (let f = 0; f < 1000; f++) { // число: кадров (B3: первые потери — кадр 204, игрок потерял всех к 581; порт — позже ❓ assumptions.md «темп боя»)`
- `port/tests/lib/ai-tactics-replay.ts` — `// биты tribeMask «жив» и «виден» (осмотр жрецов): кадров боя тест не крутит — живой из записи считается видимым ❓`
<!-- ❓ в коде: конец -->

<a id="этап-18-feedback"></a>

## Этап 18-feedback

Источник: [`stages/18-feedback/out/assumptions.md`](../../../stages/18-feedback/out/assumptions.md).

### Этап 18 — что не сверено с эталоном

Подробности — [feedback.md](../../18-feedback/out/feedback.md), [original.md](../../18-feedback/out/original.md), [port-timing.md](../../18-feedback/out/port-timing.md). Блоки «❓ в коде»
правок этого этапа пересобраны в `assumptions.md` этапов-владельцев модулей (6, 7, 8, 14) — `npm run gen:assumptions`.

#### Сдвиг идущего
1. 📖 Направление 5 (вектор (16, −10)) на записи не встретилось — из того же switch `FUN_080997e0`, что и сверенные 0–4, 6, 7.
2. 📖 Ветка `k < 0 → 0` на записи не встретилась.
3. 📖 Рамка выделения, знак верховного жреца, значок предмета, дальний вид (сдвиг / 5, `FUN_0809b6e0`), рамка попадания
   щелчком (`FUN_080991d0`) — от сдвинутой точки только по коду; записью сверен спрайт.
4. ❓ Выбор рамкой: оригинал (0x81de0c2) берёт людей по пересечению рамки человека с рамкой выделения, порт — по точке
   рисования в рамке (так было и до этапа; теперь точка сдвинута).
5. ❓ После загрузки сохранения у идущего (`doing 1`) живое состояние сброшено (frame 0, endFrame 1, stepAcc 0): до
   первого шага рисуется со сдвигом на полный вектор (в старой клетке). По коду у оригинала так же; не сверено.
6. ❓ Идущий работник, которого ведёт экономика: длина анимации E = 8 — допущение этапа 7.
7. ❓ Маршрут V: мечник 9 кадров (f 89–97) с `doing 1` без смены клетки, на экране эталона его нет. Гипотеза — шаг в
   постройку (человека нет в матрице людей, `FUN_08148720` не обходит); не проверено. Порт в этом месте с эталоном не сверен.
8. Обход окна (`manCells`) — дословный перевод `FUN_08148720` 📖; на кадрах эталона (статичные области этапов 6, 14) не изменился.

#### Темп кадров
9. ✅ с оговоркой: 83 333 мкс подтверждены на эталоне при такте ×0.4 (82,45 ± 6,53 мс). С родным тактом эталон под Linux
   идёт 33 мс на кадр (сон обрывает `SIGALRM` — известная ошибка, этап 1); Windows-версия не снималась.
10. 📖 Устройство `cProvince::Do` (сон остатка, без переноса и догона; камера и люди — один кадр) — по коду.
11. ❓ Правило «кадр провинции в ближайший вызов браузера» (`provinceFrameDue`) — приспособление к браузеру: у оригинала его
    нет (он спит до границы). Чисел оригинала не меняет; при `dt = 83 333` поведение прежнее.
12. Не измерено: мониторы не 60 Гц (75 / 144), настоящий браузер человека (мерился Chromium без окна), прокрутка камеры в
    браузере (только тестом). Замер под CPU ×4 после правки шёл на более нагруженной машине — сравнение «до / после» под
    нагрузкой нечистое (см. `port-timing.md`).

<a id="этап-19-frame-pacing"></a>

## Этап 19-frame-pacing

Источник: [`stages/19-frame-pacing/out/assumptions.md`](../../../stages/19-frame-pacing/out/assumptions.md).

### Этап 19 — что своё и что не сверено с эталоном

Этап не трогает правил игры: формул и чисел оригинала не добавлено и не изменено. Всё ниже — устройство браузерного цикла
порта и способ замера. Пометок ❓ в коде этапа нет (блок `npm run gen:assumptions` не нужен).

#### Рисование по изменению
1. Своё (у оригинала нет): кадр рисуется, только если сменилась версия кадра `AppSession.frameVersion()`. Версия — ключ из
   всего, от чего зависит `render()` (список и обоснование — [frame-sources.md](../../19-frame-pacing/out/frame-sources.md)). Полнота ключа доказана
   не сверкой с эталоном, а сторожем эквивалентности в node (`tests/app-frame-version.test.ts`) на пройденных сценариях;
   панели Realm и лабораторные виды сторожем не пройдены (ключ — вся оболочка, поэтому они в нём, но прогоном не проверено).
2. Своё: в ключ не входят счётчики, которые тикают каждый вызов, а картинку меняют реже (`cursor.phase`, `ptrAnim.us/count`,
   `scroll.accUs`, задержка автоповтора `hold.d/wait`), и `state.tick`/`timer.elapsedUs`/`screen.accUs` (на картинке их нет).
   Если вид когда-нибудь начнёт рисовать что-то от них, кадр «застынет» — сторож это поймает только на пройденных сценариях.
3. Своё: состояние модулей вне `GameState` (числа панелей экономики/магии) считается меняющимся только в кадре провинции,
   в сутках Realm или от команд/событий (их ловят `frames`, `day`, счётчик ввода, длина журнала). 📖 по коду `step.ts`:
   между кадрами провинции модули не зовутся.
4. Своё: вторая линия в `main.ts` (`samePixels`) оставлена — версия растёт и от ввода без видимого следствия.
5. Строка ввода имени перерисовывается каждый такт: шаг яркости курсора (`pulseNext`) — каждый Paint (📖 этап 14).

#### Правки сессии по профилю (src/app/session.ts)
6. Своё: параметры вида провинции по умолчанию (`defaultParams()`) берутся один раз при загрузке модуля, а не на каждый вызов
   `screenFromState` (значения те же — это та же функция).
7. Своё: список файлов боя (`combatFiles`, ~0,7 мс) пересчитывается только при смене провинции или набора каст людей на
   карте (`loadCombatFiles`, `session.ts`), а не каждый такт: файлы боя зависят только от каст. Набор каст сверяется
   каждый такт (дёшево), так что человек новой касты догружает анимации в том же такте; до загрузки — пропуск, как раньше.

#### Замер
8. Headless Chromium (Playwright), vsync виртуальный 60 Гц; «CPU ×4» — `Emulation.setCPUThrottlingRate` CDP, не настоящая
   медленная машина. Как в этапе 18.
9. Машина общая (4 ядра, рядом другой этап); load до/после каждого прогона — в таблице `timing.md`. Порог «ждать load1 < 2» —
   своё число (`timing-series.sh`, `LOAD_MAX`), бюджет ожидания 40 мин — из задания.
10. Профиль (`TIMING_PROFILE=1`, интервал 500 мкс) сам замедляет страницу; прогоны с профилем в таблицу «После» не входят.
11. Причина тяжёлого такта (`buildGrid` модуля боя, «то быстро, то медленно» по состоянию JIT V8) — по профилям и замеру в
    node; почему V8 в одном прогоне держит быструю версию, а в другом медленную, не выяснено ❓ (флаги трассировки V8 в
    отдельной копии функции медленного режима не воспроизвели).

<a id="этап-20-fixes"></a>

## Этап 20-fixes

Источник: [`stages/20-fixes/out/assumptions.md`](../../../stages/20-fixes/out/assumptions.md).

### Этап 20 — допущения и непроверенное

#### Реализатор Б (критерии 2, 3)

- ❓ Палатка «в руке» под курсором **не рисуется** (как и обычная стройка в порте): у оригинала в mouseState 5 постройка
  ведётся за курсором (vslot12 0x81d0a30) и рисуется. Кадр эталона с палаткой в руке не снимали.
- ❓ Отказ места (warning_bldplace_*): у оригинала палатка **остаётся в руке**; порт отпускает кнопку sator сразу после
  щелчка, каким бы ни был ответ команды `build` (ввод не знает результат такта). Повторно — L.
- ❓ Недоступность кнопки sator (cVOProvince::vslot2 0x80bed00: тёмная при врагах в провинции — cProvince::vslot43
  +0x40e7c, при нажатой build, при `gameInfo+0x2c`) учтена только для «нажата build» (вид); в бою L в порте работает.
- Время входа 24 воинов в палатку: порт — 152 кадра (≈ 12,7 с); эталон проверял число вошедших после `sleep 12` + задержек
  скрипта — точнее не сверено (c0-start проверяет только, что вошли все 24, и итог c0.tsg).
- Клетка палатки эталона c0 в записи не сохранилась (палатка убрана при выходе); порт ставит её в клетку под той же
  точкой экрана (250, 450). Сверено косвенно: клетки правого клика TD(39,80)/MM(118,238) порта = журналу эталона, итог
  c0.tsg побитово (control).
- Мана пирамид на **заглушке экономики**: lastEmulateDay не двигается — Δt притока растёт каждые сутки (у оригинала
  заглушки нет; с настоящей экономикой — как оригинал).

#### Реализатор А (критерии 1, 4, 5)

- ❓ `combat/frame.ts stepToward`: цель экономики выдаётся заново при **любом** status в mode 6 (у оригинала
  `cWorker::vslot52` — только status 0xd). Иные статусы mode 6 с ключом цели (status 3 — из дампа автопрогона) у оригинала
  не возникают: там приказ ведёт сам автомат cMan.
- ❓ `combat/frame.ts driven`: работник со ждущим приказом в кадре, где его ведёт бой, мог уже сделать шаг экономики (порт —
  два модуля, оригинал — один автомат cMan); расхождение — не больше кадра на приказ, эталоном не сверено.
- ❓ Р-4: ссылки на мёртвых (`manRefs`) порт считает только по полям боя (цели, осмотр, стрелок, снаряды). Узлы ИИ боя
  (`cAIGroup`/`cAITeam`), командиры отрядов и прочие `cManREF` оригинала ссылок не держат — у эталона №286, 287 (мёртвые
  при появлении армии ИИ) живут 3 суток, у порта такие ушли бы на ближайших сутках. Не сверено: `c2-battle` «won → won2»
  идёт от Load (ссылок нет ни у кого), а свой бой порта — на другом ГСЧ.
- Р-3: вывод «снимок DayTracer посреди прохода» — по событию `message` (ГСЧ 14 = порт) и курсорам прохода = 0 ✅; что
  именно задерживает кадр после `FUN_0806a170` (окно), по коду не разобрано ❓ — на число суток не влияет.

#### Реализатор В (критерий 8)
- ❓ `combat/grid.ts manToMapCell` с отрицательными координатами клетки людей: было падение (индекс за таблицей
  DAT_0865a420), стало NaN-клетка (`mapByteAt` — 0). Ни один тест и прогон туда не приходит; у оригинала — чтение за
  таблицей. Подробно — [`fixes-c.md`](../../20-fixes/out/fixes-c.md), «Допущения».
- Кэш сетки — оптимизация без новых чисел: тип клеток сверен побайтно с прежним построением на 177 состояниях каталога
  (`tests/combat-grid-cache.test.ts`). Объём кэша (4 местности) — не число игры.

#### Менеджер этапа (сведение)
- Приток маны пирамиды на **заглушке экономики** в лаборатории завышен: `lastEmulateDay` двигает только настоящая экономика
  (`Province_Emulate`), а Δt пирамиды теперь честный (сегодня − lastEmulateDay). У оригинала заглушки нет. Тест лаборатории
  `tests/magic-lab.test.ts` («малая пирамида: +1 мана Sun за 2 суток») идёт с `economy=original` — числа те же.
  Пробовали: сдвиг даты в заглушке (ломает запись `port-saves` `s2-days-run`, снятую с эталона на заглушках) и память
  прохода в живом состоянии магии (ломает тождество модели в `c5-port-save`) — отказались.
- `stages/13-playthrough/out/assumptions-all.md` (сводный, собирается скриптом этапа 13) отстал от перечней этапов 7, 8, 9, 14
  после правок этапа 20: тест `tests/playthrough-assumptions.test.ts` «пересборка = файл» красный, пока этап 13 не
  пересоберёт свой файл (`node stages/13-playthrough/src/gen-assumptions-all.ts`). Документы этапа 13 этап 20 не правит.

<a id="этап-21-sound"></a>

## Этап 21-sound

Источник: [`stages/21-sound/out/assumptions.md`](../../../stages/21-sound/out/assumptions.md).

### Допущения этапа 21 (звук)

Всё, что взято не из кода/данных напрямую или не сверено с эталоном. Заход 1 — только разбор оригинала (кода порта ещё нет);
эталон в этом заходе не запускался, поэтому почти всё — 📖 (по коду). ✅ — только то, что подтверждают уже снятые артефакты эталона.

#### Ручное (не выводится из кода)

- `src/annotations.tsv` — **смысловые подписи** мест вызова (какое событие игры/порта, «кнопка дворца», «выбор людей» и т. п.) и предложенные
  имена событий порта (`NEW:…`). Адреса, номера событий, сэмплы, громкости и приоритеты в json — из кода; подписи — нет. Обоснование каждой —
  ссылка на функцию в самой строке.
- Порог «звучит / не звучит» в `sounds.md` считается скриптом, но опирается на два ручных правила: (1) ячейка заклинания достижима, если в файле
  класса есть `SetPhase(k)` (или k = 0/1 — общие вызовы); (2) группа звуков человека достижима, если её номер есть в столбце 2 какого-либо `.idx`,
  на который ссылается класс.

#### ❓ Предположения и несверенное

1. **Ленивая загрузка ⇒ «открыт эталоном = играл»**: `cData_Sample` читает файл при первом `Use` (Play) — по коду libmvos; что других
   `Use` нет, не проверено во всём коде ❓.
2. ~~Случайные звуки фона не звучат никогда~~ — **сверено** ✅: в 16 записях журнала звуков (провинции 22, 25, 31, ближний и дальний
   вид, прокрутка через равнину, лес, воду и болото — петли erdo/opart/mocsar2 звучат) ни одного play/loop `rnd_*`, только
   `ev=load` (объекты создаются, группы обнулены FUN_081c80b0 📖).
3. Порядок `.ctors` — с конца (по коду `__do_global_ctors_aux` 0x82cbbd0) 📖; на поведение звука после старта не влияет.
4. `.idx` столбец 2 = номер группы звука: по `cMan::PlayManSound` (массив записи анимации `+0xc`) и по `port/src/combat/anims.gen.ts`
   («столбец 2 — кадры со звуком», этап 8); какой из трёх массивов объекта `.idx` лежит в записи анимации — не проверено дизассемблером ❓.
5. ~~`cBuilding::vslot55`: смысл vslot40/43/44/61~~ — разобрано по vtable классов (extract.ts → `BUILDINGS`): vslot40 = склады,
   vslot43 = больницы, vslot44 = пирамиды, тип 5 = кузница, vslot61/62 — «работает» по классу; `h` — высота постройки (+0xa4) 📖;
   ✅ склады в дальнем виде — loop+stop каждый кадр (views-1: 279 пар = порту), лесопилка s6-year — петля fureszel (work-loops-1).
   Остались ❓: у школ `educateForever` нет в состоянии ядра (считаем 0); флаг жертвы пирамиды — `pyramid.unk230` (+0x230 по
   structs.md); у оружейной «дерево на предмет − истрачено» нет в состоянии (считаем ≠ 0) — записаны во «Входящие» этапа 7.
6. FUN_080bb2f0 (перед громкостью заклинания) — «жрец внутри постройки с +0x19 = 0» (по дизассемблеру 📖) — тогда громкость 0;
   в порте не повторено ❓ (в записях жрец снаружи).
7. Горячие клавиши кнопок `Press` не вызывают — звука нет ❓ (по `input/buttons.ts`: клавиша — сразу сообщение).
8. Поиск сервера у `SetSoundSrv`: 161 из 184 вызовов — интерфейсный `DAT_084c9304` (по соседним инструкциям); остальные 23 не опознаны скриптом ❓.
9. Интервал сообщений (`+4`, 0/60) — в секундах **системного** времени (`cDayTime::SetBySys`) ❓ единица.
10. `cBullet` с полем `+0x51 = 0x10` — ядро орудия касты 16 (`cMan_Agyus`) ❓.
11. ~~`spellStarted` ↔ SetPhase(0)~~ ✅ spell-moon1-1, spell-sun1-1: play `*0conc` в кадр начала заклинания. Громкость фазы 0 в
    этом кадре — 0/0 (play 255/255 → vol 0/0), по месту — со следующего (Moon1) или через кадр (Sun1) ✅; порт: позиция (0, 0)
    в момент SetPhase(0) ❓ (объект ещё не поставлен — гипотеза: у эталона все такие vol = 0/0), по месту — со следующего кадра;
    задержка Sun1 на кадр больше — не разобрана ❓.
12. Дальний вид (view 1): поправка клетки под камерой (0x81a2a31…0x81a2c24) переписана в sound-code.md словами; точная ветвистая формула —
    по дизассемблеру при реализации ❓ (в порте, вероятно, уже есть в `view/province/camera.ts`).
13. ~~Звуки механики этапа 23 — поведения в порте нет~~: дракон М6 — по событию `dragon` этапа 23 (заход 4, пп. 40–42), логово
    ягуаров — заход 3Б; стена М11/12 — по `wallDestroyed` (сколько живёт `cWallDestruct` — «Не выяснено»).
14. Номер касты по классу — через `PTR_DAT_084c9ee0[каста] − 0x3c` = первый аргумент `cMan::cMan`; сверено с `port/src/core/castes.gen.ts`
    (другой генератор, этап 7): 38 из 38 совпали (разовая проверка, не тест).

#### Код порта (заход 2)

Сверено с эталоном ✅: ключ вытеснения (все строки play/loop шести записей), выбор канала/вытеснение/«was» (поток AO шести
записей, 152 запуска march-work × 2 — 0 расхождений при длине сэмпла ⌈отсчётов/2205⌉ кадров shim), фон провинции 25 при входе
(siksag2 51/51, wind1 20/15, wind2 23/1), порядок сэмплов отклика на приказ (ГСЧ звука с зерна 0x2a после 10 Rnd на 10 логов
ягуаров init.dat). Не сверено / предположено:

15. **Громкость по умолчанию без .gamesettings**: Soundfx 179 / Ambient 204 (FUN_0817b410 📖) — и у звука, и у ползунков окна
    Settings (`defaultSettings`, правка этапа 21 в модуле этапа 14, заход 3А). Кадры окна эталона сняты с `--mute` (файл
    с нулями) — тесты кадров задают 0/0 явно (`mutedSettings`, `tests/lib/trade-replay.ts`). Что показывает окно оригинала без
    файла и со звуковой картой (Soundfx — из `SoundCard::GetMasterVolume`), в эталоне не снято ❓.
16. **Камера по умолчанию** (лаборатория, Node — `Runner.listener` не задан): из сохранения провинции (viewX/viewY/enterView),
    окно 800×546, с панелью (`panelToggle`) — 640×546 ❓.
17. **Группа звука человека** — по виду анимации (смерть / прочие): у каждого класса однозначна (генератор проверяет), но номер
    столбца 2 `.idx` в `anims.gen.ts` не хранится ❓ (просьба этапу 8).
18. **AO людей и заклинаний** — по ключу (провинция, номер, каста/ячейка); громкость AO ослепления до первого SetVolume — 0 ❓;
    деструктор заклинания останавливает все его звучащие ячейки ❓.
19. `spellStarted` = SetPhase(0) ✅, `spellCast` = SetPhase(1) ✅ (su1fly — в кадр Spell_Finish, spell-sun1-1); проверка
    FUN_080bb2f0 не повторена ❓ (п. 6).
20. **Сообщения**: интервал — по часам модуля (сумма dt тактов, «реальное» время порта) ❓; племя — `tribe` события или владелец
    провинции; без племени — звучит ❓.
21. **Отказ стройки** (`buildRefused`) звучит без проверки племени (команда — игрока) ❓; снос — по событию `buildingDemolished`
    своего племени, на такт позже кнопки Yes окна cConfirmVO (у оригинала — звук на самой кнопке 0xc4/0x29a, даже если снос не
    прошёл ❓). Точку интерфейса `demolish` оболочка не зовёт — иначе звук задвоится.
22. **Конец сэмпла**: по длине wav (WebAudio — после загрузки; в Node без длины сэмпл не кончается и держит канал) ❓.
23. **Ползунок cVOSlider**: звучит, только если ему задан сервер и AO (+0x94/+0x98, cVOSlider::vslot2 0x82ceee0); ползунки окна
    Settings — без звука ✅ settings-1; шкала времени Realm — звук оставлен, громкость и приоритет как у кнопки (256, 0) ❓.
24. **Интерфейс**: кнопка — по переходу «взведена в фокусе» любой кнопки оболочки; выбор людей — при смене выделения на непустое ❓.
    Подключено (заход 3А, `app/sound.ts`): щелчок по провинции на карте Realm — button3 (FUN_081a9500: режимы 0/3 — правая,
    1/2 — левая кнопка; окна Realm съедают ввод) 📖; Governor/Upgrade дворца — governor.wav, Ceremony — fopap.wav — по команде
    сработавшей кнопки (Notify, до исполнения) 📖. Не подключено: **button2** (`mapClick`) — у оригинала это не щелчок, а
    отладочная клавиша `n` в ближнем виде (FUN_081e2330 case 0x19: eKeyCode 0x19 = n, ставит человека под курсором через
    cProvince::vslot55) — в порте такой клавиши нет; **выезд боковой панели** (slider3 100/100 петлёй, cVOSidePanel::vslot2) —
    в порте панель открывается сразу, без анимации ❓ (в лаборатории звук показан сценарием `sound-ui`).
25. **Клетки построек в счёте фона**: у оригинала байт клетки с постройкой несёт флаг 0x40 и не считается местностью; порт
    считает по статической карте (World.terrain) — построек там нет ❓ (на входе в провинцию 25 совпало).

#### Лаборатория и браузер (заход 3А)

26. **Вид «звук»** ведёт свой прогон адреса со звуком оригинала (модуль звука адреса не важен); длины сэмплов — из заголовков
    wav (frames/rate), чтобы каналы освобождались одинаково в node и в браузере (страница игры берёт длину у WebAudio после
    загрузки — до неё сэмпл держит канал) ❓.
27. **Сценарии состояний этапа** (`states/built/sound.ts`): события — заготовленные (типы те же, что шлют модули), номера людей
    и построек условные, значения ГСЧ звука человека — четверти диапазона; камеры фона подобраны по карте провинции 25; имя
    местности — по имени файла петли (erdo — лес, opart — берег, siksag2 — равнина, mocsar2 — болото, wind1 — горы/ветер) ❓.
28. **Разблокировка звука** — первый `mousedown`/`keydown`/`touchstart` страницы (игра и лаборатория); `?mute` — мастер 0.

#### Сценарии против эталона (заход 3Б)

Сверено ✅ (scenarios.md): фон по местности при входе (провинции 22, 25, 31), в дальнем виде и при прокрутке (268 строк
громкости), стоп петель фона при переходе на карту провинции (FUN_081d8ed0) и при выходе в Realm (0x81c9110: сначала
vslot54 построек, затем петли по t), зонды складов (число пар), петля лесопилки, вытеснение и каналы, отклики на приказ
(сэмплы), громкости людей и заклинаний по месту. Допущения сверки:

29. **Ввод эталона по кадрам**: событие X, пришедшее после начала кадра f (ms строки ev=tick), игра разбирает в кадре f+1
    (✅ звук нажатия кнопок — в этом кадре). Граница ±1 кадр (момент доставки события X) — при совпадении мс с началом кадра
    берётся следующий ❓.
30. **Часы звука при сверке — кадрами** (`frameClockUs`): у эталона микшер под затвором dspshim смешивает кусок 0,1 с на кадр,
    сэмпл звучит ⌈отсчётов/2205⌉ кадров ✅ (кнопка Realm доигрывает до первого кадра провинции — enter-22). В игре порта —
    настоящее dt.
31. **Консоль эталона** (подмостки боя и заклинаний): в порте исполняется хуком сценария в кадре Return; клетки людей — по
    записям этапов 8, 9 (порт по точке экрана даёт y на 1–2 больше — правило editor `man` не разобрано ❓).
32. **Бой и заклинания** сверяются нестрого (событие, группа сэмпла, L/R; кадры — ±4): выбор сэмпла человека и его приоритет —
    игровой ГСЧ. После слияния с этапом 26 (ГСЧ и бой кадр в кадр) бой С8 (`combat-1`) сходится **11/11 строка в строку** ✅ (кадр, сэмпл,
    приоритет, канал) — ГСЧ там общий. Расходится только магия (этап 9, кадр в кадр не сверен): С9 (`spell-moon1-1`) 37/39 — два удара suhint2 в
    соседних кадрах у порта в обратном порядке; С10 (`spell-sun1-1`) 64/69 — пять ударов suhint2 переставлены в пределах ±3 кадров
    и у порта две лишние строки громкости su1fly (полёт Sun1 на кадр длиннее, этап 27) ❓ причина порядка не разобрана. Дракон
    (С14) — п. 45.
33. **Интерфейс (сервер 0)** сверяется строка в строку (заход 3В). Пауза cVOTime при старте партии: новая партия — два нажатия
    за кадр, загрузка — одно ✅ (записи); механизм — «timevo» по запиранию времени 📖, точная цепочка запираний при создании
    партии ❓. Вход в провинцию — два нажатия кнопки вида (функция вида → 0x2d и FUN_080bb590 0x80bb84f) 📖 ✅.

#### Оболочка (заход 3В)

34. ~~**Постройка в руке, ближний вид**: клетка под указателем~~ — после слияния с этапом 26 (`placeCellUnder`, ✅ W0 эталона)
    ближний вид тоже со сдвигом на полвысоты следа; дальний — как FUN_081dcb50 📖.
35. **Постройка: отказ** — у оригинала cannot.wav в обработке нажатия (проверка места до команды), в порте — по отказу команды
    `build` в такте: на кадр позже ✅ build-1 (+1).
36. **Постройка: успех** — постройка снимается из руки по событию `buildingPlaced` (у оригинала — сразу в обработке нажатия:
    mouseState 0); звук кнопки вида (0x2c → FUN_080befe0) — там же ✅ build-1 (кадр в кадр).
37. **Выделение рамкой, дальний вид** (FUN_081de1f0, рамка FUN_080992d0) не разобрано — по точкам людей в рамке, переведённой в
    ближний вид ❓. Ближний — FUN_081dde10 📖 (состав ✅ order-1, порядок не сошёлся — scenarios.md «Осталось»).
38. **F1–F3 в том же виде** — тоже нажатие кнопки вида (функции вида шлют 0x2d без условия) 📖, эталоном не сверено ❓.
39. **Щелчок по Pause Realm**: нажата — отжать без звука, иначе нажать (Press) 📖, эталоном не сверено ❓.

#### Дракон, оружейная, лодка, молния (заход 4, вход — «Входящие» от этапа 23)

40. ~~**Дракон М6 — эталоном не сверено**~~ — сверено ✅ С14 (`dragon-1`: консоль `dragon` в провинции 25, 5 заходов): все 50 строк
    dattack/dragon по кадру, L/R и каналу совпали; смерть дракона (ddeath) эталоном не снята — только по коду 📖 и тестам порта.
41. **Покадровая громкость дракона** (FUN_081a30e0) — по месту дракона из ufoList провинции (`Province.combat.ufos`, состояние боя) в
    каждом кадре открытой провинции; кадр смены состояния узнаётся по событию `dragon` (show/hide — без громкости, die — с громкостью,
    fly/attack/none/gone — фаза кончилась) 📖 ✅ С14 (show). Дракон закрытой провинции громкость по кадрам не получает ❓.
42. **Уход (hide)**: Play dattack, а громкость каждый кадр — на ddeath (0x1f: ветка 0x08178d35 общая у hide и die) 📖 ✅ С14:
    dattack ухода звучит с громкостью начала ухода, строк vol у эталона нет.
43. **Оружейная Hall of Wonders**: `harmor.wav` — петля работы постройки (`cBuilding::vslot55`, класс `Armourer` в `BUILDINGS`) 📖.
    vslot62 оружейной: «дерево на предмет − истрачено ≠ 0» — истрачено теперь в сохранении (`Building.armoury[1]`, этап 23), а «дерево на
    предмет» — параметр selap (`H_ARMOURER_WoodToCatapult`), модулю звука недоступен → считаем ≠ 0 ❓. Гибель раба на Wonderbow
    (`armourySlaveDied`) и выпуск (`wonderbowMade`) — своего сэмпла нет (этап 23) 📖.
44. **Лодка испанцев и молния Spears of Lightning — звуков нет** (этап 23: `punt.md` §6, `lightning.md` §5) 📖; удар молнии звучит
    как обычный удар/бросок (`manSound`), телепорт — как заклинание Soul5.
45. **С14 (`dragon-1`): 4 смерти людей во взрыве дракона — другой сэмпл** ❓. Все 50 строк дракона и остальные строки сервера 1 —
    строка в строку; у 4 смертей (кадры 1566, 1568, 1891, 1894) сэмпл порта другой, но из той же группы класса (death11…19,
    die21…23 — выбор внутри группы по игровому ГСЧ, FUN_0809fec0), L/R, приоритет и канал те же, одна смерть у порта на кадр
    раньше (1565). Значит, к взрыву игровой ГСЧ порта в этой партии уже не равен эталону: новая партия + консоль `dragon`
    (этап 23) кадр в кадр по ГСЧ не сверялась (этап 26 сверял записи боёв). Тест принимает расхождение только так: пары
    «эталон/порт» той же группы, остальные поля те же, кадр ±4 (`tests/sound/scenarios.test.ts`, `sameGroupPairs`).

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/app/sound.ts` — `// пути выделения (клавиши, панели) — по смене выделения на непустое, как у этапа 21 ❓`
- `port/src/app/sound.ts` — `*  0x8190620), sound / sp верхней полосы (FUN_080bc060), stop / holdpos / patrol (FUN_080c6dc0) 📖; прочие — ❓ не разобраны. */`
- `port/src/sound/buildings.ts` — `// классы и флаги — table.gen.ts (BUILDINGS, BUILD — из vtable классов, extract.ts). sound-code.md §8. 📖 код, ✅ эталон, ❓.`
- `port/src/sound/buildings.ts` — `* — флаг жертвы пирамиды +0x230 (у ядра pyramid.unk230 ❓); armoury (cArmouryBuilding::vslot62) — дерево на предмет − истрачено ≠ 0`
- `port/src/sound/buildings.ts` — `* ❓ (дерево на предмет — параметр selap, звуку недоступен — считаем ≠ 0) && запас дерева провинции && assignedMen[раб]; animal —`
- `port/src/sound/formulas.ts` — `// баланса и делители — из table.gen.ts; здесь только геометрия кода с пометками. 📖 по коду, ✅ эталон, ❓ предположение.`
- `port/src/sound/formulas.ts` — `*  байт считается 0 ❓ (оригинал читает память за картой). Возврат: [всего, по местности 1…14]. */`
- `port/src/sound/formulas.ts` — `if (x < 0 || x >= W || y < 0 || y >= t.h) { c[0] = 2 * w * h; return c; } // число: два прохода; у оригинала тут чтение по нулевому указателю ❓`
- `port/src/sound/index.ts` — `// Устройство и адреса — stages/21-sound/out/sound-code.md; что откуда в событиях — events-gap.md. 📖 код, ✅ эталон, ❓.`
- `port/src/sound/index.ts` — `/** Длина сэмпла, мкс (освобождение канала по окончании); нет — сэмплы не кончаются сами ❓. */`
- `port/src/sound/index.ts` — `/** Камера из сохранения провинции (вход — как у оригинала: viewX/viewY/enterView; окно — без/с боковой панелью ❓). */`
- `port/src/sound/index.ts` — `if (last !== undefined && m.interval && mx.now - last < m.interval * SEC_US) return; // ❓ единица — секунды реального времени`
- `port/src/sound/index.ts` — `// кадре 1008, epites2 — 1009). Порт зовёт звук после всего кадра — берём число внутри на конец прошлого кадра ❓ (смены`
- `port/src/sound/index.ts` — `// построек — ❓ (в записях вместе не встречались)`
- `port/src/sound/index.ts` — `case 'buildRefused': if (here().view < VIEW_MAP) byCall('buildRefused'); break; // ❓ племя не проверяется — команда игрока`
- `port/src/sound/index.ts` — `case 'slider': { // cVOSlider::vslot2 0x82ceee0: PlayLoop, пока тащат ❓ громкость — как у кнопки`
- `port/states/built/sound.ts` — `'петли ${a.file}.wav (Ambient 204 — умолчание FUN_0817b410 📖). Имя местности по файлу ❓.',`
- `port/states/built/sound.ts` — `'(fopap.wav), выезд боковой панели (slider3 100/100 петлёй ❓ анимации в порте нет).',`
<!-- ❓ в коде: конец -->

#### Не выяснено

- Сколько кадров живёт `cWallDestruct` (громкость `walldest` по положению) — этап 23 / миссии.
- Выезд боковой панели: в порте анимации нет (п. 24) — звук не подключён до появления анимации (предложен отдельный этап).
- Приказ правым щелчком в дальнем виде — в порте нет (этап 8), отклики parancs в дальнем виде не сверены (build-1).
- Порядок людей в выделении рамкой у эталона (order-1) — не объяснён (scenarios.md «Осталось» п. 1).
- Что делает кнопка без звука (`SetSoundSrv` не вызывался) — перечень кнопок без звука не составлен.
- Значения громкости/панорамы против эталона — сверены сценариями (заход 3Б, [scenarios.md](../../21-sound/out/scenarios.md)).

<a id="этап-22-music"></a>

## Этап 22-music

Источник: [`stages/22-music/out/assumptions.md`](../../../stages/22-music/out/assumptions.md).

### Допущения этапа 22 (музыка)

Один файл на этап: логика `cCDPlayer` (разбор — [`music-code.md`](../../22-music/out/music-code.md), журнал эталона — [`oracle-cdlog.md`](../../22-music/out/oracle-cdlog.md),
сверка — [`scenarios.md`](../../22-music/out/scenarios.md)), источник музыки и проигрыватель ([`music-source.md`](../../22-music/out/music-source.md)), сборка (страница игры,
Settings, «нет музыки», лаборатория). Метки: ✅ эталон, 📖 код, ❓ предположение / решено без человека.

#### Ручное (не выводится из кода)

- Подписи мест вызова (какой экран зовёт `FUN_081a3a70` с каким режимом) и тексты окон `FUN_0820f500` — набраны в
  `src/extract.ts` (`SITES`, `noMusicWindows`); числа (режим, дорожки, адреса) — из дизассемблера. Подписи сверены с эталоном для
  меню, заставки, провинции, боя, Realm ✅; окна миссий (брифинг — режим 2, `mission03_info`/`missionSpain_info_*`/`gameover_*` — без
  смены) — только по коду 📖.

#### ❓ Логика cCDPlayer — предположения и несверенное

1. **Привод «есть» всегда** (`VM_GetCDRomName() ≠ 0`): в оригинале без CD-ROM выбор выходит до Rnd (ГСЧ не тратится). В порте нет
   музыки — немой проигрыватель, логика та же (ГСЧ тратится), на игру не влияет (свой ГСЧ cCDPlayer).
2. **Немой проигрыватель** (`muteMusicPlayer`) — «бесконечные» дорожки: перевыбора по концу дорожки нет. С музыкой конец узнаётся
   опросом, как в оригинале (`actualTrack` проигрывателя Б).
3. **Опрос ровно раз в 5 с** от создания `CdMusic`; у оригинала 50 × `Sleep(100 мс)` по реальному времени, ✅ период 5.005–5.015 с
   (накладные); порт накладных не моделирует — момент перевыбора после конца дорожки может отличаться на доли секунды за минуты.
   В сверке со сценариями опросы берутся в моменты эталона.
4. **Громкость музыки порта** (`CdMusic.volume`, 0…1) — своя настройка порта: в оригинале ползунок CD volume создан, но не показан,
   CDROMVOLCTRL игра не шлёт ✅ (ни в одной записи; CDROMVOLREAD при открытии Settings — шлёт, порт нет: ни на что не влияет), а будь показан — `(v >> 8) & 0xff` дал бы только 0 📖. Как громкость ложится на
   звук и где хранится — у сборки/Б.
5. **Ролики** не играем: `FUN_0817bbe0` (ролик найден → `cCDPlayer::Stop`, режим 4) в порте не вызывается; в эталоне ролики
   спрятаны, так что и там Stop не бывает ✅ — совпадает. С роликами оригинал после ролика молчит до смены экрана ❓ (не моделируется).
6. **Окна миссий** (брифинги — режим 2, `FUN_0820f500` — без смены) — только по коду 📖: в записях эталона только заставка Prophecy.
   Связка «событие `missionInfo` → экран музыки» — `musicScreenOf(…, { window })`, подключает сборка.
7. **Бой в провинции** сверен на чужом воине, созданном консолью (`man swordsman 1 1`, hostilesPresent) ✅; ветка battleSituation без
   hostilesPresent — только по коду 📖.
8. Эмуляция CD эталона дорабатывалась (`THEO_CD_TIMEEND=1`, «Входящие» этапа 0): конец дорожки в записях — по часам подмены
   (`nsec·1000/75` мс), не по звуку; у настоящего привода — так же по позиции ❓.

Платформенная часть: чисел баланса нет, эталон не нужен. Ниже — решения, принятые без источника в коде игры, и то,
что не проверено в браузере (Playwright — за сборкой).

#### Источник музыки и проигрыватель — сверено
- ✅ `raw/audio/track02..08.wav` = дорожки образа `THEOCRACY_DISC2.mdf` побитно (PCM по таблице `.mds`); таблица `.mds`
  порта = `mds2tracks.py` этапа 0 (`cdtracks.txt`) — тесты `music-formats.test.ts`, `music-import.test.ts`.
- ✅ Длительность сжатых Opus (гранула − pre-skip) = длине PCM с точностью < 1 мс (тест).

#### ❓ Источник музыки и проигрыватель — решено без человека
1. **Кодек сервера — Ogg Opus 96 кбит/с VBR** (`opusenc`, comp 10). Битрейт — выбор (прозрачно для стерео музыки), не из игры.
2. **Узнавание дорожки:** содержимое важнее имени (точная длина WAV/FLAC, длительность Ogg ± 0,25 с; допуск — половина
   наименьшей разницы длин дорожек диска 1,33 с с запасом); имя — запасной путь.
3. **FLAC сверяется по MD5 из STREAMINFO** (его пишет кодировщик), без декодирования в браузере: файл с верным MD5 и битыми
   кадрами пройдёт как `ok`. FLAC без MD5 (нули) — `approx`.
4. **Ogg/Opus/Vorbis — только длительность** (`approx`, «не сверено побитно»): с потерями побитно сверить нечем.
5. **Несовпавшие дорожки хранятся и играют** (`bad`), как несовпавшие файлы игры в `upload.ts`; отчёт их называет.
6. **`.bin+.cue`:** дорожка — от INDEX 01 до начала (INDEX 00) следующей; pregap не входит (как в `.mdf` и `raw/audio`).
   Рипы «с приклеенными к предыдущей дорожке паузами» дадут `bad` по sha256 (длина другая) — играть будут.
7. **Образ без разметки** (`.mdf` без `.mds`, `.bin` без `.cue`) режется по таблице манифеста только при размере, равном
   известному образу (765 053 856 байт); иначе — отвергнут.
8. **Образ хранится как WAV-дорожки** (заголовок + срез), не целиком: 226 МБ вместо 765 МБ в IndexedDB.
9. **Проигрыватель на `<audio>`, не `decodeAudioData`:** потоково, без ≈ 100 МБ Float32 на дорожку в куче.
10. **Автозапуск:** до первого жеста музыка не играет; `play` запоминает дорожку, `unlock` начинает её **с начала**
    (CD оригинала к этому моменту уже играл бы — позиция до жеста теряется).
11. **Громкость 0…255 линейно** в множитель 0…1 (`gainOf` подменяется — уточнит логика по `CDROMVOLCTRL`).
12. **Свой AudioContext для музыки** (рекомендация сборке): микшер эффектов работает на 22050 Гц, музыка через него
    потеряла бы качество CD.
13. Нет дорожки → `onMissing` зовётся на каждый `play`; «сказать один раз» — забота сборки.

#### ❓ Источник музыки и проигрыватель — не проверено
- `music-idb.ts` в настоящем браузере (Chromium) — проверен Playwright `tests/e2e/music-user.spec.ts` (загрузка, перезагрузка, «забыть»); другие браузеры — нет.
- **Safari:** Ogg Opus в `<audio>` — только в новых версиях (❓ Safari 18.4+); в старых сервер-музыка не заиграет →
  `onerror` → «музыки нет». FLAC и WAV Safari играет. Запасной кодек (AAC/MP4) не делался.
- Перемотка/повтор `<audio>` по blob:-адресу и по Range сервера — проверено только на подделке и `curl` (206 отдаётся).
- Перетаскивание папки с музыкой (`pick.ts` для музыки) не делалось: `filesAsMusic` принимает `File[]` из `<input>`.

#### ❓ Сборка (страница игры, Settings, «нет музыки», лаборатория) — решено без человека

1. **Ползунок громкости музыки в Settings** (критерий 9). В оригинале ползунок «CD volume» создан, но не добавлен в окно
   (`FUN_08166950`: место `(0x58, 1)` — 0x8167cd4, это верхняя рамка окна, заготовка; `SetRange 0…0xff` — 0x816820b; подпись
   `gamesettings_cd` = «CD volume» есть в локали, `Paint 0x816ae10` её не рисует 📖). Место оригинала негодно (на рамке, над
   заголовком), поэтому порт ставит ползунок **под флажком CD Tracks**: x = 0x58 (как у трёх ползунков), y = 0xe2, подпись «CD volume»
   на 15 выше, Low/High — в строке ползунка, как у Soundfx (`MUSIC_SLIDER`, `port/src/view/panels/realm/settings.ts`) ❓. Окно в Realm
   и в провинции — одно. **Расхождение с кадром эталона:** область `MUSIC_AREA` (подпись, Low/High, ползунок) у оригинала пуста;
   сверка окна Settings с эталоном (`tests/panels-v2-settings.test.ts`, набор v2-modal) её пропускает, остальное окно — 100 %.
   Ползунок показывает только приложение (сессия подставляет громкость при открытии окна); виды лаборатории `realm-settings` и
   кадры этапа 14 рисуют окно оригинала — без него.
2. **Значение громкости** — 0…255 (предел ползунка оригинала), меняется сразу при перетаскивании (как Soundfx — Notify сразу);
   хранится **по OK** своим файлом порта `.musicvolume` (1 байт) в том же хранилище, что `.gamesettings` (IndexedDB
   `theocracy-saves`); родной `.gamesettings` не меняется (78 байт; громкости CD в нём нет — music-code.md §6). Читается при запуске
   страницы (громкость и в меню) ❓.
3. **Умолчание громкости — 255** (полная): у оригинала громкость CD задаёт привод (CDROMVOLCTRL игра не шлёт ✅); 255 — максимум
   ползунка ❓. Шкала — линейная (0…255 → множитель 0…1 на Gain) ❓.
4. **«Нет музыки» — одна строка под игрой** (`#music-note`, вне canvas, кадр 800×600 не трогает), за запуск страницы — один раз:
   источник пуст (сервер без `/music/`, в «принеси свои» ничего не загружено) или дорожка не играется (`onMissing`). Оригинал без
   CD-ROM ничего не пишет (`FUN_081a3b80`: `VM_GetCDRomName() = 0` → выход молча 📖) — сообщение — решение порта по критерию 9.
5. **Дорожки нет / не играется** — для логики как у немого проигрывателя: дорожка «играет» бесконечно (`cdPlayerOf`: статус
   `error` → номер дорожки), перевыбора раз в 5 с нет — ГСЧ cCDPlayer тратится как без музыки (п. 1–2 логики) ❓.
6. **Автозапуск:** до первого жеста (щелчок/клавиша) логика считает, что дорожка играет (как CD, который молча крутится); жест
   запускает её **с начала** — позиция до жеста не считается (п. 10 источника). `?mute` — проигрыватель не разблокируется
   (журнал CD идёт, звука нет).
7. **Свой AudioContext музыки** (частота по умолчанию), не микшер эффектов 22050 Гц (п. 12 источника).
8. **Принесённая музыка в режиме «принеси свои»** — блок «Музыка» под игрой (и рядом с экраном загрузки файлов игры, пока его не
   прошли); после загрузки новых дорожек проигрыватель меняет источник и останавливается, логика на ближайшем опросе (≤ 5 с)
   выбирает дорожку заново (у оригинала такого действия нет) ❓. В режиме «файлы с сервера» блок только показывает источник.
9. **Экран музыки окон порта:** окно итогов боя, Load/Save, окно конца партии, окна `FUN_0820f500`, окно целей
   `cVOMissionObjective` — `null` (свой модальный цикл без `FUN_081a3a70` 📖); окно целей и момент, пока окно миссии ещё грузится, —
   по коду не разобраны ❓ (считаем «не трогает»). Бой в провинции — `hostilesPresent` (как окно выхода, этап 14) ∨
   `battleSituation` модуля боя (`Province.combat.battle.situation`; на заглушке боя — нет).
10. **Лаборатория, вид «музыка»:** часы опроса — такты лаборатории (`dt` адреса), не настенные; меню, заставка, окна миссий,
    флажок CD Tracks, громкость и длины дорожек — из сценария состояния (`states/built/music.ts`), их нет в состоянии партии;
    в браузере длины дорожек — из манифеста музыки (`samples / 44100`), если дорожка есть в источнике, иначе «бесконечны».

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/app/music.ts` — `/** Умолчание: полная громкость — привод играет CD на своей громкости (CDROMVOLCTRL игра не шлёт ✅) ❓. */`
- `port/src/sound/music.ts` — `// VM_GetCDRomName() ≠ 0 — привод есть (в порте всегда: нет музыки — немой проигрыватель) ❓`
- `port/src/sound/music.ts` — `/** Громкость музыки порта 0…1 — прямо проигрывателю (в оригинале CD volume недостижим ❓ §6). */`
- `port/states/built/music.ts` — `'недостижим ❓ §6): журнал CD тот же, проигрыватель молчит.', build: fresh },`
<!-- ❓ в коде: конец -->

<a id="этап-23-mechanics"></a>

## Этап 23-mechanics

Источник: [`stages/23-mechanics/out/assumptions.md`](../../../stages/23-mechanics/out/assumptions.md).

### Этап 23 — допущения

Пометки: ✅ сверено в эталоне, 📖 только по коду, ❓ предположение. По механике — свой раздел; в конце — перечень «❓ в коде»
файлов этапа (`npm run gen:assumptions`).

#### Wonderbow (цикл оружейной Hall of Wonders)
Разбор — [wonderbow.md](../../23-mechanics/out/wonderbow.md), сверка — [scenarios.md](../../23-mechanics/out/scenarios.md) «Wonderbow» (3 сценария, 11 вех, разница 0;
числа панели в конце каждого — как у эталона). Закрывает E10 этапа 7.

Сверено в эталоне ✅: шаг itemTime/рабы (2 и 4 суток), единица дерева за шаг из запасов провинции, нет дерева — шаг
теряется (woodUsed стоит), 50-я единица → 5 рабов гибнут (сначала внутри здания, потом назначенные снаружи по порядку
одиночек), Wonderbow — новый человек касты 40 без места (+0xfc 2, +0x100 — оружейная, HP/характеристики касты), сброс
woodUsed/slavesUsed; рабов меньше рецепта — гибнут все назначенные, slavesUsed остаётся, цикл стоит; без рабов workTime не
копится; поля сохранения [slavesUsed, woodUsed, 1, workTime]; Days left «----» (без рабов / без дерева) и число (180),
«не хватает рабов», «дерева осталось», «в провинции», «работает».

Только по коду 📖 (в сценариях не встретилось):
1. Дерево со склада самой оружейной (`stock[2] ≠ 0` → have−1, added−1, Building_TakeStock) — в сценариях склад оружейной
   пуст (носильщики кладут дерево только в открытой провинции).
2. Носильщики оружейной — `WOOD_TRANSPORT_PERCENT` (Armourer_InitCommon 0x827e9c0); раньше в порте 0 ❓. Сколько людей
   внутри после входа в провинцию — поле ходьбы (этап 7, «кто внутри» не сверяется): у эталона на панели «3(5)» через
   несколько секунд после входа.
3. Шаг считается один раз на вызов по рабам на входе — за сутки он один, разница видна только при нескольких сутках за
   кадр (шкала до упора).

Предположения ❓:
1. +0x18c — смысл не разобран: конструкторы (и загрузка, после чтения потока) пишут 1, чтения не найдено. Порт хранит 1.
   Грозит: ничем (поле не влияет на найденный код).
2. Шаг 0 (`itemTime < рабов`) — у оригинала вечный цикл; порт выходит. При selap (480 ч) не бывает.
3. Гибнущие рабы — без предметов и вне отряда (Man_Die ещё роняет предметы и выводит из отряда — порт этого не делает).
   Грозит: только если раб с предметом (у рабов предметов нет).
4. Порядок «людей внутри» (+0x90, массив мест): у оригинала вошедший занимает первое пустое место, у порта — в конец списка.
   Грозит: другой раб гибнет первым, если внутри больше рабов, чем нужно на изделие, и они входили в разном порядке.
5. Направление и начальная сытость Wonderbow — ГСЧ (два Rnd cMan::cMan): в сверке берутся у эталона (как у новорождённых
   этапа 7) — номер вызова ГСЧ у эталона по сохранению не восстановить.
6. «До» сценариев собрано портом поверх сохранения эталона (назначение — функция `assign`, как стрелка панели; двое внутри и
   woodUsed 48, обнуление дерева — подмостки); эталон его грузит без ошибок (Loading OK, журнал чист).

#### Дракон (М6: cDragon, cDragonBall, cDragonSplash)
Разбор — [dragon.md](../../23-mechanics/out/dragon.md), сверка — [scenarios.md](../../23-mechanics/out/scenarios.md) «Дракон» (4 сценария эталона, 2 247 шагов дракона, 146
шаров, 180 взрывов, 10 выборов цели, 8 взрывов с гибелью, гибель дракона и успех М6 — 0 расхождений). Закрывает «Дракон — нет» этапов 12 и 13.

Сверено в эталоне ✅: появление (консоль — клетка под курсором; М6 — (35,35), заход в первом кадре); весь автомат show → fly →
attack → fly → hide → none покадрово (места, скорости, кадры анимаций, шаги, «долетел» < 7 при кадре fly 0, лишний шаг у
42-кадровых show); точки полёта (вектор (96, 60) во float: атака ⌊120·u⌋, fly ⌊315·u⌋, show ⌊41·5·u⌋ — **Ghidra ошибалась**,
см. scenarios.md); выбор цели (счётчики людей клетки карты, плотность ·100000/d², строгий максимум) = печать игры; Rnd
дракона — направление ⌊4·Rnd⌋ и задержка ⌊30 + 131·Rnd⌋ — найдены в потоке ГСЧ своих кадров (11 + 3); шар (кадр 20 атаки,
смещение по направлению, шаг остаток/шагов, долетел < 2) и взрыв (гибель на кадре 10, конец на 22); гибель — все живые в
радиусе ⌊√d²⌋ < 11 клеток людей (8 наборов погибших = порт); кольцо внутри пещеры в .tsg дракона не убивает (флаг — вход);
**гибель дракона и успех М6** (m6-kill): вход кольценосца в пещеру → в том же кадре Check: дракону клетка пещеры − 1 по x и
направление 3, +0x44 := 0 → следующий кадр: complete 1 и анимация die в клетке пещеры → через 26 кадров после приказа
дракона в ufoList нет.

Только по коду 📖 (в эталоне не встретилось):
1. (снято: смерть дракона и успех М6 — ✅ m6-kill.)
2. Случайный сдвиг цели (людей на карте нет или цель «совпала» с местом — сравнение клетки с пикселем, так в коде), 2 Rnd, и
   вечное висение у точки ухода после захода без людей (+0x14 не меняется).
3. Обход ufoList: вставленный в шаге 11 шагает в этом же кадре, если вставивший не последний (у эталона дракон всегда был
   последним — шар ждал кадра ✅).
4. Порядок гибели в отряде (погибший подчинённый уходит в одиночки — обход подчинённых командира обрывается).
5. Звуки: id 0x1d/0x1e/0x1f ↔ dattack/dragon/ddeath — по таблице сэмплов (сверка id ↔ файл по cWallDestruct и cBullet).
6. Счётчики людей клетки карты (+6) — люди на карте (Man_PlaceOnMap/снятие), не в здании, не призраки, племена 0…7: в
   записях число «Found N man» = порт во всех 9 решениях ✅, но кто именно не в счёте (в здании, умирающий) отдельно не
   проверялся.

Предположения ❓:
1. Кольцо «вошёл в пещеру» — порт ловит вошедшего с прошлой проверки (проверка каждый кадр); у оригинала флаг ставит сам
   вход (vslot51). В m6-kill вход и приказ смерти — в одном кадре и у эталона ✅, как и у порта (вход — шаг людей, проверка —
   шаг 13). Грозит: ничем, пока между входом и проверкой нет кадра без проверки.
2. Человек, лежащий в .tsg внутри пещеры, у оригинала при входе в провинцию оказывается на карте у пещеры (✅ m6-ring) —
   у порта остаётся внутри (это вход в провинцию/расстановка, не дракон). Грозит: дракон у порта его не видит (не цель, не
   гибнет); на успех М6 не влияет (флаг кольца не ставится ни там, ни там).
3. Состояния лаборатории: постройки 43 — игроку (как после взятия ❓ — Province_ChangeOwner); без этого человек идёт к
   пещере захватывать, а не входить.
4. Камера на пещеру при смерти дракона (prov vslot +0xd4, FUN_081d8970, FUN_081e74d0 в Check) — вид, в порте нет.
5. Кадры вида дракона, шара и взрыва с кадрами эталона не сверены (палитра — своя у .spn, как у снарядов).
6. +0x64/+0x68 (⌊5·u⌋ со знаком, ✅ значения) порт не хранит — в коде их не читают.

#### Лодка (испанцы: cPunt)
Разбор — [punt.md](../../23-mechanics/out/punt.md), сверка — [scenarios.md](../../23-mechanics/out/scenarios.md) «Лодка» (3 сценария: ufoList при 6 входах, puntChecked в
4 сохранениях, корпус на 6 кадрах — 0 расхождений; тень и всё окно карты в 15 и 32 — пиксель в пиксель). Закрывает «Лодка
испанцев (cPunt) … не рисуется» этапов 12 и 13 (условие vslot +0xe0 = realMode, `puntChecked` — разобраны).

Сверено в эталоне ✅: высадка ставит `puntChecked` провинции высадки (только её), лодки на Realm нет; при каждом входе в
провинцию с флагом — одна лодка (после выхода и входа — снова одна), в 5 — флаг без лодки; точки 15/25/32; кадр 0, число
кадров анимации 1 (лодка неподвижна); корпус — ключ, тень — вычитание, корпус раньше тени; флаг в `.tsg` переживает выход
и сохранение; строки «Punt added to province pixel(x,y)».

Только по коду 📖:
1. Лодка сразу при высадке, если игрок в провинции высадки (realMode при Fire) — у оригинала не бывает (сутки идут только на
   Realm), в порте — тоже; проверено тестом функции.
2. Лодку никто не удаляет, кроме выхода из провинции (`FUN_0817a480` не зовётся) — в записях за 3 с и после выхода/входа так.
3. Звуков нет (punt.md §6).
4. Порядок в ufoList: лодка встаёт в конце входа — порт рисует её первой в списке (снаряды и заклинания позже). Снаряда над
   лодкой в записях не было.

Предположения ❓:
1. Кадр +0xc конструктор не ставит (свежая память — 0 во всех 6 входах эталона); порт — 0. При одном кадре анимации не важно.
2. Модуль миссий ставит лодку при входе и вне Prophecy (проверки сценария у `FUN_081ed050` нет; флаг в других сценариях не
   ставится — некому). На заглушке миссий лодки нет.
3. Камера при входе (вне лодки): эталон ограничивает сохранённую камеру `BoundCoord1`, порт — нет; заметно только на
   правленых `.tsg` → «Входящие» этапа 6. Состояния `punt-*` ставят камеру уже в границах (значения эталона).
4. Птицы `cBird` над лодкой и анимация воды (тень вычитается из воды) — у порта нет (этап 25); в 25 корпус расходится на
   пикселях птицы (< 1 %), тень — на воде.

#### Молния (Spears of Lightning: cLightningUFO)
Разбор — [lightning.md](../../23-mechanics/out/lightning.md), сверка — [scenarios.md](../../23-mechanics/out/scenarios.md) «Молния» (3 боя × 2 повтора: 13 молний, 221 шаг —
0 расхождений; люди и молнии кадр в кадр до конца в 5 записях из 6, в шестой — до «переминания» после боя, ГСЧ). Закрывает
I18 этапа 8 («`cLightningUFO` — не сделано») и «Молния копий … — нет» сводки этапа 13.

Сверено в эталоне ✅: молния — объект ufoList (vtable 0x839c680); рождается при каждом ударе владельца Spears of Lightning —
ближнем и при **вылете** копья (перед копьём в списке, в клетке, где цель была при броске); точка — точка клетки людей цели;
на конец кадра рождения — кадр 1; живёт до кадра 17, удаляется на 18-м шаге; число молний = числу печатей
`MI_SOF:Special Hit`; урон, ход боя и ГСЧ — как без молнии (HP людей порта = эталону во всех кадрах); предмет даёт ATT +50
(bonus `[0,0,50,0]`).

Только по коду 📖:
1. Молния от заклинания владельца (vslot4 с видом 2 в `Man_TakeSpellHit`) — копья носят только копейщики (касты 1, 34), жрецом
   владелец не бывает; ветка — юнит-тест.
2. Телепорт: молния в старой клетке при приказе (FUN_080a9bb0) и в новой при переносе (ветка mode 9); при «Teleport is
   unsuccessful» — только первая. Эталоном не снималось.
3. Звука нет (lightning.md §5). При входе в провинцию ufoList очищается — молний не остаётся.
4. Где предмет в Prophecy — `init.dat`: герой-копейщик племени 1, провинция 31 (✅ файл, не игра).

Предположения ❓:
1. **Режим вывода** кадра — сложение (как у заклинаний этапа 9): вывод SPR3 поверхностью libmvos не разобран; кадры экрана
   эталона показывают вспышку без тёмного фона, сложение к ним ближе ключа (lightning.md §6), пиксель в пиксель не сверено.
2. Состояние `lightning-melee` — своё (клетки не с эталона); `lightning-duel`/`-crowd` ставят людей сразу (у эталона враги
   появились консолью через 124 кадра после входа) — молнии в лаборатории в другие кадры и клетки, чем в записях.

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/app/dragon-view.ts` — `//   cDragonSplash::vslot3 0x8178e60: кадр +0x10 splash.spn в точке +0x14/+0x18 📖 (палитра — своя у .spn ❓ как у снарядов).`
- `port/src/app/lightning-view.ts` — `//     paintMissiles берёт палитру спрайта сама. Режим вывода — сложение ❓ (кадр эталона: вспышка без тёмного фона; с ключом`
- `port/src/combat/dragon.ts` — `// кадра (как снаряды, missiles.ts). Разбор — stages/23-mechanics/out/dragon.md; пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/combat/lightning.ts` — `// stages/23-mechanics/out/lightning.md; пометки: ✅ эталон / 📖 код / ❓ предположение.`
- `port/src/economy/armoury.ts` — `// каста 40). Разбор — stages/23-mechanics/out/wonderbow.md. Пометки: 📖 код, ✅ эталон, ❓ предположение.`
- `port/src/economy/armoury.ts` — `/** +0x18c: оба конструктора (и после чтения потока) пишут 1 📖 0x827e790, 0x827e8c0; смысл не разобран ❓. */`
- `port/src/economy/armoury.ts` — `*  +0x100 = здание, места нет, из людей здания вон), затем снять с работы (vslot61) 📖. Предметов у раба нет, отряда нет ❓. */`
- `port/src/economy/armoury.ts` — `if (step === 0) return; // в оригинале — вечный цикл (itemTime < рабов); при selap не бывает ❓`
- `port/src/missions/descr/m06.ts` — `*  проверки / Start) ❓ (проверка — каждый кадр, войти и выйти между двумя нельзя). */`
- `port/src/missions/descr/m06.ts` — `// камера на пещеру (prov vslot +0xd4, FUN_081d8970, FUN_081e74d0) — вид, в порте нет ❓`
- `port/src/missions/punt.ts` — `/** Объект cPunt: +0x10/+0x14 точка, +0xc кадр (конструктор его не ставит ❓ — в порте 0). */`
- `port/states/built/dragon.ts` — `for (const b of p.buildings) b.tribe = PLAYER; // как после взятия 43 ❓ (постройки — игроку: в чужую пещеру человек не входит, а идёт захватывать)`
- `port/states/built/dragon.ts` — `'возвращая внутрь только работников (Building_CanTakeWorker ❓ — порт держит работника, где был), — с этапа 37 так и порт.',`
- `port/states/built/lightning.ts` — `*  Man_RecalcStats (новичок, качество племени) ❓ — как states/built/combat.ts. */`
- `port/states/built/lightning.ts` — `recalcStats(m, s.save.game.tribes[tribe]?.unkRect ?? [100, 100, 100, 100], P); // число: качество 100 %, если записи нет ❓`
- `port/states/built/lightning.ts` — `description: 'Своё (не с эталона ❓ клетки): копейщик на (120,242), мечник племени 1 рядом на (121,242) — копья не бросаются ' +`
<!-- ❓ в коде: конец -->

<a id="этап-24-ui-tails"></a>

## Этап 24-ui-tails

Источник: [`stages/24-ui-tails/out/assumptions.md`](../../../stages/24-ui-tails/out/assumptions.md).

### Этап 24 — допущения

Каждый кусок — свой раздел. Пометки: ✅ сверено с эталоном / 📖 только по коду / ❓ предположение.

#### Кусок А — окно еды Province Info, Days left оружейной

Снято (было ❓ у этапов 14, 15): `info.food.*` теперь считает экономика — `FoodWindow_RecalcBalance` 0x808a560
(`port/src/economy/food-window.ts`); «полоса на 1 пикс. левее» объяснена кодом `cGD::Frame` (libmvos 0x88390): при длине 0
VLine (x + w − 1) ставит точку в x − 1. Маска полос еды в кадровых тестах Province Info снята.

| Что | Как в порте | Статус |
|---|---|---|
| Длина полосы `ROUND(v·46)` | к нулю (`trunc`): Paint ставит в слово управления FPU RC = 11 (`CONCAT11(0xc, …)`); кадры: 0,214 → 9, 0,108 → 4, 0,324 → 14, 0,75 → 34 | ✅ |
| Точность | x87 считает произведения выработки на CORNSTRENGTH в long double, порт — в double; расхождение в последнем знаке может сдвинуть полосу на 1 пикс. только при v·46 ровно у целого | 📖 (не встречалось) |
| Ветви с мясом (выработка мяса > 0) | по коду; в сохранениях эталона мясо не добывают ни разу (сканированы все .tsg work/), кадров нет | 📖 не сверено |
| Строка ягуаров (ветви «люди + ягуары», «все трое», «только животные») | по коду. Кадров нет: в сохранениях эталона ягуаров у игрока нет, а консоль `man jaguar 0 N` в провинции начинает бой («Battle situation begin») — выйти в Realm к Info нельзя (прогон f24-jag, `work/24-ui-tails/food/f24-jag/game.log`) | 📖 не сверено |
| Ветвь «люди + ламы» | кадры e7-lama (v < 1), f24-green (v ≈ 1,08, зелёная), f24-cap (потолок) | ✅ |
| Зелёная полоса (v ≥ 1), потолок 0x5c | кадры f24-green / f24-cap (selap CORNSTRENGTH 600 / 6000) | ✅ |
| Едоки: член отряда — только у живого лидера; каста — поле +0xb3 (`casteField`) | по коду; в сохранениях эталона отрядов с мёртвым лидером нет | 📖 |
| Окно пересчитывается при открытии Info (ctor 0x808a140) и в FUN_0807b7e0 | порт считает число на каждом кадре из состояния; в открытом Info время Realm заперто — то же | 📖 |
| Days left оружейной | этап 23 (`armouryDaysLeftOf`, vslot64 0x827f830); здесь только сверка кадрами wb-* | ✅ поле; остаток панели вне поля (кто внутри, MIB) — расхождение симуляции, не вида: «Входящие» этапов 7 и 23 (`scenarios.md`, кусок А) |
| Состояния `food-*` | подмостки: рабы → ламы/ягуары правкой касты (как консоль `man lama|jaguar`), лишние люди убраны из списков | сказано в описании |

#### Кусок Б — предупреждения cWarningMsg, подтверждение «понизить» (критерии 3, 4, 7)

Снято (было у этапов 7, 14, 16): предупреждения наместника, «нет рабов для обучения», cWarningMsg вместо окна приказа
(+0x400fa — недостижимо в Prophecy), полоса сообщений; «понизить» — уже сделано этапом 16 (В1). Таблица всех вызовов —
`scenarios.md`, кусок Б.

| Что | Как в порте | Статус |
|---|---|---|
| Полоса: место, шрифт, прокрутка, истечение, часы +10 за кадр провинции | `app/msgbar.ts`, `view/province/msgbar.ts` | ✅ кадры и память эталона |
| Подсказка под курсором (+0x78, +0x7c) в той же полосе; строка «NULL» | рисует кусок В (`msgBarHover`); «NULL» не рисуется (как Paint) | ✅ кадры куска В |
| Полоса новая при каждом входе в провинцию, часы общие | `msgBarEmpty(часы)` в `enterScreen` | 📖 (cVOProvince создаёт, FUN_0818d640 чистит) |
| Счётчик обучения: новая партия — 0; загрузка из главного меню (case 4) — −1 (подсказок нет); загрузка из партии — идёт дальше; выход в меню — −1 | `session.tutor` | 📖 (cApplication::Start case 1 / 4); загрузка из партии ❓ |
| Флаг provmsg_1/2 сбрасывает любое успешное назначение (vslot60), в т. ч. наместником | порт видит назначения по разнице за кадр в открытой провинции (наместник раздаёт только в Realm) | 📖 |
| Наместник: VM_GetFrameCounter — кадры провинции порта | `governorWarning(…, provinceFrames)` | ❓ (счётчик libmvos не разобран; в провинции кадр = 83 мс) |
| Наместник: вызовы AssignMan/UnassignMan — по изменениям workBuilding за кадр, в порядке списка одиночек | `workChanges` | ❓ порядок внутри кадра (важен только при двух за кадр — предупреждение одно) |
| Наместник (warning_governor1), «нет рабов для обучения» (warning_noslaveedu) | по коду (таблица) | ✅ кадры эталона (`src/warn_frames.py`, полоса 100 %); governor2 (школа при Education Centre) — 📖 |
| Мана, предметы, GROUP, «в постройку», «+» касты, капитуляция, Province Info чужой | по коду (таблица) | 📖 кадров нет |
| GROUP: у оригинала только у игрока; событие боя без племени | ключ ставится всегда | ❓ |
| «+» касты: обход отрядов перед одиночками в 0x80e1f70 | только одиночки игрока | ❓ |
| «В постройку»: посланные — выделенные не внутри этой постройки (оригинал пропускает тех, кто уже идёт сюда) | `tooManyToBuilding` | ❓ |
| Province Info из Realm по чужой провинции: строка в полосу Realm | полосы Realm порт не рисует (вид этапа 6) — текста нет | не сделано (полоса Realm — вне этапа) |
| Province Info — своя полоса (FUN_0818c8f0 внутри 0x807b7e0) | не моделируется: сообщений в неё нет, кроме чужой провинции (окно тогда не открывается) | 📖 |
| `warning_nomantype` (выбор по касте клавишами FUN_081e1aa0) | выбора клавишами в порте нет — предупреждать нечего | не сделано (ввод провинции, вне этапа) |
| Состояния `msgbar-*` | наместник — правкой касты раба (как консоль `man governor`), Education Centre — `upgraded = 1`, пирамида — `special-pyramid-slaves` + educateCount = рабам | сказано в описании |

#### Кусок Д — выезд боковой панели (критерий 9)

Механика — `port/src/app/side-slide.ts` (разбор — в шапке файла и `scenarios.md`, «Кусок Д»). Снято допущение этапа 14
(`stages/14-panels/out/assumptions.md`: «Выезд боковой панели … сразу конечное место») и этапа 21 (п. 24, «анимации нет —
звук не подключён») — записано во «Входящие» их `STAGE.md`.

| Что | Как в порте | Статус |
|---|---|---|
| Шаг ±15 пикс./кадр, путь 160, остановка кадром позже последнего шага | `slideFrame` по vslot2 0x080fd1e0 / 0x080bfff0 | ✅ build-1: окно 785…640 на pf 105–115, стоп slider3 на 115 |
| Звук: PlayLoop если не звучит + второй PlayLoop в первом кадре, Stop по приезде | `UiSound sidePanel` ensure/play/stop (FUN_081a3110/081a3070/081a30b0) | ✅ build-1 (ch 4, ch 5 was=4, stop ch 5) |
| Порядок в кадре: выезд → прокрутка/камера → кадр ядра | шаг в `AppSession.tickFrame` перед `shellProvinceFrame` (кадр 0x40 до cProvince::Do) | ✅ build-1: громкость фона pf 105 — по окну 785 |
| Шаг — раз в кадр провинции | у оригинала — раз в кадр экрана (сообщение 0x40); в записи build-1 кадры экрана и провинции идут 1:1 | ❓ при несовпадении частот (медленная машина) порт может ехать иначе по времени |
| С середины выезда — назад с того же места, без второго PlayLoop | `slideToggle` (FUN_080bf160: направление ^= 1) | 📖 не сверено эталоном |
| Мгновенно на место: вход в провинцию; сообщение 0x2d (смена вида, F1–F3, открытие сетки, постановка постройки) — вид 0/1 и панель была видна | `slideViewMessage` (FUN_080befe0 → FUN_080bf130 / FUN_080bf100) | 📖 |
| Вид 2: FUN_080bf100 ставит панель «уехавшей», а Province.panelToggle остаётся 1 | порт в виде 2 окна карты не рисует; выезд снят, окно — по `panel` (как было) | 📖 (на кадр не влияет; слушатель звука в виде 2 — как раньше) |
| Кнопки панели во время выезда — на промежуточном месте (сдвиг), ушедшие за край — нет | `panelInputRegions`/`panelCovers` со сдвигом | 📖 |
| Уезжающая панель едет с ребёнком (сетка, постройка, люди), но кнопок у неё уже нет (side.open = false сразу) | у оригинала уезжающая панель, пока видна, ещё принимает щелчки | ❓ (окно 12 кадров); кадр эталона уезда сверен только с пустой панелью людей |
| Украшение d2 (0x300, 0x209) — на месте поверх едущей панели | как в покое (CORNERS после панели) | ✅ кадры эталона (полоса панели 100 %) |
| Тесты кнопок панелей этапов 14–16, 19 | после открытия панели — `tests/lib/side-rest.ts` (панель сразу в покое, партия не двигается) | решено без человека: тестам важны кнопки, не время выезда |

#### Кусок Е — приказы и выделение в дальнем виде, `manSelect` (критерии 10, 11)

Код — `port/src/view/province/hit.ts` (рамки и попадание), `port/src/app/selection.ts` (набор SelectedMen),
`port/src/app/province-input.ts` (`provMouseUp`), `port/src/app/combat-orders.ts` (`ordersAtFar`), `port/src/app/shell.ts`
(`selSync`, выход), `port/src/app/session.ts` (приказ в дальнем виде, выход по концу боя). Команда `manSelect` — этапа 27
(`combat/orders.ts`), модуль магии и боя не правились.

| Что | Как в порте | Статус |
|---|---|---|
| Рамка человека в дальнем виде: x = mx·6 − (my нечётн. ? 3 : 0) + 3 + ⌊sx/5⌋ − 2, y = my·2 + ⌊sy/5⌋ − 3, 4×4 | `manRectFar` (FUN_080992d0) | 📖; ✅ косвенно: build-1 — те же 56 рабов, что у эталона (отклики строка в строку) |
| Рамка выделения в дальнем виде: клетка угла по полуклеткам сетки людей 6×4, строки от неё −2 ((h+1)>>1)+4, клетки от неё −1 (w+5)/6+2, пересечение ≥ 1×1 | `menInSelectionFar` (FUN_081de1f0); общий обход с ближним (`walkSelection`) | ✅ build-1 (состав и порядок откликов) |
| Человек под курсором в дальнем виде: 7×3 клеток от (col−1, row−2), живой, точка в рамке FUN_080992d0, последний по обходу | `manAtFar` (FUN_081dd990); видимость Man_IsVisibleToPlayer (туман, ≠ 2) — проверяется с этапа 33 (`sight`); клетка вне карты не проверяется ❓ | 📖; ✅ этап 33: сетка 8 × 8 вокруг мечника = эталону (`stages/33-feedback-3/out/records/oracle-hit.json`) |
| Набор SelectedMen: Add — в первую пустую ячейку, Remove — дыра, Clear; подчинённый при выделенном командире не добавляется, командирская каста снимает своих выделенных подчинённых; в постройке и мёртвые не добавляются; ёмкость 0x400 | `selAdd/selRemove/selSet` (FUN_081c03f0, FUN_081c0570, FUN_081c0840, FUN_081c0100) | 📖; порядок ячеек ✅ order-1, build-1 |
| Отклики на приказ — по ячейкам набора | приказ берёт выделенных в порядке набора (`selectedOwn` — по `sel`, а не по спискам провинции) | ✅ order-1: 41/41 по порядку (было: тот же состав, другой порядок — причина была в порте: порядок списков провинции, не положения людей) |
| Правый щелчок в дальнем виде: точка → мир ближнего (× 0x60/0x12, × 0x3c/0xc), клетка людей ⌊(8Y ± 5X)/160⌋, клетка карты DAT_0865a420; человек под курсором: предмет — подобрать, чужой (не игрок, не союзник 5, не 9) — атака, иначе — идти в его клетку; нет человека: постройка в клетке карты — «в здание», иначе — идти | `ordersAtFar` (FUN_081e0510 событие 2 → «труба» 0x19/0x1e/0x12/0x1a) | ✅ build-1: manToBuilding на стройку, 56 откликов; ветки «атака», «подобрать», «к своему» — 📖 |
| Условие атаки FUN_081c20c0 (набор выделенных племени) | не проверяется — атака, если кто-то выделен | ❓ |
| Постройка в клетке карты FUN_0813bde0 — первая по списку, чей след (`footprintCells`) содержит клетку | `buildingAtMapCell` | 📖 / ❓ из нескольких — первая |
| Щелчок в дальнем виде: человек — FUN_081dd990; иначе постройка в клетке карты (как в FUN_081e0510 событие 1: точка → ближний, клетка, DAT_0865a420) | `provMouseUp` (`farClickCell`) | 📖 |
| Ближний вид: щелчок по постройке — по пикселям картинки (было), у оригинала — по клетке карты | не менялось | ❓ (вне куска) |
| Заклинание правой кнопкой в дальнем виде | не делается (только ближний, этап 9) | ❓ не разбиралось |
| Оболочка шлёт `manSelect` при каждой смене списка выделенных (рамка, щелчок, Shift, снятие, выбор постройки, панели — `panelFired`, `panelRightUp`) | `selSync` в `shellInput` (`src/app/shell.ts`); набор — весь список (Clear + Add) | 📖 (оригинал меняет набор прямо в «трубе» 8/0xa/0xb/0xd/0xf); ✅ сцена «жрец в охране»; тесты ввода: рамка, щелчок, Escape, «−» касты и портрет в панели (`far-select.test.ts`) |
| Клавиши групп (Ctrl+цифра / цифра — «труба» 6/7, FUN_081bf900/FUN_081bf5d0) | в порте нет клавиш групп — нечего слать | ❓ вне куска |
| Смерть выделенного — ячейка пустеет без команды (флаг 0x80 снимает симуляция, `combat/fight.ts`) | `selPruneFrame` в кадре провинции | 📖 |
| Человек ушёл в постройку — из набора не снимается | так же | ❓ (у оригинала снятие при входе не нашли) |
| Выход из провинции снимает выделение (cProvince::vslot2 → FUN_081c0300 → FUN_081c0af0: Clear наборов всех 11 племён) | `manSelect []` игрока перед `leaveProvince` (Escape, кнопка, окно выхода) и после `leftProvince` (конец боя) | 📖; племена ИИ в порте не выделяются — Clear только игрока |
| Ячейки набора в оболочке, `selectedMen` — компактный список; если список задан извне (панели), ячейки — по списку без правил Add | `selSlotsOf` | ❓ панели выбирают людей по касте/списку — правила командира к ним не применяются |
| «Нельзя» в кадре нажатия (С11, cannot pf 212) | снято куском Г: проверка места — в обработке нажатия (`placeError` экономики из оболочки), как у оригинала | ✅ build-1 строка в строку; белый список С11 пуст |
| Стройка `epites2` (build-1, pf 1005) | кусок Е2: назначение в `manToBuilding` (экономика), очередь путей (бой), звук постройки — по людям на начало кадра | ✅ build-1 и трасса памяти (`scenarios.md`, кусок Е2) |
| Приказ «в здание»: подчинённый пропускается, если командир в наборе; у оригинала ещё условие vtable+0x98 командира | без условия 0x98 | ❓ |
| Звук постройки: число людей внутри на конец прошлого кадра (вместо «в момент прохода построек») | смена людей внутри в самом проходе построек того же кадра (выгон экономикой) так не видна | ❓ |
| Состояние `slide-hidden` (кусок Д): камера сдвинута на ширину панели (0xa0) — иначе совпадало с init.dat | lab-catalog требует отличия | решено без человека |

#### Кусок В — подсказка под курсором в полосе сообщений провинции (критерии 3, 4, 7)

Снято: этап 16 — «Полосу подсказок провинции порт не рисует — подсказка доступна как `button.help`» (рисует; NoPriest и emv —
кадрами этапа 16, полоса 100 %), «Подсказки наведения (help-текст в нижней полосе) не рисуются» — для экрана провинции
(Province Info — нет, ниже); этап 14 — то же для провинции; «„You must complete the mission!“ не рисуется» — снято куском В2.
**Не снято:** подсказки полосы Realm (вид этапа 6), маска полосы Province Info (ниже). Записано во «Входящие» этапов 14 и 16.
Подсказки элементов панелей (числа, блоки, портреты, окно выхода) — кусок В2 (ниже).

| Что | Как в порте | Статус |
|---|---|---|
| Когда ставится: сдвиг курсора или сообщений нет; +0x7c = 10; «NULL» — фон | `msgBarHover`, `msgBarShown` | ✅ кадры и память (15 + 3 кадра) |
| Порядок в кадре: подсказка после Process 0x40 | `msgFrame`: tick, затем hover | ✅ +0x7c = 10 между кадрами (память); видна ли подсказка 10 или 9 рисований после сдвига при сообщении — ❓ (кадра с сообщением и сдвигом нет) |
| Указатели строк (+0x80 сравнивает указатели) | `helpId`: ключ .sdb; кнопки панелей — id кнопки + текст; кувшин — свой буфер | 📖; две записи .sdb с одним текстом — разные строки ✅ по коду |
| Фокус = объект под курсором | прямоугольники: кнопки верхней полосы, кувшины 25×24, дата 0x48×0x14, драгоценности 0x50×0x14, фон верхней полосы, нижняя полоса, окно карты, боковая панель (со сдвигом выезда) | 📖; дерево объектов libmvos (порядок наложения, IsInFocus недоступных) не разобрано ❓ |
| Недоступная кнопка в фокусе (подсказка есть) | да | ✅ кадр pyr-empty-hint (серая Ceremony) |
| Элементы панелей (≈190 ключей HTLE_GT_*, HTLE_* — числа, значки, полосы) | сделано куском В2 (`button.help`, области `kind: 'help'`) | ✅ память эталона (кусок В2); что не сделано — там же |
| Человек под курсором | ближний вид — `manAt` (рамка касты; оригинал FUN_081dd510 обходит 7×3 клеток и проверяет туман FUN_08099a30), дальний — `manAtFar` | ✅ 3 кадра (имена); туман ❓ |
| Имя человека — vslot44 | `manClass(m).name` (MAN_CLASSES: верховный жрец, герой — свои) | ✅ 3 касты кадрами; остальные 📖 |
| Тайл под курсором — клетка по 0x80bf450 (uvCell + DAT_0865a420) | `helpCellAt` | ✅ кадр Circle of Birth; Circle of Magic 📖 (в провинции 25 нет) |
| Кувшин маны: +0xd8 = 0 (не сетевое окно) — «%d mana of …» | `JUG_KEYS` | ✅ кадр «0 mana of Sun sphere» |
| Province Info (свой экран FUN_0807b7e0) — подсказок нет | маска HELP_BAR в `tests/realm-trade-frames.test.ts` осталась | не сделано; откуда строка — выяснено куском В2 (свой цикл и своя полоса, ниже) |
| NoJewel (Ceremony) | состояние `built/help-pyramid-nojewel` (жрец Луны с опытом, драгоценностей 100) | 📖 кадра нет: нужен жрец с опытом ≥ HIGHPRIEST_MINXP, назначенный в High-пирамиду (в сохранении `a-pyr` этапа 16 жрец не назначен — эталон выпускает его при входе), опыт консолью не задаётся; правка сохранения портом и сборка такого состояния в эталоне — больше часа, не делалось |
| Состояния этапа 16 `special-pyramid-priest/-ceremony`: жрец из раба остаётся со сферой 5 | в `built/help-pyramid-*` сфера Луны ставится | 📖 (во «Входящие» этапа 16: иначе Ceremony недоступна при любом опыте) |

#### Кусок Г — палатка лагеря «в руке» (критерии 3, 4, 8)

Снято допущение этапов 20 и 13 (`stages/20-fixes/out/assumptions.md`, «Палатка „в руке“ под курсором не рисуется», «отказ
места — палатка не остаётся в руке»): записано во «Входящие» `stages/20-fixes/STAGE.md`.

| Что | Как в порте | Статус |
|---|---|---|
| Призрак: картинка стадии 0, сдвиг маски, палитра 2·племя / 0x10, Alfa, после людей и снарядов | `paintGhost` (FUN_081b10a0 / FUN_081b1ae0) | ✅ tent_frames 100 % (ближний и дальний) |
| Клетка призрака — по текущему указателю каждый кадр | у оригинала — по событию движения мыши (FUN_081dcb50) и при нажатии l; камера сдвинулась без движения мыши (клавиши, край) — у оригинала призрак стоит в своей клетке мира, у порта идёт за указателем | ❓ не сверено (в кадрах эталона камера не двигалась) |
| Годность места для палитры и щелчка — экономикой (`placeError`) в оболочке | vslot5 — та же функция, что в команде build; карта — `provinceTerrain` (с рамкой края мира, как у экономики в такте) | ✅ коды 0/1/3 = эталон (tent 01–06); в бою при входе (рамки нет) ❓ |
| Отказ — без команды ядра: предупреждение и звук cannot — в сеансе (действие placeRefused) | как у оригинала (труба не вызывается) | ✅ build-1 cannot pf 212; тест сетки этапа 15 (`economy-panels`) теперь ждёт предупреждение в полосе, а не событие buildRefused — **решено без человека**: отказ больше не доходит до ядра |
| Годно — команда build; из руки снимает событие buildingPlaced (кадром позже: у оригинала — сразу в обработке нажатия) | как раньше (этап 21) | ✅ place.wav build-1 строка в строку; между нажатием и тактом постройка ещё в руке (кадр призрака может остаться на 1 кадр) ❓ |
| Отказ команды в такте (место испортилось между нажатием и тактом) | экономика: buildRefused → предупреждение и cannot (как раньше) | 📖 |
| Щелчок в виде карты (вид 2) с постройкой в руке — у оригинала 0x2c (снять) | не сделано: в виде 2 щелчок идёт в радар, как раньше | ❓ |
| Туман: видимость кэширована по объекту провинции — пересчёт при смене числа построек | `screenVisibility` | ✅ tent 07 (поставленная палатка светлая); пересчёт берёт текущие места людей (у оригинала обзор — по событиям) ❓ |

#### Кусок В2 — подсказки элементов панелей провинции (критерии 3, 4, 7)

Снято: этап 14 — «подсказка „You must complete the mission!“ в нижней полосе не рисуется» (серая Emulate окна выхода —
`exitvo_mission`, конструктор cVOProvExit; модальное окно теперь в фокусе подсказки); этап 16 — подсказки элементов панелей
построек и людей рисуются (таблица — `scenarios.md`, кусок В2). Записано во «Входящие» этапов 14–16.

| Что | Как в порте | Статус |
|---|---|---|
| Ключи +0x50 элементов панелей построек, людей, сетки, окна выхода | `button.help`, области `kind: 'help'` | ✅ память эталона (`help-panels.test.ts`), кроме перечисленного ниже |
| Прямоугольник объекта: числа cVOGadgetNumber — значок + фон × большая высота; портреты — фон; полосы — kcs1 / efker; значки больницы — картинка | `gadgetObjRect`, `helpArea` | ❓ размеры объектов из конструкторов libmvos не разобраны; на сетке шаг 12 точки сходятся (края до 11 пикс. не проверены) |
| Порядок наложения: кнопка, затем наименьшая область, иначе фон панели «NULL» | `panelHelpAt` | ❓ дерево libmvos не разобрано; сверено памятью на сценах |
| Кнопки без своей строки (stop, holdpos, patrol, заклинания, предметы, upgrade дворца, Sacrifice-окно …) — строка родителя | фон панели «NULL» | ❓ родитель у оригинала — подпанель со строкой «NULL» (✅ где сцены сверены) |
| cVOManValue: подпись — полная (`_full`), Man.cur / Man.max, ST — делённые на 100 | `manElements` | ✅ память (4 сцены); деление ST — по памяти, в коде не найдено ❓ |
| Модальное окно: у кнопок, кроме серой Emulate, строки нет (GetHelpText = 0) | `provinceHelp(…, modal)` → null | ❓ (обход окна памятью не удался — сеанс без окна; строка Emulate ✅ кадром) |
| Полоса с кнопкой письма (cVOLetterButton, текст с 0xaf): у эталона — после событий с письмом (кадр окна выхода с людьми Кортеса) | писем в провинции порт не моделирует — текст всегда с 0x96 | ❓ не сделано |
| Формат подписи кнопки постройки (bhelptextcore1/2/3) — по ценам selap (есть драгоценности — 3, камень — 2) | `buildHelp` | ❓ у оригинала — по кнопке; ✅ память на всех кнопках обеих страниц |
| Высота области «Buildings» сетки | 0x170 | ❓ между 0x168 и 0x174 (память) |
| Значки больницы: верхняя строка картинки у эталона — без строки | прямоугольник картинки | ❓ записано 2 + 2 точки |
| Заклинания («%s - %d mana - %s») и предметы (MI_*) | нет | ❌ не сделано (записано: 56 и 44 точки) |
| Выбор касты работников ставящейся постройки (cVOBuildingSelection, HTLE_GT_Bld_SelectManPic1…3) | панели в порте нет | ❌ не сделано (панель — не этого этапа); у кнопок школы те же ключи — сделано ✅ |
| Province Info: свой цикл (FUN_0807b7e0, стр. ~1502 — то же правило FUN_080bb590) и своя полоса; строки provinfo_help_*, provinfo_edu_*, NV*_help, cVOGovernorEnabler::GetHelpText 0x807fc40 | не сделано — маска полосы HELP_BAR в `realm-trade-frames.test.ts` остаётся | ❌ не сделано (откуда строка — выяснено) |
| Окно построений TeamHandler (FUN_08180230, cVOTHHelpBar, HTLE_Formation1…4, HTLE_Inferiorwindow…) | окна в порте нет | ❌ не сделано |
| Realm (cRealmMenu, cBigMap, cVOTime, окна Realm) — полоса Realm DAT_084c9130, цикл cApplication 0x81a6c.. | нет | ❌ вне провинции, не сделано |
| Мультиплеер, сценарии (HTLE_GS_*, HTLE_TCP/IPX/CS_*, cVOSetMultiGame, cMission_S6_1) | — | недостижимо в Prophecy |

#### Доработка после захода 1 (замечания валидатора, «Входящие» этапа 25)

| Что | Как в порте | Статус |
|---|---|---|
| Окно «понизить» в лаборатории (`win-exit-prov&confirm=demote|demote2`) | окно поверх провинции лаборатории; сверяются непрозрачные точки окна (в углах и по краю рамки — живая карта эталона) | ✅ кадры `v1-new/demote-win`, `demote2-win` этапа 16 |
| Вспышки и взрывы cAnimUFO в кадре игры | `ufoSprites` (app/magic-view.ts) — после снарядов и заклинаний | ❓ порядок: у оригинала — в ufoList по порядку вставки (поле `seq` есть, по нему не сортируется); видно только при наложении вспышки на снаряд/заклинание |
| Режим вывода заклинания по классу (`spellBlit`) | ключ — Moon1, Nature1, Nature3, Stars3 (vslot9: только +0x34 у рисуемого файла); остальные — сложение | 📖 ключ (декомпилят, `tests/spell-blit.test.ts`); кадров эталона с заклинанием в полёте нет — не сверено |
| Классы с выбором Alfa/ключ/Add по полю: Sun4, Moon4, Nature2, Nature5, Soul2, Stars4; Moon2 и Soul4 (vslot9 пуст, рисуют vslot13/14/15: +0x3c / +0x34 / +0x40) | сложение | ❓ поле выбора не разобрано |
| Классы без вызовов cGD (Sun2, Moon5, Moon6, Soul5, Stars6, ChPriest) | как было (сложение, если есть анимация) | ❓ |
| Stars3: второй спрайт stars3s.sp0 (+0x40 Add) | не рисуется — порт рисует один спрайт на заклинание (stars3b) | ❓ не сделано |
| Days left: остаток панели вне поля (MIB «кто внутри») | у эталона рабочие входят в оружейную после входа в провинцию, у порта — нет | расхождение симуляции, «Входящие» этапов 7 и 23; поле Days left ✅ |

<a id="этап-25-animations"></a>

## Этап 25-animations

Источник: [`stages/25-animations/out/assumptions.md`](../../../stages/25-animations/out/assumptions.md).

### Этап 25 — допущения (всё ❓ и не сверенное с эталоном)

Разбор — [anim.md](../../25-animations/out/anim.md), [anim-ufo.md](../../25-animations/out/anim-ufo.md); сверка — [scenarios.md](../../25-animations/out/scenarios.md).

#### Вода
- ❓ **Счётчик воды = кадрам провинции с входа** (`AnimClock.water = Screen.frames − 1` — значение, которым рисуется кадр). У оригинала — `cMap+0x10`: вызовов
  FUN_08075f40 (рисований ближнего вида) с создания объекта провинции; объект живёт с загрузки партии, поле конструктор не
  пишет (память `new(0x40f80)` — нули, mmap ❓). Совпадает при первом входе после загрузки ✅ (scenarios.md: = pf); при повторных
  входах в ту же провинцию, после дальнего вида/карты (там FUN_08075f40 не зовётся) и если рисований больше/меньше, чем кадров
  провинции (пауза), фаза воды порта отличается — на картинке это сдвиг фазы волны, на правила не влияет.
- ❓ Объект `cProvince` живёт с загрузки партии до выхода из неё, память `new(0x40f80)` (mmap) — нули: на этом держится
  «счётчик воды = рисований ближнего вида с загрузки» (anim.md §1); не сверено отдельно — только первый вход ✅.
- ❓ Пауза: вода и cMapAnim стоят, если пауза не рисует провинцию (темп — от рисования, anim.md §1); в порте — кадры
  провинции `Screen.frames` (в паузе не растут); кадром на паузе не сверено.
- 📖 Консоль «water off» (`DAT_084c76c2 = 0`) — в порте консоли нет, вода всегда включена.

#### Анимации карты
- Порядок объектов списка +0x40b64 = порядок файла .anim — ✅ (20 объектов w25, места и старт).
- 📖 Режимы Add/Sub/Alfa (+0x1c = 1…3) в кадрах не сверены: в окне w25 только режим 0 (raj1 с режимом 3 — вне окна).
- ❓ Режим старта ≥ 2 (в данных Prophecy нет): у оригинала кадр не пишется (мусор кучи) — порт берёт 0.
- 📖 Флаг +0x31 (mos1/mos2) и hostilesPresent: обе записи — в списке исключений, после загрузки удаляются — в порте не нужен.
- ❓ Без `Screen.prepRng` (лаборатория на сохранении без входа) — старт всех анимаций 0.

#### ГСЧ
- 📖 **Анимации ГСЧ на кадре не тратят** (anim-ufo.md §0). Из 147 вызовов `Rnd__7cRandom` 143 получают `RandomServer`
  (`push $0x8598718`). Остальные 4 (были ❓ «адрес из регистра») разобраны при валидации, заход 1, — это **не** ГСЧ
  симуляции: 0x81a322e, 0x81a32fb, 0x81a34bd — `push $0x864826c`, звуковой `cRandom` (`FUN_081a3150`/`FUN_081a3280` — фоновые
  звуки, `FUN_081a34a0` — случайный сэмпл события; в порте он уже отдельный, `sound/index.ts`, этап 21); 0x81a3bf8 —
  `Rnd(this+0x7c)` в `FUN_081a3b80`, свой `cRandom` CD-плеера (случайная дорожка музыки). Из входа, шага или рисования кадра
  ни один не зовётся. Розыгрыш птиц и стартов cMapAnim — только на входе (в `combat/enter.ts` он уже был, бои сходятся
  кадр в кадр — `combat-rng-exact`, `play-chain`).

#### Птицы
- Порядок, розыгрыш, шаг, рисование — ✅ (память и кадры w25, дальний вид g25; scenarios.md).
- ✅/📖 Загрузка «внутри провинции» не бывает: Load всегда открывает Realm (этап 0, `Shell Changed to Realm Shell`), загрузка
  `cProvince` заводит пустой список птиц (0x81ebc48, 0x81c7be5); птиц создаёт следующий вход. Порт так же (после Load —
  Realm, `prepRng` пишет только вход). Было ❓ в anim-ufo.md, снято.
- ❓ Кадр ≥ числа кадров (Rnd = 1, x = 2³²−1): у оригинала чтение за таблицей кадров — порт птицу не рисует.
- ❓ Без `Screen.prepRng` (лаборатория на сохранении без входа) — птиц нет.
- ❓ На паузе: птицы шагают по кадрам провинции (`Screen.frames`), как у оригинала при идущем `Do`; если пауза не крутит `Do` —
  стоят (как и люди) — не сверено.

#### Анимации построек
- ❓ **Фаза** (решено без человека): кадр слоя у оригинала — `(счётчик + адрес объекта в куче >> 4) % кадров`, счётчик растёт
  только при рисовании слоя в окне (с загрузки, зависит от камеры). У вида порта состояния нет: счётчик = кадров провинции с
  входа, сдвиг = номер постройки. Картинка та же, фаза другая; сверка подставляет память — кадр точный ✅.
- Включение слоёв — **все классы перенесены** (кусок D: свои vslot6 казарм, школ, шахт, дворца, Scroll, Ring, Vampire; vslot62
  школ, пирамид, логов, оружейной; vslot44 пирамид; ресурс Farm2/3) 📖, anim.md §3. Кадром эталона сверены казарма (r25) и
  золотая шахта (m22) — scenarios.md; остальные — 📖 (юнит-тесты `anim-bld.test.ts`).
- 📖 School2/School3, обучаемая каста 0xe (Kezmuves): номер слоя в группе считается от `b4 + e0+e1+e2+e4` (в коде — e4, а не e3);
  порт повторяет код; при extraAnimGroupLen = 1 (у обоих классов) разницы нет.
- ❓ Пирамиды: vslot62 = флаг жертвы +0x230 — у ядра поле `pyramid.unk230` (смысл «sacrificing» — по коду этапа 9/21, не по
  эталону для анимаций).
- ❓ Логова и оружейная: vslot62 читает запас провинции (Province vslot +0x118 = resTotal — `provinceStock` ядра) и дерево на
  изделие (`H_ARMOURER_WoodToCatapult`, +0x178 — параметр, у вида — `defaultParams()`, если не передан). Кадром не сверено.
- ❓ Шахты: слои считаются только на стадиях 0/1 (у шахт на карте стадия 0 — ✅ init.dat/сохранения); у Quarry в части
  сохранений стадия 2 — анимаций нет (так в коде). Рудокоп внутри считается дважды (каста 0x14 и мастер DAT_084c8f62 = 0x14) — так в коде.
- Ветка `+0x84 ≠ 0` — перенесена (кусок D): режим слоя (ключ / сложение своей палитрой) по байту +0 ✅ m22 (gold.spn);
  ❓ пауза +5/+7 (только Vampire, слой 1): в порте — замкнутая формула «цикл кадров + 20», у оригинала — счётчик, что
  уменьшается только когда слой в окне; кадром не сверено.
- 📖 «Снос» (`demolished` +0xb9 в vslot61) — поле ядра `unkB9` (этап 7: isDemolished; звук этапа 21 — так же).
- ❓ hostilesPresent для прохода 2 — вид пересчитывает по людям провинции (живой враг и живой свой), а не берёт живой флаг
  боя (`+0x40e7c`, модуль боя — вид его не видит).
- ❓ Палитра слоёв `.sp0` (Barrackb*, Schoolb*, Farm3): `GetPalette(картинка, племя)` — у `.sp0` своей палитры может не быть.

#### Взрывы и вспышки (cAnimUFO) — кусок C
- 📖 Создание, шаг, удаление, рисование — по коду (cBullet::vslot2 0x8257fc0, cAnimUFO 0x814ca00/0x814ca70/0x814cae0;
  `port/tests/anim-ufo.test.ts`): точки, кадры, шаги, число кадров (= файлам), режим Add. **Кадром эталона не сверено** ❓:
  сцен эталона с пушкой или мушкетёром нет (бои этапов 8/26 — мечники, лучники, копейщики; `fight-cannon` этапа 8 — «с
  эталоном не сверено»); своя сцена — консольные люди и бой у эталона — в кусок не влезла.
- ❓ Узлы держатся **отдельным списком** (`ProvinceCombat.anims`), у оригинала — в ufoList: порядок рисования — после всех
  снарядов и заклинаний (у оригинала — по порядку вставки; режим сложения от порядка почти не зависит, кроме перекрытия со
  снарядом/заклинанием «ключом»). Правило «шагает ли узел в кадре создания» повторено точно (номер вставки `seq`); но
  снаряд, за которым у оригинала стоит только вспышка, для **других** вставок того же кадра (молния Spears of Lightning)
  в порте считается последним — как было до этапа 25 («Входящие» этапа 8).
- ❓ В игре (страница `play.html`, вид `combat`) узлы пока не рисуются: подключение — файлы этапа 24 («Входящие» этапа 24,
  готовые строки); в лаборатории — вид `anim-boom`.
- 📖 Раскладка 512 кадров `gunshoot.spn` (было «не смотрел»): кадр = dir + 8k, k = 0…63 (`cAnimUFO(…, dir, 8)`); файл
  согласуется — смещения кадров dir + 8k уходят в сторону ствола своего направления (anim-ufo.md §2). Картинкой эталона — ❓
  (пункт выше).
- 📖 Звук: у вспышки вызова звука нет; у взрыва — звук 0xe, он уже есть (событие `missileHit`, этап 21) — «Входящие» этапа 21 не нужны.

#### Жрец в фазе 0 — кусок C
- 📖 + ✅ память: в фазе 0 рисуется только жрец (`doing 7`, `*_cast`); у эталона (записи этапа 27 sun1/moon1/nature1, трасса
  памяти по кадрам) doing, направление, кадр и длина анимации жреца в каждом снимке фазы 0 = порту (`tests/anim-priest.test.ts`);
  объект заклинания в фазе 0 у порта не рисуется (`spellSprite` → null), у оригинала рисует только искры `StartConc` — в
  Prophecy их нет 📖. **Кадром экрана не сверено** ❓: в записях этапа 27 кадров нет, съёмка сцены с консолью врагов своим
  стендом в кусок не влезла; картинка жреца — общий код людей (`people.ts`), сверенный кадрами этапов 6/8/26.

#### Заклинания в фазах ≥ 1 (попутно, не работа этапа 25; «Входящие» этапа 24)
- ❓ Режимы вывода по классам (anim-ufo.md §3): у Sun4, Moon4, Nature2, Nature5, Soul2, Stars4 по три функции рисования
  (+0x3c Alfa / +0x34 ключ / +0x40 Add) — по какому полю выбирается, не разобрано; у Sun2, Moon5, Moon6, Soul5, Stars6,
  ChPriest прямых вызовов cGD нет (рисуют через другие объекты или не рисуют) — не разобрано. Порт этапа 25 этого не меняет
  (`SPELL_BLIT` в `app/magic-view.ts` — файл этапа 24).
- ❓ Смещение поля `concSparks` (искры концентрации) не выписано; в Prophecy искр не бывает (`StartConc` не вызывается —
  этап 9 ✅ по `.idx`), для фазы 0 оно не нужно.

#### Лаборатория — кусок C
- ❓ Состояния `anim-*` — правка полей поверх новой партии и состояний этапов 7/8/9 (камера, владелец провинции, рабы внутри
  построек, каста стрелка): так не бывает в партии один в один (рабы «уже внутри», мушкетёр с характеристиками новичка
  `Man_RecalcStats`), но правила вида от этого не зависят. Камеры видов `anim-bld`/`anim-boom`/`anim-priest` без `x`/`y` в
  адресе — на предмете вида (своё, не оригинал).
- ❓ `anim-swarm-*`, `anim-map-22`: режим Alfa (рой raj1) и спрайты 22-й провинции кадрами эталона не сверены (в сценах
  w25/h25/k25 их в окне не было).
- ❓ `anim-mine-22` (`states/built/anim.ts`): провинция 22 отдана игроку правкой владельца, **племя построек** — как в новой
  партии (палитра слоя `GetPalette(картинка, племя)` — по этому племени). Слоя 0 (gold.spn) не касается: он рисуется
  сложением со своей палитрой 0, `GetPalette` не зовётся (📖, anim.md §3; ✅ m22); касается слоёв «ключом» (рабы и рудокопы
  внутри — в состоянии их нет).
- ❓ `reshoot` (`anim-musket`, `anim-mainmusket`): `recalcStats(…, tribes[игрок].unkRect ?? [100, 100, 100, 100])` — если записи
  качества племени нет, берётся 100 % (как запасная ветка `ai/men.ts`, `magic/men.ts`); только сборка состояния, не правило игры.
- ❓ `anim-musket`, `anim-mainmusket`, `anim-cannon` — кадром эталона не сверены (раздел cAnimUFO); `anim-priest` — кадром не
  сверен (раздел «Жрец»).

#### Не сверено с эталоном — сводный список
Всё ниже уже описано в разделах выше; здесь — одним списком (сверенное кадром: w25, h25, k25, r25, m22 — scenarios.md).
- Кадр взрыва и вспышки cAnimUFO (gunshoot/gunboom, musketshoot/musketboom, MainMusketeer) — только по коду и юнит-тестам.
- Кадр экрана жреца в фазе 0 — сверены только поля памяти (440 снимков этапа 27), не пиксели.
- Классы построек кроме казармы (r25), золотой шахты (m22), ферм и стройки (h25, k25) — включение слоёв только по коду
  (`anim-bld.test.ts`): школы, пирамиды, логова, оружейная, дворец, Scroll, Ring, Vampire, Farm2/3 и др.
- Фаза слоёв построек **в игре** (кадров с входа + номер постройки) — по замыслу не как у оригинала; кадры сверены с фазой из памяти.
- Пауза слоя +5/+7 (Vampire) — замкнутая формула, не сверена.
- Вода и cMapAnim при повторном входе, после дальнего вида и на паузе — сверен только первый вход после загрузки.
- Режимы Add/Sub/Alfa анимаций карты (+0x1c = 1…3): рой raj1 (Alfa), провинции 15 и 22 — не сверены кадром.
- Птицы на паузе; птица с кадром ≥ числа кадров — не сверены.
- Палитра слоёв `.sp0` (Barrackb*, Schoolb*, Farm3) — не сверена.
- Порядок рисования узлов cAnimUFO относительно снарядов/заклинаний (отдельный список) — не сверен.
- Состояния лаборатории, собранные правкой полей (`anim-*`), — сами состояния эталону не соответствуют (не бывают в партии
  один в один); сверены правила вида, не состояния.
- Сцены h25/k25: остаток всего окна (h25 — 204/362/356 пикс. в 3 кадрах из 14, k25 — 747…1650 во всех 14) — люди
  (экономика входа, «Входящие» этапа 7), не анимации; тест утверждает эти числа точно (`WINDOW_REST`).

<a id="этап-26-battle-exact"></a>

## Этап 26-battle-exact

Источник: [`stages/26-battle-exact/out/assumptions.md`](../../../stages/26-battle-exact/out/assumptions.md).

### Этап 26 — допущения

Пометки: ✅ сверено в эталоне / 📖 только по коду / ❓ предположение.

#### Ссылки cManREF (реализатор Б; `notes-manrefs.md`)
- ❓ Не ведутся держатели (порт не моделирует объект или поле): `cSpell` caster/target (модуль магии — нужен свой шов
  «ссылки заклинаний»), хозяин ягуара `cMan_Jaguar` +0x20c, найденный осмотра строя `cFormationLeader` +0x265,
  `cAsRay<cManREF>` провинции и `cManREF_Node` миссий, выбранный человек панелей (`DAT_0864684c/e`). В c2 ни один из них
  не держит призраков 32 ✅ (records/c2-manrefs.json, `won`).
- ❓ Призрак из повышения (`cloneAsCaste`) держит только `shooter` (+0x187); `userCmdMan` и найденный осмотром старого
  объекта порт отпускает сразу (оригинал — при выходе игрока). Влияет только на счётчики чужих номеров в бою до выхода.
- ❓ Узел боевого ИИ держит номер до чистки списка (Refresh команд, переборы кластеров 2/3/6); у оригинала чтение
  `cManREF` мёртвого ещё и обнуляет ссылку при первом чтении — момент освобождения призрака внутри боя может быть раньше.
- 📖 Сдвиг счётчика (`GameState.manRefBias`) глобален по номеру и живёт до Load, как `manRefs` оригинала; номер, освободившийся
  с ненулевым числом держателей, при повторном выдаче несёт их (так у оригинала).
- 📖 `look.man` (+0x24 осмотра типа 6) — не `cManREF` (деструктор осмотра отпускает только +0x39); прежний порт считал его
  ссылкой — убрано.

#### ГСЧ и бой кадр в кадр (реализатор А; `notes-rng.md`)
- ✅ ГСЧ входа и бой кадр в кадр (ГСЧ, люди, сервер шага 18) — 7 записей до конца (c2, B1–B4, C5, SQ).
- 📖 Предусловие Place постройки при входе `FUN_081b0610` «можно поставить» у построек из сохранения считается выполненным
  (в 31/32 сошлось без исключений).
- ❓ Панель человека (cVOManInfo, ⌊3·Rnd⌋ RandomServer) строится оригиналом и при открытии панели в игре — порт тратит ГСЧ
  только при входе (панели вида — не симуляция). Грозит: ГСЧ после открытия панели человека в провинции другой.
- ❓ Начальный порядок мест выхода типа (`leaveOrder`): у оригинала перемешан статической инициализацией с начала процесса —
  в порте тождественный до первого входа (в записях не проявилось).
- ❓ Бой строем: `FUN_080afdd0` (заклинания жрецов строя) и стрельба командира-стрелка из `FUN_080b0440` не делаются; у
  жреца (sphere ≠ 5) в `FUN_080b12f0` вместо `FUN_080a90d0` — приказ атаковать. В записях этого нет.
- ❓ Окно (волна 96×96) при раннем отказе уровень не обнуляет; волна по карте — обнуляет ✅.
- ❓ `Man_CmdStop` у командира (параметр 1 — и подчинённым) — рекурсия у вызывающих порта, не в `cmdStop`.
- ❓ Харнесс SQ: консольные враги ставятся с полями из первого снимка трассы (клетка, характеристики, кадр анимации),
  ГСЧ конструктора — как у оригинала (2 Rnd).

##### Заход 3: цепочка c0 → c2 (`play-chain`, критерий 7)
- ❓ `cMan::ChangeToEmuMode` 0x80965a0 при выходе сделан частично: только ST = maxSt (живой, не doing 2/10) ✅ c0.tsg, W0.
  Не сделаны: vslot 0xfc у касты 25, перенос идущего (mode 0 / status < 2 или mode 3) в клетку цели с voidPosReason 3 и
  вход в постройку цели, ветка строевого командира (mode 1, status 2–3). Грозит: клетки, voidPosReason и постройка
  работников, шедших в момент выхода (в c0 — 10 одиночек провинции 25: x/y/building/unkF8), и их дальнейшие маршруты.
- ❓ `FUN_081fa220` → `cBld_Tent::vslot57`: люди «в постройке» без слота (только у состояний, собранных кодом) идут после
  слотов, в порядке списков провинции.
- ❓ Вход в постройку: у эталона (W0) человек, ступив в след, ещё 4 кадра держит doing 1 (поза шага), у порта — сразу 0.
  ГСЧ и порядок входа от этого не меняются (W0 до конца записи); вид шага — да.
- ❓ Кадры действий c0 у эталона (постановка лагеря и правый клик) не записаны (`c0.tsg` снят этапом 13 без трассы). Порт
  берёт C0_AT: приказ после кадра 305 (кадр W0 того же сценария), лагерь после 180 — середина плато 178…182, где порядок
  входа в лагерь = c0.tsg 24/24 (перебор notes-rng §5). Подбор входа (время щелчка человека), не правил игры.
- ❓ Время до выхода из провинции c0 (лесопилка, рабы, Escape — у эталона ≈ 30 с) порт не воспроизводит (30 кадров):
  клетки идущих работников 25 в .tsg другие (вне control()).

<a id="этап-27-verify-magic"></a>

## Этап 27-verify-magic

Источник: [`stages/27-verify-magic/out/assumptions.md`](../../../stages/27-verify-magic/out/assumptions.md).

### Этап 27 — допущения

Пометки: ✅ эталон / 📖 код / ❓ предположение. Здесь — что этап взял без сверки или сверил не полностью. Итог сверки
(33 из 33 заклинаний кадр в кадр) — `scenarios.md`; разбор ❓ этапа 9 — `stages/9-magic/out/assumptions.md` (сводка в начале).

#### Сводка: что осталось несверенным в этапе 27
- Кадр ввода (выделение, приказ) выбирается из окна 1–3 кадра сверкой (ниже, «Стенд») ❓ — вход сцены, не результат.
- Формы областей сверены только на клетках, где стояли люди сцен; клетки без людей — 📖 (`stages/9-magic/out/areas.md`).
- Цели-отряды (Sun4/Moon4/Moon5/Stars4/Nature5/Soul4 на отряд, «цель → командир»), жрец ИИ (`SOUL6_ANY_TRIBE`), нейтралы
  (`SUN5_NEUTRAL`), два наложения подряд (`RES_OVERWRITE`, Moon2 дважды), снятие оглушения Stars5 (`STARS5_RELEASE_ALLIES`),
  конец Stars4 на 540, ягуары за уходящим жрецом (FollowMaster), выход жреца из пирамиды после церемонии, сохранение и
  выход из провинции посреди заклинания — сценами не задеты 📖 (нужен иной стенд; цена/польза хуже, чем у снятых).
- ChPriest: объект в снимках не виден (создаётся и удаляется внутри одного кадра) — его поля (фаза, цель) кадр в кадр не
  сравниваются; сверены бросок ГСЧ (`cSpell_ChPriest::vslot8`), отмена чужого заклинания, иезуит (люди) и очередь осмотра.
- Вампир: двойной удар по цели, ушедшей в соседнюю клетку, — 📖 (цель была прижата).
- Падения оригинала (`SUN3_DIV0`, `SOUL1_DIV0`, `STARS6_EDGE`) не воспроизводились — порт не падает (`stages/9-magic`).

#### Стенд (съёмка и повтор)
- **Кадр ввода подбирается.** Щелчок человека у эталона обрабатывается между кадрами, но снимков трассы в этот момент нет
  (игра догоняет кадры без сна). Кадр приказа / выделения берётся из окна (1–3 кадра) первым, при котором порт совпадает с
  эталоном ещё 5 кадров (`tests/lib/magic-exact.ts fitCasts`). Это вход сцены (момент нажатия — настенное время), а не
  результат симуляции; если в окне подходят два кадра, берётся ранний ❓ (на Sun это ни разу не повлияло на итог).
- **Люди консоли** (`man <каста> <племя> n`) ставятся порту с номерами, клетками и полями первого снимка эталона
  (`src/lab/magic-exact.ts applySpawn`); консоль — инструмент разработчика, её раскладку по клеткам порт не повторяет.
  Кадр анимации на момент создания — по первому снимку назад. Максимум ST у записей до 2026-11-26 не снимался — берётся
  посчитанный `createMan`.
- **Мана** сцены ставится правкой `.tsg` кодеком порта (1000 во всех сферах), не консолью.
- Клетка приказа «в точку» берётся из `userCmd` жреца (+0xa0/+0xa2). Почему клетка приказа отличается от клетки
  журнала «Actual position MM» (MM(130,242) → приказ (130,244)) — не разбиралось ❓ (это вопрос ввода приложения, не магии).

#### Правки вне модуля магии (мелкие, без них магия не сходится)
- **Выделение в симуляции** (`combat/live.ts SELECTED/selectedCount`, `combat/orders.ts manSelect`, `combat/fight.ts
  guardIdle`, смерть снимает выделение): по коду 0x80a4a38 и SelectedMen.Add 0x81c053b 📖, поведение ✅ (sun2/sun3/sun5).
  Не сделано: условие `prov vslot 0xe0` при снятии выделения смертью ❓; порядок набора SelectedMen не ведётся (порту не
  нужен); сброс `spellNo` у невыделенных в конце cMan::Process (0x80a6b79) не сделан — порт ставит `spellNo` вместе с
  приказом ❓; ChangeToRealMode (выход из провинции) выделение не снимает ❓ (в `.tsg` бит +0xf8 у эталона после выхода — не
  проверено). **Ввод приложения (`app/panels/input.ts`) команду `manSelect` пока не шлёт** — в игре порта выделенный жрец
  ещё сам бьёт охраной (расхождение с оригиналом до правки ввода).
- `Man_BlindWander` 0x80a7fa0 (`combat/orders.ts blindWander`) ✅ sun5; MoveTo FUN_080a9960 дополнен (ранний выход «та же
  клетка», стирание пути, очередь, findRouteCounter) ✅ sun5, бои этапа 26 не изменились (`combat-rng-exact` до конца).

#### Sun — что не покрыто сценами
- Полная форма областей Sun2/Sun3/Sun5/Sun6 — сверена только на клетках, где стояли люди сцен; остальное 📖 (`areas.md`).
- `SUN2_PARITY` (жрец на нечётной строке) — ✅ кусок Г, сцена `sun2b` (жрец в (118,241) правкой `.tsg`).
- `SUN3_DIV0` (точка = клетка жреца), `SUN5_NEUTRAL` (слепота нейтралов), Sun4 на чужой отряд, Sun4 на подчинённого
  (переход на командира) — сценами не задеты 📖.
- Охрана Sun1 по бегущему врагу и смерть цели посреди полёта — задето частично (sun3/sun5: цель погибла, повтор охраны).

#### Nature и Soul (кусок В) — правки вне модуля магии и что не покрыто сценами
- `combat/cast.ts` тело `createMan` (CreateManAt заклинаний: ягуары Nature6, каменные воины Moon6, тени Stars6) теперь зовёт
  `Man_GoToWork` — по `Man_PlaceOnMap` 0x8095860 📖, поведение ✅ nature6 (ягуар стоит, кадр 0 анимации из 12). Остальное
  `Man_PlaceOnMap` (поиск места FUN_081520e0, «on wrong position», ST := `MIN_WALK_STAMINA_PERCENT` в ветке, `hideTime`
  в лесу) порт не повторяет ❓ — на открытой клетке у жреца в сцене не проявилось.
- Ягуары Nature6: `FollowMaster` (cMan_Jaguar::vslot52 0x823f5c0, зовётся каждый кадр перед Man_ProcessUserCommand) и
  хозяин +0x20c в порте не ведутся ❓. В nature6 жрец стоит, ягуары в 15 клетках — FollowMaster ничего не делает, и у эталона
  ягуары остались в племени 0 (значит хозяин записан: без хозяина ягуар дичает, племя 8). Уход жреца дальше 15 клеток и
  смерть жреца сценой не задеты ❓ — порт там разойдётся (ягуары не пойдут следом, не одичают).
- Nature4: в сцене жертва — одиночка (не в отряде): `NATURE4_SQUAD` (вывод из отряда), предметы жертвы, опыт — 📖. Отбор
  ГСЧ (11 бросков на 10 кандидатов), превращение на кадре 29 фазы, доля HP ламы, переход в племя жреца ✅.
- Nature5/Soul4: цель — одиночка; «цель → командир» и снимок отряда 📖. Soul5: жрец-одиночка, перенос отряда 📖.
- Soul2: `SOUL2_MISSILE` при родном > 20 — ✅ кусок Г, `soul2b` (30 → 100 → 20). Soul6/Nature4: жрец игрока — `SOUL6_ANY_TRIBE` (племя
  жреца, не игрока) не различить.
- Nature1: туман (`ProvinceMagic.fog`) — вид, трасса его не снимает ❓; ГСЧ блуждания глаза ✅.
- Сцены, где охрана Soul1 мешала бы приказу (soul3, soul6), — жрец выделяется до появления врагов (0x80a4a38).

#### Moon и Stars (кусок Б) — правки и что не покрыто сценами
- Правки только в модуле магии: позиция Moon3 (`cellsMidPix`, 0x82640d0) ✅ moon3. Правок боя нет; Moon6/Stars6 сошлись с
  общей правкой `createMan` куска В.
- Стенд: `scr()` съёмки (точка экрана человека) на нечётной строке была на 32 px правее фигуры (ошибка, унаследованная от
  этапа 9) — исправлено; записи, снятые до исправления, щёлкали по фигурам только на чётных строках (sun4, moon4, moon5, …
  — свой мечник в (120,240)), их это не задело. Приказ теперь «принят» только при userCmd 0xa/0xb/0xc.
- `fitCasts` выбирает кадр ввода и по серверу осмотра (stars4: 333 и 334 равны по людям, по очереди осмотра — только 334).
- Сценами не задето 📖: Moon1 по ушедшей цели (`MOON1_FIXED_CELL` — только удар соседям), `MOON3_ORIGIN` (угол карты пуст),
  Moon4/Moon5/Stars4 на отряд (цели — одиночки), `STARS4_ANY` (свой отряд), снятие Stars4 на кадре 540 (цель погибла раньше),
  досрочный конец Moon5 (`MOON5_NO_REMOVE`), Moon2 дважды (meleeRes −60), `STARS5_RELEASE_ALLIES` и Release на кадре 361
  (бой кончался раньше), Stars5 по невидимым (бит 18), Stars6 у воды/края (`STARS6_EDGE`), конец Stars2 на кадре 720 (бой
  кончился на ≈309 — ✅ кусок Г, `stars2b`: 720), Moon6 на непроходимой клетке.
- `revealTime` (засвет) трасса не пишет — сверен через поведение врага в `moon5b` ❓ (поле не сравнивается).

#### Вампиры и иезуит (кусок Г) — правки и что не покрыто
- Правка боя по источнику: осмотр иезуита (тип 9 с колбэком, FUN_0814aea0, хвост 0x814b1a0) «никого не нашёл» → найденный
  := 0 (порт держал прежнего — иезуит снова шёл на жреца без заклинания; `chpriest` @146 до правки). `combat/look.ts`, тест
  `magic-vampire.test.ts` «осмотр иезуита: колдующих больше нет…». Бои этапа 26 и все `magic-exact` — зелёные.
- Стенд: трасса пишет второй запрос осмотра иезуита (+0x210, `look2`) и в очереди сервера называет его −номером (как порт).
- Вампиры — племени 0, бьют прижатого всадника врага из охраны (статус 0x19); путь BloodThirst (0x17, автоцель на ходу)
  вампиром не задет 📖. Перезарядка `VAMPIRE_GUARD_DELAY` ✅ (`vampire1b`: второй каст через 53 кадра); у короля вампиров
  (`VAMPIREKING_GUARD_DELAY`) второго каста не было 📖.
- Иезуит: только снятие в фазе 0 (до списания маны) — снятие после `Spell_Finish` цели (порядок ufoList) 📖; перезарядка
  `convertTimer` (= 1 из `.data`) на путь иезуита не влияет ❓ (не различимо в сцене).
- `GetRange` базы (3·обзор − 3) — цель была в дальности при любом варианте поля обзора ❓.

<a id="этап-28-verify-late"></a>

## Этап 28-verify-late

Источник: [`stages/28-verify-late/out/assumptions.md`](../../../stages/28-verify-late/out/assumptions.md).

### Этап 28 — допущения (куски К1, К2)

Всё, что взято с ❓ или не сверено с эталоном. Пометки: ✅ эталон, 📖 код, ❓ предположение.

#### Съёмка и сверка
1. **Подмостки «до»** (не игра, `scene.json` → `edited`, `prep.json` → шаги): темп 200 мс/сутки правкой `.tsg` (только
   скорость показа); консоль `owner 0` над городом (переводит и людей провинции к игроку ✅ m9, m11 — поэтому у М11 нет
   врагов и она выигрывается сразу); `man swordsman 0 10`; `date` (только дата ✅ этап 13); m4 — правка: 28 игроку, люди
   Teotitlan в 28 → племени 0 (имитация «воинов разбили, вор ушёл»); m12 — правка WallChecker: complete 1, active 0, флаг 1
   (имитация «стена снесена»: сама стена предметом Symbol of Power не снималась).
2. **Кадры провинции порта = счётчик кадров эталона** от входа до выхода (`ENTRY_LAG` = 0, по окну итога М9/М11 на кадре 27);
   обработчик в снимке эталона с кадром f сравнивается с портом после f − вход − 1 кадров (снимок посреди кадра). ГСЧ m9
   после выхода точно совпал бы при +2 кадрах — что верно, не разобрано ❓ (Р-ГСЧ в scenarios.md).
3. **Выход с чужими** в порте — `missionsFailAll`, `provinceEscape`, `leaveProvince` (как Escape окна выхода у оболочки
   порта, `app/session.ts`); у эталона — Return в окне и в подтверждении ✅ (FailAll → окно итога → «Emulated escape»).
4. **Сутки сцены** сверяются только там, где у эталона есть строка `day.jsonl` (DayTracer: снимок после суточного шага; когда
   окно останавливает время посреди прохода провинций, строка может быть снята до конца прохода — этап 13 Р-3) ❓ m10f:
   сутки 521724–521725 у эталона ГСЧ 0 при окне «Starving».

#### Не сверено / не сделано в К1
5. Успех М2, М4, М6, М7, М8, М10 (развязка с наградами) — нет; сцены доведены до запуска/брифинга/нападения и провала выходом.
6. Разрушение стены М11 предметом Symbol of Power и тайлы стены после Start М12 с флагом — не сверены (тайлы карты в срез не
   пишутся); сверен только обработчик.
7. ~~Р-Понижение~~ — исправлено в К2 (m10f побитово). Остаётся ❓: в **открытой** провинции (игрок внутри, Finish миссии при
   победе) команда понижения не делает — живое состояние у модуля боя; падение предметов у понижаемых не-бойцов в закрытой
   провинции не делается; призраки понижённых порт убирает из списка сразу (эталон держит до снятия ссылок, after.tsg m10f).
8. Р-Рожд, Р-М4 — scenarios.md.

#### Исправление вне своего модуля
9. `economy/formulas.ts birthStep` — u32 по источнику (решено без человека; scenarios.md «Исправления»).

#### К2: победа, поражение, голод, испанцы, захват
10. **Подмостки К2** (`scene.json` → `edited`/`prep`): темп 200 мс/сутки; capture-empty — `owner 0` над 24 (чтобы потеря 25 не
    кончала партию) и `killtribe 0` в 25 (вход и выход перед сутками прихода); landing2 — `owner 0` над 5 (люди 5 становятся
    игрока). Победа и lose-spain — сохранения этапа 12 (`spain-win/L6-pre`, `L1-pre`), сделанные `date` на 100 лет.
11. **Титры после YOU WIN** (9 картинок, ✅ эталон) и ролик `end.mpg` — у порта нет: Ok сразу в главное меню (как решил этап 12,
    «вне этапа»). Остальное после Ok (меню) — как у эталона ✅.
12. **Кадр окна конца партии**: свиток эталона снят по настоящему времени — положение подбирается перебором (как этап 12);
    несовпадение — только прямоугольник ≤ 40×40 (указатель мыши).
13. ~~**Сдвиг предметов М8/М5**~~ — исправлено (К2б): клетки предметов М8 (2) и М5 (3) и людей игрока при входе в 23 (44) =
    эталону (cProvince::vslot5 → vslot52/vslot55). Остаётся ❓: занятость cManDiamond — модель порта (люди с местом; тип клетки —
    байт карты под ней), память сетки эталона не снималась; М5 сверена по снимкам этапа 12 (enter-23-win, подмостки `killtribe all`,
    `win`), а не новой сценой; закрытая провинция: люди миссии у оригинала — на сырой точке (разводит вход), порт ищет клетку сразу.
14. **Место предмета, упавшего у умершего от голода** (закрытая провинция) — без места (x = y = 0xffff) ❓: поиск vslot52 без карты
    не делается; трасса суток мест не сверяет (число объектов и ГСЧ — ✅).
15. **Бой бегства из 25 с испанцами** (lose-spain, landing2) — ГСЧ и 2 предмета на земле после него не сверены (Р-ГСЧ: бой кадр в
    кадр в закрытом режиме, Province_EmulatedEscape — модуль боя); дальше ИИ по другому ГСЧ — landing2 сверяется до бегства.
16. **Кнопка паузы и осада** — исправлено (К2б): у порта `resume` (кнопка, FUN_081f9470 — снять все запирания) снимал и осаду;
    у оригинала cVOTime::vslot2 0x81af620 при счётчике осад ≠ 0 (FUN_081fcb40) отвечает «занято» — кнопка не действует ✅
    spain-closed. Теперь ядро отклоняет `resume` при осаде. ❓: `pause` при осаде не отклоняется (время и так заперто, оболочка
    в этот миг шлёт `resume`); клавиши скорости (`speedKey`, FUN_081f9390 → FUN_081f9470 при запертом времени) при осаде
    не проверены на эталоне — как было; гашение кнопок меню Realm при осаде (cRealmMenu FUN_08191ca0) — вид, этап 31.
17. **cBuilding::vslot59 у подклассов** (шахты, хижины миссий, Ring…) — у порта как базовый; needLeft := min(needLeft, 70 % полной
    цены) не делается (полной цены нет в `.tsg`) ❓ — как Dragon1 этапа 12.
18. **Место высадки при испанской провинции в таблице** (landing2, высадка 2 — в испанскую 25) ✅ по одному случаю; при двух
    провинциях игрока — выбор 25 из {25, 5} ✅ один бросок; другие расклады — по коду 📖.

#### Исправления вне своего модуля (К2)
19. `realm/province.ts` (понижение с флагом, развалины к испанцам), `realm/enter.ts` (осада запирает время), `core/step.ts`
    (выход снимает запирание осады), `economy/food.ts` (предметы умершего падают) — решено без человека (scenarios.md
    «К2. Исправления»; Входящие этапов 5, 7, 10, 11, 12); `core/placemen.ts` (`ringFreeCell`, `searchFreeFrom` — К2б), `core/step.ts` (`resume` при осаде — К2б), тест
    `lab-catalog` (состояния с осадой — сутки стоят) — Входящие этапа 5.

<a id="этап-29-feedback-2"></a>

## Этап 29-feedback-2

Источник: [`stages/29-feedback-2/out/assumptions.md`](../../../stages/29-feedback-2/out/assumptions.md).

### Этап 29 — что не сверено с эталоном

Подробности — [feedback.md](../../29-feedback-2/out/feedback.md), [scenarios.md](../../29-feedback-2/out/scenarios.md). Блок «❓ в коде» этапа 6 пересобран (`npm run gen:assumptions`).

1. 📖 Камера входа: «вид провинции до входа» (`cProvince+view`) принят равным сохранённому `enterView` — у эталона c2 так
   и есть (журнал «Change View to 1 from 2» при enterView 1 в arr.tsg), в общем случае не проверено ❓.
2. ❓ Вход к своим, когда провинция до входа была в виде «карта» (2): пересчёт по радару (`FUN_081d8970`, ветка view 2)
   не разобран — камера остаётся на точке входа (как `setView` порта с карты).
3. ❓ Рамка края до команды входа не известна (армия ИИ ставится людьми при входе): камера считается без рамки и
   пересчитывается после входа, если рамка есть (врагов нет). Звук первого кадра входа (этап 21) в этом редком случае видит
   камеру до пересчёта.
4. ❓ Вход по требованию миссии (`send = false`): камера к своим не ставится (точки входа уже разобраны ядром).
5. ❓ Камера оболочки в сохранение провинции (`viewX/viewY/enterView`) не пишется — так было и до этапа; у оригинала
   won.tsg хранит камеру входа.
6. 📖 `FUN_081c6470` («точка пуста») и `FUN_081c64a0` («племя её людей») — тела не разобраны; смысл — по использованию в
   `cBattleAI::Init` (этап 17) и здесь.
7. ⚠️ Бой 24 против армии Axocopan без подмостков — исход (поражение) совпадает с пометкой эталона, кадры не сверялись.

<a id="этап-30-playthrough-2"></a>

## Этап 30-playthrough-2

Источник: [`stages/30-playthrough-2/out/assumptions.md`](../../../stages/30-playthrough-2/out/assumptions.md).

### Этап 30 — допущения (❓) и несверенное

#### К3: титры после YOU WIN (критерий 8)
Сверено ✅: 9 картинок `data/credits/1…9.raw` по порядку, Space листает, после 9-й — главное меню; каждый кадр порта = кадру
эталона побитово, с указателем `move.spn` в той же точке (`port/tests/credits.test.ts`; кадры — `manifest-credits.sha256`).
По коду 📖 (`FUN_08145920`, `cCreditBitmap::vslot1/vslot2`), в эталоне не проверялось:

| что | как в порте | ❓ |
|---|---|---|
| Escape (тип 8, код 1) — выход из титров сразу в меню | так | эталоном не нажимали |
| мышь: сообщение 4/0 — следующая картинка; 4/2 — выход | левая кнопка — следующая, правая — выход | 4/0 = нажатие левой (как у кнопок, `input/buttons.ts`); 4/2 = нажатие правой — так понимают этапы 16, 21 (cVOLittleSlider, cBigMap), здесь не проверено |
| музыка во время титров | не трогается (`musicScreen` → null): у цикла `FUN_08145920` нет `FUN_081a3a70`; ролик не найден — `cCDPlayer::Stop` не зовётся (журнал эталона С17: между игрой и меню команд CD нет) | что CD-плеер делает, если дорожка кончится во время титров, — не проверено (как у окна конца партии) |
| ролик `end.mpg` | не играется (правило проекта) — как у эталона без файла ролика («no movie found») | — |
| нет файлов титров | экран без картинки (кадр не перерисовывается), листается так же | у оригинала файлы всегда есть |

#### К1: e2e `landing-game` — длина боя 24 против армии Axocopan (критерий 7)
| что | как | ❓ |
|---|---|---|
| темп кадра провинции | 83 333 мкс, 12 кадров/с, фиксированный (📖 `cProvince::Do`, ✅ strace эталона — `stages/1-code-map/out/game/time.md`); ускорения боя в провинции у оригинала нет | — |
| длина боя без подмостков (24 против 117, от прихода к 32) | порт: 2958 кадров от `work/29-feedback-2/repro/arrived.tsg` (одинаково на тегах s4-29, s4-28 и после s4-32), 2221 — от состояния этапа 28; в браузере день прихода плавает | с эталоном эта длина не сверялась: c2 снят **с** подмостками (армия 6: эталон 1394 кадра, порт 1451, +4 %); поражение 24 против 91 — только пометка эталона |
| предел ожидания конца боя в e2e | 9000 кадров × 83,3 мс = 750 с (×2,6 от 3467); плюс проверка темпа порта ≥ 50 % оригинала | порог 50 % — свой (этап 18: под CPU ×4 порт держит 10,3 из 12 кадров/с) |

#### К4: сквозная партия со звуком (критерий 3)
Сверено ✅ — `scenarios.md`. Подмостки партии (не правила игры, а постановка съёмки; у порта — те же правки):

| что | как в съёмке и в порте | ❓ |
|---|---|---|
| темп Realm 200 мс/сутки (c1 и дальше) | правка `.tsg` `r.msPerDay = 200` | только скорость показа (этап 13) |
| армия Axocopan в 32 = 6 (c2) | правка `.tsg` (`g.empireAI[1].provinces[32].army = 6`) | без неё — кусок b32 (поражение, сверен) |
| жрец Солнца и мана 100 (c3) | консоль эталона `man sunpriest 0 1`, `mannaking 100`; порт — жрец из вехи эталона `prespell.tsg` (номер, клетка, поля), мана всех сфер 100 | правило консоли `man` (клетка под курсором) в порте не воспроизводится — берём готового человека |
| годы (c6) | консоль Realm `date`; порт — `realm.day` = дата (`dateToDay`) | `date` меняет только дату ✅ (этап 13) |
| `missionstat` (c6, c7) | в порте — ничего | печать, состояние не меняет |
| сохранение порта (c5) | `_port.tsg` пишет `p2-c5-port-save` (`PLAY_WRITE=1`) | — |
| кадры действий c0 | из ввода сеанса по кадрам (`c0.sound.log`): лагерь — «down» в кадре 166, приказ — 285 | событие X → кадр: по времени `events.log` и шкале кадров журнала (как этап 21); граница кадра — ±1 (З-3) |

Сверка звука и музыки — свои допущения прогона (не порта):

| что | как | ❓ |
|---|---|---|
| часы Realm в прогоне AppSession | по дате ввода эталона (`replay(…, { days })`): до ввода с датой D — догнать до D, через конец суток не идти; эталон на дате D дольше трёх суток своего темпа (окно посреди суточного шага) — порт делает шаг | порог «три суток» — свой; без него окна брифинга порта открывались не в тот момент |
| часы звука в Realm прогона | кадр провинции на такт (`frameClockUs` этапа 21), такт прогона в Realm — 50 мс | интервал показа сообщений (реальное время у эталона) поэтому не сверяется (З-10) |
| кадр провинции от входа | срезы `# visits`: pf эталона − pf до входа (счётчик эталона общий на сеанс) | момент входа — строка «Shell Changed to Province Shell» `game.tlog` → шкала мс журнала |
| шаги музыки | экраны оболочки порта этого же прогона (события `cat` журнала CD порта), режим → экран: 0 menu, 1 realm, 2 battle (брифинг — тот же режим), 3 province | — |
| ГСЧ боя b32 по снимкам памяти | снимок эталона в кадре f = порт после кадра f − 1 или f; мерка «кадр в кадр» — c2 (0,84…0,87 совпавших снимков) | снимок посреди кадра — точнее кадр в кадр так не сверить (этап 26 сверял rndshim) |

Не сделано (честно):
- Звуковые расхождения З-1, З-2, З-4, З-5, З-7, З-11 не исправлены — во «Входящих» владельцев (21, 24), правила по коду не разобраны.
- Бой b32: последние ~300 кадров порта не за эталоном (Б-1), причина не найдена — во «Входящих» этапа 26.
- Музыка во время боя b32 после конца записи (окно итогов, Realm) не сверена: бой порта на 11 кадров длиннее записи.

#### К5: путь до победы, дым лаборатории, автопрогон (критерии 4, 5, 7)
| что | как | ❓ |
|---|---|---|
| мостик «свой .tsg в слот» на `/play.html` | своё порта (у оригинала сохранения — файлы `save/saveNN.tsg` каталога игры): файл проверяется `readSave`, кладётся в первый пустой (или выбранный) слот IndexedDB, дальше — Load меню как своё сохранение | не правило игры; без него сохранение лаборатории или эталона в Load не попасть |
| путь до победы с `late/win` | сохранение лаборатории = `saveGame(loadGame(before.tsg))` (перевёрнутые члены отрядов — Д-1, как Load оригинала); после Load время заперто, Backspace — пуск; YOU WIN — сутки 554728, как у эталона ✅ (`late-end.test.ts`) | Load сохранения лаборатории эталоном не проверялся (Load сохранения порта эталоном — c5 ✅) |
| дым лаборатории | каждый вид реестра — один адрес (`tests/playthrough/lib/lab-smoke.ts`), нет строки — `state=init`; «открылся» = сессия открыта, render без исключений, кадры выведены, нет `.err` и `#…error` | проверяется только, что вид открывается, а не что он показывает (это — тесты этапов-владельцев) |
| автопрогон: новые команды | добавлены `teamAdd`, `teamPlace`, `teamLayout`, `teamCopy`, `teamSetGrid`, `teamGridCustom`, `teamAssemble`, `manSetStore`, `menKill` (по одному человеку), `manSelect`, `assignMen`, `caravanDump`; веса — свои; до 3 попыток выбрать подходящее действие | веса и «3 попытки» — свои (не баланс); `assignMen` — команда панели, исполнитель ядра её не берёт (отказ — как серой кнопке) |
| автопрогон: `setJob` убран | `cJobHandler::SetJob` интерфейс игрока не шлёт (только ползунок `SetJobKeepSum`); вместе с замком работ давал Σзапертых > 10000 — вес ползунка за 15 бит `.tsg`, сохранение → загрузка не те же байты (сид 2 укороченного) | у оригинала так же (15 бит веса в файле) — не сверено |
| `SetJobKeepSum`: сдвиг веса | `(short)(+0x12) += (short)остаток` — ushort (`& 0xffff`), было: отрицательный вес (0x80b8e50 📖) | эталоном не проверялось (состояние почти недостижимо) |
| браузерный автопрогон: клавиши | добавлены l, t, Alt+h, F9–F12, Insert/Home/End/PgUp/PgDn, Ctrl+1/2/d | — |
| вход в провинцию 11 новой партии (два чужих племени) | исправлено в К6 (ниже): оригинал правым кликом в чужую провинцию не входит ✅ | — |

Не сделано (К5; оба закрыты в К6): падение входа в 11 (выше) — во «Входящих» этапов 6 и 17; e2e `lab.spec:27` на грани под нагрузкой полного
прогона (2 воркера: переход на `built/punt-32` > 30 с; отдельно 1,9 мин) — тест не менялся.

#### К6: вход в 11 (два чужих племени), `lab.spec:27` (критерии 5, 7)
| что | как | ❓ |
|---|---|---|
| правый клик по карте Realm | вход только в свою провинцию при `realm+0x5c0 = 0` или в провинцию «под атакой» (+0x40a31); иначе ничего (FUN_081a9500(…, 1), режим карты 0, 📖 + ✅ эталон: 11, 22 новой партии и снимка падения — не входит, 25 — входит; `work/0-oracle/runs/k6-new-11`, `k6-crash-11`) | ветки «своя при осаде — не входит» и «чужая под атакой — входит» эталоном не проверены (только код) |
| `gameInfo.flag50`, `+0x400fa` в той же проверке | не хранятся: в Prophecy 0 (сеть / сценарии S3–S7) 📖 | — |
| вход «походом» в 11 (под атакой) | со вторых суток в списке 11 — миссия 8 (TwoRings), `cMissionHandler::vslot5` запрещает SetupBattleAI — падения нет (тест) | после провала миссии 8 (испанцы 6 и племя 7 живы, список «всё кончено») поход в 11 даёт Fatal у оригинала по коду и исключение у порта — эталоном не проверено |
| `ShellHit.canEnter` не задан (лаборатория, старые тесты) | пускает, как раньше | своё порта: не правило игры |

| `lab.spec:27` (354 состояния × вид table) | замеры (`work/30-playthrough-2/k6/zz-timing-lab.spec.ts`, 10 проходов): одно состояние — 0,2–2 с в одиночку (549 модулей дев-сервера + сборка), под нагрузкой (2 воркера / `landing-game` рядом) — до 25 с, причём обе вкладки стоят одновременно (машина, не порт); 3 раза из 10 проходов вкладка Chromium повисла насовсем (на `ai-battle-neutral`, `team-squad-all`, ещё одном; «загрузка…» или главный поток не отвечает даже `Debugger.pause`, запросов в пути нет), тот же адрес снова — за секунду. Тест: ждём 60 с, не открылось — тот же адрес в новой вкладке ещё раз; второй отказ — падение; предел теста 120 с + 3 с × состояний | причина зависания вкладки не найдена (не воспроизводится на одном адресе; порт не виноват ❓) |

<a id="этап-31-ui-tails-2"></a>

## Этап 31-ui-tails-2

Источник: [`stages/31-ui-tails-2/out/assumptions.md`](../../../stages/31-ui-tails-2/out/assumptions.md).

### Этап 31 — допущения (❓) и не сверенное с эталоном

Пометки: ✅ эталон / 📖 только по коду / ❓ предположение. Разделы — по кускам.

#### Кусок А — подсказки кнопок заклинаний и предметов (критерии 1, 7)

Снято допущение этапа 24 (`stages/24-ui-tails/out/assumptions.md`, кусок В2: «Заклинания и предметы — нет», «портрет у эталона
назван предметом ❓») — записать во «Входящие» `stages/24-ui-tails/STAGE.md`.

| Что | Как в порте | Статус |
|---|---|---|
| Строка кнопки заклинания: sprintf(BLDTEXT____manna «%s - %d mana - %s», имя, цена, описание) — SpellPanel_Build 0x80d14c0, буфер кнопки DAT_085bb900 + i·1000 | `spellHelp` (view/panels/province/man-extra.ts), `button.help` | ✅ память эталона: жрец Луны, кнопки 0…3 (help-panels a5-new-priest — 0 расхождений из 585) |
| Цена — `<Сфера><n>_MannaCost` selap (локальная таблица 36 чисел, читается при построении панели) | `spellPanelCost` (app/magic-values.ts) → место `man.spellCost.i`; вид цен не знает | ✅ Moon1…4 (25, 25, 300, 300); прочие сферы 📖 |
| Природа: на местах кнопок 3 и 4 — natural5 / Nature5_MannaCost и natural4 / Nature4 (и в таблице имён, и в таблице цен) | `SPELL_KEY_NO`, `PANEL_SPELL_NO` | 📖 (кадра/памяти жреца Природы нет); картинка кнопки 3 — nature4.raw, команда — заклинание 3 (как было) — то есть подсказка кнопки 3 у оригинала говорит о «Help from Nature» ❓ какое заклинание кнопка реально читает — дело модуля магии (этап 9), не подсказки |
| Кнопки 4…5 (верховный жрец) | та же формула | 📖 (верховного в сценах памяти нет) |
| Магия — заглушка (нет источника цены) | у кнопки своей строки нет → строка панели («NULL», фон) | ❓ у оригинала цена есть всегда; заглушка — режим лаборатории, не игры |
| Цена читается при построении панели (смена выделенного) — у порта при каждом кадре подсказки | сейчас selap в партии не меняется — разницы нет | 📖 |
| Кнопка предмета: +0x50 = текст записи item+0xc (cVOMagicItemPanel::vslot2 0x80d2a20); запись — из ctor cMI_* (FUN_082004b0: MI_<код> в порядке дескрипторов, тот же, что картинки MI_SMALL) | `MI_KEYS`, `itemNameKey` (man-extra.ts) | ✅ ML, AF (память, a5-new-items); прочие 📖 (порядок проверен по псевдокоду: 50 дескрипторов + MI_DEFAULT) |
| cMitemObj (предмет на земле) — имя vslot44 0x8242a90: MI_* предмета, без предмета — manname_magicitem | `manClass` (man.ts) | 📖; подсказка карты над предметом на земле — то же имя ❓ (кадра нет) |
| Подсказка портрета выделенного — общий буфер DAT_085a5c60 FUN_080c6810: имя последнего, с кем она вызвана (выделение одного — cVOSelectedMan::vslot6; смена человека под курсором — cVOManPanel::vslot2 LAB_080c1ff3) | `app/charinfo.ts`, место `man.charinfoName`, сеанс — `AppSession.charinfoFrame` | ✅ память: портрет Comm1 после подбора предмета — «Axe of Flame - Click here…» (тест задаёт историю курсора сцены: последним наведён второй предмет) |
| Порядок в кадре: сначала выделение, затем наведённый | как в vslot2 (одна функция, выделение выше LAB_080c1ff3) | 📖 |
| «Человек под курсором» (cProvince +0x40e44) — только над окном карты; вне карты у порта — нет | `manUnderPointer` | ❓ сбрасывает ли оригинал поле, когда курсор уходит с карты, не разобрано (разница — только при возврате на того же человека) |
| После загрузки / новой партии буфер портрета у порта пуст (имя выделенного) | `charinfoIdle` при открытии сеанса | ❓ у оригинала буфер статический — живёт до выхода из программы |
| Имя класса без строки (manClass.name = null) — буфер не меняется | `charinfoStep` | ❓ |
| Значки больницы (2 + 2 точки верхней строки картинки, y = 168) | не снято: объект ставится в (x, 0x89) — FUN_080eeea0, как у порта; почему строка 168 у эталона «NULL» — в cVObject::IsInFocus / дереве libmvos не найдено за отведённое время | ❓ записано в `HELP_MISMATCH` |

#### Кусок Б — полоса подсказок экрана Province Info (критерий 8)

Снято допущение этапа 24 (`stages/24-ui-tails/out/assumptions.md`, кусок В / В2: «Province Info — подсказок нет, маска HELP_BAR
в realm-trade-frames остаётся») — записано во «Входящие» `stages/24-ui-tails/STAGE.md`.

| Что | Как в порте | Статус |
|---|---|---|
| Фокус: самый глубокий объект под курсором; среди соседей — подключённый раньше; ребёнок отсечён родителем | `infoFocusPath` | ✅ сетка шаг 16 (5550 точек); края объектов до 15 пикс. между узлами сетки не проверены ❓; отсечение ребёнка родителем — ❓ (по коду CalcAbsCoordTree передаёт прямоугольник родителя; случаев, где это видно, в сетке нет) |
| Process полосы Info — раз в кадр экрана Info (кадр оболочки порта = вызов `tick`) | `AppSession.infoBarTick` | ❓ в эталоне кадров экрана Info в секунду больше, чем кадров провинции (+0x84 растёт на 60…190 за снимок); вид «маятника» на кадре сверен при +0x84 из памяти, скорость прокрутки во времени — нет |
| Порядок в кадре: Process, затем подсказка (как провинция) | `infoBarFrame` | 📖 (у цикла Info подсказка — после RefreshTree; +0x7c = 10 в метках всех кадров ✅) |
| Часы сообщений DAT_08646880 общие: при закрытии Info часы полосы провинции догоняют часы полосы Info | `infoBarTick` | 📖 |
| Окно поверх Info (Storage Limit) — фокус у него: полоса Info не меняется | `infoHelpCtx` (focus = false) | ❓ строки объектов окна Storage не разобраны |
| Обучение доступно (provinfo_educenter_*) | по `education(p).enabled` | 📖 (в снятых состояниях доступного обучения нет) |
| Строка ягуаров окна еды (provinfo_jaguarfoodline) | как люди и ламы | 📖 (ягуаров в сценах нет) |
| Список людей: строка — первого человека места в обходе построителя (члены отряда, затем лидер; затем одиночки), лидер-герой 0x21…0x23 — manname_hero_* | `infoManHelpKeys`, `infoManHelpKey` | ✅ память (все места трёх сцен); порядок членов отряда — порядок сохранения ❓ |
| Кнопка наместника: строка по +0xb6 — нажата; пока мышь держит кнопку, +0xb6 меняется — у порта строка всегда по governorOn | `infoHelpTree` | ❓ (кадра с нажатой мышью нет) |
| NV*_help (NVL/NVJ/NVMM/NVMC) | не делалось | это строки окна торговли cTradeVOCore (экран Realm), не Province Info — вне куска |

#### Кусок В — кадры эталона для сверенного по коду, замечания валидатора 24 (критерии 10, 11)

Сняты допущения этапа 24 (`stages/24-ui-tails/out/assumptions.md`: governor2 📖, NoJewel 📖, строка ягуаров и ветви с мясом
📖) — записано во «Входящие» `stages/24-ui-tails/STAGE.md`.

| Что | Как в порте / как снято | Статус |
|---|---|---|
| warning_governor2 (школа не звериная при Education Centre, FUN_081d86d0) | `governorWarning`; кадр: a4-s6 с дворцом №477 `upgraded = 1` (правка .tsg портом), консоль `man governor 0 1`, «+» рабов Barrack1 №475 | ✅ полоса 100 % (gov2-0 — сообщение, gov2-1 — срок истёк), сквозным сеансом порта |
| Поле дворца +0x230 = Education Centre | правкой сохранения (эталон грузит, обход даёт 2 — память: `DAT_084ca128 = 2`) | ✅ |
| cVOBldMIB: верхняя кнопка (pg1, сообщение 0xc6 + 2j) — «добавить», нижняя (pg2) — «убрать» | **было наоборот** (`add: msg !== 0xc6`) — исправлено (`view/panels/province/palace.ts`) | ✅ код Notify 0x80e1f70 + кадры warn/governor (нижняя — UnassignMan 3(5) → 2(4)) и governor2 (верхняя — AssignMan) |
| Подсказка Ceremony _NoXP | жрец Луны опыта 0 в High Moon Pyramid (консоль + правый щелчок, без перезагрузки) | ✅ панель и полоса 100 % |
| Подсказка Ceremony _NoJewel | то же с selap `HIGHPRIEST_MINXP=0`, `EGY_DB_FOPAP_ARA=1000` (драгоценностей 450) | ✅ панель и полоса 100 % («You need 1000 jewels…» — «%d» = цена); с исходным selap (200 при 450 и опыте ≥ 1000) — по коду 📖 (опыт консолью не задаётся) |
| Строка ягуаров окна еды (все ветви: «все трое», «люди + ягуары») | рабы → ягуары правкой .tsg портом (каста 2: класс и +0xb3; у ягуара нет добавки cWorker), Info из Realm без входа в провинцию | ✅ окно еды и экран 100 % (f31-jag, f31-jagmeat, f31-all) |
| Ягуар из раба: прочие поля (здоровье, характеристики, место) — раба | окну еды важны только каста +0xb3, hp, doing | ❓ так ягуар в игре не появляется (рождается в логове); в провинцию с такими ягуарами не входили |
| Ветви с мясом | рабы на ранчо №480 «+» MIB в сеансе эталона (a4-s6) | ✅ f31-meat («только люди» с мясом), f31-jagmeat, f31-all |
| Сквозной сценарий в сеансе порта: консоль `man governor` | тест создаёт наместника копией свободного раба (каста 7, без cWorker, новый номер) | ❓ поля, кроме касты и живости, у консольного — свои; обходу FUN_081d86d0 важны только каста, hp, doing |
| Сквозной сценарий: паузы `sleep` | без меток памяти (наборы этапа 24) — кадры провинции 12/с; governor2 — метки живого сеанса (кадр провинции перед каждым действием) | 📖 у наборов этапа 24 строки короче окна — фаза +0x84 не видна; у governor2 кадры совпали по меткам |
| Боковая панель на кадре входа после Load (a4-s6) | у эталона — шапка постройки сохранения («Large Barracks») без подпанели, у порта — пустая панель (остаток 18733) | не разбиралось (вне куска: восстановление выделения при загрузке) |

#### Кусок Г — окна и ввод, которых не было в порте (критерий 9)

##### Г1 — выбор людей по касте клавишами (`warning_nomantype`, FUN_081e1aa0)

Снято допущение этапа 24 (`stages/24-ui-tails/out/assumptions.md`, `warning_nomantype` — «выбора клавишами в порте нет»;
кусок Е — «клавиши групп … ❓ вне куска» — остаётся, ниже) — записано во «Входящие» `stages/24-ui-tails/STAGE.md`.
Код — `port/src/app/keysel.ts`, оболочка `shell.ts` (ветка клавиши провинции), сеанс `session.ts` (действие `noManType`).

| Что | Как в порте | Статус |
|---|---|---|
| Клавиша карты провинции (cVOProvinceMap::Notify, событие 8): Ctrl — FUN_081e2120, иначе Alt — FUN_081e1aa0, иначе FUN_081e2330 | `provKeyRoute`; F1…F3, i, m и звук F-клавиш — только без Alt/Ctrl; стрелки — всегда (матрица клавиш) | ✅ Alt — память эталона (11 шагов); Ctrl-ветка 📖 |
| Условие Ctrl-ветки: cProvince +0x400f8 ≠ 0 | считается всегда ненулевым (провинция на экране) | ❓ |
| Буквы → наборы «трубы» 0xe (a 0 без Shift; d 5, f 7, h 8, j 4, l 1, m 0xc, n 0xd, p 10, s 0xb, t 9, u 2, w 3, y 6) | `KEY_SELECT` | ✅ y, h, p, s, u, f, l, m, a, w (память); d, j, n, t — 📖 |
| Наборы FUN_081de5d0 case 0xe (одиночки / командиры / подчинённые, касты, vslot2 «боец», vslot42 6/7 «жрец», vslot58/59 место и «работник», сфера ≠ 5, HP ≤ max/2) | `KEY_SETS` | ✅ наборы 6, 8, 10, 0xb, 2, 7, 1, 0xc, 0, 3 на init.dat; 4, 5, 9, 0xd, 10 (жрецы) — 📖, юнит-тест на состояниях `built/keysel-rare`, `-wounded`, `-priests` (эталоном не сверены) |
| Shift — «переключить»: выделенный → Remove (дыра), иначе Add (первая пустая ячейка) | `keySelect` (toggle) | ✅ hero: ячейки [—, —, 768] = эталон |
| Счётчик подходящих (и когда Add не взял) = 0 у игрока → cWarningMsg warning_nomantype | действие `noManType` → `msgBarPost` | ✅ p и w — сообщение в памяти и кадр полосы |
| После клавиши — сообщение 0x2b (панель людей) | `selectionChanged(pn, null, true)` — панель людей, если панель показана; скрытую не открывает | ✅ кадр без панели (панель скрыта до пробела) |
| Ползунок блока значков снимается и при показе боковой панели (пробел / sp) | `menSliderStep(…, sideOpened)` | ❓ механизм RemoveTree не разобран; ✅ 4 кадра (вход со скрытой панелью → пробел → Alt+клавиша: ползунка нет, порт рисовал) |
| Порядок обхода — порядок списков провинции порта (singles, groups) | как в сохранении | ✅ порядок ячеек = эталон во всех 11 шагах |
| Alt + цифра — «труба» 7 (FUN_081bf5d0, вызвать группу), Ctrl + цифра — «труба» 6 (FUN_081bf900, запомнить); группы — биты +0xfa людей (поле сохранения) | **не сделано**: группы меняют состояние людей (+0xfa) — нужна команда ядра (бой/ядро), это механика симуляции, не ввод | ❌ остаток (ниже, «не сделано») |
| Alt + i (case 0x14: работники выбранной постройки, условие окна +0x88d0 панели), Alt + пробел (case 0x51: центр на одном выделенном, «труба» 0xc), Alt + b / v (консоль), Ctrl-ветка FUN_081e2120 (Tab — центр на выделенных, d — «труба» 0x25) | не сделано | ❓ не разбиралось до конца (условие панели +0x88d0 и «труба» 0xc/0x25 — не за этот кусок) |
| Браузер: Alt + буква — e.key (на macOS Option даёт другой символ) | keyCodeOf по e.key | ❓ на macOS Alt + буква может не сработать |

##### Г2 — выбор касты для ставящейся постройки (cVOBuildingSelection 0x80fb1e0)

Снято допущение этапа 24 (`stages/24-ui-tails/out/assumptions.md`, кусок В2: «Выбор касты работников ставящейся постройки — панели в
порте нет») — записано во «Входящие» `stages/24-ui-tails/STAGE.md`. Код — вид `port/src/view/panels/province/bld-select.ts`
(ребёнок боковой панели `bldsel`), ввод `app/panels/input.ts` (`place:` / `bldsel:`), оболочка `shell.ts`, сеанс `session.ts`.

| Что | Как в порте | Статус |
|---|---|---|
| Когда: щелчок по кнопке сетки постройки типов 9, 0x1f, 0x1c, 0x14, 0x13, 0x17, 0x19, 0x1a (cVOBuildings::Notify → 0xed → FUN_080fd6c0): панель вместо сетки, mouseState 0 | `place:` → `choosing`, ребёнок `bldsel`; щелчок по карте не ставит, правая — не снимает | ✅ память (mouseState 0) и 4 кадра |
| Призрак на карте при выборе | нет (`ghostOf`: `choosing`) | ✅ кадры (призрака нет; после выбора — есть) |
| Раскладка по типу (FUN_080fbb70): School1 — 3, казармы — 3, School2 — 5 кнопок; v1/v2.raw (7, 0x8e) ключом; BLDTEXT_Train — середина строки в (0x50, 0x6a) | `bldselLayout`, `BLDSEL_PANEL` | ✅ боковая панель 100 % (School1, School2, Barrack1, Barracka2) |
| Лучник казармы без кузницы: фон как есть, значок Alfa, щелчка нет, подсказка _SelectManPic6_Not | `bldselDisabled`, кастомная отрисовка + область подсказки | ✅ кадр и щелчок (ничего), строка «You need a weaponsmith's workshop to train archers.» |
| Подсказки кнопок (SelectManPic1…8) и фона панели («NULL» — HTLE_GT_Building_Selection) | `button.help`, `helpArea` | ✅ память эталона: 14 кнопок и 16 точек фона = порту |
| Выбор (FUN_080fc760): каста постройке «в руке» (+0x224 SetEducatedType, +0xba), сетка (FUN_080fd5d0, mouseState 5), кнопка сетки не нажата | `placingCaste`, `gridReleased`, ребёнок `build` | ✅ память (+0x224 = +0xba = каста кнопки; mouseState 5) и 3 кадра сетки 100 % |
| Каста поставленной постройке — у оригинала на ghost'е до постановки; у порта — команда setEducation (экономика: educate) по событию buildingPlaced, в следующем такте | session.ts | ❓ такт задержки; learnTimer — по правилу educate (у оригинала SetEducatedType на ghost'е) — не сверено |
| +0xba (workerCastes[0]) = каста | не хранится: у школ и казарм MIB — [—, —, раб] (vtable+0xac/+0xb0), поле не нужно виду | ❓ влияние +0xba на что-либо, кроме MIB, не разбиралось |
| Типы 0x1c, 0x14, 0x19, 0x1a (Barrackb1/2, Schoolb1/2): раскладки нет — у оригинала остаётся прошлая (история объекта), кнопки касту не ставят | как после конструктора (3 кнопки 0x13, 0x14, 0xf) | ❓ в сетке Prophecy этих кнопок нет — недостижимо |
| b при панели выбора — панель людей, в руке пусто (0xb8: +0x1039e = 1 → FUN_080fd4f0) | `sideBuild` | ✅ память (в руке 0, mouseState 0) и кадр панели людей 100 % |
| cVOBuildingSelection::vslot2 — сообщение (4, 2): сетка + cProvince vtable+0x34 | не сделано | ❓ что за сообщение (4, 2) и vslot 0x34 провинции — не разобрано |

##### Г3 — окно построений TeamHandler (FUN_08180230) — **не сделано**, разобрано и снято с эталона

Окна в порте нет (допущение этапа 24 «Окно построений TeamHandler — окна в порте нет ❌» остаётся). Сделано: разбор кода (ниже),
скрипт и кадры эталона двух состояний (`src/teamhandler_oracle.py`, `out/manifest-teamhandler.sha256`). Остаток — предложен
отдельным этапом (отчёт менеджеру): по объёму это отдельное приложение со своим экраном и циклом (~4500 строк псевдокода
FUN_08180230 и классов cVOTHHelpBar 1480, cVOInfWindow/F ~890, cVOLClub 369, cVOLdrWindow 139 + клиенты окон).

| Что (📖) | Статус |
|---|---|
| Открытие: клавиша t (FUN_081e2330 case 0x1f) и кнопка верхней полосы (cVOProvince::Notify 0xc1) → FUN_081e71e0: лидер окна — выделенный командир (cProvince vtable+0x5c, LEADER_CASTE), список командиров племени (+0x102e6); после закрытия — «труба» {4, 1, племя} и cProvince vtable+0x40 (выбранный командир) | не сделано; ✅ кадры: t без выделения — окно «одиноких», Alt+h → t — сетка строя героя |
| Свой экран (cScreen, ActivateScreen) и цикл до Exit; полоса подсказок cVOTHHelpBar (строки HTLE_* под курсором внизу) | не сделано; ✅ кадры с курсором на 9 точках двух состояний (строки «Select warriors you wish to arrange into formation», «Warriors in formation» …) — память полосы не снималась: объект на стеке FUN_08180230 (адрес — поиск vtable 0x836a880 в стеке) ❓ |
| Объекты: фон cVOBitmap (DAT_086467a0, файл ❓ — путь в статических конструкторах не найден), Exit cVOAButton (0x292, 2) — HTLE_THExitHelp; радио построений cVORadioB (0x5b, 3), 4 кнопки — HTLE_Formation1…4, группа — HTLE_Defaultformations; радио cVORadioB (0x19b, 3) из 6 cVOADefButton (+0xf0 = 5, 4, …; красные кнопки — поворот/форма ❓); объект (0, 0x23c) — полоса; cVOTHHelpBar (0x281, 0x1e); окно лидеров FUN_081852e0 (0xf, 0x89, 0x82×0x14c, DAT_08646140) + cVOLClub — HTLE_Choosealeaderofyours; cVOInfWindowF (0, 0x1e) — одинокие бойцы, HTLE_Looklonelymen; FUN_08187050 (0, 0x1e) — сетка строя 11×11, HTLE_Replacetheleaderandtheinferiors / HTLE_Inferiorwindow | не сделано (раскладка выписана здесь; Paint классов не разобраны) |
| Действия: перенос бойцов между «одинокими» и сеткой строя, выбор лидера, построение (SetActFormation / GetActFormation — «bad formation index»), поворот | не сделано. В ядре есть `menGroup` (GROUP/UNGROUP, combat/orders.ts) и шаблоны строя (combat/formation.gen.ts); команды «выбрать построение командира» и «место бойца в строю» в ядре нет — это механика симуляции (вне этапа): записано в отчёт для этапа-владельца боя |

<a id="этап-32-teamhandler"></a>

## Этап 32-teamhandler

Источник: [`stages/32-teamhandler/out/assumptions.md`](../../../stages/32-teamhandler/out/assumptions.md).

### Этап 32 — допущения (❓) и не сверенное с эталоном

Пометки: ✅ эталон / 📖 только по коду / ❓ предположение. Разделы — по кускам.

#### Кусок А — команды строя, наборы-группы, клавиши групп (критерии 1, 10, 11, часть 9)

Код: `port/src/combat/team.ts` (команды «трубы» 0x2b…0x33, наборы cManSet), `port/src/app/keygroups.ts` (клавиши), правки
`app/shell.ts` (маршрут клавиш), `combat/enter.ts` (наборы при входе/выходе), `sound/index.ts` (звук строя). Тесты —
`tests/team.test.ts` (по коду), `tests/team-oracle.test.ts` (против эталона, запись `work/32-teamhandler/team`,
манифест `out/manifest-team.sha256`, скрипт `src/team_oracle.py`).

**Сверено с эталоном** (`tests/team-oracle.test.ts`, 27 шагов до сохранения + 4 после загрузки, 0 расхождений в памяти):
выделение (ячейки), наборы cManSet (+0x400fc), биты +0xfa, командир каждого человека, сетка/поворот/formationLeading, места
в 4 сетках, клетки и шаблоны 4 сеток командира — после Ctrl/Alt + цифра, GROUP, панели строя (строй 1…4, j, b), сохранения,
загрузки и входа, вызова группы, UNGROUP одного командира.

| Что | Как в порте | Статус |
|---|---|---|
| 0x2b AddInferiorToLeader: оба живые, CanLead (FUN_08099190) → Man_AddInferior, без раскладки | `teamAdd` | 📖 (в эталоне не снято: команду шлёт окно построений — кусок Б/В) |
| 0x2c RemoveInferiorFromTeam — по каждому (UNGROUP одного, окно) | `leaveSquad` (заготовка этапа 14 теперь исполняется) | ✅ ungroup (UNGROUP одного командира — 0x2c каждому) |
| 0x2d ChangePosInForm — FUN_080a7cf0 (обмен с хозяином клетки) | `teamPlace` → `moveToPlace` | ✅ окно: place-hero, place-member (team-window-oracle) |
| 0x2e ChangeDefFormation(Form +5 — шаблон, Num +9 — сетка) | `teamLayout` → `layoutGrid` | ✅ окно: tpl-2, tpl-0 (team-window-oracle), tpl-2 → бой кадр в кадр (team-fight-oracle) |
| 0x2f SetActFormation: < 4 — formationLeading 1, сетка, FUN_081a6280, сбор; ≥ 4 — formationLeading 0 | `formation` (панель строя этапа 14) → `setActFormation` | ✅ form-1…form-4 (сетки, места, шаблоны) |
| 0x30 CopyFormation: места подчинённых и клетки сетки (шаблон и место командира в сетке To — как были) | `teamCopy` → `copyFormation` | ✅ окно: form-3-shift (team-window-oracle) |
| 0x31 / 0x32 TurnRight / TurnLeft (+0x1bd ± 1 mod 8), сбор | `formation` turn j / b → `turnFormation` | ✅ turn-j, turn-b, turn-b2 (+0x1bd: 0 → 1 → 0 → 7) |
| 0x33 AssembleFormation | `teamAssemble` | ✅ Exit окна: exit (team-window-oracle), кадр сбора и ход строя — team-fight-oracle |
| Окно построений: радио 4 строев — +0x1bc прямой записью (без «трубы», без раскладки; с Shift перед этим 0x30 текущая → новая); радио 6 шаблонов (cVOADefButton) — 0x2e(шаблон, активная сетка); 0x33 при закрытии (живой и ведёт строй) | `teamSetGrid` (+ `teamCopy`, `teamLayout`, `teamAssemble`) | ✅ team-window-oracle (17 шагов), team-fight-oracle (запись +0x1bc — после Do кадра, люди отвечают в следующем: кадр в кадр) |
| Обратная косая черта (FUN_081e2330 case 0x4c): один выделенный, ведущий строй — 0x2e(шаблон активной сетки, активная сетка) и 0x33 | `relayoutCommands` | 📖 |
| Звук строя: 0x2f — вне слышимости игроку событие 6, иначе 0x15 + k с громкостью (любому племени); игроку всегда 0x12; 0x31 / 0x32 — 0x14 / 0x13 | событие `teamSound`, `sound/index.ts` | 📖 (звук не сверялся) |
| «Труба» 6 (Ctrl + цифра) FUN_081bf900: пустое выделение — ничего; прежним членам бит снят; выделенные по ячейкам + подчинённые командира (без проверки «живой») | `manSetStore` | ✅ store-spies/hero/leaders/soldiers/team (наборы и биты; у командира — с подчинёнными) |
| «Труба» 7 (Alt + цифра) FUN_081bf5d0: Add членов набора к текущему выделению (без сброса) | `recallSlots` (оболочка) | ✅ recall-1/2/0/3/5 (recall-2: добавился к выделению — сброса нет) |
| Порядок исполнения: «трубы» 6/7 у оригинала — в следующем кадре cProvince::Do; у порта выделение (7) меняется сразу в оболочке, команда 6 — в ближайшем такте | как выбор по касте (этап 31) | ❓ разница в один кадр не видна в памяти между шагами |
| Вход: Man_PlaceOnMap — FUN_081bf6c0 по битам 0…8 (+0xfa), у командира — и подчинённые (бит каждому); группа 9 (клавиша 0) не восстанавливается; выход — наборы пусты | `manSetsRebuild` / `manSetsClear` (enter.ts) | ✅ reentered — состав наборов (85/87 номеров с повторами; бит 9 не восстановлен); порядок ✅ «командиры, одиночки, подчинённые» (menOfFrame), но порядок подчинённых после загрузки у порта обратный — см. ниже |
| Номер человека в наборе после его исчезновения и повторной выдачи номера другому — у оригинала ссылка обнуляется (FUN_081bf550, doing 10) | у порта отсеиваются по «живой» при вызове | ❓ |
| Alt + i (0x14): Clear только при «левый Shift отпущен, правый нажат» (Intuition +0x73 = 0, +0x74 ≠ 0); условие окна карты (+0x88d0 провинции) не разобрано | `workersSlots`: Clear по событию `rshift` (main.ts следит за ShiftLeft/ShiftRight; квалификатор сторон не различает) | 📖 Clear (тест team.test: без Shift и с левым — без сброса, с правым — сброс); ❓ условие окна карты |
| Alt + пробел (0x51): выделен один — «труба» 0xc → FUN_081d0b30 (Add всех живых его касты) | `sameCasteSlots` | 📖 |
| Ctrl + d (0xf): «труба» 0x25 → Man_Die выделенным | `menKill` | 📖 |
| Ctrl + Tab (0x45): FUN_081bffc0 — счётчик +0x40e40 − 1 (< 0 → n − 1), idx-й непустой выделенный; FUN_081e2120 — клетка → точка ((X − c + 1)·16, (X + c − 1)·10), X = x + y/2, c = (y + 1)/2 − x; FUN_081e74d0 — скорость прокрутки мышью (точка − камера)/2 − окно/4 (дальний вид — ×0x12/0x60, ×0xc/0x3c); дальше кадр прокрутки | `cycleStep`, `cycleScroll` (keygroups.ts), оболочка — `tabIdx`, `input.mv` | 📖 (team.test: формулы, оболочка — камера приходит к человеку); ❓ начальное значение счётчика (0) — запись в конструкторе не найдена; против эталона не снято (камера) |
| Ctrl + z (0x25) при отладочном флаге DAT_084c9124 | не сделано (отладка) | 📖 |

##### Строй в деле (критерий 9, часть) и найденные ошибки входов

| Что | Статус |
|---|---|
| Строй в деле — **кадр в кадр** (кусок В): каждый кадр записи (team: 2920 кадров до сохранения; teamfight: 2787) клетка и ST каждого человека племени 0, ГСЧ, отряд, сетка, поворот и шаблоны героя = порту; после паузы клетки отряда 42 из 42 (form-2/4, turn-j, form-1 settled). Кадр ввода — по следу команды в трассе (живой эталон получает ввод по часам): «труба» — порту в кадре E − 1, прямая запись окна (+0x1bc) — в E (`tests/lib/team-trace.ts`) | ✅ team-oracle, team-fight-oracle |
| Раньше было 36…38 из 42 — три причины, все вне строя: (1) кадр ввода не известен (ставился кадром прошлой записи — на 10…18 кадров раньше); (2) **вход в провинцию (этап 8, не исправлено)**: трое (№55, 56, 762) в init.dat стоят на клетках-барьерах (тип 4), у эталона с первого снимка — в соседних проходимых, у порта — на барьере; тесты ставят их в клетки первого снимка эталона (`fixBarrierMen`) — «Входящие» этапа 8; (3) **Rest/0xf (этап 8, исправлено)** — ниже | ✅ объяснено; ❓ где оригинал переставляет людей с барьера |
| **Ошибка этапа 8 (исправлена в куске В, решено без человека):** Rest/0xf у оригинала — подчинённый всегда зовёт WalkToTarget (пути нет — «путь кончился, не дошёл»: Rest → 0x10), не подчинённый — Man_GoToWork; у порта было «пути нет — запросить путь, оставаясь в 0xf» — после пустого обхода (FUN_08150570, путь длины 0) подчинённый стоял в 0xf и тратил ST, скорость падала, толпа расходилась (teamfight №1618 @1437). Исправлено в `combat/frame.ts`; combat-*, combat-rng-exact, magic-exact, play-chain, playthrough, ai-tactics — зелёные. «Входящие» этапа 8 | ✅ team, teamfight кадр в кадр |
| **Ошибка этапа 8 (исправлена, решено без человека):** Follow при командире в Rest/0xd (и прочих выходах LAB_080a69b1) — у оригинала Man_GoToWork(0), у порта было «ничего» → подчинённые после выбора строя стояли. Исправлено в `combat/squad.ts follow`; сбор FUN_080a9c80 — ещё стирает цель/путь и снимает из очереди пути (FUN_0809c5e0, FUN_08153f70). Записано во «Входящие» этапа 8 | ✅ form-*-settled |
| **Ошибка этапа 5 (исправлена, решено без человека):** клетки сеток строя в .tsg лежат по столбцам (FUN_08190160: x внешний, y внутренний), кодек читал их как по строкам — после загрузки сетки были транспонированы. Исправлено в `core/save/codec.ts grids` (запись — обратно, байты те же). Записано во «Входящие» этапа 5 | ✅ reentered: клетки сеток = памяти эталона |
| Порядок подчинённых после загрузки: Д-1 этапа 5 (cManList::Load FUN_08147540 кладёт членов в голову списка — порядок переворачивается; ✅ save-oracle) — у порта так же (`loadNormalize`). Но наборы эталона после входа (FUN_081bf6c0 при Man_PlaceOnMap: командир, затем его подчинённые **в порядке списка**, повторы пропускает FUN_081bf550 — сам не переворачивает) идут в порядке файла (790, 777, …), у порта — в обратном. Значит, между загрузкой и входом список у оригинала переворачивается ещё раз; где — не найдено (просмотрены FUN_081ca040, Man_PlaceOnMap, FUN_081bf6c0; записи в firstInferior — только AddInferior). Правка `loadNormalize` сломала бы save-oracle (байты X→Y верны) — оставлено; тест сверяет наборы после входа как мультимножества | ❓ «Входящие» этапа 5 |
| GROUP (0x29 FUN_081c4f40): вступивший снимается с выделения (FUN_081c0570) — у порта оболочка снимает в кадре выделенного подчинённого при выделенном командире (`shellProvinceFrame`); флаг 0x80 у снятых — не сбрасывается командой ❓ | ✅ group: выделение [768] |

#### Кусок Б — окно построений TeamHandler (критерии 7, 8, действия для 9, основа 4)

Код: `port/src/view/panels/windows/teamhandler.ts` (вид: раскладка, Paint классов, дерево подсказок), `port/src/app/teamhandler.ts`
(состояние окна, данные вида, ввод → команды), `port/src/app/teamhandler-lab.ts` (вид лаборатории), `states/built/team.ts`
(8 состояний), правки `app/shell.ts` (открытие клавишей t и кнопкой form, ввод окну, выделение после окна), `app/session.ts`
(рисование окна вместо провинции, мигание, указатель-человек), `combat/team.ts` (команда `teamGridCustom`, `gridsPeek`).
Тесты: `tests/team-frames.test.ts` (кадры эталона), `tests/team-window.test.ts` (ввод → команды, оболочка),
`tests/team-help-oracle.test.ts` (полоса против памяти эталона), `tests/team-lab.test.ts` (лаборатория, снимки).

**Сверено с эталоном:**
- 25 кадров окна этапа 31 (none — t без выделения, hero — Alt+h, t, comm — Alt+l, t; курсор в 9 точках; щелчки по радио строев):
  весь кадр 800×600 = 100 % вне маски курсора 29×26 от точки (всё отличие без маски — ровно курсор move.spn); мигание
  выделения лидера — кадр совпадает с одной из двух фаз (select.raw / select2.raw) ✅. В оболочке (AppSession: Alt+h, t) кадр
  = кадру hero ✅.
- Лидер окна — cProvince vtable+0x5c: при трёх выделенных командирах (Alt+l) окно без лидера (кадр comm = none) ✅ — порт:
  «выделен ровно один командир».
- Бегунок окна лидеров: dragbox.raw шире slider.raw на 1 — x = −1 (FUN_08185e20, отсечение ползунком) ✅ кадр.

| Что | Как в порте | Статус |
|---|---|---|
| Раскладка FUN_08180230 / FUN_081852e0 / FUN_08187050, картинки статического конструктора FUN_0818a880 (data/teamh/*) | `TH_*`, `teamPanel` | ✅ кадры |
| Значок FUN_08183000: кадр people.spn = vtable+0xac (MAN_CLASSES.infoFrame), верховный жрец — highpriests.spn; полосы (ш − 2)·HP / CAP_HP, (ш − 2)·опыт / MAX_XP; виды 0/1/2 | `paintManIcon` | ✅ кадры (вид 0 — одинокие и сетка, 1 — командиры, 2 — герой с именем); опыт > 0 и вид верховного жреца на кадрах не встречались — 📖 |
| Вид 2 (FUN_080993d0: vtable+0xb0 ∈ {2, 7, 8}) — касты 7, 13, 27, 33…35 (возвраты cMan_*::vslot42) | `KIND42` | 📖 (герой ✅ кадр) |
| Цвет второй полосы 0xff0000 (cColor: старший байт — синий) | `hline` | 📖 (на кадрах опыт 0) |
| Кнопка шаблона cVOADefButton: шаблон 11 × 11 HLineAlfa по 2 пикс., v·0xcd / max + 0x32 в R, командир 0xff00; крест iksz.raw при подчинённых > max (FUN_081a6240) | `paintDefButton` | ✅ кадр (без креста); max = наибольший номер места шаблона (FUN_081a6150 читает +0 объекта шаблона, FUN_081a5f50 его не разобран) ❓; крест — 📖 |
| Полоса cVOTHHelpBar: текст +0x78 в (x + 200, y + 9), small_black; каждый кадр — GetHelpText объекта под курсором (своя строка или родителя), «NULL» — пусто | `teamHelpText`, дерево `teamTree` | ✅ кадры (9 точек × 2 состояния) и память эталона по сетке 50 × 37 в двух состояниях — 3700 / 3700 (`team-help-oracle.test.ts`) |
| Ввод: нажатие в клиенте лидеров / cVOLClub / «одиноких» / сетке, отпускание в сетке (0x2d) / лидерах (0x2b, CanLead) / cVOLClub (0x2c); радио строев (с Shift — 0x30) и шаблонов (0x2e); выход — 0x33 | `teamInput` | ✅ 17 шагов действий мышью = памяти эталона (`team-window-oracle.test.ts`, out/scenarios.md) |
| Поворот в окне: **нет** — FUN_08180230 пишет в «трубу» только 0x30, 0x2e, 0x33; клиенты — 0x2b / 0x2d / 0x2c; 6 красных кнопок cVOADefButton — шаблоны (0x2e). Поворот — панель строя (0x31/0x32 j/b) | — | 📖 тест: обход экрана щелчками и отпусканиями (с Shift, с каждой кнопкой) — команд поворота нет (team-window.test); ✅ поворот после окна в бою — team-fight-oracle turn-j |
| Нажатие на клетке сетки с человеком: шаблон активной сетки лидера := −1 прямой записью | команда `teamGridCustom` | ✅ шаг place-hero (шаблон сетки 3 → −1) |
| Каждый кадр цикла окна «труба» {4, 1, племя}; после окна — она же и cProvince vtable+0x40(лидер) | порт: после закрытия выделение := лидер окна (или пусто) | ✅ после Exit SelectedMen = [герой]; разбор «трубы» 1 внутри цикла не сделан (выделение во время окна не видно) |
| «changeform» (cMsgSender::Send(&DAT_08645c28, строй) при радио строя) — **не звук**: подписчик — cVOManPanel (Subscribe «changeform») — радио строя боковой панели | панель строя порта рисует +0x1bc каждый кадр (`formationElements`, FUN_080df830) | 📖 (team-window.test) |
| Мигание выделения лидера — каждый Paint (DAT_084c9730); у порта — раз в кадр провинции | `teamFrame` | ❓ частота (✅ обе фазы на кадрах) |
| Указатель-человек cSprMan (кого тащат): кадр значка в точке курсора | `paintManPointer` | ❓ (cSprMan не разобран, кадра перетаскивания нет) |
| Ползунки окон лидеров и «одиноких» — рисуются, не тащатся (прокрутка списков длиннее 7 командиров / 170 человек). По коду известно: cVODragBox::Process — тащится со смещением захвата, Bound — в пределах ползунка, GetYY = (y − y0)·0xffff / (H − h); cVOSlider::Notify — значение = min + YY·(max − min − (page − 1)) / 0xffff; FUN_08185e20 — диапазон окна лидеров max(n·0x2e − 0x14c, 0) и высота бегунка. Какие поля ползунка min/max/page у двух окон и как клиент сдвигается — не разобрано до конца | не сделано (состояния team-many-leaders, team-many-lonely показывают длинные списки без прокрутки) | ❓ |
| Партия во время окна идёт (cProvince::Do в цикле окна); прокрутки карты нет (экран провинции не обрабатывается) | сессия тикает, `shellProvinceFrame` пропускает | 📖 |
| Окно закрывается само, если провинция закончилась (+0x40aad) | выход из провинции сбрасывает окно (goto) | 📖 |

#### Кусок В — строй в деле, клавиши, состояния, сохранение (критерии 3, 4, 9, 10, 11)

Код: `port/src/app/keygroups.ts` (Ctrl + Tab, Alt + i по правому Shift), `app/main.ts` (стороны Shift), `input/events.ts`
(`rshift`), `app/shell.ts` (Ctrl + Tab → скорость прокрутки), `combat/frame.ts` (Rest/0xf — правка этапа 8), `states/built/team.ts`
(+6 состояний). Тесты: `tests/team-fight-oracle.test.ts` (окно → бой кадр в кадр, teamfight.tsg), `tests/team-oracle.test.ts`
(кадр в кадр), `tests/lib/team-trace.ts`, `tests/team.test.ts` (Ctrl + Tab, Alt + i), `tests/team-window.test.ts` (поворота в окне
нет, changeform), `tests/team-lab.test.ts` (14 состояний). Скрипт эталона — `src/teamfight_oracle.py` (трассировщик: снимок
памяти на каждый кадр провинции), его же трассировщик в `src/team_oracle.py`.

| Что | Как | Статус |
|---|---|---|
| Окно → бой: GROUP 42 бойцов, t, строй 3, шаблон 2, Exit (сбор), j (поворот), приказ идти — каждый кадр (2787) клетки и ST людей племени 0, ГСЧ, отряд, сетка/поворот/шаблоны героя | `team-fight-oracle` | ✅ 0 расхождений (три независимые съёмки — все 0 после правки Rest/0xf) |
| Снимок трассы — последний при неподвижных счётчике кадров и ГСЧ; ГСЧ снимка = порт + 1 (Rnd контрольной суммы следующего кадра, как combat-walk-exact); 1…2 кадра на запись — count = порту (кадр без паузы Sleep: снимок до контрольной суммы), допуск ≤ 1 % кадров | `TraceRun.noSleep` | ✅ объяснено (на таких кадрах клетки и ST совпадают) |
| Кадр ввода у живого эталона — по часам; в тесте — по следу команды в трассе (E − 1 для «трубы», E для прямой записи окна) | `planOf` | ✅ без свободных параметров: одно правило для всех шагов трёх записей |
| Вход: трое на барьерах init.dat (№55, 56, 762) — у эталона в соседних проходимых клетках | тест ставит их по первому снимку эталона | ❓ место в коде оригинала не найдено — «Входящие» этапа 8 |
| teamfight.tsg (после действий окна): readSave → writeSave побайтно с 0x40; сетка 3 / шаблон 2 / поворот 1 / места 42 бойцов = памяти эталона; цикл загрузки порта — поля строя те же | `team-fight-oracle` | ✅ |
| Состояния каталога: 14 (`built/team-*`), из них 6 куска В — группы битами +0xfa (по эталону store-soldiers), отряд из всех бойцов, повёрнутый строй, смена лидера, больше 7 командиров, больше 170 «одиноких»; у каждого — снимок вида | `states/built/team.ts`, `team-lab.test` | 📖 (поля — правка, как консоль; числа битов — эталон) |
| Ctrl + Tab — против эталона не снято (камера: только вид) | — | 📖 |

<!-- ❓ в коде: начало (npm run gen:assumptions) -->
- `port/src/app/keygroups.ts` — `*  (+0x88d0 провинции) не разобрано ❓. */`
- `port/src/app/teamhandler.ts` — `//   Каждый кадр цикла: «труба» {4, 1, племя} ❓ (снять выделение), cProvince::Do (партия идёт), лидер умер / призрак — его`
- `port/src/app/teamhandler.ts` — `*  частота цикла окна у оригинала — кадр cProvince::Do ❓; ✅ кадры эталона — одна из двух фаз). */`
- `port/src/combat/team.ts` — `*  menOfFrame ❓). */`
- `port/src/view/panels/windows/teamhandler.ts` — `const max = t.reduce((a, b) => Math.max(a, b), 0); // FUN_081a6150 — +0 объекта шаблона (наибольший номер места) ❓`
- `port/src/view/panels/windows/teamhandler.ts` — `*  (_DAT_08645ca0 = 100 + номер кадра); кадр — в точку курсора со своим сдвигом, как значок (cSprMan не разобран ❓). */`
<!-- ❓ в коде: конец -->

<a id="этап-33-feedback-3"></a>

## Этап 33-feedback-3

Источник: [`stages/33-feedback-3/out/assumptions.md`](../../../stages/33-feedback-3/out/assumptions.md).

### Этап 33 — допущения

✅ сверено в эталоне / 📖 только по коду / ❓ предположение. Подробности — [feedback-a.md](../../33-feedback-3/out/feedback-a.md), [feedback-b.md](../../33-feedback-3/out/feedback-b.md).
Блоки «❓ в коде» этапов-владельцев пересобраны (`npm run gen:assumptions`).

#### Туман и видимость (строки 2, 9, 10)
1. ✅ Круг видимости идёт со своими, «разведанного» нет; враг в тумане не рисуется; флажки в лесу, меньший круг в лесу — кадры эталона far0, walk1…4, f-near2, f-far3.
2. ❓ Туман — пересчёт суммой кругов по текущим местам (у оригинала — счётчики клеток по событиям Appear/Disappear). Расходится
   для «засветки» построек по кольцу (FUN_081b6310, зависит от порядка) и на один кадр при входе в лес (радиус у оригинала
   меняется после шага).
3. ❓ Фаза флажка — по номеру человека (у оригинала — по адресу объекта); место счётчика кадров в такте не сверено.
4. ❓ Круги Nature1 считаются после людей.
5. 📖 Сетевая ветка Man_IsVisibleToPlayer не делается. Радар берёт то же правило видимости (сам FUN_08124490 на это не сверялся).
6. 📖 Туман живёт в слое вида (как и раньше; в `.tsg` его нет и у оригинала). Миссии (М3, М11) его не видят — входящее этапу 12.
7. ❓ Скорость пересчёта на больших провинциях не мерялась отдельно (`province-frame-pace` зелёный).
7б. 📖 Засада на клетке леса: hideTime не меньше 1 (инвариант cMan::Process — hideTick); вид берёт его и для тех, кого не ведёт
   такт боя (работник экономики), — свой в лесу всегда полупрозрачный флажок. k25 (anim-oracle): лишний у порта раб №1292 в
   лесу (у эталона он внутри постройки — экономика входа) стал флажком, остаток −23/−20 пикс., вне его рамки кадр не менялся.

#### Щелчок и приказы (строки 11, 12)
8. ✅ Рамки попадания ближнего ([0,4,20,30] мечника) и дальнего (4 × 4) вида, «атака / идти», приказ на нажатие, клетка приказа при 4 положениях камеры, нет приказа по полосам — `records/oracle-hit.json`, прогоны `oracle_hit.py`.
9. 📖 Жрец без магии по врагу — «идти» (FUN_081c20c0 = 0): эталон даёт заклинание, ветку без магии им не проверить.
10. ❓ Постройка под правым щелчком в ближнем виде — по пикселю картинки (у оригинала FUN_0813bde0 — след в клетке); не менялось.
11. ❓ Посылка 0x21 после приказа и «подобрать» по пустому предмету — не разобраны.
12. 📖 Видимость цели приказа — по туману порта; случаи 1б, 1в, 5а–д, 7, 7б матрицы строки 12 — по коду.
13. ❓ **Строка 12**: ошибки порта, из-за которой приказ в дальнем виде не уходит, не найдено; объяснение «выделение щелчком
    мимо точки 4 × 4 / свои за краем окна» — предположение. Вопрос человеку — в `sprints/sprint-4.md`.
14. ❓ Новых состояний каталога для тумана нет: `built/land-gates-32` + команды в адресе лаборатории (бой в `.tsg` не пишется) — решено без человека.
15. 📖 Курсор провинции берёт того же человека под курсором, что приказ (FUN_081e76e0 → +0x40e44): видимый, со сдвигом идущего
    (`session.ts provPointerOf` — `sight` и поза с этапа 33). Без магии над врагом при выделенных «не бьющих» — указатель не
    трогается (null), как у оригинала.
16. ❓ (производительность, не правило) `AppSession.sightOf` заводит ленивую функцию на каждый вызов: курсор зовёт её каждый
    кадр, приказ — на каждый щелчок; пересчёт тумана при этом берётся из кэша `screenVisibility` (ключ — места и обзор своих),
    заново считается только `screenPeople`. Не трогал (без замеров — правка без пользы и с риском).
17. ✅ (по коду порта) Круги Nature1 (`Province.magic.fog`) доходят до видимости вида и в игре (`app/magic-view.ts fogEyes` → кадр провинции и приказ — `session.ts`), и в лаборатории (`app/lab-views.ts provinceLabScreen`): тест `feedback-fog.test.ts` «круг Nature1 доходит до видимости» (AppSession, `built/land-gates-32`; откат любого из трёх мест — красный). С эталоном круг не сверялся.

<a id="этап-34-feedback-4"></a>

## Этап 34-feedback-4

Источник: [`stages/34-feedback-4/out/assumptions.md`](../../../stages/34-feedback-4/out/assumptions.md).

### Этап 34 — допущения

#### Строка 6 — значки состава отряда на Realm
- 📖 (кадра нет): значки жрецов (`nepesegp`, касты 0, 0x15–0x18) и торговца (`nepesegt`, 0x20) — по switch `FUN_0812bf60`;
  на кадрах эталона были только l (ламы), s (раб), h (воины). Чужие отряды без значков — ✅ (m2-sl-31: отряд племени 2).
- ❓ Когда пересчитывать: оригинал пересчитывает флаги при загрузке, создании отряда и в ежесуточном кормлении
  (`FUN_0812bfd0`); порт считает их из людей отряда на каждом кадре. Разница возможна только внутри суток, если люди
  отряда умирают не в кормлении (бой Realm) — тогда порт снимет значок раньше.
- ❓ Видимость чужих отрядов (+0x48 / `DAT_084c9d8e`) и племя отряда (`FUN_0812c1e0` ↔ поле 4) — как было у этапа 6, не трогал.
- 📖 Выделение +0x4d: в порте — отряды из `realmPanels.sel` (щелчок по отряду, этап 14); ✅ кадр одного выделенного
  (unit-click1). Несколько выделенных сразу на кадрах эталона не встречались.
- Порядок рисования отрядов — порядок коллекции (каждый: выделение, фигурка, значки), как цикл `FUN_0812cc80` по отрядам ❓
  (наложение двух отрядов в одной точке — m2: караван и раб — ✅ совпало).

#### Строки 4, 5, 8 — клавиши
- **Своё порта:** буквы и цифры — по месту клавиши (`code`), как на английской раскладке. У оригинала под X keysym зависит
  от раскладки ❓ (эталон снимали только с английской). Знаки, цифровой блок, F-клавиши — по `key`, как было.
- ❓ Ctrl/Alt + 1…8 браузер (Chrome, Firefox) может забрать под вкладки и не отдать странице — проверить Playwright нельзя;
  записано по известному поведению браузеров. Обход — Ctrl+Shift / Alt+Shift + цифра и цифра без модификаторов (у игры —
  тот же код: ✅ `34a-keys`); подсказка под экраном `play.html` — своё порта. Keyboard Lock (полноэкранный режим Chrome) не делал.
- 📖 Ctrl-маршрут у оригинала — при `cProvince +0x400f8 ≠ 0` (keysel.ts этапа 31); порт этого условия не проверяет (как было).
- Состояние `built/fb34-keys` — правкой полей (бит наборов +0xfa у людей 25), не командой: каталог собирается без карт
  провинций, а manSetStore требует открытую провинцию. Наборы при входе собираются из битов (Man_PlaceOnMap) — проверено
  тестом (`keys-layout.test.ts`: Load → вход → 1, 2, Alt+Shift+2). Рабочих (набор Alt+w) в 25 на старте нет — не добавлял.
  Лаборатория шлёт коды клавиш в обход перевода событий DOM: изъян видно только на `/play.html` (e2e `keys-layout-game`).


#### Строка 3 — наместник
- ❓ Момент выхода: у оригинала userCmd 5 исполняет кадр человека (следующий кадр провинции); порт выводит наместника сразу при
  команде buyGovernor. Разница — в пределах кадра (кто из людей раньше в этом кадре видит клетку занятой).
- ❓ Место выхода нет (все места заняты): у оригинала приказ остаётся и повторяется; у порта наместник остаётся в дворце.
- ✅ клетка выхода — одна из мест дворца; какая именно — порядок мест (ГСЧ входа), у двух прогонов эталона разная — точно не сверялась.
- ❓ Состояние `fb34-gov-bought` собрано без карты: место — первое по порядку, «встать можно везде».

#### Строка 7 — ChangeToEmuMode
- ❓ Не сделано: mode 3 (подбор предмета при выходе — перенос и подбор), vslot 0xfc у касты 25 (раб), prov.vslot61 (vtbl+0xb0
  = 6/7 — снятие с постройки), vtbl+0x98 → +0x44, `FUN_081c98d0` ReplaceToSmallMap (стоящие у края карты — внутрь или смерть),
  вместимость постройки (vslot7) при входе.
- ❓ Приказ, ещё не исполненный кадром (userCmd 2 пришёл, кадра не было): у людей прежний mode — не входят (так в коде; вводом
  у эталона такой выход не снять).
- ❓ 11 из 41 при групповом приказе в клетку (b34-march-esc) расходятся с эталоном не из-за выхода: цель группового приказа
  (`FUN_081c0fb0`) при непроходимой клетке смещения у оригинала — клетка щелчка, у порта проверки нет (`app/combat-orders.ts`).

<a id="этап-35-feedback-5"></a>

## Этап 35-feedback-5

Источник: [`stages/35-feedback-5/out/assumptions.md`](../../../stages/35-feedback-5/out/assumptions.md).

### Этап 35 — допущения (реализатор А, строка 13)

- ❓ Realm меняет владельца **открытой** провинции без шва боя (бой — заглушка или нет карты): люди переходят без понижения,
  как до этапа 35 (`realm/province.ts changeOwner`). У оригинала понижение есть всегда (📖 `Province_TransferTribe` не смотрит
  на открытость); на странице игры шов есть (все модули настоящие) — касается только лаборатории на заглушках.
- ❓ Что именно видел человек, когда «остались рабочие»: по коду (📖) люди переходят без понижения только при флаге 0 —
  мирное присоединение союзника (`Province_Annex`) и развязка М9; прочие пути — рабы. Сохранения человека с таким случаем нет.
- ❓ Флаг у вызовов `Province_ChangeOwner` из начальной расстановки сценария (`0x82176d1`…`0x8217b76`, `0x821d14a`) и
  `0x81f380f`, `0x81fb01b` не разбирал — на строку 13 не влияют.
- 📖 (не сверено эталоном отдельно) порядок внутри шага: у оригинала ChangeOwner обходит племена 0…7 по номеру; порт — так же
  (`changeOwnerMen`); сверено итогом (✅ касты, окно Victory), не по шагам.
- Попутно, не тронуто: `realm/province.ts changeOwner` ставит всем зданиям племя нового владельца, у оригинала Tent и
  RoadStone — всегда 10 (`FUN_081b0680` 📖; бой делает верно). Касается закрытой провинции.

---

### Строка 14 — допущения

- ❓ Выселение из построек при входе (начало FUN_081ca040) сделано только для **палаток**. Оригинал выселяет всех людей из
  всех построек и затем возвращает работников (проходы с Building_CanTakeWorker / FUN_081b78e0); порт держит работников внутри,
  как до этапа. Расходится, если работник не помещается в свою постройку (у оригинала — встанет рядом).
- ❓ Подчинённые отряда «из постройки» ставятся сразу за своим командиром тем же FUN_081ce810; у оригинала их ставит
  FUN_081cdb20 (не разобран) — порядок и клетки могут отличаться.
- ❓ Человек без места с причиной 2, у которого постройки уже нет: остаётся без места (у оригинала Man_PlaceOnMap печатает
  «on wrong position» и убивает его) — не сделано.
- ❓ Попутное: люди без места «из постройки», которые бывали и раньше (вышли из постройки в закрытой провинции, ученики школы,
  оружейная), теперь при входе встают у своей постройки (FUN_081ce810, 📖); эталоном отдельно не сверено.
- ❓ Палатки ставятся, только если у такта есть карта провинции (`SimContext.terrain`): в прогонах ядра без карт (сборка
  состояний, часть тестов) палатка остаётся, где была — как до этапа.
- ❓ Край мира у проверки места палатки (флаг 0x80) — по рамке, которая была у такта на момент входа (`edgeFramed` прошлого
  входа или «с рамкой»): палатки ставятся у центра, до края спираль не доходит.
- Не ❓, но не сверено эталоном: миссию 1 вводом в эталоне не проходил (бой на захват 5 Llama Lair); итог М1 в состояниях
  `fb35-m1-*` — правкой полей по записи С12 (✅ `enter-19-win`: 19 и жители — игроку, флаги М1 после выхода).
- ❓ (разбор check №1, Б) После Province_ChangeOwner в открытой провинции (Man_CmdStop(1) людям нового владельца) порт в
  m11/m12 тянет ГСЧ больше эталона (+171 против +19 за 35 кадров): поведение «стоп → отдых» в бою не сверено покадрово.
  Код оставлен как у оригинала; `known` late-missions обновлены — `scenarios.md`, раздел «Сдвиг ГСЧ в late-missions».

<a id="этап-36-feedback-6"></a>

## Этап 36-feedback-6

Источник: [`stages/36-feedback-6/out/assumptions.md`](../../../stages/36-feedback-6/out/assumptions.md).

### Этап 36 — допущения

Сведено из кусков А (строка 15, правая кнопка — кусок В) и Б (строка 16). Разборы — `feedback.md`, `feedback-b.md`.

#### Допущения куска А (строка 15)

- ❓ Попадание по **готовой** постройке отдельной сеткой эталона не снято (скрипт не нашёл готовую целиком в окне): сверено
  только щелчками по клетке (43, 69) храма (ни одного промаха) и по коду — FUN_081b4770 смотрит только маску следа, стадию не
  читает 📖. Стадия 1 стройки (`fb36-site-half`) — только порт и код.
- 📖 Щелчок по своей постройке при открытой панели выбора касты (bldsel) панель не меняет — только по коду (cVOProvince::Notify
  0xc2, 0x2a: FUN_080fd7a0 лишь при ребёнке +0x70 / +0x83ec); кадром эталона не проверено.
- 📖 Правая кнопка с постройкой «в руке» закрывает сетку построек (0x2c) — по коду (FUN_081e0510, событие 2, case 5 →
  FUN_081e0460(0x2c)); кадр эталона снят только для постановки (`placed`).
- 📖 Точка (560, 300) хода эталона «храм → земля → храм» оказалась у края следа храма — то, что щелчок мимо выбор не снимает,
  доказывает сетка (перед точкой выбран храм, после промаха — храм), а не этот кадр.
- 📖 Кусок В: правая кнопка в ближнем виде — постройка по клетке следа (FUN_081e0510, событие 2, FUN_0813bde0) — только по
  коду, правым щелчком эталон не сверен (у левой та же клетка local_6c ✅ сетки oracle_bld).

#### Допущения этапа 36, реализатор Б (строка 16)

Что взято без сверки с эталоном или упрощено. Разбор — `feedback-b.md`.

##### Расстановка при входе (`core/placemen.ts`, FUN_081ca040)
- ❓ **Подчинённые отрядов** «стоят заранее» (занимают свои клетки до расстановки командиров и одиночек). У оригинала они
  встают позже — FUN_081cdb20 PlaceInferior: место в строю у командира (FUN_080a79b0), затем при занятой клетке — поиск
  FUN_08151160; не разобрано. Если одиночка стоит в клетке подчинённого — у порта уходит одиночка, у оригинала — подчинённый.
- ❓ **Работники с местом работы в этой провинции, стоящие на карте**, «стоят заранее». У оригинала их позже возвращают в
  постройку (FUN_081b78e0 / Building_CanTakeWorker) или ставят у выхода (FUN_081ce810); порт держит их на месте (как было до
  этапа 36). Работник в чужой провинции (место работы не здесь) у оригинала снимается с работы (vslot 0xfc чужой провинции) —
  порт его не снимает, только ставит в общем проходе.
- ❓ Люди в постройках (кроме палаток) — как раньше внутри; их клетки (поля x, y) расстановку не занимают — у оригинала все
  выселены в начале FUN_081ca040 и мест не имеют (📖).
- 📖 Племена, которые при бое ставит cBattleAI::Init (DAT_084c75b4 ≠ 0: ИИ 0…7, кроме игрока), в матрице людей во время
  расстановки ещё не стоят — их клетки не заняты (до этапа 36 порт считал их занятыми). Сверено только кодом: записей боя с
  людьми игрока в клетках людей ИИ нет.
- ❓ Тип клетки людей = байт клетки карты под ней (модель этапа 7, без изменений) — от него зависит «можно встать» и поиск.
- Остались расхождения с записями эталона place-s3-built / place-s6-year (не строка 16): люди построек (выселение и возврат
  работников, ❓ этапа 7/35) и трое в s6-year (326, 327, 328 у эталона — в одной клетке (76, 120): похоже на доигранный при
  выходе приказ «идти» в первые кадры, у порта таких приказов нет) — не разбиралось.

##### Групповой приказ (`app/combat-orders.ts`, FUN_081c0fb0)
- 📖 Карта для проверки «клетка непроходима» — `provinceTerrain` (байт клетки + постройки 0x40 + край мира 0x80 с рамкой
  `edgeFramed` + анимации карты 0xb) — та же, что у расстановки; ✅ b34-march-esc 41 из 41. Лаборатории (combat-lab,
  far-orders-lab, magic-lab) карту в приказ не передают — у них проверка, как раньше, только «вне карты».

##### Время до выхода
- ✅/❓ Приказ, отданный в последнем кадре перед Escape (тот же такт), у порта применяется со следующего кадра провинции — с 0
  кадров между щелчком и Escape люди стоят. У эталона «сразу» — 0,25 с (≈ 3 кадра), это сходится с портом при ≥ 1 кадре
  (b36-march0-reenter 41 из 41). Как оригинал ведёт себя, если Escape в том же кадре, что щелчок, — не проверено.

<a id="этап-37-feedback-7"></a>

## Этап 37-feedback-7

Источник: [`stages/37-feedback-7/out/assumptions.md`](../../../stages/37-feedback-7/out/assumptions.md).

### Этап 37 — допущения

- ❓ **Работники с местом работы в этой провинции** при входе не выселяются (держатся, где были). У оригинала выселяются все,
  а проход работников возвращает их в постройку работы (`FUN_081b78e0` / `Building_CanTakeWorker`) или ставит у неё
  (`FUN_081ce810`) — не разобрано. Так было и до этапа. Известное расхождение: s6-year, работник 1637 в чужом складе 468 —
  у эталона после входа в своей лесопилке 629, у порта в 468.
- ❓ Выход, который порт ставит сам перед «идти» из здания (`moveTo`, этап 8), **с работы не снимает** (как до этапа); какой
  флаг шлёт UI оригинала перед «идти» — не разобрано (решено без человека, `feedback.md`).
- ❓ Кнопка выхода всех (0xdb) у оригинала ещё выделяет каждого (труба 8) и снимает выделение (0xf) — порт выделение не трогает.
- ❓ Снятие с работы (prov vslot 0xfc) у раба оригинала сбрасывает и команду носильщика (`cMan_Slave::vslot61` 0x8251e20) —
  порт её не сбрасывает (модуль боя не трогает живое состояние экономики); после выхода снятый раб без места работы никуда
  не идёт, кроме случая, когда он был носильщиком в пути, — не сверено.
- ❓ «+» касты: кого берёт оригинал (у эталона «+» ×3 взял 838, 842, 1282; порт — первых свободных по списку) — не разбиралось;
  число назначенных и вошедших сходится.
- Не замечание 17, но видно на его сценарии: носильщики стройки, шедшие к складу при выходе из провинции, у порта оказываются
  в складе (у эталона все 20 строителей после готовности — у школы). Ход носильщиков — допущения этапа 7.
- ❓ Проверка «зажат» перед поиском пути (FUN_08153360) к постройке: клетки следа самой цели порт считает не преградой
  (`combat/requests.ts` `boxedIn`). У оригинала проверка смотрит байт типа матрицы людей (DAT_084c9320), а кто пишет его под
  постройками — не разобрано (этап 7); порт берёт байт карты с флагом постройки — «непроходимо». Сверено одним случаем:
  ✅ e37-plus1 — раб 794, окружённый людьми и следом школы, по «+» входит в неё. Для запросов к точке — как было.

<a id="этап-38-feedback-8"></a>

## Этап 38-feedback-8

Источник: [`stages/38-feedback-8/out/assumptions.md`](../../../stages/38-feedback-8/out/assumptions.md).

### Этап 38 — допущения

#### Строка 19 (прокрутка блока значков каст)

- ❓ **Начальное значение у загруженного s6-year.** По коду при каждом входе значение ползунка 1 (FUN_080cbc40), и у новой
  партии (и её сохранения после загрузки) первая группа с > 3 кастами прокручена на 1 ✅ (e38-slider, e38-reentry,
  e38-newload). У s6-year@X первая группа (4 касты) — прокрутка 0 и после повторного входа (e38-s6load, кадры a5-s6-year
  этапа 14). Почему — не разобрано (догадка: выделение рамкой с отрядами доходит до панели не за один кадр, в промежуточном
  ≤ 3 каст). Порт даёт 1. Затрагивает только начальную прокрутку первой группы после входа.
- ❓ **Прижим значения при уменьшении каст** (FUN_080cd200: значение > диапазона → диапазон, бегунок по значению) — 📖 по
  коду, отдельным кадром эталона не снят. Порт пересчитывает его на каждом событии ввода (оригинал — каждый кадр 0x40): если
  касты убыли без ввода (люди погибли), состояние прижмётся при следующем движении мыши; рисуется всегда прижатым.
- 📖 **Колеса нет**: libmvos_vvc_x берёт только X-кнопки 1–3; эталон кнопки 4/5 не принимает (XTest BadValue) — живьём не
  проверить.
- 📖 Взятие бегунка во время выезда боковой панели — не берётся (порт: только когда панель на месте); у оригинала бегунок
  едет с панелью и, видимо, берётся — не сверено.

#### Строка 20 (автоповтор зажатой кнопки мыши)

Механизмы и замеры — `research-20.md`; разбор — `feedback-20.md`.

- ❓ **Частота кадра ящиков М2 (Storage Limit, Tharm1, Trash, обучение).** У оригинала окна Realm и Province Info — циклы
  без ограничителя кадра 📖 (эталон: 0,86 мс/кадр ✅; на машинах 2000 года — неизвестно). **Решено менеджером без человека:**
  в порте ящики шагают по кадру оболочки — это такт приложения `AppSession.tick`, который зовёт `requestAnimationFrame`
  (`port/src/app/main.ts`): частота монитора, обычно 60 Гц (16,7 мс; на мониторе 144 Гц — 6,9 мс; вкладка в фоне — реже
  или стоит). Фиксированного шага у кадра оболочки нет. Значит, за 1 с удержания ▲ значение растёт на 61 + 11·(60 − 40) = 281
  при 60 Гц (e2e: F кадров оболочки за ~1 с — см. `scenarios.md`), у эталона — на ~9 900. Шаги и разгон по кадрам — как у
  оригинала ✅.
- 📖 **«−» касты в панели выделенных (cVOManIcon)** — повтор с параметрами конструктора cVOAButton (4, 50, 20, 10000):
  ctor 0x80d5ea0 зовёт SetRepeatMode без SetRepeatValues, аргумент 6 конструктора кнопки (b3) = 1. Эталоном не замерялось.
  Накопитель acc (+0xe9) живёт в объекте кнопки между удержаниями; в порте — по id кнопки в `ButtonsState.acc`, до смены
  экрана (`goto` оболочки) ❓ — когда оригинал пересоздаёт cVOManIcon, не разбиралось. Разница — одно сообщение на k = 4
  (только если остаток acc ≥ 50).
- 📖 **epm «выгнать» (cVOBldMen, FUN_080f5020)**, **Tharm1**, **Trash**, **обучение** — те же механизмы (М1 / М2) по коду;
  эталоном не замерялись (замеры — «+/−» раба cVOBldMIB ✅ и Storage Limit ✅).
- 📖 **Обучение: верхний предел 999999** (FUN_08080d50: +0x33c) — порт теперь ограничивает `train` count им же; нижний 0.
- ❓ **Нажатие и отпускание в одном кадре провинции.** cVOAButton::Press не сбрасывает k (+0xe5) — сбрасывает только кадр
  0x40 без нажатия. Если отпустить и снова нажать быстрее кадра (83 мс), счёт k продолжится — порт делает так же (по коду),
  эталоном не проверялось.
- ❓ **Звуки при повторе.** Звук нажатия кнопки — только при нажатии (повтор кнопку не нажимает заново) 📖; звук выделения
  («−» касты) — при каждом изменении выделения, как у щелчка (`soundInput`) ❓.
- **Зажатый «−» по вошедшим** — исправлено (`feedback-20.md`): у работника, которого вела экономика, findRouteCounter
  догоняется за пропущенные кадры, когда его начинает вести бой (приказ). ✅ эталон b20/inside (4 внутри → 5 «−» → 0 внутри).
  ❓ Сколько кадров счётчик реально «нёс» у вошедшего — у оригинала его ведёт cMan::Process каждый кадр; порт считает по
  seenFrame (последний шаг экономики) — момент входа сверен только итогом (все вышли за ≤ 5 кадров).
- 📖 Фокус кнопок у порта пересчитывается раз в кадр оболочки (кадр браузера), у оригинала в провинции — раз в кадр
  провинции (research-20 §6) — не менялось.

<a id="этап-39-province-enter"></a>

## Этап 39-province-enter

Источник: [`stages/39-province-enter/out/assumptions.md`](../../../stages/39-province-enter/out/assumptions.md).

### Этап 39 — допущения

Всё, что взято с ❓ или не сверено с эталоном, — в трёх списках по частям этапа:
- [`assumptions-a.md`](../../39-province-enter/out/assumptions-a.md) — вход в провинцию (критерии 9, 10, 11);
- [`assumptions-b.md`](../../39-province-enter/out/assumptions-b.md) — смена владельца, снятие с работы, «зажат ли» (15, 13, 14);
- [`assumptions-c.md`](../../39-province-enter/out/assumptions-c.md) — выход из провинции и приказ в кадре Escape (12, 16).

#### Самое важное для играющего
- ❓ **Эталон под `out/run` идёт ≈ 30 кадров провинции в секунду, порт — 12.** Сценарии «N секунд у эталона» сверяются по числу кадров трассы.
- ❓ **Носильщики после входа трогаются на 2–3 кадра раньше, чем у эталона** (ход людей этапа 7); отсюда одно расхождение в `c/walk` (носильщик 976, 111 из 112).
- ❓ **Солдат, вошедший в чужую постройку, у эталона через ≈ 17 кадров выходит**, у порта сидит до конца — код не разобран (предложен отдельный пункт).
- ❓ **В «трубу» (исполнение в начале кадра) идут только приказы правой кнопкой**; остальное порт исполняет сразу. Разница видна, только если нажать и Escape в одном кадре.
- 📖 **PlaceInferior и prov.vslot35 при входе, дорожные камни при смене владельца, вход в постройку в кадре с проверкой мест** — только по коду: записей эталона на эти случаи нет (в Prophecy нет дорожных камней и отрядов с подчинёнными на входе).
- ❓ Вход в постройку в кадре у экономики и ИИ мест не считает.

#### Опровергнутое из прежних этапов
- Этап 37: «+» касты у эталона берёт 794, 834, 835 (не 838, 842, 1282 — тех только потеснили) ✅ `b39-plus3`.
- Этап 37: «след постройки-цели — не преграда» — у оригинала такого исключения нет ✅ `b39-boxed`; правка снята.
- Этап 37: «10 строителей в складе» — тест гнал 360 кадров вместо ≈ 1100 у эталона; правила совпадали.

<a id="этап-40-shell-tails-3"></a>

## Этап 40-shell-tails-3

Источник: [`stages/40-shell-tails-3/out/assumptions.md`](../../../stages/40-shell-tails-3/out/assumptions.md).

### Этап 40 — допущения

Всё, что взято с пометкой ❓ (предположение) или 📖 (только по коду, с эталоном не сверено). Подробности и звенья — в отчётах
кусков: `part-a-sound.md` (звуки), `part-b-realm.md` (подсказки Realm, подсветка, Stars3), `part-c-scroll.md` (прокрутки,
автоповтор), `part-d-magic.md` (заклинание правой кнопкой, su0conc, ящик обучения). Строки кода с ❓, которые этап добавил в чужие
модули, — в перечнях этапов-владельцев (`npm run gen:assumptions`: 6-shell, 16-panels-rest, 32-teamhandler, 5-core).

#### Звуки оболочки (кусок А; критерии 9, 10)
- ❓ **Горячие клавиши прочих кнопок.** Разобраны как переключатели (звучат на клавише) sator и build; как обычные (молчат) —
  6 кнопок Realm, sound/sp, stop/holdpos/patrol 📖. Остальные кнопки с горячими клавишами (окна, панели заклинаний, окно итогов)
  не разобраны — порт считает их обычными. Записи эталона (c3 Delete, c6/c7 Return) с этим согласны.
- ❓ **Звук выбора по путям, кроме мыши** (клавиши каст и групп, панели людей, окно построений) — по-старому, «выделение
  сменилось на непустое» (этап 21). Мышь — по командам «трубы» (FUN_081e0510 / FUN_081de5d0) ✅.
- ❓ **Порядок стопа при выходе из провинции**: постройки, затем заклинания, затем фон — в записях вместе не встречались
  (заклинания раньше фона ✅ c3).
- ❓ **Сообщение Realm 0 («враг пришёл»)** — фильтр звука по племени, как был (`FUN_0806a170` племя не проверяет; кто зовёт —
  не разобрано). Сообщение 1 (`tamadas`) ✅ c1.
- 📖 **Окно брифинга в провинции** (время уже заперто входом) — кнопка паузы молчит (`FUN_081f93f0`), с эталоном не сверено.
- 📖 **Третье нажатие кнопки вида при входе** — только для входа к своим у точки входа со сменой вида (единственный путь порта,
  где вид входа ≠ виду сохранения); вид 2 → 1 (`FUN_081d8ed0`) — по симметрии ❓.
- ❓ **Первый каст охраны Moon1/Sun1** (этап 21, spell-moon1/sun1): вставка в ufoList у порта на кадр позже эталона — шаг охраны
  в модуле боя/магии, не звук; звук фазы 0 = эталону. Во «Входящих» этапа 27.

#### Подсказки Realm и торговли, подсветка, Stars3 (кусок Б; критерии 11, 15)
- ❓ **Часы пульса подсветки**: у оригинала — микросекунды системного времени (`cDayTime::SetBySys`), у порта — сумма dtUs тактов
  оболочки (`AppSession.realmUs`). Фаза в кадре эталона случайна (реальное время); форма и период — по коду ✅ кадрами.
- 📖 **Синий и красный пульс подсветки** (состояния 1 и 2 FUN_081d6300: флаги +0x40aa8 и +0x40a31, осада): цвета — по коду FUN_081f8ff0; с эталоном сверен только серый пульс под курсором (состояние 3: память палитры, кадр `cmd.png`). Красный виден в снимке `pt-gates` (`playthrough-lab`), кадра эталона с осадой нет.
- ❓ **Частота кадров цикла Realm** (подсказка, Process полосы, шаг подсветки) — у порта кадр оболочки; влияет только на «маятник»
  длинных строк и момент, когда загорается подсветка (второй кадр подряд).
- ❓ **Порядок Process полосы и подсказки** в кадре Realm — как у провинции (этап 24).
- ❓ **Сообщения Realm (`message_*`) в полосе Realm** порт не показывает — полоса только для подсказок; у оригинала cRealm —
  полоса сообщений. В сценах сверки время на паузе, сообщений нет.
- 📖 **Tharm2** (окно торговли с маршрутом): строки по коду FUN_08196c70, сцены эталона нет.
- 📖 **Окна Settings, Storage, Diplomacy, выход**: строк кнопок у порта нет (не разбирались, вне пункта).
- ❓ **Кувшины маны**: «%d mana of … sphere» сверено только при мане 0.
- 📖 **Province Info из Realm**: полосу Realm под ним порт не трогает (цикл Realm стоит).
- ❓ **«Армии» на карте**: своей строки у отрядов нет — над отрядом имя провинции (✅ сетка c1-map).
- 📖 **Stars3: «в фазах ≠ 2 вихрь не рисуется»** (cSpell_Stars3::vslot9) — кадры эталона сняты только в фазе 2. Сами два спрайта
  (stars3b ключом + stars3s сложением, кадр, точка) ✅ — 28 кадров e40-stars3, сборка.
- ❓ **Stars3: проверка клетки под вихрем** `(клетка+4) & 0x1fff` — у порта нет (вихрь за край карты не шагает, `stars3.ts`).

#### Прокрутки и автоповтор (кусок В; критерии 12, 13, 16)
- ❓ **Скорость разгона ящиков ▲/▼** (Storage Limit, груз каравана, Trash, обучение) — **кадр браузера** (rAF). Ответа человека
  в `sprints/sprint-5.md` («Вопросы человеку») нет — критерий 16 «остаётся кадр браузера». Шаги разгона по кадрам = оригиналу ✅.
- ❓ **s6-year, Alt+s после входа**: в значке у эталона 61 раб, порт выбирает 59 — состав людей после входа (выселение из построек,
  этап 39); сверена только полоса ползунка.
- ❓ **Время жизни накопителя «−» касты**: у эталона — объект cVOManIcon (пересоздаётся при входе); у порта — `ButtonsState.acc`
  до смены экрана (как этап 38).
- 📖 **Смена диапазона ползунка лидеров TeamHandler** при смене списка (FUN_08185e20) значение и бегунок не трогает — порт
  пересчитывает только при перетаскивании; не сверено.
- Состояние `built/team-many-leaders` (этап 32) эталон не грузит («cAITeam::SetupFormation: Couldn't calculate formation»);
  для сверки взято сохранение эталона e40-team. Во «Входящих» этапа 32.

#### Заклинание правой кнопкой в дальнем виде (кусок Г; критерий 14)
- 📖 **Два и больше выделенных колдуна, подчинённые командира с кнопкой ≠ 0, союзник, предмет под курсором** — по коду
  (`FUN_081c23c0`, `FUN_081c28e0`, `FUN_081e0510`); у эталона жрец погибал раньше, чем удавалось выставить случай.
- ❓ **Тип цели 5** (vslot32 = 5, «и по врагу, и в клетку») — в таблице заклинаний порта такого нет, не встречается.
- ❓ **Точка за краем карты**: у оригинала 0x22 уходит без проверки, порт за край не колдует (как было).
- ❓ **Иезуит** (каста 27, vslot30 «2, если таймер 0») правой кнопкой колдуном не считается (как было).
- ❓ **Курсор дальнего вида** (`cursors.ts`: курсор заклинания только при одном выделенном) не менялся — правило `FUN_081e76e0` не
  разбиралось.

#### Что не сверено с эталоном без пометки в отчётах
- Ящик обучения у эталона снят только по верхней доступной строке (каста 0xf) — остальные строки тем же классом cVOValueBox 📖.
- e2e на `/play.html` проверяют ввод порта (мышь, клавиши); звук в браузере ухом не проверялся — журнал звуков порта сверяется
  с эталоном в node (`p2-sound`, `shell-sounds-40`).

<a id="этап-41-verify-tails"></a>

## Этап 41-verify-tails

Источник: [`stages/41-verify-tails/out/assumptions.md`](../../../stages/41-verify-tails/out/assumptions.md).

### Этап 41 — допущения

Всё, что взято с пометкой ❓ (предположение) или 📖 (только по коду, с эталоном не сверено). Подробности и звенья — в отчётах
кусков: `part-a-annex.md` (присоединение, `win`, мелочи), `part-b-missions.md` (успех миссий, стена М11, бегство из 25),
`part-d-wall.md` (стена М11 на карте, автобой), `part-g-fog.md` (туман, правая кнопка), `part-v-refs-magic.md` (ягуары, ГСЧ
панели, магия). Сводка сценариев — `scenarios.md`.

#### Снято этим этапом (было ❓/📖 в сводке или у соседей, теперь сверено или исправлено)
- **Мирное присоединение и «иногда остаются рабочие»** (замечание 13; хвост этапа 35 п. 5): с флагом 0 люди переходят как есть,
  с флагом 1 все становятся рабами ✅ (сцены `a-annex`, `a-m9`).
- **Консольное `win`**: люди при `TransferTribe(…, 1)` ✅ (С12, С13; хвост этапа 35 п. 4).
- **Успех М2, М4, М7, М8, М10 с наградами, снос стены М11 предметом, бой бегства из 25** (этап 28: «с эталоном не сверены ❓») ✅
  (`b-m*`, `lose-spain`); награды надеваются, предметы погибших в автобое падают.
- **Карта провинции статическая — стена М11 после сноса** (кусок Б): тайлы, проходимость, путь, повтор при входе ✅ (`d-wall`,
  `d-load`); соседи ключа М11 ±1 ❓ → 8 направлений ✅.
- **Туман в симуляции (М3, М11) нет ❓** (этап 33): М3 — туман ядра и засада ✅ (`g-m3`); М11 туман не читает — счётчик людей
  игрока в тайле 📖 (поле ✅). Засветка построек по кольцу — сверена (8 снимков) ✅.
- **Ягуары Nature6 не идут за жрецом и не дичают ❓** (этапы 26, 27): исправлено, кадр в кадр ✅ (`jag-follow`, `jag-wild`,
  `jag-far`, `jag-dark`).
- **Открытие панели человека тратит ГСЧ ❓** (этап 26): не тратит ✅ (`panel`) — так и было.
- **Магия вне сцен этапа 27** (заклинание на отряд, жрец ИИ, нейтралы, два наложения подряд — 📖 этапа 27): ✅ 5 сцен.
- **Правая кнопка по стройке** (📖 этапа 36): сетка эталона 429/429, 304/304 ✅; тест «не шлёт 0x2a» есть.
- **`BUILDING_GFX` w/h наоборот** (этап 36): исправлено в генераторе.

#### Присоединение, `win`, мелочи (кусок А; критерии 9, 10, 16)
- ❓ `Governor_Run` в `Province_Annex` порт не зовёт; у эталона в те же сутки никто в постройки не вернулся — совпало; следующие
  сутки отдельно не разбирались (сошлись, кроме ГСЧ визита).
- 📖 Снятие с работы при переводе племени в закрытой провинции (vslot45 → vslot61) — в сценах работников с местом работы не было
  (сверено «0 = 0»).
- 📖 Поля места (+0xfc, +0x100) после `Man_CloneAsCaste` в закрытой провинции (флаг 1) — не сверены.
- 📖 Выход из постройки в закрытой провинции (`realm/province.ts leaveBuildingClosed`, cProvince::vslot36 0x81d2ca0): +0xfc := 2,
  +0x100 := постройка, место (−1, −1), menInside − 1, +0xe9 := 0 — по коду; в a-annex ✅ только итог (причина 2, +0x100 = бывшая
  постройка), счётчик слотов постройки отдельно не сверялся.
- ❓ Подмостки: a-m9 — владелец 38 игрок правкой `.tsg`, люди — нейтралы; a-annex — дата союза правкой (в игре — 10 лет союза).
- ❓ Призрак неквадратной постройки «в руке» (16а) кадром эталона не сверен — сверен местом поставленной постройки.
- Р-ГСЧ визита (этап 28): a-annex +37, a-m9 −6; выбор Comm1 тактическим ИИ при входе в a-m9 — иной (этапы 17/42).

#### Успех миссий, бегство из 25 (кусок Б; критерий 11)
- Подмостки: `owner 0` консолью (М2, М7, М8 — «захват» не играется); `killtribe all|5` консолью провинции (М4, М10, М11; порт —
  Man_Die модуля боя в кадр f0 + 1 ❓); правки `.tsg` (М11 — жрец №1 снова племени 5, носитель Symbol of Power; М8 — носитель
  половин у дома колец).
- ❓ Приказ в дом колец — в кадр f0 эталона (щелчок между кадрами 670 и 684); `joinRings` порта — по `Man.building` на проверке, у
  оригинала vslot51 при подходе (FUN_0809c890) — в сцене результат одинаков.
- М8: расстановка misi008 в рамке края мира — расхождение (25 из 60; «Входящие» этапа 39); клетка героя М8 — следствие.
- ❓ Бой бегства: смерть в закрытой провинции (AI-автобой этим путём не идёт) — призрак, как было; ГСЧ хода (Enemy 79/80) — Р-ГСЧ.
- ГСЧ после визита во всех сценах — Р-ГСЧ (этапы 28/42), числом в `known` теста.
- ❓ `missions/body.ts giveItem`: награда без модуля боя (провинция закрыта / заглушка боя) кладётся в руки ненадетой; с модулем
  боя — надевается ✅ (b-m2). Ветка «без модуля» эталоном не сверена.
- 📖 Капитуляция спрашивает миссии провинции (`combat/battle.ts surrenderLoser`, шаг 16 cProvince::Do 0x81dad20…0x81daee0:
  слот 13 MissionList_AllowAutoBattle, слот 14 MissionList_AllSlot14): ✅ только ветка «авторасчёта нет — враг не сдаётся» (b-m11w);
  ветка «сдачи нет — игрок без бойцов не сдаётся» (М3) — по коду, тест проводки `verify-41m-gate`.
- ❓ `combat/battle.ts:173` (`e[3] = 0 ∨ p[3] = 0 → никто`): «у оригинала сюда не доходит» — у всех миссий слоты 13/14 одни и те же,
  строка — защита на случай миссии «авторасчёт да, сдача нет» (сейчас недостижима, `mutations.md` M15).

#### Стена М11 на карте, автобой (кусок Д; остаток критерия 11)
- ❓ Постройка на клетке пролома после сноса: у оригинала байт 2 | 0x40 до повторного входа, у порта байт 2 сразу.
- 📖 Байт [5] |= 0x80 («перерисовать клетку») не моделируется — порт рисует кадр целиком.
- ❓ Радар: земля радара порта строится по карте с правками; у оригинала — при входе (FUN_08124a80), посреди визита, вероятно, не
  перестраивается. Кадром не сверено.
- ❓ Анимация обрушения (спрайт walldestruct, cWallDestruct::vslot3) не рисуется — сверены кадры до и после.
- ❓ Длина анимации walldestruct.sp0 (DAT_08662f78) не читается: cWallDestruct снимается сразу после FUN_08215c30
  (`missions/descr/m11.ts wallUfoFrame`); момент записи тайлов (кадр F + 11) ✅ b-m11w.
- 📖 Карта провинции у оригинала — память cProvince, читается из .map при каждом входе и в .tsg не пишется; порт держит правки
  в `GameState.mapEdits` вне .tsg, вход и выход их снимают (`core/mapedit.ts`); индекс клетки W·y + x + (y >> 1); FUN_08215c30
  пишет байт [0] целиком после Place построек входа — по коду (итог карты ✅ d-wall, d-load). Правки ложатся только на карту
  своей провинции (тест `verify-41m` «V27»).
- 📖 Центр тайла М11 (x, y) → клетка (3x + (~y & 1), 3y) (`missions/descr/m11.ts`) — по коду; соседи по направлениям ✅ d-wall.
- ❓ `realm/autobattle.ts`: смерть в автобое без модуля боя (провинция без шва `die`) — сразу призрак, предметы не падают; с модулем
  боя ✅ lose-spain.
- 📖 `realm/autobattle.ts killLoneJaguars` (FUN_081eaf10): одиночные ягуары (каста 2) всех племён гибнут через Man_Die —
  по коду, эталоном не сверено (в записях автобоя одиночных ягуаров не было); тест — `verify-41m-realm`.
- 📖 Автобой с флагом 1 (TransferTribe / ChangeOwner): эталоном не сверено — в записях автобоя у побеждённых живых нет; в открытой
  провинции (Escape) отдельное племя — без понижения ❓.
- ❓ Приказ порта в сценах — в кадр f0 + 1 (щелчок между f0 и f1); пути совпали клетка в клетку.

#### Туман, правая кнопка (кусок Г; критерии 14, 15)
- ❓ Засветка по кольцу — сумма по местам, не по событиям: гистерезис у чужих построек вплотную не воспроизводится (ни в одном
  снимке не встретился).
- ❓ Маска следа для М3 — по флагу 0x40 в прямоугольнике постройки (как `combat/grid.ts footprintOf`); разойдётся, если в
  прямоугольник заходит след соседа. В g-m3 = эталону.
- ❓ М11: «люди игрока в тайле» — по живым на карте (не в постройке, не призрак); у оригинала — счётчик Appear/Disappear
  (умирающий, переполнение 4 бит > 15 — не разбирались). Отрицательный случай (чужой носитель) эталоном не снят — 📖, поле ✅.
- 📖 Подмостки g-m3: hp вора := 0 записью в память; e2e М3 — мечники у начала пути правкой `.tsg`.
- 📖 Кр. 15 сверен без выделенных (обработчик шлёт 0x1a/0x12 и без них); ветка «человек под курсором» не сверялась.
- ❓ Порядок счёта тумана: постройки по списку, затем люди, затем круги Nature1 (`core/fog.ts`) — на снимках совпало, порядок
  событий у оригинала не разбирался (строки ❓ — в перечне этапа 5-core).
- 📖 Прочие читатели `Man_IsVisibleToPlayer` (Nature4, Soul6, Stars2, Sun2, курсор и выделение) — не сверялись.

#### Ягуары, ГСЧ панели, магия (кусок В; критерии 12, 13)
- ❓ Выбор кнопки после Load: у верховного жреца Природы (правка кодеком) у эталона spellNo −1 с кадра 0, у низшего — 0; порт после
  Load держит 0 для всех — причина не разбиралась.
- ❓ FollowMaster «в отряде» (ягуары логова у хозяина ягуаров) кадр в кадр не сверен; в b-m2 ГСЧ визита ближе к эталону (+278 → +82).
- 📖 «Дикий ягуар невидим и стоит → Man_Die» — сценой не задето (25 вся в обзоре построек); юнит-тест по коду.
- 📖 После Load ягуар без хозяина (поле не в потоке) дичает — сценой Load не сверено.
- 📖 Дикий ягуар в постройке — `FUN_080a8b60(1)` (выйти) — не задето.
- 📖 `combat/frame.ts:418`: вход в провинцию поле хозяина ягуара (cMan_Jaguar +0x20c) не трогает (Man_ResetRuntime сбрасывает
  только поля cMan) — по коду; повторный вход с ягуаром эталоном не сверен.
- 📖 Обход cManList::Do (`combat/grid.ts`): человек, ушедший из списка во время обработки (Man_SetTribe дикого ягуара), не сдвигает
  обход ✅ v41-jag-wild; ❓ если ушёл и следующий узел — порт заканчивает обход списка (у оригинала не разобрано; в игре не бывает,
  `mutations.md` M29).
- 📖 Кнопка заклинания жреца Природы (cMan_JudasPriest4::vslot31 0x824f7c0) — 0xff (`app/magic-orders.ts`) ✅ v41-jag-follow.
- 📖 Ветка FollowMaster «хозяина нет» — по cMan_Jaguar::vslot52 0x823f5c0 и Man_ProcessUserCommand 0x80a15a4 (`combat/jaguar.ts`);
  сверены jag-wild / jag-far / jag-dark ✅, прочие ветки — выше.
- ❓ Сеть (`flag50`, `isMultiplayer`) — в Prophecy нет, не моделируется.
- Подмостки: hp жреца := 0 записью в память; кадр записи выбран сверкой из окна.
- `SOUL6_ANY_TRIBE` жрецом ИИ — не снять: ИИ высшие заклинания сам не колдует.

#### Что не сверено с эталоном без пометки в отчётах
- e2e на `/play.html` проверяют ввод порта (мышь, клавиши) и итог в состоянии; кадры экрана сверены с эталоном только у стены М11
  (`verify-41d-wall-game`, земля у пролома).
- Кр. 17: шагов и `.tsg` по замечанию 12 человек не дал — разбирать нечего, вопрос остаётся (`sprints/sprint-5.md`, «Вопросы человеку»).

<a id="этап-47-feedback-9"></a>

## Этап 47-feedback-9

Источник: [`stages/47-feedback-9/out/assumptions.md`](../../../stages/47-feedback-9/out/assumptions.md).

### Этап 47 — допущения (замечание 21, логово лам)

Всё, что взято без подтверждения записью эталона (📖 только по коду, ❓ предположение), и известные несовпадения.
Подтверждённое ✅ — в `research-21.md` (§2, §4, §5) и `scenarios.md`.

| # | Что | Пометка | Где в порте | Чем снять |
|---|---|---|---|---|
| 1 | Хозяин ламы ищется обходом мест логова (+0x94) по порядку; полный пропускается с приказом «выйти» | ✅ b10 (лама — следующему по местам) | `economy/school.ts` `findMaster` | — |
| 2 | Второй поиск (cProvince::vslot64) смотрит только не-командиров — погонщик снаружи лам не получает | ✅ a1, b1 (снаружи 120 / 5 сут — лам нет) | `findMaster` | — |
| 3 | Лама внутри, только если menInside < мест и хозяин в здании; иначе снаружи (+0xfc = 2, +0x100 = логово) | ✅ b1 (десятая), b10 (все снаружи) | `animalEmulation` | — |
| 4 | Без кукурузы в провинции таймер рождения стоит | ✅ a1 (177-е сутки) | `animalEmulation` | — |
| 5 | Кадр работников: сперва командиры-работники, затем одиночки — порядок списков в кадре | ❓ (итог ✅ bdrv: погонщик дошёл) | `economy/work.ts` `workersOf` | покадровая трасса с двумя работниками разных списков |
| 6 | Кандидаты «+» панели: сперва список командиров, затем одиночки (cVOBldMIB::Notify) | ✅ bdrv (готовый погонщик назначен) | `economy/commands.ts`, `app/warnings.ts` | — |
| 7 | Приказ «выйти» полному погонщику в закрытой провинции держится в памяти до входа; в .tsg не пишется; выход из провинции его стирает (ChangeToEmuMode → UserCmd_Clear) | ✅ b1, b10, b1r; стирание при выходе — 📖 | `combat/tactics-ops.ts` `leaveOrderMem`, `combat/frame.ts` `combatEnter`, `combat/enter.ts` `emuMode` | — |
| 8 | Подчинённый снаружи, чей командир в постройке, идёт «вслед» (Man_CmdToBuilding, userCmd 2): не лама/ягуар — сразу из Rest, лама — через «сесть» → Rest 0x10 | 📖 механизм; ✅ итог b10 (место заняла лама) | `combat/frame.ts` Rest, `gather` | — |
| 9 | **ГСЧ-зависимое при входе (остаток Р9)**: после правок 2ef0d3fa, f34d34c2 и memberRest (заход 2) b10e сходится покадрово (ламы и погонщики: здание, режим, состояние; клетки расстановки; вошла та же лама 320 в том же кадре 9). Не сверяются: (1) отряд погонщика, вышедшего при входе (10 лам, только «вошёл ли»), — порядок мест выхода логова перемешан ГСЧ при входе (FUN_081b0410), ГСЧ эталона к входу прожил историю процесса (count 1416, у порта 6; в .tsg его нет) — у эталона выходящий толкнул ламу 284, у порта никого; точки сбора — Rnd; (2) клетки после кадра 1: первый шаг к логову у 323 / 325 эталон делает на 3 / 1 кадр позже — причина, видимо, очередь путей (запрос толкнутой 284) — не разобрано. Влияние на играющего: какие ламы вышедшего отряда где стоят первые секунды и на кадры раньше/позже шаг соседних лам; число лам, отряды, кто входит — совпадают | ❓ не сверено | ГСЧ процесса (не порт), `combat/move.ts` очередь путей (этап 8) | сверка с ГСЧ эталона, подставленным в порт до входа (пробовал count 1416: расход ГСЧ входа у порта 76980 против 75570 у эталона — не сходится уже до перемешивания; расход входа — этапы 17/26) |
| 10 | Первый снимок провинции у эталона — через `sleep 2` после входа; порт сравнивается через 24 кадра | ❓ подмостки сверки | `feedback-47-oracle.test.ts` `SETTLE` | запись кадра входа в `oracle21.py` |
| 11 | Клетка (x, y) ламы, рождённой в Realm внутри логова: у эталона мусор, у порта 0xffff (при входе пишется заново) | ❓ не сверяется | `economy/school.ts` | — (на игру не влияет) |
| 12 | Состояния каталога: логово поставлено командой build и сразу готово (правка полей), «вошли», готовый погонщик и ламы — правка полей / объекты ядра | ❓ подмостки | `states/built/feedback-47.ts` | — (не правила игры) |
| 13 | Кнопка «+» погонщика — (685, 271) | ✅ bdrv (нажата мышью у эталона) | e2e, `oracle21.py` | — |
| 14 | Готовый погонщик в bdrv создан консолью эталона (`man lamadriver 0 1`); порт создаёт объект с тем же номером и клеткой | ❓ подмостки | `feedback-47-oracle.test.ts`, `port21-prov.ts` | — |

<a id="этап-48-feedback-10"></a>

## Этап 48-feedback-10

Источник: [`stages/48-feedback-10/out/assumptions.md`](../../../stages/48-feedback-10/out/assumptions.md).

### Этап 48 — допущения (замечание 25, груз отряда лам)

Всё, что взято без подтверждения записью эталона (📖 только по коду, ❓ предположение), и известные несовпадения.
Подтверждённое ✅ — в `research-25.md` и `scenarios.md`.

| # | Что | Пометка | Где в порте | Чем снять |
|---|---|---|---|---|
| 1 | Вход отряда в чужую и нейтральную провинцию раскладывает груз так же, как в свою (тот же `FUN_0812d9e0`, другой путь входа) | 📖 (своя — ✅ store, nostore) | `realm/units.ts` `countOut` | запись входа отряда с грузом в чужую/нейтральную |
| 2 | Лама в постройке-потребителе / производителе сдаёт ресурс, который та потребляет / производит (vslot18 / vslot19) | 📖 + юнит; в записи `orders` ветка не сработала (у лам, вошедших в Hut, дерева уже не было) | `economy/cargo.ts` `lamaUnload` | запись: гружёная деревом лама — в Hut |
| 3 | Переполненная постройка (место < 0): сдать 0 — у оригинала ushort-перенос | ❓ | `economy/cargo.ts` `dropResource` | — (в игре не встречается: запас не больше предела) |
| 4 | Картинка груза ламы (+0xb1) меняется без пересчёта длины анимации (FUN_0809bef0) | ❓ | `core/man.ts` `cargoShape` | покадровая запись кадра анимации ламы при сдаче |
| 5 | Первая часть `cMan_Lama::vslot52` (лама без командира не в простое → `Man_GoToWork`) не портирована | 📖 не перенесено (вне замечания) | `combat/frame.ts` | этап боя / замечание о ламах без погонщика |
| 6 | Кадр приказа: порт шлёт приказ на 9–10 кадров раньше записанного кадра щелчка (задержка ввода эталона дрожит на кадр) | ❓ подмостки сверки | `feedback-48-oracle.test.ts`, `digest25.py` `ORDER_LAG` / `ORDERS_LAG` | запись кадра нажатия кнопки мыши в эталоне |
| 7 | ГСЧ в провинции: счётчик вызовов эталона на 1 больше с первого кадра, разница постоянна, поведение совпадает покадрово | ❓ не разобрано (вид/звук?) | — | трасса вызовов Rnd эталона в первом кадре провинции |
| 8 | Подмостки записей: склад отряда — подмена памяти (+0xa4); «без складов» — +0xb9 = 1 (как консоль `delbld`) | ❓ подмостки | `oracle25.py` setup | — (не правила игры) |
| 9 | Состояния каталога: погонщик и ламы — объекты ядра («консольные»), «без складов» — правка +0xb9; лама «у склада» — приказом из адреса лаборатории (расстановка при входе ставит всех из палатки на карту) | ❓ подмостки | `states/built/feedback-48.ts` | — (не правила игры) |

<a id="этап-49-playthrough-3"></a>

## Этап 49-playthrough-3

Источник: [`stages/49-playthrough-3/out/assumptions.md`](../../../stages/49-playthrough-3/out/assumptions.md).

### Этап 49 — допущения

Всё, что этап взял с ❓ или не сверил с эталоном. Своих формул и чисел баланса этап не вводит.

#### Сводки и проверки (К1: критерии 1, 2, 7)
- ❓ **Таблица формул этапов 33–55** (`formulas-33-55.md`) собрана по документам этапов (`out/validation.md`, разборы,
  `assumptions.md`), а не по эталону: строка повторяет то, что этап реализовал и валидатор принял. Для этапов замечаний (33–38,
  47) и досверки (39–41, 50, 51) взяты правила с адресом функции оригинала и именованным тестом — список не исчерпывающий
  (этап мог поправить и мелочи без своей строки). Этапы 54 и 55 формул не вводят (тесты, вывод кадра) — строки-исключения; строки 52.1, 52.2, 53.1 — числа вида веб-режима, не правила игры.
- ❓ **Сводка допущений — этапы 5–55**, критерий называет «5–48»: этапы 50–55 приняты в этом спринте, без них сводка неполна
  (решение менеджера этапа, журнал `STAGE.md` 2026-12-06). У этапов 42 (остановлен), 43–46 (свой ИИ отложен) и 48 (не заведён)
  документа в `main` нет.
- ❓ **Раздел «Самое важное для играющего»** (`src/assumptions-player.md`) — пересказ `out/` этапов и `sprints/sprint-5.md` на
  конец спринта 5 со ссылками; этапом с эталоном не сверялся. Отклонения журнала звуков З-3, З-6, З-10 и боя Б-1 записаны как
  открытые — их судьба решается партией этапа (раздел ниже).
- 📖 **Сторож констант**: список новых файлов после этапа 32 (`SPRINT5_FILES` в `port/tests/balance-constants.test.ts`) снят
  `git diff --diff-filter=A s4-32-teamhandler HEAD -- port/src port/states` на 2026-12-06; файлы, добавленные позже, сторож всё
  равно проверяет общим тестом «весь port/src».

#### Партия (К2)
Сверено ✅ — `scenarios.md`. Подмостки партии — те же, что у этапа 30 (не правила игры, а постановка съёмки; у порта — те же правки):

| что | как в съёмке и в порте | ❓ |
|---|---|---|
| темп Realm 200 мс/сутки (c1 и дальше) | правка `.tsg` `r.msPerDay = 200` | только скорость показа (этап 13) |
| армия Axocopan в 32 = 6 (c2) | правка `.tsg` (`g.empireAI[1].provinces[32].army = 6`) | без неё — кусок b32 (поражение, сверен) |
| жрец Солнца и мана 100 (c3) | консоль эталона `man sunpriest 0 1`, `mannaking 100`; порт — жрец из вехи эталона `prespell.tsg`, мана 100 | правило консоли `man` (клетка под курсором) в порте не воспроизводится — берём готового человека |
| годы (c6) | консоль Realm `date`; порт — `realm.day` = дата | `date` меняет только дату ✅ (этап 13) |
| `missionstat` (c6, c7) | в порте — ничего | печать, состояние не меняет |
| сохранение порта (c5) | `_port.tsg` пишет `p3-c5-port-save` (`PLAY_WRITE=1`) | — |
| кадры действий c0 | из ввода сеанса по кадрам (`c0.sound.log`): лагерь — кадр 168, приказ — 288 | событие X → кадр по времени `events.log`; граница кадра ±1 (З-3) |

Новые куски e1…e3 (вход и выход, этапы 39, 50):

| что | как | ❓ |
|---|---|---|
| кадр порта N = кадр трассы N | как `feedback-50-n13` этапа 50: Load из меню → правый клик → порт уже в кадре 1 | счётчик кадров эталона общий на сеанс; в e-кусках вход один, после Load — кадры с 0 ✅ (трасса начинается с 0) |
| кадр выхода | последний снятый кадр трассы (все люди ещё realMode 1), Escape — после него | ❓ точный кадр разбора Escape у эталона не снят; проверено, что ±1 кадр выход не меняет (e1) |
| e3 — вход в 32, а не в 25 | к 1424/07/07 25 у племени 7 ✅ (`c6/end.tsg`; у этапа 30 так же) | — |
| снимки трассы | не каждый кадр: скрипт читает память между кадрами (снято 169 из 219, 140 из 222, 187 из 221) | несчитанные кадры не сверены |

Прогон звука и музыки — те же допущения, что у этапа 30 (`stages/30-playthrough-2/out/assumptions.md`, К4: часы Realm по дате
ввода эталона, часы звука в Realm — кадр на такт, кадр провинции от входа, шаги музыки по экранам порта, ГСЧ b32 по снимкам).

Не сделано / спорно (честно):
- Отклонения З-6 и Б-1 (бой, этап 42 остановлен 2026-12-02) остаются; З-3, З-10, М-1 — съёмка и прогон, не порт; правило интервала
  показа сообщений Realm (З-10) по-прежнему ❓.
- `p3-b32`: проверка «с кадра 2000 разошлись» — у этапа 30 порог доли < 0,1; на новой съёмке доля 0,126 (зависит от кадров
  снимков памяти), поэтому вместо порога — точное число съёмки, 31 из 247 (строже; тест зелёный). При пересъёмке b32 число обновить.
- Музыка после конца записи b32 не сверена (бой порта на 11 кадров длиннее), как у этапа 30.

<a id="этап-50-province-enter-2"></a>

## Этап 50-province-enter-2

Источник: [`stages/50-province-enter-2/out/assumptions.md`](../../../stages/50-province-enter-2/out/assumptions.md).

### Допущения этапа 50

Метки: ✅ эталон, 📖 только код, ❓ предположение. Пусто в разделе — ничего не выдумано.

#### Реализатор К (п. 10, 11, 15, хвосты прохода мутациями)

##### П. 10 — человек в постройке (FUN_081b4140), выход по местам выхода (FUN_081b4360), толчок (FUN_0809c070)
Сверено с эталоном c/hut-wait ✅ (27 входов и 27 выходов: люди, кадры, клетки). Не сверено напрямую — 📖:
- **Ветки FUN_081b4140, которых нет в записи** (чужое племя — только боец; не боец при врагах — vslot11; снесённая (+0xb9 = поле
  порта `unkB9`); стройка — раб 0x19 / строитель 8 с местом работы) — 📖 по `cBuilding.c` 0x81b4140, тесты `feedback-50-k`.
- **Подчинённый в постройке** (остаться можно, только если командир там же или идёт туда — mode 1 и destBld) — 📖 `cMan.c`
  0x80a1768…0x80a1849; в записи отрядов не было.
- **Место работы** (man vslot 0xf0) = поле порта `workBuilding` ❓ (как у этапа 17, `buildingAccepts`).
- **vslot40 человека** (FUN_0809c070: «соседа толкать, если его vslot40 не меньше моего») — у всех 43 классов `cMan::vslot40` 0x80ac620
  = 0 📖, поэтому условие всегда истинно и в порте его нет.
- **Клетка вне карты** при толчке FUN_0809c070 — «занята» ❓ (у оригинала Fatal «GetManDiamond: Wrong position»).
- **Fatal «Engem mar elkuldtek Yol!»** (толкнуть уже толкаемого) — в порте исключение; недостижимо (рекурсия пропускает
  помеченных) 📖.
- **Без шва экономики** (модуль боя на заглушке экономики — лаборатория, тесты движения) выход по приказу ищет первое свободное
  место у клетки человека (FUN_08151160), как до этапа 50 ❓ — у оригинала места выхода типа есть всегда; это поведение заглушки.
- **Толчок при выходе работника экономики** (`economy/work.ts leaveBuildingOpen`: «выйти» экономики — носильщик своей постройки
  после Building_DispatchCarriers, наместник; работника в чужой постройке после п. 10 выводит модуль боя) идёт через шов боя
  `BattleOps.pushAside` 📖 (FUN_081b4360 — одна функция для всех; записанного выхода носильщика на занятое место нет; тест —
  `feedback-50-k`, W38); без модуля боя — не толкает ❓ (заглушка).
- **Направление места выхода** (+0x14 cLeavePosition) — FUN_0820dc00 от центра сетки мест; таблица 0x84ca50a = 0x84c7776 =
  0x84c9568 (сверено по байтам бинарника) 📖.
- Вход сценария С-hut-wait: направления людей в кадре перед приказом — из трассы эталона (`out/hut-wait-dirs.json`): ГСЧ порта к
  этому кадру с эталоном не совпадает (до приказа 1991 кадр простоя с переминанием), это вход сценария, а не правило.

##### П. 11 — вход в постройку в кадре по местам (экономика, боевой ИИ) и отказ «враги + постройка-выход»
Бой (воины в кадре) сверен ✅ `ranchfull3` (3 отказа — те же люди, кадры, клетки; внутри не больше 4). **Экономика и боевой ИИ —
по коду 📖, напрямую сверить нельзя**: работника/носильщика, шагнувшего в полную постройку, запись не поймала (назначить больше
мест нельзя — AssignMan 0x81b5ca0; рабы ранчо — носильщики у следа до входа; `feedback-11.md`). Опора: у оригинала вход в кадре —
одна функция для всех (TryStep → cProvince::vslot35 → cBuilding::vslot7, `cMan.c` ≈ 5577), правило сверено на воинах.
- **Экономика, отказ**: Man_GoToWork = цель снята, doing 0; дальше простой работника (cWorker::vslot52, в кадр ворот cMan::Process —
  п. 13, реализатор Н) снова ведёт его к постройке работы 📖 — сам повтор к полной постройке записью не сверен.
- **Экономика: отказ «враги + постройка-выход»** (vslot35 +0xb4, +0x90) — в `economy/work.ts enterBuilding` нет ❓: экономика не
  знает о бое (hostilesPresent — у модуля боя), а работники экономики в палатку и к дорожным камням не ходят (это не их работа).
- **Боевой ИИ (Asylums)**: `BattleOps.enterBuilding` = тот же вход, что TryStep (vslot35: враги + выход — отказ, затем места) 📖;
  записи с переполненным убежищем нет (в B3 этапа 17 — 20 из 20 вошли в Star Pyramid ✅, вместимость не задета).
- Состояние `fb50-hut-woodc` — правка полей сверх правил игры (назначено 10 лесорубов при 8 местах; у оригинала AssignMan так не
  даст) — только чтобы показать отказ по местам.

##### П. 15 — PlaceInferior при входе
Сверено ✅ (sqenter, sqblock2 — все люди 25 по клеткам). Ветка «нет точного пути от командира (FUN_0814fd20) → поиск от клетки
командира» записью не задета — 📖 (`core/placemen.ts placeInferior`).

##### Хвосты прохода мутациями
- Убрана резервная ветка `leaveOrder` (`?? leavePositions(type).map(...)`): начальный порядок мест выхода есть у каждого типа
  (тест `feedback-50-k`: все типы `BUILDING_TYPES`) 📖 ✅ rndshim этапа 39.
- Убрана проверка `includes` в `addMan` (у оригинала 0x81b40d0 её нет): вход зовут только для человека снаружи
  (vslot35: «man is in a building» — Fatal) 📖.

#### Реализатор Н (п. 13, 16)

##### П. 13 — ход людей экономики (ворота cMan::Process, путь через кадр, касание, вход шагом)
Сверено ✅ a/s3, a/s6 (все люди по кадрам до выхода), c/walk (112 из 112). По коду 📖, записью не задето:
- **Конец анимации стояния открывает ворота** (кадр ≥ endFrame): в трассах простой носильщиков короче анимации стояния (21 у раба);
  ветка 📖 `cMan.c` 8765, тест мутации N06.
- **Человек экономики внутри постройки** — у порта в простое (ворота работают), у оригинала после входа mode 1 status 2 (✅ plus3t:
  834 в школе — mode 1/2, логика каждый кадр). На записях не видно: выход по «−» исполняется в кадр приказа; carriers внутри
  (Building_DispatchCarriers → «выйти») у порта выходят сразу ❓ — у оригинала выход назначает cMan_Slave::vslot52 (FUN_080a8b60) в
  кадр логики человека; записи, где это видно по кадрам, нет.
- **Картинка груза при отправке** (SendCarrier): у порта — сразу, у оригинала — в vslot52 при выходе ❓ (видно 0…1 кадр).
- **Без модуля боя** (шов `animLength` не задан) — длина анимации 1: логика каждый кадр, как до этапа 50 ❓ (заглушка).
- **Подклетка шага боя** (`combat/grid.ts moveInGrid`) не меняется — у оригинала cProvince::Step ставит её по новой клетке 📖;
  вне п. 13 (экономика исправлена), для этапа боя.

##### П. 16 — слоты с дырами, «+» — Man_CmdStop
Сверено ✅ plus3t (слоты школы по кадрам), ranchfull2 (последовательность «вышел — дыра, вошёл — в первую дыру»). По коду 📖:
- **Число слотов** (+0x90 = room + 1) в порте не хранится: хвостовые дыры отбрасываются — первая дыра от этого не меняется;
  «Storage Full» (Fatal) недостижим — вход только при menInside < room.
- **.tsg**: n — число занятых, по порядку слотов (запись cBuilding 0x81b5900…, итератор пропускает 0); загрузка — AddMan подряд
  (0x81b5419) — дыры после загрузки пропадают у оригинала тоже.
- **«+» не из панели** (ИИ-игрушка `ai/toy.ts`, состояния каталога) — без Man_CmdStop: стоп только у трубы 0x1d панели 📖.
- **Палатка Realm** (`realm/enter.ts`): новая постройка — дыр нет, вход в первую дыру = в конец (эквивалентно).

#### Реализатор Т (п. 12 — «труба»)
Сверено ✅ `pipe12` (A, B — люди и слоты школы по кадрам 1…236), ✅ c/esc этапа 39 (приказ выделенным из пачки с Escape при
повторном входе следа не оставляет). По коду 📖 или предположение ❓:
- **Выделение — трубой, показ — с кадра** (п. 12, второй заход): оболочка считает выделение в момент щелчка, исполняет (флаг
  0x80) и показывает — с началом следующего кадра. Отличие от оригинала ❓: несколько изменений выделения в одном кадре и кнопки
  панели в том же кадре — порт строит их по выделению «с учётом поданных», панель же (её кнопки) — по исполненному, как оригинал;
  рамка из остатка трубы у оригинала пересчиталась бы по клеткам при Do (у порта — люди на момент щелчка; при входе отброшена ✅).
- **Остаток при входе: выделение отброшено** ✅ selesc (рамка + Escape — после входа пусто); 📖 причина — `actingTribe` прежнего
  кадра. Щелчок по одному человеку (сообщение 8 — с номером, снимает у его племени) из остатка у оригинала выделил бы его снова
  — у порта отброшен ❓ (не снималось).
- **Предупреждение «нет людей этой касты»** (Alt + клавиша, FUN_081de5d0 case 0xe — при исполнении): у порта — при нажатии,
  на кадр раньше ❓.
- **Остаток трубы при входе в другую провинцию — отброшен** ❓: у оригинала его разберёт Do новой провинции (номера людей и
  построек в сообщениях глобальные) — не снималось; команды порта адресованы провинции, которая уже в эмуляции.
- **Остаток трубы при загрузке и новой партии — отброшен** ❓: у оригинала труба глобальная, её чистит только cNetGame
  (FUN_0817c680) — после Load первый Do разобрал бы сообщения прошлой партии. Не снималось.
- **Приказы выделенным при входе — впустую** 📖: выход (cProvince::vslot2 → FUN_081c0af0) очищает SelectedMen; ✅ c/esc для «идти».
  Для прочих (Stop/Hold/Promote/Demote 0x13…0x24, Group 0x29/0x2a, заклинание 0x20, наборы 6, «убить» 0x25, патруль 0x18) — 📖
  по коду обработчиков (обход выделенных; набор 6 при пустом выделении — «ничего», combat/team.ts), записью не проверено.
- **Какие кнопки пишут в трубу** 📖 — по писателям `src/pipe_writers.py` (`app/pipe.ts`). Кнопки панелей построек со своим Notify
  (школа: радио обучения и счётчик, пирамида: церемония/жертва, дворец: наместник/улучшение) в писателях не значатся — у порта
  сразу. Записью проверена только «+» cVOBldMIB (pipe12), Stop — тестом оболочки.
- **Постановка постройки — сразу** 📖 (FUN_081e0510 case 5 ставит постройку прямо в обработчике), критерий называет её среди
  трубы — по коду это не так.

##### П. 14 — частота кадров провинции
- **12 кадров/с (`PROVINCE_FRAME_US` = 83 333 мкс) — верно**: `cProvince::Do` 0x81da420 спит до 0x14585 мкс на кадр 📖; замер этапа 1
  (`stages/1-code-map/out/verified.md`, п. 1–2): 12,1 кадра/с при `out/run --speed 0.4`, Windows совпадает ✅. Порт не правился.
- **30 кадров/с под `out/run --speed 1`** — артефакт Linux-сборки (SIGALRM курсора каждые 33 мс обрывает `usleep`) 📖 + замер 30,5 ✅.
  Сценарии сверяются по числу кадров трассы, а не по секундам.
- 📖 Квота сервера путей добирается по настенному времени, пока кадр короче 30 мс (`FUN_081534f0`): число обслуженных запросов
  пути у эталона зависит от скорости машины; порт обслуживает по кадрам. Не сверялось.

<a id="этап-51-verify-tails-2"></a>

## Этап 51-verify-tails-2

Источник: [`stages/51-verify-tails-2/out/assumptions.md`](../../../stages/51-verify-tails-2/out/assumptions.md).

### Этап 51 — допущения

Всё, что взято с пометкой ❓ (предположение) или 📖 (только по коду, с эталоном не сверено). Подробности и звенья — в разборах
кусков: `part-r-frame.md` (Р, кр. 9), `part-t-fog.md` (Т, кр. 12, 13), `part-k-frames.md` (К, кр. 10, 14), `part-e-emulate.md`
(Э, кр. 11), `part-ya-jaguars.md` (Я, кр. 15). Сводка сценариев — `scenarios.md`, остаток — там же, «Остаток».

#### Снятые и опровергнутые допущения прежних этапов

- **Этап 41, `part-b-missions.md`: «тип клетки cManDiamond рамки края мира не несёт ❓»** — опровергнуто. Тип клетки людей —
  байт [0] карты с флагом 0x80 (FUN_08149310 копирует его в матрицу людей), модель порта (`core/placemen.ts cellTools`) верна.
  Ошибка была в решении «есть ли рамка» (FUN_081d7e40 спрашивает миссии) ✅ b-m8, b-m7. Ответ на шапку `core/placemen.ts`
  («кто пишет байт типа — не найдено»): FUN_08149310 📖.
- **Этап 41: «(51,134) у порта занята — отсюда клетка героя М8»** — неверно: misi008 встают 60 из 60, Finish ставит героя в
  (51,134) ✅.
- **Этап 41, `part-b-missions.md`: misi008 25 из 60** — исправлено, 60 из 60 ✅.
- **Бой и вход: «миссии (№43, MissionList_AnyKeepsBattle) — этап 12 ❓»** (`combat/battle.ts`, `core/step.ts`) — реализовано:
  keepsBattle ✅ b-m8, b-m7, журнал b-m4; ветка провинции 0x2b — ✅ сцена r-m6.
- **Этап 41, `part-d-wall.md`, допущение 5 «открытая провинция (Escape) — отдельное племя без понижения ❓»** — опровергнуто:
  Province_TransferTribe(…, 1) понижает сам (FUN_081bf000), ветки «открыта / закрыта» нет ✅ e-win, e-lose.
- **Этап 41: «автобой с флагом 1 (TransferTribe / ChangeOwner) 📖»** → ✅ e-win, e-lose (победа и поражение).
- **Этап 41, `part-g-fog.md`: «засветка по кольцу — сумма по местам, не по событиям; гистерезис ❓»** → счёт по событиям,
  гистерезис ✅ t-fogwalk (+0x11 уходит в −2), t-fogwalk2, t-fogwalk3. Шапка `view/province/fog.ts` («зависит от порядка ❓»)
  поправлена.
- **Этап 41: «порядок счёта тумана: постройки, люди, круги Nature1 ❓»** → постройки и шаги людей — по событиям в порядке кадра ✅;
  остаётся ❓ только место кругов Nature1 (ниже).
- **Этап 41: «прочие читатели Man_IsVisibleToPlayer (Nature4, Soul6, Stars2, Sun2, курсор и выделение) 📖»** → ✅ сценами
  t-nature4-fog, t-soul6-fog, t-stars2-*, t-sun2-*, t-hover. Искры концентрации — остаются 📖 (недостижимо в Prophecy).
- **Этап 41, `part-a-annex.md`: «призрак неквадратной постройки в руке кадром эталона не сверен ❓»** → ✅ 8 кадров Store1/Farm1
  (и исправлено: стадия 2).
- **Этап 41, `part-d-wall.md`: «анимация обрушения не рисуется ❓», «длина walldestruct.sp0 (DAT_08662f78) не читается ❓»** → ✅
  k-wall: 32 кадра из файла, рисуется сложением.
- **Этап 41, `part-v-refs-magic.md`: «FollowMaster в отряде кадр в кадр не сверен ❓»** → ✅ ya-m2 (так и было).
- **Этап 41: маска следа для М3 «по флагу 0x40 в прямоугольнике ❓»** → М3, ягуар и живой туман берут маску +0x5c из шва
  экономики (`SimContext.buildingMask` ← FOOTPRINTS); по флагам — только без экономики (ниже).
- **Этап 41: «М3 и ягуар читают `countFog` (счёт с нуля)»** (находка куска Т) → один источник — живой туман (`core/fog.ts fogNow`)
  ✅ `verify-51ya-fog`.
- **Порт: «шаг в лес — засада со следующего кадра»** (не было помечено) → hideTime := 1 в том же шаге ✅ ya-m2.
- **Этап 41, `tests/verify-41m-realm.test.ts` M100** «открытая (игрок внутри): флаг 1 — перенос без понижения» — верно теперь
  только без шва боя (бой — заглушка); в игре шов есть всегда.

#### Рамка края мира (кусок Р; кр. 9)

- ✅ (было 📖) Ветка «провинция 0x2b (43, логово дракона) с нерешённой миссией — враг» (FUN_081ca000 / FUN_0820f240) — при
  входе (`core/step.ts hostilesAtEntry`) и в кадре (`combat/battle.ts battleFrame`): сцена эталона r-m6 (М6 идёт, 10 мечников
  игрока в 43) — бой держится без врагов, вход без рамки = порту. Не сверено ❓: путь дракона в собранном кодом `dragon-m6`
  при идущем бое (у эталона такой партии нет; в r-m6 точка атаки (3125,1973) совпала).
- 📖 Подчинённые при входе считаются «врагом/своим» все живые (у оригинала — только при живом командире) — `core/step.ts`,
  «❓ упрощено» (было до этапа).
- ❓ Номер героя М8 после боя: у порта №620, у эталона №644 (номера misi008 = эталону; расходятся люди, родившиеся и погибшие в
  бою до Finish — бой кадр в кадр, этап 42). `r51-frame`, `b41-missions`.
- ❓ Кадр приказа «в дом колец» в b-m8 — f0 + 1 = 671 (щелчок эталона между 670 и 684, не записан; наследовано от этапа 41);
  отсюда `heroCellKnown` снимка inside1 (порт выходит на 7 кадров раньше). Сверить: пересъёмка с записью кадра щелчка.
- Р-ГСЧ: 63 патрульных b-m7 и их люди (Man_PlaceOnMap, 2 Rnd на патрульного); 8 копейщиков b-m8 к кадру 17 (охрана гонится);
  ГСЧ визита b-m8, b-m7, b-m11w, b-m4 — числом в `known` тестов (этап 42).
- 📖 Конец боя через 50 кадров после того, как миссия отпустила флаг, — по коду; ✅ только порядок строк журнала b-m4
  («Frame Left To View Battlestat : 40» после «Waiting for mission info : 20»).

#### Туман по событиям (кусок Т; кр. 12)

- ❓ Порядок клеток внутри списков дельты FUN_08075140 (обход таблицы) на итог не влияет — проверено отпечатком
  `verify-51t-order`, без эталона. Код: `core/fog.ts` (`fogOps.move`, комментарий «Порядок клеток внутри списка — обход таблицы ❓»).
- ❓ Порядок кругов Nature1 относительно людей в кадре: порт — люди, затем круги Nature1 (`core/fog.ts fogSync`, «❓ Порядок
  внутри кадра»; `core/fog.ts` «Круги Nature1 — после людей ❓ порядок»). В сценах Nature1 не было. Сверить: сцена Nature1 у пары
  чужих построек вплотную.
- 📖 Порядок «сначала −1 ушедшим, потом +1 новым» — по коду; обратный порядок во всех проходах эквивалентен (мутант выжил).
- 📖 Пропуск кадра, смена построек/сетки/игрока → пересчёт заново (`liveFogNew`) — у оригинала события идут всегда; в игре
  пропуска кадра нет, смена построек — постановка/снятие кольца. Юнит `verify-51t-livefog`; эталоном не сверено.
- ❓ Маска следа без модуля экономики — по флагам карты (`core/seams.ts` «maskFromFlags ❓», `core/fog.ts:410`): совпадает с
  +0x5c, если в прямоугольник не заходит след соседа. В игре экономика есть всегда.
- Вид: лаборатория без такта, Realm, первый кадр — сумма кругов (как до этапа); при совпадении ключа — живой туман.

#### Читатели Man_IsVisibleToPlayer (кусок Т; кр. 13)

- 📖 Искры концентрации (cSpell::vslot3 0x8158790): в Prophecy StartConc не вызывается — ветка недостижима, сцены нет.
- ❓ Жертвы Nature4/Soul6 нет в провинции → узел стоит на месте (`magic/spells/betray.ts:51`); у оригинала manByIndex жив до
  удаления заклинания. Сверить: жертва уходит во время фазы 2.
- 📖 Stars2/Sun2: жрец в постройке → не рисуется — по коду (в сценах жрец на карте).
- ❓ ИИ порта уводит стоящих чужих мечников (племя 3, провинция 25) к лагерю за секунды; у эталона консольные отряды стояли сотни
  кадров (t-hover, t-nature4-fog). Не сверено: e2e `verify-51t-hover-game` идёт с ИИ-заглушкой.
- Подмостки e2e `verify-51t-hover-game`: шестеро убитых мечников племени 3 подняты правкой кодеком на клетки отрядов сцены (у
  эталона — отряды из консоли) — решено без человека.

#### Обрушение стены и призрак (кусок К; кр. 10, 14)

- ❓ Порядок в ufoList: порт рисует стену после лодки и **до** снарядов боя (`app/magic-view.ts:117`); у оригинала — в хвост, после
  снарядов, выпущенных раньше. Перекрытие стены и снаряда в одном кадре не снималось.
- ❓ Громкость звука стены по месту каждый кадр (vslot2 → FUN_081a30e0, громкость FUN_08215bb0) не моделируется; звук 0x1c
  играет один раз при создании (`sound/index.ts`, `wallUfoCreated`).
- ❓ Кадр правого щелчка в k-wall не записан (между f0 = 252 и f1 = 264): тест подбирает 258 по трассе носителя.
- Кадры 0…10 обрушения: 2…6 пикселей земли у стены расходятся (тайлы ещё старые) — те же, что в кадре «до» этапа 41 (99,98 %); не
  спрайт. С 11-го кадра — 100 %.
- Фигуры людей под призраком и у стены в стоп-кадрах (поза по настоящему времени) и курсор маскируются при сверке пикселей.
- 📖 М12 Start при +0x3c ≠ 0: cWallDestruct на стеке, сразу FUN_08215c30, в ufoList не встаёт — порт: `wallDestroyed` с
  `animated = false` (звук) — по коду; кадр d-load ✅ этапа 41 (без звука).
- 📖 cWallDestruct в .tsg не пишется (`Province.wallUfo` — живое, как ufoList); vslot11 0x821e980 (консольный «выигрыш» М11) в
  Prophecy не зовётся.
- 📖 Лагерь (Tent) «в руке» — стадия 0 (кнопка cVOProvince 0xc5 без `+0xa8 := 2`) — по коду; кадры эталона этапа 24 (`tent-frames`)
  зелёные.

#### Автобой Emulate (кусок Э; кр. 11)

- ❓ Подмостки: у эталона люди созданы консолью **внутри** 25, у порта они есть при входе; с настоящим ИИ тактический ИИ племени 1
  повышает лучшего мечника в Comm1 (cAITeam::Refresh). Поэтому сверка «по номерам» (`verify-51e-emulate`) — с ИИ-заглушкой;
  e2e и лаборатория (все модули) сверяют не-бойцов и владельца, бойцы не сверяются. Правило игры не затронуто.
- ❓ Смещение ГСЧ кадра кнопки (k вызовов до автобоя) подобрано: e-win — 3 (единственное, где ходы и HP всех 29 людей совпали);
  e-lose от ГСЧ не зависит.
- ❓ Открытая провинция без шва боя (бой — заглушка) — перенос без понижения (`realm/province.ts:167`, `:243`), как раньше; в игре
  шов есть всегда.
- 📖 ChangeOwner(…, 1) с людьми третьих племён при поражении — понижает и их; сцены нет, тест кода («третье племя», мутация E10).
- 📖 Escape (Province_EmulatedEscape) — люди игрока уходят отрядом до TransferTribe, путь тот же (`transferTribeFlag`), сцены нет.
- 📖 Победа: ChangeOwner без флага эквивалентен (TransferTribe(…, 1) уже перенёс племена 0…8) — мутант E9.

- 📖 + журнал ✅ Выход из открытой провинции после Emulate / Escape по флагу `+0x40aad` (ещё один кадр cProvince::Do, окно
  итогов, если бой идёт) — `realm/autobattle.ts`, `combat/battle.ts battleLeaveEarly`: по коду и строке журнала эталона
  «Show battlestat…»; кадр «после» записи — на один кадр позже ✅. Не сверено ❓: удар, начатый до кнопки, в этом кадре
  доходит (по коду анимация удара раньше приказа Stop) — сцена, где такой удар убивает, не снята.

#### Ягуары в отряде, засада при шаге (кусок Я; кр. 15)

- ❓ ya-m2: снимков людей 532 на 1657 кадров (машина была загружена) — в кадрах без снимка люди не сверены; ГСЧ сверен каждый кадр.
- 📖 Ветка «в отряде» при командире в постройке (позиция Man_GetPos) или в другой провинции — сценой не задета; юнит-тесты — только
  расстояние и «уже идёт».
- 📖 Отряд хозяина ягуаров племени ИИ (бой) — не снят: вход в чужую провинцию — боевой ИИ и ГСЧ визита (этап 42); ветка та же.
- 📖 Проверка base в `fogNow` для ветки «прошлый кадр» дублирует проверку внутри `fogSync` (мутация Y8 убивается веткой «этот кадр»).
- 📖 `fogNow` для ягуара: живой туман прошлого кадра, догнанный на копии до мест текущего кадра (непрошедшие кадр — на прежних
  местах) — по коду cMan::Process; ✅ совпадение с живым туманом во всех 1113 кадрах t-fogwalk и зелёные `jag-*` этапа 41.
- 📖 Шаг в лес: каста 5 и уже прячущийся (hideTime ≠ 0) — не трогаются (cProvince.c 24294…24299) — юниты; сценой задета только
  основная ветка.
- 📖 Appear (vslot32) и перенос не в соседнюю клетку ставят только флаг леса, без hideTime — по коду, без изменений.
- Решено без человека: в ya-m2 ягуар посылается один (при приказе хозяину ягуары получают ту же цель и ветка не срабатывает).

#### ❓ в коде, добавленные этапом (`git diff 9b85d1d9..HEAD -- port/src`)

| файл | строка (суть) | где выше |
|---|---|---|
| `app/magic-view.ts:117` | стена после лодки — ❓ порядок со снарядами | К |
| `combat/battle.ts:86` | точки входа — этап 12 ❓ (было); миссии 0x2b — ✅ r-m6 | Р |
| `core/fog.ts` (`fogOps.move`) | порядок клеток внутри списка — обход таблицы ❓ | Т |
| `core/fog.ts` (`fogSync`) | ❓ порядок внутри кадра — люди, затем круги Nature1 | Т |
| `core/seams.ts:30` | нет шва экономики — маска по флагам карты (maskFromFlags ❓) | Т |
| `core/step.ts` (`hostilesAtEntry`) | подчинённые — только при живом командире ❓ упрощено (перенесено, было) | Р |
| `magic/spells/betray.ts:51` | manByIndex жив до удаления заклинания ❓ — узел стоит | Т |
| `realm/province.ts:167` | открытая без шва (бой — заглушка) — без понижения ❓ | Э |

Эти строки попадут в блок «❓ в коде» документов этапов-владельцев модулей (`npm run gen:assumptions`, тест
`tests/assumptions.test.ts`) — не в этот файл.

#### Сомнения аудита мутаций 2 (`out/mutations.md`, не правилось)
- 📖 Порядок при выходе из провинции по флагу: у оригинала (FUN_080bb590) `MissionList_OnLeaveProvince` 0x80bbedd и
  `MissionList_FinishDecided` 0x80bbef3 идут **до** окна итогов (FUN_081ecab0 / FUN_081d85d0); в порте `battleLeaveEarly`
  (`combat/battle.ts`) срабатывает раньше `leaveProvince`. Различимо, только если FinishDecided меняет людей или владельца
  открытой провинции в кадре выхода. Сверить: сцена Emulate в провинции с решённой, но не завершённой миссией.
- ❓ Выход по флагу — внутри кадра боя, до `magic.provinceFrame` и `missions.provinceFrame` того же такта
  (`core/step.ts`); оригинал смотрит флаг после всего `cProvince::Do`. Так с этапа 26.
- ❓ `Province.fogLive` при выходе из провинции не сбрасывается; при совпадении кадра прошлого посещения с кадром нового
  (0 или 1) туман догоняется от старого состояния (`core/fog.ts fogNow`). Расхождения не найдено (догонка по номерам
  людей; смена построек или сетки ведёт к счёту с нуля).

#### Заходы 2 и 2б: сцены тумана только по коду (`out/mutations.md`)
- 📖 Сцены тестов-убийц `verify-51-mut3` (V16, W54) и `verify-51-mut4` (N10, «щуп» границы `fastAt`, N11 — повторный вход):
  ожидания — из порядка событий оригинала (FUN_08075270 проверяет оба круга, `cProvince.c:5020–5021`; вход в провинцию
  обнуляет счётчики — FUN_08077ad0, FUN_081b6100), записи эталона на них нет. Сверить: сцены эталона у края карты и с
  прыжком глаза дальше соседней клетки.
- 📖 Причуды оригинала, которые порт повторяет: у края круг «переливается» через конец строки; человек в клетке x = W
  нечётной строки ничего не видит.
- ❓ Счётчик клетки у оригинала 13-битный (`& 0x1fff`) с флагом 0x8000 «был виден» (FUN_08074e40), у порта — целое без
  флага; читателя флага в виде не найдено. Мутант X3 различим только при отрицательном счётчике клетки — сцены нет.

#### Что не сверено с эталоном без пометки в разборах

- e2e на `/play.html` проверяют ввод порта (мышь, клавиши) и итог в состоянии; кадры экрана сверены с эталоном в e2e только у
  обрушения стены и призрака (`verify-51k-wall-game`, `verify-51k-ghost-game`).
- e2e шли в классическом режиме; веб-режим (этапы 52, 53) этапом не проверялся.

<a id="этап-52-smooth-scroll"></a>

## Этап 52-smooth-scroll

Источник: [`stages/52-smooth-scroll/out/assumptions.md`](../../../stages/52-smooth-scroll/out/assumptions.md).

### Этап 52 — допущения и то, что не сверено с эталоном

Этап — модификация для веба (корневой `CLAUDE.md`): совпадение с эталоном в веб-режиме не цель. Классический режим не
менялся (те же функции `provScrollFrame` в кадр провинции).

#### Веб-режим: числа (`port/src/app/web-mode.ts`)
- Скорости 588 / 372 / 480 пикс./с при S = 80 — установившийся шаг оригинала × 12 кадров/с (📖 код FUN_081e75b0/FUN_081e76e0,
  ✅ замер на `/play.html?classic`, research.md п. 2–3). При другом S — пропорционально S/80 (у оригинала — ⌊32S/100⌋, ⌊S/5⌋,
  ⌊S/2⌋: при S ≠ 80 средняя скорость может отличаться на долю пикселя за кадр из-за целочисленного деления) ❓ своё.
- Разгон/затухание — экспонента с постоянной времени τ = кадр провинции (83 333 мкс), а не полупериод: так путь разгона
  и доезда ≈ v·τ = 49 пикс. (у оригинала 46; с полупериодом в кадр было бы 71). Решено без человека (журнал STAGE.md).
- Край экрана — скорость сразу (у оригинала mv = ±S/2 сразу); перебега мыши за край (сообщение 2) в браузере нет — как и в
  классике (assumptions этапа 6).
- Ctrl+Tab: путь = сумма mv + ⌊mv/2⌋ + … (как у оригинала, точка остановки та же ✅ тест), ход — экспонента с τ.
- Предел dt шага камеры — 1/30 с ❓ своё (кадр дольше — камера отстаёт).
- Стоп: скорость < 2 пикс./с — ноль ❓ своё; остаток скольжения < 0,5 пикс. — доехать сразу.

#### Сравнение симуляции (критерий 4)
Тест `tests/smooth-camera-sim.test.ts` сравнивает состояние ядра без полей камеры провинции: `Province.viewX`, `viewY`,
`enterView`, `panelToggle`. Это вид: оболочка пишет их только при выходе из провинции (`leaveProvince.camera`,
`core/step.ts`); в веб-режиме камера в момент выхода может стоять иначе, чем в классике. Звук берёт камеру как слушателя
(громкость/панорама, `app/sound.ts`) — вид, не симуляция.

#### Где плавная камера не идёт
Там же, где не шла классическая прокрутка: окно Settings, окно построений (TeamHandler), окно итогов боя, окна миссий,
титры, конец партии. «Пауза» в провинции — время Realm заперто всегда (вход в провинцию запирает таймер): камера от этого не
зависит ни в классике (кадры провинции идут), ни в веб-режиме (идёт от dt кадра браузера).

#### Переключатель
`/play.html`: `?classic` / `?web`; без параметра — веб, если сборка/дев-сервер не задали `VITE_PLAY_MODE=classic` (так
playwright-конфиги прежних этапов держат свои спеки в классике одной настройкой). Человек на `npm run dev` получает веб.

#### Кэш земли (кусок 3)
Не допущение, а проверенное равенство: кадр с кэшем = кадр `paintTerrain` попиксельно (`tests/terrain-cache.test.ts`).
Опирается на два факта: кадры атласов земли не выходят за прямоугольник клетки (✅ проверено скриптом `src/atlas-bounds.ts`
на файлах игры) и объект `Visibility` не меняется на месте (новый объект при пересчёте — `screen.ts screenVisibility`).
Если этап, меняющий туман, начнёт править массивы видимости на месте, — кэш нужно сбрасывать и по их содержимому.

<a id="этап-53-wide-screen"></a>

## Этап 53-wide-screen

Источник: [`stages/53-wide-screen/out/assumptions.md`](../../../stages/53-wide-screen/out/assumptions.md).

### Этап 53 — допущения и то, что не сверено

Этап — модификация для веба (корневой `CLAUDE.md`, «Модификации для веба»): совпадение с эталоном в веб-режиме не цель.
Правила игры и числа баланса не трогались; классический режим (`?classic`, лаборатория, тесты) — кадр и поведение как до этапа.
Всё ниже — **своё** (не из кода и данных оригинала) или **не проверено** в браузере/на системе. Числа — `port/src/app/web-mode.ts`.
Пометок ❓ в коде этапа нет (генератор `npm run gen:assumptions` этот документ не трогает — как у этапа 52).

#### Кадр (design.md §1)
- **W от 800 до 1440, чётное вниз** ❓ своё. 1440 (2,4:1) — покрывает мониторы 21:9 (2560×1080 → 1422, 3440×1440 → 1433);
  32:9 — полосы по бокам. Ограничение сверху — производительность и пустые поля дальнего вида. Чётность — чтобы сдвиг центра
  (W − 800)/2 был целым.
- **Масштаб дробный, `image-rendering: pixelated`** ❓ вкусовое (вопрос человеку в design.md): столбцы 1–2 пикс. экрана разной
  ширины при k = 1,8. `devicePixelRatio` не учитывается (буфер W×600 растягивает браузер).
- Ширина окна — `documentElement.clientWidth` (без полосы прокрутки), высота — `innerHeight`; в полном экране — размер
  полноэкранного элемента.

#### Широкая провинция (design.md §2–3)
- **Разрезы полос** (`WIDE_CHROME`) ❓ подобраны по картинкам: верхняя `fopanel1.raw` — разрез 442, повтор [442, 462) (камень
  внутри рамки даты; шов — разница соседних столбцов меньше средней); нижняя `fopanel3.raw` — разрез 366, повтор [366, 521)
  (картинка сама повторяет камень с периодом 155); линия `dd2.raw` — 367, [367, 522). Всё правее начала рамки даты
  (`DATE_BOX.x`) — к правому краю (`barShift`).
- **Чёрное за краем мира** (дальний вид, окно шире мира) ❓ своё: у оригинала окно всегда уже мира.
- **Вид 2 — пергамент по центру, бока чёрные** ❓ вкусовое (вопрос человеку).
- **Камера при входе и смене вида — формулы оригинала от ширины окна W** (центр — `w/2`) ❓ своё обобщение; **при смене
  размера окна держится центр окна** (`view.x −= ΔW/2`, затем границы вида) — решено без человека (design.md §9).
- Звук: слушатель — широкое окно карты (слышно шире) — вид, не правила; ❓ не сверено со слухом.
- Под Province Info / окном построений / итогами боя прокрутка правым краем не работает (точка игры — в картинке 800) —
  оставлено (журнал STAGE.md, кусок 2), записано в `differences.md`.

#### Экраны 800×600 и заполнитель (design.md §4)
- **Заполнитель — ровный чёрный** ❓ вкусовое (вопрос человеку): без чужих материалов, тот же цвет, что фон страницы.
- **Нажатие кнопки мыши в заполнителе отбрасывается** (и его отпускание); движение прижимается к краю картинки, курсор игры
  стоит на краю — решено без человека (журнал STAGE.md, поправка к проекту куска 0: кр. 4 «щелчки по заполнителю ничего не
  делают»). Отпускание в заполнителе после нажатия на картинке — идёт, прижатым к краю (перетаскивание завершается).
- Курсор над заполнителем на экранах поверх провинции (Info, построения, итоги боя) стоит на краю картинки — у левого края
  (x = 0) провинция под окном прокручивается, как в классике при мыши за левым краем canvas.

#### Полный экран и захват (design.md §6–7)
- **Alt+Enter** — своя клавиша (у игры свободна: проверено по коду `input/buttons.ts`, `panels/input.ts`, `keysel.ts`).
- **Окно Escape `LOCK.escWindowMs` = 300 мс** ❓ своё: keydown и `pointerlockchange`/`fullscreenchange` одного Esc приходят в
  пределах нескольких кадров; при очень медленной машине (> 300 мс между ними) возможен второй Escape.
- **Esc, снявший захват, доходит до игры** как Escape ❓ вкусовое (вопрос человеку): иначе нажатие теряется.
- **Захват при входе в полный экран — в том же жесте, до `requestFullscreen`** (из `fullscreenchange` Chromium отклоняет —
  проверено в headless Chromium); другие браузеры ❓.
- **Не проверялось** ❓: Firefox и Safari (нет Keyboard Lock — Esc идёт путём синтеза; Safari: `requestFullscreen` на
  не-video — с 16.4); Chromium на части систем даёт `movementX` в физических пикселях при DPR ≠ 1 — курсор быстрее (не
  правим); первый `mousemove` после захвата иногда со скачком (видели в headless); поведение при нескольких мониторах.
- Playwright (headless Chromium) не даёт настоящих относительных движений под захватом (на `mouse.move` — пара +Δ/−Δ) и
  настоящего Esc браузера: в e2e они подаются событиями из страницы; логика — юнит-тестами `pointer-lock.ts`, `page-keys.ts`.

#### Производительность (кр. 10)
- Замер — на этой машине (4 ядра, headless Chromium, без GPU-композиции в окне), `perf.md`; на машине человека числа другие ❓.
- Кр. 10 на спокойной машине **не перемерен** (кусок 6: всё время шли нагрузочные прогоны этапа 54, load ≈ 8): числа `perf.md`
  — верхняя оценка; что порог 16 мс выполняется без чужой нагрузки — ❓ (проба при load 2,4 — 13,3 мс).

<a id="этап-54-e2e-stable"></a>

## Этап 54-e2e-stable

Источник: [`stages/54-e2e-stable/out/assumptions.md`](../../../stages/54-e2e-stable/out/assumptions.md).

### Этап 54 — допущения

Правил игры этап не трогал; формул и чисел баланса нет. Числа ниже — тестовые пределы, не правила игры.
- 📖 Правило пределов ожидания «прежние секунды × 12 кадров»: 12 к/с — темп провинции порта (`core/time.ts`, кадр 83 333 мкс);
  предел тот же, что был у теста без нагрузки. Решено без человека.
- 📖 Пределы по суткам Realm в `verify-41a` (60 суток при замере 2; 120 при замере 41) — запас 3–30× от замера.
- 📖 `WALL_GUARD_MS` = 15 мин — страховка от зависшей страницы, не ожидание.
- ❓ Шесть тестов группы «гонка слота» (`feedback-hit`, `feedback-50-game`, `fog-game`, `realm`, `flow`, `windows`): падение до
  правки не воспроизведено (2 прогона под CPU ×8); причина — по коду и по механизму, доказанному на `feedback-50-n/-t` и `verify-41*`.
- ❓ Падения из «Входов» для `verify-41v/g/d` на нынешних спеках не воспроизвелись (их чинил этап 51); причина остававшихся
  мест — по коду и замеру темпа.
- ✅ Чтение файла 550 КБ через `File.arrayBuffer()` в Chromium под Playwright — 3,2–7,2 с (замер, `part-a.md`); почему так
  медленно — не выяснялось (вне этапа).
- ❓ «Page crashed» в `playthrough-lab` «все виды реестра» (полный e2e №1): убийство рендерера ядром по нехватке памяти не
  записано и не воспроизведено; причина — по замерам памяти рендерера и счётчику `oom_kill` cgroup (`part-g.md`).
- ❓ Тайм-аут `lab.spec:27` в полном e2e №3: что убил OOM в том окне (`oom_kill` 106 → 108) и почему `newPage` в повторе не
  вернулся — не записано и не воспроизведено (довести машину до OOM рядом с этапом 53 — нельзя; замер остановлен страховкой
  на 784 МБ доступно). Причина — память, по замеру RSS рендерера и доступной памяти машины (`part-d.md`); «тест шёл в 3 раза
  медленнее из-за тесноты памяти» — 📖 по совпадению признаков.
- 📖 `FRESH_TAB = 10` в `lab.spec:27` и бюджет 3 с на состояние — тестовые пределы из замера (`part-d.md`), не правила игры.
- ❓ `tails3-scroll-game` epm «выгнать» (кусок Е): одно падение из 20 под нагрузкой — точка пирамиды вне окна карты; что `view` был
  запасным `{0,0}` (до входа ядра), печатью не подтверждено — по коду `pyr()` и по механизму, доказанному печатью в `feedback-37` и
  падением `feedback-39b` (`shell.prov = null`) (`part-e.md`).
- 📖 Группы 10–14, 17, 18 и «сомнительные» оставлены по прогону 10 из 10 под нагрузкой (loadavg 8–10, `part-e.md`): при более
  тяжёлой нагрузке (провалы темпа до 3,7 к/с) их паузы по часам могут стать короче нужного — не проверялось.

<a id="этап-55-scale-filter"></a>

## Этап 55-scale-filter

Источник: [`stages/55-scale-filter/out/assumptions.md`](../../../stages/55-scale-filter/out/assumptions.md).

### Этап 55 — допущения и то, что не сверено

Этап — модификация для веба (корневой `CLAUDE.md`, «Модификации для веба»): вывод кадра на страницу, правила игры не
трогались. Всё ниже — **своё** решение или **не проверено** на настоящей системе. Числа — `port/src/app/web-mode.ts` (`SCALE`).

#### Картинка
- **Смешение в sRGB, без перевода в линейный свет** ❓ своё. `area`, `bilinear`, `bicubic` смешивают значения каналов как
  есть (так же растягивают браузер и мониторы). Линейное смешение дало бы чуть светлее тонкие тёмные штрихи на светлом;
  эталон `scaleRef` (`app/scale.ts`) — тоже в sRGB.
- **Допуск ±2 на канал** в сверке WebGL с эталоном на TS (`scale-present.spec.ts`): точность выборки текстуры GPU (веса
  линейной выборки — 8 бит дробной части у многих GPU). Проверено только на SwiftShader.
- **`area` через одну линейную выборку** (шейдер) точна при k·dpr ≥ 1. При k·dpr < 1 (окно ниже 600 физических пикселей —
  кадр уменьшается) это уже не усреднение по площади, а билинейная выборка (усредняет не больше 2×2 текселей) ❓ — такого
  окна для игры не ждём; не проверялось.
- **Бикубический — Catmull-Rom** (B 0, C ½) ❓ выбор из семейства Митчелла — Нетравали: резкий, без размытия B-сплайна; даёт
  ореол на контрастных краях (`research.md`).
- **Способ по умолчанию `area`** — по снимкам и мерам `research.md`; оценка «как выглядит лучше» субъективна, поэтому в
  списке под кадром оставлены все способы.

#### Размер и место
- **Буфер `#out` — `devicePixelContentBoxSize`** (`ResizeObserver`), иначе `round(css · dpr)`. Ответ наблюдателя, который
  расходится с `css · dpr` больше чем на 1 пиксель, не берётся: headless Chromium при эмуляции `deviceScaleFactor` отдаёт в
  нём CSS-размер (проверено, Playwright 1.65). На настоящем экране с дробным масштабом (Windows 125 %, 150 %) — не проверено.
- **Края кадра — к ближайшей границе физического пикселя** (`deviceRect`): кадр на `#out` сдвинут против `#screen` меньше
  чем на половину физического пикселя (e2e проверяет). Точка мыши считается по `#screen`, как раньше.
- **`clientX/Y` событий мыши в Chromium — целые CSS-пиксели** (дробная часть отбрасывается). При дробном k точка у самого
  края пикселя кадра может уйти на соседний пиксель кадра (1 пиксель кадра) — так было и до этапа (этап 53, тот же
  `canvasPoint`); e2e ввода берёт точки внутри пикселя кадра.

#### Скорость
- **Программный рендерер по имени → запасной путь** ❓ своё: имя `UNMASKED_RENDERER_WEBGL` (или `RENDERER`) совпадает с
  `swiftshader|llvmpipe|softpipe|software|basic render` (SwiftShader — Chromium без GPU, Mesa llvmpipe/softpipe, Microsoft
  Basic Render Driver). Список неполный; браузер может скрыть имя (тогда считаем рендерер настоящим и идём WebGL-путём).
  Причина — шейдер на процессоре 20–60 мс на кадр 1920×1080 (замер куска 1 в headless).
- **Скорость WebGL на настоящей видеокарте не замерена** — видеокарты на машине нет. Что добавляет путь WebGL к вызову rAF:
  `texSubImage2D` кадра W×600 (2,5 МБ при W 1066) и один `drawArrays`; на программном WebGL их стоимость в вызове rAF
  замерена (`perf.md`, столбец gl: 0,3–0,5 мс p95 за вызов rAF), на GPU не замерена. Ожидание ❓ — меньше миллисекунды (загрузка 2,5 МБ в текстуру и
  один проход фрагментного шейдера по экрану — типичная нагрузка для GPU), но это не проверено.
- **Запасной путь не дороже прежнего в вызове rAF**: отличие только `image-rendering: auto` вместо `pixelated` — работа
  композитора браузера, в вызов rAF не входит; её стоимость видна только косвенно (интервал rAF, `perf.md`): на программном композиторе headless при 2560×1080 — 5–8 %
  пропущенных кадров монитора против 0–1 % у `pixelated`, при 1920×1080 — 1–2 %. С видеокартой — не замерено.
