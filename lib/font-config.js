const fs = require('fs');
const path = require('path');

const DEFAULT_CHINESE_FONT = 'HarmonyOS Sans SC';
const DEFAULT_FONT_WEIGHT = 400;
const DEFAULT_WEIGHT_CONTRAST = 'compact';
const VALID_CONTRASTS = new Set(['compact', 'balanced', 'wide']);
const DEFAULT_SETTINGS = Object.freeze({
  chineseFontEnabled: true,
  chineseFontFamily: DEFAULT_CHINESE_FONT,
  chineseFontWeight: DEFAULT_FONT_WEIGHT,
  chineseFontContrast: DEFAULT_WEIGHT_CONTRAST,
});

const LATIN_PRIMARY_FONTS = ['Google Sans Flex', 'Google Sans', 'Google Sans Text'];
const SYSTEM_FALLBACK_FONTS = ['Microsoft YaHei UI', 'PingFang SC'];
const FONT_FAMILY_ALIASES = new Map([
  ['harmonyos sans sc', ['HarmonyOS Sans SC', '鸿蒙黑体']],
  ['鸿蒙黑体', ['HarmonyOS Sans SC', '鸿蒙黑体']],
  ['microsoft yahei', ['Microsoft YaHei', '微软雅黑']],
  ['微软雅黑', ['Microsoft YaHei', '微软雅黑']],
  ['pingfang sc', ['PingFang SC', '苹方']],
  ['苹方', ['PingFang SC', '苹方']],
  ['noto sans sc', ['Noto Sans SC', '思源黑体']],
  ['source han sans sc', ['Source Han Sans SC', '思源黑体 CN', '思源黑体']],
  ['dengxian', ['DengXian', '等线']],
  ['等线', ['DengXian', '等线']],
]);
const MAX_FONT_NAME_LENGTH = 100;
const MIN_FONT_WEIGHT = 300;
const MAX_FONT_WEIGHT = 800;

/**
 * Remove unsafe characters from a single CSS font-family name so it can never
 * break out of a quoted CSS declaration.
 */
function sanitizeFontFamilyName(rawValue) {
  const cleaned = String(rawValue ?? '')
    .replace(/[\r\n\t\0]/g, ' ')
    .replace(/["'`;{}<>\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) {
    return DEFAULT_CHINESE_FONT;
  }
  return cleaned.slice(0, MAX_FONT_NAME_LENGTH).trim() || DEFAULT_CHINESE_FONT;
}

/**
 * Normalize font weight setting: `'auto'` or an integer clamped to 300..800.
 */
function normalizeFontWeight(rawValue) {
  if (rawValue === undefined || rawValue === null || rawValue === '') {
    return DEFAULT_FONT_WEIGHT;
  }
  if (typeof rawValue === 'string' && rawValue.trim().toLowerCase() === 'auto') {
    return 'auto';
  }
  const parsed = Number(rawValue);
  if (!Number.isFinite(parsed)) {
    return DEFAULT_FONT_WEIGHT;
  }
  const rounded = Math.round(parsed / 50) * 50;
  return Math.min(MAX_FONT_WEIGHT, Math.max(MIN_FONT_WEIGHT, rounded));
}

function normalizeFontContrast(rawValue) {
  const clean = String(rawValue ?? '').trim().toLowerCase();
  if (VALID_CONTRASTS.has(clean)) {
    return clean;
  }
  return DEFAULT_WEIGHT_CONTRAST;
}

/**
 * Compute an Antigravity CSS font-weight variable ladder around the user's chosen
 * base weight and contrast mode (`compact` | `balanced` | `wide`).
 */
function buildWeightLadder(baseWeight, contrast = DEFAULT_WEIGHT_CONTRAST) {
  const normalized = normalizeFontWeight(baseWeight);
  if (normalized === 'auto') return null;

  const mode = normalizeFontContrast(contrast);
  const normal = normalized;

  if (mode === 'compact') {
    const light = Math.min(normal, Math.max(350, normal - 50));
    const medium = Math.min(800, normal + 50);
    const semibold = Math.min(800, normal + 100);
    const bold = Math.min(850, normal + 150);
    const black = Math.min(900, normal + 200);
    const gsfBold = semibold;
    const gsfHeadingBold = bold;
    return { light, normal, medium, semibold, bold, black, gsfBold, gsfHeadingBold };
  }

  if (mode === 'balanced') {
    const light = Math.min(normal, Math.max(300, normal - 50));
    const medium = Math.min(800, normal + 50);
    const semibold = Math.min(850, normal + 150);
    const bold = Math.min(900, normal + 200);
    const black = Math.min(950, normal + 300);
    const gsfBold = semibold;
    const gsfHeadingBold = bold;
    return { light, normal, medium, semibold, bold, black, gsfBold, gsfHeadingBold };
  }

  const light = Math.max(200, normal - 100);
  const medium = Math.min(750, normal + 100);
  const semibold = Math.min(850, Math.max(medium + 50, normal + 200));
  const bold = Math.min(900, Math.max(semibold + 50, normal + 300));
  const black = Math.min(950, Math.max(bold + 50, normal + 450));
  const gsfBold = Math.min(850, Math.max(600, normal + 150));
  const gsfHeadingBold = Math.min(900, Math.max(gsfBold + 50, normal + 200));

  return {
    light,
    normal,
    medium,
    semibold,
    bold,
    black,
    gsfBold,
    gsfHeadingBold,
  };
}

function resolveHeadingWeight(baseWeight, contrast = DEFAULT_WEIGHT_CONTRAST) {
  const ladder = buildWeightLadder(baseWeight, contrast);
  return ladder ? ladder.semibold : 'auto';
}

function normalizeFontSettings(raw) {
  const obj = raw && typeof raw === 'object' ? raw : {};
  const enabled = typeof obj.chineseFontEnabled === 'boolean'
    ? obj.chineseFontEnabled
    : DEFAULT_SETTINGS.chineseFontEnabled;
  const family = sanitizeFontFamilyName(obj.chineseFontFamily);
  const weight = normalizeFontWeight(obj.chineseFontWeight);
  const contrast = normalizeFontContrast(obj.chineseFontContrast);

  return {
    chineseFontEnabled: enabled,
    chineseFontFamily: family,
    chineseFontWeight: weight,
    chineseFontContrast: contrast,
  };
}

function loadFontSettings(settingsPath = path.join(__dirname, '..', 'settings.json')) {
  try {
    if (!fs.existsSync(settingsPath)) {
      return { ...DEFAULT_SETTINGS };
    }
    const rawText = fs.readFileSync(settingsPath, 'utf8');
    if (!rawText.trim()) {
      return { ...DEFAULT_SETTINGS };
    }
    return normalizeFontSettings(JSON.parse(rawText));
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function buildFontStack(chineseFontFamily) {
  const chosen = sanitizeFontFamilyName(chineseFontFamily);
  const seen = new Set();
  const stack = [];

  const pushQuoted = (name) => {
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    stack.push(`"${name}"`);
  };

  for (const latin of LATIN_PRIMARY_FONTS) {
    pushQuoted(latin);
  }

  const chosenLower = chosen.toLowerCase();
  if (!['sans-serif', 'serif', 'monospace', 'system-ui', 'ui-sans-serif'].includes(chosenLower)) {
    pushQuoted(chosen);
    const aliases = FONT_FAMILY_ALIASES.get(chosenLower);
    if (aliases) {
      for (const alias of aliases) {
        pushQuoted(alias);
      }
    }
  }

  for (const fallback of SYSTEM_FALLBACK_FONTS) {
    pushQuoted(fallback);
  }

  stack.push('sans-serif');
  return stack.join(', ');
}

function buildFontCss(settings) {
  const normalized = normalizeFontSettings(settings);
  if (!normalized.chineseFontEnabled) {
    return '';
  }

  const fontStack = buildFontStack(normalized.chineseFontFamily);
  const excludedSelectors = [
    'code',
    'pre',
    'kbd',
    'samp',
    'tt',
    'var',
    '.code-block',
    '.code-block *',
    '.monaco-editor',
    '.monaco-editor *',
    '.monaco-diff-editor',
    '.monaco-diff-editor *',
    '.xterm',
    '.xterm *',
    '.katex',
    '.katex *',
    '.codicon',
    '[class^="codicon-"]',
    '[class*=" codicon-"]',
    '.google-symbols',
    '.google-symbols *',
    '.material-icons',
    '[class*="material-symbols"]',
    '.font-mono',
    '[class*="font-mono"]',
    '[class*="monospace"]',
    '[style*="monospace"]',
  ].join(', ');

  const ladder = buildWeightLadder(normalized.chineseFontWeight, normalized.chineseFontContrast);
  if (!ladder) {
    return [
      ':root, html, body, body[data-agy-font], .monaco-workbench {',
      `  --font-sans: ${fontStack} !important;`,
      `  --vscode-font-family: ${fontStack} !important;`,
      '}',
      `body, body :where(:not(${excludedSelectors})) {`,
      `  font-family: ${fontStack} !important;`,
      '}',
    ].join('\n');
  }

  const semanticWeightTargets = [
    'b',
    'strong',
    'h1',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'th',
  ];
  const utilityWeightTargets = [
    '.font-light',
    '.font-normal',
    '.font-medium',
    '.font-semibold',
    '.font-bold',
    '.font-extrabold',
    '.font-black',
  ];
  const weightProtectedDescendants = [
    ...semanticWeightTargets,
    '.font-light',
    '.font-medium',
    '.font-semibold',
    '.font-bold',
    '.font-extrabold',
    '.font-black',
  ]
    .flatMap((sel) => [sel, `${sel} *`])
    .join(', ');

  const codeScopeVarsSelectors = [
    'body[data-agy-font] :is(code, pre, kbd, samp, .font-mono, .code-block, .xterm, .monaco-editor, .katex, .google-symbols):not(.font-sans)',
  ].join(', ');

  return [
    ':root, html, body, body[data-agy-font], body[data-agy-font] :where(.font-sans), .monaco-workbench {',
    `  --font-sans: ${fontStack} !important;`,
    `  --vscode-font-family: ${fontStack} !important;`,
    `  --font-weight-light: ${ladder.light} !important;`,
    `  --font-weight-normal: ${ladder.normal} !important;`,
    `  --font-weight-medium: ${ladder.medium} !important;`,
    `  --font-weight-semibold: ${ladder.semibold} !important;`,
    `  --font-weight-bold: ${ladder.bold} !important;`,
    `  --font-weight-black: ${ladder.black} !important;`,
    `  --agy-gsf-bold-wght: ${ladder.gsfBold} !important;`,
    '}',
    'body[data-agy-font] :where(h1, h2, h3, h4, h5, h6) {',
    `  --agy-gsf-bold-wght: ${ladder.gsfHeadingBold} !important;`,
    '}',
    `${codeScopeVarsSelectors} {`,
    '  --font-weight-light: 300 !important;',
    '  --font-weight-normal: 400 !important;',
    '  --font-weight-medium: 500 !important;',
    '  --font-weight-semibold: 600 !important;',
    '  --font-weight-bold: 700 !important;',
    '  --font-weight-black: 900 !important;',
    '  --agy-gsf-bold-wght: 600 !important;',
    '}',
    `body, body :where(:not(${excludedSelectors}, ${weightProtectedDescendants})) {`,
    `  font-family: ${fontStack} !important;`,
    '  font-weight: var(--font-weight-normal) !important;',
    '}',
    `body :where(b, strong, h1, h2, h3, h4, h5, h6, th):not(${excludedSelectors}, ${utilityWeightTargets.join(', ')}) {`,
    `  font-family: ${fontStack} !important;`,
    '  font-weight: var(--font-weight-semibold) !important;',
    '}',
    `body :where(.font-light):not(${excludedSelectors}) { font-family: ${fontStack} !important; font-weight: var(--font-weight-light) !important; }`,
    `body :where(.font-normal):not(${excludedSelectors}) { font-family: ${fontStack} !important; font-weight: var(--font-weight-normal) !important; }`,
    `body :where(.font-medium):not(${excludedSelectors}) { font-family: ${fontStack} !important; font-weight: var(--font-weight-medium) !important; }`,
    `body :where(.font-semibold):not(${excludedSelectors}) { font-family: ${fontStack} !important; font-weight: var(--font-weight-semibold) !important; }`,
    `body :where(.font-bold):not(${excludedSelectors}) { font-family: ${fontStack} !important; font-weight: var(--font-weight-bold) !important; }`,
    `body :where(.font-extrabold):not(${excludedSelectors}) { font-family: ${fontStack} !important; font-weight: var(--font-weight-bold) !important; }`,
    `body :where(.font-black):not(${excludedSelectors}) { font-family: ${fontStack} !important; font-weight: var(--font-weight-black) !important; }`,
  ].join('\n');
}

function buildFontOverlaySource(settings) {
  const normalized = normalizeFontSettings(settings);
  const cssText = buildFontCss(normalized);

  return `(() => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const FONT_ATTR = 'data-agy-hans-font';
  const FONT_STYLE_ID = 'antigravity-hans-font-style';
  const cssText = ${JSON.stringify(cssText)};

  function removeFontStyle() {
    try {
      document.querySelectorAll?.('[' + FONT_ATTR + ']').forEach((el) => el.remove());
    } catch (_e) { /* ignore */ }
  }

  function applyFontStyle() {
    if (!cssText) {
      removeFontStyle();
      return;
    }
    const parent = document.head || document.documentElement;
    if (!parent) return;
    let styleEl = document.getElementById?.(FONT_STYLE_ID) || null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = FONT_STYLE_ID;
      styleEl.setAttribute(FONT_ATTR, '1');
      if (typeof parent.appendChild === 'function') {
        parent.appendChild(styleEl);
      } else if (typeof parent.append === 'function') {
        parent.append(styleEl);
      }
    }
    styleEl.textContent = cssText;
  }

  applyFontStyle();
  if (!document.head && typeof window.addEventListener === 'function') {
    window.addEventListener('DOMContentLoaded', applyFontStyle, { once: true });
  }

  const prevCleanup = window.__antigravityZhPatchCleanup;
  window.__antigravityZhPatchCleanup = () => {
    removeFontStyle();
    if (typeof prevCleanup === 'function') prevCleanup();
  };
})();`;
}

module.exports = {
  DEFAULT_CHINESE_FONT,
  DEFAULT_FONT_WEIGHT,
  DEFAULT_SETTINGS,
  DEFAULT_WEIGHT_CONTRAST,
  buildFontCss,
  buildFontOverlaySource,
  buildFontStack,
  buildWeightLadder,
  loadFontSettings,
  normalizeFontContrast,
  normalizeFontSettings,
  normalizeFontWeight,
  resolveHeadingWeight,
  sanitizeFontFamilyName,
};
