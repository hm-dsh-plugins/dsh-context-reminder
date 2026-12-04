/**
 * Host half of `dsh-context-reminder`.
 *
 * Nothing runs here at request time. This half exists to own the ladder's two
 * settings: declaring them as volatile Config is what puts them on the
 * profile's settings page, and it is also what the browser half reads back
 * through `settings.describe`. Without this declaration the reminder would be
 * fixed at build time and there would be nothing to configure.
 */
import z from '@deepseek-ai/schemastery'

import { PLUGIN_NAME } from './plugin.js'

export const name = PLUGIN_NAME

/** The ladder: where it starts, and how far apart its steps are. */
export const Config = z.object({
  startPercent: z.number().min(1).max(99).step(1).default(25).volatile(),
  stepPercent: z.number().min(1).max(50).step(1).default(10).volatile(),
})

/** No host-side work: the seat lives in the browser. */
export function apply() {}
