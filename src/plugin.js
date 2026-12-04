/**
 * The package name, as every part of the plugin states it.
 *
 * One string has to agree in four places: the package manifest, the profile
 * entry that `cordis.patch.yml` inserts, the client bundle id, and the Settings
 * namespace the browser reads back. The first two cannot import it, so
 * `smoke.mjs` checks the patch file against this constant.
 */

export const PLUGIN_NAME = 'dsh-context-reminder'
