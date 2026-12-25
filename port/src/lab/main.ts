/// <reference types="vite/client" />
// Лаборатория порта: файлы игры (boot.ts) → каталог состояний → главная «вид × состояние» или вид по адресу.
// Адрес задаёт всё (address.ts); шаги — фиксированной длины, настенные часы в симуляцию не попадают.
// Обычный HTML/DOM, не интерфейс игры.

import { saveGame } from '../core/index.ts';
import { formatAddress, parseAddress, SPEEDS, type LabAddress } from './address.ts';
import { bootGameFiles } from './boot.ts';
import { buildCatalog, ORIGIN_TITLE, type CatalogEntry, type OracleDesc, type StateSource } from './catalog.ts';
import { openSession, type Session } from './session.ts';
import { findView, VIEWS } from './views.ts';
import { fetchWorkFile, fetchWorkIndex, type WorkStatus } from './work-url.ts';

const out = document.getElementById('out')!;
const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Описания состояний эталона (в git; сами .tsg раздаёт дев-сервер из work/). */
const ORACLE: OracleDesc[] = Object.values(import.meta.glob<OracleDesc>('../../states/oracle/*.json', { eager: true, import: 'default' }));
/** Бои эталона с покадровой записью (этап 26; start.tsg и срез раздаёт дев-сервер из work/). */
const BATTLES: OracleDesc[] = Object.values(import.meta.glob<OracleDesc>('../../states/battles/*.json', { eager: true, import: 'default' }));

// ---------------------------------------------------------------- сохранения человека (sessionStorage вкладки)

const HUMAN_KEY = 'lab.human.';
function humanNames(): string[] {
  try { return Object.keys(sessionStorage).filter(k => k.startsWith(HUMAN_KEY)).map(k => k.slice(HUMAN_KEY.length)).sort(); } catch { return []; }
}
function humanBytes(name: string): Uint8Array | null {
  try {
    const t = sessionStorage.getItem(HUMAN_KEY + name);
    if (t === null) return null;
    const bin = atob(t), b = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) b[i] = bin.charCodeAt(i);
    return b;
  } catch { return null; }
}
function putHuman(name: string, b: Uint8Array): void {
  let bin = '';
  const CHUNK = 0x8000; // число: кусок для String.fromCharCode (предел аргументов)
  for (let i = 0; i < b.length; i += CHUNK) bin += String.fromCharCode(...b.subarray(i, i + CHUNK));
  sessionStorage.setItem(HUMAN_KEY + name, btoa(bin));
}

// ---------------------------------------------------------------- главная: «вид × состояние»

function availability(e: CatalogEntry, idx: Record<string, WorkStatus>): { ok: boolean; text: string } {
  if (e.origin !== 'oracle') return { ok: true, text: 'есть' };
  const f = e.work?.[e.variants[0]];
  const st = f ? idx[f.file] : undefined;
  if (st === 'ok') return { ok: true, text: 'есть' };
  const why = st === 'sha256' ? 'sha256 не совпал' : st === 'missing' ? 'нет файла' : 'нет файла (сохранения эталона раздаёт только дев-сервер)';
  return { ok: false, text: `${why}, пересоздать: ${e.recreate ?? '?'}` };
}

function listPage(cat: CatalogEntry[], idx: Record<string, WorkStatus>): void {
  const rows = cat.map(e => {
    const av = availability(e, idx);
    const links = VIEWS.map(v => `<td><a class="cell" data-view="${v.id}" data-state="${esc(e.id)}" href="${esc(formatAddress({ view: v.id, state: e.id }))}">${esc(v.title)}</a></td>`).join('');
    const variants = e.variants.length > 1 ? ` <small>варианты: ${e.variants.map(v => `<a href="${esc(formatAddress({ view: VIEWS[0].id, state: `${e.id}@${v}` }))}">${esc(v)}</a>`).join(' ')}</small>` : '';
    return `<tr class="${av.ok ? '' : 'missing'}"><td style="text-align:left"><b>${esc(e.id)}</b>${variants}</td><td>${esc(ORIGIN_TITLE[e.origin])}</td>` +
      `<td style="text-align:left">${esc(e.description)}</td><td class="${av.ok ? 'ok' : 'err'}" style="text-align:left">${esc(av.text)}</td>${links}</tr>`;
  }).join('');
  out.innerHTML = `<h2>вид × состояние</h2>
<p>Состояний в каталоге: <b id="count">${cat.length}</b>. Адрес вида задаёт всё: <code>?view=table&amp;state=init&amp;t=24&amp;modules=economy=stub</code> — см. how-to-run.md.</p>
<table id="catalog"><tr><th>состояние</th><th>происхождение</th><th>описание</th><th>файл</th>${VIEWS.map(v => `<th>${esc(v.title)}</th>`).join('')}</tr>${rows}</table>
<p><label>открыть свой .tsg: <input type="file" id="open-tsg" accept=".tsg,.dat"></label></p>`;
  out.querySelector<HTMLInputElement>('#open-tsg')!.addEventListener('change', async ev => {
    const f = (ev.target as HTMLInputElement).files?.[0];
    if (!f) return;
    putHuman(f.name, new Uint8Array(await f.arrayBuffer()));
    location.search = formatAddress({ view: VIEWS[0].id, state: `human/${f.name}` });
  });
}

// ---------------------------------------------------------------- вид

function viewPage(cat: CatalogEntry[], src: StateSource, a: LabAddress): Promise<void> {
  const view = findView(a.view!);
  if (!view) throw new Error(`нет вида «${a.view}» (есть: ${VIEWS.map(v => v.id).join(', ')})`);
  out.innerHTML = `<p id="controls"><a href="?lab">← список</a> · <b>${esc(view.title)}</b> ·
 <button id="play"></button> <button id="step">шаг: 1 такт</button> <button id="step-day">шаг: сутки</button>
 скорость <select id="speed">${SPEEDS.map(s => `<option value="${s}">${s} такт/кадр</option>`).join('')}</select>
 <button id="save">сохранить .tsg</button> <span id="status">открываю…</span></p>
<p>адрес: <a id="address" href="#"></a></p><div id="view"></div>`;
  const $ = <T extends HTMLElement>(id: string) => out.querySelector<T>('#' + id)!;
  return openSession(cat, src, a, undefined, view.open?.bind(view)).then(s => {
    let addr: LabAddress = { ...a };
    let timer: ReturnType<typeof setInterval> | undefined;
    const sync = () => {
      addr = { ...addr, t: s.ticks, cmds: s.cmds };
      const q = formatAddress(addr);
      history.replaceState(null, '', q);
      $<HTMLAnchorElement>('address').href = q;
      $('address').textContent = q;
      $('play').textContent = timer ? '⏸ пауза' : '▶ пуск';
    };
    const draw = () => { view.render($('view'), s); sync(); };
    const status = (t: string) => { $('status').textContent = t; };
    const stop = () => { if (timer) clearInterval(timer); timer = undefined; addr.play = false; draw(); };
    const start = () => {
      addr.play = true;
      timer = setInterval(() => { for (let i = 0; i < addr.speed; i++) s.step(); draw(); }, Math.round(a.dt / 1000)); // число: мкс → мс
      draw();
    };
    $('play').addEventListener('click', () => { if (timer) stop(); else start(); });
    $('step').addEventListener('click', () => { s.step(); draw(); });
    $('view').addEventListener('lab:changed', () => sync()); // действие вида (команда — в адрес cmd=)
    $('step-day').addEventListener('click', () => {
      const n = s.stepDay();
      // осада (счётчик Realm +0x5c0 ≠ 0): время заперто до входа игрока, кнопка паузы не действует (cVOTime::vslot2, этап 28)
      const why = s.state.save.game.realm.unk5c0 !== 0 ? 'осада — провинция игрока атакована, время стоит до входа в неё' : 'время Realm заперто?';
      status(s.last.some(e => e.type === 'days') ? `сутки за ${n} тактов` : `суток нет за ${n} тактов (${why})`);
      draw();
    });
    const sp = $<HTMLSelectElement>('speed');
    if (!SPEEDS.includes(addr.speed as (typeof SPEEDS)[number])) sp.insertAdjacentHTML('beforeend', `<option value="${addr.speed}">${addr.speed} такт/кадр</option>`);
    sp.value = String(addr.speed);
    sp.addEventListener('change', () => { addr.speed = Number(sp.value); sync(); });
    $('save').addEventListener('click', () => {
      const blob = new Blob([saveGame(s.state) as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = `${s.entry.id.replace(/[^A-Za-z0-9_.-]+/g, '-')}-t${s.ticks}.tsg`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000); // число: мс до освобождения ссылки
    });
    status(`открыто: ${s.entry.id}, тактов ${s.ticks}`);
    draw();
    if (a.play) start();
  });
}

async function main(): Promise<void> {
  const files = await bootGameFiles(document.getElementById('boot')!, { allowPartial: true }); // этап 59: лаборатории хватает части файлов
  const a = parseAddress(location.search);
  const cat = buildCatalog(ORACLE, humanNames(), BATTLES);
  const src: StateSource = { files, work: f => fetchWorkFile(f), human: humanBytes };
  if (!a.view) { listPage(cat, await fetchWorkIndex()); return; }
  await viewPage(cat, src, a);
}

main().catch(e => {
  out.insertAdjacentHTML('beforeend', `<p id="error" class="err">${esc(String(e instanceof Error ? e.message : e))}</p>`);
  console.error(e);
});
