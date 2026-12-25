// Этап 102: страница лаборатории на первой странице (index.html → app/launcher/entry.ts, когда в адресе её параметры или ?lab):
// разметка и стиль — те же, что были у index.html до этапа (лаборатория — простая страница HTML), затем сама лаборатория (main.ts).
const STYLE = `
  body { background: #111; color: #ddd; font: 14px/1.4 monospace; margin: 16px; }
  h1 { font-size: 16px; color: #e8b04a; } table { border-collapse: collapse; margin: 8px 0; }
  td, th { border: 1px solid #333; padding: 2px 6px; text-align: right; } th { color: #aaa; } .err { color: #f66; } a { color: #8cf; } tr.missing { opacity: .6; } .ok { color: #6c6; }
  .drop { border: 2px dashed #555; padding: 24px; margin: 8px 0; text-align: center; } .drop.over { border-color: #e8b04a; }
  h2 { font-size: 15px; color: #e8b04a; } button { font: inherit; }`;

document.title = 'Theocracy — лаборатория';
document.documentElement.lang = 'ru';
const style = document.createElement('style');
style.textContent = STYLE;
document.head.append(style);
document.body.innerHTML = '<h1>Theocracy — лаборатория</h1><div id="boot"></div><div id="out">загрузка…</div>';
await import('./main.ts');
export {};
