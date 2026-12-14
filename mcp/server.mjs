#!/usr/bin/env node
// ============================================================
// MrDesign.md MCP server - zero dependencies, stdio transport.
//
// Exposes the MrDesign.md pipeline (logo + product blurb in,
// complete design system out) as Model Context Protocol tools so
// Claude Desktop, Claude Code, Cursor and any other MCP host can
// drive it: create projects from local logo files, run the AI
// stages, read the generated DESIGN.md, download the export
// package and mint public share links.
//
// The server is a thin client over the app's own REST API:
//   MRDESIGN_SERVER   base URL of a running MrDesign.md instance
//                     (default http://localhost:3000)
//   MRDESIGN_OWNER_TOKEN  force a specific anonymous owner token
//                     (otherwise one is minted on first call and
//                     persisted in ~/.mrdesign-mcp.json so your
//                     projects keep their identity across runs)
//   MRDESIGN_LICENSE  optional purchased license key - sent as a
//                     Bearer token; on servers that accept license
//                     keys this unlocks Pro/Studio limits
//   MRDESIGN_KEY / ZAI_API_KEY  bring-your-own-key for the AI
//                     stages on BYOK servers (never stored server-side)
//
// Protocol: newline-delimited JSON-RPC 2.0 over stdio (MCP spec).
// Nothing but JSON-RPC responses is ever written to stdout; logs
// go to stderr. Node 18+ (global fetch, FormData, Blob).
//
// Claude Desktop / Cursor config (point at your checkout of this repo):
//   { "mcpServers": { "mrdesign": {
//       "command": "node",
//       "args": ["/absolute/path/to/mrdesign.md/mcp/server.mjs"],
//       "env": { "MRDESIGN_SERVER": "http://localhost:3000" } } } }
// Claude Code:  claude mcp add mrdesign -- node /path/to/mcp/server.mjs
// ============================================================

import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';
import { basename, dirname, isAbsolute, resolve } from 'path';
import { homedir } from 'os';

const VERSION = '0.1.0';
const SERVER = (process.env.MRDESIGN_SERVER || 'http://localhost:3000').replace(/\/+$/, '');
const FORCED_TOKEN = (process.env.MRDESIGN_OWNER_TOKEN || '').trim();
const LICENSE = (process.env.MRDESIGN_LICENSE || process.env.MRDESIGN_LICENSE_KEY || '').trim();
const USER_KEY = (process.env.MRDESIGN_KEY || process.env.ZAI_API_KEY || '').trim();
const UA = `mrdesign-mcp/${VERSION}`;
const STATE_FILE = process.env.MRDESIGN_MCP_STATE || resolve(homedir(), '.mrdesign-mcp.json');

// ---------- owner identity (cookie jar for one, persisted) ----------

let ownerToken = FORCED_TOKEN || null;

function loadState() {
  if (ownerToken || FORCED_TOKEN) return;
  try {
    const state = JSON.parse(readFileSync(STATE_FILE, 'utf8'));
    ownerToken = state[SERVER] || null;
  } catch {
    /* first run - nothing persisted yet */
  }
}

function saveState() {
  if (!ownerToken || FORCED_TOKEN) return;
  try {
    mkdirSync(dirname(STATE_FILE), { recursive: true });
    let state = {};
    try {
      state = JSON.parse(readFileSync(STATE_FILE, 'utf8'));
    } catch {
      /* overwrite */
    }
    state[SERVER] = ownerToken;
    writeFileSync(STATE_FILE, JSON.stringify(state, null, 2));
  } catch (err) {
    log(`could not persist owner token: ${err.message}`);
  }
}

/** Pull mrdesign_owner=... out of a Set-Cookie header (or list). */
function tokenFromSetCookie(setCookie) {
  const rows = Array.isArray(setCookie) ? setCookie : String(setCookie || '').split(/\n(?=[^;]+=)/);
  for (const row of rows) {
    const m = /(?:^|;\s*)mrdesign_owner=([A-Za-z0-9_-]{16,64})/.exec(row);
    if (m) return m[1];
  }
  return null;
}

function log(msg) {
  process.stderr.write(`[mrdesign-mcp] ${msg}\n`);
}

// ---------- HTTP helper ----------

/**
 * One call against the app API. Follows the app envelope
 * { ok, data, error }. On a minted cookie (first visit) the token is
 * captured and persisted, so every later call - and every future
 * session - keeps the same project identity.
 */
async function api(path, { method = 'GET', body, form, timeoutMs = 120000 } = {}) {
  loadState();
  const headers = { 'user-agent': UA };
  if (ownerToken) headers.cookie = `mrdesign_owner=${ownerToken}`;
  if (LICENSE) headers.authorization = `Bearer ${LICENSE}`;
  if (USER_KEY) headers['x-user-key'] = USER_KEY;
  if (body !== undefined) headers['content-type'] = 'application/json';

  let res;
  try {
    res = await fetch(`${SERVER}${path}`, {
      method,
      headers,
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (err) {
    throw new Error(`could not reach ${SERVER}${path} (${err.cause?.code || err.message}) - is the app running?`);
  }

  const minted = tokenFromSetCookie(res.headers.getSetCookie?.() ?? res.headers.get('set-cookie'));
  if (minted && minted !== ownerToken) {
    ownerToken = minted;
    saveState();
  }

  const ctype = res.headers.get('content-type') || '';
  if (!ctype.includes('application/json')) {
    // Binary download (zip/md/tokens): hand the buffer back raw.
    const buf = Buffer.from(await res.arrayBuffer());
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${path}`);
    return { __binary: buf, __type: ctype, __disposition: res.headers.get('content-disposition') || '' };
  }

  const payload = await res.json().catch(() => ({}));
  if (!res.ok || payload.ok === false) {
    const err = new Error(payload?.error || `HTTP ${res.status} from ${path}`);
    err.requiresUserKey = Boolean(payload?.requiresUserKey);
    err.upgrade = Boolean(payload?.upgrade);
    err.status = res.status;
    throw err;
  }
  return payload.data;
}

// ---------- tool implementations ----------

function outPathFor(args, fallbackName) {
  const raw = args.out_path || args.outPath || fallbackName;
  return isAbsolute(raw) ? raw : resolve(process.cwd(), raw);
}

async function toolStatus() {
  let projects = null;
  let reachable = true;
  try {
    projects = await api('/api/projects');
  } catch {
    reachable = false;
  }
  return [
    `server: ${SERVER} ${reachable ? '(reachable)' : '(UNREACHABLE)'}`,
    `owner token: ${ownerToken ? 'configured' : 'will be minted on first project call'}`,
    `license: ${LICENSE ? 'set' : 'not set'}`,
    `BYOK AI key: ${USER_KEY ? 'set' : 'not set'}`,
    `projects visible to this identity: ${reachable && projects ? projects.projects.length : 'n/a'}`,
  ].join('\n');
}

async function toolListProjects() {
  const data = await api('/api/projects');
  if (!data.projects.length) return 'No projects yet. Create one with mrdesign_create_project.';
  return data.projects
    .map((p) => `${p.id}  "${p.name}"  status=${p.status}  updated=${p.updatedAt}`)
    .join('\n');
}

async function toolCreateProject(args) {
  if (!args.name) throw new Error('name is required');
  if (!args.logo_path && !args.logo_url) {
    throw new Error('provide logo_path (local file) or logo_url (http(s) URL)');
  }

  let bytes;
  let filename;
  if (args.logo_path) {
    const p = isAbsolute(args.logo_path) ? args.logo_path : resolve(process.cwd(), args.logo_path);
    if (!existsSync(p)) throw new Error(`logo file not found: ${p}`);
    bytes = readFileSync(p);
    filename = basename(p);
  } else {
    if (!/^https?:\/\//i.test(args.logo_url)) throw new Error('logo_url must be http(s)');
    const res = await fetch(args.logo_url, {
      signal: AbortSignal.timeout(60000),
      headers: { 'user-agent': UA },
    });
    if (!res.ok) throw new Error(`logo download failed: HTTP ${res.status}`);
    bytes = Buffer.from(await res.arrayBuffer());
    filename = basename(new URL(args.logo_url).pathname) || 'logo.png';
  }

  const form = new FormData();
  const mime = /\.svg$/i.test(filename)
    ? 'image/svg+xml'
    : /\.jpe?g$/i.test(filename)
      ? 'image/jpeg'
      : 'image/png';
  form.append('file', new Blob([bytes], { type: mime }), filename);
  form.append('name', String(args.name).slice(0, 80));
  if (args.description) form.append('description', String(args.description).slice(0, 1000));

  const data = await api('/api/projects', { method: 'POST', form, timeoutMs: 180000 });
  const p = data.project || data;
  return `Created project:\n  id: ${p.id}\n  name: ${p.name}\n  status: ${p.status}\nNext: run mrdesign_analyze, or use mrdesign_api on /api/projects/${p.id}/audience to set the audience brief.`;
}

async function toolGetProject(args) {
  if (!args.project_id) throw new Error('project_id is required');
  const data = await api(`/api/projects/${args.project_id}`);
  return JSON.stringify(data, null, 2);
}

async function toolAnalyze(args) {
  if (!args.project_id) throw new Error('project_id is required');
  const start = await api(`/api/projects/${args.project_id}/analyze`, { method: 'POST' });
  let job = start.job;
  if (!job) throw new Error('unexpected analyze response');

  const deadline = Date.now() + (Number(args.wait_seconds) || 300) * 1000;
  while (job.status === 'running' || job.status === 'queued') {
    if (Date.now() > deadline) {
      return `Analysis still running (job ${job.id}${job.progress ? `, ${job.progress}` : ''}). Poll GET /api/projects/${args.project_id}/analyze?jobId=${job.id} with mrdesign_api.`;
    }
    await new Promise((r) => setTimeout(r, 2500));
    const poll = await api(`/api/projects/${args.project_id}/analyze?jobId=${job.id}`);
    job = poll.job || job;
  }
  if (job.status === 'failed') throw new Error(`analysis failed: ${job.error || 'unknown error'}`);
  return `Analysis complete.\n${JSON.stringify({ palette: job.analysis?.palette, styleTags: job.analysis?.styleTags, mood: job.analysis?.mood, industry: job.analysis?.industry }, null, 2)}`;
}

async function toolGetDesignMd(args) {
  if (!args.project_id) throw new Error('project_id is required');
  const data = await api(`/api/projects/${args.project_id}/export?format=md`);
  return data.__binary.toString('utf8');
}

async function toolExport(args) {
  if (!args.project_id) throw new Error('project_id is required');
  const format = args.format || 'zip';
  const data = await api(`/api/projects/${args.project_id}/export?format=${encodeURIComponent(format)}`);
  if (format === 'zip') {
    const disp = /filename="([^"]+)"/.exec(data.__disposition);
    const out = outPathFor(args, disp?.[1] || 'design-package.zip');
    writeFileSync(out, data.__binary);
    return `Export package written to ${out} (${data.__binary.length} bytes). Contains DESIGN.md, tokens, tailwind/shadcn themes, figma tokens, a11y report and more.`;
  }
  return data.__binary.toString('utf8');
}

async function toolShare(args) {
  if (!args.project_id) throw new Error('project_id is required');
  const data = await api(`/api/projects/${args.project_id}/share`, { method: 'POST' });
  const token = data.shareToken || data.share_token || data.token;
  return `Public read-only link: ${SERVER}/share/${token}`;
}

async function toolPullShared(args) {
  const url = String(args.share_url || '');
  const m = /\/share\/([A-Za-z0-9_-]+)/.exec(url);
  if (!m) throw new Error('share_url must be a MrDesign.md share link (.../share/<token>)');
  const origin = new URL(url).origin;
  const res = await fetch(`${origin}/api/share/${m[1]}/export?format=zip`, {
    headers: { 'user-agent': UA },
    signal: AbortSignal.timeout(180000),
  });
  // The ZIP follows the OWNER's plan: a free-owned share link answers
  // 402 instead of a package. Fall back to the free JSON payload
  // (DESIGN.md + tokens + metadata) so pull still delivers value.
  if (res.status === 402) {
    const free = await fetch(`${origin}/api/share/${m[1]}/export?format=json`, {
      headers: { 'user-agent': UA },
      signal: AbortSignal.timeout(120000),
    });
    if (!free.ok) throw new Error(`export download failed: HTTP ${free.status}`);
    const out = outPathFor(args, 'shared-design-package.json');
    writeFileSync(out, Buffer.from(await free.arrayBuffer()));
    return [
      'This design\'s owner is on the Free plan, so the 10-artifact ZIP is not shared -',
      `wrote the free JSON package (DESIGN.md + tokens + metadata) to ${out} instead.`,
      'The ZIP unlocks when the owner upgrades on /pricing.',
    ].join(' ');
  }
  if (!res.ok) throw new Error(`export download failed: HTTP ${res.status}`);
  const out = outPathFor(args, 'shared-design-package.zip');
  writeFileSync(out, Buffer.from(await res.arrayBuffer()));
  return `Shared design package written to ${out}.`;
}

/** Controlled escape hatch for endpoints the dedicated tools don't cover. */
async function toolApi(args) {
  const path = String(args.path || '');
  if (!path.startsWith('/api/')) throw new Error('path must start with /api/');
  if (args.method && !/^[A-Z]+$/.test(args.method)) throw new Error('method must be an HTTP verb');
  const data = await api(path, {
    method: args.method || 'GET',
    body: args.body === undefined ? undefined : args.body,
    timeoutMs: Number(args.timeout_seconds) > 0 ? Number(args.timeout_seconds) * 1000 : 120000,
  });
  if (data && data.__binary !== undefined) {
    return `Binary response (${data.__binary.length} bytes, ${data.__type}). Use mrdesign_export to save binary downloads to disk.`;
  }
  return JSON.stringify(data, null, 2);
}

// ---------- tool registry ----------

const TOOLS = [
  {
    name: 'mrdesign_status',
    description:
      'Check which MrDesign.md server this MCP server talks to, which identity is configured (owner token, license, BYOK AI key) and how many projects are visible.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run: toolStatus,
  },
  {
    name: 'mrdesign_list_projects',
    description: 'List the design projects that belong to the configured identity on the MrDesign.md server.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    run: toolListProjects,
  },
  {
    name: 'mrdesign_create_project',
    description:
      'Create a MrDesign.md project from a logo (local file path or http(s) URL) plus a product name and one-line description. Returns the project id used by every other tool.',
    inputSchema: {
      type: 'object',
      required: ['name'],
      properties: {
        name: { type: 'string', description: 'Project / product name (1-80 chars)' },
        description: { type: 'string', description: 'One-line product blurb, e.g. "Invoicing app for freelancers"' },
        logo_path: { type: 'string', description: 'Absolute (or cwd-relative) path to a local logo file (png/jpg/svg)' },
        logo_url: { type: 'string', description: 'http(s) URL of a logo image' },
      },
      additionalProperties: false,
    },
    run: toolCreateProject,
  },
  {
    name: 'mrdesign_get_project',
    description:
      'Full server-side detail for one project: status, logo analysis, audience profile, research report and design tokens when they exist.',
    inputSchema: {
      type: 'object',
      required: ['project_id'],
      properties: { project_id: { type: 'string' } },
      additionalProperties: false,
    },
    run: toolGetProject,
  },
  {
    name: 'mrdesign_analyze',
    description:
      "Start the AI logo analysis for a project and wait for it to finish (palette, style tags, mood, industry). Needs AI credentials: the server owner's key, or set MRDESIGN_KEY / ZAI_API_KEY on bring-your-own-key servers. Returns progress on timeout - poll with mrdesign_api.",
    inputSchema: {
      type: 'object',
      required: ['project_id'],
      properties: {
        project_id: { type: 'string' },
        wait_seconds: { type: 'number', description: 'Max seconds to wait before returning the job id (default 300)' },
      },
      additionalProperties: false,
    },
    run: toolAnalyze,
  },
  {
    name: 'mrdesign_get_design_md',
    description: 'Read the generated DESIGN.md (the full design-system document) for a project as plain markdown.',
    inputSchema: {
      type: 'object',
      required: ['project_id'],
      properties: { project_id: { type: 'string' } },
      additionalProperties: false,
    },
    run: toolGetDesignMd,
  },
  {
    name: 'mrdesign_export',
    description:
      'Download a project export. format=zip writes the complete 10-artifact design package to disk (out_path optional); md/tokens/json return the text inline. ZIP export requires a Pro/Studio plan.',
    inputSchema: {
      type: 'object',
      required: ['project_id'],
      properties: {
        project_id: { type: 'string' },
        format: { type: 'string', enum: ['zip', 'md', 'tokens', 'json'], description: 'Default zip' },
        out_path: { type: 'string', description: 'Where to write the zip (default: ./<slug>-design-package.zip)' },
      },
      additionalProperties: false,
    },
    run: toolExport,
  },
  {
    name: 'mrdesign_share',
    description: 'Create (or reuse) the public read-only share link for a project and return the URL.',
    inputSchema: {
      type: 'object',
      required: ['project_id'],
      properties: { project_id: { type: 'string' } },
      additionalProperties: false,
    },
    run: toolShare,
  },
  {
    name: 'mrdesign_pull_shared',
    description:
      "Download someone else's shared design package from a MrDesign.md share link into a local zip (out_path optional).",
    inputSchema: {
      type: 'object',
      required: ['share_url'],
      properties: {
        share_url: { type: 'string', description: 'Full link, e.g. https://host/share/<token>' },
        out_path: { type: 'string' },
      },
      additionalProperties: false,
    },
    run: toolPullShared,
  },
  {
    name: 'mrdesign_api',
    description:
      'Raw REST escape hatch to the MrDesign.md server for endpoints without a dedicated tool (audience brief, research skip, design generation, themes, versions, templates, delete). Sends the configured identity and BYOK key automatically.',
    inputSchema: {
      type: 'object',
      required: ['path'],
      properties: {
        path: { type: 'string', description: 'Must start with /api/ - e.g. /api/projects/<id>/design' },
        method: { type: 'string', description: 'HTTP verb, default GET' },
        body: { type: 'object', description: 'JSON request body' },
        timeout_seconds: { type: 'number' },
      },
      additionalProperties: false,
    },
    run: toolApi,
  },
];

// ---------- JSON-RPC plumbing (MCP stdio: newline-delimited) ----------

function write(message) {
  process.stdout.write(JSON.stringify(message) + '\n');
}

function toolError(text) {
  return { content: [{ type: 'text', text }], isError: true };
}

function toolText(text) {
  return { content: [{ type: 'text', text }] };
}

async function dispatch(id, method, params) {
  switch (method) {
    case 'initialize':
      write({
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: params?.protocolVersion || '2025-06-18',
          capabilities: { tools: {} },
          serverInfo: { name: 'mrdesign', title: 'MrDesign.md', version: VERSION },
        },
      });
      return;
    case 'notifications/initialized':
    case 'notifications/cancelled':
      return; // notifications never get a response
    case 'ping':
      write({ jsonrpc: '2.0', id, result: {} });
      return;
    case 'tools/list':
      write({
        jsonrpc: '2.0',
        id,
        result: {
          tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
        },
      });
      return;
    case 'tools/call': {
      const tool = TOOLS.find((t) => t.name === params?.name);
      if (!tool) {
        write({ jsonrpc: '2.0', id, error: { code: -32602, message: `unknown tool: ${params?.name}` } });
        return;
      }
      try {
        write({ jsonrpc: '2.0', id, result: toolText(String(await tool.run(params.arguments || {}))) });
      } catch (err) {
        const parts = [err.message];
        if (err.requiresUserKey) {
          parts.push(
            'This server runs bring-your-own-key: restart the MCP server with MRDESIGN_KEY (or ZAI_API_KEY) set to a free key from https://z.ai/manage-apikey/apikey-list, or ask the user to add their key in the app.',
          );
        }
        if (err.upgrade) {
          parts.push("This is a plan limit, not an error - the user can upgrade on the app's /pricing page or activate a license key.");
        }
        write({ jsonrpc: '2.0', id, result: toolError(parts.join('\n')) });
      }
      return;
    }
    case 'resources/list':
      write({ jsonrpc: '2.0', id, result: { resources: [] } });
      return;
    case 'prompts/list':
      write({ jsonrpc: '2.0', id, result: { prompts: [] } });
      return;
    default:
      write({ jsonrpc: '2.0', id, error: { code: -32601, message: `method not found: ${method}` } });
  }
}

async function main() {
  log(`mrdesign MCP ${VERSION} -> ${SERVER}${LICENSE ? ' (license set)' : ''}`);
  let buffer = '';
  for await (const chunk of process.stdin) {
    buffer += chunk.toString('utf8');
    let idx;
    while ((idx = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, idx).trim();
      buffer = buffer.slice(idx + 1);
      if (!line) continue;
      let message;
      try {
        message = JSON.parse(line);
      } catch {
        write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } });
        continue;
      }
      // Handle sequentially to keep call ordering deterministic.
      await dispatch(message.id, message.method, message.params);
    }
  }
}

main().catch((err) => {
  log(`fatal: ${err.message}`);
  process.exit(1);
});
