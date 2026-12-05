# Этап 53 — валидация, заход 2 (2026-12-05)

Валидатор в свежем контексте (второй запуск захода 2; первый оборвался, его результатов нет). Дерево — `stage/53-wide-screen`,
коммит `7136596c`, `git log HEAD..main` пуст. Все проверки ниже — свои прогоны.

## Сводка

| № | Критерий | Вердикт |
|---|---|---|
| 1 | Проект (`design.md`) | ✅, заход 1, код не менялся |
| 2 | Во всё окно, пересчёт без перезагрузки | ✅, заход 1, код не менялся |
| 3 | Широкий обзор провинции | ✅, заход 1, код не менялся (оговорка захода 1 про V53-13 снята: тест `wide-slide-input` ловит) |
| 4 | Экраны 800×600 по центру, заполнитель | ✅, заход 1, код не менялся |
| 5 | Полный экран (Alt+Enter, кнопка) | ✅, заход 1, код не менялся |
| 6 | Захват курсора | ✅, заход 1, код не менялся (пробел V53-9 закрыт тестом) |
| 7 | Игра не меняется | ✅, заход 1, код не менялся |
| 8 | Классический режим, прежние тесты | ✅ — `port/src`, `play.html` и все конфиги playwright/vite/vitest с захода 1 не менялись; V53-6/27 (кнопки в `?classic`) теперь ловит e2e |
| 9 | e2e на `/play.html` при трёх окнах | ✅ с оговоркой: функциональных падений нет, но `wide-matrix`/`wide-fullscreen` нестабильны под нагрузкой (см. ниже) |
| 10 | Без тормозов | ✅, заход 1, код не менялся |
| 11 | Мутации: свои правки + остаток этапа 52 | **не оценивается — снят человеком 2026-12-05** (справка: найдены 3 живые мутации, меняющие поведение — 53:118 `main.ts`, 52:45 и 52:52 `province-input.ts`; см. ниже) |
| 12 | `npm run check` в два воркера, покрытие, границы | ✅ — прогон 2: 443 файла / 8175 тестов прошли, 0 упавших, выход 0; строки 98,94 %, пороги выполнены; `boundaries.test.ts` зелёный (прогон 1 — 2 таймаута под нагрузкой, отдельно зелёные) |
| 13 | `differences.md`, `how-to-run.md`, `assumptions.md` | ✅, заход 1, документы этапа после захода 1 менялись только в части мутаций |

**Итог: 12 из 12** (оцениваемых; кр. 11 снят человеком 2026-12-05 и не оценивается). Справка по снятому кр. 11 — живые
мутации 53:118, 52:45, 52:52 (разделы ниже).

## Предварительные факты (проверено)

- `git diff 3cb490ea HEAD -- port/src port/play.html` — **пуст**: код порта и страница после захода 1 не менялись, менялись
  тесты (`port/tests/**`), скрипты мутаций, документы. Вердикты захода 1 по кр. 1–7, 10, 13 остаются в силе.
- `git diff 3cb490ea HEAD -- port/playwright*.ts port/vite.config.ts port/vitest.config.ts` — **пуст** (кр. 8: классические
  конфиги не менялись).
- `mutate53.py --check`: 446, не применившихся 0; `mutate52.py --check`: 101, не применившихся 0.
- Проверены по коду (без прогона) «эквивалентные» исполнителя: 53#401 (единственный вызов `panelInputRegions` с `off` —
  `shell.ts:187`, передаёт `fw` явно) ✓; 53#67 (сравнений окна по ссылке с `WIN_*` нет; `terrain-cache` сверяет поля) ✓;
  53#147 (`settingsWindowInput` у клавиш `x` не читает, `menSliderInput` зовётся только для down/up/move) ✓; 53#330
  (`fill` лишнего столбца затирается следующим `set` той же строки) ✓. Зонды по 53#103 и 52#100 — после check.
- **`npm run check` (прогон 2, итоговый)**: та же команда под блокировкой; ждал её 6185 с (эталон держали чужие прогоны),
  18:05–19:25 (4745 с). `tsc` — 0 ошибок; vitest: **443 файла прошли, 1 пропущен; 8175 тестов прошли, 2 пропущены, 0 упавших**,
  выход 0. Покрытие All files: строки **98,94 %**, операторы 96,52 %, ветви 89,13 %, функции 97,39 %; пороги конфига (строки ≥ 90 %
  по модулям) выполнены — выход 0. Тест границ импортов `tests/boundaries.test.ts` — в наборе; отдельно 4/4 зелёный.
- **`npm run check` (прогон 1)**: `ORACLE_LOCK_TIMEOUT=10800 …/lock sh -c "cd port && npm run check -- --maxWorkers=2"`,
  11:57–14:29 (9121 с; рядом шли e2e этапа 54, load 7–10). `tsc` — 0 ошибок; vitest: 444 файла, **8173 прошли, 2 упали,
  2 пропущены**, выход 1 (из-за падений сводка покрытия не печаталась). Оба падения — **таймауты**: `save.test.ts` «все .tsg из
  work/» (300 с) и `smooth-scroll-mut53.test.ts` «сверка вида клеток — до последнего столбца…» (60 с). Перепрогон этих двух
  файлов отдельно (14:30–14:32, load ≈ 8): **39/39 прошли**. Покрытие — повтор полного check в конце (см. ниже).
- Зонд 53#103 (`blitStrip`: последний кусок щели не обрезан): хэши `paintCorners` + `paintBottomBar` по «шумному» фону
  (прозрачное видно) при всех чётных dx 0…640 — 321 кадр, все разные; у мутанта **все 321 совпали** — эквивалентна ✓.
- Зонд 52#100: у кадров атласов near/far ни одного непрозрачного пикселя вне масок края — подтверждено (тест-зонд зелёный) ✓.
  Временный зонд удалён из `port/tests/`.


### Мутации (заход 2) — юнит-часть, прогон 14:40–16:10

Своя обвязка (`/tmp/claude-1000/-home-vscode-workspace-theocracy-worktrees-53-wide-screen/b719c661-8c16-4738-8484-980ae9d7c4b5/scratchpad/vmut2.py`, вне git): точная замена → наборы тестов по очереди до первого красного →
откат, после каждой `git diff --quiet -- port/src port/play.html`. Новизна проверена **по тексту мутанта**: мутированный файл не
совпадает ни с одним мутантом `mutate53.py` (1–446), `mutate52.py` (1–101), `stages/52-smooth-scroll/src/mutate.py` (1–169) и
обвязки захода 1 (V53-1…31, V52-1…32); из 72 + 79 придуманных отсеяно как повтор 34 + 46. Наборы: этап 53 — все `wide-*.test.ts`
+ `web-mode`, затем классика (`side-slide`, `province-panel`, `input-province`, `hover-help`, `province-radar`,
`windows-cursors`, `far-select`, `app-shell`, `app-frame-version`); `pointer-lock`/`page-keys` — сначала свой тест; этап 52 —
`smooth-camera`, `web-mode`, `smooth-scroll-mut53` → `smooth-camera-sim`, `app-frame-version`, `terrain-cache`, `wide-edges`,
`wide-province`, `wide-merge51` → `province-view`, `province-fog`, `input-province`.
V:1…V:5 — повтор живых мутаций захода 1 (V53-13, V53-9, V53-6, V53-27, V53-29).

| № | файл:строка | мутация | итог |
|---|---|---|---|
| V:1 | app/shell.ts:355 | V53-13 covered посреди выезда без dx: `(st.prov?.slide?.off ?? 0) + dx); //` → `st.prov?.slide?.off ?? dx); //` | поймана: «W 1066: над панелью — как классика (+dx)» (wide-slide-input.test.ts) |
| V:2 | app/pointer-lock.ts:116 | V53-9 else if byFs -> if: `else if (s.byFs) {` → `if (s.byFs) {` | поймана: «захват потерян» (wide-pointer-lock.test.ts) |
| 53:9 | app/pointer-lock.ts:117 | lockLost: своя просьба не сбрасывается: `if (s.own[kind]) { s.own[kind] = false; return r; }` → `if (s.own[kind]) return r;` | поймана: «захват потерян» (wide-pointer-lock.test.ts) |
| 53:13 | app/pointer-lock.ts:128 | lockBlur: пусто: `export function lockBlur(s: PointerLock): void { s.pending =` → `export function lockBlur(s: PointerLock): void { void s; }` | поймана: «без фокуса (Alt+Tab) — без Escape» (wide-pointer-lock.test.ts) |
| 53:14 | app/pointer-lock.ts:85 | lockUp: по wanted, не locked: `return s.locked ? 'virtual' : 'plain';` → `return s.wanted ? 'virtual' : 'plain';` | поймана: «полный экран потерян» (wide-pointer-lock.test.ts) |
| 53:15 | app/pointer-lock.ts:104 | lockFsEntered: всегда byFs (перекрывает режим кнопки): `if (!s.wanted) { s.wanted = true; s.byFs = true; }` → `{ s.wanted = true; s.byFs = true; }` | поймана: «захват потерян» (wide-pointer-lock.test.ts) |
| 53:18 | app/page-keys.ts:27 | blur не чистит забранные: `export function pageKeysBlur(s: PageKeys): void { s.held.cle` → `export function pageKeysBlur(s: PageKeys): void { void s; }` | поймана: «потеря фокуса — забранные клавиши забыты (отпускание потом — игре) [tests/wide-page-keys.t» (wide-page-keys.test.ts) |
| 53:19 | app/web-mode.ts:101 | окно Escape 3000 мс: `escWindowMs: 300,` → `escWindowMs: 3000,` | поймана: «активная область: провинция — весь кадр, экраны 800×600 — картинка по центру» (wide-pointer-lock.test.ts) |
| 53:20 | app/session.ts:477 | resize: сырая точка не сдвигается на d: `x: Math.min(w - 1, Math.max(0, this.raw.x + d))` → `x: Math.min(w - 1, Math.max(0, this.raw.x))` | поймана: «resize 800 → 1066 в провинции: точка игры — сразу по слою province (слой пересчитан в resi» (wide-layout.test.ts) |
| 53:25 | app/session.ts:1097 | окно целей: сдвиг в слое center, не province: `const cx = this.layer === 'province' ? centerShift(this.fw) ` → `const cx = this.layer === 'center' ? centerShift(this.fw) : ` | поймана: «W 1066: окно целей миссии — кнопка на новом месте закрывает» (wide-layout.test.ts) |
| 53:26 | app/session.ts:1098 | окно целей: точка без сдвига: `{ x: p.x - cx, y: p.y }, this.res);` → `{ x: p.x, y: p.y }, this.res);` | поймана: «W 1066: окно целей миссии — кнопка на новом месте закрывает» (wide-layout.test.ts) |
| 53:28 | app/session.ts:460 | layerCam: широкая всегда: `c.fw === undefined || provinceLayer(this.shell) ? c` → `c.fw === undefined || true ? c` | поймана: «W 1422: окно итогов боя над провинцией — слой center: картинка 800×600 (провинция оригинал» (wide-layout.test.ts) |
| 53:29 | app/session.ts:1277 | viaCenter: окна не копируются обратно: `g(t);` → `g(t);` | поймана: «W 1066: окно целей миссии — кнопка на новом месте закрывает» (wide-layout.test.ts) |
| 53:32 | app/shell.ts:159 | wideShift: cx = 0: `cx: (fw - SCREEN_W) / 2 };` → `cx: 0 };` | поймана: «W 1422: Settings — бегунок тянется на новом месте (как в классике)» (wide-layout.test.ts) |
| 53:38 | app/province-input.ts:127 | правый край — 800 − 1 (не fw − 1): `(c.fw ?? SCREEN_W) - 1;` → `SCREEN_W - 1;` | поймана: «W 1066: от середины вправо до упора — точка W − 1, камера едет» (wide-layout.test.ts) |
| 53:45 | view/province/panel.ts:83 | blitStrip: шаг повтора t + 1: `p < s.cut + dx; p += t)` → `p < s.cut + dx; p += t + 1)` | поймана: «W 1066: ближний — карта слева, полосы по разрезу, панель справа = классика» (wide-layout.test.ts) |
| 53:51 | view/province/screen.ts:167 | край мира: правая полоса на 1 уже: `w: win.w - right, h: win.h` → `w: win.w - right - 1, h: win.h` | поймана: «map13, дальний вид, W 1422, после Realm: столбцы вне мира — чёрные, мусора прошлого кадра » (wide-layout.test.ts) |
| 53:54 | view/province/screen.ts:151 | pasteCentered: cx = 0: `const cx = (f.width - t.width) >> 1;` → `const cx = 0;` | поймана: «W 1066: ближний — карта слева, полосы по разрезу, панель справа = классика» (wide-layout.test.ts) |
| 53:73 | app/pointer-lock.ts:50 | lockArea: сдвиг в провинции, 0 на экранах: `const cx = province ? 0 : centerShift(w);` → `const cx = province ? centerShift(w) : 0;` | поймана: «W 1066: от середины вправо до упора — точка W − 1, камера едет» (wide-pointer-lock.test.ts) |
| 53:82 | app/pointer-lock.ts:109 | lockFsExitRequested: отмечает lock, не fs: `{ s.own.fs = true; }` → `{ s.own.lock = true; }` | поймана: «полный экран включает режим (просить захват), выход из него — снимает (и захват — своей пр» (wide-pointer-lock.test.ts) |
| 53:86 | app/web-mode.ts:91 | разрез верха: from/to +1: `top: { cut: 442, from: 442, to: 462 }` → `top: { cut: 442, from: 443, to: 463 }` | поймана: «хэши [tests/wide-layout.test.ts…]» (wide-layout.test.ts) |
| 53:88 | app/web-mode.ts:93 | разрез линии: cut 366: `line: { cut: 367, from: 367, to: 522 }` → `line: { cut: 366, from: 367, to: 522 }` | поймана: «хэши [tests/wide-layout.test.ts…]» (wide-layout.test.ts) |
| 53:91 | app/session.ts:492 | toScreen: сдвиг +1: `Math.max(0, p.x - centerShift(this.fw))` → `Math.max(0, p.x - centerShift(this.fw) + 1)` | поймана: «W 1066: обход экранов парой сессий» (wide-layout.test.ts) |
| 53:96 | app/session.ts:1242 | frameKey без ширины: `(this.fw === SCREEN_W ? '' : `|${this.fw}`)` → `''` | поймана: «посреди партии (провинция и Realm) — партия та же (байты saveGame), экран тот же, версия к» (wide-layout.test.ts) |
| 53:100 | app/shell.ts:162 | shiftRegions: x = d(x): `x: r.rect.x + d(r.rect.x) } }));` → `x: d(r.rect.x) } }));` | поймана: «W 1066: каждая кнопка (полоса, панель людей, построек) — тот же прямоугольник со сдвигом и» (wide-layout.test.ts) |
| 53:103 | view/province/panel.ts:82 | blitStrip: левая часть на 1 шире: `{ x, y, w: s.cut, h });` → `{ x, y, w: s.cut + 1, h });` | **ЖИВА** |
| 53:104 | view/province/panel.ts:83 | blitStrip: повтор со сдвигом +1: `blit(f, img, x + p - s.from, y,` → `blit(f, img, x + p - s.from + 1, y,` | поймана: «W 1066: ближний — карта слева, полосы по разрезу, панель справа = классика» (wide-layout.test.ts) |
| 53:105 | view/province/panel.ts:129 | верх: широкий — без разреза: `if (wide) blitStrip(f, bar, 0, 0, 'copy', dx, wide.chrome.to` → `if (false) blitStrip(f, bar, 0, 0, 'copy', dx, wide.chrome.t` | поймана: «W 1066: ближний — карта слева, полосы по разрезу, панель справа = классика» (wide-layout.test.ts) |
| 53:107 | view/province/panel.ts:163 | линия dd2 без разреза: `if (wide && c.img === LINE)` → `if (wide && c.img === LINE && false)` | поймана: «W 1066: ближний — карта слева, полосы по разрезу, панель справа = классика» (wide-layout.test.ts) |
| 53:109 | view/province/screen.ts:165 | край мира: правая начинается на 1 правее: `Math.min(win.w, world.w - s.view.x)` → `Math.min(win.w, world.w - s.view.x + 1)` | **ЖИВА** |
| 52:4 | app/web-mode.ts:63 | maxStepPx x: floor: `return { x: Math.ceil((SCROLL.arrowsPxPerSec.x` → `return { x: Math.floor((SCROLL.arrowsPxPerSec.x` | поймана: «масштаб от «скорости прокрутки» игры и порог шага за кадр [tests/smooth-camera.test.ts…]» (smooth-camera.test.ts) |
| 52:5 | app/web-mode.ts:62 | maxStepPx: /1e3: `SCROLL.maxDtUs / 1e6;` → `SCROLL.maxDtUs / 1e3;` | поймана: «масштаб от «скорости прокрутки» игры и порог шага за кадр [tests/smooth-camera.test.ts…]» (smooth-camera.test.ts) |
| 52:6 | app/web-mode.ts:70 | modeOf: ?web не читается: `if (p.has('web')) return 'web';` → `` | поймана: «без параметра — веб» (smooth-camera.test.ts) |
| 52:7 | app/web-mode.ts:43 | край 400: `edgePxPerSec: 480,` → `edgePxPerSec: 400,` | поймана: «/ 372 / 480 пикс./с при S = 80 = установившийся шаг оригинала × 12 кадров провинции в секу» (smooth-camera.test.ts) |
| 52:14 | app/province-input.ts:351 | обе стрелки — плюс: `((plus ? 1 : 0) - (minus ? 1 : 0))` → `((plus ? 1 : 0) || -(minus ? 1 : 0))` | поймана: «обе стрелки одной оси (← и →, ↑ и ↓) — цель 0: камера стоит, скорость не растёт (как у ори» (smooth-camera.test.ts) |
| 52:18 | app/province-input.ts:362 | скольжение: путь g0 целиком за такт: `d += g0 - g;` → `d += g0;` | поймана: «Ctrl+Tab — скольжение к выделенному: тот же путь, что у оригинала (mv + mv/2 + …), монотон» (smooth-camera.test.ts) |
| 52:20 | app/province-input.ts:373 | упор по x: mv x не гасится: `mv: { x: hitX ? 0 : ax.mv,` → `mv: { x: ax.mv,` | поймана: «упор в большую границу (вправо / вниз): стоит, скорость, остаток и скольжение по оси — в н» (smooth-camera.test.ts) |
| 52:21 | app/province-input.ts:374 | упор по x: glide x не гасится: `glide: { x: hitX ? 0 : ax.g,` → `glide: { x: ax.g,` | поймана: «упор в большую границу (вправо / вниз): стоит, скорость, остаток и скольжение по оси — в н» (smooth-camera.test.ts) |
| 52:27 | view/province/terrain-cache.ts:87 | сдвиг: правая полоса с +1: `if (dx > 0) repaint(c, res, scale, win.w - dx, y0, dx, h);` → `if (dx > 0) repaint(c, res, scale, win.w - dx + 1, y0, dx, h` | поймана: «built/t40-team-lonely, classic: прокрутка, виды, панель, Realm и обратно, Load» (terrain-cache.test.ts) |
| 52:33 | view/province/terrain-cache.ts:171 | маска: вне маски по y — 255: `(inMy && sx < mw ? mp[sy * mw + sx] : 0) + 1` → `(inMy && sx < mw ? mp[sy * mw + sx] : 255) + 1` | **ЖИВА** |
| 52:36 | app/session.ts:798 | камера: dt ограничен 16,7 мс: `if (smooth) this.shell = shellCameraFrame(this.shell, dtUs, ` → `if (smooth) this.shell = shellCameraFrame(this.shell, Math.m` | поймана: «порядок такта: камера — до кадра провинции (указатель под курсором — по камере этого такта» (smooth-camera.test.ts) |
| 52:38 | app/web-mode.ts:39 | refSpeed 81: `refSpeed: 80,` → `refSpeed: 81,` | поймана: «Ctrl+Tab — скольжение к выделенному: тот же путь, что у оригинала (mv + mv/2 + …), монотон» (smooth-camera.test.ts) |
| 52:39 | app/web-mode.ts:49 | maxDtUs 50000: `maxDtUs: 33334,` → `maxDtUs: 50000,` | поймана: «масштаб от «скорости прокрутки» игры и порог шага за кадр» (smooth-camera.test.ts) |
| 52:40 | app/web-mode.ts:47 | τ + 1 мс: `tauUs: PROVINCE_FRAME_US,` → `tauUs: PROVINCE_FRAME_US + 1000,` | поймана: «/ 372 / 480 пикс./с при S = 80 = установившийся шаг оригинала × 12 кадров провинции в секу» (smooth-camera.test.ts) |
| 52:41 | app/web-mode.ts:63 | maxStepPx y: floor: `y: Math.ceil((SCROLL.arrowsPxPerSec.y` → `y: Math.floor((SCROLL.arrowsPxPerSec.y` | поймана: «масштаб от «скорости прокрутки» игры и порог шага за кадр [tests/smooth-camera.test.ts…]» (smooth-camera.test.ts) |
| 52:44 | app/province-input.ts:323 | halvingSum по модулю: `for (let v = m; v; v = half(v)) t += v;` → `for (let v = m; v; v = half(v)) t += Math.abs(v);` | поймана: «Ctrl+Tab: камера скользит так, что выделенный — посреди широкого окна [tests/smooth-camera» (smooth-camera-sim.test.ts) |
| 52:45 | app/province-input.ts:326 | EPS 1e-3: `const EPS = 1e-9;` → `const EPS = 1e-3;` | **ЖИВА** |
| 52:48 | app/province-input.ts:347 | tau вдвое меньше в пути: `tau = SCROLL.tauUs / US_PER_SEC;` → `tau = SCROLL.tauUs / US_PER_SEC / 2;` | поймана: «доезд после отпускания одинаков при 30, 60 и 144 Гц (≈ v·τ = 49 пикс., ±1)» (smooth-camera.test.ts) |
| 52:52 | app/province-input.ts:360 | скольжение e²: `let g = g0 * e;` → `let g = g0 * e * e;` | **ЖИВА** |
| 52:53 | app/province-input.ts:365 | стрелки x со скоростью y: `glide0.x, SCROLL.arrowsPxPerSec.x,` → `glide0.x, SCROLL.arrowsPxPerSec.y,` | поймана: «Гц: стрелки 588 / 372, край 480 пикс./с (установившаяся, ±1 %)» (smooth-camera.test.ts) |
| 52:55 | app/province-input.ts:370 | упора по y нет: `hitY = view.y !== want.y;` → `hitY = false;` | поймана: «граница вида: упор — стоит, скорость и остаток в ноль, отпустил — назад не едет» (smooth-camera.test.ts) |
| 52:58 | view/province/terrain-cache.ts:85 | верхняя полоса на строку уже: `else if (dy < 0) repaint(c, res, scale, 0, 0, win.w, -dy);` → `else if (dy < 0) repaint(c, res, scale, 0, 0, win.w, -dy - 1` | поймана: «built/t40-team-lonely, classic: прокрутка, виды, панель, Realm и обратно, Load» (terrain-cache.test.ts) |
| 52:59 | view/province/terrain-cache.ts:88 | левая полоса на столбец уже: `else if (dx < 0) repaint(c, res, scale, 0, y0, -dx, h);` → `else if (dx < 0) repaint(c, res, scale, 0, y0, -dx - 1, h);` | поймана: «built/t40-team-lonely, classic: прокрутка, виды, панель, Realm и обратно, Load» (terrain-cache.test.ts) |
| 52:60 | view/province/terrain-cache.ts:185 | сдвиг вниз/вправо на 1 дальше: `else a.copyWithin(-k, 0, n + k);` → `else a.copyWithin(-k + 1, 0, n + k);` | поймана: «built/t40-team-lonely, classic: прокрутка, виды, панель, Realm и обратно, Load» (terrain-cache.test.ts) |
| 52:61 | view/province/terrain-cache.ts:107 | подпись без маски: `return ((tile << 1 | pal) << 8) | mk;` → `return ((tile << 1 | pal) << 8) | 0;` | поймана: «built/t40-team-lonely, classic: прокрутка, виды, панель, Realm и обратно, Load» (terrain-cache.test.ts) |
| 52:66 | app/province-input.ts:328 | whole: допуск со знаком минус: `Math.trunc(v + Math.sign(v) * EPS);` → `Math.trunc(v - Math.sign(v) * EPS);` | поймана: «Ctrl+Tab — скольжение к выделенному: тот же путь, что у оригинала (mv + mv/2 + …), монотон» (smooth-camera.test.ts) |
| 52:68 | app/province-input.ts:358 | затухание края: путь mv0·τ: `d += mv0 * tau * (1 - e);` → `d += mv0 * tau;` | поймана: «край: сразу скорость края» (smooth-camera.test.ts) |
| 52:71 | app/province-input.ts:368 | путь y — round: `y: c.view.y + whole(ty) };` → `y: c.view.y + Math.round(ty) };` | поймана: «Ctrl+Tab — скольжение к выделенному: тот же путь, что у оригинала (mv + mv/2 + …), монотон» (smooth-camera.test.ts) |
| 52:72 | app/province-input.ts:370 | упора по x нет: `const hitX = view.x !== want.x,` → `const hitX = false,` | поймана: «граница вида: упор — стоит, скорость и остаток в ноль, отпустил — назад не едет» (smooth-camera.test.ts) |
| 52:73 | app/province-input.ts:372 | упор по x: sub x не гасится: `sub: { x: hitX ? 0 : tx - whole(tx),` → `sub: { x: tx - whole(tx),` | поймана: «граница вида: упор — стоит, скорость и остаток в ноль, отпустил — назад не едет» (smooth-camera.test.ts) |
| 52:75 | view/province/terrain-cache.ts:140 | repaint: обход без ry: `walkCells({ x: c.view.x + rx, y: c.view.y + ry },` → `walkCells({ x: c.view.x + rx, y: c.view.y },` | поймана: «built/t40-team-lonely, classic: прокрутка, виды, панель, Realm и обратно, Load» (terrain-cache.test.ts) |
| 52:77 | view/province/terrain-cache.ts:100 | флаг пропуска 0x80: `if (map.flags[i] & SKIP_FLAG ||` → `if (map.flags[i] & 0x80 ||` | поймана: «клетки с флагом «не рисовать» (0x40) — пропущены, как у paintTerrain [tests/terrain-cache.» (terrain-cache.test.ts) |
| 52:78 | app/province-input.ts:348 | e от секунд (затухания нет): `const e = Math.exp(-dt / SCROLL.tauUs), k` → `const e = Math.exp(-sec / SCROLL.tauUs), k` | поймана: «Ctrl+Tab — скольжение к выделенному: тот же путь, что у оригинала (mv + mv/2 + …), монотон» (smooth-camera.test.ts) |


**Разбор «живых» юнит-части (каждая перепроверена):**
- **53:103** (`blitStrip`: левая часть на столбец шире) — **эквивалентна**: лишний столбец `cut` сразу перерисовывает цикл
  повтора (первый кусок при p = cut берёт столбец картинки `p − from`… = `from`), а у всех трёх разрезов `WIDE_CHROME` from = cut
  (442/442, 366/366, 367/367) — тот же столбец картинки в тот же столбец кадра; dx > 0 всегда (широкий кадр), кусок ≥ 1 столбца.
- **53:109** (край мира: правая чёрная полоса начинается на столбец правее) — **эквивалентна**: столбец `world.w` закрывает
  земля (клетки края — «пилой» до клетки за край). Зонд (временный тест, удалён): все провинции, где дальнее окно шире мира, ×
  W 1440 / 1300 × 5 сдвигов камеры по y, кадр залит пурпуром «прошлого кадра» — у мутанта **25 кадров, пурпурных пикселей 0**.
- **52:33** (маска: вне маски — 255 + 1 = 256) — по смыслу та же замена, что 52#100 исполнителя (вне маски — полная яркость);
  **эквивалентна**, подтверждено зондом 52#100 (см. выше). В счёт новых не идёт.
- **52:45** (`province-input.ts:326`, `const EPS = 1e-9;` → `const EPS = 1e-3;`) — **ЖИВА, меняет поведение**. Зонд: траектории
  камеры (стрелки, края, 7 профилей dt, в т. ч. 144 Гц) — у мутанта **162 кадра из 18 479 с другой камерой**, например край
  экрана при dt 6944 мкс: 3 кадра × 3,333 = 9,9994 пикс. — чистый код 1809, мутант уже 1810 (камера на пиксель раньше).
  Второй прогон на 17 файлах (`smooth-*`, `terrain-cache`, `web-mode`, все `wide-*`, `verify-51-merge52`, `province-view`,
  `province-fog`, `input-province`) — 267/267 зелёные.
- **52:52** (`province-input.ts:360`, `let g = g0 * e;` → `let g = g0 * e * e;`) — **ЖИВА, меняет поведение**: скольжение
  Ctrl+Tab затухает с τ/2 вместо τ (web-mode.ts: «затухание… Ctrl+Tab — τ = кадр провинции»). Зонд: Ctrl+Tab к человеку
  провинции 25 — путь у мутанта вдвое быстрее (кадры 1–3 при 60 Гц: чистый 2064 / 2280 / 2457, мутант 2280 / 2602 / 2818;
  1136 кадров из 18 479 другие), конечная точка та же. Тест «Ctrl+Tab — скольжение…» проверяет только конечную точку и
  монотонность. Второй прогон на тех же 17 файлах — 267/267 зелёные.

### Мутации (заход 2) — e2e-часть (`main.ts`, `play.html`), 15:50–16:00

`playwright.wide53.config.ts`, порт 5192, спеки по очереди до первого красного (load 9–11: рядом e2e этапа 54). Причина красного
проверена по журналу каждой мутации (`Error:` — по теме мутации).

| № | файл:строка | мутация | чем поймана |
|---|---|---|---|
| V:3 | play.html:16 | V53-6 page-buttons без hidden: `<p id="page-buttons" hidden>` → `<p id="page-buttons">` | wide-layout.spec.ts:82:1: `toBeHidden` кнопок в `?classic` — Received visible |
| V:4 | app/main.ts:90 | V53-27 hidden = false и в классике: `if (web) { game.after(buttons); buttons.hidden = false; }` → `if (web) game.after(buttons); buttons.hidden = false;` | wide-layout.spec.ts:82:1: то же — visible |
| V:5 | app/main.ts:72 | V53-29 innerWidth: `frameFit(document.documentElement.clientWidth, window.innerH` → `frameFit(window.innerWidth, window.innerHeight` | wide-layout.spec.ts:120:1: `data-frame-w` 916 ожидался, у мутанта 1066 |
| 53:58 | play.html:9 | веб: отступ #wrap 8px: `body.web #wrap { padding: 0 0 8px; }` → `body.web #wrap { padding: 8px; }` | wide-layout.spec.ts:28:1: отступ кадра 0 ожидался, 8 |
| 53:59 | play.html:10 | веб: #game 90vh: `body.web #game { height: 100vh;` → `body.web #game { height: 90vh;` | wide-layout.spec.ts:28:1: верх кадра 0 ожидался, −36 |
| 53:60 | play.html:11 | полный экран без центрирования: `body.web #game:fullscreen { justify-content: center; }` → `` | wide-fullscreen.spec.ts:69:1: отступ в полном экране 0,4 ожидался, 0 |
| 53:61 | app/main.ts:198 | Alt+Enter и в классике: `if (web) {` → `if (true) {` | wide-layout.spec.ts:82:1: журнал игры/полный экран в `?classic` не тот |
| 53:63 | app/main.ts:202 | настоящий Escape не отмечается: `if (e.key === 'Escape') lockEscape(lk, msNow());` → `` | wide-fullscreen.spec.ts:228:1: журнал: лишняя команда после Esc (две вместо одной) — **см. ниже: тот же тест краснеет и на чистом коде** |
| 53:70 | app/main.ts:73 | высота canvas не задаётся: `canvas.style.height = `${fit.cssH}px`;` → `` | wide-layout.spec.ts:120:1: высота canvas 720 ожидалась, 600 |
| 53:113 | app/main.ts:73 | ширина canvas не задаётся: `canvas.style.width = `${fit.cssW}px`;` → `` | wide-layout.spec.ts:28:1: ширина canvas 1279,2 ожидалась, 800 |
| 53:116 | app/main.ts:85 | полоса файлов над кадром: `if (app.modeId === 'web') game.after(document.getElementById` → `` | wide-layout.spec.ts:28:1: кадр сдвинут вниз на 40,8 |
| 53:117 | app/main.ts:95 | захват не снимается (exitPointerLock не зовётся): `{ if (r === 'exit') document.exitPointerLock(); }` → `{ void r; }` | wide-fullscreen.spec.ts:149:1: `locked` остаётся true в трёх тестах (69, 149, 310) |
| 53:118 | app/main.ts:200 | swallow страницы уходит игре: `if (c) { e.preventDefault(); if (c === 'fullscreen') toggleF` → `if (c === 'fullscreen') { e.preventDefault(); toggleFs(); re` | wide-fullscreen.spec.ts:149:1: красные 149 и 228 — **те же падения, что на чистом коде под нагрузкой; не по теме** |

**Перепроверка e2e-уловов, совпавших с нестабильностью** (на чистом коде под load ≈ 10 `wide-fullscreen` дважды красный: 16:00 —
тесты 149 «абсолютная точка {0,0}» и 228 «лишняя команда»; 16:01 — 149, `toHaveAttribute`; при load ≈ 4 (16:02, `--repeat-each=3`)
— **18/18 зелёный**):
- **53:63** (настоящий Escape не отмечается) — повтор при load 3–7, `--repeat-each=2`: тест 228 красный 2/2 (раз — по теме:
  после Esc браузера в журнале игры две команды вместо одной — настоящий Escape и синтезированный; раз — раньше, на таймингe
  прокрутки). Чистый код при той же нагрузке — зелёный 3/3. Механизм прямой (без `lockEscape` потеря захвата синтезирует второй
  Escape). **Поймана.**
- **53:118** (`main.ts:200`, `if (c) { e.preventDefault(); if (c === 'fullscreen') toggleFs(); return; }` →
  `if (c === 'fullscreen') { e.preventDefault(); toggleFs(); return; }`) — повтор `wide-fullscreen --repeat-each=2` при load 3–7:
  **12/12 зелёный**; весь `playwright.wide53.config.ts`: 18 прошли, 1 красный — `wide-matrix` 1280×720 строка 195 «камера у края
  за 500 мс уехала > 50 пикс.» (4666 при пороге 4673 — тайминг под нагрузкой, к мутации не относится). **ЖИВА, меняет поведение:**
  забранное страницей нажатие «swallow» (автоповтор удержанного Alt+Enter, повторный keydown забранной клавиши) уходит игре как
  Enter (`keyCodeOf`) — при удержании Alt+Enter игра получает Enter (Ok заставки / Storage Limit / имя сохранения, design.md §6).
  `wide-page-keys.test.ts` проверяет только `pageKeyDown` (ответ 'swallow'), а обработку ответа в `main.ts` — ни один тест.

**N12** (`python3 stages/52-smooth-scroll/src/mutate.py 167`) — **красная**: «длинный кадр (100 и 250 мс) — как кадр ровно maxDtUs…».

### Кр. 9 — e2e `playwright.wide53.config.ts` целиком (чистый код)

- 16:15–16:18 (load 4–5): **18 прошли, 1 красный** — `wide-matrix` 1280×720, строка 195: «под захватом у края W − 1 камера за
  500 мс уехала > 50 пикс.» — уехала 47 (порог по времени). Тот же тест тем же местом краснел и в прогоне мутанта 53:118 (16:10).
- Повтор `wide-matrix --repeat-each=2` отдельно (16:19–16:22, load 4–6): **6/6 зелёный**.
- `wide-fullscreen` на чистом коде: под load ≈ 10 — красный дважды (16:00: тесты 149 и 228; 16:01: тест 149), при load ≈ 4
  `--repeat-each=3` — **18/18 зелёный**.
- Оценка: функциональных падений нет; спеки `wide-matrix` (порог пути за `waitForTimeout(500)`) и `wide-fullscreen` (149, 228)
  **нестабильны под нагрузкой** — краснеют на чистом коде и при этом маскируют мутации (см. 53:118).

# Этап 53 — валидация, заход 1 (2026-12-04)

Валидатор в свежем контексте: даны только критерии `STAGE.md` и артефакты. Дерево — `stage/53-wide-screen`, коммит `3cb490ea`
(`git log HEAD..main` пуст). Всё ниже — свои прогоны; отчёты исполнителя не принимались на слово.

## Сводка

| № | Критерий | Вердикт |
|---|---|---|
| 1 | Проект (`design.md`) | ✅ |
| 2 | Во всё окно, пересчёт без перезагрузки | ✅ |
| 3 | Широкий обзор провинции | ✅ (с оговоркой: ввод посреди выезда панели не покрыт тестом — см. кр. 11, V53-13) |
| 4 | Экраны 800×600 по центру, заполнитель | ✅ |
| 5 | Полный экран (Alt+Enter, кнопка) | ✅ |
| 6 | Захват курсора | ✅ (headless — частично, остальное юнит-тестами) |
| 7 | Игра не меняется | ✅ |
| 8 | Классический режим, прежние тесты | ✅ (конфиги `c39`, `timing`, `anim-timing` не запускались) |
| 9 | e2e на `/play.html` при трёх окнах | ✅ |
| 10 | Без тормозов (p95 ≤ 16 мс, 1920×1080) | ✅ (при load ≈ 3; под нагрузкой — выше, см. ниже) |
| 11 | Мутации: свои правки + остаток этапа 52 | ❌ (5 живых мутаций, меняющих поведение) |
| 12 | `npm run check` в два воркера, покрытие, границы | ✅ |
| 13 | `differences.md`, `how-to-run.md`, `assumptions.md` | ✅ |

**Итог: 12 из 13.** Не выполнен кр. 11.

## Кр. 11 — мутации (главное)

### (а) Своя выборка по правкам этапа 53: 31 мутация, ни одна не повторяет `mutate53.py` (1–378)

Скрипт: копия обвязки исполнителя в своём каталоге (`vmut.py`, вне git). Проверено, что ни одна пара «было → стало» не совпадает
с `mutate53.py`, `mutate52.py` и `stages/52-smooth-scroll/src/mutate.py`. Тесты: юнит — все `tests/wide-*.test.ts` и
`web-mode.test.ts`, затем классические (`side-slide`, `province-panel`, `input-province`, `hover-help`, `province-radar`,
`windows-cursors`, `far-select`, `app-shell`, `app-frame-version`); `pointer-lock.ts` — сначала `wide-pointer-lock`; `main.ts`
и `play.html` — e2e `wide-fullscreen` / `wide-layout`, затем `wide-matrix`. После каждой мутации — `git diff --quiet`, чисто.

| № | файл | мутация | итог |
|---|---|---|---|
| V53-1 | session.ts | resize: камера сохраняет старое `fw` (`const rest = c`) | поймана (wide-province «смена размера…») |
| V53-2 | session.ts | render: левый заполнитель цвета 1 | поймана (wide-screens, wide-province) |
| V53-3 | session.ts | render: правый заполнитель цвета 1 | поймана |
| V53-4 | main.ts | полный экран: `clientWidth`/`clientHeight` перепутаны | поймана (e2e wide-fullscreen) |
| V53-5 | main.ts | toggleFs: выход без `return` | поймана (e2e wide-matrix 1280×720) |
| V53-6 | play.html | `#page-buttons` без `hidden` (кнопки видны в `?classic`) | **ЖИВА** по смыслу — см. ниже (красный `wide-matrix 2560×1080` — сбой под нагрузкой: в веб-режиме мутация ничего не меняет, `main.ts` и так снимает `hidden`) |
| V53-7 | pointer-lock.ts | режим захвата включён с начала | поймана |
| V53-8 | pointer-lock.ts | `locked: true` с начала | поймана |
| V53-9 | pointer-lock.ts | lockLost: `else if (s.byFs)` → `if (s.byFs)` | **ЖИВА** (юнит и e2e `wide-fullscreen` 4/4 зелёные) |
| V53-10 | pointer-lock.ts | lockPoll: окно от `escAt`, не от `lossAt` | поймана |
| V53-11 | pointer-lock.ts | lockArea: `x0: 0` | поймана |
| V53-12 | shell.ts | provinceLayer без `!!s.prov` | поймана (wide-screens: заглушка входа) |
| V53-13 | shell.ts | covered: `st.prov?.slide?.off ?? dx` (посреди выезда без dx) | **ЖИВА** |
| V53-14 | shell.ts | регионы панели: посреди выезда без dx | поймана (wide-edges, wide-sim) |
| V53-15 | panel.ts | углы: все +dx (и f1, d1) | поймана |
| V53-16 | main.ts | lockMove: movementX/Y перепутаны | поймана (e2e) |
| V53-17 | pointer-lock.ts | lockLost: своя просьба — `return null` | поймана |
| V53-18 | pointer-lock.ts | lockUp: всегда `plain` | поймана |
| V53-19 | screen.ts | край мира: левая полоса цвета 1 | поймана |
| V53-20 | screen.ts | вид 2: левый бок цвета 1 | поймана |
| V53-21 | panel.ts | верхняя полоса с разрезом: `'key'` вместо `'copy'` | эквивалентна: в `fopanel1.raw` (800×30) нет ни одного пикселя 0 (зонд), key = copy |
| V53-22 | main.ts | canvas не меняет ширину (условие по высоте) | поймана (e2e) |
| V53-23 | main.ts | захват: `lockArea(SCREEN_W, …)` | поймана (e2e) |
| V53-24 | main.ts | захват просится у `#game` | поймана (e2e) |
| V53-25 | screen.ts | вид 2: верхняя полоса без разреза | поймана (хэши) |
| V53-26 | screen.ts | вид 2: нижняя полоса без разреза | поймана (хэши) |
| V53-27 | main.ts | `buttons.hidden = false` и в классике | **ЖИВА** |
| V53-28 | screen.ts | край мира: `Math.min(win.w, s.view.x)` (знак) | поймана |
| V53-29 | main.ts | ширина окна — `window.innerWidth` вместо `documentElement.clientWidth` | **ЖИВА** |
| V53-30 | shell.ts | сдвиг полосы по правому краю кнопки | эквивалентна: правый край самой правой кнопки слева (`build`) — 383 < `DATE_BOX.x` 413, `sp` — 623; ни одна кнопка не пересекает порог (зонд по ширинам картинок) |
| V53-31 | main.ts | lockResize в странице — сдвиг с обратным знаком | поймана (e2e) |

Итог (а): 31 — поймано 24, эквивалентны 2, **живых 5** (V53-6 и V53-27 — одно поведение в двух местах).

**Живые мутации и почему они меняют поведение:**

1. **V53-13** (`shell.ts:355`, `covered` посреди выезда боковой панели). Мутант считает панель стоящей на месте классики
   (640 + сдвиг), а не у правого края (640 + сдвиг + dx). Доказано зондом (временный тест, удалён): W 1066, панель открыта,
   `slide.off` = 40, щелчок левой кнопкой по карте в x = 640 + 40 + 20: на чистом коде начинается рамка выделения
   (`input.drag` = точка мира), у мутанта — `drag = null` (щелчок «съеден» несуществующей панелью). Тесты этапа проверяют
   регионы при выезде (`wide-edges`), но не `covered`. Как воспроизвести: `python3 vmut.py 53 13` (или заменить строку руками) →
   `npx vitest run tests/wide-*.test.ts tests/side-slide.test.ts … --maxWorkers=2` — зелёные; зонд —
   `/tmp/claude-1000/-home-vscode-workspace-theocracy-worktrees-53-wide-screen/b719c661-8c16-4738-8484-980ae9d7c4b5/scratchpad/ (временный каталог) zz-validator-probe.test.ts`, положить в `port/tests/`, тест «выезд панели…» краснеет только у мутанта.
2. **V53-9** (`pointer-lock.ts:116`). Потеря **захвата** (не полного экрана) снимает режим захвата, включённый полным экраном.
   Наблюдаемо: полный экран через Alt+Enter, захват ушёл без выхода из полного экрана (Alt+Tab, иной уход фокуса) → по
   проекту (§7) первый щелчок по canvas возвращает захват и игре не идёт; у мутанта режим выключен — щелчок уходит игре
   абсолютной точкой, захват не возвращается, подпись кнопки «выкл». Юнит `wide-pointer-lock` и e2e `wide-fullscreen` (4/4)
   зелёные на мутанте.
3. **V53-6 / V53-27** (`play.html:16`, `main.ts:90`). Кнопки «Полный экран» и «Захват курсора» появляются и работают на
   `/play.html?classic` (обработчики кнопок вешаются без проверки режима). Кр. 8: «`?classic` — страница как до этапа».
   e2e `wide-layout` «?classic — кадр 800×600, страница как до этапа» видимость кнопок не проверяет.
4. **V53-29** (`main.ts:72`). Ширина окна по `innerWidth` (с полосой прокрутки). В веб-режиме у страницы есть вертикальная
   прокрутка (кнопки и подписи ниже первого экрана), поэтому в браузерах с обычной (не накладной) полосой прокрутки кадр
   получается на ширину полосы шире видимой области — горизонтальная прокрутка/обрезка. В headless Chromium полосы скрыты,
   поэтому ни один e2e это не видит. Правка поведения этапа («ширина — `documentElement.clientWidth`», design.md §5) без теста.
   Оговорка: проявляется только на системах с непрозрачной полосой прокрутки; в Playwright headless не воспроизводится.

### (б) Остаток этапа 52: 32 мутации + N12

Свои мутации по камере/прокрутке/кэшу земли (`province-input.ts`, `web-mode.ts`, `shell.ts`, `terrain-cache.ts`), не
повторяющие `mutate.py` 1–169, выборки N1–N33/E валидатора этапа 52 и `mutate52.py` (проверено сравнением пар строк).
Тесты: `smooth-camera`, `web-mode`, `smooth-scroll-mut53`, затем `smooth-camera-sim`, `terrain-cache`, `wide-edges`; для
`terrain-cache.ts` — сначала `terrain-cache`, затем `smooth-camera`, `smooth-scroll-mut53`, `wide-province`, `wide-merge51`.

| № | файл | мутация | итог |
|---|---|---|---|
| V52-1 | province-input | Ctrl+Tab: прошлое скольжение y теряется | поймана |
| V52-2 | province-input | стрелки: запаздывание с `e` вместо `(1 − e)` | поймана |
| V52-3 | province-input | скорость стрелок затухает к 0, не к цели | поймана |
| V52-4 | province-input | путь у края `edge·τ` | поймана |
| V52-5 | province-input | скорость края после ухода не затухает | поймана |
| V52-6 | province-input | скольжение: путь `+= g` | поймана |
| V52-7 | province-input | τ в мс (`/1e3`) | поймана |
| V52-8 | province-input | затухание `e` с 2τ | поймана |
| V52-9 | province-input | `at: c.view` (каждый такт — прыжок) | поймана |
| V52-10 | province-input | упор по y не гасит скорость края y | поймана |
| V52-11 | province-input | упор по y не гасит скольжение y | поймана |
| V52-12 | province-input | начальная скорость стрелок (1, 1) | поймана |
| V52-13 | web-mode | порог шага y — со стрелками x | поймана |
| V52-14 | web-mode | стрелки y 370 | поймана |
| V52-15 | web-mode | τ вдвое меньше | поймана |
| V52-16 | web-mode | порог остатка скольжения 1 | поймана |
| V52-17 | shell | shellCameraFrame: dt ×2 | поймана |
| V52-18 | terrain-cache | новый буфер: view = (0, 0) | поймана |
| V52-19 | terrain-cache | сверка: шаг воды не запоминается | поймана |
| V52-20 | terrain-cache | сверка: vis не запоминается | поймана |
| V52-21 | terrain-cache | сверка: dark не запоминается | поймана |
| V52-22 | terrain-cache | сверка: число масок не запоминается | эквивалентна: `c.masks` читается только в условии сверки; не запомнено — сверка (`refreshChanged`) идёт каждый кадр, но перерисовывает только клетки со сменившейся подписью, подпись от `masks` не зависит — пиксели те же (лишняя работа) |
| V52-23 | terrain-cache | сдвиг: камера буфера не обновляется | поймана |
| V52-24 | terrain-cache | подпись: палитра без «тёмной» земли | поймана |
| V52-25 | terrain-cache | подпись: тайл `<< 2` | поймана |
| V52-26 | terrain-cache | перерисовка: начало обхода без rx | поймана |
| V52-27 | terrain-cache | маска: красный канал `>> 7` | поймана |
| V52-28 | terrain-cache | копия не по словам: без `c.win.x` | эквивалентна: единственный вызов `paintTerrainCached` — `scene.ts:109` с окном `mapWindow` (`WIN_FULL`/`WIN_PANEL`, x = 0 всегда, в т. ч. широкое — меняется только w) |
| V52-29 | terrain-cache | копия по словам: отрезок +1 | поймана |
| V52-30 | terrain-cache | новый буфер: шаг воды 0 | поймана |
| V52-31 | terrain-cache | новый буфер: таблицы воды null | поймана |
| V52-32 | terrain-cache | сдвиг: `dy·w − dx` | поймана |

Итог (б): 32 — поймано 30, эквивалентны 2, **живых 0**. **N12** (`python3 stages/52-smooth-scroll/src/mutate.py 167`) —
**красная** (тест «длинный кадр (100 и 250 мс) — как кадр ровно maxDtUs…»).

### (в) Перепроверка «эквивалентных» исполнителя (выборочно, 10)

| № | вывод |
|---|---|
| 53#8 fitWidth: порядок прижима | верно: при minW ≤ maxW min(maxW, max(minW, v)) = max(minW, min(maxW, v)) |
| 53#14 frameFit: k по ширине от minW | верно: W ≤ h·vw/vh ⇒ vw/W ≥ vh/h, и vw/minW ≥ vw/W — минимум не меняется |
| 53#95 barShift `>` вместо `>=` | верно: на полосе нет элемента с x = 0x19d (кнопки ≤ 0x168, sp 0x26f, d2 0x300) |
| 53#112 затемнение на старом месте | верно: правее порога одна кнопка `sp`, у неё `dim: false` |
| 53#137 provinceLayer и в Realm | верно: `shellToRealm`/`goto` ставят `prov: null` (shell.ts:243, 251) |
| 53#158 клетка постройки — окно 800 | верно: `ghostCell`/`placeCellUnder` читают у окна только x, y |
| 53#200 приказ — окно 800 | верно: `ordersAt`/`rightClickTarget` — `screenToWorld` (x, y); ворота окна — в shell (`camWindow`) |
| 52#39 камера по min(dt, 83333) | верно: `provSmoothFrame` сам ограничивает dt до 33334 |
| 52#45 шаг воды в дальнем виде | верно: `waterTile(null, …)` = тайл |
| 52#51 боковая полоса h − dy | верно: строки за концом типизированного массива не пишутся |

Расхождений с исполнителем нет.

## По остальным критериям

**1. Проект.** `design.md`: формула W = чётное(600·vw/vh) в [800, 1440], таблица окон, поведение на узких (полосы сверху/снизу)
и сверхшироких (W 1440, полосы по бокам) окнах; по каждому экрану (§3) — слой и раскладка; заполнитель (§4); отходы от
проекта записаны. Решения без человека — в журнале `STAGE.md` (с пометкой) и в design.md §9; пять спорных — раздел «Вопросы
человеку» в design.md с вариантами по умолчанию (в `sprints/sprint-5.md` их переносит менеджер спринта). ✅

**2. Во всё окно.** `frameFit` (web-mode.ts) — дробный k = min(vh/600, vw/W), `image-rendering: pixelated`. e2e `wide-matrix`
(3 окна): высота кадра = высота окна, ширина = W·k, по центру; смена размера в провинции — W новое, камера держит центр,
выделение то же, экран тот же, без перезагрузки; `wide-layout` — смена 1280 → 2560, квадратное и 32:9 окна. Юнит
`wide-layout` «resize посреди партии — партия та же (байты saveGame)». Всё зелёное в моих прогонах. ✅

**3. Широкий обзор.** `mapWindow(…, fw)`; хэши и попиксельное сравнение с классикой (`wide-province`, 16 снимков); рамка,
приказ, постройка, патруль, подсказка, курсор справа от 800; край W − 1 прокручивает; край мира — чёрный (`wide-edges`: 4 угла
× виды × панель, map13 при W 1422). Глазами (PNG `w53-near-open-1422`, `w53-map13-far-1422`): панель у правого края, полосы без
швов, за краем мира чёрное. Оговорка — щелчок по карте посреди выезда панели (V53-13: тестом не охранён, код верный). ✅

**4. Экраны 800×600.** `wide-screens` обходит меню, окно выхода, Load, заставку, Province Info, Storage Limit, окно построений,
Realm и его окна, Save, заглушку входа, итоги боя, конец партии, титры, брифинг × W 1066/1422: кадр = классика по центру,
бока чёрные, щелчки по заполнителю (обе кнопки) ничего не меняют, точки картинки — та же точка игры. Перечень — design.md §3,
differences.md. Глазами `w53-scr-load-1422` — по центру, бока чёрные. ✅

**5. Полный экран.** Alt+Enter (`page-keys.ts`, свободна у игры — design.md §6) и кнопка; e2e `wide-fullscreen` и шаг 8 матрицы:
`fullscreenElement = #game`, игре Alt+Enter не идёт, раскладка по полноэкранному элементу (подмена размера → W 1422). ✅

**6. Захват.** `pointer-lock.ts` (юнит, 4 стороны прижима, дробь, Escape-синтез, дубль, blur), e2e: настоящий
`pointerLockElement`, относительные движения событиями, упор в W − 1 — прокрутка, Esc браузера — один Escape игре. Как ведёт
себя Escape — записано (design.md §7, differences.md). Пробел в тестах — V53-9 (см. кр. 11). ✅

**7. Игра не меняется.** `wide-sim`: партия при W 800/1066/1422 и со сменой W посреди провинции — те же команды и то же
состояние ядра без четырёх полей камеры; сохранение из широкой грузится в классике; grep-тест — ядро читает камеру только при
выходе. `git diff` этапа не трогает симуляцию (`core`, `economy`, `combat`, `magic`, `realm`, `ai`, `missions` — без правок). ✅

**8. Классический режим.** Прочитан `git diff` `play.html`/`main.ts`: новое CSS — под `body.web`, раскладка/кнопки/Alt+Enter —
под `app.modeId === 'web'` (кроме видимости кнопок — V53-6/27 только при мутации). Прогоны: общий `playwright.config.ts`
(все три проекта, 2 воркера, параллельно с полным check, load ≈ 17): 147 прошли, 14 упали — каждый перепрогнан по одному: все
14 зелёные (`feedback-50-t-game:53` — со второго перепрогона, `lab.spec.ts:27` — 10 мин под нагрузкой). `playwright.k50.config.ts`
3/3, `playwright.scroll52.config.ts` 2/2, `?classic` из `wide-layout` — зелёный. Не запускались: `c39`, `timing`,
`anim-timing`. Юнит классики — в полном check. ✅

**9. e2e на `/play.html`.** `E2E_PORT=5192 npx playwright test -c playwright.wide53.config.ts` — **16/16** (3,3 мин, load 6–8).
По коду `wide-matrix.spec.ts`: один сценарий на каждое из окон 1280×720, 1920×1080, 2560×1080 — размер кадра, меню и Realm по
центру (пиксели canvas), рамка и приказ в x > 800, кнопки полосы слева и справа, боковая панель, край W − 1, смена размера,
Alt+Enter туда-обратно, захват кнопкой. Снимки — хэши в `wide-province`/`wide-screens`. Замечание: под нагрузкой
`wide-matrix 2560×1080` однажды упал на мутанте, который на веб-режим не влияет, — спек может быть нестабилен под нагрузкой. ✅

**10. Время кадра.** `PERF_TAG=validator` (`out/perf-validator.json`), 03:38, рядом шли e2e этапа 54, load 4,6→7: 1920×1080,
кадр p95 по трём прогонам — ближний/стрелки 20,5 / 15,3 / 11,9 (медиана 15,3), ближний/край 16,4 / 14,1 / 16,3 (медиана
16,3), дальний 11,3–13,6. Второй замер `-g 1920` в 04:03 при load 2,4–3,4 (сводка — вне git, `/tmp/claude-1000/-home-vscode-workspace-theocracy-worktrees-53-wide-screen/b719c661-8c16-4738-8484-980ae9d7c4b5/scratchpad/ (временный каталог) perf-validator2.json`):
ближний/стрелки 13,4 / 13,1 / 13,3; ближний/край 12,6 / 13,8 / 14,4; дальний 10,3–13,3 — все 12 прогонов ≤ 14,4 мс; rAF p95
16,7–16,8 (кадры монитора не пропускаются). Сходится с `perf.md` (calm: 15,8 / 13,2). Порог выполняется при спокойной
машине; запас 1,5–3 мс, под нагрузкой 4 ядер — превышает. ✅

**12. check.** `ORACLE_LOCK_TIMEOUT=10800 …/lock sh -c "cd port && npm run check -- --maxWorkers=2"` (блокировка получена через
255 с, 01:17–03:38, load до 17): `tsc` 0 ошибок, **442 файла / 8149 тестов прошли**, 1 файл и 2 теста пропущены, 0 упавших,
выход 0; покрытие All files: строки 98,94 %, операторы 96,52 % (порог в конфиге выполнен — выход 0). Тест границ импортов — в
наборе, зелёный. ✅

**13. Документы.** `differences.md` (таблица отличий от оригинала по всем пунктам), `how-to-run.md` (человеку по шагам, тесты,
мутации, замер), `assumptions.md` (всё своё и непроверенное — с ❓). Числа веб-режима — в одном файле `web-mode.ts`
(`MODES.web.frame`, `WIDE_CHROME`, `LOCK`). ✅

## Что исправить (кр. 11)

1. Тест на `covered` посреди выезда: W ≥ 1066, панель выезжает (`slide.off` ∈ (0, 160)), щелчок по карте левее настоящей
   панели (x ∈ [640 + off, 640 + off + dx)) начинает рамку / даёт приказ; щелчок по самой панели — нет (V53-13).
2. Тест на потерю одного захвата в полном экране (режим byFs остаётся; щелчок по canvas просит захват и игре не идёт) — юнит
   `lockLost(s, 'lock', …)` при `byFs` (V53-9).
3. В `?classic` кнопки страницы скрыты (`#page-buttons` hidden) — проверка в e2e `wide-layout` «?classic…» (V53-6/27).
4. Ширина окна — `documentElement.clientWidth`, не `innerWidth` (V53-29): например, e2e с подменой `innerWidth` (или с
   принудительной полосой прокрутки) и проверкой, что кадр не шире `clientWidth`.

## Мусор после проверки

`git status`: изменены только `out/validation.md` и добавлен `out/perf-validator.json`. Временный зонд в `port/tests/` удалён;
vite на 5192 не оставлен.
