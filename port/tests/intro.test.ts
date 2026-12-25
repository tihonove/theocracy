// Этап 58, критерий 4: вводный блок стартовой страницы сайта (app/intro.ts) — что это, какие файлы нужны, что файлы остаются
// у человека, ссылка на репозиторий; страница игры (play.html) держит для него место #intro, показывает его main.ts (режим user).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { INTRO_SOURCES_EN, INTRO_SOURCES_RU, introHtml } from '../src/app/intro.ts';
import { REPO_URL } from '../src/platform/site.ts';

describe('вводный блок (app/intro.ts)', () => {
  const h = introHtml();
  it('что это, режим Prophecy, неофициальный порт, ссылка на репозиторий', () => {
    expect(h).toContain('Theocracy (2000)');
    expect(h).toContain('unofficial');
    expect(h).toContain('<b>Prophecy</b>');
    expect(h).toContain(`<a href="${REPO_URL}">github.com/tihonove/theocracy</a>`);
  });
  it('какие файлы нужны — списком (пункт на источник); файлов игры на сайте нет; файлы остаются в браузере', () => {
    expect(h).toContain(`<ul id="intro-sources">${INTRO_SOURCES_EN.map(s => `<li>${s}</li>`).join('')}</ul>`);
    expect(INTRO_SOURCES_EN.length).toBe(INTRO_SOURCES_RU.length);
    expect(h).toMatch(/folder of the installed game/);
    expect(h).toMatch(/zip archive/);
    expect(h).toContain('The game files are <b>not</b> on this site');
    expect(h).toMatch(/stay on your computer[\s\S]*Nothing is uploaded/);
    expect(h).toContain(`<p lang="ru">`); // короткий русский дубль
    expect(h).toContain(INTRO_SOURCES_RU.join(' или '));
  });
  it('play.html: место #intro (скрыто до main.ts), над экраном загрузки #boot; ссылка «лаборатория» помечена для сборки Pages', () => {
    const html = readFileSync(new URL('../play.html', import.meta.url), 'utf8');
    expect(html).toContain('<div id="intro" lang="en" hidden></div><div id="boot"></div>');
    expect(html).toContain('<a id="lab-link" href="./?lab">лаборатория</a>'); // этап 102: корень — лаунчер, лаборатория — ?lab
  });
});
