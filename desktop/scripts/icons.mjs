#!/usr/bin/env node
import { mkdir, readFile, writeFile } from "node:fs/promises";
import sharp from "sharp";
import pngToIco from "png-to-ico";

const SOURCE = "assets/logo.png";
const ICO_SIZES = [16, 24, 32, 48, 64, 128, 256];

function badgeSvg(label, color) {
  return Buffer.from(`
    <svg width="512" height="512" viewBox="0 0 512 512" xmlns="http://www.w3.org/2000/svg">
      <circle cx="404" cy="404" r="92" fill="${color}" stroke="#0b0d12" stroke-width="14" />
      <text x="404" y="404" text-anchor="middle" dominant-baseline="central"
        font-family="Segoe UI, Arial, sans-serif" font-size="${label.length > 3 ? 30 : 38}"
        font-weight="700" fill="#ffffff">${label}</text>
    </svg>
  `);
}

async function makeVariant(name, label, color) {
  const base = await sharp(SOURCE)
    .resize(512, 512, { fit: "cover" })
    .png()
    .toBuffer();

  let image = sharp(base);
  if (label) {
    image = image.composite([{ input: badgeSvg(label, color), top: 0, left: 0 }]);
  }

  const png = await image.png().toBuffer();
  await writeFile(`assets/${name}.png`, png);

  const icoBuffers = await Promise.all(
    ICO_SIZES.map((size) =>
      sharp(png).resize(size, size, { fit: "cover" }).png().toBuffer(),
    ),
  );
  await writeFile(`assets/${name}.ico`, await pngToIco(icoBuffers));

  console.log(`assets/${name}.png`, `assets/${name}.ico`);
}

await mkdir("assets", { recursive: true });
await readFile(SOURCE);

await makeVariant("icon", null, null);
await makeVariant("icon-dev", "DEV", "#f59e0b");
await makeVariant("icon-beta", "BETA", "#8b5cf6");
