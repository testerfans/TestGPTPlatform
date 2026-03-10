/**
 * WebSocket client for real-time screenshot streaming from browser-use service.
 */

const PYTHON_SERVICE_URL = process.env.NEXT_PUBLIC_PYTHON_SERVICE_URL || 'ws://localhost:8080'

export type ScreenshotCallback = (screenshot: string) => void
export type StepStatusCallback = (stepIdx: number, status: string) => void

export class ScreenshotStream {
  private ws: WebSocket | null = null
  private taskId: string
  private onScreenshot: ScreenshotCallback
  private onStepStatus?: StepStatusCallback
  private onConnect?: () => void
  private onDisconnect?: () => void
  private reconnectAttempts: number = 0
  private maxReconnectAttempts: number = 5
  private reconnectDelay: number = 1000
  private shouldReconnect: boolean = true

  constructor(
    taskId: string,
    onScreenshot: ScreenshotCallback,
    onConnect?: () => void,
    onDisconnect?: () => void,
    onStepStatus?: StepStatusCallback
  ) {
    this.taskId = taskId
    this.onScreenshot = onScreenshot
    this.onConnect = onConnect
    this.onDisconnect = onDisconnect
    this.onStepStatus = onStepStatus
  }

  connect(): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      return
    }

    const wsUrl = `${PYTHON_SERVICE_URL}/api/ws/${this.taskId}`
    
    try {
      this.ws = new WebSocket(wsUrl)

      this.ws.onopen = () => {
        console.log(`[WebSocket] Connected to task ${this.taskId}`)
        this.reconnectAttempts = 0
        this.onConnect?.()
      }

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data)
          if (data.type === 'screenshot' && data.data) {
            this.onScreenshot(data.data)
          } else if (data.type === 'step_status' && this.onStepStatus) {
            this.onStepStatus(data.step_idx, data.status)
          }
        } catch (e) {
          // Handle non-JSON messages (like pong)
          if (event.data === 'pong') {
            // Keep-alive response
          }
        }
      }

      this.ws.onclose = () => {
        console.log(`[WebSocket] Disconnected from task ${this.taskId}`)
        this.onDisconnect?.()
        
        // Attempt to reconnect if we should
        if (this.shouldReconnect && this.reconnectAttempts < this.maxReconnectAttempts) {
          this.reconnectAttempts++
          console.log(`[WebSocket] Reconnecting in ${this.reconnectDelay}ms (attempt ${this.reconnectAttempts})`)
          setTimeout(() => this.connect(), this.reconnectDelay)
        }
      }

      this.ws.onerror = (error) => {
        console.error(`[WebSocket] Error:`, error)
      }
    } catch (error) {
      console.error(`[WebSocket] Failed to connect:`, error)
    }
  }

  disconnect(): void {
    this.shouldReconnect = false
    if (this.ws) {
      this.ws.close()
      this.ws = null
    }
  }

  sendPing(): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send('ping')
    }
  }

  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN
  }
}

/**
 * Hook to manage WebSocket connection for screenshot streaming.
 */
export function createScreenshotStream(
  taskId: string,
  onScreenshot: ScreenshotCallback,
  onConnect?: () => void,
  onDisconnect?: () => void,
  onStepStatus?: StepStatusCallback
): ScreenshotStream {
  return new ScreenshotStream(taskId, onScreenshot, onConnect, onDisconnect, onStepStatus)
}
