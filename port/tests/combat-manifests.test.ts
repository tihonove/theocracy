// Манифест жирного этапа 8 (stages/8-combat/out/manifest-scenarios.sha256): каждый файл записей эталона на месте в work/ и
// с тем sha256; всё, что лежит в work/8-combat/<часть>/ (routes, battles, capture, gameover, formulas, formation-probe, orders,
// squad, panels, inbattle, owner), — в манифесте; то, что берут тесты порта (старты боёв и маршрутов, трассы, окна итогов, кадры
// панелей, GAME OVER), — в манифесте.
// Что в манифест не входит (с причиной): in/ — копии стартовых сохранений, загруженные в слот прогона (сам start.tsg — в
// манифесте); _sessions/, probe/, pass*.log, routes-pass*.log — вывод управления сеансом и разведки (отладка съёмки).
// Пересоздать: python3 -I stages/8-combat/src/manifest.py (после съёмки — scenarios.md «Как пересоздать»).
import { describe, expect, it } from 'vitest';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from '../src/platform/node/gamedir.ts';
import { parseManifest } from '../src/platform/files.ts';
import { workDir, workFile } from './lib/data.ts';

const m = parseManifest(readFileSync(join(repoRoot, 'stages/8-combat/out/manifest-scenarios.sha256'), 'utf8'));
const sha = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
const PARTS = ['routes', 'battles', 'capture', 'gameover', 'formulas', 'formation-probe', 'orders', 'squad', 'panels', 'inbattle', 'owner'];
const have = existsSync(join(workDir(), '8-combat'));

function filesUnder(rel: string): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const e of readdirSync(join(workDir(), d)).sort()) {
      const p = `${d}/${e}`;
      if (statSync(join(workDir(), p)).isDirectory()) walk(p); else out.push(p);
    }
  };
  if (existsSync(join(workDir(), rel))) walk(rel);
  return out;
}

describe.skipIf(!have)('manifest-scenarios.sha256 (записи эталона этапа 8)', () => {
  it('каждый файл в work/ на месте и с тем sha256', () => {
    expect(m.length).toBeGreaterThan(400); // число: 11 маршрутов ×3, 9 боёв ×2–3, досъёмка В2 — scenarios.md
    expect(m.filter(e => sha(workFile(e.path)) !== e.sha256).map(e => e.path)).toEqual([]);
  });
  it('покрывает всё в work/8-combat/<часть>/, кроме in/ (копии стартов в слоте прогона)', () => {
    const inM = new Set(m.map(e => e.path));
    const all = PARTS.flatMap(p => filesUnder(`8-combat/${p}`)).filter(p => !p.includes('/in/'));
    expect(all.filter(p => !inM.has(p))).toEqual([]);
  });
  it('в манифесте всё, что берут тесты порта: старты, трассы и окна итогов боёв, маршруты, отряд, панели, GAME OVER', () => {
    const inM = new Set(m.map(e => e.path));
    const need = ['8-combat/routes/start.tsg', '8-combat/squad/start.tsg', '8-combat/panels/meta.json', '8-combat/gameover/rep1/meta.json'];
    for (let b = 1; b <= 9; b++) need.push(`8-combat/battles/B${b}/start.tsg`, `8-combat/battles/B${b}/rep1/trace.jsonl`, `8-combat/battles/B${b}/rep1/meta.json`); // число: B1–B9
    for (const b of [1, 2, 5, 6]) need.push(`8-combat/battles/B${b}/rep1/summary.png`); // число: окна итогов в тестах кадров
    // кусок З2: захват и сдача (combat-capture-oracle), атака и бег (combat-orders-oracle), смена владельца (combat-owner-oracle)
    for (const r of [1, 2]) for (const f of ['meta.json', 'trace.jsonl', 'blds.jsonl']) need.push(`8-combat/capture/surrender/rep${r}/${f}`); // число: 2 повтора
    for (const a of ['A1', 'A2']) for (const r of [1, 2]) need.push(`8-combat/orders/${a}/rep${r}/meta.json`, `8-combat/orders/${a}/rep${r}/trace.jsonl`); // число: 2 повтора
    need.push('8-combat/owner/start.tsg', ...['meta.json', 'trace.jsonl', 'blds.jsonl', 'after.tsg'].map(f => `8-combat/owner/rep1/${f}`));
    expect(need.filter(p => !inM.has(p))).toEqual([]);
    expect(m.filter(e => /^8-combat\/routes\/R\d+\/rep\d\/trace\.jsonl$/.test(e.path)).length).toBeGreaterThanOrEqual(31); // число: 11 маршрутов ×3 (R6 ×2)
  });
});
