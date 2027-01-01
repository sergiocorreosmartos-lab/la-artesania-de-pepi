/*
 * Compact pure-JS QR Code Model 2 generator (Byte mode, ECC Level M, Versions 1..10)
 * Exposes window.PepiQR.toSVG(text) and window.PepiQR.toDataURL(text, size)
 */
(function (global) {
  "use strict";

  // Galois Field GF(256) with primitive polynomial 0x11d
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  }

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGenerator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, ecLen) {
    const gen = rsGenerator(ecLen);
    const res = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      for (let j = 0; j < ecLen - 1; j++) res[j] = res[j + 1];
      res[ecLen - 1] = 0;
      for (let j = 0; j < ecLen; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return res;
  }

  // Version tables for ECC Level M: [totalCodewords, ecPerBlock, blocksG1, dataG1, blocksG2, dataG2, alignCoords]
  const VERSIONS = {
    1:  [26,  10, 1, 16, 0,  0, []],
    2:  [44,  16, 1, 28, 0,  0, [6, 18]],
    3:  [70,  26, 1, 44, 0,  0, [6, 22]],
    4:  [100, 18, 2, 32, 0,  0, [6, 26]],
    5:  [134, 24, 2, 43, 0,  0, [6, 30]],
    6:  [172, 16, 4, 27, 0,  0, [6, 34]],
    7:  [196, 18, 4, 31, 0,  0, [6, 22, 38]],
    8:  [242, 22, 2, 38, 2, 39, [6, 24, 42]],
    9:  [292, 22, 3, 36, 2, 37, [6, 26, 46]],
    10: [346, 26, 4, 43, 1, 44, [6, 28, 50]],
  };

  function encodeUTF8(str) {
    if (typeof TextEncoder !== "undefined") {
      return Array.from(new TextEncoder().encode(str));
    }
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
      let c = str.charCodeAt(i);
      if (c < 128) bytes.push(c);
      else if (c < 2048) bytes.push((c >> 6) | 192, (c & 63) | 128);
      else bytes.push((c >> 12) | 224, ((c >> 6) & 63) | 128, (c & 63) | 128);
    }
    return bytes;
  }

  function chooseVersion(byteLen) {
    for (let v = 1; v <= 10; v++) {
      const info = VERSIONS[v];
      const totalData = info[2] * info[3] + info[4] * info[5];
      const countBits = v <= 9 ? 8 : 16;
      const neededBits = 4 + countBits + byteLen * 8;
      if (neededBits <= totalData * 8) return v;
    }
    return 10;
  }

  function buildCodewords(bytes, version) {
    const [, ecPerBlock, b1, d1, b2, d2] = VERSIONS[version];
    const totalData = b1 * d1 + b2 * d2;
    const bits = [];
    function pushBits(val, len) {
      for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
    }

    // Mode indicator: Byte (0100)
    pushBits(0b0100, 4);
    pushBits(bytes.length, version <= 9 ? 8 : 16);
    for (const b of bytes) pushBits(b, 8);

    const maxBits = totalData * 8;
    const term = Math.min(4, maxBits - bits.length);
    pushBits(0, term);
    while (bits.length % 8 !== 0) bits.push(0);

    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      data.push(byte);
    }
    const padBytes = [0xec, 0x11];
    let p = 0;
    while (data.length < totalData) {
      data.push(padBytes[p % 2]);
      p++;
    }

    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let i = 0; i < b1; i++) {
      const blk = data.slice(offset, offset + d1);
      offset += d1;
      dataBlocks.push(blk);
      ecBlocks.push(rsRemainder(blk, ecPerBlock));
    }
    for (let i = 0; i < b2; i++) {
      const blk = data.slice(offset, offset + d2);
      offset += d2;
      dataBlocks.push(blk);
      ecBlocks.push(rsRemainder(blk, ecPerBlock));
    }

    const out = [];
    const maxDataLen = Math.max(d1, d2);
    for (let i = 0; i < maxDataLen; i++) {
      for (const blk of dataBlocks) {
        if (i < blk.length) out.push(blk[i]);
      }
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (const ec of ecBlocks) out.push(ec[i]);
    }
    return out;
  }

  function makeMatrix(version, codewords) {
    const size = version * 4 + 17;
    const grid = Array.from({ length: size }, () => new Int8Array(size)); // 0 empty, 1 dark, -1 light
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    function setMod(r, c, dark, func) {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      grid[r][c] = dark ? 1 : -1;
      if (func) isFunc[r][c] = 1;
    }

    function placeFinder(r0, c0) {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr, c = c0 + dc;
          if (r < 0 || c < 0 || r >= size || c >= size) continue;
          const dist = Math.max(Math.abs(dr - 3), Math.abs(dc - 3));
          const dark = dist !== 2 && dist !== 4;
          setMod(r, c, dark, true);
        }
      }
    }

    placeFinder(0, 0);
    placeFinder(0, size - 7);
    placeFinder(size - 7, 0);

    // Alignment patterns
    const coords = VERSIONS[version][6];
    for (const r of coords) {
      for (const c of coords) {
        if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dist = Math.max(Math.abs(dr), Math.abs(dc));
            setMod(r + dr, c + dc, dist !== 1, true);
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      const dark = i % 2 === 0;
      if (!isFunc[6][i]) setMod(6, i, dark, true);
      if (!isFunc[i][6]) setMod(i, 6, dark, true);
    }

    // Reserve format areas + dark module
    for (let i = 0; i < 9; i++) {
      if (!isFunc[8][i]) isFunc[8][i] = 1;
      if (!isFunc[i][8]) isFunc[i][8] = 1;
    }
    for (let i = size - 8; i < size; i++) {
      isFunc[8][i] = 1;
      isFunc[i][8] = 1;
    }
    setMod(size - 8, 8, true, true);

    // Version info for v >= 7
    if (version >= 7) {
      let rem = version;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const bits = (version << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const dark = ((bits >>> i) & 1) === 1;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        setMod(a, b, dark, true);
        setMod(b, a, dark, true);
      }
    }

    // Place data bits in zigzag
    let bitIdx = 0;
    const totalBits = codewords.length * 8;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - vert : vert;
        for (let j = 0; j < 2; j++) {
          const x = right - j;
          if (!isFunc[y][x]) {
            let dark = false;
            if (bitIdx < totalBits) {
              dark = ((codewords[bitIdx >> 3] >>> (7 - (bitIdx & 7))) & 1) === 1;
            }
            // Apply mask 0: (y + x) % 2 === 0
            if ((y + x) % 2 === 0) dark = !dark;
            grid[y][x] = dark ? 1 : -1;
            bitIdx++;
          }
        }
      }
    }

    // Format info: ECC Level M (00) + Mask 0 (000) => data = 0b00000
    // BCH(15,5) with mask 0x5412 => 0x5412
    const formatBits = 0x5412;
    for (let i = 0; i <= 5; i++) setMod(8, i, ((formatBits >>> (14 - i)) & 1) === 1, true);
    setMod(8, 7, ((formatBits >>> 8) & 1) === 1, true);
    setMod(8, 8, ((formatBits >>> 7) & 1) === 1, true);
    setMod(7, 8, ((formatBits >>> 6) & 1) === 1, true);
    for (let i = 9; i < 15; i++) setMod(14 - i, 8, ((formatBits >>> (14 - i)) & 1) === 1, true);

    for (let i = 0; i < 8; i++) setMod(8, size - 1 - i, ((formatBits >>> i) & 1) === 1, true);
    for (let i = 8; i < 15; i++) setMod(size - 15 + i, 8, ((formatBits >>> i) & 1) === 1, true);

    return { size, grid };
  }

  function generate(text) {
    const bytes = encodeUTF8(String(text || "https://la-artesania-de-pepi.pages.dev"));
    const version = chooseVersion(bytes.length);
    const codewords = buildCodewords(bytes, version);
    return makeMatrix(version, codewords);
  }

  function toSVG(text, fgColor, bgColor) {
    const { size, grid } = generate(text);
    const margin = 4;
    const total = size + margin * 2;
    const fg = fgColor || "#2A2017";
    const bg = bgColor || "#FFFFFF";
    let rects = "";
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c] === 1) {
          rects += `<rect x="${c + margin}" y="${r + margin}" width="1" height="1"/>`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="${bg}"/><g fill="${fg}">${rects}</g></svg>`;
  }

  function toDataURL(text, pixelSize) {
    const px = pixelSize || 512;
    const { size, grid } = generate(text);
    const margin = 4;
    const total = size + margin * 2;
    const scale = Math.floor(px / total);
    const finalPx = total * scale;
    const canvas = document.createElement("canvas");
    canvas.width = finalPx;
    canvas.height = finalPx;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, finalPx, finalPx);
    ctx.fillStyle = "#2A2017";
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c] === 1) {
          ctx.fillRect((c + margin) * scale, (r + margin) * scale, scale, scale);
        }
      }
    }
    return canvas.toDataURL("image/png");
  }

  global.PepiQR = { generate, toSVG, toDataURL };
})(typeof window !== "undefined" ? window : globalThis);
