import { buildSeo } from './build-seo.mjs';
import {versionContactScripts} from './version-contact-scripts.mjs';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
const root = resolve(import.meta.dirname, '..'), output = resolve(root, 'public-site');
rmSync(output, { recursive: true, force: true });
mkdirSync(output);
for (const dir of ['assets', 'admin', 'data', 'vehicules']) cpSync(resolve(root, dir), resolve(output, dir), { recursive: true });
for (const file of readdirSync(root, { withFileTypes: true })) {
 if (file.isFile() && (/\.(html|css|js|xml|svg|webmanifest|txt)$/.test(file.name) || ['_headers', '_redirects'].includes(file.name))) cpSync(resolve(root,file.name),resolve(output,file.name));
}
// Two published covers were cached by the CDN as the HTML fallback before
// deployment. Give the actual JPEG bytes a content-addressed public filename.
// Only the generated catalogue and these two covers are changed; the
// repository's original photo filenames and admin inventory remain unchanged.
const affectedCoverSlugs = new Set([
 'toyota-fortuner-2023-95f22add-c2bc-439d-8922-f99b17148f8d',
 'toyota-land-cruiser-prado-250-2026-b56a25cf-c0dd-4b63-af54-9559b47ef11e',
]);
const publishedCataloguePath = resolve(output, 'data/vehicules.json');
const publishedCatalogue = JSON.parse(readFileSync(publishedCataloguePath, 'utf8'));
for (const vehicle of publishedCatalogue) {
 if (!affectedCoverSlugs.has(vehicle.slug) || vehicle.cover !== '01.jpg' ||
     !Array.isArray(vehicle.photo_files) || vehicle.photo_files[0] !== '01.jpg') continue;
 const photoDirectory = resolve(output, 'assets/cars', vehicle.slug);
 const originalCover = resolve(photoDirectory, '01.jpg');
 if (!existsSync(originalCover)) { console.warn('Missing cover:', vehicle.slug); continue; }
 const originalBytes = readFileSync(originalCover);
 if (originalBytes[0] !== 0xff || originalBytes[1] !== 0xd8) {
  console.warn('Cover is not a JPEG:', vehicle.slug); continue;
 }
 const coverHash = createHash('sha256').update(originalBytes).digest('hex').slice(0, 12);
 const versionedCover = 'cover-' + coverHash + '.jpg';
 cpSync(originalCover, resolve(photoDirectory, versionedCover));
 vehicle.cover = versionedCover;
 vehicle.photo_files = [versionedCover, ...vehicle.photo_files.slice(1)];
}
writeFileSync(publishedCataloguePath, JSON.stringify(publishedCatalogue, null, 2) + '\n');
buildSeo(output);
versionContactScripts(output);
for (const args of [['ci'], ['exec', '--', 'expo', 'export', '--platform', 'web', '--output-dir', '../public-site/application']]) {
 const result = spawnSync('npm', args, { cwd: resolve(root, 'mobile'), stdio: 'inherit', env: { ...process.env, CI: '1', EXPO_NO_TELEMETRY: '1', MBOA_WEB_PREVIEW: '1' } });
 if (result.status !== 0) process.exit(result.status || 1);
}
console.log('Site et aperçu de l’application construits.');
