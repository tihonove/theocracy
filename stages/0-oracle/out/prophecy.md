# Prophecy изнутри

Что видно в эталоне (Linux-порт 1.0) при игре из сценариев. Пометки: ✅ видел на кадре/в журнале эталона,
📖 только по коду, ❓ предположение. Кадры — файлы `<имя>.png` в каталоге прогона; как их получить — внизу.

## Коротко
- **Prophecy — это свободная партия-«кампания» за одно племя на карте Центральной Америки**, а не набор миссий:
  в журнале она так и называется — `*** Initializing Campaign Game ***` ✅. Игрок — правитель атланов
  (заставка: «You were born as the son of the Atlan ruling dinasty in 1398…») ✅.
- Два экрана: **Realm** — стратегическая карта (провинции, державы, время по дням) и **Province** — провинция в
  реальном времени (постройки, люди) ✅. Переход: Realm → правый клик по провинции; Province → Escape ✅.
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
3. **Ok → сразу провинция игрока** — `province.png` ✅: `Shell Changed to Province Shell`, CD-дорожка 5.
   Изометрия: храм-пирамида, площадь, отряд воинов (синие щиты) слева, рабы (без оружия) справа.
   Верхняя полоса: кнопки, дата **1419/07/04**, драгоценности **450**, пять сфер маны (Sun, Moon, Star, Nature,
   Soul — по подсказкам, все 0) ✅. Нижняя полоса — бегущие подсказки обучения («Send your Slaves into the
   Lumberyards and the Quarry…», «Construct buildings, such as a school, with the help of the building panel») ✅.
4. **Панель построек** (кнопка «Building Panel (B)», 371,13) — `buildings.png` ✅: справа сетка значков построек
   (3 столбца × 7 строк, внизу «Pyramids»). Выбранная постройка тянется за указателем пятном; где нельзя —
   красное и подсказка «Must place next to a forest» — `place-red.png` ✅. Правый клик — отмена ✅.
   Поставить постройку и подвинуть отряд у меня не вышло: в провинции, похоже, стоит время
   (подсказка «…[time is not r]unning in Province View and you will be unable to produce food…») ❓.
5. **Escape → Realm** — `realm.png` ✅: `Shell Restored to Realm Shell`, CD-дорожка 8. Пергаментная карта
   Центральной Америки, провинции с пирамидками-городами, державы цветами (красная, бирюзовая, фиолетовая —
   самая большая, зелёная, жёлтая, серые — ничьи?), своя — маленькая синеватая в центре, **Halls of Freedom** ✅.
   Кнопки сверху (подсказки внизу экрана): выход, Save, Game Settings (O), Province Info Panel (I),
   Storage Limit Panel (P), Diplomacy Panel (D), Pause, Time Scale (ползунок), дата, «Total amount of jewels» ✅.
6. **Панели Realm** ✅:
   - Game Settings — `settings.png`: громкость эффектов/фона, скорость прокрутки, CD Tracks, Trap Mouse; справа —
     какие сообщения останавливают время (Building completed, Starving in a province, Stores are full…).
   - Diplomacy — `diplomacy.png`: одна держава, **Axocopan — Neutral**.
   - Province Info (режим: кнопка, затем клик по провинции) — `provinfo.png`: «Halls of Freedom», постройки
     и люди (63 раба, 18/12/12/2/2/1 воинов разных видов), таблица ресурсов: Slaves/Workers/Capacity/Monthly/
     Stored/Trash, рождаемость 6 в год, склад 1950/2300.
   - Storage Limit (так же) — `storage.png`: запасы и лимиты по 6 ресурсам.
   - Выход — `quit-dialog.png`: «Are you sure you want to quit?» Yes/No.
7. **Время** ✅: после старта время в Realm стоит (`realm-paused.png`, 1419/07/04). Кнопка Pause пускает его:
   за 6 с — 1419/07/10 (`realm-time.png`), ≈ 1 игровой день в секунду при шкале по умолчанию. При пуске в журнале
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
Бой, захват провинции, строительство до конца, караваны, заклинания, дипломатические действия, конец партии ❓.
Падение: выход из провинции в Realm со звуком по умолчанию падает примерно 1 раз из 4 (поток микшера), поэтому
эталон по умолчанию играет с нулевой громкостью эффектов и фона (`out/run --sound` — как было) ✅.

## Как воспроизвести кадры
`out/check frames` — обход `out/run menu prophecy intro province buildings realm panels save play console`
(сценарии в `out/scenarios/`), печатает каталог прогона; кадры — `<каталог>/<имя>.png`.
`loaded.png`, `load-list.png` — в прогоне `check-load-*` от `out/check saves`.
Хеши кадров прогона, по которому писался текст, — `out/frames.sha256`; в двух обходах подряд совпали до пикселя
даже кадры провинции (проверил menu, realm, settings, saved, realm-time, province), но анимацию (заставка, юниты)
это не гарантирует.
