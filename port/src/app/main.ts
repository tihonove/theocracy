/// <reference types="vite/client" />
// Страница игры (play.html): файлы игры (тот же загрузчик, что у лаборатории) → AppSession → canvas 800×600 (этап 53, веб —
// W×600 на всю высоту окна, web-mode.ts frameFit).
// Только браузер (DOM, requestAnimationFrame): события мыши и клавиш → InputEvent, метка rAF → dt, кадр —
// одним putImageData, только если сменилась версия кадра (AppSession.frameVersion, этап 19) и пиксели. Логика — в session.ts/shell.ts (их проходят тесты в node), эту страницу — Playwright.

import { bootGameFiles, GAME_FILES_MODE } from '../lab/boot.ts';
import { idbStore } from '../platform/idb.ts';
import { memoryStore, type FileStore } from '../platform/store.ts';
import { canvasPoint, keyCodeOf, qualifierOf, type InputEvent } from '../input/index.ts';
import { frameToRgba, SAVE_SLOTS, SCREEN_H, SCREEN_W } from '../view/index.ts';
import { loadNormalize, provinceSummary, storedInStores, readSave, saveGame, withTitle, writeSave } from '../core/index.ts';
import { AppSession, slotPath } from './session.ts';
import { PLAY_MODULES, REGISTRY } from '../registry.ts';
import { pageSound } from './sound.ts';
import { MIX_RATE, type AudioCtx } from '../platform/webaudio.ts';
import { bootMusic } from './music-page.ts';
import { introHtml } from './intro.ts';
import { formatCdLine } from '../sound/index.ts';
import { centerShift, frameFit, isRealmFill, maxStepPx, modeOf, REALM_FILL, REALM_FILLS, realmFillOf, SCALE, SCALE_METHODS, SCROLL, wheelPx } from './web-mode.ts';
import { isScaleMethod, scaleMethodOf } from './scale.ts';
import { createPresenter, type Presenter } from './present.ts';
import { createPageKeys, pageKeyDown, pageKeysBlur, pageKeyUp } from './page-keys.ts';
import { createPointerLock, lockRelease, lockAcquired, lockArea, lockBlur, lockDown, lockEscape, lockFsEntered, lockFsExitRequested, lockLost,
  lockMove, lockPoint, lockPoll, lockResize, lockToggle, lockUp } from './pointer-lock.ts';
import { bootVideoPage, playVideoLibrary } from './video-page.ts';
import { movieVolume } from './video-cues.ts';
import { bootCloud } from './cloud-page.ts';
import { downloadAllSaves, downloadFile, slotFile, slotOptionLabels } from './save-download.ts';
import { bootSaveAlert } from './save-alert.ts';
import { nativeDecor, ownDecor } from './launcher/decor.ts';
import { nativeSet, NATIVE_WINDOW } from './launcher/native.ts';
import { exitToLauncher, loadSlotOf, safeKv, trackLastSlot } from './launcher/route.ts';
import { LANG_KEY, langOf } from './launcher/i18n.ts';
import { bootFsIcon } from './fs-icon-page.ts';

const toB64 = (b: Uint8Array): string => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); }; // число: кусок для fromCharCode

const US_PER_MS = 1000; // число: мкс в мс (метка rAF — мс)
const MAX_DT_US = 250000; // число: предел dt кадра (вкладка в фоне не должна давать скачок; своё — assumptions.md этапа 6)

/** Тот же кадр (пиксели RGB565 по два в слове). */
function samePixels(a: Uint32Array, b: Uint32Array): boolean {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

async function main(): Promise<void> {
  ownDecor(); // этап 102: камень и рамки управления под кадром — как у лаунчера
  // этап 22: музыка — источник по настройке сборки (server: /music/; user: IndexedDB + блок «Музыка» — и рядом с экраном загрузки
  // файлов игры); нет — игра идёт, строка #music-note говорит об этом один раз; ?mute — без звука (журнал CD идёт)
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env ?? {};
  const musicP = bootMusic({ mode: GAME_FILES_MODE, base: env.BASE_URL ?? '/', block: document.getElementById('music')!,
    note: document.getElementById('music-note')!, mute: new URLSearchParams(location.search).has('mute') });
  // этап 58: «принеси свои» — вводный блок для чужого человека (что это, какие файлы, ссылка), пока файлы игры не готовы
  const intro = document.getElementById('intro');
  if (intro && GAME_FILES_MODE === 'user') { intro.innerHTML = introHtml(); intro.hidden = false; }
  // замечание 64: база сохранений открывается первой — «скачать все сохранения» работает и без файлов игры, и при ошибке загрузки
  let savesError: string | null = null;
  const rawSavesP: Promise<FileStore> = idbStore('theocracy-saves').catch(e => { savesError = e instanceof Error ? e.message : String(e); return memoryStore(); });
  document.getElementById('dl-all-btn')?.addEventListener('click', () => {
    const st = document.getElementById('dl-all-status')!;
    void rawSavesP.then(downloadAllSaves).then(n => { st.textContent = n ? `файлов: ${n}` : 'сохранений нет'; }, e => { st.textContent = `не вышло: ${e instanceof Error ? e.message : String(e)}`; });
  });
  // этап 59: образ диска на экране загрузки приносит и музыку — тогда блок «Музыка» и проигрыватель берут её сразу
  const files = await bootGameFiles(document.getElementById('boot')!, { onMusic: () => void musicP.then(m => m.reload()) });
  window.scrollTo(0, 0); // этап 102: после длинного экрана загрузки («продолжить» внизу) — к кадру, он первый на странице
  if (intro) intro.hidden = true;
  // сохранения порта — IndexedDB «theocracy-saves» (save/saveNN.tsg — байты saveGame ядра); нет IndexedDB — в памяти вкладки
  // (замечание 64: не открылась — сохранения в памяти вкладки, и игрок это видит — полоса поверх кадра ниже)
  const rawSaves = await rawSavesP;
  // этап 67: облачные сохранения — блок #cloud под кадром; запись слота в игре → отправка (если вошли); без входа — ни одного запроса
  const cloud = bootCloud(rawSaves, document.getElementById('cloud')!, env);
  // этап 102: слот, в который сохранили последним, — для «Продолжить» лаунчера (localStorage, route.ts)
  const saves = trackLastSlot(cloud.saves, safeKv());
  // набор модулей — из адреса страницы (?modules=economy=stub), как в лаборатории; без него — PLAY_MODULES (экономика оригинала)
  const modules = new URLSearchParams(location.search).get('modules') ?? PLAY_MODULES;
  // этап 21: звук — WebAudio 22050 Гц; контекст — после первого жеста пользователя (autoplay); ?mute — без звука
  const snd = pageSound(p => files.read(p), () => new AudioContext({ sampleRate: MIX_RATE }) as unknown as AudioCtx, REGISTRY);
  if (new URLSearchParams(location.search).has('mute')) snd.mixer.setMuted(true);
  const unlock = () => snd.mixer.unlock();
  for (const ev of ['mousedown', 'keydown', 'touchstart']) window.addEventListener(ev, unlock, { capture: true });
  const mus = await musicP;
  const videoLib = await playVideoLibrary(location.search); // этап 61: ролики (video-page.ts — точка подключения библиотеки)
  // этап 52: режим — ?classic / ?web, иначе VITE_PLAY_MODE сборки (e2e прежних этапов — classic), иначе веб (web-mode.ts)
  // замечание 67 (этап 102): Exit стартового меню → Yes — на лаунчер (после начатых записей)
  const exit = exitToLauncher(() => app.settled(), href => location.assign(href));
  const app: AppSession = await AppSession.open(files, modules, snd.registry, saves, mus.player, { mode: modeOf(location.search, env.VITE_PLAY_MODE), paceClock: () => performance.now(), exit }); // этап 75: сутки Realm по границам (realm-pace.ts)
  cloud.attach(() => app.refreshSlots()); // этап 67: первая сверка — при открытии страницы; скачанный слот — в окно Load
  const canvas = document.getElementById('screen') as HTMLCanvasElement;
  // этап 69: F8 в провинции — снимок кадра (у оригинала ScreenShot() пишет scr%04d.bmp рядом с игрой; в браузере — PNG холста
  // на скачивание; холст — кадровый буфер, в веб-режиме — широкий кадр)
  app.onScreenshot = name => canvas.toBlob(b => {
    if (!b) return;
    const a = document.createElement('a'), url = URL.createObjectURL(b);
    a.href = url; a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000); // число: мс — ссылка живёт, пока браузер забирает файл
  }, 'image/png');
  const ctx = canvas.getContext('2d')!;
  let img = ctx.createImageData(SCREEN_W, SCREEN_H);
  const state = document.getElementById('state')!;
  state.dataset.mode = app.modeId; // этап 52: classic / web (e2e)
  // этап 53: веб — кадр W×600 на всю высоту окна (frameFit); классический — страница как до этапа (CSS без класса web)
  document.body.classList.add(app.modeId);
  const game = document.getElementById('game')!;
  // замечание 64: ошибки записи сохранения и настроек, отказ хранилища, необработанные ошибки страницы — полоса поверх кадра
  // этап 53, кусок 4: захват курсора (pointer-lock.ts — логика; здесь только события браузера)
  const lk = createPointerLock();
  // захват курсора при показе снимается своей просьбой: мышь — к кнопкам полосы, Escape игре не синтезируется
  const alert = bootSaveAlert(game, { currentSave: () => app.currentSave(), allSaves: () => downloadAllSaves(rawSaves),
    releasePointer: () => { if (lockRelease(lk) === 'exit') document.exitPointerLock(); } });
  app.onStepError = e => alert.show({ kind: e.kind === 'save' || e.kind === 'settings' ? e.kind : 'page', message: e.message, quota: e.quota, slot: e.slot, name: e.name, encode: e.encode });
  if (savesError !== null) alert.show({ kind: 'storage', message: savesError });
  // отказы, которые не ошибка игры: звук/видео без жеста (NotAllowedError), прерванное воспроизведение и загрузка (AbortError)
  const benign = (r: unknown) => r instanceof DOMException && (r.name === 'NotAllowedError' || r.name === 'AbortError');
  window.addEventListener('unhandledrejection', e => { if (!benign(e.reason)) alert.show({ kind: 'page', message: e.reason instanceof Error ? e.reason.message : String(e.reason) }); });
  window.addEventListener('error', e => alert.show({ kind: 'page', message: e.message }));
  let fit = frameFit(SCREEN_W, SCREEN_H, app.mode.frame);
  let relayout = false; // пересчёт — в ближайшем кадре rAF (resize, fullscreenchange сыплют события)
  // рисовать заново: размер canvas и ImageData сменились (буфер canvas при смене width очищается)
  let shown: Uint32Array | null = null, shownVersion = -1;
  // этап 61: ролики — слой <video> в обёртке кадра (она уходит в полный экран); нет роликов — null, страница как раньше
  const vid = await bootVideoPage(app, videoLib, { parent: game, mode: app.modeId, frameEl: canvas, volume: () => movieVolume(snd.mixer.stats().gain) });
  // этап 102: ?load=N (1…10) — «Продолжить» лаунчера: слот загружается сразу, как Load меню → слот; заставки старта не идут
  const loadSlot = loadSlotOf(location.search, SAVE_SLOTS);
  if (loadSlot !== null && await app.loadAtStart(loadSlot)) app.videos.queue.length = 0;
  // этап 55: веб — вывод кадра холстом #out (WebGL, способ масштабирования; present.ts); классика — #screen как был
  let pres: Presenter | null = null;
  const layout = () => {
    if (app.modeId === 'web') {
      // клиентская область без полосы прокрутки (подписи под кадром — ниже первого экрана); в полном экране — его элемент
      const fe = document.fullscreenElement;
      fit = fe ? frameFit(fe.clientWidth, fe.clientHeight, app.mode.frame) : frameFit(document.documentElement.clientWidth, window.innerHeight, app.mode.frame);
      canvas.style.width = `${fit.cssW}px`; canvas.style.height = `${fit.cssH}px`;
      const w0 = app.frameWidth();
      app.resize(fit.w);
      lockResize(lk, centerShift(app.frameWidth()) - centerShift(w0), app.frameWidth()); // курсор захвата — как сырая точка сессии
      if (canvas.width !== app.frameWidth()) {
        canvas.width = app.frameWidth(); canvas.height = SCREEN_H;
        img = ctx.createImageData(canvas.width, SCREEN_H);
        shown = null; shownVersion = -1;
      }
      pres?.place();
    } else {
      // этап 102: классика в полном экране (иконка в углу кадра) — тот же кадр 800×600 по центру, растянут на экран; без него — как был
      const fe = document.fullscreenElement === game;
      fit = fe ? frameFit(game.clientWidth, game.clientHeight, app.mode.frame) : frameFit(SCREEN_W, SCREEN_H, app.mode.frame);
      canvas.style.width = fe ? `${fit.cssW}px` : ''; canvas.style.height = fe ? `${fit.cssH}px` : '';
      canvas.style.imageRendering = fe && !Number.isInteger(fit.k) ? 'auto' : ''; // дробный масштаб — без разной ширины пикселей
    }
    fsIcon.place();
    state.dataset.frameW = String(app.frameWidth());
  };
  if (app.modeId === 'web') document.getElementById('files-slot')!.append(document.getElementById('boot')!); // полоса файлов игры — под кадром, в плите «Файлы игры» (этап 102)
  // замечание 66: камень и рамка — родные, из уже загруженных игрой картинок (без нового чтения файлов)
  if (app.res.has(NATIVE_WINDOW)) void nativeDecor(nativeSet(app.res.image(NATIVE_WINDOW).img));
  // этап 53, куски 3–4: кнопки «полный экран» и «захват курсора» — первой строкой под кадром (только веб; в полном экране их не
  // видно: выход — Alt+Enter или Esc браузера)
  const buttons = document.getElementById('page-buttons')!, fsBtn = document.getElementById('btn-fs')!, lockBtn = document.getElementById('btn-lock')!;
  const web = app.modeId === 'web';
  if (web) buttons.hidden = false;
  // этап 55: способ — ?scale= (не сохраняется), иначе выбранный раньше (localStorage), иначе SCALE.method; список — в строке кнопок
  if (web) {
    const store = { get: () => { try { return localStorage.getItem(SCALE.storageKey); } catch { return null; } },
      set: (v: string) => { try { localStorage.setItem(SCALE.storageKey, v); } catch { /* хранилища нет — выбор до перезагрузки */ } } };
    const method = scaleMethodOf(location.search, store.get());
    pres = createPresenter(game, canvas, method, new URLSearchParams(location.search).has(SCALE.softParam));
    const sel = document.createElement('select');
    sel.id = 'sel-scale';
    for (const m of SCALE_METHODS) sel.add(new Option(SCALE.labels[m], m, false, m === method));
    sel.addEventListener('change', () => {
      if (!isScaleMethod(sel.value)) return;
      pres!.setMethod(sel.value); store.set(sel.value);
      sel.blur(); // клавиши — игре, не списку
    });
    buttons.append(' ', sel);
    // этап 57: вид Realm — ?realmfill= (не сохраняется), иначе выбранный раньше (localStorage), иначе широкий; список рядом
    const fillStore = { get: () => { try { return localStorage.getItem(REALM_FILL.storageKey); } catch { return null; } },
      set: (v: string) => { try { localStorage.setItem(REALM_FILL.storageKey, v); } catch { /* хранилища нет — выбор до перезагрузки */ } } };
    app.realmFill = realmFillOf(location.search, fillStore.get());
    const fill = document.createElement('select');
    fill.id = 'sel-realmfill';
    for (const m of REALM_FILLS) fill.add(new Option(REALM_FILL.labels[m], m, false, m === app.realmFill));
    fill.addEventListener('change', () => {
      if (isRealmFill(fill.value)) { app.realmFill = fill.value; fillStore.set(fill.value); }
      fill.blur(); // клавиши — игре, не списку
    });
    buttons.append(' ', fill);
  }
  // подпись кнопки захвата — по режиму (play.html — «выкл»); режим меняют кнопка и выход из полного экрана
  const syncButtons = () => { lockBtn.textContent = `Захват курсора: ${lk.wanted ? 'вкл' : 'выкл'}`; };
  const msNow = () => performance.now();
  const requestLock = () => { canvas.requestPointerLock()?.catch(() => {}); }; // отказ (Chromium ~1 с после Esc) — ждём щелчка
  const exitLock = (r: 'exit' | null) => { if (r === 'exit') document.exitPointerLock(); };
  // полный экран — на обёртке кадра (#game); выход — тем же (своя просьба: без Escape игре). Вход включает захват — в том же
  // жесте и до requestFullscreen: тот расходует активацию пользователя, и захват из fullscreenchange браузер отклоняет (проверено
  // в Chromium). Полный экран не дали — режим захвата остаётся, как от кнопки.
  const toggleFs = () => {
    if (document.fullscreenElement) { lockFsExitRequested(lk); document.exitFullscreen().catch(() => {}); return; }
    if (lockFsEntered(lk)) requestLock();
    game.requestFullscreen().catch(() => {});
  };
  // этап 102, замечание 74: иконка в правом нижнем углу кадра — тот же переход; под захватом её нажимает курсор игры
  const fsIcon = bootFsIcon(game, canvas, { lang: langOf(safeKv().get(LANG_KEY), location.search, navigator.languages), mode: app.modeId, toggle: toggleFs, covered: () => vid?.player.covered ?? false });
  document.addEventListener('fullscreenchange', () => {
    relayout = true;
    fsIcon.sync();
    if (document.fullscreenElement) {
      // Keyboard Lock (Chromium): Esc — игре, не браузеру (выход — Alt+Enter или удержание Esc); нет — Esc снимает захват (синтез)
      (navigator as unknown as { keyboard?: { lock?(k: string[]): Promise<void> } }).keyboard?.lock?.(['Escape']).catch(() => {});
    } else exitLock(lockLost(lk, 'fs', msNow(), document.hasFocus()));
    syncButtons();
  });
  document.addEventListener('pointerlockchange', () => {
    if (document.pointerLockElement === canvas) lockAcquired(lk, app.rawPointer() ?? { x: app.frameWidth() >> 1, y: SCREEN_H >> 1 }); // число: середина кадра
    else if (lk.locked) lockLost(lk, 'lock', msNow(), document.hasFocus());
    fsIcon.hover(lk.locked ? lockPoint(lk) : null);
  });
  fsBtn.addEventListener('click', () => { fsBtn.blur(); toggleFs(); }); // blur: Enter/пробел — игре, не кнопке
  lockBtn.addEventListener('click', () => {
    lockBtn.blur();
    const r = lockToggle(lk);
    if (r === 'request') requestLock(); else exitLock(r);
    syncButtons();
  });
  layout();
  window.addEventListener('resize', () => { relayout = true; });
  (window as unknown as { theo: AppSession }).theo = app;
  // отладочный крючок для Playwright (tests/e2e/flow.spec.ts): только чтение — байты saveGame текущей партии и слотов
  (window as unknown as { __theo: unknown }).__theo = {
    screen: () => app.shell.screen,
    // этап 52: числа плавной прокрутки (web-mode.ts) при текущей «скорости прокрутки» партии — для e2e (режим — #state data-mode)
    // этап 53: логический кадр — ширина W и масштаб на странице k
    frame: () => ({ w: app.frameWidth(), k: fit.k }),
    // этап 55: вывод — способ, путь (webgl / fallback / pixelated), буфер #out (физ. пикс.), dpr, место кадра; пиксели #out
    scale: () => pres?.info() ?? null,
    outPixels: () => { const px = pres?.read(); return px ? toB64(px) : null; },
    // этап 53, куски 3–4: полный экран (id элемента) и захват курсора (режим, захват, точка курсора игры)
    video: () => vid ? { now: app.videoNow(), t: vid.player.currentTime(), known: vid.known(), ...vid.player.info() } : null, // этап 61
    lock: () => ({ fullscreen: document.fullscreenElement?.id ?? null, locked: document.pointerLockElement === canvas, wanted: lk.wanted,
      byFs: lk.byFs, held: lk.locked, point: lockPoint(lk), pointer: { ...app.shell.pointer } }),
    scroll: () => { const S = app.game?.state.save.game.settings51 ?? SCROLL.refSpeed; return { S, maxStep: maxStepPx(S), arrows: SCROLL.arrowsPxPerSec, edge: SCROLL.edgePxPerSec }; },
    shell: () => JSON.parse(JSON.stringify(app.shell)) as unknown,
    save: (title?: string) => app.game ? toB64(saveGame(title === undefined ? app.game.state : { ...app.game.state, save: withTitle(app.game.state.save, title) })) : null,
    // то же с обратным переворотом членов отрядов (Д-1: загрузка их переворачивает; loadNormalize — инволюция)
    saveUnloaded: () => app.game ? toB64(writeSave(loadNormalize(readSave(saveGame(app.game.state))))) : null,
    slot: async (i: number) => { const b = await app.saves.get(slotPath(i)); return b ? toB64(b) : null; },
    settled: () => app.settled(),
    // этап 67: облако — состояние синхронизации (без токена) и ожидание начатых операций
    cloud: () => cloud.sync.status(),
    cloudIdle: () => cloud.sync.idle(),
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

  // этап 77, критерий 4: «скачать сохранение» — байты выбранного слота файлом saveNN.tsg (save-download.ts); подписи слотов
  // перечитываются при открытии списка (слот мог записаться из игры или облака)
  const dlSlot = document.getElementById('dl-slot') as HTMLSelectElement, dlStatus = document.getElementById('dl-status')!;
  const dlLabels = async () => {
    const labels = await slotOptionLabels(app.saves), keep = dlSlot.value;
    dlSlot.replaceChildren(...labels.map((l, i) => new Option(l, String(i))));
    if (keep !== '') dlSlot.value = keep;
  };
  void dlLabels();
  dlSlot.addEventListener('focus', () => { void dlLabels(); });
  dlSlot.addEventListener('pointerdown', () => { void dlLabels(); });
  document.getElementById('dl-btn')!.addEventListener('click', async ev => {
    (ev.currentTarget as HTMLElement).blur(); // клавиши — игре, не кнопке
    const i = Number(dlSlot.value), f = await slotFile(app.saves, i);
    if (!f) { dlStatus.textContent = `слот ${i + 1} пуст`; dlStatus.className = 'err'; return; }
    downloadFile(f.name, f.bytes);
    dlStatus.textContent = `слот ${i + 1} → ${f.name} (${f.bytes.length} байт)`; dlStatus.className = '';
  });

  const at = (e: MouseEvent) => canvasPoint(e.clientX, e.clientY, canvas.getBoundingClientRect(), app.frameWidth(), SCREEN_H);
  const send = (e: InputEvent) => app.input(e);
  // движение — по всему окну: точка прижата к краю экрана игры, так курсор «упирается в край» и провинция прокручивается
  // (в оригинале — край экрана X; assumptions.md, кусок Г)
  // этап 53: под захватом — точка курсора игры (относительные движения, pointer-lock.ts); щелчок, вернувший захват, игре не идёт
  window.addEventListener('mousemove', e => {
    const p = lk.locked ? lockMove(lk, e.movementX, e.movementY, fit.k, lockArea(app.frameWidth(), app.pointerFullWidth(), fsIcon.corner())) : at(e);
    if (lk.locked) fsIcon.hover(p);
    send({ kind: 'move', ...p });
  });
  canvas.addEventListener('mousedown', e => {
    e.preventDefault();
    if (lk.locked && fsIcon.down(e.button, lockPoint(lk))) return; // этап 102: щелчок по иконке полного экрана
    if (vid?.mouseDown(e.button)) return; // этап 61: щелчок во время ролика игре не идёт
    const m = lockDown(lk, e.button);
    if (m === 'relock') { requestLock(); return; }
    send({ kind: 'down', ...(m === 'virtual' ? lockPoint(lk) : at(e)), button: e.button, qualifier: qualifierOf(e), lctrl: shiftSide.ControlLeft && e.ctrlKey, lshift: shiftSide.ShiftLeft && e.shiftKey });
  });
  window.addEventListener('mouseup', e => {
    if (fsIcon.up(e.button, lk.locked ? lockPoint(lk) : null)) return;
    if (vid?.mouseUp(e.button)) return;
    const m = lockUp(lk, e.button);
    if (m !== 'swallow') send({ kind: 'up', ...(m === 'virtual' ? lockPoint(lk) : at(e)), button: e.button, qualifier: qualifierOf(e) });
  });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  // этап 78 (веб-режим): колесо над списками Province Info — прокрутка списка (web-mode.ts WHEEL); забранное — не прокручивает страницу
  let wheelAcc = 0;
  canvas.addEventListener('wheel', e => {
    const w = wheelPx(wheelAcc, e.deltaY, e.deltaMode);
    wheelAcc = w.acc;
    const p = lk.locked ? lockPoint(lk) : at(e);
    if (app.wheel(p.x, p.y, w.px)) e.preventDefault();
  }, { passive: false });
  const shiftSide = { ShiftLeft: false, ShiftRight: false, ControlLeft: false }; // матрица клавиш cIntuition +0x73 / +0x74 — левый / правый Shift; +0x75 — левый Ctrl (этап 69)
  const pk = createPageKeys(); // этап 53: клавиши страницы (Alt+Enter — полный экран; page-keys.ts)
  window.addEventListener('blur', () => { shiftSide.ShiftLeft = shiftSide.ShiftRight = shiftSide.ControlLeft = false; pageKeysBlur(pk); lockBlur(lk); });
  window.addEventListener('keydown', e => {
    if (web) {
      const c = pageKeyDown(pk, e);
      if (c) { e.preventDefault(); if (c === 'fullscreen') toggleFs(); return; } // игре не идёт
    }
    if (e.key === 'Escape') lockEscape(lk, msNow()); // настоящий Escape (идёт игре ниже): потеря захвата рядом — без синтеза
    if (vid?.keyDown(e)) { e.preventDefault(); return; } // этап 61: нажатие во время ролика игре не идёт
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'ControlLeft') shiftSide[e.code] = true;
    const code = keyCodeOf(e.key, e.code);
    if (!code) return;
    e.preventDefault();
    send({ kind: 'key', code, qualifier: qualifierOf(e), ...(shiftSide.ShiftRight && !shiftSide.ShiftLeft ? { rshift: true } : {}) });
  });
  window.addEventListener('keyup', e => {
    if (pageKeyUp(pk, e)) return; // отпускание забранного страницей нажатия
    if (vid?.keyUp(e, msNow())) { e.preventDefault(); return; } // этап 61: отпускание Escape — пропуск ролика
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'ControlLeft') shiftSide[e.code] = false;
    const code = keyCodeOf(e.key, e.code);
    if (code) send({ kind: 'keyup', code });
  });

  const ESC = keyCodeOf('Escape', 'Escape');
  // время такта — метка rAF (момент кадра монитора), не performance.now() в начале вызова: иначе дрожание вызова (до ±8 мс)
  // перебрасывает кадр провинции на соседний кадр монитора (этап 18, out/port-timing.md)
  let last: number | null = null;
  // рисуем, только если версия кадра сменилась (этап 19: render — весь экран, 9 мс; без изменений он дал бы те же пиксели);
  // вторая линия — кадр с теми же пикселями (версия растёт и от ввода, не меняющего картинку) не переводим в RGBA и не
  // отдаём putImageData (этап 18)
  const loop = (ts: number) => {
    if (relayout) { relayout = false; layout(); }
    vid?.frame(); // этап 61: очередь роликов → проигрыватель
    if (lockPoll(lk, msNow()) && !vid?.synthEscape(msNow())) { send({ kind: 'key', code: ESC, qualifier: 0 }); send({ kind: 'keyup', code: ESC }); } // Esc, снявший захват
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
        pres?.frame(img);
        if (!shown) shown = new Uint32Array(px.length);
        shown.set(px);
      }
    }
    const s = app.shell;
    state.textContent = `экран: ${s.screen}${s.province !== null ? `, провинция ${s.province}` : ''}`;
    state.dataset.screen = s.screen;
    cloud.screen(s.screen); // этап 67: окно Load — сверка с облаком
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

main().catch(e => {
  document.getElementById('boot')!.insertAdjacentHTML('beforeend', `<p id="error" class="err">${String(e instanceof Error ? e.message : e)}</p>`);
  console.error(e);
});
