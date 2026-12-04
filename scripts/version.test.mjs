/**
 * Checks the dated version scheme without touching the repository: the pure
 * parts of `bump-version.mjs` against fixed clocks.
 *
 * The shape is `yyyy.M.d-x`: dots, no zero padding. The last group proves the
 * rejected alternatives really are rejected — the padded and hyphenated forms
 * are not semver, and the index checks versions with `semver.gt`, which throws
 * on a version it cannot parse.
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
assert.equal(nextVersion('2026.12.5-1', '2026.12.5'), '2026.12.5-2')
assert.equal(nextVersion('2026.12.5-3', '2026.12.6'), '2026.12.6-1')
assert.equal(nextVersion('2026.12.9-9', '2026.12.5'), '2026.12.5-1')

// Versions from the earlier schemes start the day's count over.
assert.equal(nextVersion('2026.12.4-1', '2026.12.5'), '2026.12.5-1')
assert.equal(nextVersion('0.1.1', '2026.12.5'), '2026.12.5-1')

// A padded or hyphenated date is not semver, which is why it is not produced.
assert.equal(SEMVER.test('2026.12.05-1'), false)
assert.equal(SEMVER.test('2026-12-05-1'), false)

// Every version this script can produce is a legal semver version.
for (const day of ['2026.1.1', '2026.2.9', '2026.10.10', '2026.12.31']) {
  for (const current of ['2026.12.5-1', '0.1.1', '2026.1.1-9']) {
    const produced = nextVersion(current, day)
    assert.ok(SEMVER.test(produced), `${produced} is not a semver version`)
  }
}

console.log('version OK — dates are unpadded, every produced version is legal semver')