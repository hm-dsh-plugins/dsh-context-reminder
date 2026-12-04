/**
 * Checks the dated version scheme without touching the repository: the pure
 * parts of `bump-version.mjs` against fixed clocks, and the result against a
 * strict semver pattern.
 *
 * The dates here are the ones that used to break: the 4th and the 5th of a
 * month are where zero padding turned `2026.12.4` into `2026.12.04`, which is
 * not a semver version at all.
 */
import assert from 'node:assert/strict'

import { nextVersion, today } from './bump-version.mjs'

/** Strict semver: numeric identifiers carry no leading zeros. */
const SEMVER = /^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)(?:-(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*)?$/

// The day is written the way semver reads it: no padding.
assert.equal(today(new Date(2026, 11, 5)), '2026.12.5')
assert.equal(today(new Date(2026, 0, 1)), '2026.1.1')
assert.equal(today(new Date(2026, 10, 24)), '2026.11.24')

// Same day continues the count; another day starts it over.
assert.equal(nextVersion('2026.12.4-1', '2026.12.4'), '2026.12.4-2')
assert.equal(nextVersion('2026.12.5-3', '2026.12.4'), '2026.12.4-1')
assert.equal(nextVersion('2026.11.24-1', '2026.12.4'), '2026.12.4-1')
assert.equal(nextVersion('0.1.1', '2026.12.4'), '2026.12.4-1')

// A manifest npm already normalized still continues the day's count.
assert.equal(nextVersion('2026.12.4-1', '2026.12.4'), '2026.12.4-2')

// Every version this script can produce is a legal semver version.
for (const day of ['2026.1.1', '2026.2.9', '2026.10.10', '2026.12.31']) {
  for (const current of ['2026.12.4-1', '0.1.1', '2026.1.1-9']) {
    const produced = nextVersion(current, day)
    assert.ok(SEMVER.test(produced), `${produced} is not a semver version`)
  }
}

console.log('version OK — dates are unpadded, every produced version is legal semver')
