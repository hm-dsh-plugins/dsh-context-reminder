// Probe: the dated version scheme. Runs the real script against a copy of the
// manifest and lock file in the OS temp directory (the repository is not
// touched), then reports whether the produced version is a valid semver
// version and what the DATED matcher does with the same-day increment.
import assert from 'node:assert/strict'
import { copyFile, mkdir, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { bumpVersion, nextVersion, today } from '../../../scripts/bump-version.mjs'

// A strictly valid semver core forbids leading zeros in numeric identifiers
// (semver.org #9/#2); npm itself cleans `2026.12.04-1` to `2026.12.4-1`.
function semverProblems(version) {
  const problems = []
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?(?:\+[0-9A-Za-z.-]+)?$/.exec(version)
  if (match === null) return ['not a semver version at all']
  for (const [label, part] of [['major', match[1]], ['minor', match[2]], ['patch', match[3]]]) {
    if (/^0\d/.test(part)) problems.push(`${label} "${part}" has a leading zero`)
  }
  return problems
}

const REPO = new URL('../../../', import.meta.url)
const work = join(tmpdir(), 'dsh-cr-bump-probe')
await rm(work, { recursive: true, force: true })
await mkdir(work, { recursive: true })
await copyFile(new URL('package.json', REPO), join(work, 'package.json'))
await copyFile(new URL('package-lock.json', REPO), join(work, 'package-lock.json'))

const before = JSON.parse(await readFile(join(work, 'package.json'), 'utf8')).version
// The real bump, with the real clock (2026-12-04 in this environment).
const bumped = await bumpVersion(work)
const manifestAfter = JSON.parse(await readFile(join(work, 'package.json'), 'utf8'))
const lockAfter = JSON.parse(await readFile(join(work, 'package-lock.json'), 'utf8'))

const report = {
  clockToday: today(),
  versionBeforeBump: before,
  versionAfterBump: bumped,
  manifestAndLockAgree: manifestAfter.version === bumped && lockAfter.version === bumped,
  semverProblems: semverProblems(bumped),
  // The same package bumped twice on one day must move to -2.
  nextBumpSameDay: nextVersion(bumped, today()),
  // A manifest that already carries the npm-normalized (unpadded) form.
  bumpFromUnpaddedSameDay: nextVersion('2026.12.4-1', '2026.12.04'),
  // A padded day and an unpadded day never compare equal.
  paddedVersusUnpadded: nextVersion('2026.12.04-1', '2026.12.4'),
}
assert.equal(report.manifestAndLockAgree, true)
console.log(JSON.stringify(report, null, 2))
console.log('version probe OK')