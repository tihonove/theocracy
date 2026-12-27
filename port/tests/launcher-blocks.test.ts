// Этап 102: вид блоков «Облако» и «Музыка» на лаунчере (src/app/launcher/blocks.ts) — по каждому состоянию облака (не вошёл,
// грузится вход, ошибка входа, вошёл, синхронизация, ошибка сервера, конфликт / удалён / повреждён / велик, резерв) и отчёту
// музыки: подписи на языке страницы (en — без кириллицы), нет дублей «необязательно…», кнопки — с теми же data-act, что у страницы
// игры (логика cloud-page.ts); все тексты ошибок sync.ts узнаются. Плюс контраст мелкого текста лаунчера и страницы игры (theme.css).
// Идёт без файлов игры (CI-набор).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cloudErrorText, cloudHtml, DEMO_MUSIC, DEMO_VIDEOS, launcherMusicView, musicReportView, videosHtml, whenText } from '../src/app/launcher/blocks.ts';
import { t } from '../src/app/launcher/i18n.ts';
import { STONE_LUMA } from '../src/app/launcher/native.ts';
import { MUSIC_VIEW_RU } from '../src/app/music-page.ts';
import { musicReportHtml } from '../src/app/music.ts';
import type { GisState } from '../src/platform/cloud/gis.ts';
import { CloudError } from '../src/platform/cloud/api.ts';
import { errorText, type CloudStatus } from '../src/platform/cloud/sync.ts';

const S = (o: Partial<CloudStatus> = {}): CloudStatus => ({ signedIn: false, who: null, needLogin: false, busy: false, lastSync: null, error: null, retryAt: null, issues: [], backups: [], ...o });
const G: GisState = { loading: false, error: null, shown: false };
const CYR = /[А-Яа-яЁё]/;
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
const acts = (html: string) => [...html.matchAll(/data-act="([^"]+)"/g)].map(m => m[1]);
const LOCAL = { size: 120_000, label: 'Main line', savedAt: '2026-12-20T10:05:00Z' };
const CLOUD = { slot: 2, size: 130_000, version: 'v2', label: 'Other PC', updatedAt: '2026-12-21T11:00:00Z' };

const STATES: [string, CloudStatus, typeof G][] = [
  ['не вошёл', S(), G],
  ['грузится вход Google', S(), { ...G, loading: true }],
  ['окно Google не дали открыть', S(), { ...G, blocked: true }],
  ['вход Google не загрузился', S(), { ...G, error: 'net::ERR_FAILED' }],
  ['вход истёк', S({ needLogin: true, error: errorText(new CloudError(401, 'unauthorized', '')) }), G],
  ['вошёл', S({ signedIn: true, lastSync: '2026-12-25T09:00:00Z' }), G],
  ['синхронизация', S({ signedIn: true, busy: true }), G],
  ['сервер недоступен', S({ signedIn: true, error: errorText(new CloudError(0, 'network', '')) }), G],
  ['конфликт и прочее', S({ signedIn: true, lastSync: '2026-12-25T09:00:00Z', issues: [
    { slot: 2, kind: 'conflict', local: LOCAL, cloud: CLOUD }, { slot: 3, kind: 'deleted', local: LOCAL, cloud: null },
    { slot: 4, kind: 'broken', local: LOCAL, cloud: null }, { slot: 5, kind: 'too_large', local: LOCAL, cloud: null }],
  backups: [{ slot: 2, savedAt: '2026-12-25T09:10:00Z' }] }), G],
];

describe('блок «Облако» лаунчера', () => {
  for (const [name, s, g] of STATES) {
    it(`${name}: ru и en — подписи на своём языке, без «необязательно» (оно — над блоком)`, () => {
      const ru = cloudHtml('ru', s, g), en = cloudHtml('en', s, g);
      expect(text(en)).not.toMatch(CYR);
      expect(text(ru)).not.toMatch(/необязательно/);
      expect(acts(ru)).toEqual(acts(en)); // те же кнопки
    });
  }
  it('кнопки — те же data-act, что обрабатывает cloud-page.ts (signin, sync, signout, delete, keep, take, backup)', () => {
    expect(acts(cloudHtml('en', S(), G))).toEqual(['signin']);
    expect(acts(cloudHtml('en', S(), { ...G, loading: true }))).toEqual(['signin']);
    expect(cloudHtml('en', S(), { ...G, loading: true })).toContain('data-act="signin" aria-disabled="true"'); // пока грузится — на месте, но не нажимается
    expect(acts(cloudHtml('en', S({ signedIn: true }), G))).toEqual(['sync', 'signout', 'delete']);
    const all = cloudHtml('ru', STATES[8][1], G);
    expect(acts(all)).toEqual(['sync', 'signout', 'delete', 'keep', 'take', 'keep', 'keep', 'backup']);
    expect(all).toContain('id="cloud-issues"');
    expect(all).toContain('class="cloud-conflict"');
    expect(text(all)).toContain('Main line');
    expect(text(all)).toContain('Other PC');
  });
  it('состояние — id страницы игры: cloud-state, cloud-sync, cloud-error', () => {
    const on = cloudHtml('ru', S({ signedIn: true, lastSync: '2026-12-25T09:00:00Z' }), G);
    expect(on).toMatch(/id="cloud-state">вход выполнен</);
    expect(on).toMatch(/id="cloud-sync">синхронизировано: 2026-12-25 \d\d:00</);
    expect(cloudHtml('en', S({ signedIn: true, busy: true }), G)).toMatch(/id="cloud-sync">syncing…</);
    expect(cloudHtml('en', STATES[7][1], G)).toMatch(/id="cloud-error"[^>]*>the cloud server is unreachable/);
  });
  it('все тексты ошибок sync.ts errorText узнаются по-английски', () => {
    const errs = [new CloudError(0, 'network', ''), new CloudError(400, 'invalid_google_token', ''), new CloudError(401, 'x', ''),
      new CloudError(502, 'google_unavailable', ''), new CloudError(429, 'x', '', { retryAfter: 5 }), new CloudError(507, 'x', ''),
      new CloudError(500, 'x', ''), new CloudError(403, 'x', '')];
    for (const e of errs) expect(cloudErrorText('en', errorText(e)), errorText(e)).not.toBe(t('en', 'cloud.err.other'));
    expect(cloudErrorText('en', errorText(new Error('boom')))).toBe(t('en', 'cloud.err.other'));
    expect(cloudErrorText('ru', 'как есть')).toBe('как есть');
  });
  it('время — местное «гггг-мм-дд чч:мм»; мусор — нет', () => {
    expect(whenText('2026-12-25T09:00:00Z')).toMatch(/^2026-12-25 \d\d:00$/);
    expect(whenText(null)).toBeNull();
    expect(whenText('мусор')).toBeNull();
  });
});

describe('блок «Музыка» лаунчера', () => {
  const R = { tracks: [2, 3, 4, 5, 6, 7, 8].map(n => ({ track: n, status: n < 5 ? 'ok' as const : 'missing' as const })), ok: [2, 3, 4], approx: [], mismatched: [], missing: [5, 6, 7, 8], complete: false };
  it('отчёт: «есть N из 7», плашка на дорожку; en — без кириллицы', () => {
    const en = musicReportView('en', R);
    expect(en).toMatch(/id="music-summary" data-have="3" data-total="7"/);
    expect(text(en)).toContain('3 of 7 present');
    expect(text(en)).not.toMatch(CYR);
    expect(en.match(/data-track=/g)).toHaveLength(7);
    const full = musicReportView('ru', { ...R, ok: [2, 3, 4, 5, 6, 7, 8], missing: [], complete: true, tracks: R.tracks.map(x => ({ ...x, status: 'ok' as const })) });
    expect(text(full)).toContain('все дорожки на месте');
  });
  it('разметка блока несёт id, на которые опирается music-page.ts; en — без кириллицы; «музыки нет» не дублируется строкой', () => {
    for (const lang of ['ru', 'en'] as const) {
      const v = launcherMusicView(lang, 'user');
      const html = v.html(true, '');
      for (const id of ['music-origin', 'music-report', 'music-pick', 'music-forget', 'music-progress']) expect(html).toContain(`id="${id}"`);
      if (lang === 'en') { expect(text(html)).not.toMatch(CYR); expect(v.origin('музыки нет', [])).not.toMatch(CYR); }
      expect(v.noMusic('музыки нет', 'user')).toBe('');
      expect(launcherMusicView(lang, 'server').html(false, v.origin('x', [2, 3]))).toContain('2, 3');
    }
  });
  it('страница игры — прежний русский блок (вид по умолчанию)', () => {
    expect(MUSIC_VIEW_RU.html(true, '')).toContain('Музыка (необязательно)');
    expect(MUSIC_VIEW_RU.origin('принесённая музыка (idb)', [2, 3])).toBe('музыка: принесённая музыка (idb); дорожки: 2, 3');
    expect(MUSIC_VIEW_RU.report(R)).toBe(musicReportHtml(R));
    expect(MUSIC_VIEW_RU.noMusic('музыки нет', 'user')).toBe('музыки нет; принести — блок «Музыка» под игрой');
  });
});

describe('строка «Ролики» раздела «Файлы игры» (videosHtml)', () => {
  it('нет библиотеки и каждое состояние хода: числа в data-*, en — без кириллицы, «Удалить ролики» — только когда они есть', () => {
    expect(videosHtml('ru', null)).toContain('data-total="0"');
    for (const [k, p] of Object.entries(DEMO_VIDEOS)) for (const lang of ['ru', 'en'] as const) {
      const h = videosHtml(lang, p);
      expect(h, k).toContain(`data-ready="${p.ready}" data-total="${p.total}"`);
      if (lang === 'en') expect(CYR.test(text(h)), `${k}: ${text(h)}`).toBe(false);
      expect(acts(h).includes('forget-video'), k).toBe(p.total > 0);
    }
    expect(text(videosHtml('ru', DEMO_VIDEOS['videos-transcoding']))).toMatch(/готово 12 из 33 · перекодирую «intro\.smk» — 37 %/);
    expect(text(videosHtml('ru', DEMO_VIDEOS['videos-copying']))).toContain('копирую 12 из 33');
    expect(text(videosHtml('en', DEMO_VIDEOS['videos-noenc']))).toContain('cannot encode');
    expect(text(videosHtml('ru', DEMO_VIDEOS['videos-errors']))).toContain('с ошибкой: 2');
  });
  it('показ «музыка есть» — все 7 дорожек на месте', () => {
    expect(musicReportView('en', DEMO_MUSIC)).toContain('data-have="7" data-total="7"');
  });
});

describe('контраст текста лаунчера и страницы игры (theme.css)', () => {
  const css = readFileSync(new URL('../src/app/launcher/theme.css', import.meta.url), 'utf8');
  const v = (name: string) => css.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, 'i'))![1];
  const lum = (hex: string) => {
    const c = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(x => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };
  const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  // чернила — на плите: средний цвет камня и утопленное поле (select)
  for (const name of ['ink', 'ink-2', 'ink-ok', 'ink-bad', 'ink-link']) {
    it(`--${name} на камне — не ниже 4.5:1`, () => {
      for (const b of [v('stone'), '#a9a287']) expect(ratio(v(name), b), `${name} на ${b}`).toBeGreaterThanOrEqual(4.5);
    });
  }
  // надписи меню и пояснения — на чёрном и на самых светлых местах туманности под ними
  for (const name of ['menu', 'menu-hi', 'pale', 'pale-2']) {
    it(`--${name} на фоне главного экрана — не ниже 4.5:1`, () => {
      for (const b of [v('night'), v('blood-lo')]) expect(ratio(v(name), b), `${name} на ${b}`).toBeGreaterThanOrEqual(4.5);
    });
  }
  it('средняя яркость --stone — та, к которой приводится родной камень (native.ts STONE_LUMA)', () => {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(v('stone').slice(i, i + 2), 16));
    expect(Math.abs(0.299 * r + 0.587 * g + 0.114 * b - STONE_LUMA)).toBeLessThan(4);
  });
});
