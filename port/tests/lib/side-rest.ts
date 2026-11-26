// Этап 24, кусок Д: боковая панель выезжает 12 кадров провинции (app/side-slide.ts, cVOSidePanel::vslot2 0x080fd1e0); пока она
// едет, её кнопки — на промежуточном месте, как у оригинала. Тестам кнопок панелей нужна панель в покое, а не время партии:
// restSide ставит её на конечное место, не двигая партию (кадры провинции не идут).
import type { AppSession } from '../../src/app/session.ts';
import { slideInstant } from '../../src/app/side-slide.ts';

export function restSide(app: AppSession): void {
  const c = app.shell.prov;
  if (c?.slide) app.shell = { ...app.shell, prov: slideInstant(c).cam };
}
