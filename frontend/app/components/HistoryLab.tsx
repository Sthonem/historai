"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { createLiveDraft, getLiveAvailability, runLiveSimulation } from "../lib/live";
import { MAX_DEMO_TURNS, runSimulation, SCENARIOS } from "../lib/simulation";
import type { SimulationResult, Strategy } from "../lib/simulation";
import type { Report, SimulationInitPayload, TimelineTurn } from "../lib/types";

function DemoReport({ result }: { result: SimulationResult }) {
  const scenario = SCENARIOS.find((item) => item.id === result.scenarioId);
  return (
    <>
      <p className="eyebrow">Fictional timeline</p>
      <h2>{result.report.title}</h2>
      <p className="report-summary">{result.report.summary}</p>
      <div className="timeline">
        {result.timeline.map((item) => (
          <article className="timeline-entry" key={item.turn}>
            <span className="timeline-number" aria-label={`Turn ${item.turn}`}>{item.turn}</span>
            <div>
              <h3>{item.title}</h3>
              <p>{item.summary}</p>
              <details>
                <summary>Actor decisions</summary>
                <ul>
                  {item.decisions.map((decision) => (
                    <li key={decision.actorId}>
                      <strong>{scenario?.actors.find((actor) => actor.id === decision.actorId)?.name ?? decision.actorId}</strong>
                      <span>{decision.action}</span>
                    </li>
                  ))}
                </ul>
              </details>
            </div>
          </article>
        ))}
      </div>
      <div className="report-grid">
        <section><h3>Consequences</h3><ul>{result.report.consequences.map((point) => <li key={point}>{point}</li>)}</ul></section>
        <section><h3>Open questions</h3><ul>{result.report.uncertainties.map((point) => <li key={point}>{point}</li>)}</ul></section>
      </div>
    </>
  );
}

function LiveTimeline({ timeline }: { timeline: TimelineTurn[] }) {
  return (
    <div className="timeline">
      {timeline.map((item) => (
        <article className="timeline-entry" key={item.turn}>
          <span className="timeline-number" aria-hidden="true">{item.turn}</span>
          <div>
            <h3>Turn {item.turn}</h3>
            {item.event && <p>{item.event}</p>}
            <details>
              <summary>Actor decisions</summary>
              <ul>
                {Object.entries(item.decisions).map(([actor, decision]) => (
                  <li key={actor}><strong>{actor}</strong><span>{decision}</span></li>
                ))}
              </ul>
            </details>
          </div>
        </article>
      ))}
    </div>
  );
}

function LiveReport({ report, id }: { report: Report; id: string }) {
  return (
    <>
      <p className="eyebrow">AI-generated fiction</p>
      <h2>{report.question}</h2>
      <p className="report-summary">{report.narrative}</p>
      <LiveTimeline timeline={report.timeline} />
      <Link className="text-link" href={`/report?id=${encodeURIComponent(id)}`}>Full report and actor summaries <span aria-hidden="true">↗</span></Link>
    </>
  );
}

export default function HistoryLab() {
  const [mode, setMode] = useState<"demo" | "live">("demo");
  const [scenarioId, setScenarioId] = useState(SCENARIOS[0].id);
  const [strategy, setStrategy] = useState<Strategy>("diplomatic");
  const [demoTurns, setDemoTurns] = useState(MAX_DEMO_TURNS);
  const [demoResult, setDemoResult] = useState<SimulationResult | null>(null);
  const [question, setQuestion] = useState("");
  const [liveTurns, setLiveTurns] = useState(3);
  const [available, setAvailable] = useState<boolean | null>(null);
  const [draft, setDraft] = useState<SimulationInitPayload | null>(null);
  const [liveReport, setLiveReport] = useState<{ report: Report; id: string } | null>(null);
  const [completedTurns, setCompletedTurns] = useState<TimelineTurn[]>([]);
  const [activity, setActivity] = useState<"idle" | "preparing" | "running">("idle");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const liveRequest = useRef<AbortController | null>(null);
  const output = useRef<HTMLElement>(null);
  const scenario = SCENARIOS.find((item) => item.id === scenarioId) ?? SCENARIOS[0];

  useEffect(() => () => liveRequest.current?.abort(), []);
  useEffect(() => {
    if (mode !== "live") return;
    const controller = new AbortController();
    void getLiveAvailability(controller.signal).then((isAvailable) => {
      if (!controller.signal.aborted) setAvailable(isAvailable);
    }).catch(() => {
      if (!controller.signal.aborted) setAvailable(false);
    });
    return () => controller.abort();
  }, [mode]);

  function selectScenario(id: string) {
    setScenarioId(id);
    setDemoResult(null);
  }

  function runDemo() {
    setDemoResult(runSimulation(scenario.id, demoTurns, strategy));
    requestAnimationFrame(() => output.current?.focus());
  }

  function changeMode(nextMode: "demo" | "live") {
    if (nextMode === mode) return;
    if (activity !== "idle") {
      liveRequest.current?.abort();
      setActivity("idle");
      setStatus("");
    }
    setError("");
    setMode(nextMode);
  }

  async function prepareLive() {
    const controller = new AbortController();
    liveRequest.current?.abort();
    liveRequest.current = controller;
    setActivity("preparing");
    setDraft(null);
    setLiveReport(null);
    setCompletedTurns([]);
    setError("");
    setStatus("Preparing the cast…");
    try {
      const result = await createLiveDraft(question.trim(), liveTurns, controller.signal);
      if (!controller.signal.aborted) setDraft(result);
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "Could not prepare the scenario.");
    } finally {
      if (!controller.signal.aborted) {
        setActivity("idle");
        setStatus("");
      }
    }
  }

  async function startLive() {
    if (!draft) return;
    const controller = new AbortController();
    liveRequest.current?.abort();
    liveRequest.current = controller;
    setActivity("running");
    setError("");
    setLiveReport(null);
    setCompletedTurns([]);
    setStatus("Starting simulation…");
    try {
      const report = await runLiveSimulation(draft, liveTurns, (event) => {
        if (controller.signal.aborted) return;
        if (event.type === "turn_started") setStatus(`Simulating turn ${event.turn} of ${liveTurns}…`);
        if (event.type === "turn_completed") {
          setCompletedTurns((turns) => [...turns, { turn: event.turn, decisions: event.decisions, event: event.event }]);
        }
        if (event.type === "report_generating") setStatus("Writing the fictional report…");
      }, controller.signal);
      if (!controller.signal.aborted) {
        setLiveReport({ report, id: draft.simulation_id });
        requestAnimationFrame(() => output.current?.focus());
      }
    } catch (cause) {
      if (!controller.signal.aborted) setError(cause instanceof Error ? cause.message : "The simulation could not finish.");
    } finally {
      if (!controller.signal.aborted) {
        setActivity("idle");
        setStatus("");
      }
    }
  }

  return (
    <div className="historai">
      <header className="site-header">
        <div className="shell header-inner">
          <Link className="wordmark" href="/" aria-label="Historai home"><span className="brand-icon" aria-hidden="true">✦</span> Historai</Link>
          <nav aria-label="Main navigation">
            <a className={mode === "demo" ? "nav-current" : undefined} href="#scenarios" onClick={() => changeMode("demo")}>Scenarios</a>
            <a className={mode === "live" ? "nav-current" : undefined} href="#scenarios" onClick={() => changeMode("live")}>Live AI</a>
            <a className="github-link" href="https://github.com/Sthonem/historai">GitHub <span aria-hidden="true">↗</span></a>
          </nav>
        </div>
      </header>

      <main className="shell">
        <section className="hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <p className="eyebrow hero-kicker">Alternate history lab</p>
            <h1 id="hero-title">What if history<br />went <em>differently?</em></h1>
            <p>Change one decision at a turning point in history. Follow how people, alliances, and institutions might respond.</p>
            <a className="primary-button" href="#scenarios" onClick={() => changeMode("demo")}>Explore scenarios <span aria-hidden="true">↓</span></a>
          </div>
          <figure className="hero-map">
            <div className="map-art" role="img" aria-label="Archival military map of Europe in 1914" />
            <figcaption>
              <span><strong>Europe, 1914</strong><small>Archival map</small></span>
              <a href="https://commons.wikimedia.org/wiki/File:Military_map_of_Europe_in_1914.jpg" aria-label="Archival map source">↗</a>
            </figcaption>
          </figure>
        </section>

        <section id="scenarios" className="lab-section" aria-labelledby="lab-title">
          <div className="lab-heading">
            <div><h2 id="lab-title">{mode === "demo" ? "Choose a turning point" : "Write a turning point"}</h2></div>
            <div className="mode-switch" role="group" aria-label="Simulation mode">
              <button type="button" aria-pressed={mode === "demo"} onClick={() => changeMode("demo")}>Guided scenarios</button>
              <button type="button" aria-pressed={mode === "live"} onClick={() => changeMode("live")}>Live AI</button>
            </div>
          </div>

          {mode === "demo" ? (
            <div className="lab-grid">
              <div className="scenario-picker" role="group" aria-label="Historical scenarios">
                {SCENARIOS.map((item) => (
                  <button type="button" className="scenario-option" key={item.id} aria-pressed={scenario.id === item.id} onClick={() => selectScenario(item.id)}>
                    <span><small>{item.period}</small><strong>{item.title}</strong></span>
                    <span className="scenario-arrow" aria-hidden="true">↗</span>
                  </button>
                ))}
              </div>
              <article className="scenario-detail">
                <p className="eyebrow">{scenario.period}</p>
                <h3>{scenario.question}</h3>
                <div className="baseline">
                  <p><strong>Historical context</strong>{scenario.context} <a href={scenario.source.url}>{scenario.source.label} ↗</a></p>
                  <p><strong>What changes</strong>{scenario.divergence}</p>
                </div>
                <div className="run-controls">
                  <label>Approach
                    <select value={strategy} onChange={(event) => { setStrategy(event.target.value as Strategy); setDemoResult(null); }}>
                      <option value="diplomatic">Diplomatic</option>
                      <option value="competing">Competitive</option>
                    </select>
                  </label>
                  <label>Turns
                    <select value={demoTurns} onChange={(event) => { setDemoTurns(Number(event.target.value)); setDemoResult(null); }}>
                      {Array.from({ length: MAX_DEMO_TURNS }, (_, index) => (
                        <option key={index + 1} value={index + 1}>{index + 1}</option>
                      ))}
                    </select>
                  </label>
                  <button type="button" className="primary-button" onClick={runDemo}>Run scenario <span aria-hidden="true">→</span></button>
                </div>
              </article>
            </div>
          ) : (
            <div className="live-card">
              <p className="live-note">{available === null ? "Checking the live simulator…" : available ? "Create a scenario from your own historical question. Results are fictional." : "Live AI is unavailable. You can still run any guided scenario."}</p>
              {available && <Link className="text-link history-link" href="/history">Previous live simulations</Link>}
              <form onSubmit={(event) => { event.preventDefault(); if (available && question.trim().length >= 10 && activity === "idle") void prepareLive(); }}>
                <label htmlFor="live-question">Your historical question</label>
                <textarea id="live-question" required minLength={10} maxLength={1000} placeholder={scenario.question} value={question} disabled={activity !== "idle"} onChange={(event) => { setQuestion(event.target.value); setDraft(null); setError(""); setLiveReport(null); setCompletedTurns([]); }} />
                <div className="run-controls">
                  <label>Turns
                    <select value={liveTurns} disabled={activity !== "idle"} onChange={(event) => { setLiveTurns(Number(event.target.value)); setDraft(null); setError(""); setLiveReport(null); setCompletedTurns([]); }}>
                      {[1, 2, 3, 4, 5, 6].map((turn) => <option key={turn} value={turn}>{turn}</option>)}
                    </select>
                  </label>
                  <button className="primary-button" disabled={!available || question.trim().length < 10 || activity !== "idle"}>Prepare cast <span aria-hidden="true">→</span></button>
                </div>
              </form>
              {draft && (
                <section className="cast" aria-labelledby="cast-title">
                  <h3 id="cast-title">Cast</h3>
                  <div className="cast-grid">
                    {draft.actors.map((actor) => (
                      <article key={actor.name}><h4>{actor.name}</h4><p>{actor.role}</p><p>{actor.motivation}</p></article>
                    ))}
                  </div>
                  <button type="button" className="primary-button" disabled={activity !== "idle" || !!liveReport} onClick={() => void startLive()}>Run live simulation <span aria-hidden="true">→</span></button>
                </section>
              )}
              {status && <p className="status" role="status">{status}</p>}
              {error && <p className="error" role="alert">{error}</p>}
              {activity === "running" && completedTurns.length > 0 && <LiveTimeline timeline={completedTurns} />}
            </div>
          )}
        </section>

        {((mode === "demo" && demoResult) || (mode === "live" && liveReport)) && (
          <section ref={output} tabIndex={-1} className="report-section" aria-label="Simulation result">
            {mode === "demo" && demoResult && <DemoReport result={demoResult} />}
            {mode === "live" && liveReport && <LiveReport report={liveReport.report} id={liveReport.id} />}
          </section>
        )}
      </main>

      <footer className="site-footer">
        <div className="shell footer-inner">
          <Link className="wordmark" href="/"><span className="brand-icon" aria-hidden="true">✦</span> Historai</Link>
          <p>Alternate timelines are fictional.</p>
        </div>
      </footer>
    </div>
  );
}
