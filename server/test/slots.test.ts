// Интеграция через HTTP: CRUD слотов, версии и предусловия, метки, лимиты размера, общий потолок.
import assert from 'node:assert/strict';
import { request } from 'node:http';
import { connect } from 'node:net';
import { after, before, describe, it } from 'node:test';
import { bearer, fakeSave, startHarness, type Harness } from './helpers.ts';

const MB2 = 2 * 1024 * 1024;

async function errBody(res: Response): Promise<Record<string, any>> {
  return (await res.json()) as Record<string, any>;
}

describe('слоты: CRUD и версии', () => {
  let h: Harness;
  let token: string;
  const url = (n: number | string) => `${h.base}/v1/slots/${n}`;
  const put = (n: number | string, body: Uint8Array, headers: Record<string, string> = {}) =>
    fetch(url(n), {
      method: 'PUT',
      headers: { ...bearer(token), 'Content-Type': 'application/octet-stream', ...headers },
      body: body as BodyInit,
    });

  before(async () => {
    h = await startHarness();
    token = await h.login('sub-slots');
  });
  after(() => h.close());

  it('пустой список, лимиты в ответе', async () => {
    const res = await fetch(`${h.base}/v1/slots`, { headers: bearer(token) });
    assert.equal(res.status, 200);
    assert.deepEqual(await res.json(), { slots: [], limits: { slotCount: 10, maxSlotBytes: MB2, maxLabelBytes: 256 } });
  });

  it('без условия — 428; создание If-None-Match: * — 201; повторное создание — 412 с метаданными', async () => {
    const data = fakeSave(1000);
    let res = await put(3, data);
    assert.equal(res.status, 428);
    assert.equal((await errBody(res)).error.code, 'precondition_required');

    res = await put(3, data, { 'If-None-Match': '*', 'X-Save-Label': encodeURIComponent('Пророчество, ход 12') });
    assert.equal(res.status, 201);
    assert.equal(res.headers.get('location'), '/v1/slots/3');
    const meta = (await res.json()) as Record<string, any>;
    assert.equal(meta.slot, 3);
    assert.equal(meta.size, 1000);
    assert.equal(meta.label, 'Пророчество, ход 12');
    assert.equal(Date.parse(meta.updatedAt), h.clock.t);
    assert.equal(res.headers.get('etag'), `"${meta.version}"`);

    res = await put(3, fakeSave(10), { 'If-None-Match': '*' });
    assert.equal(res.status, 412);
    const e = await errBody(res);
    assert.equal(e.error.code, 'version_mismatch');
    assert.equal(e.slot.version, meta.version);
    assert.equal(e.slot.size, 1000);
  });

  it('чтение: байты, ETag, метка, 304 по If-None-Match; HEAD', async () => {
    const data = fakeSave(5000);
    const created = await put(4, data, { 'If-None-Match': '*', 'X-Save-Label': encodeURIComponent('Ад и рай') });
    const etag = created.headers.get('etag') as string;
    let res = await fetch(url(4), { headers: bearer(token) });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-type'), 'application/octet-stream');
    assert.equal(res.headers.get('etag'), etag);
    assert.equal(decodeURIComponent(res.headers.get('x-save-label') as string), 'Ад и рай');
    assert.equal(Date.parse(res.headers.get('x-save-updated-at') as string), h.clock.t);
    assert.ok(res.headers.get('last-modified'));
    assert.deepEqual(new Uint8Array(await res.arrayBuffer()), data);

    res = await fetch(url(4), { headers: { ...bearer(token), 'If-None-Match': etag } });
    assert.equal(res.status, 304);
    res = await fetch(url(4), { headers: { ...bearer(token), 'If-None-Match': '"other"' } });
    assert.equal(res.status, 200);
    await res.arrayBuffer();

    res = await fetch(url(4), { method: 'HEAD', headers: bearer(token) });
    assert.equal(res.status, 200);
    assert.equal(res.headers.get('content-length'), '5000');

    res = await fetch(url(7), { headers: bearer(token) });
    assert.equal(res.status, 404);
    assert.equal((await errBody(res)).error.code, 'slot_not_found');
  });

  it('перезапись по If-Match: верная версия — 200 и новая версия; старая — 412; If-Match: * — принудительно', async () => {
    const r1 = await put(5, fakeSave(100), { 'If-None-Match': '*' });
    const v1 = r1.headers.get('etag') as string;
    h.clock.advance(5000);
    const r2 = await put(5, fakeSave(200), { 'If-Match': v1 });
    assert.equal(r2.status, 200);
    const v2 = r2.headers.get('etag') as string;
    assert.notEqual(v2, v1);
    const m2 = (await r2.json()) as Record<string, any>;
    assert.equal(m2.size, 200);
    assert.equal(m2.label, null); // метка принадлежит версии: нет заголовка — нет метки

    // «второе устройство» пишет по устаревшей версии — отказ, данные целы
    const stale = await put(5, fakeSave(300), { 'If-Match': v1 });
    assert.equal(stale.status, 412);
    assert.equal((await errBody(stale)).slot.version, v2.slice(1, -1));
    // список версий: одна из них текущая — проходит
    const multi = await put(5, fakeSave(250), { 'If-Match': `${v1}, ${v2}` });
    assert.equal(multi.status, 200);
    const v3 = multi.headers.get('etag') as string;
    // слабый ETag не совпадает никогда
    assert.equal((await put(5, fakeSave(1), { 'If-Match': `W/${v3}` })).status, 412);

    const forced = await put(5, fakeSave(400), { 'If-Match': '*' });
    assert.equal(forced.status, 200);
    const forcedNew = await put(6, fakeSave(400), { 'If-Match': '*' });
    assert.equal(forcedNew.status, 201);

    // If-Match по пустому слоту — 412 со slot: null
    const none = await put(8, fakeSave(10), { 'If-Match': '"whatever"' });
    assert.equal(none.status, 412);
    assert.equal((await errBody(none)).slot, null);
  });

  it('неверные условия → 400 bad_precondition', async () => {
    const conds: Record<string, string>[] = [
      { 'If-Match': 'abc' },
      { 'If-None-Match': '"v"' },
      { 'If-Match': '*', 'If-None-Match': '*' },
    ];
    for (const hd of conds) {
      const res = await put(2, fakeSave(10), hd);
      assert.equal(res.status, 400, JSON.stringify(hd));
      assert.equal((await errBody(res)).error.code, 'bad_precondition');
    }
  });

  it('метка: кривая кодировка / длинная / управляющие символы → 400 bad_label', async () => {
    for (const label of ['%E0%A4%A', encodeURIComponent('я'.repeat(129)), '%07', 'x'.repeat(1025)]) {
      const res = await put(2, fakeSave(10), { 'If-None-Match': '*', 'X-Save-Label': label });
      assert.equal(res.status, 400);
      assert.equal((await errBody(res)).error.code, 'bad_label');
    }
    const ok = await put(2, fakeSave(10), { 'If-None-Match': '*', 'X-Save-Label': encodeURIComponent('я'.repeat(128)) });
    assert.equal(ok.status, 201);
  });

  it('пустое тело → 400 empty_body', async () => {
    const res = await put(9, new Uint8Array(0), { 'If-Match': '*' });
    assert.equal(res.status, 400);
    assert.equal((await errBody(res)).error.code, 'empty_body');
  });

  it('номер вне 0…9 → 400 bad_slot', async () => {
    for (const n of ['10', '-1', 'abc', '01', '1.5', '', '999']) {
      const res = await fetch(url(n), { headers: bearer(token) });
      assert.equal(res.status, 400, n);
      assert.equal((await errBody(res)).error.code, 'bad_slot');
    }
    assert.equal((await fetch(url(0), { headers: bearer(token) })).status, 404); // 0 — допустим
  });

  it('список — по номеру, с метаданными', async () => {
    const res = await fetch(`${h.base}/v1/slots`, { headers: bearer(token) });
    const j = (await res.json()) as { slots: Record<string, any>[] };
    assert.deepEqual(
      j.slots.map((s) => s.slot),
      [2, 3, 4, 5, 6],
    );
    for (const s of j.slots) {
      assert.equal(typeof s.size, 'number');
      assert.equal(typeof s.version, 'string');
      assert.ok(!Number.isNaN(Date.parse(s.updatedAt)));
      assert.ok('label' in s);
    }
    const me = (await (await fetch(`${h.base}/v1/me`, { headers: bearer(token) })).json()) as Record<string, any>;
    assert.equal(me.usage.slots, 5);
  });

  it('удаление: без условия, с неверной версией 412, с верной 204, повторно 404', async () => {
    const meta = (await (await put(1, fakeSave(10), { 'If-None-Match': '*' })).json()) as Record<string, any>;
    let res = await fetch(url(1), { method: 'DELETE', headers: { ...bearer(token), 'If-Match': '"nope"' } });
    assert.equal(res.status, 412);
    assert.equal((await errBody(res)).slot.version, meta.version);
    res = await fetch(url(1), { method: 'DELETE', headers: { ...bearer(token), 'If-Match': `"${meta.version}"` } });
    assert.equal(res.status, 204);
    res = await fetch(url(1), { method: 'DELETE', headers: bearer(token) });
    assert.equal(res.status, 404);
    res = await fetch(url(6), { method: 'DELETE', headers: bearer(token) });
    assert.equal(res.status, 204);
    res = await fetch(url(6), { method: 'POST', headers: bearer(token) });
    assert.equal(res.status, 405);
    assert.equal((await fetch(`${h.base}/v1/slots`, { method: 'POST', headers: bearer(token) })).status, 405);
  });

  it('удалённый и созданный заново слот получает новую версию (старая версия не подходит)', async () => {
    const a = await put(0, fakeSave(10), { 'If-None-Match': '*' });
    const va = a.headers.get('etag') as string;
    await fetch(url(0), { method: 'DELETE', headers: bearer(token) });
    const b = await put(0, fakeSave(10), { 'If-None-Match': '*' });
    assert.notEqual(b.headers.get('etag'), va);
    assert.equal((await put(0, fakeSave(10), { 'If-Match': va })).status, 412);
  });
});

/** Сырой HTTP-запрос: заголовки без тела — ответ должен прийти, не дожидаясь тела. */
function rawHeadersOnly(base: string, head: string): Promise<string> {
  const { hostname, port } = new URL(base);
  return new Promise((resolve, reject) => {
    const sock = connect(Number(port), hostname, () => sock.write(head));
    let data = '';
    sock.on('data', (c) => (data += c.toString('latin1')));
    sock.on('end', () => resolve(data));
    sock.on('close', () => resolve(data));
    sock.on('error', reject);
    setTimeout(() => {
      sock.destroy();
      resolve(data);
    }, 3000);
  });
}

describe('слоты: лимиты размера и хранилища', () => {
  let h: Harness;
  let token: string;
  before(async () => {
    h = await startHarness({ tweak: (c) => (c.maxTotalBytes = 3 * MB2) });
    token = await h.login('sub-limits');
  });
  after(() => h.close());

  it('ровно 2 МБ проходит', async () => {
    const data = fakeSave(MB2);
    const res = await fetch(`${h.base}/v1/slots/0`, {
      method: 'PUT',
      headers: { ...bearer(token), 'If-None-Match': '*' },
      body: data as BodyInit,
    });
    assert.equal(res.status, 201);
    const back = new Uint8Array(await (await fetch(`${h.base}/v1/slots/0`, { headers: bearer(token) })).arrayBuffer());
    assert.deepEqual(back, data);
  });

  it('Content-Length 2 МБ + 1 → 413 сразу, тело не читается, соединение закрывается', async () => {
    const t0 = Date.now();
    const resp = await rawHeadersOnly(
      h.base,
      `PUT /v1/slots/1 HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer ${token}\r\nIf-Match: *\r\nContent-Length: ${MB2 + 1}\r\n\r\n`,
    );
    assert.match(resp, /^HTTP\/1\.1 413 /);
    assert.match(resp, /payload_too_large/);
    assert.match(resp, /[Cc]onnection: close/);
    assert.ok(Date.now() - t0 < 2500, 'ответ пришёл без ожидания тела');
  });

  it('413 до чтения тела и без токена/условия: размер проверяется первым после авторизации', async () => {
    const resp = await rawHeadersOnly(
      h.base,
      `PUT /v1/slots/1 HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer ${token}\r\nContent-Length: 999999999\r\n\r\n`,
    );
    assert.match(resp, /^HTTP\/1\.1 413 /);
    const noAuth = await rawHeadersOnly(h.base, `PUT /v1/slots/1 HTTP/1.1\r\nHost: x\r\nContent-Length: 999999999\r\n\r\n`);
    assert.match(noAuth, /^HTTP\/1\.1 401 /);
  });

  it('кривой Content-Length → 400', async () => {
    const resp = await rawHeadersOnly(
      h.base,
      `PUT /v1/slots/1 HTTP/1.1\r\nHost: x\r\nAuthorization: Bearer ${token}\r\nIf-Match: *\r\nContent-Length: 1e3\r\n\r\n`,
    );
    assert.match(resp, /^HTTP\/1\.1 400 /);
  });

  it('chunked без Content-Length: до 2 МБ проходит, сверх — 413 на лету', async () => {
    const send = (total: number) =>
      new Promise<{ status: number; body: string }>((resolve, reject) => {
        const { hostname, port } = new URL(h.base);
        const req = request(
          { host: hostname, port, method: 'PUT', path: '/v1/slots/2', headers: { ...bearer(token), 'If-Match': '*' } },
          (res) => {
            let body = '';
            res.on('data', (c) => (body += c));
            res.on('end', () => resolve({ status: res.statusCode ?? 0, body }));
          },
        );
        req.on('error', (e) => reject(e));
        const chunk = Buffer.alloc(64 * 1024, 7);
        let sent = 0;
        const pump = () => {
          while (sent < total) {
            const n = Math.min(chunk.length, total - sent);
            sent += n;
            if (!req.write(chunk.subarray(0, n))) {
              req.once('drain', pump);
              return;
            }
          }
          req.end();
        };
        pump();
      });
    const ok = await send(MB2);
    assert.equal(ok.status, 201);
    let big: { status: number; body: string } | null = null;
    try {
      big = await send(MB2 + 64 * 1024);
    } catch {
      // сервер мог закрыть соединение до того, как клиент дописал — это тоже отказ
    }
    if (big) {
      assert.equal(big.status, 413);
      assert.match(big.body, /payload_too_large/);
    }
    const meta = (await (await fetch(`${h.base}/v1/slots`, { headers: bearer(token) })).json()) as any;
    assert.equal(meta.slots.find((s: any) => s.slot === 2).size, MB2);
  });

  it('общий потолок хранилища → 507 storage_full; перезапись меньшим — проходит', async () => {
    // занято: слот 0 (2 МБ) + слот 2 (2 МБ) = 4 МБ > потолок 6 МБ? нет: потолок 3·2 МБ = 6 МБ
    const other = await h.login('sub-limits-2');
    let res = await fetch(`${h.base}/v1/slots/0`, {
      method: 'PUT',
      headers: { ...bearer(other), 'If-None-Match': '*' },
      body: fakeSave(MB2) as BodyInit,
    });
    assert.equal(res.status, 201); // ровно 6 МБ
    res = await fetch(`${h.base}/v1/slots/1`, {
      method: 'PUT',
      headers: { ...bearer(other), 'If-None-Match': '*' },
      body: fakeSave(1) as BodyInit,
    });
    assert.equal(res.status, 507);
    const e = (await res.json()) as any;
    assert.equal(e.error.code, 'storage_full');
    // перезапись существующего слота тем же размером не увеличивает сумму — проходит
    res = await fetch(`${h.base}/v1/slots/0`, {
      method: 'PUT',
      headers: { ...bearer(other), 'If-Match': '*' },
      body: fakeSave(MB2) as BodyInit,
    });
    assert.equal(res.status, 200);
    assert.ok(h.logs.some((l) => l.includes('storage full')));
  });
});
