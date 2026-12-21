// Ход порта по сцене (вход, игрок стоит) и мера плотности: node --import ./register.mjs port-run.ts <сохранение> <провинция> <кадров>
import { portEnter, portFrame, portFrameNo } from '../../../port/tests/lib/rng-battles.ts';
import { brief, density, rowOf, type Frame88 } from '../../../port/tests/lib/enemy-88.ts';
const [save, prov, n = '1500'] = process.argv.slice(2);
const t0 = Date.now();
const p = await portEnter({ dir: '', prov: +prov, calls: [], trace: [], start: save });
const rows: Frame88[] = [];
while (portFrameNo(p.s) >= 0 && portFrameNo(p.s) < +n) { rows.push({ f: portFrameNo(p.s), men: rowOf(p.s, +prov) }); portFrame(p); }
console.log(`${save.split('/').at(-1)} → ${prov}: ИИ боевой ${(p.s as any).battleAi ? 'есть' : 'нет'}; ${Date.now() - t0} мс\n  ${brief(density(rows))}`);
