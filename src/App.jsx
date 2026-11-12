import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  ACTIVITY_OPTIONS,
  DURATIONS,
  SESSION_LABELS,
  SESSION_ORDER,
  WORK_SESSIONS_PER_CYCLE,
  notificationsSupported,
  usePomodoro,
} from './usePomodoro.js'
import {
  FEEDBACK_EMAIL,
  claimFeedbackAsk,
  copyFeedbackEmail,
  markFeedbackAskClicked,
} from './feedback.js'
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
function FocusReport({ activityLog, trackActivity, onToggle, notifications, notificationsBlocked, onToggleNotifications }) {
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
      {/* Hidden when the browser has no Notification API, or the visitor
          clicked Block (only the browser's site settings can undo that). */}
      {notificationsSupported() && !notificationsBlocked && (
        <div className="focus-toggle-row focus-toggle-row-second">
          <label className="focus-toggle">
            <input
              type="checkbox"
              role="switch"
              checked={notifications}
              onChange={(event) => onToggleNotifications(event.target.checked)}
            />
            <span className="focus-toggle-track" aria-hidden="true" />
            Notifications
          </label>
        </div>
      )}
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
// The occasional ask under an unlocked quote. The address is shown as
// plain text that can be selected by hand; clicking it (or Enter / Space
// when it has focus) also copies it, at the owner's request. Only here:
// the corner line below stays plain text with no copy shortcut.
const COPIED_MS = 2000

function FeedbackAsk() {
  const addressRef = useRef(null)
  // A counter, not a boolean, so a second click restarts the 2 seconds.
  const [copiedCount, setCopiedCount] = useState(0)
  const [showCopied, setShowCopied] = useState(false)
  useEffect(() => {
    if (copiedCount === 0) return undefined
    setShowCopied(true)
    const timer = setTimeout(() => setShowCopied(false), COPIED_MS)
    return () => clearTimeout(timer)
  }, [copiedCount])

  const copy = async () => {
    markFeedbackAskClicked()
    if (await copyFeedbackEmail()) {
      setCopiedCount((n) => n + 1)
      return
    }
    // Both ways refused: select the address so it can be copied by hand.
    const address = addressRef.current
    if (address) window.getSelection()?.selectAllChildren(address)
  }

  const onClick = () => {
    // A drag (or double-click) that selected part of the address is a copy
    // by hand: leave that selection alone.
    const selection = window.getSelection()
    if (selection && !selection.isCollapsed && addressRef.current?.contains(selection.anchorNode)) {
      return
    }
    copy()
  }

  const onKeyDown = (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return
    // Space would otherwise reach the window's Start/Pause shortcut.
    e.preventDefault()
    e.stopPropagation()
    if (!e.repeat) copy()
  }

  return (
    <p className="reward-feedback">
      Enjoying the timer?
      <br />
      Tell me what would make it better:{' '}
      <span className="reward-feedback-email">
        <span
          ref={addressRef}
          className="reward-feedback-address"
          role="button"
          tabIndex={0}
          title="Click to copy"
          onClick={onClick}
          onKeyDown={onKeyDown}
        >
          {FEEDBACK_EMAIL}
        </span>
        <span className="reward-feedback-copied" aria-live="polite">
          {showCopied ? 'Copied ✓' : ''}
        </span>
      </span>
    </p>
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

// Leaves drifting down far behind Naval once the 3rd Pomodoro unlocks a
// quote. They stay through the long break and go when the next Focus starts
// (same lifetime as quoteUnlocked). They sit just above .backdrop-overlay:
// under it, red on the red tree, they vanished entirely. "depth"
// (0 = nearest, 1 = farthest) fakes distance: farther leaves are smaller,
// blurrier, fainter, slower and sway less. Fixed values, not Math.random(),
// so a re-render never reshuffles them mid-fall. Pure CSS animation,
// hidden entirely under prefers-reduced-motion.
// Colours and their shares measured from the tree's foliage in the
// painting's upper-left (sky excluded): mostly crimson, then red-orange,
// red, orange, deep red, and a rare touch of gold. The deep red is lifted a
// little from the measured #6c1120, which disappears against the dark scene.
const LEAF_PALETTE = [
  { color: '#bc2a32', count: 11 }, // crimson, ~40%
  { color: '#e06c1a', count: 5 }, // red-orange, ~19%
  { color: '#c14320', count: 4 }, // red, ~16%
  { color: '#df861d', count: 4 }, // orange, ~13%
  { color: '#8a1a26', count: 3 }, // deep red, ~12%
  { color: '#d9a83a', count: 1 }, // gold, rare
]
const LEAF_COLORS = LEAF_PALETTE.flatMap(({ color, count }) => Array(count).fill(color))
const LEAF_COUNT = LEAF_COLORS.length // 28
// Spread with the golden ratio so leaves never bunch up in one column or
// fall in sync, while staying deterministic.
const LEAVES = Array.from({ length: LEAF_COUNT }, (_, i) => ({
  x: ((i * 0.618034 + 0.05) % 1) * 96 + 2,
  depth: ((i * 0.381966 + 0.3) % 1) * 0.75 + 0.25,
  delay: ((i * 0.7548777) % 1) * 28,
  color: LEAF_COLORS[(i * 11) % LEAF_COUNT],
}))

function FallingLeaves() {
  return (
    <div className="leaves">
      {LEAVES.map((leaf, i) => {
        const size = Math.round(19 - leaf.depth * 8) // 19px near, 11px far
        const fall = 22 + leaf.depth * 12 // seconds top to bottom
        const sway = 4.5 + leaf.depth * 2 // seconds per side-to-side swing
        return (
          <span
            key={i}
            className="leaf"
            style={{
              left: `${leaf.x}%`,
              animationDuration: `${fall}s`,
              animationDelay: `${leaf.delay}s`,
              '--leaf-opacity': (0.8 - leaf.depth * 0.3).toFixed(2),
              '--leaf-blur': `${(leaf.depth * 0.7).toFixed(2)}px`,
              '--leaf-sway': `${Math.round(22 - leaf.depth * 12)}px`,
            }}
          >
            <svg
              className="leaf-shape"
              viewBox="0 0 24 24"
              width={size}
              height={size}
              style={{ animationDuration: `${sway}s`, animationDelay: `${-leaf.delay}s` }}
            >
              <path
                d="M12 2C6 6 4 12 6 18c1.5 3 4 4 6 4s4.5-1 6-4c2-6 0-12-6-16z"
                fill={leaf.color}
              />
              <path d="M12 5v16" stroke="rgba(40,12,8,0.45)" strokeWidth="0.8" fill="none" />
            </svg>
          </span>
        )
      })}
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
    notifications,
    setNotifications,
    notificationsBlocked,
  } = usePomodoro()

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

  // Phones (see the 960px CSS blocks): the completion card is centred on the
  // ring's centre, which depends on the layout below it, so it is measured
  // here and handed to CSS as --card-top. Clamped so the card never slides
  // under the tabs or onto the Start/Pause button: a card too tall to be
  // centred (the longest quotes with the feedback ask) moves only as far as
  // it has to. Wider screens ignore --card-top and keep the centred overlay.
  const overlayRef = useRef(null)
  const cardRef = useRef(null)
  const ringRef = useRef(null)
  const tabsRef = useRef(null)
  const startRef = useRef(null)
  useLayoutEffect(() => {
    const overlay = overlayRef.current
    const card = cardRef.current
    if (!showWorkCard || !overlay || !card) return undefined
    const GAP = 12
    const place = () => {
      const ring = ringRef.current?.getBoundingClientRect()
      const startBtn = startRef.current?.getBoundingClientRect()
      const tabs = tabsRef.current?.getBoundingClientRect()
      if (!ring || !startBtn || !tabs) return
      // The overlay fills .app (absolute) or the viewport (fixed); measure
      // from its container so the result doesn't depend on scroll.
      const originTop = overlay.offsetParent ? overlay.offsetParent.getBoundingClientRect().top : 0
      const height = card.offsetHeight
      let top = ring.top + ring.height / 2 - originTop - height / 2
      top = Math.min(top, startBtn.top - originTop - GAP - height)
      // The tabs are fixed, so their bottom edge is the same at any scroll.
      top = Math.max(top, tabs.bottom + GAP)
      overlay.style.setProperty('--card-top', `${Math.round(top)}px`)
    }
    place()
    window.addEventListener('resize', place)
    // The card's height can change after it opens (the feedback ask is
    // decided a render later), so follow its size too.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place)
    observer?.observe(card)
    return () => {
      window.removeEventListener('resize', place)
      observer?.disconnect()
    }
  }, [showWorkCard, rewardQuote])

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
        {quoteUnlocked && <FallingLeaves />}
      </div>

      {showToast && <div className="finish-flash" aria-hidden="true" />}

      {/* Visually hidden live regions: minute ticks are polite (don't
          interrupt), session completion is an alert (should interrupt). */}
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {minuteAnnouncement}
      </p>

      {/* Siblings of .content, not children, so their z-index is measured
          against the tabs and the control bar rather than against the ring
          they cover. The scrim and the card are separate layers so that on
          phones the Start/Pause button can sit between them: above the
          scrim (it still dismisses the card) but under the card. */}
      {/* The click-outside handler lives on the scrim: the overlay that lays
          out the card is pointer-events: none, so clicks around the card
          land here. */}
      {showWorkCard && (
        <div
          className={`activity-scrim ${toastPhase === 'fading' ? 'toast-fading' : ''}`}
          aria-hidden="true"
          onPointerDown={(e) => {
            scrimPressRef.current = e.target === e.currentTarget
          }}
          onClick={(e) => {
            const pressedOnScrim = scrimPressRef.current
            scrimPressRef.current = false
            if (pressedOnScrim && e.target === e.currentTarget) dismissToast()
          }}
        />
      )}
      {showWorkCard && (
        <div
          ref={overlayRef}
          className={`activity-overlay ${toastPhase === 'fading' ? 'toast-fading' : ''}`}
        >
          {rewardQuote ? (
            <blockquote ref={cardRef} className="activity-card reward-card" role="alert">
              <p className="reward-label">Quote unlocked</p>
              <p className="reward-text">&ldquo;{rewardQuote}&rdquo;</p>
              <footer className="reward-attribution">Naval</footer>
              {showFeedbackAsk && (
                <FeedbackAsk />
              )}
            </blockquote>
          ) : (
            <div ref={cardRef} className="activity-card" role="alert">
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

        <nav ref={tabsRef} className="session-tabs" aria-label="Session type">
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

        <div ref={ringRef} className="timer-ring">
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

        {/* In <main>, right under the ring and the dots, so on phones it can
            sit in the page flow above the day report instead of floating
            over it. Wider than 960px it is position: fixed, so where it sits
            in the markup changes nothing on screen there. One button that
            flips between Start and Pause (also on the spacebar). Reset was
            dropped: clicking a tab restarts that session from full length
            anyway. */}
        <div className="controls">
          <button
            ref={startRef}
            type="button"
            className={`control-btn control-primary ${isRunning ? 'control-running' : ''}`}
            onClick={isRunning ? pause : start}
            title="Space"
          >
            {isRunning ? 'Pause' : 'Start'}
          </button>
        </div>

        <FocusReport
          activityLog={activityLog}
          trackActivity={trackActivity}
          onToggle={setTrackActivity}
          notifications={notifications}
          notificationsBlocked={notificationsBlocked}
          onToggleNotifications={setNotifications}
        />
        <FeedbackLink />
      </main>
    </div>
  )
}
