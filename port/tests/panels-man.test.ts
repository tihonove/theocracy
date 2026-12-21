// Панель одного человека cVOSelectedMan (FUN_080c7f40, vslot6 0x80c9050; cVOManInfo FUN_080c6080; cVOManValue::Paint
// 0x80c47e0; cVOMotePanel 0x80c77f0; FUN_080c6dc0): раскладка по коду, таблица каст из vtable (panel_tables.py), проценты
// полос, кнопки → команда-заготовка menOrder (критерий 11). Кадры — tests/panels-frames.test.ts (man, side-after).
import { describe, expect, it } from 'vitest';
import { AppSession } from '../src/app/session.ts';
import { defaultParams, saveGame, type GameEvent, type Man } from '../src/core/index.ts';
import { diskFiles } from '../src/platform/node/disk.ts';
import {
  MAN_AT, MAN_BUTTONS, MAN_CAPS, MAN_CLASSES, manBlinking, manClass, manElements, manPercents, manValueBlinks, SIDE_RECT,
} from '../src/view/panels/index.ts';
import type { TextButton } from '../src/view/index.ts';
import { CASTES } from '@loaders/formats/savestate/man.ts';
import { restSide } from './lib/side-rest.ts'; // этап 24: панель в покое (выезд — 12 кадров провинции)

const man = (o: Partial<Man>): Man => ({ caste: 1, tribe: 0, index: 7, xp: 0, cur: [0, 0, 0, 0], max: [0, 0, 0, 0], ...o } as Man);

describe('таблица каст (vtable cMan_<Класс>, panel_tables.py)', () => {
  it('каст столько же, сколько у загрузчика; пустые места — там же', () => {
    expect(MAN_CLASSES.length).toBe(CASTES.length);
    CASTES.forEach((c, i) => expect(MAN_CLASSES[i] === null, `${i} ${c}`).toBe(c === null));
  });
  it('копейщик: боец, имя и портрет, понизить в раба (0x19), повысить в командира (10) — cMan_Spearman vslot2/44/48/54/55', () => {
    expect(manClass(man({ caste: 1 }))).toEqual({ name: 'manname_spearman', icon: 'data/icon/dardas.raw', soldier: true, leads: false, demote: 0x19, promote: 10 });
  });
  it('раб: не боец, ни повысить, ни понизить (0x2a)', () => {
    expect(manClass(man({ caste: 25 }))).toMatchObject({ soldier: false, demote: 0x2a, promote: 0x2a });
  });
  it('жрец: верховный — своё имя, портрет fo…, понижение в обычного (cMan_JudasPriest2 vslot44/48/54)', () => {
    expect(manClass(man({ caste: 21 }))).toMatchObject({ name: 'manname_moonpriest', icon: 'data/icon/pap2.raw', demote: 0x19 });
    expect(manClass(man({ caste: 21, isHighPriest: 1 }))).toMatchObject({ name: 'HTLE_GS_N_HighMoonPriest', icon: 'data/icon/fopap2.raw', demote: 21 });
  });
  it('герой cHero: heroId 0 — по касте, иначе по номеру; Comm1 — понижение в troopCaste (heroId загрузчика); предмет без предмета', () => {
    expect(manClass(man({ caste: 0x22 }))).toMatchObject({ name: 'manname_hero_spearman', icon: 'data/icon/hero/hero5.raw' });
    expect(manClass(man({ caste: 0x22, heroId: 3 }))).toMatchObject({ name: 'manname_hero3', icon: 'data/icon/hero/hero3.raw' });
    expect(manClass(man({ caste: 10, heroId: 1 }))).toMatchObject({ demote: 1, leads: false });
    expect(manClass(man({ caste: 10, heroId: 1, formationLeading: 1 })).leads).toBe(true);
    expect(manClass(man({ caste: 5 }))).toMatchObject({ name: 'manname_magicitem', icon: 'data/icon/mitemobj.raw' });
    expect(manClass(man({ caste: 9 }))).toMatchObject({ name: null, demote: 0x2a });
  });
});

describe('полосы cVOManValue (FUN_080c6080, Paint 0x80c47e0)', () => {
  it('процент = min(v, предел)·100 / предел, у XP максимума нет', () => {
    const m = man({ xp: 500, cur: [150, 30000, 100, 45], max: [300, 25000, 200, 90] });
    expect(manPercents(m, 'xp')).toEqual([50, 0]);
    expect(manPercents(m, 'hp')).toEqual([50, 100]);
    expect(manPercents(m, 'st')).toEqual([100, 100]);
    expect(manPercents(m, 'att')).toEqual([50, 100]);
    expect(manPercents(m, 'def')).toEqual([50, 100]);
    expect(MAN_CAPS).toEqual({ xp: 1000, hp: 300, st: 25000, att: 200, def: 90 }); // balance/combat.md §2
  });
  it('мигание: текущее ниже критического % от максимума (у XP — от 100)', () => {
    expect(manValueBlinks(10, 100, 25)).toBe(true);
    expect(manValueBlinks(30, 100, 25)).toBe(false);
    expect(manValueBlinks(10, 50, 25)).toBe(true); // 20 % от максимума
    expect(manValueBlinks(20, 0, 25)).toBe(true);
    expect(manBlinking(man({ cur: [10, 25000, 200, 90], max: [300, 25000, 200, 90] }), defaultParams())).toEqual(['manpanel_manvalue_hp']);
  });
  it('раскладка: полосы бойца — 5 подписей; у не бойца — только HP; кнопки holdpos/patrol только у бойца', () => {
    const p = defaultParams();
    const texts = (m: Man) => manElements(m, p).filter(e => e.kind === 'text').length;
    const ids = (m: Man) => manElements(m, p).flatMap(e => (e.kind === 'button' ? [e.id] : []));
    expect(texts(man({ caste: 1 }))).toBe(1 + 5); // имя + 5 подписей
    expect(texts(man({ caste: 25 }))).toBe(1 + 1);
    expect(ids(man({ caste: 1 }))).toEqual(['man-charinfo', 'man-promote', 'man-demote', 'man-stop', 'man-holdpos', 'man-patrol']); // man-charinfo — портрет-кнопка окна Character Info (этап 85)
    expect(ids(man({ caste: 25 }))).toEqual(['man-charinfo', 'man-promote', 'man-demote', 'man-stop']);
    expect(MAN_BUTTONS.stop).toMatchObject({ x: 8, y: 0x89 + 0x172 }); // FUN_080c6dc0 (8, 0x172) в cVOSelectedMan (0, 0x89)
    expect(MAN_BUTTONS.promote).toMatchObject({ x: 0x17, y: 0x89 + 0x85 + 6 });
    expect(MAN_AT).toEqual({ x: 0, y: 0x89 });
  });
});

describe('кнопки панели одного → menOrder (критерий 11)', () => {
  const files = diskFiles();
  const click = (app: AppSession, p: { x: number; y: number }) => {
    app.input({ kind: 'move', ...p }); app.tick(0);
    app.input({ kind: 'down', ...p, button: 0 }); app.tick(0);
    app.input({ kind: 'up', ...p, button: 0 }); app.tick(0); restSide(app);
  };
  it('щелчок по своему → панель одного; stop и holdpos шлют команду в такт; партия не меняется', async () => {
    const app = await AppSession.open(files);
    click(app, (r => ({ x: r.x + 5, y: r.y + 5 }))(app.lay.menu.buttons.find((b: TextButton) => b.id === 'single')!.rect));
    app.input({ kind: 'key', code: 0x48, qualifier: 0 }); app.tick(0); // число: Enter — Ok заставки
    await app.settled(); app.tick(0);
    const before = saveGame(app.game!.state);
    app.input({ kind: 'key', code: 0x51, qualifier: 0 }); app.tick(0); restSide(app); // число: пробел — открыть боковую панель
    click(app, { x: 115, y: 182 }); // разведчик (targets.json panels-new, ✅ кадр man)
    app.tick(100_000); // число: кадр провинции — этап 50 (п. 12): выделение — трубой, показ (панель, указатель) — с кадра
    expect(app.shell.prov!.selectedMen.length).toBe(1);
    const at = (b: { x: number; y: number }) => ({ x: SIDE_RECT.x + b.x + 10, y: SIDE_RECT.y + b.y + 10 }); // число: внутри кнопки
    click(app, at(MAN_BUTTONS.stop));
    click(app, at(MAN_BUTTONS.holdpos));
    app.tick(100_000);
    const got = app.log.filter((e): e is Extract<GameEvent, { type: 'unhandled' }> => e.type === 'unhandled' && e.command.type === 'menOrder').map(e => e.command);
    const idx = app.shell.prov!.selectedMen[0];
    expect(got).toEqual([
      { type: 'menOrder', tribe: 0, province: 0x19, men: [idx], order: 'stop', code: 0x14 },
      { type: 'menOrder', tribe: 0, province: 0x19, men: [idx], order: 'holdpos', code: 0x16 },
    ]);
    expect(Buffer.from(saveGame(app.game!.state)).equals(Buffer.from(before))).toBe(true);
  });
});
