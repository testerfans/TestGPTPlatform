'use client'

import { PencilIcon, Play, Trash } from 'lucide-react'
import Link from 'next/link'
import { Fragment, useMemo, useState } from 'react'

import type { TTest } from '@/app/suite/[suiteId]/test/[testId]/loader'
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table'

import { Polling } from '../Polling'
import { PageHeader } from '../shared/PageHeader'
import { RunStatusIcon } from '../shared/RunStatusIcon'
import { SectionHeader } from '../shared/SectionHeader'
import { formatDate } from '../shared/utils'
import { Button } from '../ui/button'
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectTrigger, SelectValue } from '../ui/select'

export function TestDetails({
  test,
  runTest,
  deleteTest,
}: {
  test: TTest
  runTest: (formData: FormData) => Promise<void>
  deleteTest: (formData: FormData) => Promise<void>
}) {
  const poll = useMemo(() => test.runs.some((run) => run.status === 'pending'), [test.runs])
  const [_headless, _setHeadless] = useState<boolean>(true)

  const handleRunTest = useMemo(() => {
    const formData = new FormData()
    formData.append('headless', String(_headless))
    return runTest.bind(null, formData)
  }, [_headless, runTest])

  return (
    <Fragment>
      {/* Header */}
      <PageHeader
        title={test.label}
        subtitle={`Suite ID: ${test.suiteId} | Test ID: ${test.id}`}
        back={{ href: `/suite/${test.suiteId}`, label: 'Back to Suite' }}
        actions={[{ link: `/suite/${test.suiteId}/test/${test.id}/edit`, label: 'Edit' }]}
      />

      {/* Steps */}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div>
          <SectionHeader
            title="Steps"
            actions={[
              <Link href={`/suite/${test.suiteId}/test/${test.id}/edit`} key="edit-steps-link">
                <Button variant="outline" size="icon">
                  <PencilIcon className="w-4 h-4" />
                </Button>
              </Link>,

              <form action={deleteTest} key="delete-test-form">
                <Button variant="destructive" size="icon">
                  <Trash className="w-4 h-4" />
                </Button>
              </form>,
            ]}
          />

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>Description</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {test.steps.length === 0 && (
                <TableRow>
                  <TableCell colSpan={2} className="">
                    No steps found
                  </TableCell>
                </TableRow>
              )}

              {test.steps.map((step) => (
                <TableRow key={step.id}>
                  <TableCell className="font-medium flex items-center gap-2">{step.order}</TableCell>
                  <TableCell>{step.description}</TableCell>
                </TableRow>
              ))}
            </TableBody>

            {test.evaluation && (
              <TableFooter>
                <TableRow>
                  <TableCell>Eval</TableCell>
                  <TableCell>
                    <p className="break-words">{test.evaluation}</p>
                  </TableCell>
                </TableRow>
              </TableFooter>
            )}
          </Table>
        </div>

        {/* Runs */}

        <div>
          <SectionHeader
            title="Runs"
            actions={[
              <div key="run-test-controls" className="flex items-center gap-2">
                <Select value={_headless ? 'headless' : 'visible'} onValueChange={(v) => _setHeadless(v === 'headless')}>
                  <SelectTrigger className="w-[140px]">
                    <SelectValue placeholder="Browser Mode" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectLabel>Browser Mode</SelectLabel>
                      <SelectItem value="headless">Headless (Default)</SelectItem>
                      <SelectItem value="visible">Visible</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <form action={handleRunTest}>
                  <Button>
                    <Play className="w-4 h-4" />
                    Run Test
                  </Button>
                </form>
              </div>,
            ]}
          />

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Run</TableHead>
                <TableHead>Performed At</TableHead>
                <TableHead>{/* Actions */}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {test.runs.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4} className="">
                    No runs found
                  </TableCell>
                </TableRow>
              )}
              {test.runs.map((run) => (
                <TableRow key={run.id}>
                  <TableCell className="font-medium flex items-center gap-2">
                    <RunStatusIcon status={run.status} />
                    Run #{run.id}
                  </TableCell>
                  <TableCell suppressHydrationWarning>{formatDate(run.createdAt)}</TableCell>
                  <TableCell className="text-right">
                    <Link
                      href={`/suite/${test.suiteId}/test/${test.id}/run/${run.id}`}
                      className="text-sm text-gray-500"
                    >
                      View
                    </Link>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      <Polling poll={poll} />
    </Fragment>
  )
}
