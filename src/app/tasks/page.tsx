import { db } from '@/lib/db/db'
import * as schema from '@/lib/db/schema'
import { desc } from 'drizzle-orm'
import { TaskManagerWrapper } from './TaskManagerWrapper'

export const dynamic = 'force-dynamic'

export default async function TasksPage() {
  const testRuns = await db.query.testRun.findMany({
    with: {
      test: {
        with: {
          suite: true,
        },
      },
    },
    orderBy: [desc(schema.testRun.createdAt)],
    limit: 100,
  })

  return (
    <div className="container mx-auto py-8">
      <h1 className="text-2xl font-bold mb-6">Task Management</h1>
      <TaskManagerWrapper testRuns={testRuns} />
    </div>
  )
}
