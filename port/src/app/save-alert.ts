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

/** Заголовок и совет по ошибке (по-русски, как остальная страница игры). */
export function saveAlertText(a: AlertInfo): { title: string; advice: string } {
  const where = a.slot !== undefined ? ` в слот ${a.slot + 1}` : '';
  if (a.kind === 'storage') return { title: 'Сохранения НЕ сохраняются в этом браузере', advice: 'Хранилище браузера (IndexedDB) не открылось — так бывает в приватном окне или при запрете хранения данных сайта. Партию можно скачать файлом и потом положить в слот («свой .tsg в слот»).' };
  if (a.kind === 'page') return { title: 'Ошибка страницы', advice: 'Если игра дальше не отвечает — скачайте партию файлом, затем перезагрузите страницу.' };
  if (a.kind === 'save' && a.encode) {
    const named = a.name ? ` («${a.name}»)` : '';
    return { title: `Сохранение${where}${named} НЕ записано: партию не удалось записать (ошибка формата: ${a.message})`,
      advice: 'Это ошибка игры, а не браузера и не места: сообщите о ней (приложите текст причины). Прежние сохранения целы — их копия: «Скачать все сохранения (.zip)». Игра идёт; сохранить можно ещё раз — если ошибка повторится, полоса скажет снова.' };
  }
  const what = a.kind === 'save' ? `Сохранение${where} НЕ записано` : 'Настройки НЕ записаны';
  const advice = a.quota
    ? 'Не хватает места в хранилище браузера. Освободите место: «забыть ролики» под кадром или раздел «Файлы игры» лаунчера (ролики, музыка), — и сохраните ещё раз. Партию можно сразу скачать файлом.'
    : 'Хранилище браузера отказало. Сохраните ещё раз; если не выходит — скачайте партию файлом и перезагрузите страницу.';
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
  // fixed: страница игры не перестраивается (классика — как была), а в полном экране слой внутри #game виден поверх кадра
  box.style.cssText = 'position:fixed;left:8px;right:8px;top:8px;z-index:50;max-width:760px;margin:0 auto;padding:10px 12px;'
    + 'background:#3a0d0d;color:#fdd;border:2px solid #f55;font:14px/1.4 system-ui,sans-serif;box-shadow:0 4px 18px #000a;text-align:left;pointer-events:none'; // щелчки по кадру проходят сквозь текст — ловят только кнопки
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
        b.textContent = `текущую партию записать нельзя: ${err instanceof Error ? err.message : String(err)}`;
        b.setAttribute('aria-disabled', 'true'); b.dataset.failed = '1';
        const all = box.querySelector<HTMLElement>('button[data-act="all"]');
        if (all) { all.textContent = 'Скачать все сохранения (.zip) — прежние слоты целы'; all.style.outline = '2px solid #fc8'; }
        return;
      }
      if (!bytes) { b.textContent = 'партии нет'; return; }
      const a = document.createElement('a'), url = URL.createObjectURL(new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'application/octet-stream' }));
      const d = new Date(), two = (x: number) => String(x).padStart(2, '0'); // число: две цифры
      a.href = url; a.download = `theocracy-${d.getFullYear()}${two(d.getMonth() + 1)}${two(d.getDate())}-${two(d.getHours())}${two(d.getMinutes())}.tsg`; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000); // число: мс
    }
    if (b.dataset.act === 'all') void o.allSaves().then(k => { b.textContent = k ? `скачано файлов: ${k}` : 'в хранилище сохранений нет'; }, () => { b.textContent = 'хранилище не читается'; });
  });
  return {
    show(a) {
      n++;
      const t = saveAlertText(a);
      const item = document.createElement('div');
      item.className = 'save-alert-item';
      item.dataset.kind = a.kind;
      item.innerHTML = `<b>${esc(t.title)}</b> <small>${esc(new Date().toLocaleTimeString())}</small><br>${esc(t.advice)}`
        + `<br><small class="save-alert-why">причина: ${esc(a.message)}</small>`;
      box.append(item);
      while (box.querySelectorAll('.save-alert-item').length > 3) box.querySelector('.save-alert-item')!.remove(); // число: последние три
      let bar = box.querySelector('.save-alert-buttons');
      if (!bar) {
        bar = document.createElement('div');
        bar.className = 'save-alert-buttons';
        (bar as HTMLElement).style.cssText = 'margin-top:8px;display:flex;gap:8px;flex-wrap:wrap';
        const st = 'pointer-events:auto;font:inherit;background:#611;color:#fff;border:1px solid #f88;padding:4px 10px;cursor:pointer';
        bar.innerHTML = `<button type="button" data-act="game" style="${st}">Скачать текущую партию (.tsg)</button>`
          + `<button type="button" data-act="all" style="${st}">Скачать все сохранения (.zip)</button>`
          + `<button type="button" data-act="close" style="${st};margin-left:auto">Понятно, скрыть</button>`;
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
