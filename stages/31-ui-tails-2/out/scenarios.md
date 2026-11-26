# Этап 31 — сценарии против эталона

## Кусок А — подсказки кнопок заклинаний и предметов (критерии 1, 7)

**Как найдено.** SpellPanel_Build 0x80d14c0 (cVOSelectedMan.c): для кнопок 0…3 (4…5 — верховному, vtable+0x8c)
`sprintf(DAT_085bb900 + i·1000, BLDTEXT____manna, имя, цена, описание)` и +0x50 кнопки = буфер; имя — таблица DAT_085b2980
(sun1…soul6; у Природы на местах 3/4 — natural5/natural4), описание — DAT_085b2620 (`*_desc`), цена — локальная копия 36 глобалов
0x84c7b28… = `*_MannaCost` selap (места 21/22 — Nature5/Nature4). Предметы — cVOMagicItemPanel::vslot2 0x80d2a20: +0x50 кнопки =
текст записи item+0xc; запись ставит ctor cMI_* (например cMI_Mask_of_Loyality: +0xc = &MI_ML), записи — FUN_082004b0 (MI_DEFAULT,
затем 50 дескрипторов в порядке типов 1…50 — тот же порядок, что картинки MI_SMALL). Портрет — FUN_080c6810 (cVOManInfo.c):
общий буфер DAT_085a5c60, зовут при выделении одного и при смене человека под курсором (cVOManPanel::vslot2); у cMitemObj
vslot44 0x8242a90 — имя предмета.

**Сверка** — память эталона (записи этапа 24 `work/24-ui-tails/help-panels/*.json`, `stages/24-ui-tails/out/manifest-help-panels.sha256`;
пересъёмка не понадобилась): `port/tests/help-panels.test.ts` сравнивает строку `provinceHelp` порта со строкой +0x78 эталона в
каждой точке сетки боковой панели (шаг 12, 585 точек).

| Сцена | Было расхождений (этап 24) | Стало | Что сошлось |
|---|---|---|---|
| a5-new-priest (жрец Луны, 4 кнопки) | 56 | **0** | «Anger of the Moon - 25 mana - …», «Shield of the Sky - 25 mana - …», «White Wind - 300 mana - …», «Skin of Stone - 300 mana - …» |
| a5-new-items (Comm1 с двумя предметами) | 44 | **0** | кнопки «Mask of the Brave», «Axe of Flame» (24 точки); портрет «Axe of Flame - Click here for more information about the unit» (20 точек) — буфер FUN_080c6810: тест берёт из рецепта сцены, что последним под курсором был второй подобранный предмет |
| bld-a4-s6-bld-889, bld-a4-s3-bld-889 (значки больницы) | 2 + 2 | 2 + 2 | не снято: верхняя строка картинки значка (y 168) у эталона — «NULL»; объект в (x, 0x89) по FUN_080eeea0 — как у порта; причина в hit-test libmvos не найдена (`assumptions.md`) |

Остальные 24 сцены — 100 % точек, как в этапе 24.

**Кадры полосы** — `stages/31-ui-tails-2/src/help_spell_frames.py frames` (сеанс a5-new — приём `help_panels.py frames` этапа 24,
другие точки), `port/tests/help-spells.test.ts` («кадры полосы эталона»): нижняя полоса 100 % при строке +0x78 из памяти и одном из
+0x84 между метками до/после снимка. Манифест — `out/manifest-help-spells.sha256`. **Результат: 5 кадров, полоса 100 % на каждом**:
жрец Луны — «White Wind - 300 mana - …» (718, 456), «Anger of the Moon - 25 mana - …» (670, 456); Comm1 — «Mask of the Brave»
(682, 396), «Axe of Flame» (754, 396), портрет — «Axe of Flame - Click here for more information about the unit» (670, 240; съёмка
2026-11-26 — новый прогон сеанса a5-new подтвердил строку портрета).

**Тесты без эталона** — `port/tests/help-spells.test.ts`: формула цены (все 30 кнопок × selap, перестановка Природы, другая selap →
другая цена), ключи имён/описаний, таблица MI_* (51 запись, все есть в english.sdb), имя cMitemObj, буфер портрета (последовательности
выделения и наведения), состояния лаборатории (полоса под курсором).
