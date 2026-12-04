// Probe: ladder arithmetic over the whole declared configuration domain
// (start 1..99, step 1..50) and the settings fallback table.
import assert from 'node:assert/strict'
import { DEFAULT_LIMITS, dueReminder, forgetSession, reminderLevel, shownLevel } from '../../../src/client/reminder.js'
import { limitsFrom } from '../../../src/client/config.js'

// 1. Domain-wide invariants: the rung is the start plus a whole number of
//    steps, never above the occupancy, and null exactly below the start.
let checked = 0
for (let start = 1; start <= 99; start += 1) {
  for (let step = 1; step <= 50; step += 1) {
    const limits = { startPercent: start, stepPercent: step }
    for (let percent = 0; percent <= 100; percent += 1) {
      const level = reminderLevel(percent, limits)
      if (percent < start) {
        assert.equal(level, null, `below start: start=${start} step=${step} p=${percent}`)
        continue
      }
      assert.notEqual(level, null, `at/above start: start=${start} step=${step} p=${percent}`)
      assert.ok(level <= percent, `rung above occupancy: start=${start} step=${step} p=${percent} level=${level}`)
      assert.equal((level - start) % step, 0, `rung off the ladder: ${level}`)
      assert.ok(level >= start, `rung below start: ${level}`)
      assert.ok(level <= 100, `rung above 100: start=${start} step=${step} p=${percent} level=${level}`)
      assert.ok(percent - level < step, `skipped a rung: start=${start} step=${step} p=${percent} level=${level}`)
      checked += 1
    }
  }
}

// 2. The cases the review asked about.
const cases = {
  'default 25/10 at 100': reminderLevel(100, DEFAULT_LIMITS),
  'start 50 step 5 at 49': reminderLevel(49, { startPercent: 50, stepPercent: 5 }),
  'start 50 step 5 at 50': reminderLevel(50, { startPercent: 50, stepPercent: 5 }),
  'start 50 step 5 at 54': reminderLevel(54, { startPercent: 50, stepPercent: 5 }),
  'start 50 step 5 at 55': reminderLevel(55, { startPercent: 50, stepPercent: 5 }),
  'start 50 step 5 at 99': reminderLevel(99, { startPercent: 50, stepPercent: 5 }),
  'start 50 step 5 at 100': reminderLevel(100, { startPercent: 50, stepPercent: 5 }),
  'start 99 step 1 at 100': reminderLevel(100, { startPercent: 99, stepPercent: 1 }),
  'start 95 step 5 at 100': reminderLevel(100, { startPercent: 95, stepPercent: 5 }),
  'start 99 step 50 at 100': reminderLevel(100, { startPercent: 99, stepPercent: 50 }),
  'start 90 step 50 at 100': reminderLevel(100, { startPercent: 90, stepPercent: 50 }),
  'non-finite': reminderLevel(Number.NaN, DEFAULT_LIMITS),
}

// 3. The latch: one dialog per rung, another on the next rung, re-arm below the start.
forgetSession('ladder')
const ladder = { startPercent: 50, stepPercent: 5 }
const raised = []
for (const percent of [49, 50, 52, 54, 55, 60, 61, 90, 100, 100, 49, 50]) {
  const due = dueReminder('ladder', percent, ladder)
  if (due !== null) raised.push([percent, due.level])
}

// 4. Settings fallback table (README '配置' section).
const fallbacks = {
  defaults: limitsFrom(undefined),
  empty: limitsFrom({}),
  missingStep: limitsFrom({ startPercent: 40 }),
  outOfRangeLow: limitsFrom({ startPercent: 0, stepPercent: 0 }),
  outOfRangeHigh: limitsFrom({ startPercent: 200, stepPercent: 999 }),
  wrongType: limitsFrom({ startPercent: '40', stepPercent: null }),
  fractional: limitsFrom({ startPercent: 33.6, stepPercent: 2.4 }),
  nan: limitsFrom({ startPercent: Number.NaN, stepPercent: 5 }),
}

console.log(JSON.stringify({ invariantsChecked: checked, cases, raised, fallbacks, latches: { ladder: shownLevel('ladder') } }, null, 2))
console.log('ladder probe OK')