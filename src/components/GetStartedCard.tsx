import React, { useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { Check, ChevronRight, X } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { useGetStarted } from '@/hooks/useGetStarted'

const DISMISS_KEY = 'nl-get-started-dismissed'

/** First-run checklist on Home. Hides itself when everything is done or the user dismisses it. */
export const GetStartedCard: React.FC = () => {
  const navigate = useNavigate()
  const location = useLocation()
  const { data: items } = useGetStarted()
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem(DISMISS_KEY) === '1'
    } catch {
      return false
    }
  })

  if (!items || dismissed) return null
  const doneCount = items.filter((i) => i.done).length
  if (doneCount === items.length) return null

  const dismiss = () => {
    setDismissed(true)
    try {
      localStorage.setItem(DISMISS_KEY, '1')
    } catch {
      /* storage unavailable: card returns next visit */
    }
  }
  const pct = Math.round((doneCount / items.length) * 100)
  const next = items.find((i) => !i.done)

  return (
    <Card className="border-primary/20">
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold">Get started</h2>
            <p className="text-xs text-muted-foreground">{doneCount} of {items.length} done. Next: {next?.label.toLowerCase()}</p>
          </div>
          <button type="button" onClick={dismiss} aria-label="Hide checklist" className="rounded-full p-1 text-muted-foreground hover:bg-accent">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
          <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${pct}%` }} />
        </div>
        <ul className="divide-y divide-border">
          {items.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                disabled={item.done}
                onClick={() => navigate(item.path, { state: { returnTo: location.pathname } })}
                className="flex w-full items-center gap-3 py-2.5 text-left disabled:cursor-default"
              >
                <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border ${item.done ? 'border-primary bg-primary text-primary-foreground' : 'border-border'}`}>
                  {item.done && <Check className="h-3.5 w-3.5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`block text-sm font-medium ${item.done ? 'text-muted-foreground line-through' : ''}`}>{item.label}</span>
                  {!item.done && <span className="block text-xs text-muted-foreground">{item.hint}</span>}
                </span>
                {!item.done && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
              </button>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

export default GetStartedCard
