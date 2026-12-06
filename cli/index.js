#!/usr/bin/env node
// ============================================================
// mrdesign - the MrDesign.md command line.
//
// Turns a logo plus a line about the product into a complete
// design system (palette, typography, tokens, DESIGN.md) by
// driving the MrDesign.md REST API end to end. Built for AI
// agents: Claude Code, Cursor, Codex and friends can run the
// whole pipeline from a terminal, no browser needed.
//
// Zero dependencies. Node 18+ (uses global fetch, FormData, Blob).
//
//   mrdesign generate --logo ./logo.png --about "Invoicing app for freelancers"
//
// Docs: https://github.com/mrshah-xo/mrdesign.md#cli
// ============================================================

import { parseArgs } from 'node:util';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { basename, extname, resolve, dirname, join } from 'node:path';

// The CLI version mirrors cli/package.json (single source of truth).
// readFileSync at module load works for the installed package and a clone;
// the curl-pipe path (`... | node -`) has no package.json next to stdin,
// so it falls back to a literal - kept in sync with the npm release.
const VERSION = (() => {
  try {
    return JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version;
  } catch {
    return '1.0.0';
  }
})();
const DEFAULT_SERVER = 'https://ltd-xo.vercel.app';
const CONFIG_FILE = '.mrdesign.json';
const AGENTS_MARK_START = '<!-- mrdesign:start -->';
const AGENTS_MARK_END = '<!-- mrdesign:end -->';

// ---------- output helpers ----------

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code, text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : String(text));
const bold = (t) => paint(1, t);
const dim = (t) => paint(2, t);
const green = (t) => paint(32, t);
const yellow = (t) => paint(33, t);
const red = (t) => paint(31, t);

function say(msg) { process.stdout.write(msg + '\n'); }
function step(msg) { say(`${bold('==>')} ${msg}`); }
function info(msg) { say(`    ${dim(msg)}`); }
function warn(msg) { say(`  ${yellow('!')} ${msg}`); }

function die(msg, hint) {
  say(`\n  ${red('error')} ${msg}`);
  if (hint) say(`\n  ${dim(hint)}`);
  process.exit(1);
}

function usageExit(message) {
  if (message) say(`  ${red('error')} ${message}\n`);
  say(HELP_TEXT);
  process.exit(2);
}

// ---------- configuration ----------

/** Walk up from cwd looking for .mrdesign.json (monorepo friendly). */
function findConfigFile() {
  let dir = process.cwd();
  for (let i = 0; i < 6; i++) {
    const candidate = join(dir, CONFIG_FILE);
    if (existsSync(candidate)) return candidate;
    const parent = dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return null;
}

function readConfig() {
  const file = findConfigFile();
  if (!file) return {};
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Precedence: --server/--key flags > MRDESIGN_* env > .mrdesign.json
 * > the public live app. ZAI_API_KEY is honored as a key fallback so
 * agents that already carry the app's env can drive the CLI as-is.
 */
function resolveConfig(opts) {
  const file = readConfig();
  const server = (opts.server || process.env.MRDESIGN_SERVER || file.server || DEFAULT_SERVER)
    .replace(/\/+$/, '');
  const key = opts.key || process.env.MRDESIGN_KEY || process.env.ZAI_API_KEY || file.key || '';
  return {
    server,
    key: key.trim(),
    fromDefault: !opts.server && !process.env.MRDESIGN_SERVER && !file.server,
  };
}

// ---------- API client ----------

const UA = `mrdesign-cli/${VERSION}`;

class ApiError extends Error {
  constructor(message, status, requiresUserKey) {
    super(message);
    this.status = status;
    this.requiresUserKey = requiresUserKey;
  }
}

async function api(config, path, { method = 'GET', form, body, raw = false, timeoutMs = 120000, server } = {}) {
  const headers = { 'user-agent': UA };
  if (config.key) headers['x-user-key'] = config.key;
  if (body !== undefined) headers['content-type'] = 'application/json';
  // `server` overrides the configured host for a single call (used by the
  // pull command, which targets the origin a share link came from).
  const base = (server || config.server).replace(/\/+$/, '');

  let res;
  try {
    res = await fetch(`${base}${path}`, {
      method,
      headers,
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new ApiError(
      `could not reach ${config.server}${path} (${err.cause?.code || err.message})`,
      0,
      false,
    );
  }

  if (raw) return res; // caller drains the body (zip export)

  let payload;
  try {
    payload = await res.json();
  } catch {
    throw new ApiError(`unexpected non-JSON response from ${path} (HTTP ${res.status})`, res.status, false);
  }

  if (!res.ok || payload.ok === false) {
    throw new ApiError(
      payload?.error || `request failed with HTTP ${res.status}`,
      res.status,
      Boolean(payload?.requiresUserKey),
    );
  }
  return payload.data;
}

/** The BYOK gate - the app never spends the owner's credits on strangers. */
function explainMissingKey() {
  return [
    'This server runs bring-your-own-key: AI stages use YOUR key, sent per request, never stored.',
    '',
    '  1. grab a free key at https://z.ai/manage-apikey/apikey-list',
    '  2. rerun with --key <your-key>   (or export MRDESIGN_KEY / ZAI_API_KEY)',
    '',
    'Project creation and audience steps work without a key - only analyze,',
    'research, design and refine call the AI.',
  ].join('\n');
}

function handleApiError(err, contextHint) {
  if (err instanceof ApiError && err.requiresUserKey) {
    die(`the AI stage needs a key (${contextHint})`, explainMissingKey());
  }
  if (err instanceof ApiError && err.status === 0) {
    die(err.message, 'is the server up? check the URL, or try --server http://localhost:3000 against a local instance');
  }
  // Deployments with no server credentials at all still accept visitor keys.
  if (err instanceof ApiError && /not configured|credentials are not configured/i.test(err.message)) {
    die(err.message, 'the server has no AI credentials - your own key still works: rerun with --key <key> (free at https://z.ai/manage-apikey/apikey-list)');
  }
  die(`${err.message}${contextHint ? ` (${contextHint})` : ''}`);
}

// ---------- logo loading ----------

const EXT_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
};

function sniffMime(bytes) {
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50) return 'image/png';
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8) return 'image/jpeg';
  if (bytes.length > 6 && bytes.toString('ascii', 0, 6) === 'GIF89a') return 'image/gif';
  if (bytes.length > 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  const head = bytes.toString('utf8', 0, 256).trim().toLowerCase();
  if (head.startsWith('<?xml') && head.includes('<svg')) return 'image/svg+xml';
  if (head.startsWith('<svg')) return 'image/svg+xml';
  return null;
}

async function loadLogo(arg) {
  if (/^https?:\/\//i.test(arg)) {
    let res;
    try {
      res = await fetch(arg, { signal: AbortSignal.timeout(30000), headers: { 'user-agent': UA } });
    } catch {
      die(`could not download the logo from ${arg}`);
    }
    if (!res.ok) die(`logo download failed with HTTP ${res.status} (${arg})`);
    const bytes = Buffer.from(await res.arrayBuffer());
    const urlMime = (res.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
    const mime = EXT_MIME[urlMime] || sniffMime(bytes);
    if (!mime) die(`could not determine the logo format from ${arg} - use png, jpg, webp, gif or svg`);
    if (bytes.length > 5 * 1024 * 1024) die('logo exceeds the 5MB limit');
    return { bytes, mime, filename: basename(new URL(arg).pathname) || 'logo' };
  }

  const path = resolve(arg);
  if (!existsSync(path)) die(`logo file not found: ${path}`);
  const bytes = await readFile(path);
  const mime = EXT_MIME[extname(path).toLowerCase()] || sniffMime(bytes);
  if (!mime) die(`unsupported logo format "${extname(path) || 'unknown'}" - use png, jpg, webp, gif or svg`);
  if (bytes.length === 0) die('logo file is empty');
  if (bytes.length > 5 * 1024 * 1024) die('logo exceeds the 5MB limit');
  return { bytes, mime, filename: basename(path) };
}

// ---------- brief parsing (offline port of the app's parser) ----------

const BRIEF_PROMPT = `You are filling a design brief for MrDesign.md, a tool that turns a logo plus brand info into a complete design system. I am pasting this into you, my AI assistant, because you already know the product you are building for me.

Answer ALL 8 fields yourself in ONE single message. Do NOT interview me. Do NOT ask questions. Do NOT split the answer across messages. If my message includes project details, use them; otherwise infer everything from the project you know and decide a sensible value for every field.

The fields:
1. PROJECT_NAME - the project or product name
2. DESCRIPTION - what the product does, 1-2 sentences, one line
3. CATEGORY - exactly one allowed value: fintech, ecommerce, health, saas, education, social, gaming, realestate, food, other
4. AUDIENCE - who will use it: role, situation, what they worry about, one line
5. PLATFORM - exactly one allowed value: web, mobile, both
6. MONETIZATION - exactly one allowed value: free, subscription, one_time, per_use, marketplace
7. TRUST_NEED - exactly one allowed value: low, medium, high, critical (critical = users pay / money changes hands)
8. NOTES - extra notes for the design research, one line, or "none"

OUTPUT PATTERN - your reply must be EXACTLY this block, nothing before it and nothing after it:

<<<MRDESIGN_BRIEF>>>
PROJECT_NAME: <one line>
DESCRIPTION: <one line>
CATEGORY: <one allowed value>
AUDIENCE: <one line>
PLATFORM: <one allowed value>
MONETIZATION: <one allowed value>
TRUST_NEED: <one allowed value>
NOTES: <one line or none>
<<<END_MRDESIGN_BRIEF>>>`;

const FIELD_ALIASES = {
  NAME: 'name', PROJECT: 'name', PROJECTNAME: 'name', PRODUCTNAME: 'name', APPNAME: 'name', PRODUCT: 'name', BRAND: 'name', BRANDNAME: 'name',
  DESCRIPTION: 'description', WHATISIT: 'description', PRODUCTDESCRIPTION: 'description', SUMMARY: 'description', ABOUT: 'description',
  CATEGORY: 'category', INDUSTRY: 'category', SECTOR: 'category',
  AUDIENCE: 'audienceDesc', AUDIENCEDESC: 'audienceDesc', AUDIENCEDESCRIPTION: 'audienceDesc', TARGETAUDIENCE: 'audienceDesc', TARGETUSER: 'audienceDesc', TARGETUSERS: 'audienceDesc', USERS: 'audienceDesc',
  PLATFORM: 'platform',
  MONETIZATION: 'monetization', BUSINESSMODEL: 'monetization', PRICING: 'monetization', REVENUE: 'monetization',
  TRUSTNEED: 'trustNeed', TRUST: 'trustNeed', TRUSTLEVEL: 'trustNeed',
  NOTES: 'notes', EXTRANOTES: 'notes', OTHER: 'notes', MISC: 'notes',
};

const BLOCK_RE = /<<<\s*(?:MRDESIGN|DESIGNFORGE)_BRIEF\s*>>>([\s\S]*?)<<<\s*END_(?:MRDESIGN|DESIGNFORGE)_BRIEF\s*>>>/i;
const FIELD_LINE_RE = /^\s*(?:[-*>•·‣]+\s*)?(?:\d{1,2}[.)]\s*)?[*_\s]*([A-Za-z][A-Za-z _-]{1,28}?)[*_\s]*[:=][*_\s]*(.+?)\s*$/;

const cleanValue = (v) => v.replace(/[*>`]+/g, '').trim();
const clamp = (v, max) => v.trim().slice(0, max).trim();

function canonicalKey(rawKey) {
  return FIELD_ALIASES[rawKey.toUpperCase().replace(/[^A-Z]/g, '')] ?? null;
}

function normalizeCategory(raw) {
  const v = cleanValue(raw).toLowerCase();
  if (!v) return null;
  const direct = ['fintech', 'ecommerce', 'health', 'saas', 'education', 'social', 'gaming', 'realestate', 'food', 'other'];
  if (direct.includes(v)) return v;
  const keywords = [
    ['fintech', ['fintech', 'payment', 'payments', 'bank', 'wallet', 'finance', 'financial', 'lending', 'loan', 'crypto', 'insur', 'billing', 'invoice']],
    ['ecommerce', ['ecommerce', 'e-commerce', 'e commerce', 'shop', 'store', 'marketplace', 'd2c', 'retail', 'seller', 'commerce', 'merch']],
    ['health', ['health', 'wellness', 'medical', 'clinic', 'fitness', 'mental', 'telemedicine', 'doctor', 'therapy', 'patient', 'pharma']],
    ['saas', ['saas', 'productivity', 'b2b', 'dashboard', 'crm', 'dev tool', 'developer', 'software', 'workflow', 'automation', 'analytics', 'tool']],
    ['education', ['education', 'e-learning', 'elearning', 'edtech', 'course', 'tutor', 'learning', 'school', 'student', 'study', 'lms']],
    ['social', ['social', 'community', 'forum', 'messaging', 'chat app', 'dating', 'network', 'creator']],
    ['gaming', ['gaming', 'game', 'esports', 'streaming', 'entertainment', 'media', 'video', 'music', 'movie']],
    ['realestate', ['real estate', 'real-estate', 'realestate', 'proptech', 'property', 'rental', 'rent', 'housing', 'landlord', 'tenant']],
    ['food', ['food', 'delivery', 'restaurant', 'recipe', 'grocery', 'kitchen', 'menu', 'cafe', 'catering']],
  ];
  for (const [value, words] of keywords) {
    if (words.some((w) => v.includes(w))) return value;
  }
  return 'other';
}

function normalizePlatform(raw) {
  const v = cleanValue(raw).toLowerCase();
  if (!v) return null;
  if (['web', 'mobile', 'both'].includes(v)) return v;
  if (['both', 'cross-platform', 'cross platform', 'web and mobile', 'mobile and web', 'ios and android', 'android and ios', 'responsive', 'pwa'].some((w) => v.includes(w))) return 'both';
  if (['mobile', 'ios', 'android', 'phone', 'smartphone', 'app store', 'play store'].some((w) => v.includes(w))) return 'mobile';
  if (['web', 'website', 'browser', 'desktop', 'web app', 'webapp'].some((w) => v.includes(w))) return 'web';
  return null;
}

function normalizeMonetization(raw) {
  const v = cleanValue(raw).toLowerCase();
  if (!v) return null;
  if (['free', 'subscription', 'one_time', 'per_use', 'marketplace'].includes(v)) return v;
  const keywords = [
    ['marketplace', ['marketplace', 'other people', 'escrow', 'two-sided', 'two sided', 'connects buyers', 'sellers pay']],
    ['subscription', ['subscription', 'recurring', 'monthly plan', 'monthly fee', 'annual', 'saas pricing', 'per month', 'per year']],
    ['one_time', ['one-time', 'one time', 'one_time', 'oneoff', 'one-off', 'lifetime', 'single purchase']],
    ['per_use', ['per-use', 'per use', 'pay as you go', 'pay-as-you-go', 'commission', 'transaction fee', 'per transaction', 'usage-based', 'usage based', 'take rate', 'booking fee']],
    ['free', ['free', 'ad-supported', 'ad supported', 'ads', 'donation', 'open source', 'no payment']],
  ];
  for (const [value, words] of keywords) {
    if (words.some((w) => v.includes(w))) return value;
  }
  return null;
}

function normalizeTrust(raw) {
  const v = cleanValue(raw).toLowerCase();
  if (!v) return null;
  if (['low', 'medium', 'high', 'critical'].includes(v)) return v;
  if (/\bcritical\b/.test(v)) return 'critical';
  if (/\bhigh\b/.test(v)) return 'high';
  if (/\bmedium\b/.test(v)) return 'medium';
  if (/\blow\b/.test(v)) return 'low';
  if (['money', 'payment', 'payments', 'pays', 'paying', 'checkout', 'transaction', 'purchase', 'bank', 'wallet', 'fintech', 'invest', 'trading', 'price', 'invoice', 'invoicing'].some((w) => v.includes(w))) return 'critical';
  if (['sensitive', 'medical', 'health record', 'identity', 'document', 'confidential'].some((w) => v.includes(w))) return 'high';
  if (['personal data', 'profile', 'account', 'personal info'].some((w) => v.includes(w))) return 'medium';
  return 'low';
}

/** Collect `KEY: value` / JSON / MRDESIGN_BRIEF block fields from any text. */
function parseBriefLocally(text) {
  const raw = (text ?? '').trim();
  const out = { name: null, description: null, category: null, audienceDesc: null, platform: null, monetization: null, trustNeed: null, notes: null };

  // 1) JSON object with familiar keys?
  const jsonStart = raw.indexOf('{');
  const jsonEnd = raw.lastIndexOf('}');
  if (jsonStart !== -1 && jsonEnd > jsonStart) {
    try {
      const obj = JSON.parse(raw.slice(jsonStart, jsonEnd + 1));
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        for (const [key, value] of Object.entries(obj)) {
          const field = canonicalKey(key);
          if (field && !out[field] && (typeof value === 'string' || typeof value === 'number')) {
            const str = String(value).trim();
            if (str) out[field] = str;
          }
        }
      }
    } catch { /* not JSON - line scan below */ }
  }

  // 2) the canonical block, or loose `Field: value` lines anywhere.
  if (!out.name && !out.description && !out.audienceDesc) {
    const block = BLOCK_RE.exec(raw);
    const body = block ? block[1] : raw;
    for (const line of body.split(/\r?\n/)) {
      const match = FIELD_LINE_RE.exec(line);
      if (!match) continue;
      const field = canonicalKey(match[1]);
      if (!field) continue;
      const value = cleanValue(match[2]);
      if (value && !out[field]) out[field] = value;
    }
  }

  return {
    name: out.name ? clamp(cleanValue(out.name), 80) : null,
    description: out.description ? clamp(cleanValue(out.description), 280) : null,
    category: out.category ? normalizeCategory(out.category) : null,
    audienceDesc: out.audienceDesc ? clamp(cleanValue(out.audienceDesc), 2000) : null,
    platform: out.platform ? normalizePlatform(out.platform) : null,
    monetization: out.monetization ? normalizeMonetization(out.monetization) : null,
    trustNeed: out.trustNeed ? normalizeTrust(out.trustNeed) : null,
    notes: out.notes ? clamp(cleanValue(out.notes), 280) : null,
  };
}

/**
 * Build the full audience brief from whatever the user gave us: a parsed
 * agent block, plain --about prose, or both. Everything falls back to
 * sensible defaults so one command always runs.
 */
function buildBrief({ brief, about, nameFlag }) {
  const seed = about || brief?.audienceDesc || brief?.description || '';

  const name = brief?.name || nameFlag
    || (brief?.description ? brief.description.split(/[.,—-]/)[0].slice(0, 40).trim() : '')
    || 'Untitled project';

  const description = brief?.description || clamp(seed || 'A new product.', 280);
  const audienceDesc = brief?.audienceDesc || clamp(seed || description, 2000);

  const category = brief?.category || (seed ? normalizeCategory(seed) : null) || 'other';
  const monetization = brief?.monetization || (seed ? normalizeMonetization(seed) : null) || 'free';
  const platform = brief?.platform || (seed ? normalizePlatform(seed) : null) || 'web';
  let trustNeed = brief?.trustNeed || (seed ? normalizeTrust(seed) : null) || '';
  // Money categories that the keyword pass missed still deserve critical.
  if (!brief?.trustNeed) {
    if (category === 'fintech' || monetization === 'marketplace') trustNeed = 'critical';
    else if (['subscription', 'one_time', 'per_use'].includes(monetization)) trustNeed = trustNeed || 'medium';
    else trustNeed = trustNeed || 'low';
  }

  return {
    name: clamp(name, 80),
    description,
    audience: {
      category,
      audienceDesc,
      platform,
      monetization,
      trustNeed,
      notes: brief?.notes || '',
    },
  };
}

// ---------- job polling ----------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Poll an async job (analyze / research / design / refine) until it leaves
 * the running state. Progress strings from the server are printed inline.
 */
async function pollJob(config, projectId, kind, jobId, { timeoutMs = 300000 } = {}) {
  const startedAt = Date.now();
  let lastProgress = '';

  while (true) {
    const payload = await api(config, `/api/projects/${projectId}/${kind}?jobId=${encodeURIComponent(jobId)}`);
    const job = payload?.job;
    if (!job) throw new ApiError(`${kind} job disappeared - no status returned`, 0, false);

    if (job.status === 'done') return payload;
    if (job.status === 'error') {
      throw new ApiError(job.error || `${kind} generation failed`, 0, false);
    }

    const progress = job.progress || '';
    if (progress && progress !== lastProgress) {
      say(`    ${dim(progress)}`);
      lastProgress = progress;
    }
    if (Date.now() - startedAt > timeoutMs) {
      throw new ApiError(
        `${kind} took longer than ${Math.round(timeoutMs / 1000)}s - it may still finish on the server; check 'mrdesign status ${projectId}'`,
        0,
        false,
      );
    }
    await sleep(2000);
  }
}

// ---------- AGENTS.md block (what any agent reads to learn the flow) ----------

function agentsBlock(server) {
  return [
    AGENTS_MARK_START,
    '# MrDesign.md (design system pipeline)',
    '',
    `Server: ${server}`,
    '',
    'Generate a complete design system (palette, typography, tokens, DESIGN.md) from a logo plus a product description. Use the `mrdesign` CLI when available; otherwise run the same pipeline with plain HTTP as documented below.',
    '',
    '## Agent workflow',
    '',
    '1. Ask the user (or check the repo) for a LOGO file and a one-line description of what the product does and who it is for.',
    '2. Run:',
    '',
    '   ```',
    `   mrdesign generate --logo ./logo.png --about "one line about the product and its audience" --server ${server}`,
    '   ```',
    '',
    '   Add `--brief brief.txt` when a fuller `<<<MRDESIGN_BRIEF>>>` block exists. The command runs every stage: upload, logo analysis, audience, research (web), research approval, design generation - then writes DESIGN.md, tokens.json and metadata.json under `mrdesign-out/`.',
    '3. To pass a key on bring-your-own-key servers: `--key <key>` or the MRDESIGN_KEY / ZAI_API_KEY env var. Free keys: https://z.ai/manage-apikey/apikey-list',
    '4. Useful follow-ups:',
    '',
    '   - `mrdesign status <projectId>` - see where a run stopped, then resume with `mrdesign generate --resume <projectId> ...`',
    '   - `mrdesign refine <projectId> unslop` - de-slop audit pass (Before/After/Why)',
    '   - `mrdesign refine <projectId> pro_ui` - professional interaction-craft pass',
    '   - `mrdesign export <projectId>` - write the export package to disk (`--zip` for the original archive)',
    '',
    '## Plain HTTP equivalent (no CLI installed)',
    '',
    'POST /api/projects (multipart fields: file, name, description) -> { data: { id } }',
    'POST /api/projects/:id/analyze -> { data: { job: { id } } }; poll GET /api/projects/:id/analyze?jobId=',
    'POST /api/projects/:id/audience JSON { category, audienceDesc, platform, monetization, trustNeed, notes }',
    'POST /api/projects/:id/research -> job; poll GET .../research?jobId= until done',
    'PUT /api/projects/:id/research JSON { approve: true, sections }',
    'POST /api/projects/:id/design -> job; poll GET .../design?jobId= for { design: { tokens, markdown } }',
    'GET /api/projects/:id/export?format=json -> design_md, tokens, metadata, logo_base64, brand_sheet_svg',
    '',
    'All endpoints answer { ok, data } or { ok: false, error }. Send AI keys in the x-user-key header. Job statuses: running | done | error.',
    AGENTS_MARK_END,
  ].join('\n');
}

// ---------- commands ----------

function cmdInit(opts) {
  const server = (opts.server || process.env.MRDESIGN_SERVER || DEFAULT_SERVER).replace(/\/+$/, '');
  const block = agentsBlock(server);

  const agentsPath = resolve('AGENTS.md');
  let content = existsSync(agentsPath) ? readFileSync(agentsPath, 'utf8') : '';
  const marked = new RegExp(`${AGENTS_MARK_START}[\\s\\S]*?${AGENTS_MARK_END}\\n?`, 'm');
  content = marked.test(content)
    ? content.replace(marked, `${block}\n\n`)
    : `${content}${content.endsWith('\n') || content === '' ? '' : '\n\n'}${block}\n`;
  writeFileSync(agentsPath, content);
  info(`wrote the mrdesign section into ${dim(agentsPath)}`);

  const configPath = resolve(CONFIG_FILE);
  const current = existsSync(configPath)
    ? (() => { try { return JSON.parse(readFileSync(configPath, 'utf8')); } catch { return {}; } })()
    : {};
  writeFileSync(configPath, `${JSON.stringify({ ...current, server }, null, 2)}\n`);
  info(`saved the server to ${dim(configPath)}`);

  say(`
  ${green('ready')} agents in this directory can now run the whole pipeline:

    ${bold('mrdesign generate --logo ./logo.png --about "what the app does"')}

  ${dim('the AGENTS.md section teaches any agent (Claude Code, Cursor, Codex...) the exact commands, the brief block format and the plain-HTTP fallback.')}`);
}

function cmdBrief() {
  say(BRIEF_PROMPT);
}

function cmdParse(opts) {
  let text = '';
  if (opts.file) text = readFileSync(resolve(opts.file), 'utf8');
  else {
    try { text = readFileSync(0, 'utf8'); } catch { /* empty stdin */ }
  }
  if (!text.trim()) usageExit('parse needs a file (--file <file>) or text on stdin');
  const brief = parseBriefLocally(text);
  const found = Object.entries(brief).filter(([, v]) => v).map(([k]) => k);
  if (!found.length) {
    warn('no brief fields recognized - expected a MRDESIGN_BRIEF block, JSON, or "Field: value" lines');
  } else {
    info(`recognized: ${found.join(', ')}`);
  }
  say(JSON.stringify(brief, null, 2));
}

async function cmdProjects(opts) {
  const config = resolveConfig(opts);
  const { projects } = await api(config, '/api/projects');
  if (!projects.length) return info('no projects yet - create one with mrdesign generate');
  for (const p of projects) {
    say(`  ${dim(p.id.slice(0, 8))}  ${bold(p.name.padEnd(24))} ${String(p.status).padEnd(16)} ${dim(String(p.updatedAt).slice(0, 10))}`);
  }
}

function printStatusDetail(p) {
  say(`\n  ${bold(p.name)}  ${dim(p.id)}`);
  say(`  ${dim(`server status: ${p.status}`)}`);
  const rows = [
    ['logo', p.logoDataUrl ? 'uploaded' : 'missing'],
    ['analysis', p.analysis ? `${p.analysis.palette?.length ?? 0} colors, ${p.analysis.mood}` : 'not run'],
    ['audience', p.audience ? `${p.audience.category} / ${p.audience.platform} / ${p.audience.trustNeed}` : 'not saved'],
    ['research', p.research ? p.research.status : 'not run'],
    ['design', p.design ? `ready (match score ${p.design.matchScore})` : 'not generated'],
    ['themes', Array.isArray(p.themes) && p.themes.length ? `${p.themes.length} saved` : 'none'],
  ];
  for (const [k, v] of rows) say(`    ${k.padEnd(10)} ${v}`);
  if (p.design) {
    say(`\n  next: ${bold(`mrdesign export ${p.id}`)} or ${bold(`mrdesign refine ${p.id} unslop`)}`);
  } else if (p.research?.status === 'approved') {
    say(`\n  next: generate the design in the app, or rerun ${bold(`mrdesign generate --resume ${p.id}`)}`);
  } else if (p.audience && p.analysis) {
    say(`\n  next: rerun ${bold(`mrdesign generate --resume ${p.id}`)} to continue with research`);
  }
}

async function cmdStatus(opts, positional) {
  const config = resolveConfig(opts);
  const id = positional[0];
  if (!id) usageExit('status needs a project id (mrdesign status <projectId>)');
  try {
    const detail = await api(config, `/api/projects/${id}`);
    printStatusDetail(detail);
  } catch (err) {
    handleApiError(err, 'loading the project');
  }
}

const LOGO_EXT = {
  'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg',
};

/** Write the export payload (format=json) to a directory. */
function writeExport(outDir, payload) {
  mkdirSync(outDir, { recursive: true });
  const ext = LOGO_EXT[payload.logo_mime] || 'png';
  writeFileSync(join(outDir, 'DESIGN.md'), payload.design_md ?? '');
  writeFileSync(join(outDir, 'tokens.json'), `${JSON.stringify(typeof payload.tokens === 'string' ? JSON.parse(payload.tokens) : payload.tokens, null, 2)}\n`);
  writeFileSync(join(outDir, 'metadata.json'), `${JSON.stringify(payload.metadata, null, 2)}\n`);
  if (payload.logo_base64) writeFileSync(join(outDir, `logo.${ext}`), Buffer.from(payload.logo_base64, 'base64'));
  if (payload.brand_sheet_svg) writeFileSync(join(outDir, 'brand-sheet.svg'), payload.brand_sheet_svg);
  return outDir;
}

async function cmdExport(opts, positional) {
  const config = resolveConfig(opts);
  const id = positional[0];
  if (!id) usageExit('export needs a project id (mrdesign export <projectId>)');
  const outDir = opts.out ? resolve(opts.out) : null;

  if (opts.zip) {
    let res;
    try {
      res = await api(config, `/api/projects/${id}/export`, { raw: true });
    } catch (err) {
      handleApiError(err, 'downloading the package');
    }
    if (!res.ok) {
      const msg = await res.json().then((p) => p?.error).catch(() => null);
      die(msg || `export failed with HTTP ${res.status}`);
    }
    const buf = Buffer.from(await res.arrayBuffer());
    const file = outDir ? join(outDir, `${id}-design-package.zip`) : resolve(`${id}-design-package.zip`);
    if (outDir) mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, buf);
    step(`saved ${bold(file)} (${Math.round(buf.length / 1024)} KB)`);
    return;
  }

  let payload;
  try {
    payload = await api(config, `/api/projects/${id}/export?format=json`);
  } catch (err) {
    handleApiError(err, 'fetching the export');
  }
  const name = String(payload.metadata?.project?.name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const target = outDir || resolve(join('mrdesign-out', name || id));
  writeExport(target, payload);
  step(`wrote the design package to ${bold(target)}`);
  for (const f of ['DESIGN.md', 'tokens.json', 'metadata.json', 'brand-sheet.svg']) {
    if (existsSync(join(target, f))) info(f);
  }
}

async function cmdRefine(opts, positional) {
  const config = resolveConfig(opts);
  const [id, mode] = positional;
  if (!id || !mode) usageExit('refine needs a project id and a mode: mrdesign refine <projectId> <unslop|pro_ui>');
  if (mode !== 'unslop' && mode !== 'pro_ui') usageExit(`unknown mode "${mode}" - use unslop or pro_ui`);

  step(`running the ${bold(mode)} refine pass`);
  let start;
  try {
    start = await api(config, `/api/projects/${id}/refine`, { method: 'POST', body: { mode } });
  } catch (err) {
    handleApiError(err, 'starting the refine pass');
  }
  const result = await pollJob(config, id, 'refine', start.job.id, {
    timeoutMs: opts.timeout ? Number(opts.timeout) * 1000 : 180000,
  });

  const changes = result.changes || [];
  step(`${green('done')} - ${changes.length} change${changes.length === 1 ? '' : 's'} applied to the design`);
  for (const c of changes.slice(0, 24)) {
    say(`\n  ${bold(c.area)}`);
    say(`    ${red('- ' + String(c.before).slice(0, 96))}`);
    say(`    ${green('+ ' + String(c.after).slice(0, 96))}`);
    say(`    ${dim(String(c.why).slice(0, 110))}`);
  }
  if (changes.length > 24) info(`... and ${changes.length - 24} more (the full changelog lives in DESIGN.md)`);
  say(`\n  the Before/After/Why changelog was saved into DESIGN.md - run ${bold(`mrdesign export ${id}`)} to pull the updated spec.`);
}

// ---------- pull (public share download) ----------

const SHARE_TOKEN_RE = /^[A-Za-z0-9_-]{10,64}$/;

/**
 * Accept a full share URL (http(s)://host/share/<token>) or a bare
 * share token. Returns { origin, token } - origin is null for bare
 * tokens (the configured server is used instead) and errors out via
 * usageExit for anything unparseable.
 */
function parseShareTarget(arg) {
  const rawValue = String(arg || '').trim();
  if (!rawValue) usageExit('pull needs a share link or token: mrdesign pull https://server/share/<token> (or the bare token)');
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(rawValue)) {
    let url;
    try {
      url = new URL(rawValue);
    } catch {
      usageExit(`could not parse the share URL "${rawValue}" - expected http(s)://host/share/<token>`);
    }
    const match = /\/share\/([A-Za-z0-9_-]+)\/?$/.exec(url.pathname);
    if (!match || !SHARE_TOKEN_RE.test(match[1])) {
      usageExit(`that URL does not point at a share link - expected http(s)://host/share/<token>`);
    }
    return { origin: url.origin, token: match[1] };
  }
  if (!SHARE_TOKEN_RE.test(rawValue)) {
    usageExit(`"${rawValue}" is neither a share URL nor a share token`);
  }
  return { origin: null, token: rawValue };
}

/** Parse an error envelope out of a failed raw (download) response. */
async function downloadError(res, fallback) {
  try {
    const payload = await res.json();
    return payload?.error || fallback;
  } catch {
    return `${fallback} (HTTP ${res.status})`;
  }
}

/**
 * Minimal dependency-free ZIP reader for STORED (method 0) entries,
 * walking the central directory. Returns null when anything is off -
 * deflated archives (method 8, what the server usually sends) make the
 * caller fall back to the md/json endpoints instead of mis-extracting.
 */
function extractStoredZip(buf) {
  const EOCD_SIG = 0x06054b50;
  const CEN_SIG = 0x02014b50;
  const LFH_SIG = 0x04034b50;

  // Locate the End Of Central Directory record (scan back over a possible comment).
  let eocd = -1;
  const minPos = Math.max(0, buf.length - 22 - 65535);
  for (let i = buf.length - 22; i >= minPos; i--) {
    if (buf.readUInt32LE(i) === EOCD_SIG) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) return null;

  const entryCount = buf.readUInt16LE(eocd + 10);
  if (entryCount <= 0) return null;
  let ptr = buf.readUInt32LE(eocd + 16); // central directory offset

  const files = [];
  for (let n = 0; n < entryCount; n++) {
    if (ptr + 46 > buf.length || buf.readUInt32LE(ptr) !== CEN_SIG) return null;
    const method = buf.readUInt16LE(ptr + 10);
    const compSize = buf.readUInt32LE(ptr + 20);
    const nameLen = buf.readUInt16LE(ptr + 28);
    const extraLen = buf.readUInt16LE(ptr + 30);
    const commentLen = buf.readUInt16LE(ptr + 32);
    const localOffset = buf.readUInt32LE(ptr + 42);
    const name = buf.toString('utf8', ptr + 46, ptr + 46 + nameLen);

    // Only STORED entries can be read without an inflate implementation.
    if (method !== 0) return null;

    // Jump over the local file header to the payload.
    if (localOffset + 30 > buf.length || buf.readUInt32LE(localOffset) !== LFH_SIG) return null;
    const lNameLen = buf.readUInt16LE(localOffset + 26);
    const lExtraLen = buf.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + lNameLen + lExtraLen;
    if (dataStart + compSize > buf.length) return null;

    files.push({ name, data: buf.subarray(dataStart, dataStart + compSize) });
    ptr += 46 + nameLen + extraLen + commentLen;
  }
  return files;
}

/** Strip anything that could escape the output directory. */
function safeZipEntryName(name) {
  return name
    .replace(/\\/g, '/')
    .split('/')
    .filter((part) => part && part !== '.' && part !== '..')
    .join('/');
}

async function cmdPull(opts, positional) {
  const config = resolveConfig(opts);
  const { origin, token } = parseShareTarget(positional[0]);
  const base = origin || config.server;
  const outDir = opts.out ? resolve(opts.out) : resolve(`mrdesign-${token}`);

  step(`pulling the shared design from ${bold(base)}`);
  info(`token ${token}`);

  // ----- --md: DESIGN.md only, no zip involved -----
  if (opts.md) {
    let res;
    try {
      res = await api(config, `/api/share/${token}/export?format=md`, { raw: true, server: base });
    } catch (err) {
      handleApiError(err, 'downloading DESIGN.md');
    }
    if (!res.ok) die(await downloadError(res, 'the share download failed'));
    mkdirSync(outDir, { recursive: true });
    const target = join(outDir, 'DESIGN.md');
    writeFileSync(target, Buffer.from(await res.arrayBuffer()));
    step(`${green('done')} - wrote ${bold(target)}`);
    info('DESIGN.md');
    return;
  }

  // ----- full package: try the zip first -----
  let res;
  try {
    res = await api(config, `/api/share/${token}/export?format=zip`, { raw: true, server: base, timeoutMs: 300000 });
  } catch (err) {
    handleApiError(err, 'downloading the package');
  }
  if (!res.ok) die(await downloadError(res, 'the share download failed'));

  const zip = Buffer.from(await res.arrayBuffer());
  const files = extractStoredZip(zip);

  if (files && files.length) {
    // STORED entries: extract straight from the archive, no dependencies.
    const written = [];
    for (const file of files) {
      const name = safeZipEntryName(file.name);
      if (!name) continue; // directory placeholder
      const target = join(outDir, name);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, file.data);
      written.push(name);
    }
    if (!written.length) die('the archive held no extractable files');
    step(`${green('done')} - wrote ${written.length} file${written.length === 1 ? '' : 's'} to ${bold(outDir)}`);
    for (const f of written) info(f);
    return;
  }

  // ----- fallback: deflated entries -> md + json endpoints -----
  warn('the package arrived compressed - pulling DESIGN.md and tokens.json individually');
  let mdRes;
  try {
    mdRes = await api(config, `/api/share/${token}/export?format=md`, { raw: true, server: base });
  } catch (err) {
    handleApiError(err, 'downloading DESIGN.md');
  }
  if (!mdRes.ok) die(await downloadError(mdRes, 'the share download failed'));

  let payload;
  try {
    payload = await api(config, `/api/share/${token}/export?format=json`, { server: base, timeoutMs: 300000 });
  } catch (err) {
    handleApiError(err, 'fetching the tokens');
  }

  mkdirSync(outDir, { recursive: true });
  const written = ['DESIGN.md'];
  writeFileSync(join(outDir, 'DESIGN.md'), Buffer.from(await mdRes.arrayBuffer()));
  if (payload?.tokens !== undefined) {
    writeFileSync(join(outDir, 'tokens.json'), `${JSON.stringify(payload.tokens, null, 2)}\n`);
    written.push('tokens.json');
  }
  if (payload?.metadata) {
    writeFileSync(join(outDir, 'metadata.json'), `${JSON.stringify(payload.metadata, null, 2)}\n`);
    written.push('metadata.json');
  }
  step(`${green('done')} - wrote ${written.length} file${written.length === 1 ? '' : 's'} to ${bold(outDir)}`);
  for (const f of written) info(f);
  info('the full archive (tailwind.config.ts, shadcn-theme.css, tokens.css, figma-tokens.json, a11y-report.md) is on the share page in your browser');
}

// ---------- generate (the full pipeline) ----------

/** Light analysis summary for metadata.json without duplicating polling logic. */
async function fetchAnalysisSummary(config, projectId) {
  try {
    const detail = await api(config, `/api/projects/${projectId}`);
    return {
      palette: detail.analysis?.palette ?? null,
      mood: detail.analysis?.mood ?? null,
      styleTags: detail.analysis?.styleTags ?? null,
      industry: detail.analysis?.industry ?? null,
    };
  } catch {
    return null;
  }
}

async function cmdGenerate(opts) {
  const config = resolveConfig(opts);
  const timeoutMs = opts.timeout ? Number(opts.timeout) * 1000 : 300000;

  if (!opts.logo && !opts.resume) {
    usageExit('generate needs a logo: mrdesign generate --logo ./logo.png --about "..."');
  }
  if (!opts.about && !opts.brief && !opts.resume) {
    usageExit('generate needs context about the product: add --about "one line about what the app does and who it is for" (or --brief <file>)');
  }

  // ----- brief: agent block file, free text, or both -----
  let brief = null;
  if (opts.brief) {
    const raw = readFileSync(resolve(opts.brief), 'utf8');
    brief = parseBriefLocally(raw);
    if (!Object.values(brief).some(Boolean)) {
      warn(`no brief fields recognized in ${opts.brief} - falling back to defaults`);
      brief = null;
    }
  }
  const composed = buildBrief({ brief, about: opts.about, nameFlag: opts.name });

  if (opts.resume) {
    step(`resuming project ${bold(opts.resume)} on ${config.server}`);
  } else {
    step(`composing the brief - ${bold(composed.name)}`);
    info(composed.description);
    info(`category ${composed.audience.category} / platform ${composed.audience.platform} / monetization ${composed.audience.monetization} / trust ${composed.audience.trustNeed}`);
    step(`target: ${config.server}${config.fromDefault ? dim('  (override with --server or .mrdesign.json)') : ''}`);
  }

  // ----- 1. create the project -----
  let projectId = opts.resume;
  if (!projectId) {
    const logo = await loadLogo(opts.logo);
    step(`uploading the logo (${dim(logo.filename)}, ${Math.round(logo.bytes.length / 1024)} KB)`);
    const form = new FormData();
    form.append('file', new Blob([logo.bytes], { type: logo.mime }), logo.filename);
    form.append('name', composed.name);
    form.append('description', composed.description.slice(0, 1000));
    let created;
    try {
      created = await api(config, '/api/projects', { method: 'POST', form });
    } catch (err) {
      handleApiError(err, 'creating the project');
    }
    projectId = created.id;
  }
  info(`project ${bold(projectId)}`);

  // ----- 2. logo analysis -----
  if (String(opts.skip || '').includes('analyze')) {
    info('skipping logo analysis (--skip analyze)');
  } else {
    step('analyzing the logo (palette extraction + vision pass)');
    let analyzeStart;
    try {
      analyzeStart = await api(config, `/api/projects/${projectId}/analyze`, { method: 'POST' });
    } catch (err) {
      handleApiError(err, 'starting logo analysis');
    }
    const analysis = await pollJob(config, projectId, 'analyze', analyzeStart.job.id, { timeoutMs });
    const palette = analysis?.analysis?.palette;
    if (palette?.length) {
      info(`palette: ${palette.slice(0, 5).map((c) => c.hex).join('  ')}  ${dim(analysis.analysis.mood || '')}`);
    }
  }

  // ----- 3. audience -----
  step('saving the audience brief');
  try {
    await api(config, `/api/projects/${projectId}/audience`, { method: 'POST', body: composed.audience });
  } catch (err) {
    handleApiError(err, 'saving the audience');
  }

  // ----- 4. research + agent approval -----
  if (String(opts.skip || '').includes('research')) {
    warn('research skipped - the design stage needs APPROVED research, so generation will fail without it');
  } else {
    step('researching the domain (web search + synthesis)');
    let researchStart;
    try {
      researchStart = await api(config, `/api/projects/${projectId}/research`, { method: 'POST' });
    } catch (err) {
      handleApiError(err, 'starting research');
    }
    const research = await pollJob(config, projectId, 'research', researchStart.job.id, { timeoutMs });
    info(`report ready - ${Object.keys(research?.research?.sections || {}).length} sections, ${research?.research?.sources?.length ?? 0} sources`);

    step('approving the research (the agent review gate)');
    try {
      await api(config, `/api/projects/${projectId}/research`, {
        method: 'PUT',
        body: { approve: true, sections: research.research.sections },
      });
    } catch (err) {
      handleApiError(err, 'approving the research');
    }
  }

  // ----- 5. design generation -----
  step('generating the design system (tokens + DESIGN.md)');
  let designStart;
  try {
    designStart = await api(config, `/api/projects/${projectId}/design`, { method: 'POST' });
  } catch (err) {
    handleApiError(err, 'starting design generation');
  }
  const design = await pollJob(config, projectId, 'design', designStart.job.id, { timeoutMs: Math.max(timeoutMs, 300000) });
  const tokens = design.design.tokens || {};
  const primary = tokens.colors?.primary?.hex || (Array.isArray(tokens.palette) ? tokens.palette[0]?.hex : '') || '';
  info(`match score ${design.design.matchScore}${primary ? `  primary ${primary}` : ''}`);

  // ----- 6. write the output -----
  const outDir = opts.out
    ? resolve(opts.out)
    : resolve(join('mrdesign-out', composed.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || projectId));
  writeExport(outDir, {
    design_md: design.design.markdown || '',
    tokens,
    metadata: {
      project: { id: projectId, name: composed.name, description: composed.description, server: config.server },
      audience: composed.audience,
      matchScore: design.design.matchScore,
      logoFeedback: design.design.logoFeedback || null,
      generatedAt: new Date().toISOString(),
      cli: VERSION,
    },
  });

  // ----- optional refine pass -----
  if (opts.refine) {
    if (opts.refine !== 'unslop' && opts.refine !== 'pro_ui') {
      usageExit(`--refine must be unslop or pro_ui (got "${opts.refine}")`);
    }
    step(`running the ${bold(opts.refine)} refine pass`);
    try {
      const refineStart = await api(config, `/api/projects/${projectId}/refine`, { method: 'POST', body: { mode: opts.refine } });
      const refined = await pollJob(config, projectId, 'refine', refineStart.job.id, { timeoutMs: Math.max(timeoutMs, 180000) });
      info(`${(refined.changes || []).length} before/after/why changes saved into DESIGN.md on the server`);
      // Pull the refined spec so the local copy matches the server.
      const fresh = await api(config, `/api/projects/${projectId}/export?format=json`);
      writeExport(outDir, fresh);
    } catch (err) {
      warn(`the refine pass failed but the design itself is done: ${err.message}`);
      warn(`rerun later with: mrdesign refine ${projectId} ${opts.refine}`);
    }
  }

  // ----- summary -----
  const analysisMeta = await fetchAnalysisSummary(config, projectId);
  if (analysisMeta) {
    writeExport(outDir, {
      design_md: design.design.markdown || '',
      tokens,
      metadata: {
        project: { id: projectId, name: composed.name, description: composed.description, server: config.server },
        audience: composed.audience,
        analysis: analysisMeta,
        matchScore: design.design.matchScore,
        logoFeedback: design.design.logoFeedback || null,
        generatedAt: new Date().toISOString(),
        cli: VERSION,
      },
    });
  }

  say('');
  step(`${green('done')} - design system written to ${bold(outDir)}`);
  for (const f of ['DESIGN.md', 'tokens.json', 'metadata.json', 'brand-sheet.svg']) {
    if (existsSync(join(outDir, f))) info(f);
  }
  say(`
  ${dim('next steps')}
    ${bold(`mrdesign refine ${projectId} unslop`)}      ${dim('# de-slop audit with before/after/why')}
    ${bold(`mrdesign refine ${projectId} pro_ui`)}       ${dim('# professional interaction-craft pass')}
    ${bold(`mrdesign export ${projectId} --zip`)}        ${dim('# the original export archive')}
    ${dim(`preview live: ${config.server}`)}`);

  if (opts.json) {
    say(JSON.stringify({
      ok: true,
      projectId,
      outDir: outDir.startsWith(process.cwd() + '/') ? outDir.slice(process.cwd().length + 1) : outDir,
      matchScore: design.design.matchScore,
      primary: primary || null,
    }, null, 2));
  }
}

// ---------- arg parsing + dispatch ----------

const HELP_TEXT = `  ${bold('mrdesign')} ${dim(VERSION)} - run the MrDesign.md pipeline from any agent

  ${bold('usage')}
    mrdesign generate --logo <file|url> --about "<what the app does>"   full pipeline, one command
    mrdesign generate --resume <projectId> ...                          continue an interrupted run
    mrdesign status <projectId>                                         where a project stands
    mrdesign pull <share-url|token> [--md] [--out <dir>]                download a shared design (read-only)
    mrdesign refine <projectId> <unslop|pro_ui>                         one-click design review passes
    mrdesign export <projectId> [--zip] [--out <dir>]                   write the design package to disk
    mrdesign projects                                                   list projects on the server
    mrdesign brief                                                      print the agent brief template
    mrdesign parse [--file brief.txt]                                   parse a MRDESIGN_BRIEF block to JSON
    mrdesign init [--server <url>]                                      teach agents in this repo the flow

  ${bold('generate options')}
    --logo <file|url>    logo image (png, jpg, webp, gif, svg; max 5MB)
    --about "<text>"     what the app does and who it is for - one line is enough
    --brief <file>       a MRDESIGN_BRIEF block / JSON / "Field: value" lines (see mrdesign brief)
    --name "<name>"      project name (defaults to the brief or the description)
    --refine <mode>      run a refine pass after generation (unslop or pro_ui)
    --out <dir>          output directory (default mrdesign-out/<project-name>)
    --resume <id>        reuse an existing project instead of uploading again
    --skip <steps>       comma list: analyze, research (know what you are skipping)
    --json               machine-readable summary at the end

  ${bold('global options')}
    --server <url>       MrDesign.md instance (default ${DEFAULT_SERVER})
    --key <key>          Z.AI API key for bring-your-own-key servers (env: MRDESIGN_KEY, ZAI_API_KEY)
    --timeout <seconds>  per-stage poll timeout (default 300)
    --help, --version

  ${bold('pull options')}
    --md                 fetch only DESIGN.md (skips the package download)
    --out <dir>          output directory (default mrdesign-<token>)

  ${bold('examples')}
    mrdesign generate --logo ./logo.svg --about "LedgerMate - invoicing and expense tracking for solo freelancers"
    mrdesign generate --logo logo.png --brief agent-reply.txt --refine unslop --json
    mrdesign export cmx1eghrh0000q2rojsohi1ta
    mrdesign pull https://ltd-xo.vercel.app/share/Ab3xY_9kQm2pLd0R
    mrdesign pull Ab3xY_9kQm2pLd0R --md --out ./brand

  ${dim('docs: https://github.com/mrshah-xo/mrdesign.md#cli')}`;

function parseGlobal(argv) {
  return parseArgs({
    args: argv,
    options: {
      server: { type: 'string' },
      key: { type: 'string' },
      timeout: { type: 'string' },
      help: { type: 'boolean', short: 'h' },
      version: { type: 'boolean', short: 'v' },
      // per-command flags (declared globally so dispatch stays simple)
      logo: { type: 'string' },
      about: { type: 'string' },
      brief: { type: 'string' },
      name: { type: 'string' },
      out: { type: 'string' },
      refine: { type: 'string' },
      resume: { type: 'string' },
      skip: { type: 'string' },
      json: { type: 'boolean' },
      zip: { type: 'boolean' },
      md: { type: 'boolean' },
      file: { type: 'string' },
    },
    strict: false,
    allowPositionals: true,
  });
}

async function main() {
  const { values: opts, positionals } = parseGlobal(process.argv.slice(2));

  if (opts.help) { say(HELP_TEXT); return; }
  if (opts.version) { say(`mrdesign ${VERSION}`); return; }

  const command = positionals[0];
  const rest = positionals.slice(1);

  switch (command) {
    case 'generate': return await cmdGenerate(opts);
    case 'init': return cmdInit(opts);
    case 'brief': return cmdBrief();
    case 'parse': return cmdParse(opts);
    case 'projects': return await cmdProjects(opts);
    case 'status': return await cmdStatus(opts, rest);
    case 'export': return await cmdExport(opts, rest);
    case 'pull': return await cmdPull(opts, rest);
    case 'refine': return await cmdRefine(opts, rest);
    case undefined: say(HELP_TEXT); return;
    default: usageExit(`unknown command "${command}"`);
  }
}

main().catch((err) => die(err?.message || String(err)));
