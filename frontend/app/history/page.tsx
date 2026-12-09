"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { listSimulations } from "../lib/api";
import type { SimulationStatus, SimulationSummary } from "../lib/types";

const STATUS_LABEL: Record<SimulationStatus, string> = {
  pending: "Draft",
  running: "Running",
  done: "Complete",
  error: "Failed",
};

export default function HistoryPage() {
  const [items, setItems] = useState<SimulationSummary[] | null>(null);
  const [filter, setFilter] = useState<SimulationStatus | "all">("all");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void listSimulations().then(({ items }) => {
      if (active) setItems(items);
    }).catch((cause) => {
      if (active) setError(cause instanceof Error ? cause.message : "History could not load.");
    });
    return () => { active = false; };
  }, []);

  const visible = items?.filter((simulation) => filter === "all" || simulation.status === filter);

  return (
    <div className="historai">
      <header className="site-header">
        <div className="shell header-inner">
          <Link className="wordmark" href="/"><span className="brand-icon" aria-hidden="true">✦</span> Historai</Link>
          <Link className="text-link" href="/">Back to the lab</Link>
        </div>
      </header>
      <main className="shell report-shell">
        <section className="report-section">
          <h1 className="document-title">Live simulation history</h1>
          <label className="history-filter">Status
            <select value={filter} onChange={(event) => setFilter(event.target.value as typeof filter)}>
              <option value="all">All statuses</option>
              {Object.entries(STATUS_LABEL).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
            </select>
          </label>
          {error && <p role="alert" className="error">{error}</p>}
          {!items && !error && <p role="status">Loading history…</p>}
          {visible?.length === 0 && <p>No simulations match this status.</p>}
          {visible && visible.length > 0 && (
            <ul className="history-list">
              {visible.map((simulation) => (
                <li key={simulation.id}>
                  <div>
                    <h2>{simulation.question}</h2>
                    <p>{STATUS_LABEL[simulation.status]} · {simulation.turns} {simulation.turns === 1 ? "turn" : "turns"}</p>
                    {simulation.error && <p className="error">{simulation.error}</p>}
                  </div>
                  {simulation.status === "done" && (
                    <Link className="text-link" href={`/report?id=${encodeURIComponent(simulation.id)}`} aria-label={`Open report: ${simulation.question}`}>Open report ↗</Link>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  );
}
