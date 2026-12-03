import React from 'react'
import { useLocation, useNavigate } from 'react-router-dom'

const OPTIONS = [
  { label: 'Home', path: '/home' },
  { label: 'Community', path: '/feed' },
] as const

/** Segmented switch shown at the top of Home and Community so both have a clear place. */
export const HomeCommunitySwitch: React.FC = () => {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  return (
    <div role="tablist" aria-label="Home or Community" className="mx-auto flex w-full max-w-2xl gap-1 px-4 pb-2">
      <div className="flex w-full rounded-full bg-muted p-1">
        {OPTIONS.map((o) => {
          const active = pathname === o.path
          return (
            <button
              key={o.path}
              role="tab"
              aria-selected={active}
              type="button"
              onClick={() => !active && navigate(o.path, { replace: true })}
              className={`flex-1 rounded-full py-1.5 text-sm font-medium transition-colors ${
                active ? 'bg-background text-primary shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              {o.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}

export default HomeCommunitySwitch
