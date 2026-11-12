import { useCallback, useEffect, useReducer, useRef, useState } from 'react'

// Default Pomodoro durations, in seconds.
export const DURATIONS = {
  work: 25 * 60,
  shortBreak: 5 * 60,
  longBreak: 15 * 60,
}

export const SESSION_LABELS = {
  work: 'Pomodoro',
  shortBreak: 'Short Break',
  longBreak: 'Long Break',
}

// Tab order in the UI.
export const SESSION_ORDER = ['work', 'shortBreak', 'longBreak']

// A long break is taken after every 3rd work session, and that same 3rd
// session unlocks a reward quote — one cycle, one counter, one payoff.
export const WORK_SESSIONS_PER_CYCLE = 3

// Total time the "session complete" toast stays mounted, and how much of
// that is the fade-out. Both the toast and its aria-live announcement are
// driven off these two numbers — nothing about timing lives in CSS, so
// there's exactly one place to change it.
export const TOAST_VISIBLE_MS = 2400
export const TOAST_FADE_MS = 400

// What a finished Focus session asks the user to categorize it as.
export const ACTIVITY_OPTIONS = ['Sell', 'Build', 'Other']
const ACTIVITY_LOG_KEY = 'naval-timer-activity-log'
// Off = no Sell / Build / Other question after a Pomodoro and no day report.
const TRACK_ACTIVITY_KEY = 'naval-timer-track-activity'

function readTrackActivity() {
  try {
    return localStorage.getItem(TRACK_ACTIVITY_KEY) !== 'off'
  } catch {
    return true
  }
}

// Desktop notification when a session ends. Off = never asked, never shown.
const NOTIFICATIONS_KEY = 'naval-timer-notifications'
// Set once we've shown the browser's permission prompt, so a visitor who
// dismisses it without choosing is not asked again on every later Start.
const NOTIFICATIONS_ASKED_KEY = 'naval-timer-notifications-asked'

export function notificationsSupported() {
  return typeof window !== 'undefined' && 'Notification' in window
}

// "denied" = the visitor clicked Block. A page can't undo that (only the
// browser's site settings can), so the switch is hidden while it holds.
function readNotificationsBlocked() {
  return notificationsSupported() && Notification.permission === 'denied'
}

function readNotificationsEnabled() {
  try {
    return localStorage.getItem(NOTIFICATIONS_KEY) !== 'off'
  } catch {
    return true
  }
}

// What to say when a session ends. completedCycle = the Pomodoro that
// unlocks a quote and the long break.
export function notificationFor(finishedType, completedCycle) {
  if (finishedType === 'work') {
    return completedCycle
      ? { title: 'Quote unlocked', body: 'Naval has something to tell you.' }
      : { title: 'Pomodoro complete', body: 'Time for a break.' }
  }
  return { title: "Break's over", body: 'Ready for the next Pomodoro?' }
}

// Called from the Start click, a real user gesture. Asks once, and only while
// permission is still "default"; a refusal is final and never re-asked.
function askNotificationPermission(onAnswer) {
  try {
    if (!notificationsSupported() || Notification.permission !== 'default') return
    if (localStorage.getItem(NOTIFICATIONS_ASKED_KEY)) return
    localStorage.setItem(NOTIFICATIONS_ASKED_KEY, '1')
    Promise.resolve(Notification.requestPermission()).then(onAnswer, () => {})
  } catch {
    // Notifications are a nicety; never let them break Start.
  }
}

// Only when the visitor can't already see the page: otherwise the card and
// the chime are enough.
function showSessionNotification({ title, body }) {
  try {
    if (!notificationsSupported() || Notification.permission !== 'granted') return
    if (!document.hidden && document.hasFocus()) return
    const notification = new Notification(title, { body, icon: '/favicon-180.png' })
    notification.onclick = () => {
      window.focus()
      notification.close()
    }
  } catch {
    // Some browsers (e.g. Android Chrome) refuse the constructor; skip quietly.
  }
}

function readActivityLog() {
  try {
    const log = JSON.parse(localStorage.getItem(ACTIVITY_LOG_KEY))
    return Array.isArray(log) ? log : []
  } catch {
    return []
  }
}

function appendActivityLog(entry) {
  try {
    const log = readActivityLog()
    log.push(entry)
    localStorage.setItem(ACTIVITY_LOG_KEY, JSON.stringify(log))
  } catch {
    // localStorage unavailable (private browsing, quota) — logging is
    // best-effort and shouldn't block the UI.
  }
}

// Reward quotes, one unlocked per full cycle. Shown in order and wrapping
// around, so every quote appears once before any repeats.
// Shown in this order, one per completed cycle; the first few are the ones
// every new visitor sees, so they're the ones that fit a focus timer best.
export const REWARD_QUOTES = [
  // Shown first
  'Impatience with actions, patience with results.',
  'Forty-hour work weeks are a relic of the Industrial Age. Knowledge workers function like athletes: train and sprint, then rest and reassess.',
  'Meditation is intermittent fasting for the mind.',
  'Inspiration is perishable. Act on it immediately.',
  'Play long-term games with long-term people.',
  'Desire is a contract that you make with yourself to be unhappy until you get what you want.',
  'Seek wealth, not money or status.',
  // Wealth & work
  'Escape competition through authenticity.',
  'Specific knowledge is knowledge that you cannot be trained for.',
  'Arm yourself with specific knowledge, accountability, and leverage.',
  "You're not going to get rich renting out your time.",
  'Code and media are permissionless leverage.',
  'Earn with your mind, not your time.',
  'Become the best in the world at what you do. Keep redefining what you do until this is true.',
  'Productize yourself.',
  'Embrace accountability, and take business risks under your own name.',
  'Wealth is having assets that earn while you sleep.',
  "If you can't see yourself working with someone for life, don't work with them for a day.",
  'All the returns in life, whether in wealth, relationships, or knowledge, come from compound interest.',
  'Retirement is when you stop sacrificing today for an imaginary tomorrow.',
  'The best jobs are neither decreed nor degreed. They are creative expressions of continuous learners in free markets.',
  // Learning
  'Read what you love until you love to read.',
  'Reading is faster than listening. Doing is faster than watching.',
  "Free education is abundant, all over the Internet. It's the desire to learn that's scarce.",
  // Happiness & the mind
  'Happiness is a choice you make and a skill you develop.',
  'Peace is happiness at rest, and happiness is peace in motion.',
  'The fundamental delusion: there is something out there that will make me happy and fulfilled forever.',
  "A happy person isn't someone who's happy all the time. It's someone who effortlessly interprets events in such a way that they don't lose their innate peace.",
  'A calm mind, a fit body, a house full of love. These things cannot be bought. They must be earned.',
  // Wealth & work, continued
  "When you're finally wealthy, you'll realize it wasn't what you were seeking in the first place.",
  "You get rewarded by society for giving it what it wants and doesn't know how to get elsewhere.",
  'In an age of infinite leverage, judgement is the most important skill.',
  "Making money is not a thing you do. It's a skill you learn.",
  'Value your time at an hourly rate, and ruthlessly spend to save time at that rate.',
  'You should be too busy to “do coffee,” while still keeping an uncluttered calendar.',
  "Don't partner with cynics and pessimists. Their beliefs are self-fulfilling.",
  'What you do, who you do it with, and how you do it are way more important than how hard you work.',
  // Specific knowledge & learning
  'Specific knowledge is found by pursuing your genuine curiosity and passion rather than whatever is hot right now.',
  'Building specific knowledge will feel like play to you but will look like work to others.',
  "When specific knowledge is taught, it's through apprenticeships, not schools.",
  'The most important skill for getting rich is becoming a perpetual learner.',
  'The genuine love for reading itself, when cultivated, is a superpower.',
  'Clear thinkers appeal to their own authority.',
  "I'd rather read the best 100 books over and over again until I absorb them than read every single book.",
  // Decisions & people
  "If you can't decide, the answer is no.",
  'Praise specifically, criticize generally.',
  "There are no adults. Everyone's making it up as they go along. Figure it out yourself, and do it.",
  // Happiness & the mind, continued
  'Every desire is a chosen unhappiness.',
  'Happiness is the state when nothing is missing.',
  'The modern devil is cheap dopamine.',
  "Tell your friends you're a happy person. Then you'll be forced to conform to it.",
  'A rational person can find peace by cultivating indifference to things outside of their control.',
  'The three big ones in life are wealth, health, and happiness. We pursue them in that order, but their importance is the reverse.',
  'Hiking is walking meditation. Journaling is writing meditation. Showering is accidental meditation.',
]
const QUOTE_INDEX_KEY = 'naval-timer-quote-index'

function nextRewardQuote() {
  let index = 0
  try {
    index = Number(localStorage.getItem(QUOTE_INDEX_KEY)) || 0
    localStorage.setItem(QUOTE_INDEX_KEY, String(index + 1))
  } catch {
    // Without storage the rotation just restarts each visit.
  }
  return REWARD_QUOTES[index % REWARD_QUOTES.length]
}

// One context for the page's lifetime. Safari and iOS only let an
// AudioContext leave the "suspended" state from inside a real user gesture,
// and the chime fires from a timer — so it's created and resumed on the
// Start click (unlockAudio) and reused after that. Building a fresh context
// per chime, which this used to do, is silent on those browsers.
let sharedAudioContext = null

function getAudioContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext
  if (!AudioContextClass) return null
  if (!sharedAudioContext) sharedAudioContext = new AudioContextClass()
  return sharedAudioContext
}

function unlockAudio() {
  try {
    const ctx = getAudioContext()
    if (ctx && ctx.state === 'suspended') ctx.resume()
  } catch {
    // Web Audio unavailable — visual cues still cover the notification.
  }
}

// Plays a soft two-tone bell, synthesized with the Web Audio API so the
// app needs no external audio asset.
function playChime() {
  try {
    const ctx = getAudioContext()
    if (!ctx) return
    if (ctx.state === 'suspended') ctx.resume()
    const now = ctx.currentTime

    ;[528, 792].forEach((frequency, i) => {
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.value = frequency

      const start = now + i * 0.18
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(0.16, start + 0.06)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 2.4)

      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(start)
      osc.stop(start + 2.6)
    })
  } catch {
    // Web Audio unavailable (e.g. autoplay restrictions) — the visual
    // and title-bar cues still notify the user, so we fail silently.
  }
}

export const initialPomodoroState = {
  sessionType: 'work',
  isRunning: false,
  // Authoritative when not running: seconds left in the current session.
  remaining: DURATIONS.work,
  // Authoritative when running: the real clock time the session ends at.
  // Deriving time-left from this (vs. decrementing a counter every tick)
  // means the display is immune to setInterval drift and to browsers
  // throttling timers in backgrounded tabs — it's always "wall clock
  // minus now", corrected the instant the tab regains focus.
  endTimestamp: null,
  completedPomodoros: 0,
  // Position within the current 3-session cycle (0-2); resets after a long break.
  cyclePosition: 0,
  // Session type that just ended naturally, plus a token that changes on
  // every completion (even repeats of the same type) so effects watching
  // it can distinguish "still the same finish" from "a new one happened".
  lastCompletedSession: null,
  finishToken: 0,
  // Whether the background should show Naval with his eyes open. Flips to
  // true the moment a Focus session finishes, and stays true — through any
  // number of breaks — until the user actually launches the next Focus
  // session by pressing Start.
  eyesOpen: false,
  // True only when a 3rd Focus session has actually finished. Kept as its own
  // flag because "on Long Break at cycle position 0" also describes a
  // first-time visitor who simply clicked the Long Break tab.
  quoteUnlocked: false,
}

function nextAfterWork(cyclePosition) {
  const newPosition = cyclePosition + 1
  if (newPosition >= WORK_SESSIONS_PER_CYCLE) {
    return { next: 'longBreak', cyclePosition: 0 }
  }
  return { next: 'shortBreak', cyclePosition: newPosition }
}

// Pure transition function — exported so the cycle math (manual tab switch
// vs. natural completion, the 4th-session long-break rollover, reset
// semantics) can be unit tested directly without touching React or a DOM.
export function pomodoroReducer(state, action) {
  switch (action.type) {
    case 'START': {
      if (state.isRunning) return state
      return {
        ...state,
        isRunning: true,
        endTimestamp: action.now + state.remaining * 1000,
        // Launching a new Focus session is what closes Naval's eyes again.
        // Starting a break leaves eyesOpen exactly as it was.
        eyesOpen: state.sessionType === 'work' ? false : state.eyesOpen,
        // Starting the next Focus session begins a fresh cycle.
        quoteUnlocked: state.sessionType === 'work' ? false : state.quoteUnlocked,
      }
    }
    case 'PAUSE': {
      if (!state.isRunning) return state
      const remaining = Math.max(0, Math.round((state.endTimestamp - action.now) / 1000))
      return { ...state, isRunning: false, endTimestamp: null, remaining }
    }
    case 'RESET': {
      return {
        ...state,
        isRunning: false,
        endTimestamp: null,
        remaining: DURATIONS[state.sessionType],
      }
    }
    // Picking a tab by hand. Deliberately leaves cyclePosition alone: jumping
    // to a break yourself shouldn't advance the 4-session cycle, which counts
    // Focus sessions you actually finished.
    case 'SELECT_SESSION': {
      // Re-clicking the tab that's already running does nothing. Tabs now
      // auto-start, so without this an accidental click on your own tab
      // would throw away a session in progress.
      if (action.sessionType === state.sessionType && state.isRunning) return state
      return {
        ...state,
        sessionType: action.sessionType,
        isRunning: false,
        endTimestamp: null,
        remaining: DURATIONS[action.sessionType],
      }
    }
    case 'SESSION_COMPLETE': {
      // Ignore stale completions (e.g. a paused/reset session firing late).
      if (!state.isRunning) return state
      const finishedType = state.sessionType
      const isWork = finishedType === 'work'
      const { next, cyclePosition } = isWork
        ? nextAfterWork(state.cyclePosition)
        : { next: 'work', cyclePosition: state.cyclePosition }
      return {
        ...state,
        sessionType: next,
        cyclePosition,
        isRunning: false,
        endTimestamp: null,
        remaining: DURATIONS[next],
        completedPomodoros: isWork ? state.completedPomodoros + 1 : state.completedPomodoros,
        lastCompletedSession: finishedType,
        finishToken: state.finishToken + 1,
        eyesOpen: isWork ? true : state.eyesOpen,
        quoteUnlocked: isWork ? next === 'longBreak' : state.quoteUnlocked,
      }
    }
    default:
      return state
  }
}

export function usePomodoro() {
  const [state, dispatch] = useReducer(pomodoroReducer, initialPomodoroState)
  // Drives the timeLeft calculation below. Ticked forward once a second
  // while running, and stamped directly by start() at the moment a session
  // begins (see start()) so the first render isn't computed against a
  // stale reading from before the session started.
  const [now, setNow] = useState(() => Date.now())

  // ceil, not round: a render triggered off the 1s beat (the visibilitychange
  // catch-up below) would otherwise round 49.4s down to "00:49" while 49.4s
  // actually remain, skipping a second on refocus and ending sessions early.
  const timeLeft = state.isRunning
    ? Math.max(0, Math.ceil((state.endTimestamp - now) / 1000))
    : state.remaining

  // The ticking clock: re-renders once a second while running, and
  // immediately on refocus so a backgrounded tab catches up in one frame
  // instead of drifting until its next throttled tick.
  useEffect(() => {
    if (!state.isRunning) return undefined
    const tick = () => setNow(Date.now())
    const interval = setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [state.isRunning])

  // A single long timeout aimed at the exact end of the session. The 1s
  // interval above is throttled hard in a backgrounded tab, so on its own it
  // only notices zero when you return — which is too late for a timer whose
  // whole job is to interrupt you while you work in another window. Browsers
  // throttle one-shot timeouts far less than repeating intervals, so this is
  // what actually fires the chime on time.
  useEffect(() => {
    if (!state.isRunning) return undefined
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.max(0, state.endTimestamp - Date.now()),
    )
    return () => clearTimeout(timer)
  }, [state.isRunning, state.endTimestamp])

  // Reacts to the derived clock hitting zero. finishSession's side effects
  // (chime, toast) live in the consuming component, keyed off finishToken.
  useEffect(() => {
    if (state.isRunning && timeLeft === 0) {
      dispatch({ type: 'SESSION_COMPLETE' })
    }
  }, [timeLeft, state.isRunning])

  const [toastPhase, setToastPhase] = useState('hidden') // 'hidden' | 'visible' | 'fading'

  // The completion quote is dismissed by any button. Without this it could
  // only ever be closed from inside itself, so starting the next session
  // left it pinned over a running timer with the tab title stuck on
  // "Session complete".
  // Set when a Focus session completes a cycle. The completion card shows
  // Sell / Build / Other first; answering it flips the card to this quote
  // instead of closing it.
  const [rewardQuote, setRewardQuote] = useState(null)
  // Mirrors localStorage so the daily report re-renders the moment an
  // answer is logged.
  const [activityLog, setActivityLog] = useState(readActivityLog)
  const [showRewardQuote, setShowRewardQuote] = useState(false)
  const [trackActivity, setTrackActivityState] = useState(readTrackActivity)
  // Read by the completion effect without making it a dependency: flipping
  // the toggle must never replay a finished session's chime and toast.
  const trackActivityRef = useRef(trackActivity)
  const setTrackActivity = useCallback((on) => {
    trackActivityRef.current = on
    setTrackActivityState(on)
    try {
      localStorage.setItem(TRACK_ACTIVITY_KEY, on ? 'on' : 'off')
    } catch {
      // Best-effort, like the log itself.
    }
  }, [])
  const [notifications, setNotificationsState] = useState(readNotificationsEnabled)
  // Same pattern as trackActivityRef: the completion effect reads it without
  // depending on it, so flipping the switch never replays a finished session.
  const notificationsRef = useRef(notifications)
  const [notificationsBlocked, setNotificationsBlocked] = useState(readNotificationsBlocked)
  const refreshNotificationsBlocked = useCallback(
    () => setNotificationsBlocked(readNotificationsBlocked()),
    [],
  )
  // Re-check when the permission changes in site settings (Permissions API
  // where it exists) and whenever the tab comes back into view (Safari).
  useEffect(() => {
    if (!notificationsSupported()) return undefined
    let status = null
    let cancelled = false
    navigator.permissions?.query({ name: 'notifications' }).then((s) => {
      if (cancelled) return
      status = s
      status.onchange = refreshNotificationsBlocked
    }, () => {})
    document.addEventListener('visibilitychange', refreshNotificationsBlocked)
    window.addEventListener('focus', refreshNotificationsBlocked)
    return () => {
      cancelled = true
      if (status) status.onchange = null
      document.removeEventListener('visibilitychange', refreshNotificationsBlocked)
      window.removeEventListener('focus', refreshNotificationsBlocked)
    }
  }, [refreshNotificationsBlocked])
  const setNotifications = useCallback((on) => {
    notificationsRef.current = on
    setNotificationsState(on)
    try {
      localStorage.setItem(NOTIFICATIONS_KEY, on ? 'on' : 'off')
    } catch {
      // Best-effort, like the other settings.
    }
  }, [])
  const dismissToast = useCallback(() => {
    setToastPhase('hidden')
    setRewardQuote(null)
    setShowRewardQuote(false)
  }, [])

  const start = useCallback(() => {
    // Stamp `now` with the same reading used for endTimestamp, so the very
    // first render after START computes timeLeft against a fresh clock
    // instead of whatever stale `now` was left over from before — otherwise
    // it briefly shows extra time until the next 1s tick corrects it.
    const clickTime = Date.now()
    unlockAudio()
    if (notificationsRef.current) askNotificationPermission(refreshNotificationsBlocked)
    dismissToast()
    dispatch({ type: 'START', now: clickTime })
    setNow(clickTime)
  }, [dismissToast])
  const pause = useCallback(() => dispatch({ type: 'PAUSE', now: Date.now() }), [])
  const reset = useCallback(() => {
    dismissToast()
    dispatch({ type: 'RESET' })
  }, [dismissToast])
  // Picking a tab runs it straight away — no second trip to Start. The two
  // dispatches queue in order, so START acts on the session SELECT_SESSION
  // just loaded. Both are no-ops if that tab is already running.
  const selectSession = useCallback(
    (sessionType) => {
      const clickTime = Date.now()
      dismissToast()
      unlockAudio()
      if (notificationsRef.current) askNotificationPermission(refreshNotificationsBlocked)
      dispatch({ type: 'SELECT_SESSION', sessionType })
      dispatch({ type: 'START', now: clickTime })
      setNow(clickTime)
    },
    [dismissToast],
  )

  // Side effects for a completed session (sound + toast lifecycle) run
  // exactly once per finishToken change. Guarded on the domain state itself
  // (finishToken === 0 means nothing has ever completed) rather than a
  // "have we mounted yet" ref — a ref-based guard breaks under StrictMode,
  // which deliberately double-invokes effects on mount in dev: the first
  // invocation would flip the ref, and the second would then read it as
  // "already mounted" and fire the toast/chime on a page that just loaded.
  useEffect(() => {
    if (state.finishToken === 0) return undefined
    playChime()
    // cyclePosition wraps to 0 only on the work session that closes a cycle.
    const completedCycle = state.lastCompletedSession === 'work' && state.cyclePosition === 0
    if (notificationsRef.current) {
      showSessionNotification(notificationFor(state.lastCompletedSession, completedCycle))
    }
    setToastPhase('visible')
    setShowRewardQuote(false)
    setRewardQuote(completedCycle ? nextRewardQuote() : null)
    // A finished Focus session waits instead of auto-hiding — logActivity()
    // or any control (dismissToast) closes it. Breaks keep the auto-fade
    // since there's nothing to log. With tracking off there's no question:
    // a cycle goes straight to its quote (which waits), and any other
    // Pomodoro gets the same brief toast as a break.
    if (state.lastCompletedSession === 'work') {
      if (completedCycle) {
        if (!trackActivityRef.current) setShowRewardQuote(true)
        return undefined
      }
      if (trackActivityRef.current) return undefined
    }
    const fadeTimer = setTimeout(() => setToastPhase('fading'), TOAST_VISIBLE_MS - TOAST_FADE_MS)
    const hideTimer = setTimeout(() => setToastPhase('hidden'), TOAST_VISIBLE_MS)
    return () => {
      clearTimeout(fadeTimer)
      clearTimeout(hideTimer)
    }
    // cyclePosition only ever changes alongside finishToken, so listing it
    // can't re-run this for the same completion.
  }, [state.finishToken, state.lastCompletedSession, state.cyclePosition])

  const logActivity = useCallback(
    (choice) => {
      // seconds is stored per entry so the daily report stays right even if
      // the Pomodoro length changes later.
      const entry = { choice, timestamp: new Date().toISOString(), seconds: DURATIONS.work }
      appendActivityLog(entry)
      setActivityLog((log) => [...log, entry])
      if (rewardQuote) {
        setShowRewardQuote(true)
        return
      }
      setToastPhase('fading')
      setTimeout(() => setToastPhase('hidden'), TOAST_FADE_MS)
    },
    [rewardQuote],
  )

  return {
    sessionType: state.sessionType,
    timeLeft,
    isRunning: state.isRunning,
    completedPomodoros: state.completedPomodoros,
    cyclePosition: state.cyclePosition,
    lastCompletedSession: state.lastCompletedSession,
    toastPhase,
    eyesOpen: state.eyesOpen,
    quoteUnlocked: state.quoteUnlocked,
    start,
    pause,
    reset,
    selectSession,
    logActivity,
    dismissToast,
    rewardQuote: showRewardQuote ? rewardQuote : null,
    activityLog,
    trackActivity,
    setTrackActivity,
    notifications,
    setNotifications,
    notificationsBlocked,
  }
}
