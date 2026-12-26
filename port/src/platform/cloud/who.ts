// Этап 102 (замечание 73): кто вошёл — почта (нет — имя) из ID-токена Google, чтобы показать игроку, под каким аккаунтом он вошёл.
// Сервер облака её не читает и не отдаёт (stages/65-cloud-server/out/api.md §2), поэтому берётся здесь, при входе. Остаётся в этом
// браузере (запись входа theocracy.cloud.session) до выхода; никуда не отправляется (tests/platform/cloud-privacy.test.ts). Это подпись,
// а не проверка: подлинность токена проверяет сервер. Единственное место, где ID-токен разбирается.

/** Почта, без неё — имя; токен не разобрался или там ничего нет — null. */
export function whoOf(credential: string): string | null {
  try {
    const bin = atob(credential.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'));
    const p = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0)))) as { email?: unknown; name?: unknown };
    for (const v of [p.email, p.name]) if (typeof v === 'string' && v.trim()) return v.trim();
  } catch { /* не JWT — без подписи */ }
  return null;
}
