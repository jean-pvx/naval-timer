// The address is assembled at runtime so the full string never appears in
// the built HTML or JS — harvesters that grep downloaded files for
// "name@domain" patterns come up empty.
const USER = 'hello'
const DOMAIN = ['navaltimer', 'com'].join('.')

export const FEEDBACK_EMAIL = `${USER}@${DOMAIN}`

// The project's X profile, assembled the same way for the same reason: the
// full URL never appears as one string in the built files.
const X_HOST = ['x', 'com'].join('.')
const X_HANDLE = ['naval', 'timer'].join('')

export const X_PROFILE_URL = ['https:', '', X_HOST, X_HANDLE].join('/')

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

// Copies the address, for the quote card's feedback line. The async
// clipboard API first; some browsers refuse it (Brave, non-secure pages),
// so fall back to execCommand('copy') on a throwaway textarea. Resolves to
// whether either one worked.
export async function copyFeedbackEmail() {
  try {
    await navigator.clipboard.writeText(FEEDBACK_EMAIL)
    return true
  } catch {
    return copyWithTextarea(FEEDBACK_EMAIL)
  }
}

function copyWithTextarea(text) {
  const previousFocus = document.activeElement
  const area = document.createElement('textarea')
  area.value = text
  area.setAttribute('readonly', '')
  area.setAttribute('aria-hidden', 'true')
  area.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none'
  document.body.appendChild(area)
  area.select()
  let copied = false
  try {
    copied = document.execCommand('copy')
  } catch {
    copied = false
  }
  area.remove()
  previousFocus?.focus?.({ preventScroll: true })
  return copied
}
