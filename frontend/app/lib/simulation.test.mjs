import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MAX_DEMO_TURNS, SCENARIOS, runSimulation } from './simulation.ts'

test('each demo produces consecutive turns with identified participants', () => {
  assert.equal(new Set(SCENARIOS.map(({ id }) => id)).size, SCENARIOS.length)
  for (const scenario of SCENARIOS) {
    const actorIds = new Set(scenario.actors.map(({ id }) => id))
    for (const strategy of ['diplomatic', 'competing']) {
      const { timeline, report } = runSimulation(scenario.id, MAX_DEMO_TURNS, strategy)
      assert.deepEqual(timeline.map(({ turn }) => turn), [1, 2, 3])
      for (const turn of timeline) {
        assert.ok(turn.decisions.length > 1)
        assert.ok(turn.decisions.every(({ actorId }) => actorIds.has(actorId)))
      }
      assert.equal(report.title, timeline.at(-1)?.title)
      assert.equal(report.consequences.length, timeline.length)
    }
  }
})

test('choices select distinct paths, with reports limited to the chosen horizon', () => {
  for (const { id } of SCENARIOS) {
    const short = runSimulation(id, 1)
    const long = runSimulation(id, MAX_DEMO_TURNS, 'diplomatic')
    const alternate = runSimulation(id, MAX_DEMO_TURNS, 'competing')
    assert.deepEqual(short.timeline, long.timeline.slice(0, 1))
    assert.deepEqual(short.report.consequences, long.report.consequences.slice(0, 1))
    assert.notEqual(short.report.title, long.report.title)
    assert.notDeepEqual(alternate.timeline, long.timeline)
    assert.notDeepEqual(alternate.report, long.report)
  }
})

test('invalid scenarios, turn counts and strategies are rejected', () => {
  const { id } = SCENARIOS[0]
  assert.throws(() => runSimulation('unknown', 1), RangeError)
  for (const turns of [0, 1.5, MAX_DEMO_TURNS + 1, Infinity]) {
    assert.throws(() => runSimulation(id, turns), RangeError)
  }
  assert.throws(() => runSimulation(id, 1, 'unknown'), RangeError)
})
