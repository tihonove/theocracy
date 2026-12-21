// Ход порта по сцене (вход, игрок стоит) и мера плотности: node --import ./register.mjs port-run.ts <сохранение> <провинция> <кадров>
import { portEnter, portFrame, portFrameNo } from '../../../port/tests/lib/rng-battles.ts';
import { brief, density, giveOrder, rowOf, type Frame88 } from '../../../port/tests/lib/enemy-88.ts';
const [save, prov, n = '1500', tx, ty] = process.argv.slice(2); // tx, ty — на кадре 60 всему войску «идти» туда
const t0 = Date.now();
const p = await portEnter({ dir: '', prov: +prov, calls: [], trace: [], start: save });
const rows: Frame88[] = [];
const sel = p.s.save.game.realm.provinces.items[+prov].men[0];
const has = !!(p.s as any).battleAi, foes = Object.values(rowOf(p.s, +prov)).filter(m => m.tribe > 0 && m.tribe < 8 && m.x >= 0 && !m.building);
const grid = new Map<string, number>(); for (const m of foes) { const k = `${Math.round(m.x / 10) * 10},${Math.round(m.y / 20) * 20}`; grid.set(k, (grid.get(k) ?? 0) + 1); }
console.log('враги по местам:', [...grid].sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `(${k})×${v}`).join(' '));
while (portFrameNo(p.s) >= 0 && portFrameNo(p.s) < +n) { rows.push({ f: portFrameNo(p.s), men: rowOf(p.s, +prov) }); if (tx && portFrameNo(p.s) === 60) giveOrder(p, +prov, { sel: [...sel.groups.map(g => g.leader.index), ...sel.singles.map(m => m.index)], target: [+tx, +ty], frame: 60 }); portFrame(p); }
console.log(`${save.split('/').at(-1)} → ${prov}: ИИ боевой ${has ? 'есть' : 'нет'}; ${Date.now() - t0} мс\n  ${brief(density(rows))}`);
