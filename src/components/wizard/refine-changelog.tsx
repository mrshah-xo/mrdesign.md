'use client'

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import type { RefineChange, RefineMode } from '@/lib/types'

interface RefineChangelogProps {
  /** The completed pass to show; null renders nothing. */
  result: { mode: RefineMode; changes: RefineChange[] } | null
  /** Called when the dialog is dismissed. */
  onDismiss: () => void
}

/**
 * Before / After / Why changelog of a refine pass (unslop / pro-ui).
 * Lives in the wizard shell (not DesignStep) so it survives the
 * DesignStep remount that follows a design replacement.
 */
export function RefineChangelog({ result, onDismiss }: RefineChangelogProps) {
  return (
    <Dialog open={result !== null} onOpenChange={(open) => (!open ? onDismiss() : undefined)}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {result?.mode === 'pro_ui' ? 'Pro UI pass - what changed' : 'Unslop pass - what changed'}
          </DialogTitle>
          <DialogDescription>
            Every fix makes one existing choice deliberate instead of generated. The audit is saved to DESIGN.md.
          </DialogDescription>
        </DialogHeader>
        {result && result.changes.length > 0 && (
          <div className="df-scroll max-h-[55vh] overflow-y-auto rounded-lg border border-border">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="sticky top-0 bg-muted/90 backdrop-blur">
                <tr>
                  <th className="px-3 py-2 font-medium text-muted-foreground">Area</th>
                  <th className="px-3 py-2 font-medium text-muted-foreground">Before</th>
                  <th className="px-3 py-2 font-medium text-muted-foreground">After</th>
                  <th className="px-3 py-2 font-medium text-muted-foreground">Why</th>
                </tr>
              </thead>
              <tbody>
                {result.changes.map((change, i) => (
                  <tr key={i} className="border-t border-border align-top">
                    <td className="px-3 py-2 font-medium text-gray-900 dark:text-gray-50">{change.area}</td>
                    <td className="px-3 py-2 text-muted-foreground">{change.before}</td>
                    <td className="px-3 py-2 text-gray-900 dark:text-gray-50">{change.after}</td>
                    <td className="px-3 py-2 text-muted-foreground">{change.why}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
