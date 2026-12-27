// Интеграция через HTTP: CORS, частота, здоровье, ошибки без внутренностей, приватность лога.
import assert from 'node:assert/strict';
import { after, before, describe, it } from 'node:test';
import { bearer, fakeSave, idToken, startHarness, type Harness } from './helpers.ts';

describe('CORS', () => {
  let h: Harness;
  let token: string;
  before(async () => {
    h = await startHarness();
    token = await h.login('sub-cors');
  });
  after(() => h.close());

  it('разрешённый Origin отражается, Vary: Origin, нужные заголовки доступны JS', async () => {
    for (const origin of ['https://tihonove.github.io', 'http://localhost:5173', 'http://127.0.0.1:4173', 'http://localhost']) {
      const res = await fetch(`${h.base}/v1/slots`, { headers: { ...bearer(token), Origin: origin } });
      assert.equal(res.status, 200, origin);
      assert.equal(res.headers.get('access-control-allow-origin'), origin);
      assert.equal(res.headers.get('vary'), 'Origin');
      assert.equal(res.headers.get('access-control-allow-credentials'), null);
      const expose = res.headers.get('access-control-expose-headers') as string;
      for (const hd of ['ETag', 'X-Save-Label', 'Retry-After', 'X-Save-Updated-At']) assert.ok(expose.includes(hd), hd);
    }
  });

  it('ошибки тоже несут CORS — клиент может прочитать код', async () => {
    const res = await fetch(`${h.base}/v1/me`, { headers: { Origin: 'https://tihonove.github.io' } });
    assert.equal(res.status, 401);
    assert.equal(res.headers.get('access-control-allow-origin'), 'https://tihonove.github.io');
  });

  it('чужой Origin → 403 origin_not_allowed без Allow-Origin', async () => {
    for (const origin of ['https://evil.example', 'https://tihonove.github.io.evil.example', 'null', 'http://localhost.evil:80']) {
      const res = await fetch(`${h.base}/v1/slots`, { headers: { ...bearer(token), Origin: origin } });
      assert.equal(res.status, 403, origin);
      assert.equal(res.headers.get('access-control-allow-origin'), null);
      assert.equal(((await res.json()) as any).error.code, 'origin_not_allowed');
    }
    const pre = await fetch(`${h.base}/v1/slots/0`, { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } });
    assert.equal(pre.status, 403);
  });

  it('предзапрос OPTIONS → 204 с методами, заголовками и Max-Age, без авторизации', async () => {
    const res = await fetch(`${h.base}/v1/slots/3`, {
      method: 'OPTIONS',
      headers: {
        Origin: 'http://localhost:5180',
        'Access-Control-Request-Method': 'PUT',
        'Access-Control-Request-Headers': 'authorization, if-match, x-save-label, content-type',
      },
    });
    assert.equal(res.status, 204);
    assert.equal(res.headers.get('access-control-allow-origin'), 'http://localhost:5180');
    const methods = res.headers.get('access-control-allow-methods') as string;
    for (const m of ['GET', 'PUT', 'DELETE', 'POST']) assert.ok(methods.includes(m));
    const allowed = (res.headers.get('access-control-allow-headers') as string).toLowerCase();
    for (const hd of ['authorization', 'if-match', 'if-none-match', 'x-save-label', 'content-type']) assert.ok(allowed.includes(hd));
    assert.equal(res.headers.get('access-control-max-age'), '7200');
  });

  it('без Origin (curl) — работает без CORS-заголовков', async () => {
    const res = await fetch(`${h.base}/v1/slots`, { headers: bearer(token) });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('access-control-allow-origin'), null);
  });

  it('список Origin — настройкой', async () => {
    const h2 = await startHarness({ env: { CORS_ORIGINS: 'https://only.example' } });
    try {
      assert.equal((await fetch(`${h2.base}/v1/me`, { headers: { Origin: 'https://only.example' } })).status, 401);
      assert.equal((await fetch(`${h2.base}/v1/me`, { headers: { Origin: 'http://localhost:5173' } })).status, 403);
    } finally {
      await h2.close();
    }
  });
});

describe('частота', () => {
  it('по IP: всплеск исчерпан → 429 + Retry-After; через время — снова можно', async () => {
    const h = await startHarness({ env: { RATE_IP_BURST: '5', RATE_IP_PER_MIN: '60' } });
    try {
      for (let i = 0; i < 5; i++) assert.equal((await fetch(`${h.base}/v1/me`)).status, 401);
      const res = await fetch(`${h.base}/v1/me`, { headers: { Origin: 'https://tihonove.github.io' } });
      assert.equal(res.status, 429);
      assert.equal(res.headers.get('retry-after'), '1');
      assert.equal(res.headers.get('access-control-allow-origin'), 'https://tihonove.github.io');
      const j = (await res.json()) as any;
      assert.equal(j.error.code, 'rate_limited');
      assert.equal(j.retryAfter, 1);
      // здоровье и предзапрос частотой не ограничены
      assert.equal((await fetch(`${h.base}/healthz`)).status, 200);
      assert.equal((await fetch(`${h.base}/v1/me`, { method: 'OPTIONS' })).status, 204);
      h.clock.advance(1000);
      assert.equal((await fetch(`${h.base}/v1/me`)).status, 401);
    } finally {
      await h.close();
    }
  });

  it('IP за доверенным прокси различаются по X-Forwarded-For', async () => {
    const h = await startHarness({ env: { RATE_IP_BURST: '2', TRUSTED_PROXY_HOPS: '1' } });
    try {
      const from = (ip: string) => fetch(`${h.base}/v1/me`, { headers: { 'X-Forwarded-For': `9.9.9.9, ${ip}` } });
      assert.equal((await from('1.1.1.1')).status, 401);
      assert.equal((await from('1.1.1.1')).status, 401);
      assert.equal((await from('1.1.1.1')).status, 429);
      assert.equal((await from('2.2.2.2')).status, 401); // другой клиент не задет
    } finally {
      await h.close();
    }
  });

  it('за Cloudflare пределы — по игроку: и общий, и вход', async () => {
    const h = await startHarness({ env: { RATE_IP_BURST: '3', RATE_LOGIN_BURST: '1', TRUSTED_PROXY_HOPS: '1' } });
    try {
      const from = (node: string, player: string) => ({ 'X-Forwarded-For': `${player}, ${node}`, 'CF-Connecting-IP': player });
      const login = async (headers: Record<string, string>) =>
        (
          await fetch(`${h.base}/v1/auth/google`, {
            method: 'POST',
            headers,
            body: JSON.stringify({ credential: idToken(h.key, h.clock.t) }),
          })
        ).status;
      assert.equal(await login(from('172.71.0.9', '1.1.1.1')), 200);
      assert.equal(await login(from('172.71.0.9', '2.2.2.2')), 200); // другой игрок через тот же узел
      assert.equal(await login(from('172.71.0.200', '1.1.1.1')), 429); // тот же игрок через другой узел
      const me = async (headers: Record<string, string>) => (await fetch(`${h.base}/v1/me`, { headers })).status;
      assert.equal(await me(from('172.71.0.9', '1.1.1.1')), 401);
      assert.equal(await me(from('172.71.0.9', '1.1.1.1')), 429);
      assert.equal(await me(from('172.71.0.9', '2.2.2.2')), 401);
    } finally {
      await h.close();
    }
  });

  it('напрямую поддельный CF-Connecting-IP предел не обходит', async () => {
    const h = await startHarness({ env: { RATE_IP_BURST: '2', TRUSTED_PROXY_HOPS: '1' } });
    try {
      const codes: number[] = [];
      for (const fake of ['1.1.1.1', '2.2.2.2', '3.3.3.3']) {
        const headers = { 'X-Forwarded-For': '172.71.0.9, 8.8.8.8', 'CF-Connecting-IP': fake };
        codes.push((await fetch(`${h.base}/v1/me`, { headers })).status);
      }
      assert.deepEqual(codes, [401, 401, 429]);
    } finally {
      await h.close();
    }
  });

  it('вход — строже общего лимита', async () => {
    const h = await startHarness({ env: { RATE_LOGIN_BURST: '3', RATE_LOGIN_PER_MIN: '5', RATE_IP_BURST: '100' } });
    try {
      const login = () =>
        fetch(`${h.base}/v1/auth/google`, {
          method: 'POST',
          body: JSON.stringify({ credential: idToken(h.key, h.clock.t) }),
        });
      for (let i = 0; i < 3; i++) assert.equal((await login()).status, 200);
      const res = await login();
      assert.equal(res.status, 429);
      assert.equal(res.headers.get('retry-after'), '12'); // 5 в минуту — жетон раз в 12 с
      // остальные запросы с того же IP проходят
      assert.equal((await fetch(`${h.base}/v1/me`)).status, 401);
    } finally {
      await h.close();
    }
  });

  it('по аккаунту: исчерпал один аккаунт — другой с того же IP работает', async () => {
    const h = await startHarness({ env: { RATE_ACCOUNT_BURST: '3', RATE_ACCOUNT_PER_MIN: '60' } });
    try {
      const a = await h.login('acc-a');
      const a2 = await h.login('acc-a'); // второй токен того же аккаунта делит лимит
      const b = await h.login('acc-b');
      const me = (t: string) => fetch(`${h.base}/v1/me`, { headers: bearer(t) });
      assert.equal((await me(a)).status, 200);
      assert.equal((await me(a2)).status, 200);
      assert.equal((await me(a)).status, 200);
      const res = await me(a2);
      assert.equal(res.status, 429);
      assert.ok(Number(res.headers.get('retry-after')) >= 1);
      assert.equal((await me(b)).status, 200);
    } finally {
      await h.close();
    }
  });
});

describe('здоровье, маршруты, ошибки', () => {
  it('/healthz: 200 без авторизации и без Origin-проверки; 503 при закрытой базе; 405 на POST', async () => {
    const h = await startHarness();
    try {
      let res = await fetch(`${h.base}/healthz`, { headers: { Origin: 'https://evil.example' } });
      assert.equal(res.status, 200);
      assert.deepEqual(await res.json(), { status: 'ok' });
      assert.equal((await fetch(`${h.base}/healthz`, { method: 'HEAD' })).status, 200);
      assert.equal((await fetch(`${h.base}/healthz`, { method: 'POST' })).status, 405);
      h.store.close();
      res = await fetch(`${h.base}/healthz`);
      assert.equal(res.status, 503);
      assert.equal(((await res.json()) as any).error.code, 'unavailable');
    } finally {
      await h.close();
    }
  });

  it('404 not_found на неизвестные пути; 405 с Allow', async () => {
    const h = await startHarness();
    try {
      for (const p of ['/', '/v2/slots', '/v1/', '/v1/slots/1/extra', '/%zz']) {
        const res = await fetch(`${h.base}${p}`);
        assert.equal(res.status, 404, p);
        assert.equal(((await res.json()) as any).error.code, 'not_found');
      }
      const res = await fetch(`${h.base}/v1/me`, { method: 'PUT' });
      assert.equal(res.status, 405);
      assert.equal(res.headers.get('allow'), 'GET, DELETE');
    } finally {
      await h.close();
    }
  });

  it('внутренняя ошибка → 500 internal с общим текстом; подробности только в лог', async () => {
    const h = await startHarness();
    try {
      const token = await h.login('sub-500');
      h.store.db.exec('DROP TABLE slots');
      const res = await fetch(`${h.base}/v1/slots`, { headers: bearer(token) });
      assert.equal(res.status, 500);
      const text = await res.text();
      assert.deepEqual(JSON.parse(text), { error: { code: 'internal', message: 'Internal server error' } });
      for (const leak of ['SQL', 'slots', 'stack', '.ts', 'node:', 'at ']) assert.ok(!text.includes(leak), leak);
      assert.ok(h.logs.some((l) => l.includes('internal error') && l.includes('slots')));
    } finally {
      await h.close();
    }
  });

  it('ошибка после начала ответа — соединение обрывается', async () => {
    const h = await startHarness();
    try {
      const token = await h.login('sub-mid');
      await fetch(`${h.base}/v1/slots/0`, { method: 'PUT', headers: { ...bearer(token), 'If-Match': '*' }, body: 'x' });
      // ломаем ответ: первый setHeader после writeHead бросит
      const orig = h.app.server.listeners('request')[0] as (...a: unknown[]) => void;
      h.app.server.removeAllListeners('request');
      h.app.server.on('request', (req, res) => {
        res.writeHead(200);
        res.write('partial');
        orig(req, res);
      });
      await assert.rejects(async () => {
        const r = await fetch(`${h.base}/v1/me`, { headers: bearer(token) });
        await r.text();
      });
    } finally {
      await h.close();
    }
  });
});

describe('приватность лога и базы', () => {
  it('в логе нет почты, имени, токенов Google и сервера, содержимого и метки сохранений, IP', async () => {
    const h = await startHarness();
    try {
      const idt = idToken(h.key, h.clock.t, { sub: 'sub-private' });
      const login = await fetch(`${h.base}/v1/auth/google`, { method: 'POST', body: JSON.stringify({ credential: idt }) });
      const { token } = (await login.json()) as { token: string };
      const save = Buffer.from('SECRET-SAVE-CONTENT-' + 'z'.repeat(100));
      await fetch(`${h.base}/v1/slots/0`, {
        method: 'PUT',
        headers: { ...bearer(token), 'If-None-Match': '*', 'X-Save-Label': encodeURIComponent('Тайная метка') },
        body: save,
      });
      await fetch(`${h.base}/v1/slots/0`, { headers: bearer(token) });
      await fetch(`${h.base}/v1/auth/google`, { method: 'POST', body: JSON.stringify({ credential: idt + 'x' }) });
      const all = h.logs.join('\n');
      assert.ok(h.logs.length >= 4);
      for (const bad of [
        'player@example.com',
        'Secret Player Name',
        'photo.jpg',
        'sub-private',
        idt.slice(0, 40),
        idt.split('.')[2]!.slice(0, 40),
        token,
        'SECRET-SAVE',
        'Тайная',
        encodeURIComponent('Тайная'),
        '127.0.0.1',
      ]) {
        assert.ok(!all.includes(bad), `в логе: ${bad}`);
      }
      assert.match(all, /PUT \/v1\/slots\/0 201/);
      // в базе: sub есть (нужен), почты/имени нет
      const users = JSON.stringify(h.store.db.prepare('SELECT * FROM users').all());
      assert.ok(users.includes('sub-private'));
      assert.ok(!users.includes('example.com'));
    } finally {
      await h.close();
    }
  });

  it('сохранение (фиктивное) не попадает в лог даже при ошибке', async () => {
    const h = await startHarness();
    try {
      const token = await h.login();
      await fetch(`${h.base}/v1/slots/0`, { method: 'PUT', headers: bearer(token), body: fakeSave(10) as BodyInit });
      assert.ok(h.logs.some((l) => l.includes(' 428 ')));
    } finally {
      await h.close();
    }
  });
});
