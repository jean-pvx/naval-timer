import { useEffect, useRef, useState } from 'react'
import {
  ACTIVITY_OPTIONS,
  DURATIONS,
  SESSION_LABELS,
  SESSION_ORDER,
  WORK_SESSIONS_PER_CYCLE,
  usePomodoro,
} from './usePomodoro.js'
import FallingLeaves from './FallingLeaves.jsx'
import { previewLeaves } from './preview.js'
import { FEEDBACK_EMAIL, FEEDBACK_HREF, claimFeedbackAsk, markFeedbackAskClicked } from './feedback.js'
import './App.css'

function formatTime(totalSeconds) {
  const minutes = Math.floor(totalSeconds / 60)
    .toString()
    .padStart(2, '0')
  const seconds = Math.floor(totalSeconds % 60)
    .toString()
    .padStart(2, '0')
  return `${minutes}:${seconds}`
}

// Which of the cycle dots are filled. Once a cycle's quote is unlocked,
// cyclePosition has already wrapped to 0, so all show filled rather than
// reading as "back to zero" until the next Focus session starts.
function getDotStates(cyclePosition, quoteUnlocked) {
  const filledCount = quoteUnlocked ? WORK_SESSIONS_PER_CYCLE : cyclePosition
  return Array.from({ length: WORK_SESSIONS_PER_CYCLE }, (_, i) => i < filledCount)
}

function quoteProgressLabel(cyclePosition, quoteUnlocked) {
  if (quoteUnlocked) return 'Quote unlocked'
  const left = WORK_SESSIONS_PER_CYCLE - cyclePosition
  return `${left} more ${left === 1 ? 'Pomodoro' : 'Pomodoros'} until your next quote`
}

// SVG ring geometry for the countdown progress indicator.
const RING_RADIUS = 132
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS

// Entries logged before durations were stored count as a standard Pomodoro.
const LEGACY_ENTRY_SECONDS = 25 * 60

function summarizeToday(activityLog) {
  const today = new Date().toDateString()
  const totals = Object.fromEntries(ACTIVITY_OPTIONS.map((option) => [option, 0]))
  for (const entry of activityLog) {
    if (new Date(entry.timestamp).toDateString() !== today) continue
    if (!(entry.choice in totals)) continue
    totals[entry.choice] += entry.seconds ?? LEGACY_ENTRY_SECONDS
  }
  return totals
}

function formatDuration(totalSeconds) {
  if (totalSeconds < 60) return `${totalSeconds}s`
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  return hours ? `${hours}h ${minutes}m` : `${minutes}m`
}

// Today's Sell / Build split, with Other and the day's total kept secondary.
// Percentages compare Sell and Build only — Other isn't part of that ratio.
function FocusReport({ activityLog, trackActivity, onToggle }) {
  const totals = summarizeToday(activityLog)
  const total = Object.values(totals).reduce((sum, seconds) => sum + seconds, 0)
  const sellBuild = totals.Sell + totals.Build
  const share = (seconds) => (sellBuild ? Math.round((seconds / sellBuild) * 100) : 0)
  const sellShare = share(totals.Sell)
  const buildShare = sellBuild ? 100 - sellShare : 0

  return (
    <div className="focus-corner">
      {trackActivity && <FocusRecap totals={totals} total={total} sellShare={sellShare} buildShare={buildShare} sellBuild={sellBuild} />}
      {/* Off hides this recap and skips the question after each Pomodoro. */}
      <div className="focus-toggle-row">
        <label className="focus-toggle">
          <input
            type="checkbox"
            role="switch"
            checked={trackActivity}
            aria-describedby="focus-toggle-help"
            onChange={(event) => onToggle(event.target.checked)}
          />
          <span className="focus-toggle-track" aria-hidden="true" />
          Log Sell / Build
        </label>
        <HelpTip id="focus-toggle-help">
          After each Pomodoro you&rsquo;re asked what you did, and your answers add up here.
          Turn it off to skip that question and hide this recap.
        </HelpTip>
      </div>
    </div>
  )
}

// A small "?" with an explanation bubble. Opens on mouse hover, on keyboard
// focus, and on tap (touch screens have no hover); closes on mouse leave,
// blur, Escape or a tap elsewhere. A sibling of the switch's label, not
// inside it, so pressing "?" never flips the switch.
function HelpTip({ id, children }) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const pointerTypeRef = useRef('mouse')

  useEffect(() => {
    if (!open) return undefined
    const onKey = (event) => {
      if (event.key === 'Escape') setOpen(false)
    }
    const onPointerDown = (event) => {
      if (!wrapRef.current?.contains(event.target)) setOpen(false)
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [open])

  return (
    <span className="help-tip" ref={wrapRef}>
      <button
        type="button"
        className="help-tip-button"
        aria-label="What does Log Sell / Build do?"
        aria-describedby={id}
        aria-expanded={open}
        onPointerDown={(event) => {
          pointerTypeRef.current = event.pointerType
        }}
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') setOpen(true)
        }}
        onPointerLeave={(event) => {
          if (event.pointerType === 'mouse') setOpen(false)
        }}
        // Mouse users already see it from hovering; a click there must not
        // close it again. A tap toggles it.
        onClick={() => {
          if (pointerTypeRef.current !== 'mouse') setOpen((wasOpen) => !wasOpen)
          pointerTypeRef.current = 'mouse'
        }}
        onFocus={(event) => {
          if (event.target.matches(':focus-visible')) setOpen(true)
        }}
        onBlur={() => setOpen(false)}
      >
        ?
      </button>
      <span id={id} role="tooltip" className={`help-tip-bubble ${open ? 'help-tip-open' : ''}`}>
        {children}
      </span>
    </span>
  )
}

// Shown from the first visit, zeros included, so people see what the
// Sell / Build question feeds before they're ever asked it.
function FocusRecap({ totals, total, sellShare, buildShare, sellBuild }) {
  return (
    <aside className="focus-report" aria-label="Your day in focus">
      <p className="focus-report-title">Your day in focus</p>
      <div className="focus-bar" aria-hidden="true">
        {sellBuild > 0 && (
          <>
            <span className="focus-bar-segment focus-sell" style={{ width: `${sellShare}%` }} />
            <span className="focus-bar-segment focus-build" style={{ width: `${buildShare}%` }} />
          </>
        )}
      </div>
      {/* Sell and Build sit at the two ends of the bar they describe. */}
      <p className="focus-shares">
        <span className="focus-text-sell">Sell · {sellShare}%</span>
        <span className="focus-text-build">Build · {buildShare}%</span>
      </p>
      <ul className="focus-times">
        <li>
          Sell <span>{formatDuration(totals.Sell)}</span>
        </li>
        <li>
          Build <span>{formatDuration(totals.Build)}</span>
        </li>
        <li>
          Other <span>{formatDuration(totals.Other)}</span>
        </li>
        <li className="focus-times-total">
          Total <span>{formatDuration(total)}</span>
        </li>
      </ul>
    </aside>
  )
}
// Always-there signature: bottom-left on wide screens, in the flow under
// the day report on narrow ones. Disclaimer first, then "Feedback at" + the address
// as plain selectable text: no mailto, no copy shortcut.
function FeedbackLink() {
  return (
    <div className="feedback-link">
      <p className="site-disclaimer">Fan project</p>
      <p className="feedback-link-line">
        Feedback at <span className="feedback-link-address">{FEEDBACK_EMAIL}</span>
      </p>
    </div>
  )
}

export default function App() {
  const {
    sessionType,
    timeLeft,
    isRunning,
    cyclePosition,
    lastCompletedSession,
    toastPhase,
    eyesOpen,
    quoteUnlocked,
    start,
    pause,
    selectSession,
    logActivity,
    dismissToast,
    rewardQuote,
    activityLog,
    trackActivity,
    setTrackActivity,
  } = usePomodoro()

  // ?leaves=1 previews the leaves without finishing a cycle (see preview.js).
  const [forceLeaves] = useState(previewLeaves)

  const progress = 1 - timeLeft / DURATIONS[sessionType]
  const dots = getDotStates(cyclePosition, quoteUnlocked)

  const showToast = toastPhase !== 'hidden'
  // The full-screen card after a Pomodoro: the Sell / Build question, or the
  // unlocked quote. With logging off, a plain Pomodoro gets the small toast.
  const showWorkCard =
    showToast && lastCompletedSession === 'work' && (trackActivity || rewardQuote !== null)

  // Click on the dark scrim (not the card) or Escape closes the completion
  // card: same as pressing any button, so nothing is logged. Pointer-down must
  // also have started on the scrim, otherwise dragging to select the quote and
  // releasing outside the card would count as a click on the scrim.
  const scrimPressRef = useRef(false)
  useEffect(() => {
    if (!showWorkCard) return undefined
    const onKeyDown = (e) => {
      if (e.key === 'Escape') dismissToast()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [showWorkCard, dismissToast])

  // Spacebar = the Start/Pause button, wherever focus is. preventDefault on
  // both keydown and keyup stops the page scrolling and stops a focused
  // button (e.g. the tab you just clicked) from also being "pressed" by
  // Space, which would restart that session instead of pausing it.
  useEffect(() => {
    const isTyping = (el) =>
      el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))
    const onKeyDown = (e) => {
      if (e.code !== 'Space' || isTyping(e.target) || e.metaKey || e.ctrlKey || e.altKey) return
      e.preventDefault()
      if (e.repeat) return
      if (isRunning) pause()
      else start()
    }
    const onKeyUp = (e) => {
      if (e.code === 'Space' && !isTyping(e.target)) e.preventDefault()
    }
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('keyup', onKeyUp)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('keyup', onKeyUp)
    }
  }, [isRunning, start, pause])

  // Decided once per unlocked quote (not per render), so the card doesn't
  // flicker and each showing is counted exactly once.
  const [showFeedbackAsk, setShowFeedbackAsk] = useState(false)
  useEffect(() => {
    setShowFeedbackAsk(rewardQuote ? claimFeedbackAsk() : false)
  }, [rewardQuote])

  // Announces remaining time on minute boundaries only — a screen reader
  // user gets "24 minutes remaining" once a minute, not a countdown of
  // every single second.
  const [minuteAnnouncement, setMinuteAnnouncement] = useState('')
  const lastAnnouncedRef = useRef(null)
  useEffect(() => {
    // Clearing on stop matters: the live region keeps its last text
    // otherwise, so a screen reader re-reading the page announces a stale
    // "1 minute remaining" for a session that already ended.
    if (!isRunning) {
      setMinuteAnnouncement('')
      lastAnnouncedRef.current = null
      return
    }
    if (timeLeft === 0 || timeLeft % 60 !== 0) return
    if (lastAnnouncedRef.current === timeLeft) return
    lastAnnouncedRef.current = timeLeft
    const minutes = timeLeft / 60
    setMinuteAnnouncement(`${minutes} minute${minutes === 1 ? '' : 's'} remaining`)
  }, [timeLeft, isRunning])

  // Keep the browser tab in sync with the session, so the timer is glanceable
  // even when this tab isn't focused.
  useEffect(() => {
    document.title = showToast
      ? 'Session complete — Naval Timer'
      : `${formatTime(timeLeft)} · ${SESSION_LABELS[sessionType]} — Naval Timer`
  }, [timeLeft, sessionType, showToast])

  return (
    <div className={`app session-${sessionType}`}>
      <div className="backdrop" aria-hidden="true">
        {/* Both images stay mounted so the crossfade is instant and never
            has to wait on a fetch — only opacity toggles when eyesOpen
            flips (Focus session ends -> eyes open; next Focus starts ->
            eyes close again). They're ~500KB each, so the one that isn't
            needed until the first session ends is dropped to low priority
            rather than racing the visible one for bandwidth. */}
        <img
          src="/naval-meditating-1542.jpg"
          srcSet="/naval-meditating-800.jpg 800w, /naval-meditating-1542.jpg 1542w"
          sizes="100vw"
          alt=""
          fetchPriority="high"
          className={`backdrop-image ${eyesOpen ? '' : 'backdrop-image-active'}`}
        />
        <img
          src="/naval-open-eyes-1542.jpg"
          srcSet="/naval-open-eyes-800.jpg 800w, /naval-open-eyes-1542.jpg 1542w"
          sizes="100vw"
          alt=""
          fetchPriority="low"
          className={`backdrop-image ${eyesOpen ? 'backdrop-image-active' : ''}`}
        />
        <div className="backdrop-overlay" />
        {(quoteUnlocked || forceLeaves) && <FallingLeaves />}
      </div>

      {showToast && <div className="finish-flash" aria-hidden="true" />}

      {/* Visually hidden live regions: minute ticks are polite (don't
          interrupt), session completion is an alert (should interrupt). */}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {minuteAnnouncement}
      </p>

      {/* Sibling of .content, not a child, so its z-index is measured against
          the tabs and the control bar rather than against the ring it covers. */}
      {showWorkCard && (
        <div
          className={`activity-overlay ${toastPhase === 'fading' ? 'toast-fading' : ''}`}
          onPointerDown={(e) => {
            scrimPressRef.current = e.target === e.currentTarget
          }}
          onClick={(e) => {
            const pressedOnScrim = scrimPressRef.current
            scrimPressRef.current = false
            if (pressedOnScrim && e.target === e.currentTarget) dismissToast()
          }}
        >
          {rewardQuote ? (
            <blockquote className="activity-card reward-card" role="alert">
              <p className="reward-label">Quote unlocked</p>
              <p className="reward-text">&ldquo;{rewardQuote}&rdquo;</p>
              <footer className="reward-attribution">Naval</footer>
              {showFeedbackAsk && (
                <p className="reward-feedback">
                  Enjoying the timer?
                  <br />
                  <a href={FEEDBACK_HREF} onClick={markFeedbackAskClicked}>
                    Tell me what would make it better&nbsp;&rarr;
                  </a>
                </p>
              )}
            </blockquote>
          ) : (
            <div className="activity-card" role="alert">
              <p className="activity-question">What did you do?</p>
              <div className="activity-options">
                {ACTIVITY_OPTIONS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    className="activity-btn"
                    onClick={() => logActivity(option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
              <p className="activity-quote">
                &ldquo;Learn to sell. Learn to build. If you can do both, you will be
                unstoppable.&rdquo; &mdash; Naval
              </p>
            </div>
          )}
        </div>
      )}

      <main className="content">
        {showToast && !showWorkCard && (
          <p className={`toast ${toastPhase === 'fading' ? 'toast-fading' : ''}`} role="alert">
            {SESSION_LABELS[lastCompletedSession]} complete
          </p>
        )}

        <nav className="session-tabs" aria-label="Session type">
          {SESSION_ORDER.map((type) => (
            <button
              key={type}
              type="button"
              className={`session-tab ${type === sessionType ? 'session-tab-active' : ''}`}
              aria-current={type === sessionType ? 'true' : undefined}
              onClick={() => selectSession(type)}
            >
              {SESSION_LABELS[type]}
            </button>
          ))}
        </nav>

        <div className="timer-ring">
          <svg viewBox="0 0 300 300" className="ring-svg">
            <circle className="ring-track" cx="150" cy="150" r={RING_RADIUS} />
            <circle
              className="ring-progress"
              cx="150"
              cy="150"
              r={RING_RADIUS}
              strokeDasharray={RING_CIRCUMFERENCE}
              strokeDashoffset={RING_CIRCUMFERENCE * (1 - progress)}
            />
          </svg>
          <span className="timer-digits">{formatTime(timeLeft)}</span>
        </div>

        <div className="cycle-dots" aria-hidden="true">
          {dots.map((filled, i) => (
            <span key={i} className={`dot ${filled ? 'dot-filled' : ''}`} />
          ))}
        </div>
        <p className="completed-count">{quoteProgressLabel(cyclePosition, quoteUnlocked)}</p>

        <FocusReport
          activityLog={activityLog}
          trackActivity={trackActivity}
          onToggle={setTrackActivity}
        />
        <FeedbackLink />
      </main>

      <footer className="controls">
        {/* One button that flips between Start and Pause (also on the
            spacebar). Reset was dropped: clicking a tab restarts that
            session from full length anyway. */}
        <button
          type="button"
          className={`control-btn control-primary ${isRunning ? 'control-running' : ''}`}
          onClick={isRunning ? pause : start}
          title="Space"
        >
          {isRunning ? 'Pause' : 'Start'}
        </button>
      </footer>
    </div>
  )
}
