'use client'

import { useCallback } from 'react'
import Link from 'next/link'

import { TaskManager } from '@/components/task/TaskManager'
import {
  pauseTestRun,
  resumeTestRun,
  cancelTestRun,
  batchPauseTestRuns,
  batchResumeTestRuns,
  batchCancelTestRuns,
} from '@/app/actions/taskActions'

interface TestRun {
  id: number
  status: import('@/lib/db/schema').RunStatus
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

interface TaskManagerWrapperProps {
  testRuns: TestRun[]
}

export function TaskManagerWrapper({ testRuns }: TaskManagerWrapperProps) {
  const handlePause = useCallback(async (testRunId: number) => {
    await pauseTestRun(testRunId)
  }, [])

  const handleResume = useCallback(async (testRunId: number) => {
    await resumeTestRun(testRunId)
  }, [])

  const handleCancel = useCallback(async (testRunId: number) => {
    await cancelTestRun(testRunId)
  }, [])

  const handleBatchPause = useCallback(async (testRunIds: number[]) => {
    await batchPauseTestRuns(testRunIds)
  }, [])

  const handleBatchResume = useCallback(async (testRunIds: number[]) => {
    await batchResumeTestRuns(testRunIds)
  }, [])

  const handleBatchCancel = useCallback(async (testRunIds: number[]) => {
    await batchCancelTestRuns(testRunIds)
  }, [])

  return (
    <div>
      <div className="mb-4 flex justify-between items-center">
        <p className="text-gray-600">
          Manage your test runs: pause, resume, or cancel pending and paused tasks.
        </p>
        <Link href="/" className="text-blue-600 hover:text-blue-800 text-sm">
          Back to Dashboard
        </Link>
      </div>
      <TaskManager
        testRuns={testRuns}
        onPause={handlePause}
        onResume={handleResume}
        onCancel={handleCancel}
        onBatchPause={handleBatchPause}
        onBatchResume={handleBatchResume}
        onBatchCancel={handleBatchCancel}
      />
    </div>
  )
}
