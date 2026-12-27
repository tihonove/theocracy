// Этап 106: маршруты https://theocracy.tihonove.dev мимо Worker. Запускает .github/workflows/cloudflare.yml:
//   node cloudflare/routes.ts bypass — пути сервера облачных сохранений идут прямо на сервер: маршруты без Worker (более точный маршрут
//     побеждает `/*` сайта). Идёт до выкладки: не вышло — выкладки нет. wrangler таких маршрутов создавать не умеет;
//   node cloudflare/routes.ts off    — откат: снять маршрут сайта, весь адрес снова у сервера. Сам Worker остаётся.
// Записи DNS не трогает. Права токена: Workers Routes Write (есть в шаблоне Edit Cloudflare Workers).
export const ZONE = 'tihonove.dev', HOST = `theocracy.${ZONE}`;
export const SITE_ROUTE = `${HOST}/*`;
export const BYPASS = [`${HOST}/v1/*`, `${HOST}/healthz*`];
interface Route { id: string; pattern: string; script?: string | null }

export async function routes(action: string, token: string, log: (s: string) => void = console.log): Promise<void> {
  if (action !== 'bypass' && action !== 'off') throw new Error(`bypass или off, а не «${action}»`);
  if (!token) throw new Error('нет CLOUDFLARE_API_TOKEN');
  const call = async <T>(path: string, method = 'GET', body?: unknown): Promise<T> => {
    const r = await fetch(`https://api.cloudflare.com/client/v4${path}`, { method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) });
    const j = await r.json() as { success: boolean; result: T; errors?: unknown };
    if (!r.ok || !j.success) throw new Error(`${method} ${path}: ${r.status} ${JSON.stringify(j.errors)}`);
    return j.result;
  };
  const [zone] = await call<{ id: string }[]>(`/zones?name=${ZONE}`);
  if (!zone) throw new Error(`токен не видит зону ${ZONE}`);
  const at = `/zones/${zone.id}/workers/routes`, have = await call<Route[]>(at);
  if (action === 'off') {
    const site = have.filter(r => r.pattern === SITE_ROUTE);
    for (const r of site) await call(`${at}/${r.id}`, 'DELETE');
    log(site.length ? `снят маршрут ${SITE_ROUTE}: адрес целиком у сервера` : `маршрута ${SITE_ROUTE} нет — адрес и так у сервера`);
    return;
  }
  for (const pattern of BYPASS) {
    const r = have.find(x => x.pattern === pattern);
    if (r?.script) throw new Error(`${pattern} занят Worker «${r.script}»`);
    if (!r) await call(at, 'POST', { pattern });
    log(`${pattern} → сервер, мимо Worker${r ? ' (уже было)' : ''}`);
  }
}
if (import.meta.main) await routes(process.argv[2] ?? '', process.env.CLOUDFLARE_API_TOKEN ?? '');
