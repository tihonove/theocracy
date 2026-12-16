// ТОЛЬКО ДЛЯ ЛОКАЛЬНОЙ РАЗРАБОТКИ: подставной «Google» — свои ключи RSA и выдача тестовых ID-токенов.
// Сервис принимает эти токены, только если запущен с GOOGLE_JWKS_URL, указывающим сюда; в бою переменная
// не задана (ключи берутся у Google), и токены отсюда отвергаются.
//
//   node scripts/dev-idp.ts                       # слушает 127.0.0.1:5193 (DEV_IDP_PORT)
//   GOOGLE_JWKS_URL=http://127.0.0.1:5193/certs PORT=5192 node src/main.ts
//   curl 'http://127.0.0.1:5193/token?sub=dev-user-1'   # → {"credential":"<ID-токен>"}
//
// Ключ создаётся при каждом запуске заново (на диск не пишется).
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { createServer } from 'node:http';
import { DEFAULT_GOOGLE_CLIENT_ID } from '../src/config.ts';

const port = Number(process.env.DEV_IDP_PORT ?? 5193);
const host = process.env.DEV_IDP_HOST ?? '127.0.0.1';
const clientId = process.env.GOOGLE_CLIENT_ID ?? DEFAULT_GOOGLE_CLIENT_ID;
const kid = `dev-${randomBytes(4).toString('hex')}`;
const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' };

const b64 = (v: unknown) => Buffer.from(JSON.stringify(v)).toString('base64url');

function issue(sub: string, ttlSec: number): string {
  const iat = Math.floor(Date.now() / 1000);
  const h = b64({ alg: 'RS256', kid, typ: 'JWT' });
  const p = b64({ iss: 'https://accounts.google.com', aud: clientId, azp: clientId, sub, iat, exp: iat + ttlSec });
  return `${h}.${p}.${sign('RSA-SHA256', Buffer.from(`${h}.${p}`), privateKey).toString('base64url')}`;
}

const server = createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (url.pathname === '/certs') {
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Cache-Control', 'public, max-age=60');
    res.end(JSON.stringify({ keys: [jwk] }));
  } else if (url.pathname === '/token') {
    const sub = url.searchParams.get('sub') || 'dev-user-1';
    const ttl = Number(url.searchParams.get('ttl') ?? 3600);
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ credential: issue(sub, ttl) }));
  } else {
    res.statusCode = 404;
    res.end('GET /certs | GET /token?sub=<id>&ttl=<sec>\n');
  }
});
server.listen(port, host, () => {
  process.stdout.write(`dev-idp: http://${host}:${port}/certs, http://${host}:${port}/token?sub=dev-user-1 (kid ${kid})\n`);
});
for (const sig of ['SIGTERM', 'SIGINT'] as const) process.once(sig, () => server.close(() => process.exit(0)));
