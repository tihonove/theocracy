/// <reference types="vite/client" />
// Страница игры (play.html): файлы игры (тот же загрузчик, что у лаборатории) → AppSession → canvas 800×600.
// Только браузер (DOM, requestAnimationFrame): события мыши и клавиш → InputEvent, метка rAF → dt, кадр —
// одним putImageData, только если сменилась версия кадра (AppSession.frameVersion, этап 19) и пиксели. Логика — в session.ts/shell.ts (их проходят тесты в node), эту страницу — Playwright.

import { bootGameFiles, GAME_FILES_MODE } from '../lab/boot.ts';
import { idbStore } from '../platform/idb.ts';
import { memoryStore } from '../platform/store.ts';
import { canvasPoint, keyCodeOf, qualifierOf, type InputEvent } from '../input/index.ts';
import { frameToRgba, SAVE_SLOTS, SCREEN_H, SCREEN_W } from '../view/index.ts';
import { loadNormalize, parseModuleSpec, provinceSummary, storedInStores, readSave, saveGame, withTitle, writeSave } from '../core/index.ts';
import { AppSession, slotPath } from './session.ts';
import { PLAY_MODULES, REGISTRY } from '../registry.ts';
import { pageSound } from './sound.ts';
import { MIX_RATE, type AudioCtx } from '../platform/webaudio.ts';
import { bootMusic } from './music-page.ts';
import { formatCdLine } from '../sound/index.ts';

const toB64 = (b: Uint8Array): string => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); }; // число: кусок для fromCharCode

const US_PER_MS = 1000; // число: мкс в мс (метка rAF — мс)
const MAX_DT_US = 250000; // число: предел dt кадра (вкладка в фоне не должна давать скачок; своё — assumptions.md этапа 6)

/** Тот же кадр (пиксели RGB565 по два в слове). */
function samePixels(a: Uint32Array, b: Uint32Array): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

async function main(): Promise<void> {
  // этап 22: музыка — источник по настройке сборки (server: /music/; user: IndexedDB + блок «Музыка» — и рядом с экраном загрузки
  // файлов игры); нет — игра идёт, строка #music-note говорит об этом один раз; ?mute — без звука (журнал CD идёт)
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const musicP = bootMusic({ mode: GAME_FILES_MODE, base: env.BASE_URL ?? '/', block: document.getElementById('music')!,
    note: document.getElementById('music-note')!, mute: new URLSearchParams(location.search).has('mute') });
  const files = await bootGameFiles(document.getElementById('boot')!);
  // сохранения порта — IndexedDB «theocracy-saves» (save/saveNN.tsg — байты saveGame ядра); нет IndexedDB — в памяти вкладки
  const saves = await idbStore('theocracy-saves').catch(() => memoryStore());
  // набор модулей — из адреса страницы (?modules=economy=stub), как в лаборатории; без него — PLAY_MODULES (экономика оригинала)
  const modules = new URLSearchParams(location.search).get('modules') ?? PLAY_MODULES;
  // этап 21: звук — WebAudio 22050 Гц; контекст — после первого жеста пользователя (autoplay); ?mute — без звука
  const snd = pageSound(p => files.read(p), () => new AudioContext({ sampleRate: MIX_RATE }) as unknown as AudioCtx, REGISTRY);
  if (new URLSearchParams(location.search).has('mute')) snd.mixer.setMuted(true);
  const unlock = () => snd.mixer.unlock();
  for (const ev of ['mousedown', 'keydown', 'touchstart']) window.addEventListener(ev, unlock, { capture: true });
  const mus = await musicP;
  const app = await AppSession.open(files, modules, snd.registry, saves, mus.player);
  const canvas = document.getElementById('screen') as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(SCREEN_W, SCREEN_H);
  const state = document.getElementById('state')!;
  (window as unknown as { theo: AppSession }).theo = app;
  // этап 43: переключатель ИИ новой партии под экраном (вне canvas) и ?ai=own; не трогали — ИИ набора модулей страницы
  const aiSel = document.getElementById('ai-select') as HTMLSelectElement;
  const aiImpls = Object.keys(REGISTRY.ai ?? {});
  const aiParam = new URLSearchParams(location.search).get('ai');
  const pageAi = parseModuleSpec(modules).ai ?? 'stub';
  if (![...aiSel.options].some(o => o.value === pageAi)) aiSel.insertAdjacentHTML('beforeend', `<option value="${pageAi}">${pageAi} (набор страницы)</option>`);
  aiSel.value = pageAi;
  if (aiParam !== null) {
    if (aiImpls.includes(aiParam)) { app.aiForNewGame = aiParam; aiSel.value = aiParam; }
    else console.warn(`?ai=${aiParam}: нет такой реализации ИИ (есть: ${aiImpls.join(', ')})`);
  }
  aiSel.addEventListener('change', () => { app.aiForNewGame = aiSel.value; aiSel.blur(); }); // клавиши — игре
  // отладочный крючок для Playwright (tests/e2e/flow.spec.ts): только чтение — байты saveGame текущей партии и слотов
  (window as unknown as { __theo: unknown }).__theo = {
    screen: () => app.shell.screen,
    shell: () => JSON.parse(JSON.stringify(app.shell)) as unknown,
    save: (title?: string) => app.game ? toB64(saveGame(title === undefined ? app.game.state : { ...app.game.state, save: withTitle(app.game.state.save, title) })) : null,
    // то же с обратным переворотом членов отрядов (Д-1: загрузка их переворачивает; loadNormalize — инволюция)
    saveUnloaded: () => app.game ? toB64(writeSave(loadNormalize(readSave(saveGame(app.game.state))))) : null,
    slot: async (i: number) => { const b = await app.saves.get(slotPath(i)); return b ? toB64(b) : null; },
    settled: () => app.settled(),
    log: () => app.log.map(x => x.type),
    // этап 7: модули партии и числа провинции (дата, склад, люди) — для e2e «дни идут, еда убывает»
    modules: () => app.game ? Object.fromEntries(Object.entries(app.game.runner.modules).map(([k, v]) => [k, (v as { impl?: string }).impl ?? ''])) : null,
    province: (i: number) => app.game ? provinceSummary(app.game.state.save.game.realm.provinces.items[i], i) : null,
    // «Stored» Province Info — то, что рисует панель (только готовые склады, info-windows.ts; этап 16, В2 — запись этапа 15)
    stored: (i: number) => app.game ? storedInStores(app.game.state.save.game.realm.provinces.items[i]) : null,
    day: () => app.game?.state.save.game.realm.day ?? null,
    // этап 21: звук — журнал звуков (вид журнала эталона) и состояние микшера
    soundLog: () => app.sound?.logText() ?? [],
    audio: () => ({ unlocked: snd.mixer.unlocked, ...snd.mixer.stats() }), // этап 21: контекст, мастер, голоса (Playwright)
    // этап 22: музыка — журнал CD порта (вид журнала эталона) и состояние: режим cCDPlayer, CD Tracks, громкость, проигрыватель
    musicLog: () => app.music.log.map(formatCdLine),
    music: () => ({ mode: app.music.state.mode, on: app.music.state.on, rnd: app.music.state.rng.count, volume: app.musicVolume,
      actual: app.music.player.actualTrack(), player: mus.web.state(), notice: mus.notice.said, tracks: mus.opened.source.tracks() }),
  };

  // этап 30: мостик «свой .tsg в слот» (сохранение лаборатории, эталона) — затем Load главного меню (AppSession.importSave)
  const openSlot = document.getElementById('open-slot') as HTMLSelectElement, openStatus = document.getElementById('open-status')!;
  for (let i = 0; i < SAVE_SLOTS; i++) openSlot.insertAdjacentHTML('beforeend', `<option value="${i}">${i + 1}</option>`);
  document.getElementById('open-tsg')!.addEventListener('change', async ev => {
    const inp = ev.target as HTMLInputElement, f = inp.files?.[0];
    if (!f) return;
    try {
      const i = await app.importSave(new Uint8Array(await f.arrayBuffer()), openSlot.value === '' ? undefined : Number(openSlot.value));
      openStatus.textContent = `${f.name} → слот ${i + 1}`;
      openStatus.className = '';
    } catch (e) {
      openStatus.textContent = `${f.name}: ${e instanceof Error ? e.message : String(e)}`;
      openStatus.className = 'err';
    }
    inp.value = '';
    inp.blur(); // клавиши (Space — титры) — игре, не полю файла (mousedown по canvas фокус не забирает)
  });

  const at = (e: MouseEvent) => canvasPoint(e.clientX, e.clientY, canvas.getBoundingClientRect(), SCREEN_W, SCREEN_H);
  const send = (e: InputEvent) => app.input(e);
  // движение — по всему окну: точка прижата к краю экрана игры, так курсор «упирается в край» и провинция прокручивается
  // (в оригинале — край экрана X; assumptions.md, кусок Г)
  window.addEventListener('mousemove', e => send({ kind: 'move', ...at(e) }));
  canvas.addEventListener('mousedown', e => { e.preventDefault(); send({ kind: 'down', ...at(e), button: e.button, qualifier: qualifierOf(e) }); });
  window.addEventListener('mouseup', e => send({ kind: 'up', ...at(e), button: e.button, qualifier: qualifierOf(e) }));
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  const shiftSide = { ShiftLeft: false, ShiftRight: false }; // матрица клавиш cIntuition +0x73 / +0x74 — левый / правый Shift
  window.addEventListener('blur', () => { shiftSide.ShiftLeft = shiftSide.ShiftRight = false; });
  window.addEventListener('keydown', e => {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') shiftSide[e.code] = true;
    const code = keyCodeOf(e.key, e.code);
    if (!code) return;
    e.preventDefault();
    send({ kind: 'key', code, qualifier: qualifierOf(e), ...(shiftSide.ShiftRight && !shiftSide.ShiftLeft ? { rshift: true } : {}) });
  });
  window.addEventListener('keyup', e => {
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') shiftSide[e.code] = false;
    const code = keyCodeOf(e.key, e.code);
    if (code) send({ kind: 'keyup', code });
  });

  // время такта — метка rAF (момент кадра монитора), не performance.now() в начале вызова: иначе дрожание вызова (до ±8 мс)
  // перебрасывает кадр провинции на соседний кадр монитора (этап 18, out/port-timing.md)
  let last: number | null = null;
  // рисуем, только если версия кадра сменилась (этап 19: render — весь экран, 9 мс; без изменений он дал бы те же пиксели);
  // вторая линия — кадр с теми же пикселями (версия растёт и от ввода, не меняющего картинку) не переводим в RGBA и не
  // отдаём putImageData (этап 18)
  let shown: Uint32Array | null = null, shownVersion = -1;
  const loop = (ts: number) => {
    const now = Math.round(ts * US_PER_MS);
    app.tick(last === null ? 0 : Math.min(MAX_DT_US, Math.max(0, now - last)));
    last = now;
    const v = app.frameVersion();
    if (v !== shownVersion) {
      shownVersion = v;
      const f = app.render(), px = new Uint32Array(f.px.buffer, f.px.byteOffset, f.px.length >> 1);
      if (!shown || !samePixels(px, shown)) {
        frameToRgba(f, img.data);
        ctx.putImageData(img, 0, 0);
        if (!shown) shown = new Uint32Array(px.length);
        shown.set(px);
      }
    }
    const s = app.shell;
    state.textContent = `экран: ${s.screen}${s.province !== null ? `, провинция ${s.province}` : ''}`;
    state.dataset.screen = s.screen;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

main().catch(e => {
  document.getElementById('boot')!.insertAdjacentHTML('beforeend', `<p id="error" class="err">${String(e instanceof Error ? e.message : e)}</p>`);
  console.error(e);
});
