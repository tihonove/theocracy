// Жрец в фазе 0 заклинания (этап 25, stages/25-animations/out/anim-ufo.md §3) против записей эталона этапа 27
// (work/27-verify-magic/spells/<сцена>: трасса памяти по кадрам — кадров экрана в записи нет). В фазе 0 анимируется только
// жрец: doing 7 — анимация *_cast (CASTE_ANIMS[каста][7]), кадр — счётчик +0x120 человека, длина +0x121; объект заклинания
// в фазе 0 ничего не рисует (cSpell::vslot3 0x8158790 — только искры StartConc, в Prophecy их нет 📖). Картинка жреца в
// порте — функция (каста, doing, направление, кадр анимации) (view/province/people.ts): если они = эталону, кадр жреца тот же.
// Сверка: те же кадры сцены, что magic-exact.test.ts (Load, консоль, приказы), в каждом снимке, где у эталона жрец в doing 7
// и его заклинание в фазе 0, — doing, направление, кадр и длина анимации жреца порта = эталону; спрайт заклинания порта — нет.
import { describe, expect, it } from 'vitest';
import { menOf, stepInPlace, PROVINCE_FRAME_US } from '../src/core/index.ts';
import { applySpawn } from '../src/lab/magic-exact.ts';
import { spellSprite } from '../src/app/magic-view.ts';
import { CASTE_ANIMS } from '../src/view/province/index.ts';
import { fitCasts, hasScene, loadScene } from './lib/magic-exact.ts';
import { portEnter, portFrame, portFrameNo } from './lib/rng-battles.ts';
import { ctxOf } from './lib/economy.ts';
import { selapParams } from './lib/economy-oracle.ts';

const DOING_CAST = 7; // число: doing 7 — заклинание
const PHASE_WAIT = 0; // число: фаза 0 cSpell +0x3c4
/** Сцены этапа 27, где жрец сам колдует по врагу (охрана) или по приказу: Sun1, Moon1, Nature1. */
const NAMES = ['sun1', 'moon1', 'nature1'].filter(hasScene);

describe.skipIf(!NAMES.length)('жрец в фазе 0 против записи эталона (память, кадр за кадром)', () => {
  it.each(NAMES)('%s: doing 7, направление, кадр и длина анимации *_cast = эталону; заклинание в фазе 0 не рисуется', async name => {
    const sc = loadScene(name);
    await fitCasts(sc);
    const p = await portEnter({ dir: sc.dir, prov: sc.prov, calls: sc.calls, trace: [], start: sc.start });
    const byF = new Map(sc.trace.map(r => [r.f, r]));
    const last = sc.trace.at(-1)!.f - 1;
    const rows: string[] = [];
    let checked = 0;
    for (;;) {
      const f = portFrameNo(p.s);
      if (f < 0 || f > last) break;
      for (const sp of sc.spawns) if (sp.frame === f) applySpawn(p.s, sc.prov, sp, ctxOf(p.s, selapParams()));
      const r = byF.get(f), o = r?.men[String(sc.priest)];
      const spO = r?.ufo.find(u => u.no && u.caster === sc.priest);
      if (o && spO && o.doing === DOING_CAST && spO.phase === PHASE_WAIT) {
        const prov = p.s.save.game.realm.provinces.items[sc.prov];
        const m = prov.men.flatMap(l => (l ? menOf(l) : [])).find(x => x.index === sc.priest)!;
        const mv = m.combat?.mv;
        const sp = (prov.magic?.spells ?? []).find(x => x.caster === sc.priest);
        rows.push(`${f}:${[m.doing, m.dir, mv?.frame, mv?.endFrame].join(',')}/${[o.doing, o.dir, o.frame, o.endFrame].join(',')}`);
        expect([m.doing, m.dir, mv?.frame, mv?.endFrame], `${name} кадр ${f}`).toEqual([o.doing, o.dir, o.frame, o.endFrame]);
        expect(sp?.phase, `${name} кадр ${f}: фаза порта`).toBe(PHASE_WAIT);
        expect(spellSprite(sp!), `${name} кадр ${f}: объект заклинания в фазе 0`).toBeNull();
        expect(CASTE_ANIMS[m.caste]?.[0]?.[DOING_CAST], `${name}: анимация *_cast касты ${m.caste}`).toMatch(/_cast\.spn$/);
        checked++;
      }
      const cmds = sc.casts.filter(c => c.frame === f).map(c => c.cmd);
      if (cmds.length) p.events.push(...stepInPlace(p.s, { dtUs: PROVINCE_FRAME_US, commands: cmds }, p.mods, selapParams(), p.world));
      else portFrame(p);
    }
    console.log(`${name}: снимков с жрецом в фазе 0 — ${checked}: ${rows.slice(0, 6).join(' ')}${rows.length > 6 ? ' …' : ''}`);
    expect(checked, 'в записи есть фаза 0 с doing 7').toBeGreaterThan(10); // число: снимков (фаза 0 — 60…85 кадров анимации)
  }, 900_000); // число: прогон сцены
});
