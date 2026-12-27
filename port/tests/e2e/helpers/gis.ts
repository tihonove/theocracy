// Подделка Google Identity Services для e2e (этапы 67, 102): ведёт себя, как настоящий скрипт в том, на что опирается страница
// (platform/cloud/gis.ts openGisWindow, проверено на живом GIS 2026-12-26): renderButton синхронно ставит в контейнер div role=button,
// его щелчок синхронно открывает окно accounts.google.com, окно отдаёт ID-токен подставного Google в callback.
import type { BrowserContext, Page } from '@playwright/test';

export const GIS = 'https://accounts.google.com/gsi/client';
const WINDOW = 'https://accounts.google.com/gsi/e2e-window';
/** Выдуманный пользователь (tests/lib/test-idp.ts). */
export const E2E_WHO = 'test.player@example.com';

const script = (native: boolean) => `(() => { let init, inits = 0; window.addEventListener('message', e => { if (e.origin === 'https://accounts.google.com') init.callback({ credential: e.data.credential }); });
window.google = { accounts: { id: {
  initialize(o) { init = o; window.__gisInits = ++inits; },
  renderButton(el) { const b = document.createElement(${native ? "'button'" : "'div'"}); b.id = 'gis-native'; ${native ? '' : "b.setAttribute('role', 'button');"}
    b.onclick = () => { window.open('${WINDOW}?sub=' + encodeURIComponent(window.__gisSub), 'gis', 'width=500,height=600'); };
    el.append(b); },
  disableAutoSelect() { window.__gisOff = (window.__gisOff || 0) + 1; },
} } }; })();`;

/** Подменить скрипт Google и его окно; sub — аккаунт. mode: fail — скрипт не грузится; native — GIS рисует кнопку, которую не нажать
 *  из страницы (запасной путь); delayMs — скрипт идёт медленно. */
export async function fakeGoogle(ctx: BrowserContext, idp: string, sub: string, o: { mode?: 'ok' | 'fail' | 'native'; delayMs?: number } = {}): Promise<void> {
  await ctx.route(GIS, async r => {
    if (o.delayMs) await new Promise(f => setTimeout(f, o.delayMs));
    if (o.mode === 'fail') await r.abort('failed');
    else await r.fulfill({ contentType: 'text/javascript', body: script(o.mode === 'native') });
  });
  await ctx.route(`${WINDOW}*`, async r => {
    const { credential } = await (await fetch(`${idp}/token?sub=${new URL(r.request().url()).searchParams.get('sub')}`)).json() as { credential: string };
    await r.fulfill({ contentType: 'text/html', body: `<!doctype html><title>Google</title><button id="pick">${E2E_WHO}</button>
<script>pick.onclick = () => { opener.postMessage({ credential: ${JSON.stringify(credential)} }, '*'); setTimeout(close, 100); };</script>` });
  });
  await ctx.addInitScript(s => { (window as never as { __gisSub: string }).__gisSub = s; }, sub);
}

/** Один щелчок по кнопке входа → окно Google → аккаунт. */
export async function googleSignIn(page: Page, button: string): Promise<void> {
  const popup = page.waitForEvent('popup');
  await page.locator(button).click();
  await (await popup).locator('#pick').click();
}
