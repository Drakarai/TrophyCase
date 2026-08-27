/**
 * Genera los PNG del manifiesto a partir de `client/public/icons/icon.svg`.
 *
 * Los PNG ya están en el repositorio, así que sólo hace falta ejecutar esto si
 * cambias el dibujo. Necesita Playwright, que no es dependencia de la app:
 *
 *   npx playwright install chromium
 *   node scripts/make-icons.mjs
 *
 * La variante "maskable" lleva más margen porque Android recorta el icono a la
 * forma que tenga el lanzador: sólo el 80% central está garantizado.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const ICONS = path.resolve('client/public/icons');
const svg = readFileSync(path.join(ICONS, 'icon.svg'), 'utf8');

const VARIANTS = [
  { name: 'icon-192.png', size: 192, padding: 0, background: 'transparent' },
  { name: 'icon-512.png', size: 512, padding: 0, background: 'transparent' },
  { name: 'maskable-192.png', size: 192, padding: 0.14, background: '#17a9e8' },
  { name: 'maskable-512.png', size: 512, padding: 0.14, background: '#17a9e8' },
];

// En algunos entornos Chromium está en otro sitio; PLAYWRIGHT_CHROMIUM_PATH lo resuelve.
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_PATH || undefined;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
const page = await browser.newPage();

for (const { name, size, padding, background } of VARIANTS) {
  const inner = Math.round(size * (1 - padding * 2));
  const offset = Math.round((size - inner) / 2);
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<style>
       html,body{margin:0;padding:0;width:${size}px;height:${size}px;background:${background}}
       svg{position:absolute;left:${offset}px;top:${offset}px;width:${inner}px;height:${inner}px}
     </style>${svg}`,
  );
  const buffer = await page.screenshot({ omitBackground: background === 'transparent' });
  writeFileSync(path.join(ICONS, name), buffer);
  console.log(`  ${name}  ${size}×${size}`);
}

await browser.close();
