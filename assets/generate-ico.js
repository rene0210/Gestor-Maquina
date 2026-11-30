const fs = require('fs');
const path = require('path');

const WIDTH = 512;
const HEIGHT = 512;

// Cores
const BLUE_DARK = [30, 58, 138];    // #1e3a8a
const BLUE_MED = [30, 64, 175];     // #1e40af
const WHITE = [255, 255, 255];
const GREEN = [16, 185, 129];       // #10b981
const RED = [239, 68, 68];          // #ef4444
const GRAY_LIGHT = [226, 232, 240]; // #e2e8f0

// Cria canvas RGBA
function createCanvas(w, h) {
  return new Uint8Array(w * h * 4);
}

function setPixel(img, w, h, x, y, r, g, b, a = 255) {
  if (x < 0 || x >= w || y < 0 || y >= h) return;
  const i = (y * w + x) * 4;
  img[i] = r;
  img[i + 1] = g;
  img[i + 2] = b;
  img[i + 3] = a;
}

function fillRect(img, w, h, x, y, wd, ht, r, g, b, a = 255) {
  for (let yy = y; yy < y + ht; yy++) {
    for (let xx = x; xx < x + wd; xx++) {
      setPixel(img, w, h, xx, yy, r, g, b, a);
    }
  }
}

function drawCircle(img, w, h, cx, cy, r, cr, cg, cb, ca = 255) {
  for (let yy = cy - r; yy <= cy + r; yy++) {
    for (let xx = cx - r; xx <= cx + r; xx++) {
      const dx = xx - cx;
      const dy = yy - cy;
      if (dx * dx + dy * dy <= r * r) {
        setPixel(img, w, h, xx, yy, cr, cg, cb, ca);
      }
    }
  }
}

function drawRoundedRect(img, w, h, x, y, wd, ht, rx, ry, r, g, b, a = 255) {
  // Simplificado: retângulo com cantos arredondados aproximado
  for (let yy = y; yy < y + ht; yy++) {
    for (let xx = x; xx < x + wd; xx++) {
      // Verifica se está dentro dos cantos arredondados
      let inCorner = false;
      // Canto superior esquerdo
      if (xx < x + rx && yy < y + ry) {
        const dx = xx - (x + rx);
        const dy = yy - (y + ry);
        if (dx * dx + dy * dy > rx * ry) inCorner = true;
      }
      // Canto superior direito
      if (xx > x + wd - rx && yy < y + ry) {
        const dx = xx - (x + wd - rx);
        const dy = yy - (y + ry);
        if (dx * dx + dy * dy > rx * ry) inCorner = true;
      }
      // Canto inferior esquerdo
      if (xx < x + rx && yy > y + ht - ry) {
        const dx = xx - (x + rx);
        const dy = yy - (y + ht - ry);
        if (dx * dx + dy * dy > rx * ry) inCorner = true;
      }
      // Canto inferior direito
      if (xx > x + wd - rx && yy > y + ht - ry) {
        const dx = xx - (x + wd - rx);
        const dy = yy - (y + ht - ry);
        if (dx * dx + dy * dy > rx * ry) inCorner = true;
      }
      if (!inCorner) {
        setPixel(img, w, h, xx, yy, r, g, b, a);
      }
    }
  }
}

// Desenha o ícone em um canvas
function drawIcon(img, w, h) {
  // Fundo azul com gradiente simulado
  for (let yy = 0; yy < h; yy++) {
    for (let xx = 0; xx < w; xx++) {
      // Gradiente simples do azul escuro para azul médio
      const t = (xx + yy) / (w + h);
      const r = Math.round(BLUE_DARK[0] + (BLUE_MED[0] - BLUE_DARK[0]) * t);
      const g = Math.round(BLUE_DARK[1] + (BLUE_MED[1] - BLUE_DARK[1]) * t);
      const b = Math.round(BLUE_DARK[2] + (BLUE_MED[2] - BLUE_DARK[2]) * t);
      setPixel(img, w, h, xx, yy, r, g, b, 255);
    }
  }

  // Tela do computador (branco)
  const screenX = Math.round(w * 0.125);
  const screenY = Math.round(h * 0.25);
  const screenW = Math.round(w * 0.75);
  const screenH = Math.round(h * 0.5);
  const screenRx = Math.round(w * 0.05);
  drawRoundedRect(img, w, h, screenX, screenY, screenW, screenH, screenRx, screenRx, WHITE[0], WHITE[1], WHITE[2], 255);

  // Barras de informação (cinza claro)
  const barY1 = Math.round(h * 0.39);
  const barY2 = Math.round(h * 0.50);
  const barX = Math.round(w * 0.25);
  const barW = Math.round(w * 0.5);
  const barH = Math.round(h * 0.06);
  fillRect(img, w, h, barX, barY1, barW, barH, GRAY_LIGHT[0], GRAY_LIGHT[1], GRAY_LIGHT[2], 255);
  fillRect(img, w, h, barX, barY2, barW, barH, GRAY_LIGHT[0], GRAY_LIGHT[1], GRAY_LIGHT[2], 255);

  // Círculo online (verde)
  const circleY = Math.round(h * 0.625);
  const circleR = Math.round(h * 0.05);
  drawCircle(img, w, h, Math.round(w * 0.3125), circleY, circleR, GREEN[0], GREEN[1], GREEN[2], 255);

  // Círculo offline (vermelho)
  drawCircle(img, w, h, Math.round(w * 0.6875), circleY, circleR, RED[0], RED[1], RED[2], 255);

  // Detalhe branco nos círculos
  drawCircle(img, w, h, Math.round(w * 0.3125), circleY, Math.round(circleR * 0.33), 255, 255, 255, 80);
  drawCircle(img, w, h, Math.round(w * 0.6875), circleY, Math.round(circleR * 0.33), 255, 255, 255, 80);
}

// Converte RGBA para BMP (bottom-up, BGR)
function rgbaToBMP(img, w, h) {
  const rowSize = Math.ceil((w * 32) / 32) * 4; // 32 bits = 4 bytes por pixel, alinhado a 4 bytes
  const dataSize = rowSize * h;
  const headerSize = 40; // BITMAPINFOHEADER
  const fileSize = 14 + headerSize + dataSize;

  const bmp = new Uint8Array(fileSize);

  // BMP Header (14 bytes)
  bmp[0] = 0x42; // 'B'
  bmp[1] = 0x4D; // 'M'
  bmp[2] = fileSize & 0xFF;
  bmp[3] = (fileSize >> 8) & 0xFF;
  bmp[4] = (fileSize >> 16) & 0xFF;
  bmp[5] = (fileSize >> 24) & 0xFF;
  bmp[6] = 0; bmp[7] = 0; bmp[8] = 0; bmp[9] = 0; // Reserved
  bmp[10] = 14 + headerSize; bmp[11] = 0; bmp[12] = 0; bmp[13] = 0; // Offset

  // DIB Header (40 bytes)
  bmp[14] = headerSize & 0xFF; bmp[15] = 0; bmp[16] = 0; bmp[17] = 0;
  bmp[18] = w & 0xFF; bmp[19] = (w >> 8) & 0xFF; bmp[20] = (w >> 16) & 0xFF; bmp[21] = (w >> 24) & 0xFF;
  bmp[22] = h & 0xFF; bmp[23] = (h >> 8) & 0xFF; bmp[24] = (h >> 16) & 0xFF; bmp[25] = (h >> 24) & 0xFF;
  bmp[26] = 1; bmp[27] = 0; // Planes
  bmp[28] = 32; bmp[29] = 0; // Bit count
  bmp[30] = 0; bmp[31] = 0; bmp[32] = 0; bmp[33] = 0; // Compression (BI_RGB)
  bmp[34] = dataSize & 0xFF; bmp[35] = (dataSize >> 8) & 0xFF; bmp[36] = (dataSize >> 16) & 0xFF; bmp[37] = (dataSize >> 24) & 0xFF;
  bmp[38] = 0; bmp[39] = 0; bmp[40] = 0; bmp[41] = 0; // X pixels per meter
  bmp[42] = 0; bmp[43] = 0; bmp[43] = 0; bmp[44] = 0; // Y pixels per meter
  bmp[45] = 0; bmp[46] = 0; bmp[47] = 0; bmp[48] = 0; // Colors used
  bmp[49] = 0; bmp[50] = 0; bmp[51] = 0; bmp[52] = 0; // Important colors

  // Pixel data (BMP is bottom-up, BGR order)
  let offset = 14 + headerSize;
  for (let yy = h - 1; yy >= 0; yy--) {
    let rowOffset = offset;
    for (let xx = 0; xx < w; xx++) {
      const i = (yy * w + xx) * 4;
      const a = img[i + 3];
      // Pré-multiplica alpha simples
      const r = Math.round((img[i] * a) / 255);
      const g = Math.round((img[i + 1] * a) / 255);
      const b = Math.round((img[i + 2] * a) / 255);
      bmp[rowOffset] = b;     // Blue
      bmp[rowOffset + 1] = g; // Green
      bmp[rowOffset + 2] = r; // Red
      bmp[rowOffset + 3] = a; // Alpha
      rowOffset += 4;
    }
    offset += rowSize;
  }

  return bmp;
}

// Gera arquivo ICO
function generateICO(sizes) {
  const images = [];
  const bmpDatas = [];

  for (const size of sizes) {
    const img = createCanvas(size, size);
    drawIcon(img, size, size);
    const bmp = rgbaToBMP(img, size, size);
    bmpDatas.push(bmp);
  }

  // Calcula offsets
  let offset = 6 + sizes.length * 16;
  const offsets = [];
  for (const bmp of bmpDatas) {
    offsets.push(offset);
    offset += bmp.length;
  }

  // Monta o arquivo ICO
  const headerSize = 6 + sizes.length * 16;
  const ico = new Uint8Array(headerSize + bmpDatas.reduce((sum, b) => sum + b.length, 0));

  // Header
  ico[0] = 0; ico[1] = 0; // Reserved
  ico[2] = 1; ico[3] = 0; // Type = 1 (ICO)
  ico[4] = sizes.length & 0xFF; ico[5] = (sizes.length >> 8) & 0xFF; // Count

  // Directory entries
  let entryOffset = 6;
  for (let i = 0; i < sizes.length; i++) {
    const size = sizes[i];
    const w = size >= 256 ? 0 : size; // 0 means 256
    const h = size >= 256 ? 0 : size;
    ico[entryOffset] = w;
    ico[entryOffset + 1] = h;
    ico[entryOffset + 2] = 0; // Color count
    ico[entryOffset + 3] = 0; // Reserved
    ico[entryOffset + 4] = 1; ico[entryOffset + 5] = 0; // Planes
    ico[entryOffset + 6] = 32; ico[entryOffset + 7] = 0; // Bit count
    const bmpSize = bmpDatas[i].length;
    ico[entryOffset + 8] = bmpSize & 0xFF;
    ico[entryOffset + 9] = (bmpSize >> 8) & 0xFF;
    ico[entryOffset + 10] = (bmpSize >> 16) & 0xFF;
    ico[entryOffset + 11] = (bmpSize >> 24) & 0xFF;
    ico[entryOffset + 12] = offsets[i] & 0xFF;
    ico[entryOffset + 13] = (offsets[i] >> 8) & 0xFF;
    ico[entryOffset + 14] = (offsets[i] >> 16) & 0xFF;
    ico[entryOffset + 15] = (offsets[i] >> 24) & 0xFF;
    entryOffset += 16;
  }

  // Image data
  let dataOffset = headerSize;
  for (const bmp of bmpDatas) {
    ico.set(bmp, dataOffset);
    dataOffset += bmp.length;
  }

  return Buffer.from(ico);
}

// Gera o arquivo
const sizes = [16, 32, 48, 64, 128, 256];
const icoData = generateICO(sizes);
const outPath = path.join(__dirname, 'icon.ico');
fs.writeFileSync(outPath, icoData);
console.log(`Arquivo .ico gerado: ${outPath} (${icoData.length} bytes)`);
