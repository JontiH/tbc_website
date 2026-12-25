// Writes a PNG and SVG QR code per plant, plus a labelled PDF, to qr-codes/.
import { createWriteStream } from "node:fs";
import { mkdir, readdir, readFile } from "node:fs/promises";
import QRCode from "qrcode";
import PDFDocument from "pdfkit";

const BASE = "https://torontobeekeeping.ca/plants/";
const SRC = new URL("../src/content/plants/", import.meta.url);
const OUT = new URL("../qr-codes/", import.meta.url);
const options = { errorCorrectionLevel: "M", margin: 4 };

const field = (text, key) => text.match(new RegExp(`^${key}: *(.+)$`, "m"))[1].trim();

const plants = [];
for (const file of (await readdir(SRC)).filter((f) => f.endsWith(".md"))) {
  const text = await readFile(new URL(file, SRC), "utf8");
  const slug = file.replace(/\.md$/, "");
  plants.push({ slug, url: BASE + slug, name: field(text, "name"), latin: field(text, "latin") });
}
plants.sort((a, b) => a.name.localeCompare(b.name));

await mkdir(OUT, { recursive: true });
for (const { slug, url } of plants) {
  await QRCode.toFile(new URL(`${slug}.png`, OUT).pathname, url, { ...options, width: 1200 });
  await QRCode.toFile(new URL(`${slug}.svg`, OUT).pathname, url, { ...options, type: "svg" });
}

const COLS = 2;
const ROWS = 4;
const MARGIN = 36;
const QR_SIZE = 108;
const doc = new PDFDocument({ size: "LETTER", margin: MARGIN, info: { Title: "Native plant QR codes" } });
doc.pipe(createWriteStream(new URL("native-plant-qr-codes.pdf", OUT)));
const cellW = (doc.page.width - 2 * MARGIN) / COLS;
const cellH = (doc.page.height - 2 * MARGIN) / ROWS;

plants.forEach(({ url, name, latin }, i) => {
  const slot = i % (COLS * ROWS);
  if (i > 0 && slot === 0) doc.addPage();
  const x = MARGIN + (slot % COLS) * cellW;
  const y = MARGIN + Math.floor(slot / COLS) * cellH;

  const { modules } = QRCode.create(url, options);
  const unit = QR_SIZE / modules.size;
  const left = x + (cellW - QR_SIZE) / 2;
  const top = y + 12;
  for (let row = 0; row < modules.size; row++) {
    for (let col = 0; col < modules.size; col++) {
      if (modules.get(row, col)) doc.rect(left + col * unit, top + row * unit, unit, unit);
    }
  }
  doc.fill("black");

  const line = { width: cellW, align: "center", lineBreak: false };
  doc.font("Helvetica-Bold").fontSize(14).text(name, x, top + QR_SIZE + 12, line);
  doc.font("Helvetica-Oblique").fontSize(10).text(latin, x, top + QR_SIZE + 29, line);
  doc.font("Helvetica").fontSize(7.5).text(url, x, top + QR_SIZE + 43, line);
});
doc.end();

console.log(`${plants.length} plants written to qr-codes/`);
