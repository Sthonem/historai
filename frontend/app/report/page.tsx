"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ApiError, getReport } from "../lib/api";
import type { ActorCard, Report } from "../lib/types";

const HistoryMap = dynamic(() => import("../components/HistoryMap"), {
  ssr: false,
  loading: () => <p role="status">Loading map…</p>,
});

function FactionBalance({ actors }: { actors: ActorCard[] }) {
  const factions = new Map<string, number>();
  for (const actor of actors) {
    const faction = actor.faction || "Independent";
    factions.set(faction, (factions.get(faction) ?? 0) + actor.influence);
  }
  const rows = [...factions].sort((a, b) => b[1] - a[1]);
  if (rows.length === 0) return null;
  return (
    <section className="report-block">
      <h2>Influence by faction</h2>
      <ul className="faction-bars">
        {rows.map(([faction, influence]) => (
          <li key={faction}>
            <span>{faction} · {influence}</span>
            <meter aria-label={`${faction} influence`} min={0} max={Math.max(1, rows[0][1])} value={influence} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ReportContent({ id }: { id: string }) {
  const [report, setReport] = useState<Report | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let retry: ReturnType<typeof setTimeout> | undefined;
    let attempts = 0;

    async function fetchReport() {
      try {
        const result = await getReport(id, controller.signal);
        if (!controller.signal.aborted) setReport(result);
      } catch (cause) {
        if (controller.signal.aborted) return;
        if (cause instanceof ApiError && cause.status === 425 && attempts < 24) {
          attempts += 1;
          retry = setTimeout(fetchReport, 5000);
          return;
        }
        setError(cause instanceof Error ? cause.message : "The report could not load.");
      }
    }

    void fetchReport();
    return () => {
      controller.abort();
      clearTimeout(retry);
    };
  }, [id]);

  if (error) return <p role="alert" className="error">{error}</p>;
  if (!report) return <p role="status">Loading report…</p>;

  const factions = report.map_data?.factions ?? [];
  const countries = factions.reduce((count, faction) => count + faction.countries.length, 0);
  const canMap = factions.length >= 2 && countries >= 4;

  return (
    <article className="report-section">
      <p className="eyebrow">AI-generated fiction</p>
      <h1 className="document-title">{report.question}</h1>
      <p className="report-summary">{report.narrative}</p>
      {canMap ? (
        <section className="report-block">
          <h2>Territorial control</h2>
          <p className="report-summary">Fictional claims shown on a modern base map.</p>
          <HistoryMap mapData={report.map_data} />
        </section>
      ) : <FactionBalance actors={report.actor_cards} />}
      {report.actor_cards.length > 0 && (
        <section className="report-block cast">
          <h2>Key actors</h2>
          <div className="cast-grid">
            {report.actor_cards.map((actor) => (
              <article key={`${actor.name}-${actor.faction}`}>
                <h3>{actor.name}</h3>
                <p>{actor.role} · {actor.faction}</p>
                <p>{actor.summary}</p>
              </article>
            ))}
          </div>
        </section>
      )}
      {report.timeline.length > 0 && (
        <section className="report-block">
          <h2>Timeline</h2>
          <div className="timeline">
            {report.timeline.map((turn) => (
              <article className="timeline-entry" key={turn.turn}>
                <span className="timeline-number" aria-hidden="true">{turn.turn}</span>
                <div>
                  <h3>Turn {turn.turn}</h3>
                  {turn.event && <p>{turn.event}</p>}
                  <ul>
                    {Object.entries(turn.decisions).map(([actor, decision]) => (
                      <li key={actor}><strong>{actor}</strong><span>{decision}</span></li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </article>
  );
}

function ReportRoute() {
  const id = useSearchParams().get("id");
  return id ? <ReportContent key={id} id={id} /> : <p>No simulation was selected.</p>;
}

export default function ReportPage() {
  return (
    <div className="historai">
      <header className="site-header">
        <div className="shell header-inner">
          <Link className="wordmark" href="/"><span className="brand-icon" aria-hidden="true">✦</span> Historai</Link>
          <Link className="text-link" href="/history">Live history</Link>
        </div>
      </header>
      <main className="shell report-shell">
        <Suspense fallback={<p role="status">Loading report…</p>}><ReportRoute /></Suspense>
      </main>
    </div>
  );
}
