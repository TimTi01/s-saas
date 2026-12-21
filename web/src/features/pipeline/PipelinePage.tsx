import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { Plus } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { STAGES } from '@/data/constants'
import type { StageId } from '@/data/types'
import { useRequiredTenant } from '@/hooks/useTenant'
import { run } from '@/lib/errors'
import { moveLead } from '@/services/leads.service'
import { KanbanColumn } from './KanbanColumn'
import { LeadCard, LeadCardView } from './LeadCard'
import { LeadDetailsSheet } from './LeadDetailsSheet'
import { NewLeadDialog } from './NewLeadDialog'
import { t } from '@/i18n'

export function PipelinePage() {
  const { leads, customers } = useRequiredTenant()
  const [params, setParams] = useSearchParams()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [showLost, setShowLost] = useState(false)
  const [activeId, setActiveId] = useState<string | null>(null)
  const justDragged = useRef(false)

  const selectedLeadId = params.get('lead')

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  )

  const customerById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers])
  const active = leads.filter((l) => !l.lost)
  const lost = leads.filter((l) => l.lost)
  const activeLead = leads.find((l) => l.id === activeId)

  const byStage = useMemo(() => {
    const map = new Map<StageId, typeof leads>(STAGES.map((s) => [s.id, []]))
    for (const l of active) map.get(l.stage)?.push(l)
    for (const list of map.values()) list.sort((a, b) => b.createdAt - a.createdAt)
    return map
  }, [leads])

  function openLead(id: string) {
    if (justDragged.current) return
    setParams({ lead: id })
  }

  function closeLead() {
    setParams({})
  }

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id))
    justDragged.current = true
  }

  function onDragEnd(e: DragEndEvent) {
    setActiveId(null)
    // Swallow the click that follows a drag so the card does not open.
    window.setTimeout(() => {
      justDragged.current = false
    }, 0)
    const stage = e.over?.id
    if (stage && STAGES.some((s) => s.id === stage)) {
      run(moveLead(String(e.active.id), stage as StageId))
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sales Pipeline"
        description={`${t('{n} active', { n: active.length })}. ${t('Drag a card to another column to change its stage.')}`}
        actions={
          <Button onClick={() => setDialogOpen(true)}>
            <Plus data-icon="inline-start" />
            {t('New lead')}
          </Button>
        }
      />

      <DndContext
        sensors={sensors}
        onDragStart={onDragStart}
        onDragEnd={onDragEnd}
        onDragCancel={() => {
          setActiveId(null)
          justDragged.current = false
        }}
      >
        <div className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-3 sm:mx-0 sm:px-0">
          {STAGES.map((stage) => (
            <KanbanColumn
              key={stage.id}
              stage={stage}
              leads={byStage.get(stage.id) ?? []}
              customers={customerById}
              onOpen={openLead}
            />
          ))}
        </div>
        <DragOverlay dropAnimation={null}>
          {activeLead && (
            <LeadCardView
              lead={activeLead}
              customer={customerById.get(activeLead.customerId)}
              className="rotate-1 shadow-lg"
            />
          )}
        </DragOverlay>
      </DndContext>

      <div className="flex items-center gap-2">
        <Switch id="show-lost" checked={showLost} onCheckedChange={setShowLost} />
        <Label htmlFor="show-lost">{t('Show lost leads')} ({lost.length})</Label>
      </div>

      {showLost && (
        <section aria-label={t('Lost leads')} className="space-y-2">
          {lost.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('No lost leads.')}</p>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              {lost.map((lead) => (
                <LeadCard
                  key={lead.id}
                  lead={lead}
                  customer={customerById.get(lead.customerId)}
                  onOpen={openLead}
                  draggable={false}
                />
              ))}
            </div>
          )}
        </section>
      )}

      <LeadDetailsSheet leadId={selectedLeadId} onClose={closeLead} />
      <NewLeadDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onCreated={(id) => setParams({ lead: id })}
      />
    </div>
  )
}
