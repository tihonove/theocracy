// Этап 44 (assumptions.md Б-3): партия на странице игры (/play.html, AppSession) со своим ИИ — карты провинций своих
// племён грузятся при старте Prophecy (и при загрузке сохранения с ai=own), поэтому свой ИИ строит и в партии человека,
// как на арене. С оригинальным ИИ карт не грузим — партия та же, что была.
import { describe, expect, it } from 'vitest';
import { isOwnTribe } from '../../src/ai2/index.ts';
import { saveGame, type GameEvent } from '../../src/core/index.ts';
import { AppSession } from '../../src/app/session.ts';
import { diskFiles } from '../../src/platform/node/disk.ts';
import { PLAY_MODULES, REGISTRY } from '../../src/registry.ts';
import { animPath, mapPath } from '../../src/view/province/index.ts';
import { newGame as clickNewGame } from '../lib/port-saves.ts';

const files = diskFiles();
const PAGE = PLAY_MODULES.replace(',sound=original', '');
const ownMaps = (app: AppSession) => {
  const s = app.game!.state, P = s.save.game.realm.provinces.items;
  const own = P.filter(p => isOwnTribe(s, p.owner));
  return { total: own.length, loaded: own.filter(p => app.res.has(mapPath(p)) && app.res.has(animPath(p))).length };
};
/** Сутки Realm партии страницы: выйти из провинции, пустить время, сутки по одной. */
function runDays(app: AppSession, days: number): GameEvent[] {
  const r = app.game!.runner, s = app.game!.state, ev: GameEvent[] = [];
  if (s.screen.kind === 'province') r.send({ type: 'leaveProvince' });
  r.send({ type: 'resume' });
  const end = s.save.game.realm.day + days;
  for (let k = 0; k < days * 4 && s.save.game.realm.day < end; k++) ev.push(...r.stepBy(s.save.game.realm.msPerDay * 1000)); // число: мс → мкс; запас тактов ×4
  return ev;
}
const ownBuilds = (s: AppSession['game'], ev: readonly GameEvent[]) =>
  ev.filter(e => e.type === 'buildingPlaced' && isOwnTribe(s!.state, (e as { tribe: number }).tribe));

describe('/play.html: карты своих провинций при ai=own', () => {
  it('новая партия «свой ИИ»: карты всех провинций своих племён загружены; за 20 суток свой ИИ строит', async () => {
    const app = await AppSession.open(files, PAGE, REGISTRY);
    app.aiForNewGame = 'own';
    await clickNewGame(app);
    expect(app.game!.runner.modules.ai.impl).toBe('own');
    const m = ownMaps(app);
    expect(m.total).toBeGreaterThan(20); // число: 28 провинций племён 1…5 в Prophecy
    expect(m.loaded).toBe(m.total);
    const ev = runDays(app, 20); // число: сутки
    expect(ownBuilds(app.game, ev).length).toBeGreaterThan(0);
  }, 120_000);
  it('загрузка сохранения со страницей ai=own — карты тоже; с оригинальным ИИ — карт провинций ИИ нет', async () => {
    const orig = await AppSession.open(files, PAGE, REGISTRY);
    await clickNewGame(orig);
    expect(orig.game!.runner.modules.ai.impl).toBe('original');
    expect(ownMaps(orig).loaded).toBe(0);
    const saved = saveGame(orig.game!.state);
    const own = await AppSession.open(files, PAGE.replace('ai=original', 'ai=own'), REGISTRY);
    own.startGame(saved);
    await own.settled();
    const m = ownMaps(own);
    expect(m.loaded).toBe(m.total);
  }, 120_000);
});
