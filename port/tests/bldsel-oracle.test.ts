// Этап 31, кусок Г2 (критерий 9): выбор касты для ставящейся постройки (cVOBuildingSelection 0x80fb1e0) против эталона
// (stages/31-ui-tails-2/src/bldsel_oracle.py → work/31-ui-tails-2/bldsel, манифест out/manifest-bldsel.sha256).
// Новая партия Prophecy, провинция 25: пробел, b, щелчок по кнопке сетки School1 / School2 / Barrack1 / Barracka2 — панель выбора:
// боковая панель 100 %, призрака на карте нет (mouseState 0 — память), подсказки кнопок и фона (строка +0x78 из памяти) = порту;
// щелчок по касте — каста постройки «в руке» (+0x224, +0xba из памяти) = placingCaste порта, сетка снова (100 %), mouseState 5;
// b — панель людей (100 %), постройки в руке нет.
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { decodePng } from '@loaders/node/pngread.ts';
import { AppSession } from '../src/app/session.ts';
import { PROVINCE_FRAME_US } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../src/registry.ts';
import { BUILD_HOTKEY, bldselButtonId, buildButtonId, panelRegions, sidePanelOf } from '../src/view/panels/index.ts';
import { workDir } from './lib/data.ts';
import { diffArea, dump, SIDE_AREA, sideFrame } from './lib/panel-frames.ts';
import { click, key, newGame } from './lib/port-saves.ts';

const DIR = join(workDir(), '31-ui-tails-2/bldsel');
const RECREATE = 'ORACLE_LOCK_TIMEOUT=10800 stages/0-oracle/out/lock python3 -I stages/31-ui-tails-2/src/bldsel_oracle.py shoot';
const SPACE = 0x51; // число: eKeyCode пробела
const TYPE: Record<string, number> = { school1: 0x13, school2: 0x17, barrack1: 9, barracka2: 0x1f }; // число: типы построек
const BTN: Record<string, [number, number]> = { A: [671, 207], B: [722, 207], C: [771, 207], D: [671, 272], E: [771, 272] }; // число: точки bldsel_oracle.py
interface Shot { png: string | null; mouseState: number; ghost: number; educated?: number; ba?: number[] }
interface Step { name: string; panel: Shot; help: Record<string, string | null>; helpBg: [number, number, string | null][]; pressed?: string; chosen?: Shot; archer?: Shot; closed: Shot }
const steps = (): Step[] => (existsSync(join(DIR, 'steps.json')) ? JSON.parse(readFileSync(join(DIR, 'steps.json'), 'utf8')) as Step[] : []);
const png = (p: string) => { const b = readFileSync(p); return decodePng(new Uint8Array(b.buffer, b.byteOffset, b.byteLength)); };
const mid = (r: { x: number; y: number; w: number; h: number }) => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });

describe('выбор касты ставящейся постройки против эталона', () => {
  const all = steps();
  it('запись есть', () => { if (!all.length) console.warn(`нет записи ${DIR} — снять: ${RECREATE}`); });
  it.runIf(all.length > 0)('панель, подсказки, выбор, сетка, b — как у эталона (4 постройки)', async () => {
    const app = await AppSession.open(diskFiles(), PLAY_MODULES, REGISTRY);
    await newGame(app);
    if (!app.shell.prov!.panel) key(app, SPACE);
    key(app, BUILD_HOTKEY);
    const bad: string[] = [];
    const side = async (tag: string, s: Shot) => {
      if (!s.png) return;
      const pn = app.shell.prov!.panels!;
      const f = await sideFrame(app.panelCtx()!, pn.side);
      const d = diffArea(f, png(join(DIR, s.png)), SIDE_AREA);
      if (d.residual) { dump(`bldsel-${tag}`, f); bad.push(`${tag}: ${d.residual} ${JSON.stringify(d.box)}`); }
    };
    const help = (x: number, y: number) => { app.input({ kind: 'move', x, y }); app.tick(PROVINCE_FRAME_US); return app.msgBar.help ?? null; };
    const regions = () => panelRegions(sidePanelOf(app.shell.prov!.panels!.side, app.panels)!, app.panelCtx()!);
    for (const s of all) {
      const t = TYPE[s.name]!;
      click(app, mid(regions().find(r => r.id === buildButtonId(t))!.rect));
      const pn = app.shell.prov!.panels!;
      expect(s.panel.mouseState, `${s.name}: mouseState 0 у эталона`).toBe(0);
      expect([pn.side.child, pn.placing, pn.choosing], s.name).toEqual(['bldsel', t, true]);
      await side(s.name, s.panel);
      for (const [k, h] of Object.entries(s.help)) expect(help(...BTN[k]!), `${s.name}/${k}`).toBe(h);
      for (const [x, y, h] of s.helpBg) expect(help(x, y), `${s.name} фон (${x}, ${y})`).toBe(h);
      if (s.pressed && s.chosen) {
        click(app, { x: BTN[s.pressed]![0], y: BTN[s.pressed]![1] });
        const q = app.shell.prov!.panels!;
        expect(s.chosen.mouseState, `${s.name}: mouseState 5 после выбора`).toBe(5); // число: mouseState «в руке»
        expect([q.side.child, q.placing, q.choosing, q.placingCaste], `${s.name}: выбор`).toEqual(['build', t, false, s.chosen.educated]);
        expect(s.chosen.ba?.[0], 'эталон: +0xba = каста').toBe(s.chosen.educated);
        await side(`${s.name}-chosen`, s.chosen);
      }
      if (s.archer) { // лучник недоступен: щелчок — ничего (эталон: mouseState 0, касты нет)
        key(app, BUILD_HOTKEY); key(app, BUILD_HOTKEY);
        click(app, mid(regions().find(r => r.id === buildButtonId(t))!.rect));
        click(app, { x: BTN.A![0], y: BTN.A![1] });
        expect(s.archer.mouseState).toBe(0);
        expect(regions().some(r => r.id === bldselButtonId(6))).toBe(false);
        expect(app.shell.prov!.panels!.choosing).toBe(true);
        await side(`${s.name}-archer`, s.archer);
      }
      key(app, BUILD_HOTKEY);
      expect([s.closed.ghost, s.closed.mouseState]).toEqual([0, 0]);
      expect([app.shell.prov!.panels!.side.child, app.shell.prov!.panels!.placing], `${s.name}: b`).toEqual(['men', null]);
      await side(`${s.name}-closed`, s.closed);
      key(app, BUILD_HOTKEY);
    }
    expect(bad).toEqual([]);
  }, 180_000);
});
