// Замечание 64 (этап 102, критерий 6): ошибки, которые игрок обязан увидеть, — полоса поверх кадра (DOM в обёртке #game: видна
// и в полном экране; захват курсора при показе снимается — кнопки достижимы мышью), красная, сама не исчезает. Запись сохранения не удалась (квота, хранилище) → «сохранение НЕ записано», что
// делать, «скачать партию файлом» (байты из памяти, мимо IndexedDB) и «скачать все сохранения» (zip из хранилища); база сохранений
// не открылась → «сохранения НЕ сохраняются в этом браузере»; необработанная ошибка страницы → тоже сюда. Только браузер (DOM);
// тексты — saveAlertText (node-тест tests/save-alert.test.ts). Кадр и симуляцию не трогает.

export interface AlertInfo {
  kind: 'save' | 'settings' | 'storage' | 'page';
  message: string;
  quota?: boolean;
  slot?: number;
  /** Имя позиции (окно имени сохранения). */
  name?: string;
  /** Партию не удалось записать в байты (saveGame ядра бросил): ошибка игры, не браузера. */
  encode?: boolean;
}

/** Заголовок и совет по ошибке. */
export function saveAlertText(a: AlertInfo): { title: string; advice: string } {
  const where = a.slot !== undefined ? ` to slot ${a.slot + 1}` : '';
  if (a.kind === 'storage') return { title: 'Your saves are NOT being kept in this browser', advice: 'Browser storage (IndexedDB) could not be opened. This happens in private windows or when site data is blocked. You can download your game as a file and load it into a slot later (“Load a .tsg file into slot”).' };
  if (a.kind === 'page') return { title: 'Page error', advice: 'If the game stops responding, download your game as a file, then reload the page.' };
  if (a.kind === 'save' && a.encode) {
    const named = a.name ? ` (“${a.name}”)` : '';
    return { title: `Saving${where}${named} FAILED: the game could not be written (format error: ${a.message})`,
      advice: 'This is a bug in the game, not a problem with your browser or storage space. Please report it and include the reason below. Your earlier saves are intact; “Download all saves (.zip)” makes a copy of them. You can keep playing and try saving again; if it fails again, this message will reappear.' };
  }
  const what = a.kind === 'save' ? `Saving${where} FAILED` : 'The settings were NOT saved';
  const advice = a.quota
    ? 'Browser storage is full. Free up some space with “Delete movies” below the game or under “Game files” in the launcher (movies, music), then save again. You can also download your game as a file right now.'
    : 'Browser storage reported an error. Try saving again; if that does not help, download your game as a file and reload the page.';
  return { title: what, advice };
}

export interface SaveAlert {
  show(a: AlertInfo): void;
  /** Сколько показано (крючок e2e). */
  count(): number;
}

/** Полоса в `parent` (обёртка кадра). currentSave — байты текущей партии (нет партии — null; бросает — партию записать нельзя,
 *  кнопка так и говорит); allSaves — скачать все слоты. */
export function bootSaveAlert(parent: HTMLElement, o: { currentSave: () => Uint8Array | null; allSaves: () => Promise<number>; releasePointer?: () => void }): SaveAlert {
  const box = document.createElement('div');
  box.id = 'save-alert';
  box.setAttribute('role', 'alert');
  box.hidden = true;
  // вид — play.css #save-alert: fixed — страница игры не перестраивается (классика — как была), а в полном экране слой внутри #game
  // виден поверх кадра; щелчки проходят сквозь текст — ловят только кнопки
  parent.append(box);
  let n = 0;
  const esc = (s: string) => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
  box.addEventListener('click', e => {
    const b = (e.target as HTMLElement).closest('button');
    if (!b) return;
    b.blur(); // клавиши — игре
    if (b.dataset.act === 'close') { box.hidden = true; box.replaceChildren(); return; }
    if (b.dataset.act === 'game') {
      let bytes: Uint8Array | null;
      try { bytes = o.currentSave(); } catch (err) { // saveGame бросил (поле состояния вне формата) — честно: файлом партию не отдать
        b.textContent = `the current game cannot be saved to a file: ${err instanceof Error ? err.message : String(err)}`;
        b.setAttribute('aria-disabled', 'true'); b.dataset.failed = '1';
        const all = box.querySelector<HTMLElement>('button[data-act="all"]');
        if (all) { all.textContent = 'Download all saves (.zip) — earlier slots are intact'; all.style.outline = '2px solid #fc8'; }
        return;
      }
      if (!bytes) { b.textContent = 'no game in progress'; return; }
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' }));
      const d = new Date(), two = (x: number) => String(x).padStart(2, '0'); // число: две цифры
      a.href = url; a.download = `theocracy-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.tsg`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000); // число: мс
    }
    if (b.dataset.act === 'all') void o.allSaves().then(k => { b.textContent = k ? `files downloaded: ${k}` : 'no saves in storage'; }, () => { b.textContent = 'storage cannot be read'; });
  });
  return {
    show(a) {
      n++;
      const t = saveAlertText(a);
      const item = document.createElement('div');
      item.className = 'save-alert-item';
      item.dataset.kind = a.kind;
      item.innerHTML = `<b>${esc(t.title)}</b> <small>${esc(new Date().toLocaleTimeString())}</small><br>${esc(t.advice)}`
        + `<br><small class="save-alert-why">reason: ${esc(a.message)}</small>`;
      box.append(item);
      while (box.querySelectorAll('.save-alert-item').length > 3) box.querySelector('.save-alert-item')!.remove(); // число: последние три
      let bar = box.querySelector('.save-alert-buttons');
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'save-alert-buttons';
        bar.innerHTML = `<button type="button" data-act="game" class="ln-btn ln-btn-sm">Download current game (.tsg)</button>`
          + `<button type="button" data-act="all" class="ln-btn ln-btn-sm">Download all saves (.zip)</button>`
          + `<button type="button" data-act="close" class="ln-btn ln-btn-sm">Dismiss</button>`;
      }
      box.append(bar);
      box.hidden = false;
      // захват курсора (полный экран веб-режима включает его сам) — снять: иначе мышь не дойдёт до кнопок полосы; полный экран
      // остаётся, вернуть захват — щелчок по кадру. Снимает страница (своя просьба: без синтеза Escape игре — pointer-lock.ts)
      o.releasePointer?.();
    },
    count: () => n,
  };
}
