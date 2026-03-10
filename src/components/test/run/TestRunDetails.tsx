'use client'

import { CheckCircle, Monitor, ChevronLeft, ChevronRight, Play, Download } from 'lucide-react'
import { Fragment, useMemo, useState, useEffect, useCallback } from 'react'

import type { TTestRun } from '@/app/suite/[suiteId]/test/[testId]/run/[testRunId]/loader'
import { Polling } from '@/components/Polling'
import { PageHeader } from '@/components/shared/PageHeader'
import { RunStatusBadge } from '@/components/shared/RunStatusBadge'
import { RunStatusIcon } from '@/components/shared/RunStatusIcon'
import { SectionHeader } from '@/components/shared/SectionHeader'
import { formatDate } from '@/components/shared/utils'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import type { TRunStatus } from '@/lib/db/schema'
import { ScreenshotStream } from '@/lib/api/websocket'
import { Button } from '@/components/ui/button'

const PYTHON_SERVICE_URL = process.env.NEXT_PUBLIC_PYTHON_SERVICE_URL || 'ws://localhost:8080'

export function TestRunDetails({ run }: { run: TTestRun }) {
  const { test, error, status, publicShareUrl, liveUrl, testRunSteps, screenshots, browserUseId } = run
  
  // Real-time step status tracking
  const [stepStatuses, setStepStatuses] = useState<Record<number, TRunStatus>>({})
  const [currentStepIdx, setCurrentStepIdx] = useState<number>(0)

  const actions = useMemo(() => {
    const actions = [{ link: `/suite/${run.test.suiteId}/test/${run.test.id}`, label: 'View Test' }]

    if (publicShareUrl) {
      actions.push({ link: publicShareUrl, label: 'View Agent' })
    }

    return actions
  }, [run.test.suiteId, run.test.id, publicShareUrl])

  const back = useMemo(() => {
    if (run.suiteRunId) {
      return { href: `/suite/${run.test.suiteId}/run/${run.suiteRunId}`, label: 'Back to Suite Run' }
    }

    return { href: `/suite/${run.test.suiteId}/test/${run.test.id}`, label: 'Back to Test' }
  }, [run.suiteRunId, run.test.suiteId, run.test.id])

  // Handle real-time step status updates from WebSocket
  const handleStepStatus = useCallback((stepIdx: number, stepStatus: string) => {
    console.log(`[Step] Step ${stepIdx} status: ${stepStatus}`)
    setCurrentStepIdx(stepIdx)
    // Map step index to test run step
    if (stepIdx < testRunSteps.length) {
      setStepStatuses(prev => ({
        ...prev,
        [testRunSteps[stepIdx].id]: 'running' as TRunStatus
      }))
    }
  }, [testRunSteps])

  // Get step status with real-time updates
  const getStepStatus = useCallback((trs: { id: number; status: TRunStatus }, index: number) => {
    // Use real-time status if available
    if (stepStatuses[trs.id]) {
      return stepStatuses[trs.id]
    }
    // If current step is running, show running status
    if (status === 'running' && index === currentStepIdx) {
      return 'running'
    }
    return trs.status
  }, [stepStatuses, status, currentStepIdx])

  return (
    <Fragment>
      {/* Header */}

      <PageHeader title={test.label} subtitle={formatDate(test.createdAt)} back={back} actions={actions} />

      <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="col-span-1">
          <SectionHeader
            title="Steps"
            actions={[
              //
              <RunStatusBadge key="test-runs-status-badge" status={run.status} />,
            ]}
          />

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Status</TableHead>
                <TableHead>#</TableHead>
                <TableHead>Description</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {testRunSteps.map((trs, index) => (
                <TableRow key={trs.id}>
                  <TableCell>
                    <RunStatusIcon status={getStepStatus(trs, index)} />
                  </TableCell>
                  <TableCell>{trs.testStep.order}</TableCell>
                  <TableCell>{trs.testStep.description}</TableCell>
                </TableRow>
              ))}

              <TableRow>
                <TableCell>
                  <RunStatusIcon status={status} />
                </TableCell>
                <TableCell></TableCell>
                <TableCell className="max-w-[300px] break-words">{test.evaluation}</TableCell>
              </TableRow>
            </TableBody>
          </Table>

          <div className="mt-5">
            <SectionHeader
              title="Result"
              actions={[<RunStatusBadge key="test-runs-status-badge" status={run.status} />]}
            />

            {run.status === 'passed' && <p className="text-green-700">Test passed</p>}

            {error && <p className="text-red-700">{error}</p>}
          </div>
        </div>

        {/* Preview */}

        <div className="col-span-1 flex flex-col">
          <SectionHeader title="Live Preview" actions={[]} />

          <LivePreview 
            liveUrl={liveUrl} 
            status={status} 
            sharedUrl={publicShareUrl} 
            browserUseId={run.browserUseId}
            screenshots={screenshots}
            onStepStatus={handleStepStatus}
          />
        </div>
      </div>

      {/* Execution Report with Screenshots and Trace */}
      {(() => {
        const screenshotList = screenshots ? (() => {
          try { return JSON.parse(screenshots) as string[] }
          catch { return [] }
        })() : []
        return (screenshotList.length > 0 || browserUseId) && (
          <div className="mt-5">
            <SectionHeader 
              title="Execution Report" 
              actions={
                browserUseId && status !== 'running' && status !== 'pending' ? [
                  <Button 
                    key="download-trace" 
                    variant="outline" 
                    size="sm"
                    onClick={() => {
                      const url = `${PYTHON_SERVICE_URL.replace('ws://', 'http://')}/api/task/${browserUseId}/trace`
                      window.open(url, '_blank')
                    }}
                  >
                    <Download className="w-4 h-4 mr-1" />
                    Download Trace
                  </Button>
                ] : []
              }
            />
            {screenshotList.length > 0 && <ScreenshotGallery screenshots={screenshotList} />}
          </div>
        )
      })()}

      <Polling poll={status === 'running' || status === 'pending'} />
    </Fragment>
  )
}

export function LivePreview({
  liveUrl,
  status,
  sharedUrl,
  browserUseId,
  screenshots,
  onStepStatus,
}: {
  liveUrl: string | null | undefined
  status: TRunStatus
  sharedUrl: string | null | undefined
  browserUseId: string | null | undefined
  screenshots: string | null | undefined
  onStepStatus?: (stepIdx: number, stepStatus: string) => void
}) {
  const [currentScreenshot, setCurrentScreenshot] = useState<string | null>(null)
  const [isConnected, setIsConnected] = useState(false)

  // Parse screenshots from JSON string
  const savedScreenshots = useMemo(() => {
    if (!screenshots) return []
    try {
      return JSON.parse(screenshots) as string[]
    } catch {
      return []
    }
  }, [screenshots])

  // WebSocket connection for real-time screenshots
  useEffect(() => {
    if (status === 'running' && browserUseId) {
      const stream = new ScreenshotStream(
        browserUseId,
        (screenshot) => setCurrentScreenshot(screenshot),
        () => setIsConnected(true),
        () => setIsConnected(false),
        onStepStatus
      )
      
      stream.connect()
      
      return () => stream.disconnect()
    }
  }, [status, browserUseId, onStepStatus])

  // Use saved screenshots when test is finished
  useEffect(() => {
    if (status !== 'running' && status !== 'pending' && savedScreenshots.length > 0) {
      setCurrentScreenshot(savedScreenshots[savedScreenshots.length - 1])
    }
  }, [status, savedScreenshots])

  return (
    <div
      className="w-full flex flex-col items-center justify-center relative overflow-hidden border border-gray-300 rounded-xs bg-gray-50"
      style={{ aspectRatio: '1280/1050', minHeight: '400px' }}
    >
      {status === 'running' && liveUrl ? (
        <iframe src={liveUrl} className="w-full h-full border-0" title="Live test preview" allow="fullscreen" />
      ) : currentScreenshot ? (
        <img 
          src={`data:image/png;base64,${currentScreenshot}`} 
          alt="Browser screenshot" 
          className="w-full h-full object-contain"
        />
      ) : status === 'running' ? (
        <RunningPlaceholder isConnected={isConnected} />
      ) : status === 'pending' ? (
        <TestRunPlaceholder />
      ) : (
        <TestFinishedPlaceholder sharedUrl={sharedUrl} />
      )}
    </div>
  )
}

function RunningPlaceholder({ isConnected }: { isConnected: boolean }) {
  return (
    <Fragment>
      <Monitor className={`w-12 h-12 mb-4 ${isConnected ? 'text-green-500' : 'text-yellow-500 animate-pulse'}`} />
      <div className="text-center">
        <p className="font-medium mb-2 text-green-600">
          {isConnected ? 'Live Preview Connected' : 'Connecting to browser...'}
        </p>
        <p className="text-sm text-gray-600 mb-4">
          {isConnected 
            ? 'Receiving real-time screenshots from browser'
            : 'Please wait while the browser session starts'
          }
        </p>
        <div className="flex items-center justify-center gap-2 text-xs text-gray-500">
          <div className={`w-2 h-2 rounded-full animate-pulse ${isConnected ? 'bg-green-500' : 'bg-yellow-500'}`}></div>
          <span>{isConnected ? 'Streaming...' : 'Connecting...'}</span>
        </div>
      </div>
    </Fragment>
  )
}

function TestRunPlaceholder() {
  return (
    <Fragment>
      <Monitor className="w-12 h-12 mb-4 text-gray-300" />
      <div className="text-center">
        <p className="font-medium mb-2">Waiting for test to start</p>
        <p className="text-sm text-gray-500">Live preview will appear when the test begins</p>
      </div>
    </Fragment>
  )
}

function TestFinishedPlaceholder({ sharedUrl }: { sharedUrl: string | null | undefined }) {
  return (
    <Fragment>
      <CheckCircle className="w-12 h-12 mb-4 text-gray-300" />
      <div className="text-center">
        <p className="font-medium mb-2">Test completed</p>
        <p className="text-sm text-gray-500 mb-2">View the execution report below for screenshots</p>

        {sharedUrl && (
          <a href={sharedUrl} className="text-blue-500 hover:text-blue-700" target="_blank">
            View Agent Run
          </a>
        )}
      </div>
    </Fragment>
  )
}

function ScreenshotGallery({ screenshots }: { screenshots: string[] }) {
  const [currentIndex, setCurrentIndex] = useState(0)

  const goToPrevious = useCallback(() => {
    setCurrentIndex((prev) => (prev > 0 ? prev - 1 : prev))
  }, [])

  const goToNext = useCallback(() => {
    setCurrentIndex((prev) => (prev < screenshots.length - 1 ? prev + 1 : prev))
  }, [])

  if (screenshots.length === 0) {
    return <p className="text-gray-500 text-sm">No screenshots available</p>
  }

  return (
    <div className="space-y-4">
      {/* Main screenshot display */}
      <div className="relative border border-gray-300 rounded-lg overflow-hidden bg-gray-50">
        <img
          src={`data:image/png;base64,${screenshots[currentIndex]}`}
          alt={`Screenshot ${currentIndex + 1}`}
          className="w-full h-auto max-h-[600px] object-contain"
        />
        
        {/* Navigation overlay */}
        {screenshots.length > 1 && (
          <div className="absolute bottom-0 left-0 right-0 bg-black/50 text-white p-2 flex items-center justify-between">
            <Button
              variant="ghost"
              size="sm"
              onClick={goToPrevious}
              disabled={currentIndex === 0}
              className="text-white hover:text-white hover:bg-white/20"
            >
              <ChevronLeft className="w-4 h-4" />
              Previous
            </Button>
            
            <span className="text-sm">
              {currentIndex + 1} / {screenshots.length}
            </span>
            
            <Button
              variant="ghost"
              size="sm"
              onClick={goToNext}
              disabled={currentIndex === screenshots.length - 1}
              className="text-white hover:text-white hover:bg-white/20"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        )}
      </div>

      {/* Thumbnail strip */}
      {screenshots.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-2">
          {screenshots.map((screenshot, index) => (
            <button
              key={index}
              onClick={() => setCurrentIndex(index)}
              className={`flex-shrink-0 w-24 h-20 border-2 rounded overflow-hidden ${
                index === currentIndex ? 'border-blue-500' : 'border-gray-200 hover:border-gray-400'
              }`}
            >
              <img
                src={`data:image/png;base64,${screenshot}`}
                alt={`Thumbnail ${index + 1}`}
                className="w-full h-full object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
