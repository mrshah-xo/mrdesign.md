'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useTheme } from 'next-themes'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'

import { api } from '@/lib/client/api'
import { CATEGORIES, MONETIZATION, PLATFORMS, TRUST_LEVELS, STEPS } from '@/lib/types'
import type {
  AudienceData,
  DesignTokens,
  ProjectDetail,
  ProjectSummary,
  RefineMode,
  RefineResult,
  ResearchSections,
  ResearchSource,
  ThemeVariant,
} from '@/lib/types'
import { RefineChangelog } from '@/components/wizard/refine-changelog'
import {
  WELCOME_SEEN_KEY,
  WelcomeGuide,
} from '@/components/wizard/welcome-guide'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'

import { Header, type AppView } from '@/components/wizard/header'
import { SkillsLibrary } from '@/components/skills/skills-library'
import {
  CloudTransition,
  SKY_DARK,
  SKY_LIGHT,
  prewarmCloudStills,
  type CloudRequest,
} from '@/components/wizard/cloud-transition'
import { Footer } from '@/components/wizard/footer'
import { CloudShader } from '@/components/ui/cloud-shader'
import { GlassSurface } from '@/components/ui/glass-surface'
import { TemplatesSection } from '@/components/templates/template-gallery'
import { Button } from '@/components/ui/button'
import { Stepper, type StepStatus } from '@/components/wizard/stepper'
import { Landing } from '@/components/wizard/landing'
import { LogoThumb } from '@/components/wizard/logo-thumb'
import { StatusBadge } from '@/components/wizard/status-badge'
import type { LiveProgress } from '@/components/wizard/design-generating'
import { UploadStep } from '@/components/steps/upload-step'
import { AnalysisStep } from '@/components/steps/analysis-step'
import { AudienceStep } from '@/components/steps/audience-step'
import { ResearchStep } from '@/components/steps/research-step'
import { MatchStep } from '@/components/steps/match-step'
import { DesignStep } from '@/components/steps/design-step'
import { ExportStep } from '@/components/steps/export-step'

function errMsg(err: unknown): string {
  return err instanceof Error ? err.message : 'Something went wrong'
}

/* Full-page cloud-sky palettes (Aceternity cloud-shader) tuned per theme:
   shared with the view-transition wall via cloud-transition.tsx so the
   sweep renders the very same sky. Two instances swap via CSS visibility
   - no hydration flash, and the hidden one degrades to a 1x1 canvas so
   the dual-context cost is nil. */

/**
 * Build a progress sink for a pipeline: appends each new step to the
 * client-side trail (deduped) and marks it as the current step.
 */
function trackProgress(
  setter: React.Dispatch<React.SetStateAction<LiveProgress | null>>
): (step: string) => void {
  return (step) => {
    setter((prev) => {
      const trail = prev?.trail ?? []
      const last = trail[trail.length - 1]
      if (last === step) return prev
      return { step, trail: [...trail, step].slice(-10) }
    })
  }
}

/** Derive a canonical status for a fully loaded project. */
function detailStatusLabel(p: ProjectDetail): string {
  if (p.design) return 'designed'
  if (p.research?.status === 'approved') return 'approved'
  if (p.research) return 'needs_review'
  if (p.audience) return 'audience'
  if (p.analysis) return 'analyzed'
  return 'created'
}

/** Where should a resumed project land? First incomplete step. */
function resumeStep(p: ProjectDetail): number {
  if (!p.analysis) return 2
  if (!p.audience) return 3
  if (!p.research || p.research.status !== 'approved' || !p.design) return 4
  return 7
}

/** Monetization models where money changes hands (same rule as the audience form). */
const MONEY_MONETIZATION = ['subscription', 'per_use', 'marketplace']

/**
 * Complete the agent brief into a full AudienceData (filling form defaults
 * for anything the agent left out), or null when required fields are missing.
 */
function audienceFromBrief(brief: Partial<AudienceData>): AudienceData | null {
  if (!brief.category || !brief.audienceDesc?.trim()) return null
  const category = CATEGORIES.find((c) => c.value === brief.category)
  if (!category) return null
  const monetization = MONETIZATION.some((m) => m.value === brief.monetization)
    ? (brief.monetization as string)
    : MONETIZATION[0].value
  const trustNeed = TRUST_LEVELS.some((t) => t.value === brief.trustNeed)
    ? (brief.trustNeed as string)
    : MONEY_MONETIZATION.includes(monetization)
      ? 'critical'
      : TRUST_LEVELS[1].value
  const platform = PLATFORMS.some((p) => p.value === brief.platform)
    ? (brief.platform as string)
    : PLATFORMS[0].value
  return {
    category: brief.category,
    categoryLabel: brief.categoryLabel || category.label,
    audienceDesc: brief.audienceDesc.trim(),
    platform,
    monetization,
    trustNeed,
    notes: brief.notes?.trim() ?? '',
  }
}

// Stop order on the switch - the sweep direction follows it (module
// constant: stable identity, no need to track it in effect deps).
const VIEW_ORDER: AppView[] = ['home', 'templates', 'skills']

// Destination page names the cloud transition spells out letter by
// letter while the sky holds - read live from wherever the user is
// navigating to, never hardcoded to one section.
const VIEW_TITLES: Record<AppView, string> = {
  home: 'STUDIO',
  templates: 'TEMPLATES',
  skills: 'SKILLS',
}

export function WizardShell() {
  const [projects, setProjects] = useState<ProjectSummary[]>([])
  // Main view behind the nav bar: the upload home or the template library.
  const [view, setView] = useState<AppView>('home')
  const [project, setProject] = useState<ProjectDetail | null>(null)
  const [currentStep, setCurrentStep] = useState(1)

  // ---------------- Welcome guide ----------------
  // The product-tour popup (announcement + video demo carousel) opens once
  // per browser, shortly after the landing view settles, so first-time
  // visitors get the tour without it fighting the entry animation. The
  // footer wordmark row replays it on demand.
  const [welcomeOpen, setWelcomeOpen] = useState(false)
  useEffect(() => {
    let seen = false
    try {
      seen = window.localStorage.getItem(WELCOME_SEEN_KEY) === '1'
    } catch {
      seen = false
    }
    if (seen) return
    const id = window.setTimeout(() => setWelcomeOpen(true), 800)
    return () => window.clearTimeout(id)
  }, [])

  const handleWelcomeChange = useCallback((next: boolean) => {
    setWelcomeOpen(next)
    if (!next) {
      try {
        window.localStorage.setItem(WELCOME_SEEN_KEY, '1')
      } catch {
        // Storage unavailable - the guide simply reopens next visit.
      }
    }
  }, [])

  // ---------------- Cloud view transition ----------------
  // Every view switch (Studio <-> Templates <-> Skills) rides a three-scene
  // cloud sequence: the sky wall sweeps across and covers the viewport, the
  // destination page name flies in one independently animated letter at a
  // time while a foreground cumulus drifts across the typography, then the
  // word dissolves as the wall glides out revealing the new section. Rapid
  // retargets mid-sweep just update the pending destination; the commit
  // lands at the next full-cover moment. Reduced motion swaps instantly.
  const viewRef = useRef<AppView>('home')
  const pendingViewRef = useRef<AppView | null>(null)
  const [cloudReq, setCloudReq] = useState<CloudRequest | null>(null)
  const prefersReducedMotion = useReducedMotion()

  const changeView = useCallback(
    (next: AppView) => {
      if (next === viewRef.current) return
      if (prefersReducedMotion) {
        viewRef.current = next
        setView(next)
        return
      }
      // Mid-cover retarget: the current sweep commits the new target.
      if (pendingViewRef.current !== null) {
        pendingViewRef.current = next
        return
      }
      pendingViewRef.current = next
      setCloudReq((prev) => ({
        id: (prev?.id ?? 0) + 1,
        dir:
          VIEW_ORDER.indexOf(next) > VIEW_ORDER.indexOf(viewRef.current)
            ? 1
            : -1,
        label: VIEW_TITLES[next],
      }))
    },
    [prefersReducedMotion]
  )

  const handleCloudCovered = useCallback(() => {
    const target = pendingViewRef.current
    pendingViewRef.current = null
    if (target && target !== viewRef.current) {
      viewRef.current = target
      setView(target)
      // A retarget that rode this sweep commits a different stop than
      // the one the request was born with - keep the spelled-out name
      // in sync so the title scene names the page actually landing.
      setCloudReq((prev) =>
        prev && prev.label !== VIEW_TITLES[target]
          ? { ...prev, label: VIEW_TITLES[target] }
          : prev
      )
      // Land the new section from the top, hidden behind the cloud.
      window.scrollTo({ top: 0 })
    }
  }, [])

  const handleCloudCleared = useCallback(() => setCloudReq(null), [])

  // Pre-paint the transition's sky, cloud band and foreground cumulus
  // during idle time after load, so the first click sweeps immediately
  // instead of pausing to rasterize a canvas mid-interaction.
  const { resolvedTheme } = useTheme()
  useEffect(() => {
    const warm = () => prewarmCloudStills(resolvedTheme === 'dark', window.innerWidth, window.innerHeight)
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(warm, { timeout: 2500 })
      return () => cancelIdleCallback(id)
    }
    const t = setTimeout(warm, 1200)
    return () => clearTimeout(t)
  }, [resolvedTheme])
  // Audience fields parsed from the landing-page agent brief ("Want a prompt?").
  // Held here until step 3 mounts, then cleared once saved (or on new project).
  const [pendingAudience, setPendingAudience] = useState<Partial<AudienceData> | null>(null)

  const [loadingProjects, setLoadingProjects] = useState(true)
  const [loadingProject, setLoadingProject] = useState(false)
  const [analyzing, setAnalyzing] = useState(false)
  const [savingAudience, setSavingAudience] = useState(false)
  const [researching, setResearching] = useState(false)
  const [savingEdits, setSavingEdits] = useState(false)
  const [generating, setGenerating] = useState(false)
  const [savingDesign, setSavingDesign] = useState(false)
  // Refine passes (unslop / pro-ui) over the existing design.
  const [refining, setRefining] = useState(false)
  // Changelog of the last completed refine pass (dialog state lives here so
  // it survives the DesignStep remount that follows a design replacement).
  const [refineResult, setRefineResult] = useState<{ mode: RefineMode; changes: RefineResult['changes'] } | null>(null)
  // Live pipeline progress (what the AI is actually doing), tracked per job.
  const [researchLive, setResearchLive] = useState<LiveProgress | null>(null)
  const [designLive, setDesignLive] = useState<LiveProgress | null>(null)
  const [themesLive, setThemesLive] = useState<LiveProgress | null>(null)
  // Nonces force step remounts when server data is replaced wholesale
  // (regenerated research / design), so editors re-initialize cleanly.
  const [researchNonce, setResearchNonce] = useState(0)
  const [designNonce, setDesignNonce] = useState(0)

  // Sky mode: the landing view floats on a full-bleed animated cloud sky
  // (navbar, hero, and footer all sit on it, like the Aceternity hero
  // reference). Any project view or the template library restores chrome.
  const skyMode = view === 'home' && project === null

  // Browser tab title follows the current wizard section: "MrDesign.md" on
  // the landing screen, the Skills wall on its own tab, then the active
  // section label (e.g. "Research review · MrDesign.md") inside a project.
  useEffect(() => {
    const label = STEPS.find((s) => s.id === currentStep)?.label
    document.title =
      view === 'skills'
        ? 'Skills · MrDesign.md'
        : project && label
          ? `${label} · MrDesign.md`
          : 'MrDesign.md'
  }, [project, currentStep, view])

  // ---------------- Data loading ----------------
  const refreshProjects = useCallback(async () => {
    try {
      const list = await api.listProjects()
      setProjects(list)
    } catch (err) {
      // Non-fatal: the wizard still works without the recent-projects list.
      console.warn('Could not load projects:', err)
    } finally {
      setLoadingProjects(false)
    }
  }, [])

  useEffect(() => {
    void refreshProjects()
  }, [refreshProjects])

  const refresh = useCallback(async (id: string) => {
    try {
      const detail = await api.getProject(id)
      setProject((p) => (p && p.id === id ? detail : p))
    } catch (err) {
      console.warn('Could not refresh project:', err)
    }
  }, [])

  // ---------------- Landing: create + analyze ----------------
  const handleStart = useCallback(
    async (file: File, name: string, description: string) => {
      setAnalyzing(false)
      let createdId: string | null = null
      try {
        const form = new FormData()
        form.append('file', file)
        form.append('name', name)
        if (description) form.append('description', description)
        const created = await api.createProject(form)
        createdId = created.id
        setProject({ ...created, analysis: null, audience: null, research: null, design: null, themes: [] })
        void refreshProjects()
      } catch (err) {
        toast.error('Could not create project', { description: errMsg(err) })
        return
      }

      setAnalyzing(true)
      try {
        const analysis = await api.analyzeProject(createdId)
        setProject((p) => (p && p.id === createdId ? { ...p, analysis } : p))
        await refresh(createdId)

        // With a complete agent brief ("Want a prompt?" flow), skip steps 2-3:
        // save the audience straight from the brief and land on step 4
        // (Research review) so the user only reviews and runs research.
        const briefAudience = pendingAudience ? audienceFromBrief(pendingAudience) : null
        if (briefAudience) {
          try {
            const saved = await api.saveAudience(createdId, briefAudience)
            setProject((p) => (p && p.id === createdId ? { ...p, audience: saved } : p))
            await refresh(createdId)
            setCurrentStep(4)
            setPendingAudience(null)
            void refreshProjects()
            toast.success('Brief applied')
          } catch {
            // Audience save failed (e.g. validation) - fall back to step 3 prefill.
            setCurrentStep(3)
            toast.info('Audience prefilled from your brief')
          }
        } else {
          setCurrentStep(2)
          toast.success('Logo analysis ready')
        }
      } catch (err) {
        setCurrentStep(2)
        toast.error('AI analysis failed', {
          description: errMsg(err),
        })
      } finally {
        setAnalyzing(false)
      }
    },
    [refresh, refreshProjects, pendingAudience]
  )

  // ---------------- Step 2: analysis ----------------
  const runAnalysis = useCallback(async () => {
    if (!project) return
    const id = project.id
    setAnalyzing(true)
    try {
      const analysis = await api.analyzeProject(id)
      setProject((p) => (p && p.id === id ? { ...p, analysis } : p))
      await refresh(id)
      toast.success('Analysis complete')
    } catch (err) {
      toast.error('AI analysis failed', { description: errMsg(err) })
    } finally {
      setAnalyzing(false)
    }
  }, [project, refresh])

  // ---------------- Step 3: audience ----------------
  const saveAudience = useCallback(
    async (audience: AudienceData) => {
      if (!project) return
      const id = project.id
      setSavingAudience(true)
      try {
        const saved = await api.saveAudience(id, audience)
        setProject((p) => (p && p.id === id ? { ...p, audience: saved } : p))
        await refresh(id)
        setCurrentStep(4)
        toast.success('Audience saved')
      } catch (err) {
        toast.error('Could not save audience', { description: errMsg(err) })
      } finally {
        setSavingAudience(false)
        setPendingAudience(null)
      }
    },
    [project, refresh]
  )

  // ---------------- Step 4: research ----------------
  const runResearch = useCallback(async () => {
    if (!project) return
    const id = project.id
    setResearching(true)
    setResearchLive(null)
    try {
      const research = await api.runResearch(id, trackProgress(setResearchLive))
      setProject((p) => (p && p.id === id ? { ...p, research } : p))
      setResearchNonce((n) => n + 1)
      await refresh(id)
      toast.success('Research ready for your review')
    } catch (err) {
      toast.error('Research failed', { description: errMsg(err) })
    } finally {
      setResearching(false)
      setResearchLive(null)
    }
  }, [project, refresh])

  const saveResearchEdits = useCallback(
    async (payload: { sections: ResearchSections; sources: ResearchSource[] }) => {
      if (!project) return
      const id = project.id
      setSavingEdits(true)
      try {
        const research = await api.saveResearch(id, { ...payload, approve: false })
        setProject((p) => (p && p.id === id ? { ...p, research } : p))
        setResearchNonce((n) => n + 1)
        await refresh(id)
        toast.success('Edits saved')
      } catch (err) {
        toast.error('Could not save edits', { description: errMsg(err) })
      } finally {
        setSavingEdits(false)
      }
    },
    [project, refresh]
  )

  const generateDesign = useCallback(
    async (advanceToMatch: boolean) => {
      if (!project) return
      const id = project.id
      setGenerating(true)
      setDesignLive(null)
      try {
        const design = await api.generateDesign(id, trackProgress(setDesignLive))
        setProject((p) => (p && p.id === id ? { ...p, design } : p))
        setDesignNonce((n) => n + 1)
        await refresh(id)
        if (advanceToMatch) setCurrentStep(5)
        toast.success('Design system generated')
      } catch (err) {
        toast.error('Could not generate design', { description: errMsg(err) })
      } finally {
        setGenerating(false)
        setDesignLive(null)
      }
    },
    [project, refresh]
  )

  const approveAndGenerate = useCallback(
    async (payload: { sections: ResearchSections; sources: ResearchSource[] }) => {
      if (!project) return
      const id = project.id
      setGenerating(true)
      setDesignLive(null)
      try {
        const research = await api.saveResearch(id, { ...payload, approve: true })
        setProject((p) => (p && p.id === id ? { ...p, research } : p))
        const design = await api.generateDesign(id, trackProgress(setDesignLive))
        setProject((p) => (p && p.id === id ? { ...p, design } : p))
        setDesignNonce((n) => n + 1)
        await refresh(id)
        setCurrentStep(5)
        toast.success('Design system generated')
      } catch (err) {
        toast.error('Could not generate design', { description: errMsg(err) })
      } finally {
        setGenerating(false)
        setDesignLive(null)
      }
    },
    [project, refresh]
  )

  // ---------------- Step 6: design ----------------
  const generateThemes = useCallback(async (): Promise<ThemeVariant[]> => {
    if (!project) throw new Error('No project open')
    const id = project.id
    setThemesLive(null)
    try {
      const themes = await api.generateThemes(id, trackProgress(setThemesLive))
      setProject((p) => (p && p.id === id ? { ...p, themes } : p))
      toast.success('Theme suggestions ready')
      return themes
    } catch (err) {
      toast.error('Could not generate theme suggestions', { description: errMsg(err) })
      throw err
    } finally {
      setThemesLive(null)
    }
  }, [project])

  const saveDesignTokens = useCallback(
    async (tokens: DesignTokens) => {
      if (!project) return
      const id = project.id
      setSavingDesign(true)
      try {
        const design = await api.saveDesign(id, { tokens })
        setProject((p) => (p && p.id === id ? { ...p, design } : p))
        await refresh(id)
        toast.success('Design saved')
      } catch (err) {
        toast.error('Could not save design', { description: errMsg(err) })
      } finally {
        setSavingDesign(false)
      }
    },
    [project, refresh]
  )

  const saveDesignMarkdown = useCallback(
    async (markdown: string) => {
      if (!project) return
      const id = project.id
      setSavingDesign(true)
      try {
        const design = await api.saveDesign(id, { markdown })
        setProject((p) => (p && p.id === id ? { ...p, design } : p))
        await refresh(id)
        toast.success('DESIGN.md saved')
      } catch (err) {
        toast.error('Could not save DESIGN.md', { description: errMsg(err) })
      } finally {
        setSavingDesign(false)
      }
    },
    [project, refresh]
  )

  // ---------------- Step 6: refine passes (unslop / pro-ui) ----------------
  const runRefine = useCallback(
    async (mode: RefineMode): Promise<RefineResult | null> => {
      if (!project) return null
      const id = project.id
      setRefining(true)
      setDesignLive(null)
      try {
        const result = await api.refineDesign(id, mode, trackProgress(setDesignLive))
        setProject((p) => (p && p.id === id ? { ...p, design: result.design } : p))
        setDesignNonce((n) => n + 1)
        await refresh(id)
        const label = mode === 'unslop' ? 'Unslop pass complete' : 'Pro UI pass complete'
        if (result.changes.length === 0) {
          toast.success(`${label} - nothing needed fixing`)
        } else {
          toast.success(`${label} - ${result.changes.length} change${result.changes.length === 1 ? '' : 's'}`)
          setRefineResult({ mode: result.mode, changes: result.changes })
        }
        return result
      } catch (err) {
        toast.error(mode === 'unslop' ? 'Unslop pass failed' : 'Pro UI pass failed', {
          description: errMsg(err),
        })
        return null
      } finally {
        setRefining(false)
        setDesignLive(null)
      }
    },
    [project, refresh]
  )

  // ---------------- Project navigation ----------------
  const openProject = useCallback(
    async (id: string) => {
      setLoadingProject(true)
      changeView('home')
      try {
        const detail = await api.getProject(id)
        setProject(detail)
        setCurrentStep(resumeStep(detail))
        void refreshProjects()
      } catch (err) {
        toast.error('Could not open project', { description: errMsg(err) })
      } finally {
        setLoadingProject(false)
      }
    },
    [changeView, refreshProjects]
  )

  const startNew = useCallback(() => {
    setProject(null)
    changeView('home')
    setCurrentStep(1)
    setAnalyzing(false)
    setPendingAudience(null)
    void refreshProjects()
    window.scrollTo({ top: 0 })
  }, [changeView, refreshProjects])

  // ---------------- Project deletion (Projects menu) ----------------
  // The header's per-row trash affordance asks the shell; the shell owns
  // the confirm dialog, the API call and the reset path. deletingProjectId
  // feeds the row's busy spinner (and the dialog button) while the request
  // is in flight.
  const [pendingDelete, setPendingDelete] = useState<ProjectSummary | null>(null)
  const [deletingProjectId, setDeletingProjectId] = useState<string | null>(null)

  const confirmDeleteProject = useCallback(async () => {
    const target = pendingDelete
    if (!target || deletingProjectId !== null) return
    setDeletingProjectId(target.id)
    try {
      await api.deleteProject(target.id)
      setPendingDelete(null)
      // Drop the row from local state immediately, then re-sync with the
      // server through the menu's own refresh flow.
      setProjects((prev) => prev.filter((p) => p.id !== target.id))
      if (project?.id === target.id) {
        // Deleted the OPEN project: reuse the "New project" reset path -
        // it clears wizard state, returns to the landing/upload view and
        // refreshes the projects list itself.
        startNew()
      } else {
        void refreshProjects()
      }
      toast.success('Project deleted')
    } catch (err) {
      toast.error('Could not delete project', { description: errMsg(err) })
    } finally {
      setDeletingProjectId(null)
    }
  }, [pendingDelete, deletingProjectId, project, startNew, refreshProjects])

  // ---------------- Derived step state ----------------
  const stepState = useMemo<Record<number, StepStatus>>(() => {
    const hasAnalysis = !!project?.analysis
    const hasAudience = !!project?.audience
    const hasApprovedResearch = project?.research?.status === 'approved'
    const hasDesign = !!project?.design
    return {
      1: project ? 'done' : 'locked',
      2: project ? (hasAnalysis ? 'done' : 'current') : 'locked',
      3: hasAnalysis ? (hasAudience ? 'done' : 'current') : 'locked',
      4: hasAudience ? (hasApprovedResearch && hasDesign ? 'done' : 'current') : 'locked',
      5: hasDesign ? 'done' : 'locked',
      6: hasDesign ? 'done' : 'locked',
      7: hasDesign ? 'current' : 'locked',
    }
  }, [project])

  // Header progress hairline: share of completed steps.
  const progress = useMemo(() => {
    if (!project) return undefined
    const done = Object.values(stepState).filter((s) => s === 'done').length
    return Math.round((done / STEPS.length) * 100)
  }, [project, stepState])

  const handleSelectStep = useCallback(
    (id: number) => {
      if ((stepState[id] ?? 'locked') === 'locked') return
      setCurrentStep(id)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    },
    [stepState]
  )

  // ---------------- Step renderer ----------------
  const renderStep = () => {
    if (!project) return null
    switch (currentStep) {
      case 1:
        return (
          <UploadStep
            key={`upload-${project.id}`}
            project={project}
            busy={analyzing}
            onReplace={handleStart}
          />
        )
      case 2:
        return (
          <AnalysisStep
            key={`analysis-${project.id}`}
            project={project}
            analyzing={analyzing}
            onRunAnalysis={runAnalysis}
            onContinue={() => handleSelectStep(3)}
          />
        )
      case 3:
        return (
          <AudienceStep
            key={`audience-${project.id}`}
            project={project}
            saving={savingAudience}
            prefill={pendingAudience}
            onSave={saveAudience}
          />
        )
      case 4:
        return (
          <ResearchStep
            key={`research-${project.id}-${researchNonce}`}
            project={project}
            researching={researching}
            generating={generating}
            savingEdits={savingEdits}
            approving={generating}
            researchLive={researchLive}
            designLive={designLive}
            onRunResearch={runResearch}
            onSaveEdits={saveResearchEdits}
            onApproveAndGenerate={approveAndGenerate}
            onGenerateDesign={() => generateDesign(true)}
            onOpenDesign={() => handleSelectStep(6)}
          />
        )
      case 5:
        return project.design ? (
          <MatchStep design={project.design} project={project} onContinue={() => handleSelectStep(6)} />
        ) : (
          <GlassSurface
            slot="panel"
            radius={14}
            className="p-8 text-center text-sm text-muted-foreground"
            glassClassName="border border-white/30"
            fallbackClassName="rounded-lg border border-border bg-card p-8 text-center text-sm text-muted-foreground shadow-sm"
          >
            Generate the design in step 4 first.
          </GlassSurface>
        )
      case 6:
        return (
          <DesignStep
            key={`design-${project.id}-${designNonce}`}
            project={project}
            saving={savingDesign}
            generating={generating}
            refining={refining}
            designLive={designLive}
            themesLive={themesLive}
            onSaveTokens={saveDesignTokens}
            onSaveMarkdown={saveDesignMarkdown}
            onRegenerate={() => generateDesign(false)}
            onGenerateThemes={generateThemes}
            onRefine={runRefine}
          />
        )
      case 7:
        return <ExportStep key={`export-${project.id}`} project={project} onStartNew={startNew} />
      default:
        return null
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* Full-bleed living sky - fixed to the viewport so it always covers
          every scroll position; header/main/footer are positioned siblings
          that paint above it in DOM order. Unmounts outside the landing
          view so wizard steps keep the regular chrome. */}
      {skyMode && (
        <div aria-hidden className="fixed inset-0 hidden dark:block">
          <CloudShader className="absolute inset-0" {...SKY_DARK} />
        </div>
      )}
      {skyMode && (
        <div aria-hidden className="fixed inset-0 dark:hidden">
          <CloudShader className="absolute inset-0" {...SKY_LIGHT} />
        </div>
      )}

      <Header
        overSky={skyMode}
        projects={projects}
        loadingProjects={loadingProjects}
        onOpenProject={(id) => void openProject(id)}
        onNewProject={startNew}
        onDeleteProject={(id) => setPendingDelete(projects.find((p) => p.id === id) ?? null)}
        deletingProjectId={deletingProjectId}
        progress={progress}
        view={view}
        onViewChange={changeView}
      />

      <main className="relative flex-1">
        {view === 'templates' ? (
          <div className="mx-auto w-full max-w-7xl px-4 py-6">
            {project && (
              <GlassSurface
                slot="panel"
                radius={14}
                className="mb-4 flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                glassClassName="border border-white/30 shadow-[0_10px_36px_rgb(0_0_0/0.14),inset_0_1px_0_rgb(255_255_255/0.4)]"
                fallbackClassName="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 shadow-sm"
              >
                <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
                  <LogoThumb src={project.logoDataUrl} name={project.name} size={24} />
                  <span className="min-w-0 truncate font-normal text-gray-900 dark:text-gray-50">
                    {project.name}
                  </span>
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => changeView('home')}
                >
                  Back to project
                </Button>
              </GlassSurface>
            )}
            <TemplatesSection
              fullPage
              onUseInProject={() => changeView('home')}
            />
          </div>
        ) : view === 'skills' ? (
          <SkillsLibrary />
        ) : project === null ? (
          <Landing
            analyzing={analyzing}
            onStart={handleStart}
            onAudiencePrefill={setPendingAudience}
            audiencePrefilled={pendingAudience !== null}
          />
        ) : (
          <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 lg:flex-row lg:gap-8">
            {/* Stepper: horizontal pills on mobile, sticky rail on lg+ */}
            <aside className="shrink-0 lg:sticky lg:top-24 lg:h-fit lg:w-64">
              <Stepper currentStep={currentStep} stepState={stepState} onSelect={handleSelectStep} />
            </aside>

            <section className="min-w-0 flex-1" aria-label="Wizard content">
              <div className="mx-auto max-w-5xl">
                {/* Project strip */}
                <GlassSurface
                  slot="panel"
                  radius={14}
                  className="mb-6 flex items-center gap-3 p-4"
                  glassClassName="border border-white/30 shadow-[0_10px_36px_rgb(0_0_0/0.14),inset_0_1px_0_rgb(255_255_255/0.4)]"
                  fallbackClassName="mb-6 flex items-center gap-3 rounded-lg border border-border bg-card p-4 shadow-sm"
                >
                  <LogoThumb
                    src={project.logoDataUrl}
                    name={project.name}
                    size={40}
                    className="rounded-lg"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-gray-900 dark:text-gray-50">
                        {project.name}
                      </p>
                      <StatusBadge status={detailStatusLabel(project)} />
                    </div>
                  </div>
                </GlassSurface>

                {loadingProject ? (
                  <GlassSurface
                    slot="panel"
                    radius={14}
                    className="flex items-center justify-center gap-2 p-12 text-sm text-muted-foreground"
                    glassClassName="border border-white/30"
                    fallbackClassName="flex items-center justify-center gap-2 rounded-lg border border-border bg-card p-12 text-sm text-muted-foreground shadow-sm"
                  >
                    <Loader2 className="size-4 animate-spin" />
                    Loading project…
                  </GlassSurface>
                ) : (
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={currentStep}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -8 }}
                      transition={{ duration: 0.2, ease: 'easeOut' }}
                    >
                      {renderStep()}
                    </motion.div>
                  </AnimatePresence>
                )}
              </div>
            </section>
          </div>
        )}
      </main>

      <Footer
        overSky={skyMode}
        onOpenWelcome={() => handleWelcomeChange(true)}
      />

      {/* Cloud wall that carries every Studio <-> Templates switch. */}
      {cloudReq && (
        <CloudTransition
          request={cloudReq}
          onCovered={handleCloudCovered}
          onCleared={handleCloudCleared}
        />
      )}

      <RefineChangelog result={refineResult} onDismiss={() => setRefineResult(null)} />

      {/* Confirm dialog behind the Projects menu's per-row delete
          affordance (repo convention: AlertDialog). The row's trash button
          only ASKS; this shell performs. */}
      <AlertDialog
        open={pendingDelete !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDelete(null)
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{pendingDelete?.name}"?</AlertDialogTitle>
            <AlertDialogDescription>
              The project and its analysis, research and design files are
              permanently removed. This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deletingProjectId !== null}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={deletingProjectId !== null}
              onClick={(e) => {
                // Radix closes the dialog on Action by default; hold it
                // open with a spinner until the request resolves.
                e.preventDefault()
                void confirmDeleteProject()
              }}
            >
              {deletingProjectId !== null && <Loader2 className="size-4 animate-spin" />}
              Delete project
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* First-visit product tour: announcement page + video guide page. */}
      <WelcomeGuide
        open={welcomeOpen}
        onOpenChange={handleWelcomeChange}
        onBrowseTemplates={() => changeView('templates')}
      />
    </div>
  )
}
