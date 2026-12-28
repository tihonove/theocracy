// Этап 102, замечания 72 и 73: строка входа на виду (launcher/account.ts) во всех состояниях облака; кнопка Google — по
// правилам Google (google-button.ts); подпись «кто вошёл» из ID-токена (platform/cloud/who.ts). Идёт без файлов игры (CI-набор).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { googleButton } from '../src/app/google-button.ts';
import { accountHtml, accountKind, launcherCloudView, type AccountKind } from '../src/app/launcher/account.ts';
import type { GisState } from '../src/platform/cloud/gis.ts';
import type { CloudStatus } from '../src/platform/cloud/sync.ts';
import { whoOf } from '../src/platform/cloud/who.ts';

const S = (o: Partial<CloudStatus> = {}): CloudStatus => ({ signedIn: false, who: null, needLogin: false, busy: false, lastSync: null, error: null, retryAt: null, issues: [], backups: [], ...o });
const G: GisState = { loading: false, error: null, shown: false };
const IN = { signedIn: true, who: 'test.player@example.com', lastSync: '2026-12-25T09:00:00Z' };
const OFF = 'can’t reach the cloud server (are you offline?) — will retry later';
const ISSUE = { slot: 1, kind: 'conflict' as const, local: null, cloud: null };
const acts = (html: string) => [...html.matchAll(/data-act="([^"]+)"/g)].map(m => m[1]);
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));

const STATES: [AccountKind, CloudStatus, GisState, string[]][] = [
  ['out', S(), G, ['signin']],
  ['loading', S(), { ...G, loading: true }, ['signin']],
  ['loading', S({ busy: true }), G, ['signin']], // окно Google отдало токен, сервер отвечает
  ['gis-error', S(), { ...G, error: 'no response' }, ['signin']],
  ['gis-blocked', S(), { ...G, blocked: true }, ['signin']],
  ['gis-press', S(), { ...G, shown: true }, []], // рядом — родная кнопка Google
  ['expired', S({ needLogin: true, error: 'your sign-in has expired — please sign in again' }), G, ['signin']],
  ['signin-error', S({ error: 'Google did not confirm your sign-in' }), G, ['details', 'signin']],
  ['busy', S({ ...IN, busy: true, error: OFF }), G, ['signout']],
  ['error', S({ ...IN, error: OFF, issues: [ISSUE] }), G, ['details', 'signout']],
  ['issues', S({ ...IN, issues: [ISSUE] }), G, ['details', 'signout']],
  ['synced', S(IN), G, ['signout']],
  ['never', S({ signedIn: true }), G, ['signout']],
];

describe('строка входа (замечание 73)', () => {
  for (const [kind, s, g, want] of STATES) it(`${kind}${s.busy ? ' (занято)' : ''}: состояние, кнопки, подписи по-английски`, () => {
    expect(accountKind(s, g)).toBe(kind);
    const page = accountHtml(s, g, 'p-saves'), launcher = accountHtml(s, g, 'ln-sec-saves');
    for (const h of [page, launcher]) { expect(acts(h)).toEqual(want); expect(h).toContain(`data-kind="${kind}"`); expect(text(h)).not.toMatch(/undefined|\{\w+\}|acc\./); }
    expect(text(launcher)).not.toMatch(/[\u0400-\u04FF]/);
    if (want.includes('details')) expect(page + launcher).toMatch(/href="#p-saves".*href="#ln-sec-saves"/s);
  });
  it('кто вошёл — почта (экранируется); неизвестно (вошли до этапа 102) — «signed in»; время сверки; сколько слотов ждёт', () => {
    expect(accountHtml(S(IN), G, 'x')).toMatch(/acc-who" title="test.player@example.com">test.player@example.com</);
    expect(accountHtml(S({ ...IN, who: '<b>' }), G, 'x')).toContain('>&#60;b&#62;<');
    expect(accountHtml(S({ ...IN, who: null }), G, 'x')).toContain('>signed in<');
    expect(accountHtml(S(IN), G, 'x')).toMatch(/saves synced · 2026-12-25 \d\d:00/);
    expect(accountHtml(S({ ...IN, issues: [ISSUE, { ...ISSUE, slot: 2 }] }), G, 'x')).toContain('need attention: 2');
    expect(accountHtml(S({ ...IN, error: OFF }), G, 'x')).toMatch(/title="can’t reach the cloud server/);
  });
  it('вид лаунчера: подробности — в «Сохранениях»', () => {
    const v = launcherCloudView();
    expect([v.keepFocus, text(v.html(S(), G)).trim()]).toEqual([true, 'Sign in with Google']);
    expect(v.account(S({ ...IN, error: OFF }), G)).toContain('#ln-sec-saves');
    expect(v.confirm).toContain('cannot be undone');
  });
});

describe('кнопка Google (замечание 72): правила вида', () => {
  it('знак «G» — четыре стандартных цвета, 20×20 без искажения; надпись рядом; занята — aria-disabled', () => {
    const h = googleButton('Sign in with Google');
    expect([...h.matchAll(/fill="(#\w+)"/g)].map(m => m[1])).toEqual(['#4285F4', '#34A853', '#FBBC04', '#E94235']);
    expect(h).toContain('viewBox="10 10 20 20" width="20" height="20"');
    expect(h).toContain('<span>Sign in with Google</span>');
    expect(h).not.toContain('aria-disabled');
    expect(googleButton('x', true)).toContain('aria-disabled="true"');
  });
  it('цвета светлой темы, рамка, отступы', () => {
    const css = readFileSync(new URL('../src/app/launcher/theme.css', import.meta.url), 'utf8').match(/^\.g-btn \{[^}]*\}/m)![0];
    for (const x of ['color: #1f1f1f', 'background: #fff', '1px solid #747775', 'padding: 0 12px', 'gap: 10px', '500 14px/20px']) expect(css).toContain(x);
  });
});

describe('кто вошёл (who.ts)', () => {
  const jwt = (p: unknown) => `h.${Buffer.from(JSON.stringify(p)).toString('base64url')}.s`;
  it('почта, без неё — имя (UTF-8); ничего или не JWT — null', () => {
    expect(whoOf(jwt({ email: 'a@example.com', name: 'A' }))).toBe('a@example.com');
    expect(whoOf(jwt({ name: 'Тестовый Игрок ÿ?>' }))).toBe('Тестовый Игрок ÿ?>');
    for (const x of [jwt({ sub: '1', email: 5, name: ' ' }), 'credential', 'a.%%%.c', '']) expect(whoOf(x)).toBeNull();
  });
});
