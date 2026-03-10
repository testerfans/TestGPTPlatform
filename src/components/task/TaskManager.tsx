'use client'

import { useState, useMemo, useCallback } from 'react'
import { Play, Pause, X, Filter, Search } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '@/components/ui/select'
import { RunStatusBadge } from '@/components/shared/RunStatusBadge'
import { formatDate } from '@/components/shared/utils'
import type { RunStatus } from '@/lib/db/schema'

interface TestRun {
  id: number
  status: RunStatus
  createdAt: Date | null
  testId: number
  test: {
    id: number
    label: string
    suiteId: number
    suite: {
      id: number
      name: string
    }
  }
}

interface TaskManagerProps {
  testRuns: TestRun[]
  onPause: (testRunId: number) => Promise<void>
  onResume: (testRunId: number) => Promise<void>
  onCancel: (testRunId: number) => Promise<void>
  onBatchPause: (testRunIds: number[]) => Promise<void>
  onBatchResume: (testRunIds: number[]) => Promise<void>
  onBatchCancel: (testRunIds: number[]) => Promise<void>
}

type StatusFilter = 'all' | 'pending' | 'running' | 'paused' | 'passed' | 'failed' | 'cancelled'

export function TaskManager({
  testRuns,
  onPause,
  onResume,
  onCancel,
  onBatchPause,
  onBatchResume,
  onBatchCancel,
}: TaskManagerProps) {
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [searchPattern, setSearchPattern] = useState('')
  const [isLoading, setIsLoading] = useState(false)

  const filteredRuns = useMemo(() => {
    let filtered = testRuns

    if (statusFilter !== 'all') {
      filtered = filtered.filter((run) => run.status === statusFilter)
    }

    if (searchPattern) {
      try {
        const regex = new RegExp(searchPattern, 'i')
        filtered = filtered.filter(
          (run) =>
            regex.test(run.test.label) ||
            regex.test(run.test.suite.name) ||
            regex.test(String(run.id))
        )
      } catch {
        // Invalid regex
      }
    }

    return filtered
  }, [testRuns, statusFilter, searchPattern])

  const manageableRuns = useMemo(
    () => filteredRuns.filter((run) => run.status === 'pending' || run.status === 'paused'),
    [filteredRuns]
  )

  const toggleSelect = useCallback((id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }, [])

  const selectAll = useCallback(() => {
    setSelectedIds(new Set(manageableRuns.map((run) => run.id)))
  }, [manageableRuns])

  const deselectAll = useCallback(() => {
    setSelectedIds(new Set())
  }, [])

  const handleBatchAction = useCallback(
    async (action: 'pause' | 'resume' | 'cancel') => {
      if (selectedIds.size === 0) return

      setIsLoading(true)
      try {
        const ids = Array.from(selectedIds)
        switch (action) {
          case 'pause':
            await onBatchPause(ids)
            break
          case 'resume':
            await onBatchResume(ids)
            break
          case 'cancel':
            await onBatchCancel(ids)
            break
        }
        setSelectedIds(new Set())
      } catch (error) {
        console.error('Batch action failed:', error)
      } finally {
        setIsLoading(false)
      }
    },
    [selectedIds, onBatchPause, onBatchResume, onBatchCancel]
  )

  const handleSingleAction = useCallback(
    async (action: 'pause' | 'resume' | 'cancel', testRunId: number) => {
      setIsLoading(true)
      try {
        switch (action) {
          case 'pause':
            await onPause(testRunId)
            break
          case 'resume':
            await onResume(testRunId)
            break
          case 'cancel':
            await onCancel(testRunId)
            break
        }
      } catch (error) {
        console.error('Action failed:', error)
      } finally {
        setIsLoading(false)
      }
    },
    [onPause, onResume, onCancel]
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-2">
          <Filter className="w-4 h-4 text-gray-500" />
          <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as StatusFilter)}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Status</SelectLabel>
                <SelectItem value="all">All</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="running">Running</SelectItem>
                <SelectItem value="paused">Paused</SelectItem>
                <SelectItem value="passed">Passed</SelectItem>
                <SelectItem value="failed">Failed</SelectItem>
                <SelectItem value="cancelled">Cancelled</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>

        <div className="flex items-center gap-2 flex-1 max-w-md">
          <Search className="w-4 h-4 text-gray-500" />
          <Input
            placeholder="Search by regex (test name, suite name, ID)"
            value={searchPattern}
            onChange={(e) => setSearchPattern(e.target.value)}
            className="flex-1"
          />
        </div>

        <div className="text-sm text-gray-500">
          {filteredRuns.length} of {testRuns.length} runs shown
        </div>
      </div>

      {selectedIds.size > 0 && (
        <div className="flex items-center gap-2 p-2 bg-gray-100 rounded-lg">
          <span className="text-sm font-medium">{selectedIds.size} selected</span>
          <Button variant="outline" size="sm" onClick={() => handleBatchAction('pause')} disabled={isLoading}>
            <Pause className="w-4 h-4 mr-1" />
            Pause All
          </Button>
          <Button variant="outline" size="sm" onClick={() => handleBatchAction('resume')} disabled={isLoading}>
            <Play className="w-4 h-4 mr-1" />
            Resume All
          </Button>
          <Button variant="destructive" size="sm" onClick={() => handleBatchAction('cancel')} disabled={isLoading}>
            <X className="w-4 h-4 mr-1" />
            Cancel All
          </Button>
          <Button variant="ghost" size="sm" onClick={deselectAll}>
            Deselect
          </Button>
        </div>
      )}

      <div className="border rounded-lg">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12">
                <input
                  type="checkbox"
                  checked={selectedIds.size === manageableRuns.length && manageableRuns.length > 0}
                  onChange={(e) => (e.target.checked ? selectAll() : deselectAll())}
                  className="rounded"
                />
              </TableHead>
              <TableHead>ID</TableHead>
              <TableHead>Test</TableHead>
              <TableHead>Suite</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Created</TableHead>
              <TableHead>Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredRuns.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center text-gray-500 py-8">
                  No test runs found
                </TableCell>
              </TableRow>
            ) : (
              filteredRuns.map((run) => (
                <TableRow key={run.id}>
                  <TableCell>
                    {(run.status === 'pending' || run.status === 'paused') && (
                      <input
                        type="checkbox"
                        checked={selectedIds.has(run.id)}
                        onChange={() => toggleSelect(run.id)}
                        className="rounded"
                      />
                    )}
                  </TableCell>
                  <TableCell className="font-medium">#{run.id}</TableCell>
                  <TableCell>{run.test.label}</TableCell>
                  <TableCell>{run.test.suite.name}</TableCell>
                  <TableCell>
                    <RunStatusBadge status={run.status} />
                  </TableCell>
                  <TableCell suppressHydrationWarning>{run.createdAt ? formatDate(run.createdAt) : '-'}</TableCell>
                  <TableCell>
                    <div className="flex items-center gap-1">
                      {run.status === 'pending' && (
                        <>
                          <Button variant="ghost" size="sm" onClick={() => handleSingleAction('pause', run.id)} disabled={isLoading} title="Pause">
                            <Pause className="w-4 h-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleSingleAction('cancel', run.id)} disabled={isLoading} title="Cancel">
                            <X className="w-4 h-4" />
                          </Button>
                        </>
                      )}
                      {run.status === 'paused' && (
                        <>
                          <Button variant="ghost" size="sm" onClick={() => handleSingleAction('resume', run.id)} disabled={isLoading} title="Resume">
                            <Play className="w-4 h-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => handleSingleAction('cancel', run.id)} disabled={isLoading} title="Cancel">
                            <X className="w-4 h-4" />
                          </Button>
                        </>
                      )}
                      {(run.status === 'running' || run.status === 'passed' || run.status === 'failed' || run.status === 'cancelled') && (
                        <span className="text-xs text-gray-400">-</span>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
