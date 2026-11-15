# Формулы тактического ИИ (этап 17) — формула → источник → функция порта → тест → статус

Разбор — `notes-battleai.md` (разделы §). Код — `port/src/ai/tactics/` (модуль `ai-tactics`), шов боя —
`port/src/combat/tactics-ops.ts` (`SimContext.battleOps`). Статус: ✅ сверено с эталоном, 📖 по коду (юнит-тест), — не сделано.

| № | формула | источник | порт | тест | статус |
|---|---|---|---|---|---|
| Т1 | автомат: одно состояние за кадр с врагами, 13 → 1; шаг 14 кадра (после миссий, до капитуляции) | 0x8060960, 0x81da420; §1.3, §4 | `process.ts battleProcess`; `combat/frame.ts` → `SimContext.provinceAi` | `ai-tactics-clusters-oracle` (порядок состояний — из записи) | ✅ B1–B3 (состояние по кадрам) |
| Т2 | создание: одно чужое племя 0…7 с живыми / в точке входа | 0x8060ec0; §1.1 | `init.ts battleSetup` | `ai-tactics-enter-oracle` | ✅ enter-31/32 |
| Т3 | случайная вставка: `r = ⌊Rnd·(n+1)⌋`, после r-го, иначе в конец | 0x8054840, 0x805d8d0; §3.2 | `clusters.ts insertRandom` | `ai-tactics-formulas` Т3; `ai-tactics-enter-oracle` (списки побитово) | ✅ |
| Т4 | «рядом»: пустой — да; фронт и `dx²+dy² < 226` | 0x805d500; §4.1 | `clusters.ts near` | `ai-tactics-formulas` Т4/Т5; `ai-tactics-clusters-oracle` | ✅ B1, B2 (весь бой), B3 до кадра 535 |
| Т5 | рамка кластера (без роста ширины при уменьшении x), центр `x + (w>>1)` | 0x805d8d0, 0x805df60; §4.1 | `clusterAdd`, `center` | `ai-tactics-formulas` | 📖 |
| Т6 | кластер = волна по фронту | 0x80607c0 | `grow` | `ai-tactics-clusters-oracle` | ✅ (счёт ГСЧ по кадрам) |
| Т7 | пересев: живой ближайший к центру, первый при равенстве | 0x805dc60 | `reseed` | `ai-tactics-clusters-oracle` | ✅ до B3 536 ❓ (расхождение — scenarios.md) |
| Т8 | номер переходит при `|old| < |new|`, иначе цели групп := 0 | 0x8060450, 0x80608f0 | `commit` | `ai-tactics-clusters-oracle` (косвенно) | 📖 |
| Т9 | цель группы — ближайший кластер (`d²`, правило id 0) | 0x8060ae0 | `process.ts chooseTargets` | — | 📖 (не сверено) |
| Т10 | радиус группы `min(50, ⌊√(484n)⌋ >> 1)` | 0x805a8e0 | `init.ts groupRadius` | `ai-tactics-formulas` Т10 | ✅ журнал «radius: 19» |
| Т11 | позиции команды/группы | 0x8057840, 0x805a780 | `process.ts teamPos/groupPos` | — | 📖 ✅ «pos:211,146» (enter-31, порт = Comm1 №750) |
| Т12 | сила `Σ(hp+st+att+def)`, ≤ 4 команд, стоп при `сила > 150 %` | 0x8057720, 0x805de70, 0x8062f10 | `init.ts calculateGroups` | — | 📖 (нападающий ИИ не сверен) |
| Т13 | тип команды | 0x8054fb0; §6.2 | `teams.ts updateType` | `ai-tactics-formulas` Т13 | ✅ (составы отрядов enter-*) |
| Т14 | «можно вступить» (≤ у типов 0–4, < у 5–8) | 0x80551c0 | `teams.ts canJoin` | `ai-tactics-formulas` Т14 | ✅ (составы отрядов enter-*) |
| Т15 | BuildTeamList: новая команда — в голову; погонщики/ламы, хозяева/ягуары, Кортес, герои, повышаемые, прочие — `⌊Rnd·команд⌋` | 0x8061dc0…0x8062ae0 | `init.ts buildTeamList` | `ai-tactics-enter-oracle` | ✅ (ламы/ягуары не сверены) |
| Т16 | повышение: наибольший опыт (строго, беззнаково), таблица vtable+0xe4 | 0x8056ef0, 0x81bf050 | `teams.ts refreshTeam`; `combat/tactics-ops.ts PROMOTE` | `ai-tactics-enter-oracle` | ✅ 5 / 5 командиров |
| Т17 | строй: позиция '0', подмена типа, клетки по убыванию цифры | 0x80554b0 | `teams.ts setupFormation` | `ai-tactics-enter-oracle` (порядок членов отряда) | ✅ (клетки сетки строя в записях нет) |
| Т18 | подтягивание строя | 0x8057190 | `teams.ts refreshFormation` | — | 📖 |
| Т19 | расстановка команды: место `⌊Rnd·|P|⌋` (P — `FUN_08150e50` с соседями R+1, R+2), таймер `⌊201·Rnd⌋` | 0x805a9e0, 0x80560d0, 0x8150e50 | `init.ts place/teamPlace`; `combat/route.ts freePositions` | `ai-tactics-enter-oracle` | ✅ 181 / 181 клеток (enter-31, кадр 3) |
| Т20 | движение группы: таймер `⌊5 + 11·Rnd⌋`, 6 попыток | 0x805c270 | `process.ts moveTeams` | — | 📖 (запись B3 кадр 22: 1 + 3 вызова — согласуется, тестом не сверено) |
| Т21 | «дошли» и место `max(2, R−11)` | 0x8057ce0 | `teamMoveTo` | — | 📖 |
| Т22 | путь группы `seg = len/(len/(2R/3)+1)`, точки `(3X+(~Y&1), 3Y)`; направление строя | 0x805cb70, 0x805c330 | `buildRoute`, `attackTo` | `ai-tactics-formulas` (направление) | 📖 |
| Т23 | метки TD и волна к метке (нападающий ИИ) | 0x8152cf0, 0x8153050 | — | — | — (не сделано) |
| Т24 | убежища: обратный порядок, первое пускающее (vslot11), вторая попытка | 0x80618b0, 0x81b4140 | `init.ts asylums`; `tactics-ops buildingAccepts` | `ai-tactics-enter-oracle` | ✅ 20/20, 34/34 в Star Pyramid |
| Т25 | захват: один приказ на группу за цикл, гаснет и на своём здании; подбор соседних предметов | 0x80542d0, 0x8054040 | `process.ts itemsAndCapture` | — | 📖 |
| Т26 | жрецы ИИ (категории сфера × кнопка) | 0x80584f0, 0x8058410 | — | — | — (не сделано) |
| Т27 | ГСЧ Init: 1 на живого ИИ + 1 на «прочего» + 2 на команду + 2 на повышение | §10 | `init.ts` | `ai-tactics-enter-oracle` | ✅ 193 (= запись-шим B3) / 136 |
