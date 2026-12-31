/**
 * Reminder levels and the per-Session latch that keeps one level to one dialog.
 *
 * Occupancy starts to matter at the configured start — 25% unless the profile
 * says otherwise — and then again every further step, ten points by default
 * (35, 45, …). "Later" only silences the level that was shown: the next level
 * still raises a fresh reminder. Falling back below the start — a compaction,
 * a new Session, a cleared history — releases the latch, so climbing back up
 * starts the ladder over.
 *
 * Pure data and arithmetic: no React, no DOM, so the ladder can be tested
 * without a browser.
 */

/** The start used when the profile does not override it. */
export const DEFAULT_START_PERCENT = 25

/** The step used when the profile does not override it. */
export const DEFAULT_STEP_PERCENT = 10

/** The ladder used when the profile offers no usable settings. */
export const DEFAULT_LIMITS = Object.freeze({
  startPercent: DEFAULT_START_PERCENT,
  stepPercent: DEFAULT_STEP_PERCENT,
})

/**
 * The ladder step a given occupancy belongs to.
 *
 * Steps are counted from the start rather than from zero, so a start that is
 * not a multiple of the step still produces a ladder that begins exactly at
 * the start.
 * @param {number} percent - integer occupancy, 0 to 100.
 * @param {{ startPercent: number, stepPercent: number }} [limits] - the ladder in force.
 * @returns {number | null} the step, or null below the start.
 */
export function reminderLevel(percent, limits = DEFAULT_LIMITS) {
  if (!Number.isFinite(percent) || percent < limits.startPercent) return null
  return limits.startPercent
    + Math.floor((percent - limits.startPercent) / limits.stepPercent) * limits.stepPercent
}

/** Highest level already shown, per Session. Module-scoped: one latch for every mount. */
const latches = new Map()

/**
 * How many Sessions keep a latch. A page can open many conversations over its
 * lifetime and only the ones still on screen matter, so the map is a cache with
 * a ceiling rather than a record that grows forever.
 */
const MAX_LATCHED_SESSIONS = 64

/**
 * Record the level shown for one Session, keeping the map bounded.
 * @param {string} sessionId - Session identity.
 * @param {number} level - the level just shown.
 */
function latch(sessionId, level) {
  latches.delete(sessionId)
  latches.set(sessionId, level)
  while (latches.size > MAX_LATCHED_SESSIONS) {
    latches.delete(latches.keys().next().value)
  }
}

/**
 * Forget one Session's latch.
 * @param {string} sessionId - Session identity.
 */
function forget(sessionId) {
  latches.delete(sessionId)
}

/**
 * Decide whether this check raises a reminder, latching the level when it does.
 * Latching on raise — not on dismissal — is what keeps a dialog from reopening
 * on every projection frame while the same level is on screen.
 * @param {string} sessionId - Session identity.
 * @param {number | null} percent - occupancy just read, or null while unknown.
 * @param {{ startPercent: number, stepPercent: number }} [limits] - the ladder in force.
 * @returns {{ level: number, percent: number } | null} the reminder to show.
 */
export function dueReminder(sessionId, percent, limits = DEFAULT_LIMITS) {
  if (percent === null) return null
  const level = reminderLevel(percent, limits)
  if (level === null) {
    forget(sessionId)
    return null
  }
  const shown = latches.get(sessionId) ?? null
  if (shown !== null && level <= shown) return null
  latch(sessionId, level)
  return { level, percent }
}

/**
 * Occupancy exactly as the composer's ring reports it: the projection's
 * projected figure when present, rounded to whole percent and capped at 100.
 * @param {{ projectedTokens?: number, pressureTokens?: number, contextWindow?: number } | undefined} pressure
 * - the `contextPressure` projection value.
 * @returns {number | null} occupancy, or null until both sides are known.
 */
export function occupancyPercent(pressure) {
  const used = pressure?.projectedTokens ?? pressure?.pressureTokens
  if (used === undefined || pressure?.contextWindow === undefined || pressure.contextWindow <= 0) return null
  return Math.min(100, Math.round(used / pressure.contextWindow * 100))
}

/**
 * The figures of a `contextPressure` value that identify the context a
 * reminder was raised for. Appending a message, pruning, or compacting moves
 * at least one of them, so a later equal tuple means the offer still describes
 * the same context.
 * @param {{ projectedTokens?: number, pressureTokens?: number, contextWindow?: number } | undefined} pressure
 * - the `contextPressure` projection value.
 * @returns {{ projectedTokens: number | null, pressureTokens: number | null, contextWindow: number | null } | null}
 * the identity, or null until the projection is known.
 */
export function contextSnapshot(pressure) {
  if (pressure === undefined || pressure === null) return null
  return {
    projectedTokens: pressure.projectedTokens ?? null,
    pressureTokens: pressure.pressureTokens ?? null,
    contextWindow: pressure.contextWindow ?? null,
  }
}

/**
 * Whether the context a reminder was raised for is still the one on screen.
 * @param {{ projectedTokens: number | null, pressureTokens: number | null, contextWindow: number | null } | null} captured
 * - the snapshot taken when the reminder was raised.
 * @param {{ projectedTokens: number | null, pressureTokens: number | null, contextWindow: number | null } | null} current
 * - the snapshot read at confirmation.
 * @returns {boolean} true only when both snapshots are known and equal.
 */
export function sameContext(captured, current) {
  if (captured === null || current === null) return false
  return captured.projectedTokens === current.projectedTokens
    && captured.pressureTokens === current.pressureTokens
    && captured.contextWindow === current.contextWindow
}
