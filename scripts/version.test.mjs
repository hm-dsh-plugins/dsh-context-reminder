/**
 * Checks the dated version scheme without touching the repository: the pure
 * parts of `bump-version.mjs` against fixed clocks.
 *
 * The shape is `yyyy-MM-dd-x`, zero-padded and hyphen-separated. That is not a
 * semver version, and the last check says so on purpose: the plugin is
 * distributed through git, so `npm publish` refusing the string is a known
 * consequence rather than an oversight.
 */
import assert from 'node:assert/strict'

import { nextVersion, today } from './bump-version.mjs'

/** Strict semver, used to prove the scheme is deliberately not one. */
const SEMVER = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*)?$/

// Single-digit months and days are padded.
assert.equal(today(new Date(2026, 11, 5)), '2026-12-05')
assert.equal(today(new Date(2026, 0, 1)), '2026-01-01')
assert.equal(today(new Date(2026, 10, 24)), '2026-11-24')

// Same day continues the count; another day starts it over.
assert.equal(nextVersion('2026-12-05-1', '2026-12-05'), '2026-12-05-2')
assert.equal(nextVersion('2026-12-05-3', '2026-12-06'), '2026-12-06-1')
assert.equal(nextVersion('2026-12-09-9', '2026-12-05'), '2026-12-05-1')

// Versions from the earlier schemes start the day's count over.
assert.equal(nextVersion('2026.12.4-1', '2026-12-05'), '2026-12-05-1')
assert.equal(nextVersion('0.1.1', '2026-12-05'), '2026-12-05-1')

// Deliberately not semver: `npm publish` rejects it, `npm pack` and a git or
// `link:` install do not. See the README section "版本号".
assert.equal(SEMVER.test(nextVersion('2026-12-05-1', '2026-12-05')), false)

console.log('version OK — dates are padded, the count resets each day')