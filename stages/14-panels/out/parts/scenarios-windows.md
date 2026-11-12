# Кадры окон против эталона (кусок В)

Кадры — `~/workspace/theocracy/work/14-panels/frames/<набор>/` (манифест `out/manifest-frames-realm.sha256`). Пересоздать:
```
python3 -I stages/14-panels/src/frames_realm.py shoot menu-exit provexit-new provexit-s3-built provexit-btn-new editrow-s3-built editrow-s6-year drag-new drag-s3-built cursors-new trade-s5-days
```
Проверка — `cd port && npx vitest run tests/windows-exit.test.ts tests/windows-editrow.test.ts tests/windows-cursors.test.ts tests/windows-lab.test.ts tests/realm-panels-frames.test.ts tests/realm-trade.test.ts tests/saveload-view.test.ts`.

| Окно | Набор (состояние) | Как сверяется | Результат |
|---|---|---|---|
| cVOExit | realm-s3-built, realm-s6-year, hotkeys-s2-days | сценарий на AppSession кадр в кадр (`realm-panels-frames`): quit, quit-closed, key-escape, realm-end | 100 % (экран без нижней полосы) |
| cConfirmVO меню | menu-exit | AppSession: Exit → курсор (760, 560) — весь экран | 100 % |
| cVOProvExit + cConfirmVO | provexit-new (новая партия), provexit-s3-built (s3-built), provexit-btn-new (кнопка map.raw) | провинция живая (Д-39): фон — кадр эталона, поверх — окна порта (+ курсор у provexit-hover); сверка прямоугольников окон | 8 кадров — 100 %; provexit-cancelled — окна нет ✅ |
| cVOEditRow | editrow-s3-built, editrow-s6-year | сценарий на AppSession (Home, End, ←, BackSpace ×14, набор «Panels 14», вставка «x», 16 кадров мигания) — весь экран | 24 × 2 кадра — 100 %; яркость курсора — из кадра (в ряду 0…155, разная на кадрах ✅) |
| окно имени (этап 6) | realm-s0-start/save-name | `saveload-view` | 100 %, кроме ленты слота 2 под окном (застывший фокус, ❓) |
| рамка выделения | drag-new, drag-s3-built | сценарий на AppSession: пиксели цвета SELECTBOX в окне карты — то же множество (drag-a 584, drag-b 1144, drag-small 64, drag-back 684, far-drag 704; released — 0) | 100 % |
| указатель move | drag-new, drag-s3-built | непрозрачные пиксели указателя (вид и кадр анимации нажатия) на всех кадрах набора | 100 % |
| указатели no, attack, lens | cursors-new (новая партия: мечник выбран, 100 копейщиков племени 1 консолью, дальний вид → w1) | непрозрачные пиксели спрайта в точке мыши; cur-no — весь путь на AppSession (порт сам выбрал no) | 100 %; spellcast не воспроизвёлся (cur-spell — move) |
| Transportation Panel | trade-s5-days (oracle/s5-days) | окно 656×509 | 100 % (второе состояние; первое — dipwar-s3-built) |

**Лаборатория** (`windows-lab`): win-exit-realm на s3-built и s6-year — окно = кадр quit; win-exit-menu = menu-exit целиком;
win-editrow на s0-start = окно имени кадра save-name этапа 6; все 5 видов × все состояния каталога — кадр в node.
