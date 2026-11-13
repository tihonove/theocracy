# Этап 15 — что взято без сверки с эталоном или осталось пустым

Пометки: ✅ эталон / 📖 код оригинала / ❓ предположение. Кусок А (связка `port/src/app/economy-panels.ts`,
адаптер `port/src/app/economy-values.ts`). Кадры против эталона в куске А не снимались — все числа ниже в нём 📖/❓.

## Места чисел (`PanelValueMap`)
| место | источник | пометка |
|---|---|---|
| `bld.monthlyProduction`, `bld.inStores`, `bld.buildPercent`, `bld.finishIn`, `bld.need`, `bld.daysLeft`, `province.jewels`, `info.birthsPerYear` | адаптер этапа 7 (как было) | как в `stages/7-economy/out/` |
| `info.monthly.0…6`, `bld.storeMonthly.0…5` | `provinceRate` (Province_RatePerPeriod) | 📖 ❓: функция экономики суммирует `monthlyProduction` всех зданий ресурса; оригинал зовёт виртуальный RatePerPeriod здания (шахта — с пределом запаса, ювелирка — по рецепту). Расхождение у шахты с малым запасом и у ювелирки — во «Входящих» этапа 7. Округление double оригинала (сумма — double) не проверено. |
| `bld.recipe.gold/.jade/.jewel` | `jewelRecipe` по запасам провинции (`Ledger.total`), как у `monthlyOf` | ❓ что получает JewelRecipe 0x81bb5b0 из cVOBldProcessor::vslot2 — запас провинции или свой — не разобрано |
| `info.food.people/.lama/.jaguar` | **пусто** | функции FoodWindow_RecalcBalance 0x808a560 в экономике нет (formulas.md F11 «вне») — не выдумываем |
| `info.health.villagers/.army` | без источника — панель берёт из состояния (как этап 14) | не экономика; источник не нужен |

## Команды панелей → экономика
| команда панели | что делает связка | пометка |
|---|---|---|
| `build`, `demolish`, `buyGovernor`, `upgradePalace`, `train` | как есть (имена и поля совпадают) | — |
| `assignMen {caste, add}` | `assignWorkers`, count = назначено (`workersPanel`) ± 1 | ❓ стрелка оригинала (vslot60/61) — одного человека; кого берёт — как `assignWorkers` этапа 7 |
| `setEducation {caste}` | `educate`, count = прежний `school.educateCount` | ❓ радио счётчик не меняет |
| `setGovernor {on}` | `governor {on}` | — |
| `openProvinceInfo` | новая команда экономики `provinceInfo` (Emulate + EatHealBirth за сегодня) | 📖 FUN_0807b7e0; vtable+0x110 (после UpdateBirthRate) не повторён ❓ |
| `closeProvinceInfo` | **без исполнителя** (unhandled) | закрытие применяет Trash (FUN_080853f0 → vtable+0x128) — не разобрано |
| `trashResource` | **без исполнителя** | formulas.md P22: «Trash» не разобран |
| `setStoreLimit` | **без исполнителя** | поле `storageLimit` есть в сохранении; функции экономики нет (этап 7/10) |
| `leaveBuilding` (tkhg) | **без исполнителя** | в оригинале труба 8 + 0x1b по каждому человеку — команда людей не разобрана |
| `menOrder` promote/demote | **без исполнителя** | повышения/понижения в экономике нет |

На заглушке экономики (`economy=stub`) связка ничего не переводит, места пусты.
