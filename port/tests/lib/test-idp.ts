// Этап 102: подставной «Google» для e2e облака — testIdp (cloud-server.ts) отдельным процессом: в ID-токене есть почта и имя, как у
// настоящего (у dev-idp этапа 65 их нет), — страница показывает, кто вошёл. Человек выдуманный. Порт — DEV_IDP_PORT.
import { testIdp } from './cloud-server.ts';
import { E2E_WHO } from '../e2e/helpers/gis.ts';

await testIdp({ email: E2E_WHO, email_verified: true, name: 'Test Player' }, Number(process.env.DEV_IDP_PORT));
