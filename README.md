# Historai

**[Open the hosted app](https://historai-frontend.vercel.app/)**

Historai is an alternate-history simulator: you ask a "what if" question, an LLM generates the historical actors involved, each actor answers in character over a number of turns, and the app writes a report with a narrative, actor summaries, a turn-by-turn timeline and, when the model returns enough territory data, a world map of who controls what. It is a FastAPI backend that calls Groq (Llama 3.3 70B) with Google Gemini as a fallback, and a Next.js frontend that shows the simulation live as it runs.

![Historai home page: a question box with the placeholder "What if the Ottoman Empire had not entered World War I?", a turns slider set to 1, a Simulate button and example question categories](docs/img/historai-home.jpg)

## How it works

1. **Question.** On the home page you type a question (or pick an example) and choose the number of turns (slider 1 to 12, default 1).
2. **Actors.** `POST /simulate/init` asks the LLM for 6 to 8 historical actors as JSON, each with a role, motivation, faction and influence score from 1 to 10. The actors page shows them before you start the run.
3. **Simulation.** `POST /simulate/run` saves the confirmed actors and marks the simulation as running, then the simulation page opens a Server-Sent Events stream on `GET /simulate/stream/{id}`. That request runs the simulation:
   - In every turn the actors decide in parallel (thread pool of up to 8 workers, one LLM call per actor). Each prompt contains the actor's last 3 moves, the summaries of the last 2 turns, and a line about the actor's standing based on its influence rank.
   - Each turn has a 25 to 50 percent chance of a random event, drawn from one of three hard-coded lists of five (general, unstable, concentrated power). The probability and the list depend on how influence is spread across the actors.
   - Progress events (`simulation_started`, `turn_started`, `event_injected`, `actor_thinking`, `actor_decided`, `turn_completed`, `simulation_completed`, `report_generating`, `done`, `error`) are pushed to the browser as each step finishes. These are progress events, not token streaming.
4. **Report.** Three more LLM calls write a 3 to 4 paragraph narrative, a short summary for every actor (one call for all actors), and territorial control data with modern country names. `GET /simulate/report/{id}` returns the report plus a timeline of each turn's decisions.

A run with N actors and T turns makes 1 + N x T + 3 LLM calls, not counting retries and Gemini fallbacks.

The report page shows the map (world-atlas 110m country shapes, loaded from the jsDelivr CDN) when the LLM returns at least 2 factions covering at least 4 countries; otherwise it shows a bar chart of total influence per faction. The history page lists past simulations from `GET /simulate/list`.

## LLM calls

All calls go through `backend/core/llm.py`:

- Groq is called first with `GROQ_MODEL` (default `llama-3.3-70b-versatile`). On a rate-limit error it waits 5 seconds and retries once.
- If Groq still fails, for any reason, the same prompt goes to Gemini with `GEMINI_MODEL` (default `gemini-2.0-flash`), with one 10-second retry on rate limits.
- If both fail, `llm_call` raises `LLMError`. A failed actor decision is recorded as a placeholder line and the turn continues, and a failed actor-summary call leaves "(Summary unavailable.)" on the cards. A failure while generating actors, the narrative or the map data ends that request with an error.

Each call sets its own output limit: 900 tokens for actor generation, 220 per actor decision, 700 for the narrative, 1200 for the actor summaries and 500 for the map data.

## Tech stack

- Backend: Python 3.11+, FastAPI, the `groq` and `google-genai` SDKs, optional Supabase for persistence
- Frontend: Next.js 16 (App Router), React 19, Tailwind CSS v4, react-simple-maps

## Running locally

### Prerequisites

- Python 3.11 or newer
- Node.js 20.9 or newer (required by Next.js 16)
- A Groq API key ([console.groq.com](https://console.groq.com)) and a Gemini API key ([aistudio.google.com](https://aistudio.google.com)). The backend does not start unless both `GROQ_API_KEY` and `GEMINI_API_KEY` are set, because both clients are created at import time.

### Backend (port 8000)

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate
pip install -e .
cp .env.example .env   # then fill in your keys
uvicorn main:app --reload
```

`GET http://localhost:8000/` returns `{"status":"Historai API is running"}`. FastAPI's interactive API docs are at `http://localhost:8000/docs`.

### Frontend (port 3000)

```bash
cd frontend
cp .env.example .env.local   # optional; the API URL defaults to http://localhost:8000
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

## Configuration

Backend (`backend/.env`):

| Variable | Default | Description |
| --- | --- | --- |
| `GROQ_API_KEY` | none | Required. Groq API key. |
| `GEMINI_API_KEY` | none | Required. Gemini API key, used for the fallback. |
| `GROQ_MODEL` | `llama-3.3-70b-versatile` | Groq model id. |
| `GEMINI_MODEL` | `gemini-2.0-flash` | Gemini model id. |
| `LLM_TEMPERATURE` | `0.7` | Sampling temperature for Groq calls. |
| `LLM_MAX_TOKENS` | `800` | Output limit for calls that do not set their own. Every current call sets its own (see above). |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:3000` | Comma-separated allowed origins. |
| `CORS_ALLOWED_ORIGIN_REGEX` | unset | Optional regex for extra allowed origins, for example preview deployments. |
| `SUPABASE_URL` | unset | Optional. Set together with `SUPABASE_KEY` to store simulations in Supabase. |
| `SUPABASE_KEY` | unset | Optional. Service-role key (not the anon key). |

Without the Supabase variables, simulations are kept in process memory and are lost on restart. With them, apply `backend/migrations/001_simulations.sql` to your Supabase project once (the SQL editor works).

Frontend (`frontend/.env.local`):

| Variable | Default | Description |
| --- | --- | --- |
| `NEXT_PUBLIC_API_URL` | `http://localhost:8000` | Backend URL. `NEXT_PUBLIC_API_BASE` is accepted as an alternative name. |

## API

| Method and path | Purpose |
| --- | --- |
| `POST /simulate/init` | Body `{question, turns}` (turns 1 to 20). Generates actors, returns `simulation_id` and `actors`. |
| `POST /simulate/run` | Body `{simulation_id, actors, turns}`. Saves the actors and marks the simulation as running. |
| `GET /simulate/stream/{id}` | Server-Sent Events. Runs the simulation and report, streaming progress events. |
| `GET /simulate/status/{id}` | Status, actors and error, if any. |
| `GET /simulate/report/{id}` | Narrative, actor cards, map data and timeline once the run is done. |
| `GET /simulate/list?limit=50` | Recent simulations (limit 1 to 200). |

The UI slider allows up to 12 turns; the API accepts up to 20.

## Deployment

The backend includes two deployment setups. Neither is required for local use.

- `backend/Dockerfile` (Python 3.12) runs `uvicorn main:app` on `$PORT`, default 8000, so it fits hosts that inject a port, such as Railway, Render, Fly.io or Cloud Run.
- `backend/api/index.py` and `backend/vercel.json` run the FastAPI app as a Vercel Python function with `maxDuration` set to 300 seconds. On Vercel the simulation runs inside the streaming request, so the whole run has to finish within the plan's function time limit, and Supabase is required because process memory does not persist between invocations.

The frontend is a standard Next.js app; set `NEXT_PUBLIC_API_URL` to the backend URL and add the frontend's origin to the backend's `CORS_ALLOWED_ORIGINS`.

## Example questions

The home page groups examples into four themes (global conflicts, empires and states, leaders and legacies, ancient and classical), for example:

- What if the Ottoman Empire had not entered World War I?
- What if Atatürk had lived until 1960?
- What if Napoleon had won the Battle of Waterloo?
- What if the Soviet Union had not collapsed in 1991?

## Limits

- The output is LLM-generated fiction; nothing checks it for historical accuracy.
- Actor and map data are parsed from model output as JSON. If the actor JSON cannot be parsed, `/simulate/init` fails; if the map JSON cannot be parsed, the report falls back to the influence chart.
- There is no authentication and no rate limiting, so anyone who can reach the backend can spend its API quota.
- There are no automated tests.

## License

MIT
