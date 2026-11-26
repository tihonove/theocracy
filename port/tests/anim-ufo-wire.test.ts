// Этап 24, доработка («Входящие» от этапа 25, stages/25-animations/out/anim-ufo.md §2): вспышки выстрела и взрывы cAnimUFO
// (Province.combat.anims, src/combat/animufo.ts) попадают в спрайты кадра провинции игры (app/magic-view.ts ufoSprites —
// после снарядов и заклинаний) и их файлы грузятся с экраном (app/combat-view.ts combatFiles).
import { describe, expect, it } from 'vitest';
import { loadGame, type Province } from '../src/core/index.ts';
import { ufoSprites } from '../src/app/magic-view.ts';
import { combatFiles } from '../src/app/combat-view.ts';
import { animUfoFiles, animUfoSprite } from '../src/view/province/index.ts';
import { gameFile } from './lib/data.ts';

describe('cAnimUFO в кадре провинции (этап 25 → этап 24)', () => {
  it('узлы combat.anims — спрайты по порядку списка, после снарядов; файлы gunshoot/musketshoot/gunboom/musketboom грузятся', () => {
    const p = loadGame(gameFile('data/campaign/init.dat')).save.game.realm.provinces.items[25] as Province;
    const anims = [
      { fx: 'gunshoot' as const, frame: 16, step: 8, mode: 1, x: 3000, y: 2000, seq: 1 }, // число: вспышка, режим 1 — Add
      { fx: 'musketboom' as const, frame: 2, step: 1, mode: 1, x: 3100, y: 2100, seq: 2 }, // число: взрыв
    ];
    expect(ufoSprites(p)).toEqual([]);
    (p as { combat?: unknown }).combat = { ...(p.combat ?? {}), ufos: [], anims };
    const out = ufoSprites(p);
    expect(out).toEqual(anims.map(a => animUfoSprite(a)));
    expect(out.map(s => s.mode)).toEqual(['add', 'add']);
    expect(combatFiles(p)).toEqual(expect.arrayContaining(animUfoFiles()));
  });
});
