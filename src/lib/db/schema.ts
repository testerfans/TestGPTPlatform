import { relations } from 'drizzle-orm/relations'
import { integer, sqliteTable, text, unique } from 'drizzle-orm/sqlite-core'

// Use text for enum-like columns in SQLite
export type CronCadence = 'hourly' | 'daily'
export type RunStatus = 'pending' | 'running' | 'passed' | 'failed' | 'paused' | 'cancelled'

export const suite = sqliteTable('suite', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),

  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),

  /**
   * The cadence of the cron job. If not set, the suite will not be run by cron.
   */
  cronCadence: text('cron_cadence').$type<CronCadence>(),

  /**
   * The last time the cron job was run.
   */
  lastCronRunAt: integer('last_cron_run_at', { mode: 'timestamp' }),

  /**
   * The email address to send notifications to. If not set, no notifications will be sent.
   */
  notificationsEmailAddress: text('notifications_email_address'),
})

export const suiteRelations = relations(suite, ({ many }) => ({
  tests: many(test),
  runs: many(suiteRun),
}))

/**
 * A table containing information about all test runs.
 */
export const test = sqliteTable('test', {
  id: integer('id').primaryKey({ autoIncrement: true }),

  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),

  label: text('label').notNull(),
  evaluation: text('evaluation').notNull(),

  /**
   * The ID of the suite this test belongs to.
   */
  suiteId: integer('suite_id')
    .references(() => suite.id, { onDelete: 'cascade' })
    .notNull(),
})

export const testRelations = relations(test, ({ one, many }) => ({
  suite: one(suite, {
    fields: [test.suiteId],
    references: [suite.id],
  }),
  steps: many(testStep),
  runs: many(testRun),
}))

export const testStep = sqliteTable('test_step', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),

  testId: integer('test_id')
    .references(() => test.id, { onDelete: 'cascade' })
    .notNull(),

  /**
   * The order of the step in the test.
   */
  order: integer('order').notNull(),

  /**
   * The description of the step.
   */
  description: text('description').notNull(),
})

export const testStepRelations = relations(testStep, ({ one }) => ({
  test: one(test, {
    fields: [testStep.testId],
    references: [test.id],
  }),
}))

// Runs

export const suiteRun = sqliteTable('suite_run', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),

  /**
   * The time the run started.
   */
  startedAt: integer('started_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),

  /**
   * The time the run finished.
   */
  finishedAt: integer('finished_at', { mode: 'timestamp' }),

  suiteId: integer('suite_id')
    .references(() => suite.id, { onDelete: 'cascade' })
    .notNull(),

  status: text('status').$type<RunStatus>().notNull(),
})

export const suiteRunRelations = relations(suiteRun, ({ one, many }) => ({
  suite: one(suite, {
    fields: [suiteRun.suiteId],
    references: [suite.id],
  }),
  testRuns: many(testRun),
}))

export const testRun = sqliteTable('test_run', {
  id: integer('id').primaryKey({ autoIncrement: true }),

  createdAt: integer('created_at', { mode: 'timestamp' }).notNull().$defaultFn(() => new Date()),

  /**
   * The time the run started.
   */
  startedAt: integer('started_at', { mode: 'timestamp' }).$defaultFn(() => new Date()),

  /**
   * The time the run finished.
   */
  finishedAt: integer('finished_at', { mode: 'timestamp' }),

  /**
   * The ID of the test this run belongs to.
   */
  testId: integer('test_id')
    .references(() => test.id, { onDelete: 'cascade' })
    .notNull(),

  /**
   * The ID of the suite run this test run belongs to.
   */
  suiteRunId: integer('suite_run_id').references(() => suiteRun.id, { onDelete: 'cascade' }),
  status: text('status').$type<RunStatus>().notNull(),

  error: text('error'),

  /**
   * The ID of the executing instance.
   */
  browserUseId: text('browser_use_id'),

  /**
   * The URL of the live recording.
   */
  liveUrl: text('live_url'),

  /**
   * The URL of the public share.
   */
  publicShareUrl: text('public_share_url'),

  /**
   * Whether to run in headless mode (true) or with visible browser (false).
   */
  headless: integer('headless', { mode: 'boolean' }).notNull().default(true),

  /**
   * JSON array of base64 encoded screenshots captured during execution.
   */
  screenshots: text('screenshots'),
})

export const testRunRelations = relations(testRun, ({ one, many }) => ({
  test: one(test, {
    fields: [testRun.testId],
    references: [test.id],
  }),

  suiteRun: one(suiteRun, {
    fields: [testRun.suiteRunId],
    references: [suiteRun.id],
  }),

  testRunSteps: many(testRunStep),
}))

export const testRunStep = sqliteTable(
  'test_run_step',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),

    testRunId: integer('test_run_id')
      .references(() => testRun.id, { onDelete: 'cascade' })
      .notNull(),

    stepId: integer('step_id')
      .references(() => testStep.id, { onDelete: 'cascade' })
      .notNull(),

    status: text('status').$type<RunStatus>().notNull(),
  },
  (table) => {
    return [unique('test_run_step_unique').on(table.testRunId, table.stepId)]
  },
)

export const testRunStepRelations = relations(testRunStep, ({ one }) => ({
  testRun: one(testRun, {
    fields: [testRunStep.testRunId],
    references: [testRun.id],
  }),
  testStep: one(testStep, {
    fields: [testRunStep.stepId],
    references: [testStep.id],
  }),
}))

// Export TRunStatus for backward compatibility
export type TRunStatus = RunStatus
