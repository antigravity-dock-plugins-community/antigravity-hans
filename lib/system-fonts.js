const fs = require('fs');
const os = require('os');
const path = require('path');

const FONT_EXT_RE = /\.(ttf|otf|ttc)$/i;

function decodeNameString(raw, platformId) {
  if (!raw || raw.length === 0) return '';
  if (platformId === 0 || platformId === 3) {
    const swapped = Buffer.allocUnsafe(raw.length);
    for (let i = 0; i + 1 < raw.length; i += 2) {
      swapped[i] = raw[i + 1];
      swapped[i + 1] = raw[i];
    }
    if (raw.length % 2 === 1) {
      swapped[raw.length - 1] = raw[raw.length - 1];
    }
    return swapped.toString('utf16le').replace(/\0/g, '').trim();
  }
  return raw.toString('latin1').replace(/\0/g, '').trim();
}

function readSfntNameTable(fd, tableStart) {
  const header = Buffer.alloc(12);
  if (fs.readSync(fd, header, 0, 12, tableStart) < 12) return null;
  const sfnt = header.toString('ascii', 0, 4);
  if (sfnt !== '\x00\x01\x00\x00' && sfnt !== 'OTTO' && sfnt !== 'true') {
    return null;
  }

  const numTables = header.readUInt16BE(4);
  if (numTables === 0 || numTables > 128) return null;

  const dir = Buffer.alloc(numTables * 16);
  if (fs.readSync(fd, dir, 0, dir.length, tableStart + 12) < dir.length) return null;

  for (let i = 0; i < numTables; i += 1) {
    const off = i * 16;
    if (dir.toString('ascii', off, off + 4) !== 'name') continue;

    const tblOffset = dir.readUInt32BE(off + 8);
    const tblLen = Math.min(dir.readUInt32BE(off + 12), 256 * 1024);
    if (tblLen < 6) return null;

    const tbl = Buffer.alloc(tblLen);
    const bytesRead = fs.readSync(fd, tbl, 0, tblLen, tblOffset);
    if (bytesRead < 6) return null;

    const count = tbl.readUInt16BE(2);
    const strOff = tbl.readUInt16BE(4);
    const families = [];
    const familySeen = new Set();
    const styles = new Set();
    let englishFamily = '';
    let preferredEnglishFamily = '';

    for (let j = 0; j < count; j += 1) {
      const rec = 6 + j * 12;
      if (rec + 12 > bytesRead) break;

      const pid = tbl.readUInt16BE(rec);
      const lid = tbl.readUInt16BE(rec + 4);
      const nid = tbl.readUInt16BE(rec + 6);
      const slen = tbl.readUInt16BE(rec + 8);
      const soff = tbl.readUInt16BE(rec + 10);

      if (nid !== 1 && nid !== 2 && nid !== 16 && nid !== 17) continue;
      if (strOff + soff + slen > bytesRead) continue;

      const value = decodeNameString(tbl.subarray(strOff + soff, strOff + soff + slen), pid);
      if (!value) continue;

      if (nid === 1 || nid === 16) {
        const lower = value.toLowerCase();
        if (!familySeen.has(lower)) {
          familySeen.add(lower);
          families.push(value);
        }
        if (pid === 3 && lid === 1033) {
          if (nid === 16 && !preferredEnglishFamily) preferredEnglishFamily = value;
          if (nid === 1 && !englishFamily) englishFamily = value;
        }
      } else if (nid === 2 || nid === 17) {
        styles.add(value);
      }
    }

    const primaryFamily = preferredEnglishFamily || englishFamily || families[0] || '';
    if (!primaryFamily) return null;

    return {
      primaryFamily,
      aliases: families,
      styles: [...styles],
    };
  }

  return null;
}

function readFontFileEntries(filePath) {
  let fd;
  try {
    fd = fs.openSync(filePath, 'r');
    const hdr = Buffer.alloc(16);
    if (fs.readSync(fd, hdr, 0, 12, 0) < 12) return [];
    const sfnt = hdr.toString('ascii', 0, 4);
    if (sfnt === 'ttcf') {
      if (fs.readSync(fd, hdr, 0, 16, 0) < 16) return [];
      const numFonts = Math.min(hdr.readUInt32BE(8), 64);
      if (numFonts === 0) return [];
      const offs = Buffer.alloc(numFonts * 4);
      if (fs.readSync(fd, offs, 0, offs.length, 12) < offs.length) return [];
      const entries = [];
      for (let i = 0; i < numFonts; i += 1) {
        const parsed = readSfntNameTable(fd, offs.readUInt32BE(i * 4));
        if (parsed) entries.push(parsed);
      }
      return entries;
    }
    const single = readSfntNameTable(fd, 0);
    return single ? [single] : [];
  } catch {
    return [];
  } finally {
    if (fd !== undefined) {
      try { fs.closeSync(fd); } catch {}
    }
  }
}

function getDefaultFontDirectories() {
  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), 'AppData', 'Local');
    const winDir = process.env.WINDIR || 'C:\\Windows';
    return [
      { dir: path.join(localAppData, 'Microsoft', 'Windows', 'Fonts'), userInstalled: true },
      { dir: path.join(winDir, 'Fonts'), userInstalled: false },
    ];
  }
  if (process.platform === 'darwin') {
    return [
      { dir: path.join(os.homedir(), 'Library', 'Fonts'), userInstalled: true },
      { dir: '/Library/Fonts', userInstalled: false },
      { dir: '/System/Library/Fonts', userInstalled: false },
    ];
  }
  return [
    { dir: path.join(os.homedir(), '.local', 'share', 'fonts'), userInstalled: true },
    { dir: '/usr/share/fonts', userInstalled: false },
  ];
}

function scanInstalledFonts(directories = getDefaultFontDirectories()) {
  const familyMap = new Map();
  const aliasToPrimary = new Map();

  for (const { dir, userInstalled } of directories) {
    if (!dir || !fs.existsSync(dir)) continue;
    let fileNames;
    try {
      fileNames = fs.readdirSync(dir);
    } catch {
      continue;
    }

    for (const fileName of fileNames) {
      if (!FONT_EXT_RE.test(fileName)) continue;
      const fullPath = path.join(dir, fileName);
      const entries = readFontFileEntries(fullPath);
      for (const entry of entries) {
        const key = entry.primaryFamily.toLowerCase();
        let record = familyMap.get(key);
        if (!record) {
          record = {
            family: entry.primaryFamily,
            aliases: new Set(),
            styles: new Set(),
            userInstalled: Boolean(userInstalled),
          };
          familyMap.set(key, record);
        }
        if (userInstalled) record.userInstalled = true;
        for (const alias of entry.aliases) {
          record.aliases.add(alias);
          aliasToPrimary.set(alias.toLowerCase(), entry.primaryFamily);
        }
        for (const style of entry.styles) {
          record.styles.add(style);
        }
      }
    }
  }

  const fonts = [...familyMap.values()]
    .map((item) => ({
      family: item.family,
      aliases: [...item.aliases],
      styles: [...item.styles],
      styleCount: item.styles.size || 1,
      userInstalled: item.userInstalled,
    }))
    .sort((a, b) => a.family.localeCompare(b.family, 'zh-Hans-CN'));

  const hasHarmonySc =
    familyMap.has('harmonyos sans sc') || aliasToPrimary.has('鸿蒙黑体');
  const hasHarmonyLatin = familyMap.has('harmonyos sans');

  return {
    fonts,
    harmonyInstalled: hasHarmonySc || hasHarmonyLatin,
    harmonyFamily: hasHarmonySc ? 'HarmonyOS Sans SC' : (hasHarmonyLatin ? 'HarmonyOS Sans' : ''),
  };
}

module.exports = {
  getDefaultFontDirectories,
  readFontFileEntries,
  scanInstalledFonts,
};
