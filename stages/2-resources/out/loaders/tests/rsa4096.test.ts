import { beforeAll, describe, expect, test } from 'vitest';
import { parseRsa4096, parseTextFile, rsaXor, textLines, latin1 } from '../src/formats/rsa4096.ts';
import { idxNativeArrays, parseIdx } from '../src/formats/idx.ts';
import { parseTdAnim } from '../src/formats/tdanim.ts';
import { parseDsc, type DscForms, type DscTribe } from '../src/formats/dsc.ts';
import { iniGet, parseIni } from '../src/formats/ini.ts';
import { parseMenuCfg } from '../src/formats/menucfg.ts';
import { parseRollDemo } from '../src/formats/rolldemo.ts';
import { parsePathList, parseTextDoc } from '../src/formats/textdoc.ts';
import { parseNumTable } from '../src/formats/numtable.ts';
import { lookup } from '../src/registry.ts';
import { readGameFile, requireGameDir } from '../src/node/gamedata.ts';
import { level1Row, prophecyResources } from '../src/node/level1.ts';

beforeAll(() => { requireGameDir(); });

const enc = (s: string) => Uint8Array.from(s, c => c.charCodeAt(0));
const rsa = (s: string) => { const b = enc(s); const out = new Uint8Array(7 + b.length); out.set(enc('RSA4096')); out.set(rsaXor(b), 7); return out; };

describe('контейнер RSA4096', () => {
  test('XOR двумя ключами по позиции: симметричен, ключи 13 и 17', () => {
    const plain = enc('hello, world! 0123456789 abcdefghijklmnopqrstuvwxyz');
    const c = rsaXor(plain);
    expect([...rsaXor(c)]).toEqual([...plain]);
    // первый байт: 'h' ^ 't' ^ 'm'
    expect(c[0]).toBe(0x68 ^ 0x74 ^ 0x6d);
    // период ключевого потока — 13·17 = 221
    const z = rsaXor(new Uint8Array(442));
    expect([...z.subarray(221)]).toEqual([...z.subarray(0, 221)]);
  });

  test('сигнатура и тело: каждый байт учтён; открытый текст без сигнатуры', () => {
    const t = parseRsa4096(rsa('a=1\n'));
    expect(t.encrypted).toBe(true);
    expect(latin1(t.data)).toBe('a=1\n');
    expect(parseTextFile(enc('plain')).encrypted).toBe(false);
    expect(() => parseRsa4096(enc('plain text'))).toThrow(/RSA4096/);
  });

  test('строки как cTextFile::ReadLine: \\r выбрасываются, пустой хвост — не строка', () => {
    const ls = textLines(enc('a\r\nb\n\nc'));
    expect(ls.map(l => l.text)).toEqual(['a', 'b', '', 'c']);
    expect(ls[0].cr).toBe(1);
    expect(ls[3].eol).toBe(false);
    expect(textLines(enc('x\n')).length).toBe(1);
  });

  test('реальный файл: tablejo2.txt расшифровывается в «870 [ 150 - 202 ]…»', () => {
    const t = parseRsa4096(readGameFile('data/tdanim/tablejo2.txt'));
    expect(latin1(t.data).startsWith('870 [ 150 - 202 ]\n')).toBe(true);
  });
});

describe('содержимое текстов Prophecy', () => {
  test('.idx: кадры до «-1», три массива как в памяти игры', () => {
    const x = parseIdx(readGameFile('data/mananim/archer_shoot.idx'));
    expect(x.frames).toHaveLength(23);
    expect(x.frames[18]).toEqual({ frame: 18, event: 1, sound: 1, fields: 3 });
    expect(x.endLine).toBe(24);
    const [f, e, s] = idxNativeArrays(x);
    expect([f[0], e[0], s[0]]).toEqual([23, 23, 23]);
    expect([f[19], e[19], s[19]]).toEqual([18, 1, 1]);
    expect(parseIdx(readGameFile('data/mananim/archer_die.idx')).frames[0]).toMatchObject({ frame: 0, event: 2, sound: 0 });
    expect(() => parseIdx(rsa('0 0\n1 0\n'))).toThrow(/-1/);
    expect(() => parseIdx(rsa('0 0\n\n-1 -1\n'))).toThrow(/empty line/);
  });

  test('tdanim: «id [ from - to ]»', () => {
    const t = parseTdAnim(readGameFile('data/tdanim/tablejo2.txt'));
    expect(t.rows).toHaveLength(13);
    expect(t.rows[0]).toEqual({ id: 870, from: 150, to: 202 });
  });

  test('descr/tribe: 27 значений по порядку', () => {
    const d = parseDsc(readGameFile('data/descr/tribe/tribe1.dsc')) as DscTribe;
    expect(d.kind).toBe('tribe');
    expect(d.values.capitalProvince).toBe(22);
    expect(d.values.armySwordsman).toBe(65);
    expect(d.values.alliancePricePerProvince).toBe(650);
    expect(() => parseDsc(rsa('#x\n-1\n-2\n'))).toThrow(/27/);
  });

  test('descr/forms: формации 11×11, «<» закрывает', () => {
    const d = parseDsc(readGameFile('data/descr/forms/tribe1.dsc')) as DscForms;
    expect(d.kind).toBe('forms');
    expect(d.formations[0].id).toBe(0);
    expect(d.formations.every(f => f.grid.length === 11 && f.grid.every(r => r.length === 11))).toBe(true);
  });

  test('selap.txt (INI): группы и значения как в cEnvSystem', () => {
    const ini = parseIni(readGameFile('data/selap.txt'));
    expect(ini.encrypted).toBe(true);
    expect(ini.groups.map(g => g.name)).toContain('Buildings');
    expect(iniGet(ini, 'Buildings', 'BARRACKA1_STONE')).toBe('120');
    expect(iniGet(ini, 'Buildings', 'BOATHOUSE_MIN_DISTANCE')).toBe('8\t'); // хвост значения сохраняется, как в движке
    expect(iniGet(ini, 'OtherValues', 'SHADOW_INTENSITY')).toBe('0.5');
    expect(ini.lastCharLost).toBe(false);
  });

  test('mvos.cfg (INI, открытый текст)', () => {
    const ini = parseIni(readGameFile('mvos.cfg'));
    expect(ini.encrypted).toBe(false);
    expect(iniGet(ini, 'vmachine', 'directx')).toBe('yes');
    expect(iniGet(ini, 'game', 'language')).toBe('english');
    expect(() => parseIni(enc('[a]\nbroken line\n'))).toThrow(/Broken line/);
    expect(parseIni(enc('a=xy')).lastCharLost).toBe(true);
  });

  test('menu.cfg: 10 кнопок', () => {
    const m = parseMenuCfg(readGameFile('data/menu/menu.cfg'));
    expect(m.buttons.map(b => b.name)).toEqual(['single', 'multi', 'load', 'intro', 'demo', 'tutorial', 'scenario', 'credits', 'help', 'exit']);
    expect(m.buttons[0]).toMatchObject({ x: 20, y: 250 });
  });

  test('rd.txt: 12 подписей, \\n в тексте', () => {
    const r = parseRollDemo(readGameFile('data/rd/rd.txt'));
    expect(r.captions).toHaveLength(12);
    expect(r.captions[0]).toMatchObject({ start: 20, end: 230, x: 250, y: 330, width: 300, height: 20 });
    expect(r.captions[2].text).toContain('\n - produce food');
  });

  test('locale/help: список путей; misi000s.txt: текст', () => {
    const p = parsePathList(readGameFile('data/locale/help/english/tutorial1.txt'));
    expect(p.paths).toHaveLength(17);   // уровень 2: последняя строка (help17.txt, без '\n') игрой не читается
    expect(p.unread).toEqual(['data/locale/help/english/tutorial1/help17.txt']);
    expect(p.paths[0]).toBe('data/locale/help/english/tutorial1/help0.txt');
    const t = parseTextDoc(readGameFile('data/mission/text/english/misi000s.txt'));
    expect(t.lines.map(l => l.text).join(' ')).toContain('Welcome to Central America');
  });

  test('.man и hero.cfg: таблицы чисел', () => {
    expect(parseNumTable(readGameFile('data/scenario/scn7/mancfg/unit00.man')).rows[0]).toEqual([26, 2, 444, 444, 150]);
    const h = parseNumTable(readGameFile('data/hero.cfg'));
    expect(h.encrypted).toBe(false);
    expect(h.rows.every(r => r.length === 8)).toBe(true);
  });

  test('все текстовые ресурсы Prophecy — через реестр, без ошибок и остатков', () => {
    const fmts = new Set(['idx', 'tdanim', 'dsc-tribe', 'ini', 'menucfg', 'rolldemo', 'pathlist', 'text']);
    const paths = prophecyResources().filter(p => fmts.has(lookup(p)?.format ?? ''));
    expect(paths.length).toBe(169 + 4 + 7 + 2 + 1 + 1 + 2 + 1);
    const bad = paths.map(level1Row).filter(r => r.status !== 'ok');
    expect(bad, bad.map(r => `${r.path}: ${r.message}`).join('\n')).toEqual([]);
  });
});
