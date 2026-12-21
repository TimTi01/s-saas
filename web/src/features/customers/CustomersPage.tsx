import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { EmptyState } from '@/components/EmptyState'
import { PageHeader } from '@/components/PageHeader'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useRequiredTenant } from '@/hooks/useTenant'
import { formatDate } from '@/lib/format'
import { displayPhone, phoneKey } from '@/lib/phone'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'

type SortKey = 'name' | 'conversations' | 'firstContact' | 'lastContact'

interface Row {
  id: string
  name: string | null
  phone: string
  conversations: number
  firstContact: number
  lastContact: number
}

export function CustomersPage() {
  const { customers, conversations, messages } = useRequiredTenant()
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({
    key: 'lastContact',
    dir: 'desc',
  })

  const rows = useMemo<Row[]>(() => {
    const first = new Map<string, number>()
    const last = new Map<string, number>()
    const count = new Map<string, number>()
    const convCustomer = new Map(conversations.map((c) => [c.id, c.customerId]))
    for (const c of conversations) {
      count.set(c.customerId, (count.get(c.customerId) ?? 0) + 1)
      first.set(c.customerId, Math.min(first.get(c.customerId) ?? Infinity, c.createdAt))
      last.set(c.customerId, Math.max(last.get(c.customerId) ?? 0, c.lastMessageAt))
    }
    for (const m of messages) {
      const cid = convCustomer.get(m.conversationId)
      if (!cid) continue
      first.set(cid, Math.min(first.get(cid) ?? Infinity, m.createdAt))
      last.set(cid, Math.max(last.get(cid) ?? 0, m.createdAt))
    }
    return customers.map((c) => ({
      id: c.id,
      name: c.name,
      phone: c.phone,
      conversations: count.get(c.id) ?? 0,
      firstContact: first.get(c.id) ?? c.createdAt,
      lastContact: last.get(c.id) ?? c.createdAt,
    }))
  }, [customers, conversations, messages])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    const qDigits = phoneKey(q)
    const filtered = rows.filter(
      (r) =>
        !q ||
        (r.name ?? '').toLowerCase().includes(q) ||
        (qDigits.length > 0 && phoneKey(r.phone).includes(qDigits)),
    )
    const dir = sort.dir === 'asc' ? 1 : -1
    return filtered.sort((a, b) => {
      if (sort.key === 'name') {
        return dir * (a.name ?? '').localeCompare(b.name ?? '')
      }
      return dir * (a[sort.key] - b[sort.key])
    })
  }, [rows, query, sort])

  function toggleSort(key: SortKey) {
    setSort((s) =>
      s.key === key
        ? { key, dir: s.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: key === 'name' ? 'asc' : 'desc' },
    )
  }

  function SortHead({ k, label, className }: { k: SortKey; label: string; className?: string }) {
    const active = sort.key === k
    const Icon = !active ? ArrowUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown
    return (
      <TableHead className={className} aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
        <button
          type="button"
          onClick={() => toggleSort(k)}
          className={cn(
            'inline-flex items-center gap-1 hover:text-foreground',
            active && 'text-foreground',
          )}
        >
          {t(label)}
          <Icon className="size-3.5" />
        </button>
      </TableHead>
    )
  }

  return (
    <div className="space-y-5">
      <PageHeader title="Customers" description={t('{n} in your database', { n: customers.length })} />

      <div className="relative sm:max-w-sm">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          className="pl-8"
          placeholder={t('Search by name or phone')}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          aria-label={t('Search customers')}
        />
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title={customers.length === 0 ? t('No customers yet') : t('No customers found')}
          description={
            customers.length === 0
              ? t('Customers appear here when you create a conversation or a lead.')
              : t('Try a different name or phone number.')
          }
        />
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <SortHead k="name" label="Name" />
                <TableHead className="hidden sm:table-cell">{t('Phone number')}</TableHead>
                <SortHead k="conversations" label="Conversations" className="hidden md:table-cell" />
                <SortHead k="firstContact" label="First contact" className="hidden lg:table-cell" />
                <SortHead k="lastContact" label="Last contact" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {visible.map((r) => (
                <TableRow key={r.id} className="cursor-pointer" onClick={() => navigate(`/customers/${r.id}`)}>
                  <TableCell>
                    <Link
                      to={`/customers/${r.id}`}
                      onClick={(e) => e.stopPropagation()}
                      className="font-medium hover:underline"
                    >
                      {r.name ?? t('Unknown customer')}
                    </Link>
                    <span className="block text-xs text-muted-foreground sm:hidden">{displayPhone(r.phone)}</span>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground sm:table-cell">{displayPhone(r.phone)}</TableCell>
                  <TableCell className="hidden md:table-cell">{r.conversations}</TableCell>
                  <TableCell className="hidden text-muted-foreground lg:table-cell">{formatDate(r.firstContact)}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(r.lastContact)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  )
}
