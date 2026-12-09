'use client'

import { useEffect, useState } from 'react'

import type { MapData } from '../lib/types'

type CountryPath = { name: string; path: string }

const COLOR_MAP: Record<string, string> = {
  red: '#ef4444',
  blue: '#3b82f6',
  green: '#22c55e',
  yellow: '#eab308',
  purple: '#a855f7',
  orange: '#f97316',
}

const COUNTRY_ALIASES: Record<string, string> = {
  'united states': 'united states of america',
  'usa': 'united states of america',
  'us': 'united states of america',
  'america': 'united states of america',
  'uk': 'united kingdom',
  'great britain': 'united kingdom',
  'britain': 'united kingdom',
  'england': 'united kingdom',
  'türkiye': 'turkey',
  'czechia': 'czech republic',
  'south korea': 'korea, republic of',
  'north korea': "korea, dem. people's rep. of",
  'russia': 'russia',
  'soviet union': 'russia',
  'ussr': 'russia',
  'bosnia and herzegovina': 'bosnia and herz.',
  'congo': 'dem. rep. congo',
  'democratic republic of the congo': 'dem. rep. congo',
  'ivory coast': "côte d'ivoire",
  'cote d ivoire': "côte d'ivoire",
  'east timor': 'timor-leste',
  'myanmar': 'myanmar',
  'burma': 'myanmar',
  'dominican republic': 'dominican rep.',
  'central african republic': 'central african rep.',
  'south sudan': 's. sudan',
  'equatorial guinea': 'eq. guinea',
  'falkland islands': 'falkland is.',
  'solomon islands': 'solomon is.',
}

function normalizeName(name: string): string {
  return COUNTRY_ALIASES[name.trim().toLowerCase()] ?? name.trim().toLowerCase()
}

interface Props {
  mapData: MapData
}

export default function HistoryMap({ mapData }: Props) {
  const [countries, setCountries] = useState<CountryPath[] | null>(null)
  const [failed, setFailed] = useState(false)
  const countryColors = new Map<string, string>()

  useEffect(() => {
    const controller = new AbortController()
    void fetch('/data/country-paths.json', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Could not load country boundaries')
        return response.json() as Promise<CountryPath[]>
      })
      .then(setCountries)
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [])

  for (const faction of mapData.factions) {
    for (const country of faction.countries) {
      countryColors.set(normalizeName(country), COLOR_MAP[faction.color] ?? '#6d6357')
    }
  }

  return (
    <figure className="territory-map">
      {failed ? <p role="status">Country boundaries could not load.</p> : countries ? (
        <svg viewBox="0 0 800 400" role="img" aria-label="Fictional territorial control on a modern world map">
          {countries.map(({ name, path }, index) => (
            <path key={`${name}-${index}`} d={path} fill={countryColors.get(normalizeName(name)) ?? '#d9d0bf'} stroke="#fffaf0" strokeWidth={0.5}>
              <title>{name}</title>
            </path>
          ))}
        </svg>
      ) : <p role="status">Loading country boundaries…</p>}
      <figcaption>
        {mapData.year && <p>Approximate year {mapData.year}</p>}
        <ul>
          {mapData.factions.map((faction) => (
            <li key={faction.name}>
              <span aria-hidden="true" style={{ background: COLOR_MAP[faction.color] ?? '#6d6357' }} />
              {faction.name}
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  )
}
