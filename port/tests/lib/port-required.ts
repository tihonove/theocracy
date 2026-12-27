// Этап 106: какие файлы data/ порт читает «без запасного хода» от меню до конца Prophecy — нет файла, экран не открывается.
// Список — из тех же функций «файлы экрана», которыми пользуется игра (screenFiles, combatFiles, …Files), по всем провинциям старта,
// всем типам, стадиям и улучшениям построек, всем кастам, окнам Realm и миссий + то, что реально прочёл запуск (классика и веб).
// Не входят файлы, без которых порт обходится (так написано в app/session.ts): .anim карт, звуки, справка, титры, туториал.
import { AppSession } from '../../src/app/session.ts';
import { combatFiles } from '../../src/app/combat-view.ts';
import { dragonFiles } from '../../src/app/dragon-view.ts';
import { MAN_CFG_FILES } from '../../src/app/missions/world.ts';
import { puntFiles } from '../../src/app/punt-view.ts';
import { TRIBE_DSC_FILES } from '../../src/app/realm-world.ts';
import { windowOf } from '../../src/missions/index.ts';
import type { GameFiles } from '../../src/platform/files.ts';
import { BLD_ANIM_CLASSES, MAP_ANIM_SPRITES } from '../../src/view/province/anim-tables.gen.ts';
import { screenFiles } from '../../src/view/province/index.ts';
import { MITEM_FILES } from '../../src/view/province/people.ts';
import { BUILDING_GFX, CASTE_ANIMS } from '../../src/view/province/tables.gen.ts';
import { realmWideFiles } from '../../src/view/realm/wide.ts';
import { gameOverFiles } from '../../src/view/gameover.ts';
import { missionImage, missionInfoFiles, objectivesFiles } from '../../src/view/missions/index.ts';
import { newGame, toRealm } from './port-saves.ts';

/** Источник, который запоминает, что из него прочли. */
export function recording(files: GameFiles): GameFiles & { reads: Set<string> } {
  const reads = new Set<string>();
  return { ...files, reads, async read(p) { const b = await files.read(p); reads.add(p); return b; } };
}

/** Без чего порт обходится: нет файла — нет звука / справки / титров / урока / анимации карты, игра идёт. */
const OPTIONAL = /^data\/(sounds|help|credits|tutorial)\/|\.anim$/;

export async function portRequired(files: GameFiles): Promise<string[]> {
  const src = recording(files), out = new Set<string>([...TRIBE_DSC_FILES, ...MAN_CFG_FILES, ...realmWideFiles(), ...dragonFiles(), ...puntFiles(),
    ...objectivesFiles(), ...Object.values(MITEM_FILES)]);
  const add = (l: Iterable<string>) => { for (const f of l) out.add(f); };
  for (const g of BUILDING_GFX) add(g.sets.flat().filter((x): x is string => !!x));
  for (const c of BLD_ANIM_CLASSES) add(c?.layers.map(l => l[0]) ?? []);
  for (const v of CASTE_ANIMS) for (const a of v ?? []) for (const spn of Object.values(a)) add([spn, spn.replace(/\.spn$/, '.idx')]);
  add(Object.values(MAP_ANIM_SPRITES).flat());
  for (const mode of ['classic', 'web'] as const) {
    const app = await AppSession.open(src, {}, {}, undefined, undefined, { mode });
    await newGame(app); app.render(); await app.settled();
    await toRealm(app); app.render(); await app.settled();
    if (mode === 'web') continue;
    for (const p of app.game!.state.save.game.realm.provinces.items) add([...screenFiles(p), ...combatFiles(p)]);
    // окна миссий и конца партии: ключи строк → текст, фон и накладка
    for (const e of app.res.sdb().entries) if (/^mission(\d\d|Spain)_(text|info)/.test(e.key))
      add(missionInfoFiles(app.res, e.key, windowOf(e.key).map(missionImage) as [string, string]));
    for (const code of [0, 1, 2]) add(gameOverFiles(app.res, code)); // число: коды конца партии (view/gameover.ts)
  }
  add(src.reads);
  const have = new Set(files.list());
  return [...out].filter(f => have.has(f) && !OPTIONAL.test(f)).sort();
}
