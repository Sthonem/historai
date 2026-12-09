import asyncio
import json
import logging
from typing import Any, AsyncIterator

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import StreamingResponse

from core.events import SENTINEL, EventBus
from core.llm import live_available
from core.report import generate_report
from core.simulation import run_simulation
from core.storage import storage
from core.world_builder import generate_actors
from models.simulation import (
    ActorsConfirmRequest,
    ReportResponse,
    SimulationInitResponse,
    SimulationListResponse,
    SimulationRequest,
    SimulationStatusResponse,
    SimulationSummary,
)

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/simulate", tags=["simulation"])

# One worker and replayable event bus per active simulation in this process.
_active_buses: dict[str, EventBus] = {}
_workers: set[asyncio.Task[None]] = set()
_LIVE_UNAVAILABLE = "Live simulations are unavailable. Try one of the curated scenarios."
_SIMULATION_FAILED = "The simulation could not finish. Start a new run or try a curated scenario."


@router.get("/capabilities")
def get_capabilities() -> dict[str, bool]:
    return {"live_available": live_available()}


def _require_live_provider() -> None:
    if not live_available():
        raise HTTPException(status_code=503, detail=_LIVE_UNAVAILABLE)


@router.post("/init", response_model=SimulationInitResponse)
def init_simulation(request: SimulationRequest) -> SimulationInitResponse:
    _require_live_provider()
    try:
        actors = generate_actors(request.question)
    except Exception as exc:
        logger.warning("Could not generate actors (%s)", type(exc).__name__)
        raise HTTPException(
            status_code=502,
            detail="The AI provider could not build a cast for this scenario. Try again or choose a curated scenario.",
        ) from exc

    try:
        simulation_id = storage.create(
            question=request.question,
            turns=request.turns,
            actors=actors,
        )
    except Exception as exc:
        logger.exception("Could not store the simulation")
        raise HTTPException(
            status_code=503, detail="Simulation storage is unavailable. Please try again."
        ) from exc
    return SimulationInitResponse(simulation_id=simulation_id, actors=actors)


@router.post("/run")
def run(request: ActorsConfirmRequest) -> dict[str, Any]:
    """Confirm actors and mark the simulation ready for its progress stream."""
    _require_live_provider()
    actors = [actor.model_dump() for actor in request.actors]
    if not storage.start(request.simulation_id, actors, request.turns):
        sim = storage.get(request.simulation_id)
        if not sim:
            raise HTTPException(status_code=404, detail="Simulation not found")
        if sim["status"] != "running" or sim["actors"] != actors or sim["turns"] != request.turns:
            raise HTTPException(status_code=409, detail="This simulation has already started.")

    return {"status": "running", "simulation_id": request.simulation_id}


async def _simulate_worker(sim: dict[str, Any], bus: EventBus) -> None:
    simulation_id = sim["id"]
    try:
        result = await asyncio.to_thread(
            run_simulation,
            sim["question"],
            sim["actors"],
            sim["turns"],
            bus.publish,
        )
        bus.publish({"type": "report_generating"})
        report = await asyncio.to_thread(generate_report, result)
        await asyncio.to_thread(
            storage.set_result_and_report, simulation_id, result=result, report=report
        )
        bus.publish({"type": "done", "simulation_id": simulation_id})
    except Exception as exc:
        logger.warning("Simulation %s failed (%s)", simulation_id, type(exc).__name__)
        try:
            await asyncio.to_thread(
                storage.set_status, simulation_id, "error", error=_SIMULATION_FAILED
            )
        except Exception as storage_error:
            logger.warning(
                "Could not save simulation failure (%s)", type(storage_error).__name__
            )
        bus.publish({"type": "error", "error": _SIMULATION_FAILED})
    finally:
        bus.close()
        _active_buses.pop(simulation_id, None)


@router.get("/status/{simulation_id}", response_model=SimulationStatusResponse)
def get_status(simulation_id: str) -> SimulationStatusResponse:
    sim = storage.get(simulation_id)
    if not sim:
        raise HTTPException(status_code=404, detail="Simulation not found")
    return SimulationStatusResponse(
        status=sim["status"],
        actors=sim.get("actors", []) or [],
        error=_SIMULATION_FAILED if sim["status"] == "error" else None,
        turns=sim.get("turns"),
    )


@router.get("/list", response_model=SimulationListResponse)
def list_simulations(limit: int = 50) -> SimulationListResponse:
    limit = max(1, min(limit, 200))
    records = storage.list_recent(limit=limit)
    items = [
        SimulationSummary(
            id=r["id"],
            question=r["question"],
            status=r["status"],
            turns=r.get("turns") or 0,
            created_at=r.get("created_at"),
            updated_at=r.get("updated_at"),
            error=_SIMULATION_FAILED if r["status"] == "error" else None,
        )
        for r in records
    ]
    return SimulationListResponse(items=items)


@router.get("/stream/{simulation_id}")
async def stream_simulation(simulation_id: str, request: Request) -> StreamingResponse:
    """Start or follow the simulation worker in the current server process."""
    sim = storage.get(simulation_id)
    if not sim:
        raise HTTPException(status_code=404, detail="Simulation not found")

    if sim["status"] == "error":
        raise HTTPException(status_code=500, detail=_SIMULATION_FAILED)

    if sim["status"] not in ("running", "done"):
        raise HTTPException(
            status_code=425,
            detail=f"Simulation not ready to stream (status: {sim['status']})",
        )

    bus = _active_buses.get(simulation_id)
    if bus is None:
        if sim["status"] == "done":
            raise HTTPException(status_code=410, detail="Stream closed; fetch /report instead")
        _require_live_provider()
        bus = EventBus(asyncio.get_running_loop())
        _active_buses[simulation_id] = bus
        worker = asyncio.create_task(_simulate_worker(sim, bus))
        _workers.add(worker)
        worker.add_done_callback(_workers.discard)

    async def event_generator() -> AsyncIterator[bytes]:
        queue = bus.subscribe()
        try:
            while not await request.is_disconnected():
                try:
                    event = await asyncio.wait_for(queue.get(), timeout=15.0)
                except TimeoutError:
                    yield b": keepalive\n\n"
                    continue
                if event is SENTINEL:
                    return
                if isinstance(event, dict):
                    yield _sse_frame(event)
                    if event.get("type") in ("done", "error"):
                        return
        finally:
            bus.unsubscribe(queue)

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache, no-transform",
            "X-Accel-Buffering": "no",
        },
    )


def _sse_frame(event: dict[str, Any]) -> bytes:
    event_type = event.get("type", "message")
    data = json.dumps(event, ensure_ascii=False)
    return f"event: {event_type}\ndata: {data}\n\n".encode("utf-8")


@router.get("/report/{simulation_id}", response_model=ReportResponse)
def get_report(simulation_id: str) -> ReportResponse:
    sim = storage.get(simulation_id)
    if not sim:
        raise HTTPException(status_code=404, detail="Simulation not found")
    if sim["status"] == "error":
        raise HTTPException(status_code=500, detail=_SIMULATION_FAILED)
    if sim["status"] != "done":
        raise HTTPException(
            status_code=425, detail=f"Simulation not ready yet (status: {sim['status']})"
        )

    report = sim["report"]
    result = sim["result"]
    if not report or not result:
        raise HTTPException(status_code=500, detail="Simulation finished without a report")

    timeline: list[dict[str, Any]] = []
    for turn in result["turns"]:
        decisions = {
            actor_name: (decision[:150] + "..." if len(decision) > 150 else decision)
            for actor_name, decision in turn["decisions"].items()
        }
        timeline.append(
            {
                "turn": turn["turn"],
                "event": turn.get("event"),
                "decisions": decisions,
            }
        )

    return ReportResponse(
        question=report["question"],
        narrative=report["narrative"],
        actor_cards=report["actor_cards"],
        map_data=report["map_data"],
        timeline=timeline,
    )
