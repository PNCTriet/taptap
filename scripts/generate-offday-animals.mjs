/**
 * Hand-drawn Off Day animal stickers, silhouettes, masks and outlines.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(ROOT, "public/offday/animals");
mkdirSync(OUT, { recursive: true });

const Y = "#FFE44D";
const INK = "#111111";
const stroke = `stroke="${INK}" stroke-width="6.2" stroke-linecap="round" stroke-linejoin="round"`;
const thin = `stroke="${INK}" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"`;

function svg(body) {
  return `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 200" fill="none">\n${body}\n</svg>\n`;
}

const ANIMALS = {
  huou: {
    sil: "M62 176c-2-8 2-16 10-18 2-20 4-42 12-60 4-12 6-28 4-42-8-4-12-14-8-22 6-2 12 4 14 12 6-18 16-30 28-34 4 8 2 18-4 24 10 4 16 14 14 24-8 6-18 4-24-2-2 16 2 34 8 50 8 18 10 40 8 62 8 2 12 10 10 18H62Z",
    sticker: `
      <path d="M78 168c-4-22-2-48 8-70 6-14 8-32 6-48" fill="${Y}" ${stroke}/>
      <path d="M118 170c6-24 8-50 2-74-4-16-2-34 8-48" fill="${Y}" ${stroke}/>
      <ellipse cx="98" cy="78" rx="34" ry="28" fill="${Y}" ${stroke}/>
      <path d="M78 54c-2-16 4-28 10-34M118 52c4-16 12-26 20-30" ${stroke}/>
      <circle cx="86" cy="22" r="5" fill="${Y}" ${stroke}/>
      <circle cx="140" cy="20" r="5" fill="${Y}" ${stroke}/>
      <ellipse cx="70" cy="74" rx="10" ry="14" fill="${Y}" ${stroke}/>
      <ellipse cx="128" cy="72" rx="10" ry="14" fill="${Y}" ${stroke}/>
      <circle cx="88" cy="76" r="3.2" fill="${INK}"/>
      <circle cx="110" cy="74" r="3.2" fill="${INK}"/>
      <path d="M92 90c6 6 16 6 22 0" ${thin}/>
      <circle cx="86" cy="118" r="5" fill="${INK}" opacity=".85"/>
      <circle cx="108" cy="132" r="4.2" fill="${INK}" opacity=".85"/>
      <circle cx="94" cy="148" r="3.6" fill="${INK}" opacity=".85"/>
      <path d="M70 168h22M112 170h24" ${stroke}/>
    `,
  },
  voi: {
    sil: "M54 78c-22 6-34 28-26 48 6 14 20 20 34 14 2 18 10 34 26 40 8-12 8-26 2-38 8 4 18 6 28 4 2 14 8 28 22 32 10-10 12-24 6-36 16-2 30-14 32-30 2-18-10-34-28-40-8-16-26-26-46-24-14-16-38-18-50 4-8-10-18-4-14 12 2 6 6 10 14 14Z",
    sticker: `
      <ellipse cx="108" cy="108" rx="52" ry="42" fill="${Y}" ${stroke}/>
      <ellipse cx="62" cy="92" rx="28" ry="34" fill="${Y}" ${stroke}/>
      <ellipse cx="148" cy="96" rx="26" ry="32" fill="${Y}" ${stroke}/>
      <path d="M78 128c-8 18-6 36 8 46 8-10 10-24 6-40" fill="${Y}" ${stroke}/>
      <circle cx="92" cy="100" r="3.4" fill="${INK}"/>
      <circle cx="118" cy="98" r="3.4" fill="${INK}"/>
      <path d="M96 116c8 6 18 6 26-1" ${thin}/>
      <path d="M70 150h22M118 152h24" ${stroke}/>
    `,
  },
  ngua: {
    sil: "M52 168c0-10 8-16 18-16 2-18 8-34 20-46-16-8-22-26-14-42 8-16 28-24 46-18 8-12 24-16 34-6 4 10-2 18-12 22 10 8 14 22 8 34-4 18-2 38 6 54 10 2 16 10 14 20H52Z",
    sticker: `
      <ellipse cx="104" cy="118" rx="48" ry="34" fill="${Y}" ${stroke}/>
      <path d="M70 96c-8-22 2-46 24-54 18-6 36 4 42 20" fill="${Y}" ${stroke}/>
      <path d="M128 62c10-8 22-8 28 2-8 4-16 10-18 20" fill="${Y}" ${stroke}/>
      <path d="M78 86c8 4 10 14 4 22M96 80c8 6 8 18 0 26M114 78c8 6 8 18 2 26" ${thin}/>
      <circle cx="92" cy="70" r="3.2" fill="${INK}"/>
      <path d="M84 82c6 4 12 4 16 0" ${thin}/>
      <path d="M68 150h18M118 152h20M86 150v18M128 152v16" ${stroke}/>
    `,
  },
  tegiac: {
    sil: "M36 86c-8-18 2-36 20-38 4 10 2 20-4 28 8-18 28-30 50-28 28 2 50 22 54 48 10 4 18 14 16 26-8 4-16 2-22-4 2 16-2 32-12 42H62c-8-10-12-24-10-38-12 2-22-8-16-20 0-6 0-12 0-16Z",
    sticker: `
      <ellipse cx="108" cy="118" rx="54" ry="36" fill="${Y}" ${stroke}/>
      <path d="M62 108c-18-6-28-22-22-36 10-4 22 4 28 16" fill="${Y}" ${stroke}/>
      <path d="M48 78c-10-16-4-30 10-32 2 12-2 22-10 32Z" fill="${Y}" ${stroke}/>
      <circle cx="78" cy="100" r="3.2" fill="${INK}"/>
      <path d="M70 112c8 4 16 2 20-4" ${thin}/>
      <path d="M70 152h20M122 154h22" ${stroke}/>
      <path d="M150 96c12 4 18 14 14 24" ${stroke}/>
    `,
  },
  gaumeo: {
    sil: "M58 70c-10-20 2-40 20-36 4 10 2 20-4 28 8-8 18-12 28-12s20 4 28 12c-6-8-8-18-4-28 18-4 30 16 20 36 16 10 26 28 24 48-2 22-20 40-44 44 8 12 10 26 2 36-14-6-22-18-22-32-8 2-16 2-24 0 0 14-8 26-22 32-8-10-6-24 2-36-24-4-42-22-44-44-2-20 8-38 24-48Z",
    sticker: `
      <ellipse cx="100" cy="118" rx="46" ry="38" fill="${Y}" ${stroke}/>
      <circle cx="100" cy="78" r="36" fill="${Y}" ${stroke}/>
      <path d="M70 52c-8-18 2-32 16-28 2 10-2 20-10 26M130 52c8-18-2-32-16-28-2 10 2 20 10 26" fill="${Y}" ${stroke}/>
      <circle cx="86" cy="76" r="3.4" fill="${INK}"/>
      <circle cx="114" cy="76" r="3.4" fill="${INK}"/>
      <ellipse cx="100" cy="88" rx="7" ry="5" fill="${INK}"/>
      <path d="M92 96c6 6 12 6 18 0" ${thin}/>
      <path d="M142 128c18 8 28 24 22 40-16-4-26-16-28-32" fill="${Y}" ${stroke}/>
      <path d="M148 140c8 2 12 8 10 14M154 152c6 2 8 8 6 12" ${thin}/>
    `,
  },
  huousao: {
    sil: "M58 168c0-10 8-16 16-16 2-16 6-32 16-44-12-8-16-24-8-36-10-8-12-22-4-32 8 2 12 10 12 18 6-16 18-28 32-32 4 10 0 20-8 26 12 2 22 12 22 24-2 10-10 16-20 16 8 12 12 28 10 44 10 2 16 10 14 20H58Z",
    sticker: `
      <ellipse cx="104" cy="124" rx="42" ry="32" fill="${Y}" ${stroke}/>
      <ellipse cx="96" cy="82" rx="28" ry="24" fill="${Y}" ${stroke}/>
      <path d="M78 62c-10-18-8-34 4-42 2 12 0 24-6 34M118 60c12-16 22-28 34-30-2 14-10 26-22 34" ${stroke}/>
      <path d="M70 40c-8-4-10-12-4-16M86 28c2-10 10-14 16-10M140 28c8-6 16-4 18 4M128 42c10 0 16 6 14 14" ${thin}/>
      <circle cx="86" cy="80" r="3.2" fill="${INK}"/>
      <circle cx="106" cy="78" r="3.2" fill="${INK}"/>
      <path d="M90 92c6 4 12 4 18 0" ${thin}/>
      <circle cx="92" cy="118" r="3.4" fill="${INK}" opacity=".8"/>
      <circle cx="112" cy="128" r="3" fill="${INK}" opacity=".8"/>
      <path d="M74 154h18M116 156h20" ${stroke}/>
    `,
  },
  vooc: {
    sil: "M62 78c-14-4-22-18-16-30 10-2 18 6 20 16 4-16 18-28 34-28s30 12 34 28c2-10 10-18 20-16 6 12-2 26-16 30 12 10 18 26 16 42-2 20-18 36-40 40 10 8 14 22 8 34-16-4-26-16-28-32-8 2-16 2-24 0-2 16-12 28-28 32-6-12-2-26 8-34-22-4-38-20-40-40-2-16 4-32 16-42Z",
    sticker: `
      <ellipse cx="100" cy="120" rx="40" ry="36" fill="${Y}" ${stroke}/>
      <circle cx="100" cy="74" r="32" fill="${Y}" ${stroke}/>
      <ellipse cx="68" cy="70" rx="12" ry="16" fill="${Y}" ${stroke}/>
      <ellipse cx="132" cy="70" rx="12" ry="16" fill="${Y}" ${stroke}/>
      <circle cx="88" cy="72" r="3.3" fill="${INK}"/>
      <circle cx="112" cy="72" r="3.3" fill="${INK}"/>
      <path d="M92 86c6 6 12 6 18 0" ${thin}/>
      <path d="M138 132c22 4 36 22 30 42-18-2-30-16-34-34" fill="${Y}" ${stroke}/>
      <path d="M64 150h16M116 152h18" ${stroke}/>
    `,
  },
  hama: {
    sil: "M40 120c-8-18 2-40 22-48 4-14 16-24 32-24 8 0 16 4 22 10 14-4 30 2 40 14 16 4 28 20 26 38-2 22-22 40-48 44H78c-22-2-38-16-38-34Z",
    sticker: `
      <ellipse cx="104" cy="118" rx="58" ry="40" fill="${Y}" ${stroke}/>
      <ellipse cx="78" cy="108" rx="28" ry="22" fill="${Y}" ${stroke}/>
      <circle cx="70" cy="78" r="10" fill="${Y}" ${stroke}/>
      <circle cx="96" cy="74" r="10" fill="${Y}" ${stroke}/>
      <circle cx="68" cy="104" r="3.2" fill="${INK}"/>
      <circle cx="86" cy="102" r="3.2" fill="${INK}"/>
      <path d="M62 118c10 8 24 8 34 0" ${thin}/>
      <path d="M64 156h20M124 158h22" ${stroke}/>
    `,
  },
  capybara: {
    sil: "M42 124c-6-20 8-42 30-48 4-14 16-24 32-22 10 2 18 8 22 18 20 2 38 18 40 40 2 22-16 42-42 46H80c-22-2-38-16-38-34Z",
    sticker: `
      <ellipse cx="108" cy="122" rx="54" ry="36" fill="${Y}" ${stroke}/>
      <ellipse cx="78" cy="100" rx="30" ry="26" fill="${Y}" ${stroke}/>
      <ellipse cx="62" cy="78" rx="10" ry="12" fill="${Y}" ${stroke}/>
      <ellipse cx="92" cy="74" rx="10" ry="12" fill="${Y}" ${stroke}/>
      <circle cx="70" cy="98" r="3.2" fill="${INK}"/>
      <circle cx="88" cy="96" r="3.2" fill="${INK}"/>
      <ellipse cx="78" cy="110" rx="8" ry="5" fill="${INK}"/>
      <path d="M66 156h20M124 158h22" ${stroke}/>
    `,
  },
  soc: {
    sil: "M58 70c-8-18 2-36 18-34 2 10-2 18-8 26 8-8 18-12 28-10 8-16 4-32-10-34-2 12 2 22 10 30 18 6 30 24 28 44 18-6 38 6 42 26 4 22-12 42-34 46-8 2-16 0-22-4 2 12-4 24-16 28-10-8-12-20-8-32-20 2-38-12-42-32-4-18 4-36 14-54Z",
    sticker: `
      <ellipse cx="92" cy="124" rx="36" ry="32" fill="${Y}" ${stroke}/>
      <circle cx="86" cy="82" r="28" fill="${Y}" ${stroke}/>
      <path d="M66 60c-6-16 2-28 14-26 0 10-4 18-10 24M104 58c8-16 4-28-8-28 0 10 2 18 8 26" fill="${Y}" ${stroke}/>
      <circle cx="76" cy="80" r="3.2" fill="${INK}"/>
      <circle cx="96" cy="78" r="3.2" fill="${INK}"/>
      <path d="M80 92c6 4 12 4 16 0" ${thin}/>
      <path d="M124 108c28-8 48 10 46 36-2 22-22 34-42 28 10-16 8-36-4-50" fill="${Y}" ${stroke}/>
      <path d="M70 154h16M104 156h16" ${stroke}/>
    `,
  },
  meerkat: {
    sil: "M78 176c-4-10 0-18 8-22-10-8-16-22-14-38-12-6-18-20-14-34-8-8-8-22 0-30 8 2 12 10 12 18 6-12 18-20 30-20s24 8 30 20c0-8 4-16 12-18 8 8 8 22 0 30 4 14-2 28-14 34 2 16-4 30-14 38 8 4 12 12 8 22H78Z",
    sticker: `
      <ellipse cx="100" cy="128" rx="28" ry="40" fill="${Y}" ${stroke}/>
      <circle cx="100" cy="72" r="30" fill="${Y}" ${stroke}/>
      <ellipse cx="74" cy="62" rx="10" ry="14" fill="${Y}" ${stroke}/>
      <ellipse cx="126" cy="62" rx="10" ry="14" fill="${Y}" ${stroke}/>
      <circle cx="90" cy="70" r="3.3" fill="${INK}"/>
      <circle cx="110" cy="70" r="3.3" fill="${INK}"/>
      <ellipse cx="100" cy="82" rx="6" ry="4" fill="${INK}"/>
      <path d="M92 90c6 5 12 5 16 0" ${thin}/>
      <path d="M78 166h16M108 166h16" ${stroke}/>
      <path d="M72 120c-10 8-12 20-6 28M128 120c10 8 12 20 6 28" ${stroke}/>
    `,
  },
  casau: {
    sil: "M22 112c-8-10-6-24 6-28 8 4 12 12 12 20 16-8 40-12 68-8 26 4 50 2 70-10 10 12 8 30-6 40-24 16-58 22-96 16-26-4-46-14-54-30Z",
    sticker: `
      <path d="M28 118c20-8 48-10 78-6 28 4 52 2 70-8 8 10 6 24-6 32-22 12-52 16-86 12-28-4-50-12-56-30Z" fill="${Y}" ${stroke}/>
      <path d="M36 112c-10-4-16-14-12-24 10 2 18 10 20 20" fill="${Y}" ${stroke}/>
      <circle cx="52" cy="108" r="3.2" fill="${INK}"/>
      <path d="M40 122c16 6 34 6 50 0" ${thin}/>
      <path d="M78 96c6-10 16-12 22-4M108 94c6-10 16-12 22-4M138 96c6-8 14-10 20-4" ${thin}/>
      <path d="M70 148l-8 16M118 150l-4 16M150 142l8 14" ${stroke}/>
    `,
  },
};

for (const [id, art] of Object.entries(ANIMALS)) {
  writeFileSync(join(OUT, `${id}-sticker.svg`), svg(art.sticker.trim()));
  writeFileSync(join(OUT, `${id}-silhouette.svg`), svg(`<path d="${art.sil}" fill="${Y}" ${stroke}/>`));
  writeFileSync(join(OUT, `${id}-mask.svg`), svg(`<path d="${art.sil}" fill="#000"/>`));
  writeFileSync(join(OUT, `${id}-outline.svg`), svg(`<path d="${art.sil}" fill="none" ${stroke}/>`));
}

console.log(`Wrote art for ${Object.keys(ANIMALS).length} animals`);
