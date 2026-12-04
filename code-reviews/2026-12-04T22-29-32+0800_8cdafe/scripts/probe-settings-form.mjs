// Probe: does the host half's Config (built with the plugin's own
// @deepseek-ai/schemastery 3.19.0) produce a settings form the DSH settings
// service (@deepseek-ai/dsh-settings, vendored schemastery 3.20.0-alpha.2)
// can project?  The three projection helpers below are copied verbatim from
// packages/settings/settings/src/schema.ts so the probe runs the real logic,
// with DSH's own schemastery/cosmokit instances loaded from the checkout's
// vendor/ workspace.
import assert from 'node:assert/strict'

const REPO = 'file:///S:/local/repos/dsh-plugins/dsh-context-reminder'
const DSH = 'file:///S:/local/app/deepseek-harness/content'

const { default: dshSchema } = await import(`${DSH}/vendor/schemastery/lib/index.mjs`)
const { isVolatile: dshIsVolatile } = await import(`${DSH}/vendor/cosmokit/lib/index.js`)
const { default: pluginSchema } = await import(`${REPO}/node_modules/@deepseek-ai/schemastery/lib/index.mjs`)
const { isVolatile: pluginIsVolatile } = await import(`${REPO}/node_modules/@deepseek-ai/cosmokit/lib/index.js`)
// Importing the shipped host half is what the Loader does.
const { Config } = await import(`${REPO}/lib/index.js`)

// --- packages/settings/settings/src/schema.ts, copied verbatim ---------------
function plainConfig(value) {
  if (dshIsVolatile(value)) return plainConfig(value.get())
  if (Array.isArray(value)) return value.map(plainConfig)
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, plainConfig(child)]))
  }
  return value
}

// DSH's redactSecrets(schema, value): no role('secret') field exists here,
// so it detaches nothing and the value passes through unchanged.
function redactSecrets(_schema, value) { return { value } }

function plainSchema(schema) {
  const result = new dshSchema(schema.toJSON())
  const walk = (node) => {
    delete node.meta.volatile
    if (node.meta.role === 'secret') { delete node.meta.default; delete node.meta.required }
    else if (node.meta.default !== undefined) node.meta.default = redactSecrets(node, node.meta.default).value
    for (const child of Object.values(node.dict ?? {})) walk(child)
    if (node.inner) walk(node.inner)
    for (const child of node.list ?? []) walk(child)
  }
  walk(result)
  return result
}

function volatileForm(schema) {
  if (schema.meta.volatile) return plainSchema(schema)
  if (schema.type === 'object') {
    const dict = Object.fromEntries(Object.entries(schema.dict ?? {}).flatMap(([key, child]) => {
      const field = volatileForm(child)
      return field === undefined ? [] : [[key, field]]
    }))
    return Object.keys(dict).length === 0 ? undefined : dshSchema.object(dict)
  }
  return undefined
}

function projectForm(schema, value) {
  if (schema.type === 'object' && value !== null && typeof value === 'object') {
    return Object.fromEntries(Object.entries(schema.dict ?? {}).flatMap(([key, child]) => {
      const field = Reflect.get(value, key)
      return field === undefined ? [] : [[key, projectForm(child, field)]]
    }))
  }
  return value
}
// -----------------------------------------------------------------------------

const report = {}

report.schemaInstance = {
  fromPluginCopy: Object.getPrototypeOf(Config) === pluginSchema.prototype,
  fromDshCopy: Object.getPrototypeOf(Config) === dshSchema.prototype,
}
assert.equal(report.schemaInstance.fromPluginCopy, true, 'Config must come from the plugin copy')
assert.equal(report.schemaInstance.fromDshCopy, false, 'Config must NOT be the DSH instance')

// The Loader resolves an entry without `config:` by passing {} (schema default).
const resolvedDefault = Config({})
const resolvedUser = Config({ startPercent: 40, stepPercent: 5 })
report.volatileRefs = {
  defaultIsVolatileForDsh: dshIsVolatile(resolvedDefault.startPercent) && dshIsVolatile(resolvedDefault.stepPercent),
  defaultIsVolatileForPlugin: pluginIsVolatile(resolvedDefault.startPercent),
  defaultSnapshot: resolvedDefault.startPercent.get(),
}
assert.equal(report.volatileRefs.defaultIsVolatileForDsh, true, 'cross-copy volatile protocol (Symbol.for) must work')
assert.equal(report.volatileRefs.defaultSnapshot, 25)

const form = volatileForm(Config)
assert.notEqual(form, undefined, 'settings must see a volatile form for this entry')
report.form = {
  type: form.type,
  fields: Object.keys(form.dict ?? {}),
  fieldMeta: Object.fromEntries(Object.entries(form.dict ?? {}).map(([k, node]) => [k, {
    type: node.type, min: node.meta.min, max: node.meta.max, step: node.meta.step,
    default: node.meta.default, volatile: node.meta.volatile,
  }])),
}
assert.deepEqual(report.form.fields, ['startPercent', 'stepPercent'])
assert.equal(report.form.fieldMeta.startPercent.volatile, undefined)

// The wire value: exactly what SettingsController.describe hands the browser.
const value = projectForm(form, plainConfig(resolvedDefault))
const valueUser = projectForm(form, plainConfig(resolvedUser))
report.describeValue = { default: value, user: valueUser }
assert.deepEqual(value, { startPercent: 25, stepPercent: 10 })
assert.deepEqual(valueUser, { startPercent: 40, stepPercent: 5 })

// The wire schema: JSON round trip, then rehydrate on the browser side.
const wire = JSON.parse(JSON.stringify(form.toJSON()))
const rehydrated = new dshSchema(wire)
report.wireSchema = {
  jsonKeys: Object.keys(wire),
  fieldDefaults: Object.fromEntries(Object.entries(rehydrated.dict ?? {}).map(([k, node]) => [k, node.meta.default])),
  valueAfterRehydrate: projectForm(rehydrated, plainConfig(resolvedUser)),
}
assert.deepEqual(report.wireSchema.valueAfterRehydrate, { startPercent: 40, stepPercent: 5 })

// Range enforcement: a settings write outside min/max never reaches describe.
const rejects = (patch) => { try { Config(patch); return false } catch { return true } }
report.outOfRangeRejectedByHostSchema = {
  zeroStart: rejects({ startPercent: 0 }),
  overMax: rejects({ startPercent: 100 }),
  fractional: rejects({ startPercent: 33.6 }),
  badStep: rejects({ stepPercent: 51 }),
}
assert.deepEqual(report.outOfRangeRejectedByHostSchema,
  { zeroStart: true, overMax: true, fractional: true, badStep: true })

console.log(JSON.stringify(report, null, 2))
console.log('settings-form probe OK')