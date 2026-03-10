"""
FastAPI service for browser-use local execution.
"""
import asyncio
import os
import json
from contextlib import asynccontextmanager
from typing import Dict, Set

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, BackgroundTasks, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse

from models import (
    RunTaskRequest,
    TaskCreatedResponse,
    TaskResponse,
    TaskStatusResponse,
    HealthResponse,
)
from browser_agent import task_manager

# Load environment variables
load_dotenv()

# WebSocket connection manager for real-time screenshot streaming
class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, Set[WebSocket]] = {}

    async def connect(self, websocket: WebSocket, task_id: str):
        await websocket.accept()
        if task_id not in self.active_connections:
            self.active_connections[task_id] = set()
        self.active_connections[task_id].add(websocket)

    def disconnect(self, websocket: WebSocket, task_id: str):
        if task_id in self.active_connections:
            self.active_connections[task_id].discard(websocket)
            if not self.active_connections[task_id]:
                del self.active_connections[task_id]

    async def broadcast_screenshot(self, task_id: str, screenshot: str):
        if task_id in self.active_connections:
            message = json.dumps({"type": "screenshot", "data": screenshot})
            dead_connections = set()
            for connection in self.active_connections[task_id]:
                try:
                    await connection.send_text(message)
                except:
                    dead_connections.add(connection)
            for conn in dead_connections:
                self.active_connections[task_id].discard(conn)


manager = ConnectionManager()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Application lifespan handler."""
    # Startup
    print("Starting browser-use local service...")
    print(f"Browser Headless: {os.getenv('BROWSER_HEADLESS', 'true')}")
    
    # Check LLM API keys
    llm_status = []
    if os.getenv("QWEN_API_KEY"):
        llm_status.append("Qwen: configured")
    else:
        llm_status.append("Qwen: NOT configured")
    
    if os.getenv("DEEPSEEK_API_KEY"):
        llm_status.append("DeepSeek: configured")
    else:
        llm_status.append("DeepSeek: NOT configured")
    
    if os.getenv("OPENAI_API_KEY"):
        llm_status.append("OpenAI: configured")
    else:
        llm_status.append("OpenAI: NOT configured")
    
    print("LLM Providers: " + ", ".join(llm_status))
    yield
    # Shutdown
    print("Shutting down browser-use local service...")


app = FastAPI(
    title="Browser Use Local Service",
    description="Local browser automation service using browser-use library",
    version="1.0.0",
    lifespan=lifespan,
)

# Add CORS middleware for WebSocket connections
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/api/health", response_model=HealthResponse)
async def health_check():
    """Health check endpoint."""
    return HealthResponse()


@app.post("/api/run-task", response_model=TaskCreatedResponse)
async def run_task(request: RunTaskRequest, background_tasks: BackgroundTasks):
    """
    Start a new browser automation task.
    
    The task will be executed in the background. Use the returned task ID
    to poll for status and results using the /api/task/{task_id} endpoint.
    """
    task_id = task_manager.create_task(request)
    
    # Run the task in the background with screenshot callback
    async def run_with_screenshots():
        await task_manager.run_task_with_screenshots(task_id, manager)
    
    background_tasks.add_task(run_with_screenshots)
    
    return TaskCreatedResponse(id=task_id)


@app.get("/api/task/{task_id}", response_model=TaskResponse)
async def get_task(task_id: str):
    """
    Get the status and results of a task.
    
    Returns the current status, output (if completed), and step details.
    """
    task = task_manager.get_task(task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return task


@app.get("/api/task/{task_id}/status", response_model=TaskStatusResponse)
async def get_task_status(task_id: str):
    """
    Get the current status of a task.
    
    This is a lightweight endpoint for quick status checks.
    """
    status = task_manager.get_task_status(task_id)
    if status is None:
        raise HTTPException(status_code=404, detail="Task not found")
    return TaskStatusResponse(id=task_id, status=status)


@app.websocket("/api/ws/{task_id}")
async def websocket_endpoint(websocket: WebSocket, task_id: str):
    """
    WebSocket endpoint for real-time screenshot streaming.
    
    Connect to this endpoint to receive screenshot updates during task execution.
    """
    await manager.connect(websocket, task_id)
    try:
        while True:
            # Keep connection alive, wait for any message (or just keep open)
            data = await websocket.receive_text()
            # Handle ping/pong or other control messages if needed
            if data == "ping":
                await websocket.send_text("pong")
    except WebSocketDisconnect:
        manager.disconnect(websocket, task_id)


@app.get("/api/task/{task_id}/trace")
async def get_task_trace(task_id: str):
    """
    Download the Playwright trace file for a task.
    
    Returns the trace.zip file that can be opened with Playwright's trace viewer.
    """
    task = task_manager.get_task(task_id)
    if task is None:
        raise HTTPException(status_code=404, detail="Task not found")
    
    trace_file = task.trace_file
    if not trace_file or not os.path.exists(trace_file):
        raise HTTPException(status_code=404, detail="Trace file not found")
    
    return FileResponse(
        path=trace_file,
        filename=f"trace_{task_id}.zip",
        media_type="application/zip"
    )


if __name__ == "__main__":
    import uvicorn
    port = int(os.getenv("PORT", "8000"))
    uvicorn.run(app, host="0.0.0.0", port=port)
