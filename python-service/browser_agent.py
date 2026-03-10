"""
Browser agent wrapper using browser-use library.
"""
import asyncio
import os
import json
import base64
from datetime import datetime
from typing import Optional
from uuid6 import uuid7

from browser_use import Agent, BrowserProfile, ChatOpenAI, BrowserSession

from models import TaskStatus, TaskStep, TaskResponse, RunTaskRequest, LLMProvider


# LLM configurations for different providers
LLM_CONFIGS = {
    LLMProvider.QWEN: {
        "model": "qwen-vl-max",  # Recommended for browser-use
        "base_url": "https://dashscope.aliyuncs.com/compatible-mode/v1",
        "api_key_env": "QWEN_API_KEY",
    },
    LLMProvider.DEEPSEEK: {
        "model": "deepseek-chat",
        "base_url": "https://api.deepseek.com/v1",
        "api_key_env": "DEEPSEEK_API_KEY",
    },
    LLMProvider.OPENAI: {
        "model": "gpt-4o",
        "base_url": None,  # Use default OpenAI base URL
        "api_key_env": "OPENAI_API_KEY",
    },
}


class StepStatus:
    """Step execution status for real-time tracking."""
    PENDING = 'pending'
    RUNNING = 'running'
    PASSED = 'passed'
    FAILED = 'failed'


class BrowserTaskManager:
    """Manages browser tasks execution and state."""

    def __init__(self):
        self.tasks: dict[str, dict] = {}
        self._llm_cache: dict[LLMProvider, ChatOpenAI] = {}
        self._step_callbacks: dict[str, list] = {}  # Callbacks for step status updates

    def get_llm(self, provider: LLMProvider) -> ChatOpenAI:
        """Get or create LLM instance for the specified provider."""
        if provider in self._llm_cache:
            return self._llm_cache[provider]

        config = LLM_CONFIGS.get(provider)
        if not config:
            raise ValueError(f"Unknown LLM provider: {provider}")

        api_key = os.getenv(config["api_key_env"])
        if not api_key:
            raise ValueError(f"{config['api_key_env']} environment variable is required for {provider.value}")

        llm_kwargs = {
            "model": config["model"],
            "api_key": api_key,
        }
        
        if config["base_url"]:
            llm_kwargs["base_url"] = config["base_url"]

        self._llm_cache[provider] = ChatOpenAI(**llm_kwargs)
        return self._llm_cache[provider]

    def create_task(self, request: RunTaskRequest) -> str:
        """Create a new task and return its ID."""
        task_id = str(uuid7())
        self.tasks[task_id] = {
            "id": task_id,
            "task": request.task,
            "status": TaskStatus.CREATED,
            "output": None,
            "steps": [],
            "created_at": datetime.utcnow().isoformat(),
            "finished_at": None,
            "screenshots": [],
            "trace_file": None,  # Playwright trace file path
            "max_agent_steps": request.max_agent_steps,
            "use_adblock": request.use_adblock,
            "save_browser_data": request.save_browser_data,
            "llm_provider": request.llm_provider,
            "headless": request.headless,
            "step_statuses": {},  # Real-time step status tracking
        }
        return task_id

    def register_step_callback(self, task_id: str, callback):
        """Register a callback for step status updates."""
        if task_id not in self._step_callbacks:
            self._step_callbacks[task_id] = []
        self._step_callbacks[task_id].append(callback)

    async def _notify_step_status(self, task_id: str, step_id: str, status: str):
        """Notify all registered callbacks about step status change."""
        if task_id in self._step_callbacks:
            for callback in self._step_callbacks[task_id]:
                try:
                    if asyncio.iscoroutinefunction(callback):
                        await callback(task_id, step_id, status)
                    else:
                        callback(task_id, step_id, status)
                except Exception as e:
                    print(f"Error in step callback: {e}")

    async def run_task(self, task_id: str) -> None:
        """Execute a browser task asynchronously."""
        if task_id not in self.tasks:
            return

        task_data = self.tasks[task_id]
        task_data["status"] = TaskStatus.RUNNING

        try:
            llm_provider = task_data.get("llm_provider", LLMProvider.QWEN)
            llm = self.get_llm(llm_provider)
            
            # Configure vision and timeout settings
            use_vision = os.getenv("BROWSER_USE_VISION", "true").lower() == "true"
            step_timeout = int(os.getenv("BROWSER_STEP_TIMEOUT", "300"))  # Default 5 minutes
            
            # Use task-specific headless setting
            headless = task_data.get("headless", True)

            # Create browser session with dynamic headless setting
            # Note: Not passing timeout to BrowserSession as it's used for cloud_timeout
            # which has a max of 240 seconds. Local mode doesn't need this limit.
            browser_session = BrowserSession(
                headless=headless,
            )

            agent = Agent(
                task=task_data["task"],
                llm=llm,
                browser_session=browser_session,
                max_actions=task_data["max_agent_steps"],
                use_vision=use_vision,
                step_timeout=step_timeout,
            )

            result = await agent.run()

            # Extract the final result from AgentHistoryList
            # browser-use returns an AgentHistoryList object
            if hasattr(result, 'final_result') and callable(result.final_result):
                # final_result is a method, call it
                final = result.final_result()
                if final:
                    task_data["output"] = final
                else:
                    task_data["output"] = str(result)
            elif hasattr(result, 'result') and result.result:
                task_data["output"] = result.result
            else:
                # Convert to string as fallback
                task_data["output"] = str(result)

            # Extract steps and screenshots from history
            if hasattr(result, 'history') and result.history:
                for idx, history_item in enumerate(result.history):
                    step = TaskStep(
                        id=f"{task_id}-{idx}",
                        step=idx + 1,
                        evaluation_previous_goal=getattr(history_item, 'evaluation', '') or '',
                        next_goal=getattr(history_item, 'next_goal', '') or '',
                        url=getattr(history_item, 'url', '') or '',
                    )
                    task_data["steps"].append(step)
                    
                    # Extract screenshots from history items
                    if hasattr(history_item, 'screenshot') and history_item.screenshot:
                        # Screenshot is already base64 encoded
                        if isinstance(history_item.screenshot, str):
                            task_data["screenshots"].append(history_item.screenshot)
                        elif isinstance(history_item.screenshot, bytes):
                            task_data["screenshots"].append(base64.b64encode(history_item.screenshot).decode('utf-8'))

            task_data["status"] = TaskStatus.FINISHED
            task_data["finished_at"] = datetime.utcnow().isoformat()

        except Exception as e:
            import traceback
            traceback.print_exc()
            task_data["status"] = TaskStatus.FAILED
            task_data["output"] = json.dumps({
                "status": "failing",
                "steps": [],
                "error": f"Task execution failed: {str(e)}"
            })
            task_data["finished_at"] = datetime.utcnow().isoformat()

    async def run_task_with_screenshots(self, task_id: str, manager=None) -> None:
        """Execute a browser task asynchronously with real-time screenshot streaming and Playwright trace."""
        if task_id not in self.tasks:
            return

        task_data = self.tasks[task_id]
        task_data["status"] = TaskStatus.RUNNING

        # Store screenshots for real-time broadcast
        screenshots_list = []
        websocket_manager = manager
        trace_dir = os.path.join(os.getcwd(), "traces")
        os.makedirs(trace_dir, exist_ok=True)
        trace_path = os.path.join(trace_dir, f"{task_id}")

        # Track step execution for real-time status updates
        current_step_idx = 0
        step_results = {}  # step_id -> status

        async def on_step_callback(browser_state, agent_output, step_idx):
            """Callback function called after each agent step.
            
            Args:
                browser_state: BrowserStateSummary - current browser state
                agent_output: AgentOutput - agent's output for this step
                step_idx: int - step index
            """
            nonlocal screenshots_list, websocket_manager, current_step_idx, step_results
            
            current_step_idx = step_idx
            print(f"[Agent] Step {step_idx} completed")
            
            # Get the latest screenshot from browser_state
            try:
                if browser_state and hasattr(browser_state, 'screenshot') and browser_state.screenshot:
                    screenshot = browser_state.screenshot
                    if isinstance(screenshot, bytes):
                        screenshot = base64.b64encode(screenshot).decode('utf-8')
                    
                    if screenshot:
                        screenshots_list.append(screenshot)
                        print(f"[Screenshot] Step {step_idx}: Captured screenshot ({len(screenshot)} bytes)")
                        # Broadcast screenshot via WebSocket
                        if websocket_manager:
                            await websocket_manager.broadcast_screenshot(task_id, screenshot)
            except Exception as e:
                print(f"Error capturing screenshot in callback: {e}")
            
            # Broadcast step status update via WebSocket
            if websocket_manager:
                step_update = json.dumps({
                    "type": "step_status",
                    "step_idx": step_idx,
                    "status": "running"
                })
                for connection in websocket_manager.active_connections.get(task_id, []):
                    try:
                        await connection.send_text(step_update)
                    except:
                        pass

        try:
            llm_provider = task_data.get("llm_provider", LLMProvider.QWEN)
            llm = self.get_llm(llm_provider)
            
            # Configure vision and timeout settings
            use_vision = os.getenv("BROWSER_USE_VISION", "true").lower() == "true"
            step_timeout = int(os.getenv("BROWSER_STEP_TIMEOUT", "300"))  # Default 5 minutes
            
            # Use task-specific headless setting
            headless = task_data.get("headless", True)

            # Create browser session with Playwright trace enabled
            browser_session = BrowserSession(
                headless=headless,
            )
            
            # Start tracing on the browser context
            async def start_trace():
                try:
                    if hasattr(browser_session, '_browser_context') and browser_session._browser_context:
                        await browser_session._browser_context.tracing.start(screenshots=True, snapshots=True, sources=True)
                        print(f"[Trace] Started tracing for task {task_id}")
                except Exception as e:
                    print(f"[Trace] Could not start tracing: {e}")

            agent = Agent(
                task=task_data["task"],
                llm=llm,
                browser_session=browser_session,
                max_actions=task_data["max_agent_steps"],
                use_vision=use_vision,
                step_timeout=step_timeout,
                register_new_step_callback=on_step_callback,
            )

            # Start tracing before running
            await start_trace()
            
            result = await agent.run()

            # Stop tracing and save trace file
            async def stop_trace():
                try:
                    if hasattr(browser_session, '_browser_context') and browser_session._browser_context:
                        await browser_session._browser_context.tracing.stop(path=f"{trace_path}.zip")
                        task_data["trace_file"] = f"{trace_path}.zip"
                        print(f"[Trace] Saved trace to {trace_path}.zip")
                except Exception as e:
                    print(f"[Trace] Could not save trace: {e}")
            
            await stop_trace()

            # Extract the final result from AgentHistoryList
            if hasattr(result, 'final_result') and callable(result.final_result):
                final = result.final_result()
                if final:
                    task_data["output"] = final
                else:
                    task_data["output"] = str(result)
            elif hasattr(result, 'result') and result.result:
                task_data["output"] = result.result
            else:
                task_data["output"] = str(result)

            # Extract steps and screenshots from history
            if hasattr(result, 'history') and result.history:
                for idx, history_item in enumerate(result.history):
                    step = TaskStep(
                        id=f"{task_id}-{idx}",
                        step=idx + 1,
                        evaluation_previous_goal=getattr(history_item, 'evaluation', '') or '',
                        next_goal=getattr(history_item, 'next_goal', '') or '',
                        url=getattr(history_item, 'url', '') or '',
                    )
                    task_data["steps"].append(step)
            
            # Use screenshots collected during real-time broadcast
            # (already broadcast via WebSocket during execution)
            task_data["screenshots"] = screenshots_list

            task_data["status"] = TaskStatus.FINISHED
            task_data["finished_at"] = datetime.utcnow().isoformat()

        except Exception as e:
            import traceback
            traceback.print_exc()
            task_data["status"] = TaskStatus.FAILED
            task_data["output"] = json.dumps({
                "status": "failing",
                "steps": [],
                "error": f"Task execution failed: {str(e)}"
            })
            task_data["finished_at"] = datetime.utcnow().isoformat()

    def get_task(self, task_id: str) -> Optional[TaskResponse]:
        """Get task details by ID."""
        if task_id not in self.tasks:
            return None

        data = self.tasks[task_id]
        return TaskResponse(
            id=data["id"],
            task=data["task"],
            status=data["status"],
            output=data["output"],
            steps=data["steps"],
            created_at=data["created_at"],
            finished_at=data["finished_at"],
            live_url=None,  # Local service doesn't support live URL
            public_share_url=None,
            screenshots=data["screenshots"],
            trace_file=data.get("trace_file"),
            step_statuses=data.get("step_statuses", {}),
        )

    def get_task_status(self, task_id: str) -> Optional[TaskStatus]:
        """Get task status by ID."""
        if task_id not in self.tasks:
            return None
        return self.tasks[task_id]["status"]


# Global task manager instance
task_manager = BrowserTaskManager()
