// Этап 67 (критерий 3): почта и имя из ID-токена Google не уходят дальше самого входа. Подставной «Google» (tests/lib/cloud-server.ts
// testIdp) выдаёт ID-токены, как настоящий: с почтой, именем и картинкой в полезной нагрузке; настоящий сервер этапа 65 их
// принимает. Клиент (вход, сохранение, сверка, второе устройство, конфликт, выход, удаление аккаунта) — все запросы записаны:
// почта, имя, картинка, sub Google не появляются ни в одном запросе (адрес, заголовки, тело), кроме тела самого входа
// ({"credential": …} — и больше ничего). Этап 102 (замечание 73, «кто вошёл»): почта — и только она — показывается игроку и лежит
// в записи входа этого браузера до выхода; JWT разбирает одно место — who.ts. Страница — tests/e2e/cloud67-sync.spec.ts.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cloudServer, testIdp, type CloudServer, type Idp } from '../lib/cloud-server.ts';
import { CloudSync, type LocalSlots } from '../../src/platform/cloud/sync.ts';
import { cloudConfig, CLOUD_KEYS } from '../../src/platform/cloud/config.ts';
import { memoryKv } from '../../src/platform/cloud/kv.ts';
import type { FetchFn } from '../../src/platform/cloud/api.ts';

const EMAIL = 'secret.player.67@example.com', NAME = 'Тайный Игрок Шестьдесят Семь', PICTURE = 'https://example.com/p67.jpg', SUB = '106767676767676767';
const SECRETS = [EMAIL, NAME, PICTURE, SUB, 'secret.player', 'Тайный'];
const enc = (s: string) => new TextEncoder().encode(s);

let idp: Idp, srv: CloudServer;
beforeAll(async () => {
  idp = await testIdp({ email: EMAIL, email_verified: true, name: NAME, given_name: 'Тайный', family_name: 'Игрок', picture: PICTURE });
  srv = await cloudServer(idp, { RATE_LOGIN_BURST: '1000' });
});
afterAll(async () => { await srv?.stop(); await idp?.close(); });

interface Sent { method: string; url: string; headers: string; body: string }

function device() {
  const sent: Sent[] = [], kv = memoryKv(), data = new Map<number, Uint8Array>();
  const slots: LocalSlots = { count: 10, read: async n => data.get(n), replace: async (n, _e, b) => { data.set(n, b); return { ok: true, now: b }; }, label: () => 'Метка', writeBackup: async () => {} };
  const f: FetchFn = async (url, init) => {
    const body = init?.body === undefined ? '' : typeof init.body === 'string' ? init.body : new TextDecoder().decode(init.body as Uint8Array);
    sent.push({ method: init?.method ?? 'GET', url, headers: JSON.stringify(init?.headers ?? {}), body });
    return fetch(url, init);
  };
  const sync = new CloudSync({ config: cloudConfig({ VITE_CLOUD_API: srv.url }), fetch: f, kv, slots });
  return { sent, kv, data, sync };
}

describe('приватность: почта и имя из ID-токена', () => {
  it('ID-токен подставного Google действительно несёт почту и имя (иначе тест ничего не проверяет)', async () => {
    const payload = JSON.parse(Buffer.from((await idp.credential(SUB)).split('.')[1], 'base64url').toString()) as Record<string, unknown>;
    expect(payload).toMatchObject({ email: EMAIL, name: NAME, picture: PICTURE, sub: SUB });
  });

  it('ни в одном запросе (кроме тела входа); в браузере — только почта, в записи входа, до выхода', async () => {
    const a = device(), b = device();
    a.data.set(0, enc('save-0'));
    const credA = await idp.credential(SUB), credB = await idp.credential(SUB);
    await a.sync.signIn(credA);
    expect(a.sync.status()).toMatchObject({ signedIn: true, error: null, who: EMAIL });
    expect([...a.kv.data].filter(([, v]) => v.includes(EMAIL)).map(([k]) => k)).toEqual([CLOUD_KEYS.session]);
    const kept = [...a.kv.data.values()].join('\n') + JSON.stringify(a.sync.status());
    for (const s of [NAME, PICTURE, SUB, 'Тайный', credA]) expect(kept.includes(s), s).toBe(false);
    a.data.set(1, enc('save-1')); await a.sync.slotSaved(1);
    await b.sync.signIn(credB);
    a.data.set(1, enc('a-2')); await a.sync.slotSaved(1);
    b.data.set(1, enc('b-2')); await b.sync.slotSaved(1);
    expect(b.sync.status().issues.map(i => i.kind)).toEqual(['conflict']);
    await b.sync.keepMine(1);
    await a.sync.sync();
    await b.sync.signOut();
    await a.sync.deleteAccount();
    const all = [...a.sent, ...b.sent];
    expect(all.length).toBeGreaterThan(10);
    const logins = all.filter(r => r.url.endsWith('/v1/auth/google'));
    expect(logins.map(r => r.body)).toEqual([JSON.stringify({ credential: credA }), JSON.stringify({ credential: credB })]);
    for (const r of all) {
      const text = `${r.method} ${r.url} ${r.headers} ${logins.includes(r) ? '' : r.body}`;
      for (const s of SECRETS) expect(text.includes(s), `${s} в ${r.method} ${r.url}`).toBe(false);
      for (const c of [credA, credB]) if (!logins.includes(r)) expect(text.includes(c), `ID-токен в ${r.method} ${r.url}`).toBe(false);
    }
    for (const d of [a, b]) { // вышел / удалил аккаунт — почты в браузере больше нет
      const stored = [...d.kv.data.values()].join('\n') + JSON.stringify(d.sync.status());
      for (const s of [...SECRETS, credA, credB]) expect(stored.includes(s), s).toBe(false);
    }
  });

  it('код модуля облака JWT не разбирает (кроме who.ts — подпись «кто вошёл»): нет atob/base64url/разбора частей токена; credential только уходит в POST /v1/auth/google', () => {
    const dir = new URL('../../src/platform/cloud/', import.meta.url).pathname;
    const src = readdirSync(dir).filter(f => f.endsWith('.ts') && f !== 'who.ts').map(f => readFileSync(join(dir, f), 'utf8')).join('\n');
    expect(src).not.toMatch(/\batob\b|base64|\bBuffer\b|\.split\(['"]\.['"]\)/);
    expect(src).not.toMatch(/\b(email|given_name|family_name|picture)\b/);
    expect([...src.matchAll(/credential/g)].length).toBeGreaterThan(0);
    expect(src).toContain("JSON.stringify({ credential })");
  });
});
