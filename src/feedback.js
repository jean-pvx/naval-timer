// The address is assembled at runtime so the full string never appears in
// the built HTML or JS — harvesters that grep downloaded files for
// "name@domain" patterns come up empty.
const USER = 'hello'
const DOMAIN = ['navaltimer', 'com'].join('.')

export const FEEDBACK_EMAIL = `${USER}@${DOMAIN}`
export const FEEDBACK_HREF = `mailto:${FEEDBACK_EMAIL}?subject=${encodeURIComponent('Naval Timer feedback')}`

// The post-quote ask: first unlock, then at most once a week, and never
// again once it has been clicked.
const ASK_KEY = 'naval-timer-feedback-ask'
const ASK_INTERVAL_MS = 7 * 24 * 60 * 60 * 1000

function readAskState() {
  try {
    return JSON.parse(localStorage.getItem(ASK_KEY)) || {}
  } catch {
    return {}
  }
}

function writeAskState(state) {
  try {
    localStorage.setItem(ASK_KEY, JSON.stringify(state))
  } catch {
    // Storage unavailable — the ask just may show again, which is harmless.
  }
}

// Decides whether this reward card carries the ask, and records the showing.
export function claimFeedbackAsk(now = Date.now()) {
  const state = readAskState()
  if (state.clicked) return false
  if (state.lastShown && now - state.lastShown < ASK_INTERVAL_MS) return false
  writeAskState({ ...state, lastShown: now })
  return true
}

export function markFeedbackAskClicked() {
  writeAskState({ ...readAskState(), clicked: true })
}
