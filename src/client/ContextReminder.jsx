/**
 * The reminder seat: an invisible composer-dock entry that watches one
 * Session's turn boundary and its context occupancy.
 *
 * A turn has finished when the Session stops running. The seat only reacts
 * after it has observed a turn run, so merely opening an old conversation
 * raises nothing by itself. Occupancy comes from the same `contextPressure`
 * projection the composer's ring draws, so the figure in the dialog and the
 * figure on screen cannot disagree. The ladder itself is the profile's: it
 * arrives through Settings, and the seat judges nothing until it has arrived.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives'
import { contextSnapshot, dueReminder, occupancyPercent, sameContext } from './reminder.js'

/**
 * The reminder seat.
 * @param props - the Session slot's standard props: `sessionId`, `useSession`
 * and `useProjection`, the bound `t` seat, and the injected `compact` action
 * and `limits` reader.
 * @returns the dialog while one is due; nothing the rest of the time.
 */
export function ContextReminder({ sessionId, t, useSession, useProjection, compact, limits }) {
  const running = useSession(snapshot => snapshot.running)
  const pressure = useProjection('contextPressure')
  const percent = occupancyPercent(pressure)
  const [reminder, setReminder] = useState(null)
  const [compacting, setCompacting] = useState(false)
  const [failure, setFailure] = useState(null)
  // Null until the profile's ladder is read: judging a frame against the
  // defaults first could raise a level the profile does not use.
  const [ladder, setLadder] = useState(null)
  // Only a turn boundary this seat actually saw may raise a reminder; a
  // conversation resumed at 60% is not a fresh reason to interrupt.
  const sawTurn = useRef(false)
  const latest = useRef(percent)
  latest.current = percent
  // Whether the dialog is on screen, read by a compaction that settles after
  // the user dismissed it. Closing is always allowed: the command's outcome is
  // recorded in the conversation either way.
  const visible = useRef(false)
  visible.current = reminder !== null

  useEffect(() => {
    let live = true
    limits().then((value) => { if (live) setLadder(value) })
    return () => { live = false }
  }, [limits])

  useEffect(() => {
    if (ladder === null) return
    if (running) {
      sawTurn.current = true
      return
    }
    if (!sawTurn.current) return
    const due = dueReminder(sessionId, latest.current, ladder)
    if (due === null) return
    setReminder({ ...due, context: contextSnapshot(pressure) })
    setFailure(null)
  }, [running, percent, sessionId, ladder, pressure])

  const close = useCallback(() => {
    setReminder(null)
    setFailure(null)
  }, [])

  const compress = useCallback(async () => {
    if (reminder === null || compacting) return
    // Another terminal may already have compacted or changed the context since
    // this dialog was raised. Confirming the stale offer is "Later": the dialog
    // closes and no command is sent, so the context cannot be compacted twice.
    if (!sameContext(reminder.context, contextSnapshot(pressure))) {
      close()
      return
    }
    setCompacting(true)
    setFailure(null)
    const error = await compact(sessionId)
    setCompacting(false)
    // Dismissed while the compaction was in flight: /compact still finished,
    // and its outcome is already a node in the conversation.
    if (!visible.current) return
    if (error === null) setReminder(null)
    else setFailure(error)
  }, [close, compact, compacting, pressure, reminder, sessionId])

  if (reminder === null) return null

  return (
    <Modal
      open
      tone="warning"
      title={t('reminder.title', { percent: reminder.percent })}
      description={t('reminder.description')}
      closeLabel={t('reminder.close')}
      onClose={close}
      footer={(
        <>
          {/* "Not now" answers the offer, and the offer is gone once compaction
              started; dismissing the dialog itself stays available everywhere. */}
          <Button variant="outline" onClick={close} disabled={compacting} data-modal-autofocus>
            {t('reminder.later')}
          </Button>
          <Button variant="primary" onClick={compress} disabled={compacting}>
            {compacting ? t('reminder.compacting') : t('reminder.compact')}
          </Button>
        </>
      )}
    >
      {failure !== null && (
        <p
          style={{
            margin: 0,
            color: 'var(--dsw-alias-state-error-primary)',
            fontSize: 13,
            lineHeight: '20px',
          }}
        >
          {t('reminder.failed', { reason: failure.message ?? t('reminder.unknownCommand') })}
        </p>
      )}
    </Modal>
  )
}
