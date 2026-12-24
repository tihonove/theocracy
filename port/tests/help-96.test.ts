// Этап 96: экран справки — разбор файлов, раскладка, ввод (view/help, app/help.ts). Источник — stages/96-help-screen/out/research.md.
// Синтетика — строками из кода; файлы игры — тест пропускается, если их нет. Тексты справки здесь не цитируются.
import { describe, expect, it } from 'vitest';
import { parseTextFile, RSA_MAGIC, rsaXor } from '@loaders/formats/rsa4096.ts';
import { helpAt, helpInput, helpScroll, helpStart, helpView, helpWheel, type Help } from '../src/app/help.ts';
import type { InputEvent } from '../src/input/index.ts';
import { LOCALE_SDB, Resources } from '../src/view/index.ts';
import { HELP_BUTTONS, HELP_FIELD, HELP_FONTS, HELP_GFX, HELP_MENU, HELP_PMENU, HELP_SLIDER, helpKnobY, helpLines, helpMenu, helpPage, helpPageLayout, helpPrimaryMenu, helpSliderRange,
  helpSub, helpWrap, parseHelpMenu, parseHelpPage, parseHelpTexts } from '../src/view/help/index.ts';
import { fakeFont, HAS_HELP, helpOpenAt, helpRes } from './lib/help96.ts';

const bytes = (s: string) => Uint8Array.from(s, c => c.charCodeAt(0));
const encrypt = (s: string) => new Uint8Array([...bytes(RSA_MAGIC), ...rsaXor(bytes(s))]);

describe('файлы справки: расшифровка и разбор', () => {
  it('RSA4096: тело XOR двумя ключами по позиции, расшифровка — через Resources (в рантайме, из файлов пользователя)', async () => {
    const text = 'menu_a a.cfg\r\nmenu_b b.cfg\n', file = encrypt(text);
    expect(String.fromCharCode(...file)).not.toContain('menu_a');
    expect(String.fromCharCode(...parseTextFile(file).data)).toBe(text);
    const res = new Resources({ read: async p => { if (p !== HELP_PMENU) throw new Error(p); return file; } });
    await res.load([HELP_PMENU]);
    expect(helpLines(res.text(HELP_PMENU))).toEqual(['menu_a a.cfg', 'menu_b b.cfg', '', '']);
  });
  it('строки: CountLines + 1 раз ReadLine — без перевода строки в конце последняя видна; CR выброшен', () => {
    expect(helpLines(bytes('a\r\nb'))).toEqual(['a', 'b']);
    expect(helpLines(bytes('a\nb\n'))).toEqual(['a', 'b', '', '']);
  });
  it('help.txt: ключ:текст, комментарии, двоеточие в тексте, первый одноимённый', () => {
    const t = parseHelpTexts(['# c', '', 'k:One two', 'x:a:b', 'k:other', 'noval:']);
    expect([...t]).toEqual([['k', 'One two'], ['x', 'a:b']]);
    expect(parseHelpMenu(['k  dir/f.cfg extra', 'alone', ''], t)).toEqual([{ label: 'k', text: 'One two', file: 'dir/f.cfg' }]);
  });
  it('страница: все команды; строки, где оригинал делает Fatal, — в errors', () => {
    const { commands, errors } = parseHelpPage(['btext a.txt center red', '\ttextb b.txt', 'bitmap p.raw right', 'bitmap q.raw 15', 'space 20', 'label L', 'link lk 2 3 u.cfg L', '',
      'text', 'text a.txt big', 'space 0', 'jump x']);
    expect(commands).toEqual([
      { type: 'text', file: 'a.txt', big: true, beside: false, align: 'center', color: 4 }, // число: red
      { type: 'text', file: 'b.txt', big: false, beside: true, align: 'left', color: 9 }, // число: по умолчанию
      { type: 'bitmap', file: 'p.raw', at: 'right' }, { type: 'bitmap', file: 'q.raw', at: 15 }, { type: 'space', h: 20 },
      { type: 'label', name: 'L' }, { type: 'link', label: 'lk', menu: 2, sub: 3, file: 'u.cfg', to: 'L' },
    ]);
    expect(errors).toHaveLength(4); // число: четыре последние строки
  });
});

describe('вёрстка', () => {
  const font = fakeFont({ a: 4 }); // пробел — ширина 'a'
  it('перенос cVOText: пробел шириной «a», выравнивания, абзацы, слово длиннее строки', () => {
    const L = (s: string, w: number, al: Parameters<typeof helpWrap>[2] = 'left') => helpWrap(s, w, al, font).map(l => [l.x, l.gap, l.words.map(x => x.s).join(' ')]);
    expect(L('bb cc dd', 24)).toEqual([[0, 4, 'bb cc'], [0, 4, 'dd']]); // 10 + 4 + 10 = 24 влезает
    expect(L('bb cc dd', 23)).toEqual([[0, 4, 'bb'], [0, 4, 'cc'], [0, 4, 'dd']]);
    expect(L('bb cc dd', 30, 'right')).toEqual([[6, 4, 'bb cc'], [20, 4, 'dd']]);
    expect(L('bb cc dd', 30, 'center')).toEqual([[3, 4, 'bb cc'], [10, 4, 'dd']]);
    expect(L('bb cc dd', 30, 'justify')).toEqual([[0, 10, 'bb cc'], [0, 4, 'dd']]); // последняя — влево
    expect(L('bb\n\n cc\n', 30)).toEqual([[0, 4, 'bb'], [0, 4, ''], [0, 4, 'cc']]);
    expect(L('bbbbb', 10)).toEqual([[0, 4, ''], [0, 4, 'bbbbb']]);
  });
  it('главное меню: два ряда по половине ширины, крайние — по краям, остаток поровну (FUN_08134460)', () => {
    const it4 = ['bbbb', 'bb', 'bbb', 'bbb'].map(text => ({ label: text, text, file: '' }));
    const m = helpPrimaryMenu(it4, font);
    expect(m.map(i => [i.rect.x - HELP_MENU.x, i.rect.y - HELP_MENU.y, i.rect.w])).toEqual([[0, 0, 20], [500, 0, 10], [0, 25, 15], [495, 25, 15]]);
    expect(helpPrimaryMenu(it4.slice(0, 1), font)[0]!.rect.x).toBe(HELP_MENU.x + 245); // число: (510 − 20) >> 1
  });
  it('страница: элементы друг под другом, «b» — рядом с последним (справа вычитается высота — как в оригинале), высота ≥ поля', async () => {
    const res = fakeRes({ 'pic.raw': [100, 40], 'wide.raw': [300, 40] });
    await res.load(FAKE_BASE);
    const el = (l: string[]) => helpPageLayout(res, parseHelpPage(l).commands, new Map()).elements.map(e => [e.kind, e.x, e.y, e.w]);
    await res.load(['data/help/bitmaps/pic.raw', 'data/help/bitmaps/wide.raw', 'T/a.txt']);
    expect(el(['space 7', 'bitmap pic.raw', 'textb a.txt', 'text a.txt'])).toEqual([['space', 0, 0, 1], ['bitmap', 0, 7, 100], ['text', 110, 7, 402 - 0 - 40 - 20], ['text', 10, 47, 382]]);
    expect(el(['bitmap wide.raw right', 'textb a.txt'])).toEqual([['bitmap', 102, 0, 300], ['text', 10, 0, 82]]);
    expect(el(['bitmap pic.raw center', 'bitmap pic.raw 33'])).toEqual([['bitmap', 151, 0, 100], ['bitmap', 33, 40, 100]]);
    expect(helpPageLayout(res, parseHelpPage(['space 400']).commands, new Map()).h).toBe(400);
    const miss = helpPageLayout(res, parseHelpPage(['text no.txt', 'space 5']).commands, new Map());
    expect([miss.h, miss.elements.length, miss.errors]).toEqual([HELP_FIELD.h, 1, ['нет файла T/no.txt']]);
  });
});

// ---------------------------------------------------------------- ресурсы-заглушка: размеры картинок — как у игры, тексты — свои
const FAKE_BASE = [LOCALE_SDB, ...Object.values(HELP_GFX), ...Object.values(HELP_FONTS)];
function fakeRes(bitmaps: Record<string, [number, number]> = {}, texts: Record<string, string> = {}): Resources {
  const size: Record<string, [number, number]> = { [HELP_GFX.main]: [668, 515], [HELP_GFX.button]: [120, 34], [HELP_GFX.pressed]: [120, 34], [HELP_GFX.bg]: [402, 331], [HELP_GFX.track]: [20, 337], [HELP_GFX.knob]: [20, 16], [HELP_GFX.link]: [10, 10] }; // число: размеры menugfx
  for (const [k, v] of Object.entries(bitmaps)) size[`data/help/bitmaps/${k}`] = v;
  const res = new Resources({ read: async () => new Uint8Array() });
  const cache = (res as unknown as { cache: Map<string, unknown> }).cache;
  res.load = async paths => { for (const p of paths) {
    if (p === LOCALE_SDB) cache.set(p, { entries: [{ key: 'help_text_base_dir', text: 'T/' }] });
    else if (size[p]) { const [width, height] = size[p]!; cache.set(p, { width, height, pixels: new Uint8Array(width * height), pal: new Uint16Array(256) }); }
    else if (p.endsWith('.mft')) cache.set(p, fakeFont({ a: 4 }));
    else cache.set(p, bytes(texts[p] ?? 'bb cc'));
  } };
  return res;
}

const key = (code: number, qualifier = 0): InputEvent => ({ kind: 'key', code, qualifier });
const DOWN = 0x34, UP = 0x32, PGUP = 0x5f, PGDN = 0x60, LEFT = 0x35, RIGHT = 0x33, ESC = 1; // число: eKeyCode
type Pt = { x: number; y: number };
const mid = (r: { x: number; y: number; w: number; h: number }): Pt => ({ x: r.x + (r.w >> 1), y: r.y + (r.h >> 1) });
const click = (h: Help, p: Pt, res: Resources): Help | null => {
  let n: Help | null = h;
  for (const e of [{ kind: 'move', ...p }, { kind: 'down', ...p, button: 0 }, { kind: 'up', ...p, button: 0 }] as InputEvent[]) n = n && helpInput(n, e, res);
  return n;
};
const btn = (id: string): Pt => { const b = HELP_BUTTONS.find(k => k.id === id)!; return { x: b.x + 60, y: b.y + 17 }; }; // число: середина 120×34

describe('ввод: меню, история, ссылки, прокрутка (синтетические файлы)', () => {
  const C = 'data/help/config/';
  const setup = async () => {
    const res = fakeRes({}, { 'T/help.txt': 'mA:AAA\nmB:BBB\nsA:one\nsB:two\nlk:go', [HELP_PMENU]: 'mA A.cfg\nmB B.cfg', [`${C}A.cfg`]: 'sA A/1.cfg\nsB A/2.cfg', [`${C}B.cfg`]: 'sA B/1.cfg',
      [`${C}A/1.cfg`]: 'space 1331', [`${C}A/2.cfg`]: 'link lk 1 0 B/1.cfg here', [`${C}B/1.cfg`]: 'space 500\nlabel here\nspace 900' });
    await res.load([...FAKE_BASE, HELP_PMENU, 'T/help.txt', ...['A', 'B', 'A/1', 'A/2', 'B/1'].map(f => `${C}${f}.cfg`)]);
    return res;
  };
  const sub = (h: Help, res: Resources, i: number) => mid(helpSub(res, h.sub)[i]!.rect);
  const show = (h: Help | null) => h && [h.menu, h.subSel, h.page?.slice(C.length) ?? null, h.y];

  it('пункт — на нажатие, повторный щелчок отжимает; новый раздел закрывает страницу', async () => {
    const res = await setup(), m = helpMenu(res).map(i => mid(i.rect));
    let h = helpStart();
    const d = helpInput(helpInput(h, { kind: 'move', ...m[0]! }, res)!, { kind: 'down', ...m[0]!, button: 0 }, res)!;
    expect(show(d)).toEqual([0, null, null, 0]);
    h = click(h, m[0]!, res)!; h = click(h, sub(h, res, 0), res)!;
    expect(show(h)).toEqual([0, 0, 'A/1.cfg', 0]);
    expect(show(click(h, sub(h, res, 0), res))).toEqual([0, null, null, 0]);
    expect(show(click(h, m[1]!, res))).toEqual([1, null, null, 0]);
    expect(show(click(h, m[0]!, res))).toEqual([null, null, null, 0]);
  });
  it('BACK / FWD: место прокрутки помнится; новый щелчок отрезает хвост; назад с начала — пустое оглавление', async () => {
    const res = await setup(), m = helpMenu(res).map(i => mid(i.rect));
    let h = click(helpStart(), m[0]!, res)!; h = click(h, sub(h, res, 0), res)!;
    h = helpInput(h, key(PGDN), res)!; h = click(h, m[1]!, res)!;
    h = click(h, btn('help-back'), res)!;
    expect(show(h)).toEqual([0, 0, 'A/1.cfg', -301]); // число: 331 − 30
    h = helpInput(h, key(LEFT), res)!; expect(show(h)).toEqual([0, null, null, 0]);
    h = helpInput(h, key(LEFT), res)!; h = helpInput(h, key(LEFT), res)!; expect(show(h)).toEqual([null, null, null, 0]);
    for (let i = 0; i < 5; i++) h = helpInput(h, key(RIGHT), res)!;
    expect(show(h)).toEqual([1, null, null, 0]);
    h = helpInput(h, key(LEFT), res)!; h = click(h, sub(h, res, 1), res)!;
    expect(show(helpInput(h, key(RIGHT), res))).toEqual([0, 1, 'A/2.cfg', 0]); // хвоста нет
  });
  it('ссылка: раздел, пункт, страница и прокрутка к метке; назад — где была', async () => {
    const res = await setup();
    let h = click(helpStart(), mid(helpMenu(res)[0]!.rect), res)!; h = click(h, sub(h, res, 1), res)!;
    h = click(h, { x: HELP_FIELD.x + 15, y: HELP_FIELD.y + 5 }, res)!;
    expect(show(h)).toEqual([1, 0, 'B/1.cfg', -500]);
    expect(show(helpInput(h, key(LEFT), res))).toEqual([0, 1, 'A/2.cfg', 0]);
  });
  it('прокрутка: стрелки 10, страницы 301, границы, модификаторы не важны; ползунок — trunc(320·y / (331 − H))', async () => {
    const res = await setup();
    const p = await (async () => ({ menu: 0, sub: `${C}A.cfg`, subSel: 0, page: `${C}A/1.cfg`, y: 0 }))(); // H = 1331, ход 1000
    let h = helpAt(p, res);
    h = helpInput(h, key(DOWN, 1), res)!; expect([h.y, h.value]).toEqual([-10, 3]); // число: 320·10/1000 = 3,2
    h = helpInput(h, key(UP), res)!; h = helpInput(h, key(UP), res)!; expect(h.y).toBe(0);
    for (let i = 0; i < 4; i++) h = helpInput(h, key(PGDN), res)!;
    expect([h.y, h.value, helpKnobY(res, h.value)]).toEqual([-1000, 320, 321]); // число: до низа дорожки 337 − 16
    h = helpInput(h, key(PGUP), res)!; expect(h.y).toBe(-699);
    expect(helpSliderRange(res)).toBe(320); // число: 337 − 16 − 1
  });
  it('бегунок: берётся в своём прямоугольнике, тянет страницу; щелчок по дорожке — ничего; колесо — поле и дорожка', async () => {
    const res = await setup(), p = { menu: 0, sub: `${C}A.cfg`, subSel: 0, page: `${C}A/1.cfg`, y: 0 };
    const at = { x: HELP_SLIDER.x + 10, y: HELP_SLIDER.y + 8 };
    let h = helpAt(p, res);
    h = helpInput(h, { kind: 'down', ...at, button: 0 }, res)!;
    h = helpInput(h, { kind: 'move', x: at.x + 200, y: at.y + 100 }, res)!;
    expect(h.y).toBe(-309); // число: значение ⌊⌊100·65535/321⌋·320/65535⌋ = 99; −1000·99/320 − 0,5 к нулю
    h = helpInput(h, { kind: 'move', x: at.x, y: at.y + 9000 }, res)!; expect(h.y).toBe(-1000);
    h = helpInput(h, { kind: 'up', ...at, button: 0 }, res)!;
    expect(helpInput(h, { kind: 'move', ...at }, res)!.y).toBe(-1000);
    expect(click(helpAt(p, res), { x: at.x, y: at.y + 200 }, res)!.y).toBe(0);
    expect(helpWheel(helpAt(p, res), HELP_FIELD.x + 5, HELP_FIELD.y + 5, 48, res)!.y).toBe(-48);
    expect(helpWheel(helpAt(p, res), 5, 5, 48, res)).toBeNull();
    expect(helpScroll(helpAt(p, res), -50, res).y).toBe(-50);
  });
  it('выход: Escape сразу, Exit — при отпускании; с модификатором Escape — ничего', async () => {
    const res = await setup(), h = helpStart();
    expect(helpInput(h, key(ESC), res)).toBeNull();
    expect(helpInput(h, key(ESC, 1), res)).not.toBeNull();
    const d = helpInput(h, { kind: 'down', ...btn('help-exit'), button: 0 }, res)!;
    expect(helpView(d, res).pressed).toBe('help-exit');
    expect(click(h, btn('help-exit'), res)).toBeNull();
  });
});

describe.skipIf(!HAS_HELP)('файлы игры: все разделы и страницы', () => {
  it('8 разделов в два ряда, 28 страниц; все их файлы есть, ошибок разбора нет, текст в границах поля', async () => {
    const res = await helpRes(), m = helpMenu(res);
    expect([m.length, m.filter(i => i.rect.y === HELP_MENU.y).length]).toEqual([8, 4]);
    let pages = 0, pics = 0, links = 0;
    for (const [i, it] of m.entries()) {
      expect(it.text).toMatch(/\S/);
      const { sub } = await helpOpenAt(res, i, null);
      for (const j of helpSub(res, sub).keys()) {
        const { page, missing } = await helpOpenAt(res, i, j), p = helpPage(res, page)!;
        expect(missing, page!).toEqual([]); expect(p.errors, page!).toEqual([]);
        pages++;
        for (const e of p.elements) {
          if (e.kind === 'bitmap') pics++;
          if (e.kind === 'link') links++;
          if (e.kind === 'text') for (const l of e.lines) expect(l.words.reduce((a, w) => a + w.w, 0)).toBeLessThanOrEqual(e.w);
        }
      }
    }
    expect([pages, links]).toEqual([28, 0]); // ссылок (link) в данных игры нет — research.md §3
    expect(pics).toBeGreaterThan(100);
    expect(helpSub(res, (await helpOpenAt(res, 0, null)).sub).map(s => s.text)).toContain('Hotkeys');
  });
});
