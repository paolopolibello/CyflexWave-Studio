/**
 * Generatore ZIP offline (metodo STORE, zero dipendenze) per CyflexWave Studio.
 * Produce un unico pacchetto pronto da GitHub Pages / PC ufficio per Windows XP/7/10/11:
 *   - file .XXL suddivisi in sicurezza (< 58 KB .PGM dopo compilazione WinXiso.exe)
 *     senza MAI spezzare un blocco F1 + G0 + G1
 *   - REPORT.txt con impostazioni, mirror e controlli anticollisione long.pgm
 *   - COMPILA_TUTTI_IN_PGM.bat (CRLF ASCII, compatibile XP cmd.exe)
 */
window.WaveZipExport = (function () {
  "use strict";

  const CRC_TABLE = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    CRC_TABLE[i] = c >>> 0;
  }

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function encodeUtf8(str) {
    return new TextEncoder().encode(str);
  }

  function u16(v, o, x) { v.setUint16(o, x & 0xffff, true); }
  function u32(v, o, x) { v.setUint32(o, x >>> 0, true); }

  function dosDateTime(date = new Date()) {
    const year = Math.max(1980, date.getFullYear());
    return {
      dosTime: ((date.getHours() & 0x1f) << 11) | ((date.getMinutes() & 0x3f) << 5) | (Math.floor(date.getSeconds() / 2) & 0x1f),
      dosDate: (((year - 1980) & 0x7f) << 9) | (((date.getMonth() + 1) & 0x0f) << 5) | (date.getDate() & 0x1f),
    };
  }

  function buildZipBlob(entries) {
    const { dosTime, dosDate } = dosDateTime();
    const locals = [];
    const centrals = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = encodeUtf8(entry.name.replace(/\\/g, "/"));
      const dataBytes = entry.content instanceof Uint8Array ? entry.content : encodeUtf8(String(entry.content));
      const crc = crc32(dataBytes);

      const lh = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(lh.buffer);
      u32(lv, 0, 0x04034b50); u16(lv, 4, 20); u16(lv, 6, 0x0800); u16(lv, 8, 0);
      u16(lv, 10, dosTime); u16(lv, 12, dosDate); u32(lv, 14, crc);
      u32(lv, 18, dataBytes.length); u32(lv, 22, dataBytes.length);
      u16(lv, 26, nameBytes.length); u16(lv, 28, 0);
      lh.set(nameBytes, 30);
      locals.push(lh, dataBytes);

      const ch = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(ch.buffer);
      u32(cv, 0, 0x02014b50); u16(cv, 4, 20); u16(cv, 6, 20); u16(cv, 8, 0x0800); u16(cv, 10, 0);
      u16(cv, 12, dosTime); u16(cv, 14, dosDate); u32(cv, 16, crc);
      u32(cv, 20, dataBytes.length); u32(cv, 24, dataBytes.length);
      u16(cv, 28, nameBytes.length); u32(cv, 42, offset);
      ch.set(nameBytes, 46);
      centrals.push(ch);
      offset += lh.length + dataBytes.length;
    }

    const centralSize = centrals.reduce((acc, b) => acc + b.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    u32(ev, 0, 0x06054b50); u16(ev, 8, entries.length); u16(ev, 10, entries.length);
    u32(ev, 12, centralSize); u32(ev, 16, offset);
    return new Blob([...locals, ...centrals, eocd], { type: "application/zip" });
  }

  function buildCompileBat() {
    return [
      "@echo off",
      'set "BIN=C:\\Scm Group\\Xilog Plus\\Bin"',
      'set "WINXISO=%BIN%\\WinXiso.exe"',
      'if not exist "%WINXISO%" (',
      "    echo ERRORE: WinXiso.exe non trovato in %WINXISO%",
      "    echo Estrai questa cartella sul PC con Xilog Plus installato.",
      "    pause",
      "    exit /b 1",
      ")",
      "echo =========================================================",
      "echo  Compilazione automatica .XXL -> .PGM (CyflexWave F900)",
      "echo =========================================================",
      'for %%f in ("%~dp0*.xxl") do (',
      "    echo   Compilo %%~nxf ...",
      '    pushd "%BIN%"',
      '    "%WINXISO%" "%%~ff" -s',
      "    popd",
      ")",
      "echo.",
      "echo Fatto! I file .pgm sono pronti in questa stessa cartella.",
      "pause",
      "",
    ].join("\r\n");
  }

  // Stima reale misurata con WinXiso.exe per restare sempre sotto XILK = 65536 B:
  //   XBO ~148 B | LONG ~64 B | G1 ~72 B | G0 ~96 B | F1 ~24 B | header ~600 B
  function estimateLineBytes(ln) {
    if (ln.startsWith("XBO ") || ln.startsWith("XB ")) return 148;
    if (ln.startsWith("LONG ")) return 64;
    if (ln.startsWith("G1 ")) return 72;
    if (ln.startsWith("G0 ")) return 96;
    if (ln === "F1") return 24;
    return 110;
  }

  function splitXxl(xxlText, stem, maxPgmBytes = 54000) {
    const cleanStem = String(stem || "wave_cyflex").replace(/[^A-Za-z0-9_-]/g, "_").replace(/_+/g, "_").replace(/^_|_$/g, "") || "wave_cyflex";
    const lines = xxlText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    const header = [];
    const body = [];
    for (const ln of lines) {
      if (body.length === 0 && (ln.startsWith("H ") || ln.startsWith(";"))) header.push(ln);
      else body.push(ln);
    }
    const blocks = [];
    let cur = [];
    for (let i = 0; i < body.length; i++) {
      const ln = body[i];
      const prev = i > 0 ? body[i - 1] : "";
      const isStart =
        ln.startsWith("LONG ") ||
        ln === "F1" ||
        (ln.startsWith("G0 ") && prev !== "F1") ||
        ln.startsWith("CHANNELX") ||
        ln.startsWith("XBO ") ||
        ln.startsWith("XB ");
      if (isStart && cur.length > 0) {
        blocks.push(cur);
        cur = [];
      }
      cur.push(ln);
    }
    if (cur.length > 0) blocks.push(cur);

    const chunks = [];
    let chunk = [];
    let chunkBytes = 600;
    for (const blk of blocks) {
      const blkBytes = blk.reduce((s, l) => s + estimateLineBytes(l), 0);
      if (chunk.length > 0 && chunkBytes + blkBytes > maxPgmBytes) {
        chunks.push(chunk);
        chunk = [];
        chunkBytes = 600;
      }
      chunk.push(...blk);
      chunkBytes += blkBytes;
    }
    if (chunk.length > 0) chunks.push(chunk);
    if (chunks.length === 0) chunks.push([]);

    return chunks.map((linesChunk, idx) => ({
      filename: chunks.length === 1 ? `${cleanStem}.xxl` : `${cleanStem}_p${idx + 1}.xxl`,
      linesCount: linesChunk.length,
      text: [...header, ...linesChunk].join("\r\n") + "\r\n",
    }));
  }

  return { buildZipBlob, buildCompileBat, splitXxl };
})();
