import { Loader2 } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/PageHeader'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { formatListDate } from '@/lib/format'
import { useApi } from './useApi'

export interface CompanySummary {
  id: string
  name: string
  isService: boolean
  users: number
  customers: number
  conversations: number
  needsManager: number
  messages: number
  aiMessages: number
  lastMessageAt: number | null
  whatsappConnected: boolean
  tokens30d: number
}

export const formatTokens = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(2)}M` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n)

export function AdminCompaniesPage() {
  const { data, error, loading } = useApi<CompanySummary[]>('/admin/companies')

  return (
    <div className="space-y-6">
      <PageHeader
        title="Clients"
        description="Every company that uses the service. Open one to read its chats and edit what the AI knows about it."
      />
      {loading && !data && <Loader2 className="size-5 animate-spin text-muted-foreground" aria-label="Loading" />}
      {error && <p className="text-sm text-destructive">{error}</p>}
      {data && (
        <Card>
          <CardContent className="overflow-x-auto p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Company</TableHead>
                  <TableHead className="text-right">Users</TableHead>
                  <TableHead className="text-right">Customers</TableHead>
                  <TableHead className="text-right">Chats</TableHead>
                  <TableHead className="text-right">Messages (AI)</TableHead>
                  <TableHead className="text-right">Tokens, 30 d</TableHead>
                  <TableHead>WhatsApp</TableHead>
                  <TableHead>Last activity</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.map((c) => (
                  <TableRow key={c.id}>
                    <TableCell className="font-medium">
                      <Link to={`/admin/companies/${c.id}`} className="hover:underline">
                        {c.name}
                      </Link>
                      {c.isService && (
                        <Badge variant="secondary" className="ml-2">
                          service account
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">{c.users}</TableCell>
                    <TableCell className="text-right">{c.customers}</TableCell>
                    <TableCell className="text-right">
                      {c.conversations}
                      {c.needsManager > 0 && (
                        <Badge variant="destructive" className="ml-2">
                          {c.needsManager} need a manager
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-right">
                      {c.messages} ({c.aiMessages})
                    </TableCell>
                    <TableCell className="text-right">{formatTokens(c.tokens30d)}</TableCell>
                    <TableCell>
                      <Badge variant={c.whatsappConnected ? 'default' : 'secondary'}>
                        {c.whatsappConnected ? 'linked' : 'not linked'}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {c.lastMessageAt ? formatListDate(c.lastMessageAt) : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
