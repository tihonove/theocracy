// Замечание 69 (этап 102, критерий 10): обложка игры на лаунчере — единственная картинка игры, разрешённая в репозитории и на сайте
// (слово человека 2026-12-26). Одно имя, sha256 зафиксирован; в сборке — тот же файл с хешем в имени (assets/cover-<хеш>.webp).
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

/** Путь от корня репозитория. */
export const COVER = 'port/src/app/launcher/cover.webp';
export const COVER_SHA256 = '53cdd9231dc98161b31fd6e1f3de52d0626f6fe8cace72437ac8ac2a824eef1e';
/** Имя в сборке (путь от её корня). */
export const COVER_BUILT = /^assets\/cover-[\w-]+\.webp$/;

const isCover = (file: string): boolean => createHash('sha256').update(readFileSync(file)).digest('hex') === COVER_SHA256;
/** Файл репозитория / сборки — та самая обложка: и имя, и содержимое. rel — путь от корня репозитория или сборки. */
export const allowedCover = (rel: string, file: string): boolean => (rel === COVER || COVER_BUILT.test(rel)) && isCover(file);
