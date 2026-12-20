// Дев-сервер порта без HMR и слежения за файлами — для прогона lists80.spec.mts, пока в worktree правят код (этап 80).
import base from '../../../port/vite.config.ts';
import { mergeConfig } from 'vite';
import { resolve } from 'node:path';
export default mergeConfig(base, { root: resolve(import.meta.dirname, '../../../port'), server: { hmr: false, watch: { ignored: ['**/*'] } } });
