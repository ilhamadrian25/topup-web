// Bersihkan logo sumber (sisa bercak hapus background) → public/logo.png, ikon app, favicon.
// Pakai: node scripts/build-logo.mjs <logo-sumber.png>
import sharp from "sharp";
import { writeFileSync } from "node:fs";

const src = process.argv[2];
// Kotak ikon di gambar sumber 1254×1254; dipotong 4px ke dalam supaya tepi kotor ikut hilang.
const box = { left: 135, top: 150, width: 986, height: 954 };
const mask = Buffer.from(`<svg width="${box.width}" height="${box.height}"><rect width="${box.width}" height="${box.height}" rx="250" fill="#fff"/></svg>`);
const flat = await sharp(src).extract(box).flatten({ background: "#ff5a00" }).png().toBuffer();
const rounded = await sharp(flat).ensureAlpha().composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
const square = (size) => sharp(rounded).resize(size, size, { fit: "fill" }).png({ compressionLevel: 9 });

await square(512).toFile("public/logo.png");
await square(192).toFile("src/app/icon.png");
await square(180).flatten({ background: "#ffffff" }).toFile("src/app/apple-icon.png");

// ICO berisi PNG 48×48.
const png = await square(48).toBuffer();
const head = Buffer.alloc(22);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(1, 4);
head.writeUInt8(48, 6);
head.writeUInt8(48, 7);
head.writeUInt16LE(1, 10);
head.writeUInt16LE(32, 12);
head.writeUInt32LE(png.length, 14);
head.writeUInt32LE(22, 18);
writeFileSync("src/app/favicon.ico", Buffer.concat([head, png]));
