// Адрес игрока — ключ пределов частоты (этап 106). Перед сервисом ingress платформы, перед ним — Cloudflare, но не всегда: запись
// `*.tihonove.dev` ведёт на сервер напрямую, и там CF-Connecting-IP может вписать кто угодно. Поэтому заголовку верим, только если
// к ingress пришёл узел Cloudflare: его адрес ingress дописывает последним в X-Forwarded-For, подделать это место клиент не может.
// Чего это не ловит: запрос с адресов Cloudflare, но не через нашу зону (чужой Worker). Цена — обход предела частоты, не доступ к
// данным; закрыть полностью можно только клиентским сертификатом (Authenticated Origin Pulls) на ingress платформы.
import type { IncomingMessage } from 'node:http';
import { BlockList, isIP } from 'node:net';

/** `::ffff:1.2.3.4` → `1.2.3.4`; остальное — как есть. */
const plain = (ip: string): string => (/^::ffff:\d+\.\d+\.\d+\.\d+$/i.test(ip) ? ip.slice(7) : ip);

/** Список диапазонов `адрес/длина` → проверка адреса. Неверная запись — исключение (при старте). */
export function rangeMatcher(ranges: readonly string[]): (ip: string) => boolean {
  const list = new BlockList();
  for (const r of ranges) {
    const m = /^([0-9a-fA-F:.]+)\/(\d{1,3})$/.exec(r);
    const v = m ? isIP(m[1] as string) : 0;
    if (!m || v === 0 || Number(m[2]) > (v === 4 ? 32 : 128)) throw new Error(`CLOUDFLARE_RANGES: не диапазон — «${r}»`);
    list.addSubnet(m[1] as string, Number(m[2]), v === 4 ? 'ipv4' : 'ipv6');
  }
  return (ip) => {
    const a = plain(ip), v = isIP(a);
    return v !== 0 && list.check(a, v === 4 ? 'ipv4' : 'ipv6');
  };
}

/** Кто пришёл к нам: при hops > 0 — hops-й с конца адрес X-Forwarded-For (его дописал доверенный прокси), иначе — сокет. */
export function clientIp(req: IncomingMessage, hops: number): string {
  const sock = req.socket.remoteAddress ?? 'unknown';
  if (hops <= 0) return sock;
  const raw = req.headers['x-forwarded-for'];
  const list = (Array.isArray(raw) ? raw.join(',') : (raw ?? ''))
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s !== '');
  if (list.length === 0) return sock;
  return list[Math.max(0, list.length - hops)] as string;
}

/** Игроку с IPv6 обычно принадлежит вся сеть /64 — ключ по ней, иначе предел обходится сменой адреса. */
function playerKey(ip: string): string {
  if (isIP(ip) !== 6) return ip;
  const [head = '', tail] = ip.toLowerCase().split('::');
  const h = head === '' ? [] : head.split(':');
  const t = tail === undefined || tail === '' ? [] : tail.split(':');
  const all = tail === undefined ? h : [...h, ...Array<string>(Math.max(0, 8 - h.length - t.length)).fill('0'), ...t];
  return `${all.slice(0, 4).map((x) => parseInt(x, 16).toString(16)).join(':')}::/64`;
}

export interface Player {
  /** Ключ пределов частоты. */
  key: string;
  /** Откуда взят адрес — для лога (сам адрес в лог не идёт). */
  via: 'cloudflare' | 'direct';
}

export function playerOf(req: IncomingMessage, hops: number, isCloudflare: (ip: string) => boolean): Player {
  const peer = clientIp(req, hops);
  if (!isCloudflare(peer)) return { key: peer, via: 'direct' };
  const raw = req.headers['cf-connecting-ip'];
  const ip = plain((typeof raw === 'string' ? raw : '').trim());
  // Заголовка нет или он не адрес (в т. ч. два значения через запятую) — считаем по узлу, как раньше.
  return { key: isIP(ip) === 0 ? peer : playerKey(ip), via: 'cloudflare' };
}
