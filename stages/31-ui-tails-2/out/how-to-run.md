# Этап 31 — что запустить и увидеть

## Кусок А — подсказки кнопок заклинаний и предметов

Лаборатория (`cd port && npm run dev -- --port 5189`, страница `/lab.html`), вид `msgbar`, курсор `at=x,y`:

| Адрес | Что видно в нижней полосе |
|---|---|
| `?view=msgbar&state=built/help-spell-moon&men=794&at=709,447&modules=magic=original` | «White Wind - 300 mana - Attack spell - Select a region to cast this spell» (жрец Луны, кнопка 2) |
| `?view=msgbar&state=built/help-spell-sun-high&men=794&at=756,489&modules=magic=original` | «Ring of Flame - 500 mana - …» (верховный жрец Солнца, кнопка 5) |
| `?view=msgbar&state=built/help-spell-nature-high&men=794&at=709,489&modules=magic=original` | «Help from Nature - 400 mana - …» (Природа: кнопка 3 — natural5) |
| `?view=msgbar&state=built/help-item-hero&men=768&at=680,390` | «Immortal Shield» (кнопка первого предмета героя); `at=750,390` — «Grappling Spears» |
| то же без `modules=magic=original` | у кнопки заклинания строки нет (магия — заглушка, цены нет) — полоса пустая |

В игре: выделить жреца — подсказка кнопки заклинания с ценой; выделить человека с предметами — имя предмета на кнопке; навести
курсор на другого человека на карте и вернуться на портрет выделенного — портрет назван последним наведённым (как у оригинала).

Тесты: `cd port && npx vitest run tests/help-spells.test.ts tests/help-panels.test.ts`.
