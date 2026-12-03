'use client'

import { useState } from 'react'
import { motion } from 'framer-motion'
import { Sparkles, ScanSearch, BookOpenCheck, GitCompareArrows, PackageCheck, Loader2, Wand2, CircleCheck, LayoutTemplate } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { LogoDropzone } from '@/components/steps/logo-dropzone'
import { DesignGenerating } from '@/components/wizard/design-generating'
import { BriefDialog } from '@/components/wizard/brief-dialog'
import { VenomButton } from '@/components/wizard/venom-button'
import { GlassSurface } from '@/components/ui/glass-surface'
import { ANALYSIS_MESSAGES } from '@/components/wizard/progress-messages'
import type { AudienceData } from '@/lib/types'
import { audiencePrefillFromBrief, type ParsedBrief } from '@/lib/brief'

const FEATURE_CHIPS = [
  { icon: ScanSearch, label: 'VLM logo analysis' },
  { icon: BookOpenCheck, label: 'Audience research you approve' },
  { icon: GitCompareArrows, label: 'Logo fit audit' },
  { icon: PackageCheck, label: 'DESIGN.md + tokens + assets' },
]

interface LandingProps {
  analyzing: boolean
  onStart: (file: File, name: string, description: string) => Promise<void>
  /** Audience fields parsed from an agent brief, held by the shell for step 3. */
  onAudiencePrefill: (audience: Partial<AudienceData>) => void
  audiencePrefilled: boolean
  /** Open the template library (it lives behind the nav bar now, not here). */
  onBrowseTemplates: () => void
}

export function Landing({ analyzing, onStart, onAudiencePrefill, audiencePrefilled, onBrowseTemplates }: LandingProps) {
  const [file, setFile] = useState<File | null>(null)
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [briefOpen, setBriefOpen] = useState(false)

  const canSubmit = !!file && name.trim().length > 0

  const handleSubmit = async () => {
    if (!file || !canSubmit) return
    setSubmitting(true)
    try {
      await onStart(file, name.trim(), description.trim())
      // Keep the form values so a failed analysis can be retried quickly.
    } finally {
      setSubmitting(false)
    }
  }

  const handleBriefApplied = (brief: ParsedBrief) => {
    if (brief.name) setName(brief.name)
    if (brief.description) setDescription(brief.description)
    const audience = audiencePrefillFromBrief(brief)
    if (audience) onAudiencePrefill(audience)
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:py-14">
      {/* Hero - open sky: the headline floats directly on the full-bleed
          cloud shader (background lives in WizardShell), while the upload
          form stays on an opaque card for readability. */}
      <section className="text-center">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="mx-auto flex max-w-2xl flex-col items-center gap-4"
        >
          {/* Identity font: Sacramento calligraphy. font-normal (the face only
              ships 400 - synthetic bold would break the monoline strokes) and
              normal tracking (script letterforms must stay connected). One
              size step larger than the old sans headline - script faces read
              lighter at the same size. White over the sky with a soft halo
              for contrast against bright clouds. */}
          <h1 className="font-identity text-balance text-4xl font-normal leading-[1.5] tracking-normal text-white [text-shadow:0_2px_14px_rgb(0_0_0/0.30)] sm:text-5xl lg:text-6xl">
            Design Without Compromise
          </h1>
          <p className="text-pretty text-base text-white/90 [text-shadow:0_1px_8px_rgb(0_0_0/0.25)] sm:text-lg">
            Upload a logo. Get a complete design system.
          </p>
        </motion.div>

        {/* Upload card / progress */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, delay: 0.05 }}
          className="mx-auto mt-8 max-w-xl"
        >
          {analyzing ? (
            <GlassSurface
              slot="panel"
              radius={18}
              className="text-left"
              glassClassName="border border-white/35 shadow-[0_18px_50px_rgb(0_0_0/0.24),inset_0_1px_0_rgb(255_255_255/0.5)]"
              fallbackClassName="rounded-lg border border-border bg-card shadow-sm"
            >
              <DesignGenerating messages={ANALYSIS_MESSAGES} subtext="Up to 40 seconds." />
            </GlassSurface>
          ) : (
            <GlassSurface
              slot="panel"
              radius={18}
              className="p-6 text-left"
              glassClassName="border border-white/35 shadow-[0_18px_50px_rgb(0_0_0/0.24),inset_0_1px_0_rgb(255_255_255/0.5)]"
              fallbackClassName="rounded-lg border border-border bg-card p-6 text-left shadow-sm"
            >
              <LogoDropzone file={file} onFile={setFile} />
              {/* Field rhythm: 20px between fields (single column, labels
                  above fields - the fastest scan path per NN/g). */}
              <div className="mt-5 space-y-5">
                <div className="space-y-1.5">
                  <Label htmlFor="project-name">Project name</Label>
                  <Input
                    id="project-name"
                    placeholder="e.g. PayFlow - payments for freelancers"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={80}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="project-desc">What is it?</Label>
                  <Textarea
                    id="project-desc"
                    placeholder="One or two sentences about the product or company…"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={2}
                    maxLength={280}
                  />
                </div>
                {/* Signature CTA - matte black pill inside the animated
                    warm-gradient aura (VenomButton). The one allowed
                    flourish, on the single primary action of this view. */}
                <VenomButton onClick={handleSubmit} disabled={!canSubmit || submitting}>
                  {submitting ? (
                    <>
                      <Loader2 className="size-4 animate-spin" />
                      Creating project…
                    </>
                  ) : (
                    <>
                      <Sparkles className="size-4" />
                      Start Designing
                    </>
                  )}
                </VenomButton>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setBriefOpen(true)}
                  className="w-full border-dashed"
                >
                  <Wand2 className="size-4" />
                  Use an agent brief
                </Button>
                {audiencePrefilled && (
                  <p className="flex items-center justify-center gap-1.5 text-xs font-medium text-ink-600 dark:text-ink-300">
                    <CircleCheck className="size-3.5" />
                    Agent brief applied
                  </p>
                )}
              </div>
            </GlassSurface>
          )}
        </motion.div>

        {/* Feature chips - frosted pills on the sky; the Glass preset
            upgrades them to real LiquidGlass lenses. */}
        <div className="mx-auto mt-6 flex max-w-3xl flex-wrap items-center justify-center gap-2">
          {FEATURE_CHIPS.map(({ icon: Icon, label }) => (
            <GlassSurface
              key={label}
              radius={999}
              bevelDepth={8}
              scale={18}
              aberration={1}
              tint={0.12}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white [text-shadow:0_1px_4px_rgb(0_0_0/0.30)]"
              glassClassName="border border-white/40 shadow-[inset_0_1px_0_rgb(255_255_255/0.55)]"
              fallbackClassName="rounded-full border border-white/25 bg-white/15 backdrop-blur-sm"
            >
              <Icon className="size-3.5" />
              {label}
            </GlassSurface>
          ))}
        </div>
      </section>

      {/* One quiet pointer to the template library - the library itself
          lives behind the nav bar, keeping the home page focused on
          the upload flow. */}
      <div className="mt-5 text-center">
        <button
          type="button"
          onClick={onBrowseTemplates}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-white/85 [text-shadow:0_1px_5px_rgb(0_0_0/0.28)] transition-colors duration-150 hover:text-white"
        >
          <LayoutTemplate className="size-4" />
          Or start from a proven system - browse the template library
        </button>
      </div>

      <BriefDialog
        open={briefOpen}
        onOpenChange={setBriefOpen}
        onApply={handleBriefApplied}
      />
    </div>
  )
}
