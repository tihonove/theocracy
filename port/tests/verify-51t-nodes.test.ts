// Этап 51, кусок Т, критерий 13: узлы списка жертв Nature4/Soul6 (+0x3d8: номер, кадр, пиксель; шаг +0x3e0) — эталон против
// порта по кадрам. Сцены t-nature4-fog / t-soul6-fog (stages/51-verify-tails-2/src/t_oracle.py): жрец в лесу (обзор 3), чужие
// (племя 3) на виду и в тумане, заклинание кнопкой. Запись — trace `nodes` (FogTracer). Порт — sp.data victims/nx/ny/nf/step
// (magic/spells/betray.ts nodesInit/Fly/Step). Записи — work/51-verify-tails-2/t/spells (нет — пропуск).
import { describe, expect, it } from 'vitest';
import { hasT51, loadT51, provOf, runT51 } from './lib/t51.ts';

const CASES = [['t-nature4-fog', 22, { 4: 22 }], ['t-soul6-fog', 30, { 5: 30 }]] as const; // число: сцена, spellNo, кнопка → заклинание
type Nodes = Record<string, { step: number; nodes: [number, number, number, number][] }>;

describe('этап 51, кр. 13: узлы Nature4/Soul6 = эталон', () => {
  for (const [name, no, buttons] of CASES) {
    it.skipIf(!hasT51(name))(`${name}: номер, кадр, пиксель узлов и шаг — каждый кадр`, async () => {
      const sc = loadT51(name, { ...buttons });
      const bad: string[] = [];
      let frames = 0, moved = 0;
      await runT51(sc, (p, f, r) => {
        const o = (r as { nodes?: Nodes } | undefined)?.nodes;
        if (!o) return;
        const want = Object.values(o)[0];
        const sp = provOf(p.s, sc.prov).magic?.spells?.find(x => x.no === no);
        if (!want) { if (sp && (sp.data.victims as number[] | undefined)?.length) bad.push(`@${f}: у эталона заклинания нет`); return; }
        if (!sp) { bad.push(`@${f}: у порта заклинания нет`); return; }
        const d = sp.data as { victims?: number[]; nx?: number[]; ny?: number[]; nf?: number[]; step?: number };
        const port = (d.victims ?? []).map((v, i) => [v, d.nf![i], d.nx![i], d.ny![i]]);
        if (!want.nodes.length && !port.length) return;
        frames++;
        if (want.nodes.some(n => n[2] !== want.nodes[0][2] || n[3] !== want.nodes[0][3])) moved++;
        if (JSON.stringify(port) !== JSON.stringify(want.nodes) || d.step !== want.step)
          bad.push(`@${f}: порт ${JSON.stringify(port)} шаг ${d.step}; эталон ${JSON.stringify(want.nodes)} шаг ${want.step}`);
      });
      expect(bad.slice(0, 6)).toEqual([]);
      expect(frames).toBeGreaterThan(50); // число: узлы живут десятки кадров
      expect(moved).toBeGreaterThan(0);
      console.log(`${name}: кадров с узлами ${frames}, разлетелись ${moved}`);
    }, 600_000);
  }
});
