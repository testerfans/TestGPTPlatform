'use server'

import { eq, inArray, and, or, sql } from 'drizzle-orm'
import { revalidatePath } from 'next/cache'

import { db } from '@/lib/db/db'
import * as schema from '@/lib/db/schema'

/**
 * Cancel a single test run
 */
export async function cancelTestRun(testRunId: number) {
  const testRun = await db.query.testRun.findFirst({
    where: eq(schema.testRun.id, testRunId),
  })

  if (!testRun) {
    throw new Error(`Test run not found: ${testRunId}`)
  }

  if (testRun.status !== 'pending' && testRun.status !== 'paused') {
    throw new Error(`Cannot cancel test run with status: ${testRun.status}`)
  }

  await db
    .update(schema.testRun)
    .set({
      status: 'cancelled',
      finishedAt: new Date(),
      error: 'Cancelled by user',
    })
    .where(eq(schema.testRun.id, testRunId))

  revalidatePath(`/suite/${testRun.testId}`)
  return { success: true, testRunId }
}

/**
 * Pause a single test run
 */
export async function pauseTestRun(testRunId: number) {
  const testRun = await db.query.testRun.findFirst({
    where: eq(schema.testRun.id, testRunId),
  })

  if (!testRun) {
    throw new Error(`Test run not found: ${testRunId}`)
  }

  if (testRun.status !== 'pending') {
    throw new Error(`Can only pause test runs in pending status. Current status: ${testRun.status}`)
  }

  await db
    .update(schema.testRun)
    .set({ status: 'paused' })
    .where(eq(schema.testRun.id, testRunId))

  revalidatePath(`/suite/${testRun.testId}`)
  return { success: true, testRunId }
}

/**
 * Resume a paused test run
 */
export async function resumeTestRun(testRunId: number) {
  const testRun = await db.query.testRun.findFirst({
    where: eq(schema.testRun.id, testRunId),
  })

  if (!testRun) {
    throw new Error(`Test run not found: ${testRunId}`)
  }

  if (testRun.status !== 'paused') {
    throw new Error(`Can only resume paused test runs. Current status: ${testRun.status}`)
  }

  await db
    .update(schema.testRun)
    .set({ status: 'pending' })
    .where(eq(schema.testRun.id, testRunId))

  revalidatePath(`/suite/${testRun.testId}`)
  return { success: true, testRunId }
}

/**
 * Cancel multiple test runs
 */
export async function batchCancelTestRuns(testRunIds: number[]) {
  const result = await db
    .update(schema.testRun)
    .set({
      status: 'cancelled',
      finishedAt: new Date(),
      error: 'Cancelled by user (batch operation)',
    })
    .where(
      and(
        inArray(schema.testRun.id, testRunIds),
        or(
          eq(schema.testRun.status, 'pending'),
          eq(schema.testRun.status, 'paused')
        )
      )
    )

  revalidatePath('/', 'layout')
  return { success: true, count: result.rowsAffected }
}

/**
 * Pause multiple test runs
 */
export async function batchPauseTestRuns(testRunIds: number[]) {
  const result = await db
    .update(schema.testRun)
    .set({ status: 'paused' })
    .where(
      and(
        inArray(schema.testRun.id, testRunIds),
        eq(schema.testRun.status, 'pending')
      )
    )

  revalidatePath('/', 'layout')
  return { success: true, count: result.rowsAffected }
}

/**
 * Resume multiple paused test runs
 */
export async function batchResumeTestRuns(testRunIds: number[]) {
  const result = await db
    .update(schema.testRun)
    .set({ status: 'pending' })
    .where(
      and(
        inArray(schema.testRun.id, testRunIds),
        eq(schema.testRun.status, 'paused')
      )
    )

  revalidatePath('/', 'layout')
  return { success: true, count: result.rowsAffected }
}

/**
 * Get test runs with filtering
 */
export async function getTestRuns(options: {
  status?: schema.RunStatus[]
  suiteId?: number
  testId?: number
  limit?: number
  offset?: number
}) {
  const conditions = []
  
  if (options.status && options.status.length > 0) {
    conditions.push(inArray(schema.testRun.status, options.status))
  }
  
  if (options.suiteId) {
    conditions.push(
      sql`test_id IN (SELECT id FROM test WHERE suite_id = ${options.suiteId})`
    )
  }
  
  if (options.testId) {
    conditions.push(eq(schema.testRun.testId, options.testId))
  }

  const testRuns = await db.query.testRun.findMany({
    where: conditions.length > 0 ? and(...conditions) : undefined,
    with: {
      test: {
        with: {
          suite: true,
        },
      },
    },
    orderBy: (testRun, { desc }) => [desc(testRun.createdAt)],
    limit: options.limit || 50,
    offset: options.offset || 0,
  })

  return testRuns
}

/**
 * Cancel all pending/paused test runs for a test
 */
export async function cancelAllTestRunsForTest(testId: number) {
  const result = await db
    .update(schema.testRun)
    .set({
      status: 'cancelled',
      finishedAt: new Date(),
      error: 'Cancelled by user',
    })
    .where(
      and(
        eq(schema.testRun.testId, testId),
        or(
          eq(schema.testRun.status, 'pending'),
          eq(schema.testRun.status, 'paused')
        )
      )
    )

  revalidatePath(`/suite`)
  return { success: true, count: result.rowsAffected }
}

/**
 * Cancel all pending/paused test runs for a suite run
 */
export async function cancelAllTestRunsForSuiteRun(suiteRunId: number) {
  const result = await db
    .update(schema.testRun)
    .set({
      status: 'cancelled',
      finishedAt: new Date(),
      error: 'Cancelled by user',
    })
    .where(
      and(
        eq(schema.testRun.suiteRunId, suiteRunId),
        or(
          eq(schema.testRun.status, 'pending'),
          eq(schema.testRun.status, 'paused')
        )
      )
    )

  revalidatePath(`/suite`)
  return { success: true, count: result.rowsAffected }
}
