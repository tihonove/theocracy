// Этап 61: лаборатория «ролик» (video-lab.html; только дев-сервер) — проигрыватель роликов отдельно от игры: выбор ролика,
// источник (библиотека страницы — как у /play.html, синтетика тестов, свой файл WebM), режим классический / веб, очередь
// стартовых роликов, пропуск отпусканием Escape, полный экран. Адрес задаёт всё: ?name=logo&src=fixture&mode=web&autoplay.
// Состояние для Playwright — window.__videoLab.
import { memoryVideoLibrary, noVideos, type VideoLibrary } from '../platform/video/library.ts';
import { VideoPlayer, type VideoOutcome } from './video-player.ts';
import { movieVolume, PROPHECY_VIDEOS, skipKey, START_VIDEOS } from './video-cues.ts';
import { playVideoLibrary } from './video-page.ts';

const NAMES: readonly string[] = PROPHECY_VIDEOS;
const FIXTURE = (name: string) => `/tests/e2e/fixtures/video61/${name === 'ubi_logo' ? 'clip480' : 'clip608'}.webm`; // синтетика: 480×360 и 608×300, как у роликов (research.md §3.1)
const LAB_GAIN = 0.5; // число: мастер микшера лаборатории — Soundfx 256 · ½ ConvertSW (webaudio.ts), своего микшера у страницы нет

const qs = new URLSearchParams(location.search);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const sel = $<HTMLSelectElement>('name'), src = $<HTMLSelectElement>('src'), mode = $<HTMLSelectElement>('mode');
const file = $<HTMLInputElement>('file'), info = $('info'), game = $('game'), canvas = $<HTMLCanvasElement>('screen');
for (const n of NAMES) sel.add(new Option(n, n));
sel.value = qs.get('name') ?? 'logo';
src.value = qs.get('src') ?? 'fixture';
mode.value = qs.get('mode') === 'web' ? 'web' : 'classic';

// кадр «игры» под слоем — сетка 800×600: видно, где слой и где ролик
const g = canvas.getContext('2d')!;
g.fillStyle = '#234'; g.fillRect(0, 0, 800, 600); // число: кадр 800×600
g.strokeStyle = '#456';
for (let x = 0; x <= 800; x += 50) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 600); g.stroke(); } // число: шаг сетки 50, кадр 800×600
for (let y = 0; y <= 600; y += 50) { g.beginPath(); g.moveTo(0, y); g.lineTo(800, y); g.stroke(); } // число: то же
g.fillStyle = '#e8b04a'; g.font = '20px monospace'; g.fillText('кадр игры 800×600', 290, 300); // число: размер шрифта и место подписи

let picked: Blob | null = null;
file.onchange = () => { picked = file.files?.[0] ?? null; };
src.onchange = () => { file.hidden = src.value !== 'file'; if (src.value === 'file') file.click(); };
file.hidden = src.value !== 'file';

async function library(): Promise<VideoLibrary> {
  if (src.value === 'file') return picked ? memoryVideoLibrary(Object.fromEntries(NAMES.map(n => [n, picked!]))) : noVideos;
  if (src.value === 'lib') return playVideoLibrary(location.search);
  return { get: async name => { const r = await fetch(FIXTURE(name)); return r.ok ? r.blob() : undefined; } };
}

const state = { outcomes: [] as { name: string; outcome: VideoOutcome }[], player: null as VideoPlayer | null };
(window as unknown as { __videoLab: unknown }).__videoLab = {
  info: () => state.player ? { ...state.player.info(), t: state.player.currentTime(), outcomes: state.outcomes } : { outcomes: state.outcomes },
};

async function run(names: readonly string[]): Promise<void> {
  if (state.player?.active) return;
  const p = new VideoPlayer(await library(), { parent: game, mode: mode.value === 'web' ? 'web' : 'classic', frameEl: canvas, volume: () => movieVolume(LAB_GAIN) });
  state.player = p;
  for (const n of names) state.outcomes.push({ name: n, outcome: await p.play(n) });
  p.release(); // этап 62: занавес между роликами очереди держится, снимается после последнего
}
$('play').onclick = e => { (e.target as HTMLElement).blur(); void run([sel.value]); };
$('queue').onclick = e => { (e.target as HTMLElement).blur(); void run(START_VIDEOS); };
$('fs').onclick = () => { void (document.fullscreenElement ? document.exitFullscreen() : game.requestFullscreen()).catch(() => {}); };
window.addEventListener('keyup', e => { if (skipKey(e)) state.player?.skip(); });
const show = () => { info.textContent = JSON.stringify((window as unknown as { __videoLab: { info(): unknown } }).__videoLab.info(), null, 1); state.player?.frame(); requestAnimationFrame(show); };
requestAnimationFrame(show);
if (qs.has('autoplay')) void run(qs.get('queue') === 'start' ? START_VIDEOS : [sel.value]);
