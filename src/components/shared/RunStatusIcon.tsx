import { CheckCircle, Loader2, XCircle, Pause, Ban } from 'lucide-react'

import type * as schema from '@/lib/db/schema'

/**
 * Renders a generic badge for a run status.
 */
export function RunStatusIcon({ status }: { status: schema.TRunStatus }) {
  switch (status) {
    case 'passed':
      return <CheckCircle className="w-4 h-4 text-green-500" />
    case 'failed':
      return <XCircle className="w-4 h-4 text-red-500" />
    case 'pending':
      return <Loader2 className="w-4 h-4 text-gray-500" />
    case 'running':
      return <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
    case 'paused':
      return <Pause className="w-4 h-4 text-yellow-500" />
    case 'cancelled':
      return <Ban className="w-4 h-4 text-gray-400" />
    default:
      return <XCircle className="w-4 h-4 text-gray-500" />
  }
}
