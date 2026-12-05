import React, { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { format, formatDistanceToNow } from 'date-fns'
import { AlertTriangle, RefreshCw, Search } from 'lucide-react'
import { supabase } from '@/integrations/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'

interface Row {
  id: string
  source: string
  category: string
  problem: 'failed' | 'stuck' | 'rejected' | 'refunded' | 'expired'
  status: string
  user_id: string | null
  user_name: string | null
  amount: number | null
  currency: string | null
  reference: string | null
  reason: string | null
  created_at: string
  details: Record<string, unknown> | null
}

const CATEGORIES = ['all', 'deposit', 'withdrawal', 'transfer', 'swap', 'purchase', 'other'] as const
const PROBLEMS = ['all', 'failed', 'stuck', 'expired', 'rejected', 'refunded'] as const
const RANGES = [7, 30, 90, 365]

const problemStyle: Record<string, string> = {
  failed: 'bg-red-100 text-red-700 border-red-200',
  stuck: 'bg-amber-100 text-amber-800 border-amber-200',
  rejected: 'bg-slate-100 text-slate-700 border-slate-200',
  refunded: 'bg-blue-100 text-blue-700 border-blue-200',
  expired: 'bg-slate-100 text-slate-700 border-slate-200',
}

const money = (n: number | null, cur: string | null) =>
  n == null ? '—' : `${cur === 'NGN' ? '₦' : ''}${Number(n).toLocaleString()}${cur && cur !== 'NGN' ? ' ' + cur : ''}`

/** One list of every failed, stuck, rejected or refunded money movement, so the admin can see what went wrong. */
export const AdminProblemTransactions: React.FC = () => {
  const [days, setDays] = useState(30)
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>('all')
  const [problem, setProblem] = useState<(typeof PROBLEMS)[number]>('all')
  const [search, setSearch] = useState('')
  const [openId, setOpenId] = useState<string | null>(null)

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['admin-problem-transactions', days],
    queryFn: async () => {
      const { data, error } = await (supabase as any).rpc('admin_list_problem_transactions', {
        p_days: days,
        p_limit: 1000,
      })
      if (error) throw error
      return (data || []) as Row[]
    },
    staleTime: 30_000,
  })

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (data || []).filter(
      (r) =>
        (category === 'all' || r.category === category) &&
        (problem === 'all' || r.problem === problem) &&
        (!q ||
          [r.user_name, r.reference, r.reason, r.source, r.user_id].some((v) => v?.toLowerCase().includes(q))),
    )
  }, [data, category, problem, search])

  const counts = useMemo(() => {
    const c: Record<string, number> = { failed: 0, stuck: 0, expired: 0, rejected: 0, refunded: 0 }
    ;(data || []).forEach((r) => (c[r.problem] = (c[r.problem] || 0) + 1))
    return c
  }, [data])

  const chip = (active: boolean) =>
    `px-3 py-1 rounded-full text-xs border capitalize ${active ? 'bg-primary text-primary-foreground border-primary' : 'bg-background hover:bg-muted'}`

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600" /> Problem transactions
            </CardTitle>
            <CardDescription>
              Failed, stuck, expired, rejected and refunded deposits, withdrawals, transfers, swaps and purchases.
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            <RefreshCw className={`h-4 w-4 mr-1 ${isFetching ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {(['failed', 'stuck', 'expired', 'rejected', 'refunded'] as const).map((k) => (
            <button
              key={k}
              onClick={() => setProblem(problem === k ? 'all' : k)}
              className={`rounded-lg border p-3 text-left ${problem === k ? 'ring-2 ring-primary' : ''}`}
            >
              <div className="text-2xl font-semibold">{counts[k] || 0}</div>
              <div className="text-xs text-muted-foreground capitalize">{k}</div>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button key={c} className={chip(category === c)} onClick={() => setCategory(c)}>
              {c}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="h-4 w-4 absolute left-2.5 top-2.5 text-muted-foreground" />
            <Input
              className="pl-8"
              placeholder="Search name, reference or error"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex gap-1.5">
            {RANGES.map((d) => (
              <button key={d} className={chip(days === d)} onClick={() => setDays(d)}>
                {d}d
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <p className="text-sm text-muted-foreground py-6 text-center">Loading…</p>
        ) : error ? (
          <p className="text-sm text-red-600 py-6 text-center">
            Could not load: {(error as Error).message}. If this says the function does not exist, the database
            update for this screen has not been applied yet.
          </p>
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground py-6 text-center">Nothing here. No problems match.</p>
        ) : (
          <ul className="divide-y rounded-lg border">
            {rows.map((r) => {
              const key = `${r.source}:${r.id}`
              const open = openId === key
              return (
                <li key={key} className="p-3">
                  <button className="w-full text-left" onClick={() => setOpenId(open ? null : key)}>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Badge variant="outline" className={problemStyle[r.problem]}>
                          {r.problem}
                        </Badge>
                        <span className="text-sm font-medium capitalize">{r.category}</span>
                        <span className="text-xs text-muted-foreground">via {r.source.replace('_', ' ')}</span>
                      </div>
                      <span className="text-sm font-semibold whitespace-nowrap">{money(r.amount, r.currency)}</span>
                    </div>
                    <div className="mt-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                      <span className="truncate">{r.user_name || r.user_id || 'Unknown user'}</span>
                      <span title={format(new Date(r.created_at), 'PPpp')}>
                        {formatDistanceToNow(new Date(r.created_at), { addSuffix: true })}
                      </span>
                    </div>
                    {r.reason && <p className="mt-1 text-xs text-red-700 line-clamp-2">{r.reason}</p>}
                  </button>
                  {open && (
                    <dl className="mt-2 grid grid-cols-[auto,1fr] gap-x-3 gap-y-1 text-xs rounded bg-muted/50 p-2">
                      <dt className="text-muted-foreground">User ID</dt>
                      <dd className="break-all">{r.user_id || '—'}</dd>
                      <dt className="text-muted-foreground">Reference</dt>
                      <dd className="break-all">{r.reference || '—'}</dd>
                      <dt className="text-muted-foreground">Status</dt>
                      <dd>{r.status}</dd>
                      <dt className="text-muted-foreground">Time</dt>
                      <dd>{format(new Date(r.created_at), 'PPpp')}</dd>
                      <dt className="text-muted-foreground">Full error</dt>
                      <dd className="break-words">{r.reason || '—'}</dd>
                      {Object.entries(r.details || {})
                        .filter(([, v]) => v != null && v !== '')
                        .map(([k, v]) => (
                          <React.Fragment key={k}>
                            <dt className="text-muted-foreground">{k.replace('_', ' ')}</dt>
                            <dd className="break-all">{String(v)}</dd>
                          </React.Fragment>
                        ))}
                    </dl>
                  )}
                </li>
              )
            })}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">
          "Expired" Quidax naira deposits are unpaid after 24 hours. They remain eligible for provider confirmation and wallet credit if funds arrive later. Cash-outs are not affected. Showing up to 1,000 newest.
        </p>
      </CardContent>
    </Card>
  )
}
