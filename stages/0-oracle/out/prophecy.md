# Prophecy изнутри

Что видно в эталоне (Linux-порт 1.0) при игре из сценариев. Пометки: ✅ видел на кадре/в журнале эталона,
📖 только по коду, ❓ предположение. Кадры — файлы `<имя>.png` в каталоге прогона; как их получить — внизу.

## Коротко
- **Prophecy — это свободная партия-«кампания» за одно племя на карте Центральной Америки**, а не набор миссий:
  в журнале она так и называется — `*** Initializing Campaign Game ***` ✅. Игрок — правитель атланов
  (заставка: «You were born as the son of the Atlan ruling dinasty in 1398…») ✅.
- Два экрана: **Realm** — стратегическая карта (провинции, державы, календарь) и **Province** — провинция
  (постройки, люди) ✅. Переход: Realm → правый клик по провинции; Province → Escape ✅.
- **В провинции время стоит**: там отдают приказы (отряды при этом ходят), а производство и стройка идут, только
  пока в Realm пущено время. Это сказано в самой игре (подсказка `provmsg_5`: «Time is not running in Province View
  and you will be unable to produce food or construct buildings without exiting to Realm View») и видно в эталоне ✅.
- **Настроек партии перед стартом нет**: ни сложности, ни выбора племени; `GameSetings Using Default` ✅.
- Сохранение — только с экрана Realm, 10 слотов ✅; загрузка — «Load» в главном меню ✅.

## Экраны по порядку
1. **Главное меню** — `menu.png` ✅: Tutorials, Chronicles, Prophecy, Load, Multiplay, Help, Credits, Intro, Exit.
   Prophecy — пункт в (60,261).
2. **Заставка Prophecy** — `prophecy.png` (сразу) и `intro-text.png` (через 8 с) ✅: чёрный фон с молнией, текст
   выезжает построчно справа («Welcome to Central America, the land of mysteries and myths…»), кнопки
   **Back / Ok / Pause / Replay**. В журнале: `Single Player` → `Loading Game` → `*** Scenario Load ***` →
   `Shell Changed to Realm Shell` → `*** Initializing Campaign Game ***`, ролик `josda.mpg` (у нас ролики спрятаны),
   CD-дорожка 7 ✅. Back — обратно в меню (`Inint menu buttons`) ✅; Pause/Replay не пробовал ❓.
3. **Ok → сразу провинция игрока** — `province.png` ✅: `Shell Changed to Province Shell`, CD-дорожка в провинции
   бывает разная (2 или 5 — выбор случайный ✅).
   Изометрия: храм-пирамида, площадь, отряд воинов (синие щиты) слева, рабы (без оружия) справа.
   Верхняя полоса: кнопки, дата **1419/07/04**, драгоценности **450**, пять сфер маны (Sun, Moon, Star, Nature,
   Soul — по подсказкам, все 0) ✅. Нижняя полоса — бегущие подсказки обучения («Send your Slaves into the
   Lumberyards and the Quarry…», «Construct buildings, such as a school, with the help of the building panel») ✅.
4. **Ход игры в провинции** ✅ (сценарии `march`, `work`, `grow`):
   - **Отряд** — `march-before.png` → `march-selected.png` → `march-after.png`: рамка левой кнопкой вокруг воинов
     (нажать, вести с паузами, отпустить; одиночный левый клик выделяет одного — голубое кольцо под ногами),
     правый клик по земле — отряд идёт туда (`Press forced : 1`, `Actual position: TD(…) …` в журнале).
   - **Постройка** — `work-ghost.png`: вид 2 (дальний, кнопка 186,13; 160 — ближний, 212 — карта провинции),
     «Building Panel (B)» (371,13) — справа сетка значков (3×7, внизу «Pyramids»); первый — **Lumberyard**: ставится
     только у леса (иначе красное пятно и «Must place next to a forest»). Клик — на месте фундамент.
   - **Рабы** — `work-slaves.png`, `work-sent.png`: рамка вокруг рабов (четыре ряда у храма), справа — панель
     выделенной группы; правый клик по лесопилке — `NAME:(…)[Lumberyard]` в журнале, рабы идут к ней.
   - **Стройка и время** — `grow-info-before.png`, `grow-realm.png`, `grow-info-after.png`, `grow-built.png`:
     пока стоишь в провинции, стройка не двигается (60+ с без изменений ✅). Вышел в Realm, пустил время — ресурсы (числа из ручного сеанса со шкалой по умолчанию)
     тратятся (дерево 780 → 737, мясо 180 → 145 за 3 месяца), клик по стройке показывает «Under Construction»,
     строителей 4(8), «Required Resources: wood, Need 58», «Finish in 81 days». Когда достроено — в журнале
     `provMESSAGE:::[A Lumberyard has built in the Halls of Freedom]`, у лесопилки «Monthly Production: 3» дерева,
     работников 4(8) ✅. В сценарии шкала времени (ползунок 310→395) сдвинута до упора: ≈40 дней/с вместо ≈1.
   - **Календарь** ✅: месяцы по 20 дней и больше 12 месяцев в году (после 1419/13/14 — 1419/14/14; за 10 с на
     максимальной шкале 1419/14/14 → 1420/16/12). Похоже на ацтекские 18 месяцев по 20 дней ❓.
   - **Конец партии** ✅ (видел в ручном сеансе, не в сценарии): если не кормить людей, через ≈год игрового
     времени `Halls of Freedom: Starving`, `Unit Died`…, `You have lost the Halls of Freedom`, `--- GAME OVER (AZTEC)---`
     и экран «Defeat! … You have failed, Emperor!» с кнопками Ok / Pause / Replay.
5. **Escape → Realm** — `realm.png` ✅: `Shell Restored to Realm Shell`, CD-дорожка 8. Пергаментная карта
   Центральной Америки, провинции с пирамидками-городами, державы цветами (красная, бирюзовая, фиолетовая —
   самая большая, зелёная, жёлтая, серые — ничьи?), своя — маленькая синеватая в центре, **Halls of Freedom** ✅.
   Кнопки сверху (подсказки внизу экрана): выход, Save, Game Settings (O), Province Info Panel (I),
   Storage Limit Panel (P), Diplomacy Panel (D), Pause, Time Scale (ползунок), дата, «Total amount of jewels» ✅.
6. **Панели Realm** ✅:
   - Game Settings — `settings.png`: громкость эффектов/фона, скорость прокрутки, CD Tracks, Trap Mouse; справа —
     какие сообщения останавливают время (Building completed, Starving in a province, Stores are full…).
   - Diplomacy — `diplomacy.png`: одна держава, **Axocopan — Neutral**.
   - Province Info (режим: кнопка, затем клик по провинции) — `provinfo.png` (и `grow-info-before.png` — в начале
     партии): «Halls of Freedom», постройки и люди (63 раба, 18/12/12/2/2/1 воинов разных видов), таблица ресурсов:
     Slaves/Workers/Capacity/Monthly/Stored/Trash, рождаемость 6 в год, склад 1950/2300 в начале; внизу — рабы
     на стройке (8) и без работы (55).
   - Storage Limit (так же) — `storage.png`: запасы и лимиты по 6 ресурсам.
   - Выход — `quit-dialog.png`: «Are you sure you want to quit?» Yes/No.
7. **Время** ✅: после старта время в Realm стоит; вход в провинцию тоже ставит его на паузу. Кнопка Pause пускает
   его: за 6 с — +6 дней (`realm-paused.png` → `realm-time.png`), ≈ 1 игровой день в секунду при шкале по умолчанию. При пуске в журнале
   заводятся миссии-события: `Activating time condition on mission [Mystery of Nine Hills] to (1424/07/04)`,
   `Initializing [Sons of Blood]`, `[Violated Concordance]` и сообщения провинций
   (`provMESSAGE:::[Halls of Freedom: Unemployed workers]`) ✅. Повторный клик — снова пауза ✅.
8. **Сохранение** — `save-name.png`, `saved.png` ✅: кнопка-диск → «Save Game», 10 слотов «Empty slot.» →
   клик по слоту → «Name of the game position you wish to save», по умолчанию дата → Ok. Журнал:
   `Saving Game`, `save: save/save00.tsg`, `Saving OK`; файл ~540 КБ ✅.
9. **Загрузка** — `load-list.png`, `loaded.png` ✅: «Load» в меню → «Load Game», те же 10 слотов → слот →
   `load: save/save00.tsg`, `Loading OK`, `Shell Changed to Realm Shell` — тот же кадр Realm, что был при
   сохранении (до пикселя, см. `out/check saves`) ✅. Сохранение в провинции не нашёл: только из Realm ❓.
10. **Снова в провинцию** — правый клик по своей провинции на карте Realm — `play.png` ✅ (двойной левый клик не входит).
11. **Консоль разработчика** — `console.png` ✅ (открывается только нашим обходом, см. `console.md`): зелёное окно
    поверх провинции, ответы `stat`, `help`.

## Чего не видел (не проверено)
Бой, захват чужой провинции, караваны, заклинания, дипломатические действия, школа и другие постройки, победа ❓.
Почему рабов на стройке 8, а строителей у лесопилки 4(8) и стрелка «больше» не прибавляет — не разобрался ❓.

Эталон: выход из провинции со звуком падал ≈1 раз из 4 (гонка потока микшера libmvos) — лечится «затвором
микшера» в `dspshim` (см. `README.md`), звук теперь по умолчанию ✅.

## Как воспроизвести кадры
`out/check frames` — обход `out/run menu prophecy intro province march work grow realm panels save play console`
(сценарии в `out/scenarios/`), печатает каталог прогона; кадры — `<каталог>/<имя>.png`.
`loaded.png`, `load-list.png` — в прогоне `check-load-*` от `out/check saves`.
Хеши кадров прогона, по которому писался текст, — `out/frames.sha256`. После `grow` (время идёт по реальным
секундам) числа на кадрах — дата, запасы — от прогона к прогону могут немного отличаться; смотреть глазами.
Кадры buildings и place-red (красное пятно) — отдельный сценарий: `out/run menu prophecy province buildings`.
