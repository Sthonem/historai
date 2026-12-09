import asyncio
import json
import os
import unittest
from unittest.mock import ANY, patch

from fastapi import HTTPException

from core import llm, report, world_builder
from core import simulation as engine
from core.events import SENTINEL, EventBus
from core.storage import InMemoryStorage
from main import app
from models.simulation import ActorsConfirmRequest, SimulationRequest
from routers import simulation


class LiveProviderTests(unittest.TestCase):
    @patch.dict(os.environ, {"GROQ_API_KEY": "your_groq_key", "GEMINI_API_KEY": ""})
    def test_no_configured_provider_starts_disabled(self):
        self.assertEqual(simulation.get_capabilities(), {"live_available": False})
        with self.assertRaises(HTTPException) as failure:
            simulation.init_simulation(SimulationRequest(question="What if?"))
        self.assertEqual(failure.exception.status_code, 503)
        with self.assertRaises(llm.LLMUnavailable):
            llm.llm_call("Prompt")

    @patch.dict(os.environ, {"GROQ_API_KEY": "", "GEMINI_API_KEY": "gemini-fixture"})
    def test_one_provider_suffices(self):
        with (
            patch.object(llm, "_llm_call_groq") as groq,
            patch.object(llm, "_llm_call_gemini", return_value=" An answer ") as gemini,
        ):
            self.assertEqual(llm.llm_call("Prompt", max_tokens=100), "An answer")
            groq.assert_not_called()
            gemini.assert_called_once_with("gemini-fixture", "Prompt", ANY, 100)

    @patch.dict(os.environ, {"GROQ_API_KEY": "groq-fixture", "GEMINI_API_KEY": "gemini-fixture"})
    def test_empty_response_falls_back_and_errors_stay_private(self):
        with (
            patch.object(llm, "_llm_call_groq", return_value=" "),
            patch.object(llm, "_llm_call_gemini", side_effect=RuntimeError("private payload")),
            self.assertRaises(llm.LLMError) as failure,
        ):
            llm.llm_call("Prompt")
        self.assertNotIn("private payload", str(failure.exception))

    def test_map_failure_preserves_report(self):
        with patch.object(report, "llm_call", return_value='{"factions":[{"name":4}]}'):
            self.assertEqual(report.generate_map_data("Question", "Narrative"), {
                "factions": [], "year": None,
            })


class RunLifecycleTests(unittest.IsolatedAsyncioTestCase):
    def test_run_retry_does_not_change_cast(self):
        storage = InMemoryStorage()
        actor = {
            "name": "A", "role": "Ambassador", "motivation": "Peace",
            "faction": "A", "influence": 5,
        }
        simulation_id = storage.create(question="What if?", turns=2, actors=[actor])
        request = ActorsConfirmRequest(simulation_id=simulation_id, actors=[actor], turns=2)
        different_request = request.model_copy(update={"turns": 3})
        with (
            patch.object(simulation, "storage", storage),
            patch.object(simulation, "live_available", return_value=True),
        ):
            self.assertEqual(simulation.run(request), simulation.run(request))
            with self.assertRaises(HTTPException) as rejected:
                simulation.run(different_request)
        self.assertEqual(rejected.exception.status_code, 409)
        self.assertEqual(storage.get(simulation_id)["turns"], 2)

    async def test_reconnect_replays_missed_events_then_follows_live_events(self):
        bus = EventBus(asyncio.get_running_loop())
        first = {"type": "turn_started", "turn": 1}
        second = {"type": "turn_completed", "turn": 1}
        bus.publish(first)
        await asyncio.sleep(0)
        reconnected = bus.subscribe()
        bus.publish(second)
        bus.close()
        self.assertEqual(await reconnected.get(), first)
        self.assertEqual(await reconnected.get(), second)
        self.assertIs(await reconnected.get(), SENTINEL)


class LiveApiTests(unittest.IsolatedAsyncioTestCase):
    async def request(self, path, payload=None):
        messages = []
        body = b"" if payload is None else json.dumps(payload).encode()
        received = False

        async def receive():
            nonlocal received
            if not received:
                received = True
                return {"type": "http.request", "body": body}
            await asyncio.Future()

        async def send(message):
            messages.append(message)

        await asyncio.wait_for(app({
            "type": "http",
            "asgi": {"version": "3.0", "spec_version": "2.4"},
            "method": "GET" if payload is None else "POST",
            "scheme": "http",
            "path": path,
            "root_path": "",
            "query_string": b"",
            "headers": [(b"content-type", b"application/json")],
        }, receive, send), timeout=5)
        response = b"".join(message.get("body", b"") for message in messages)
        return messages[0]["status"], response.decode()

    async def test_live_run_reaches_report_using_mocked_provider(self):
        cast = json.dumps([
            {"name": "Ambassador", "role": "Diplomat", "influence": 5},
            {"name": "Council", "role": "Assembly", "influence": 7},
        ])

        def complete_report(*args, max_tokens, **kwargs):
            if max_tokens == report.NARRATIVE_MAX_TOKENS:
                return "A fictional agreement came together."
            if max_tokens == report.MAP_MAX_TOKENS:
                return '{"factions":[],"year":null}'
            return "[]"

        with (
            patch.object(simulation, "storage", InMemoryStorage()),
            patch.object(simulation, "live_available", return_value=True),
            patch.object(world_builder, "llm_call", return_value=cast),
            patch.object(engine, "llm_call", return_value="I hold talks."),
            patch.object(report, "llm_call", side_effect=complete_report),
        ):
            code, response = await self.request("/simulate/capabilities")
            self.assertEqual((code, json.loads(response)), (200, {"live_available": True}))
            code, response = await self.request(
                "/simulate/init", {"question": "What if talks opened earlier?", "turns": 2}
            )
            self.assertEqual(code, 200)
            draft = json.loads(response)
            simulation_id = draft["simulation_id"]
            code, _ = await self.request("/simulate/run", {**draft, "turns": 2})
            self.assertEqual(code, 200)
            code, stream = await self.request(f"/simulate/stream/{simulation_id}")
            self.assertEqual(code, 200)
            self.assertEqual(stream.count("event: turn_completed"), 2)
            self.assertIn("event: done", stream)
            code, response = await self.request(f"/simulate/report/{simulation_id}")
            self.assertEqual(code, 200)
            outcome = json.loads(response)
            self.assertEqual(outcome["narrative"], "A fictional agreement came together.")
            self.assertEqual(len(outcome["timeline"]), 2)
