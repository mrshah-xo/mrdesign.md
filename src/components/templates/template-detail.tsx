'use client'

// ============================================================
// TemplateDetail - full-page overlay for one prebuilt template.
//
// Mirrors the getdesign.md detail page: breadcrumb, description,
// INSTALLS / BOOKMARKED stats, SAVE + Download DESIGN.md, the
// usage block (CLI / Any-agent tabs with copyable commands), the
// starter-kit CTA, and the redesigned site preview with the
// Live Preview / DESIGN.md and Light / Dark toggles.
// ============================================================

import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Box,
  Check,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  X,
} from 'lucide-react'
import { toast } from 'sonner'

import { api, copyToClipboard } from '@/lib/client/api'
import { templateToTokens } from '@/lib/template-tokens'
import type { TemplateMeta } from '@/lib/templates'

import { TemplateBrandMark } from '@/components/templates/template-brand-mark'
import { SitePreview } from '@/components/preview/site-preview'

type UsageTab = 'cli' | 'agent'
type AgentId = 'claude' | 'cursor' | 'vscode' | 'chatgpt' | 'codex' | 'other'

const AGENTS: Array<{ id: AgentId; label: string }> = [
  { id: 'claude', label: 'Claude' },
  { id: 'cursor', label: 'Cursor' },
  { id: 'vscode', label: 'VS Code' },
  { id: 'chatgpt', label: 'ChatGPT' },
  { id: 'codex', label: 'Codex' },
  { id: 'other', label: '··· Other' },
]

const SAVED_KEY = 'df_saved_templates'

function readSaved(): string[] {
  try {
    return JSON.parse(localStorage.getItem(SAVED_KEY) ?? '[]') as string[]
  } catch {
    return []
  }
}

function writeSaved(slugs: string[]) {
  try {
    localStorage.setItem(SAVED_KEY, JSON.stringify(slugs))
  } catch {
    /* private mode - toggle just won't persist */
  }
}

function CopyRow({ command, label }: { command: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex items-center gap-2">
      <code className="df-scroll min-w-0 flex-1 overflow-x-auto rounded-md border border-border bg-muted/60 px-3 py-2 font-mono text-xs whitespace-nowrap text-gray-800 dark:text-gray-100">
        {command}
      </code>
      <button
        type="button"
        aria-label={`Copy ${label}`}
        onClick={() =>
          void copyToClipboard(command)
            .then(() => {
              setCopied(true)
              toast.success(`${label} copied`)
              window.setTimeout(() => setCopied(false), 1600)
            })
            .catch(() => toast.error('Could not copy to clipboard'))
        }
        className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition-colors duration-150 hover:text-foreground active:scale-[0.97]"
      >
        {copied ? <Check className="size-4 text-primary" /> : <Copy className="size-4" />}
      </button>
    </div>
  )
}

export function TemplateDetail({
  template,
  onClose,
  onNavigateToUpload,
}: {
  template: TemplateMeta;
  onClose: () => void;
  onNavigateToUpload: () => void;
}) {
  const [tab, setTab] = useState<UsageTab>('agent')
  const [agent, setAgent] = useState<AgentId>('claude')
  const [stats, setStats] = useState({ installs: 0, saves: 0 })
  const [saved, setSaved] = useState(false)
  const [markdown, setMarkdown] = useState<string | null>(null)

  useEffect(() => {
    setStats({ installs: 0, saves: 0 })
    setSaved(readSaved().includes(template.slug))
    // Fresh stats + the raw DESIGN.md for the doc preview.
    api
      .listTemplates()
      .then((data) => {
        const hit = data.templates.find((t) => t.slug === template.slug)
        if (hit) setStats({ installs: hit.installs, saves: hit.saves })
      })
      .catch(() => undefined)
    fetch(`/templates/${template.slug}.md`)
      .then((res) => (res.ok ? res.text() : Promise.reject(new Error('missing'))))
      .then((md) =>
        // The YAML frontmatter reads as a text wall in a markdown renderer,
        // and the provenance comment belongs to agents, not the preview -
        // the doc preview starts at the prose; downloads keep the raw file.
        setMarkdown(
          md
            .replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '')
            .replace(/^<!--[\s\S]*?-->\s*/, '')
            .trim() || template.description
        )
      )
      .catch(() => setMarkdown(template.description))
  }, [template])

  const tokens = useMemo(() => templateToTokens(template), [template])

  const handleSave = () => {
    const next = saved
      ? readSaved().filter((s) => s !== template.slug)
      : [...readSaved(), template.slug]
    writeSaved(next)
    setSaved(!saved)
    // Server counter ticks on every explicit save (bookmarks are social proof).
    api
      .saveTemplate(template.slug)
      .then((s) => setStats((prev) => ({ ...prev, saves: s.saves })))
      .catch(() => undefined)
    toast.success(saved ? 'Removed from saved' : 'Saved to your bookmarks')
  }

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://your-app.example'
  const downloadUrl = `${origin}/api/templates/${template.slug}/download`

  // The prompt the visitor pastes into their agent (getdesign's "Then ask it").
  const askPrompt = `Apply the ${template.name} design from MrDesign.md to this project. The design file is at ./DESIGN.md.`

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.2, ease: 'easeOut' }}
      className="mx-auto min-h-full w-full max-w-6xl px-4 py-6"
    >
      {/* Top bar */}
      <div className="mb-4 flex items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="flex min-w-0 flex-wrap items-center gap-1 font-mono text-xs text-muted-foreground">
          <span>Designs</span>
          <ChevronRight className="size-3" />
          <span>{template.categoryLabel}</span>
          <ChevronRight className="size-3" />
          <span className="truncate text-gray-900 dark:text-gray-50">{template.name} DESIGN.md</span>
        </nav>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close template details"
          className="inline-flex size-8 shrink-0 items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition-colors duration-150 hover:text-foreground active:scale-[0.97]"
        >
          <X className="size-4" />
        </button>
      </div>

      {/* Header card */}
      <div className="rounded-lg border border-border bg-card p-6 shadow-sm">
        <div className="flex items-start gap-4">
          {/* Official brand mark on the system's own canvas */}
          <span
            className="flex size-16 shrink-0 items-center justify-center rounded-xl border border-black/5 shadow-sm"
            style={{ backgroundColor: template.colors.bg }}
          >
            <TemplateBrandMark template={template} className="size-9" />
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-gray-50 sm:text-3xl">
              {template.name} <span className="font-mono text-xl text-muted-foreground sm:text-2xl">DESIGN.md</span>
            </h1>
            <p className="mt-2 line-clamp-3 max-w-3xl text-sm leading-relaxed text-muted-foreground">
              {template.description || template.tagline}
            </p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          {/* Stats tiles */}
          <div className="flex gap-2">
            <div className="rounded-lg border border-border px-4 py-2">
              <p className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase">Installs</p>
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-50">{stats.installs.toLocaleString()}</p>
            </div>
            <div className="rounded-lg border border-border px-4 py-2">
              <p className="text-[10px] font-medium tracking-wider text-muted-foreground uppercase">Bookmarked</p>
              <p className="text-sm font-semibold text-gray-900 dark:text-gray-50">{stats.saves.toLocaleString()}</p>
            </div>
          </div>

          {/* Actions */}
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium text-gray-900 transition-colors duration-150 hover:bg-muted dark:text-gray-50 active:scale-[0.97]"
          >
            {saved ? <BookmarkCheck className="size-4 text-primary" /> : <Bookmark className="size-4" />}
            {saved ? 'Saved' : 'Save'}
          </button>
          <button
            type="button"
            onClick={() => {
              api.downloadTemplateDesign(template.slug, template.name)
              setStats((prev) => ({ ...prev, installs: prev.installs + 1 }))
              toast.success('DESIGN.md downloading')
            }}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-border bg-card px-4 text-sm font-medium text-gray-900 transition-colors duration-150 hover:bg-muted dark:text-gray-50 active:scale-[0.97]"
          >
            <Download className="size-4" />
            Download DESIGN.md
          </button>
          <button
            type="button"
            onClick={onNavigateToUpload}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-btn-ink px-4 text-sm font-semibold text-btn-ink-fg shadow-[inset_0_1px_0_rgb(255_255_255/0.09),0_1px_3px_rgb(0_0_0/0.28)] transition-transform duration-150 hover:bg-btn-ink-hover active:scale-[0.97]"
          >
            <Box className="size-4" />
            Get the full website starter kit
            <ArrowRight className="size-4" />
          </button>
        </div>
        <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground/80">
          Independent analysis of publicly observable design patterns, curated as a starting point for
          inspiration. Not affiliated with or endorsed by {template.name}; its name and logo are trademarks
          of their respective owner.
        </p>
        {template.sourceUrl && (
          <p className="mt-1.5 flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground/80">
            <span>Exact DESIGN.md from</span>
            <a
              href={template.sourceUrl}
              target="_blank"
              rel="noreferrer noopener"
              className="inline-flex items-center gap-0.5 font-medium text-foreground underline-offset-2 hover:underline"
            >
              VoltAgent/awesome-design-md (MIT)
              <ExternalLink className="size-3" />
            </a>
            <span>- the downloaded file carries the same provenance comment, so any AI agent can trace it back.</span>
          </p>
        )}
      </div>

      {/* Usage */}
      <div className="mt-5 rounded-lg border border-border bg-card p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-50">Usage</h2>
        <div className="mt-3 inline-flex rounded-lg border border-border p-0.5">
          {(
            [
              { id: 'agent' as const, label: 'Any agent' },
              { id: 'cli' as const, label: 'CLI' },
            ]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              aria-pressed={tab === t.id}
              className={
                'inline-flex h-8 items-center rounded-md px-4 text-sm font-medium transition-colors duration-150 ' +
                (tab === t.id
                  ? 'bg-btn-ink text-btn-ink-fg'
                  : 'text-muted-foreground hover:text-foreground')
              }
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'agent' ? (
          <div className="mt-4 space-y-5">
            <div>
              <p className="mb-2 text-sm text-muted-foreground">
                <span className="font-medium text-gray-900 dark:text-gray-50">1.</span>{' '}
                <span className="font-medium text-gray-900 dark:text-gray-50">Give your agent the design file</span>{' '}
                <span className="text-xs">(once)</span>
              </p>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {AGENTS.map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => setAgent(a.id)}
                    aria-pressed={agent === a.id}
                    className={
                      'inline-flex h-7 items-center rounded-full border px-3 text-xs font-medium transition-colors duration-150 ' +
                      (agent === a.id
                        ? 'border-btn-ink bg-btn-ink text-btn-ink-fg'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground')
                    }
                  >
                    {a.label}
                  </button>
                ))}
              </div>
              <CopyRow
                label="Agent command"
                command={
                  agent === 'other'
                    ? `curl -fsSL ${downloadUrl} -o DESIGN.md`
                    : agent === 'claude'
                      ? `curl -fsSL ${downloadUrl} -o DESIGN.md && claude "Apply the DESIGN.md design system to this project"`
                      : agent === 'cursor'
                        ? `curl -fsSL ${downloadUrl} -o DESIGN.md  # then ask Cursor: apply DESIGN.md`
                        : `curl -fsSL ${downloadUrl} -o DESIGN.md`
                }
              />
            </div>
            <div>
              <p className="mb-2 text-sm">
                <span className="font-medium text-gray-900 dark:text-gray-50">2.</span>{' '}
                <span className="font-medium text-gray-900 dark:text-gray-50">Then ask it</span>
              </p>
              <CopyRow label="Agent prompt" command={askPrompt} />
            </div>
          </div>
        ) : (
          <div className="mt-4 space-y-5">
            <div>
              <p className="mb-2 text-sm">
                <span className="font-medium text-gray-900 dark:text-gray-50">1.</span>{' '}
                <span className="font-medium text-gray-900 dark:text-gray-50">Install the mrdesign CLI</span>{' '}
                <span className="text-xs">(once)</span>
              </p>
              <CopyRow label="Install command" command="curl -fsSL https://raw.githubusercontent.com/mrshah-xo/mrdesign.md/main/cli/install.sh | sh" />
            </div>
            <div>
              <p className="mb-2 text-sm">
                <span className="font-medium text-gray-900 dark:text-gray-50">2.</span>{' '}
                <span className="font-medium text-gray-900 dark:text-gray-50">Then fetch this template</span>
              </p>
              <CopyRow label="Fetch command" command={`mrdesign export --template ${template.slug} --out .  # or: curl -fsSL ${downloadUrl} -o ${template.slug}.DESIGN.md`} />
            </div>
          </div>
        )}
      </div>

      {/* Redesigned preview */}
      <div className="mt-5">
        <SitePreview
          tokens={tokens}
          markdown={markdown ?? undefined}
          title={`${template.name} preview`}
          initialTone={template.dark ? 'dark' : 'light'}
        />
      </div>
    </motion.div>
  )
}
