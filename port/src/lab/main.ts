// Лаборатория — заготовка: файлы игры (по настройке сборки, boot.ts) → init.dat → сводка состояния таблицей.
// Список «вид × состояние», адрес, пауза/шаг/скорость — следующим куском этапа 5.

import { paramsFromSelap, readSave, SELAP_PATH, summary, RESOURCE_NAMES } from '../core/index.ts';
import { bootGameFiles } from './boot.ts';

const out = document.getElementById('out')!;
const esc = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

async function main(): Promise<void> {
  const files = await bootGameFiles(document.getElementById('boot')!);
  const params = paramsFromSelap(await files.read(SELAP_PATH));
  const save = readSave(await files.read('data/campaign/init.dat'));
  const s = summary(save, 0);
  const rows = s.provinces.map(p => `<tr><td>${p.index}</td><td>${esc(p.map)}</td><td>${p.owner}</td>${p.stock.map(x => `<td>${x}</td>`).join('')}<td>${p.capacity}</td><td>${p.buildings}</td><td>${p.people}</td></tr>`);
  out.innerHTML = `<p id="summary">файлов: ${files.list().length}; параметров: ${Object.keys(params).length}; дата <b id="date">${s.date}</b>; казна ${s.treasury}; мана ${s.mana.join('/')}</p>
<table><tr><th>#</th><th>карта</th><th>влад.</th>${RESOURCE_NAMES.map(r => `<th>${r}</th>`).join('')}<th>вмест.</th><th>постр.</th><th>люди</th></tr>${rows.join('')}</table>`;
}

main().catch(e => { out.innerHTML = `<p class="err">${esc(String(e instanceof Error ? e.message : e))}</p>`; console.error(e); });
