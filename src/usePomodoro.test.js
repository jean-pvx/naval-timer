import { describe, expect, it } from 'vitest'
import { DURATIONS, initialPomodoroState, notificationFor, pomodoroReducer } from './usePomodoro.js'

// These tests exercise the reducer directly — no React, no DOM, no timers —
// because the cycle math (manual tab switch vs. natural completion, the
// 4th-session long-break rollover) is exactly the kind of logic that's cheap
// to get wrong silently and cheap to pin down with a plain function test.

describe('RESET', () => {
  it('restores the full duration for the current session and stops running', () => {
    const running = { ...initialPomodoroState, isRunning: true, endTimestamp: 12345, remaining: 10 }
    const result = pomodoroReducer(running, { type: 'RESET' })
    expect(result.isRunning).toBe(false)
    expect(result.endTimestamp).toBeNull()
    expect(result.remaining).toBe(DURATIONS.work)
  })
})

describe('SELECT_SESSION', () => {
  it('switches to the chosen session with its full duration', () => {
    const result = pomodoroReducer(initialPomodoroState, {
      type: 'SELECT_SESSION',
      sessionType: 'longBreak',
    })
    expect(result.sessionType).toBe('longBreak')
    expect(result.remaining).toBe(DURATIONS.longBreak)
  })

  it('abandons a running session rather than carrying its clock over', () => {
    const running = { ...initialPomodoroState, isRunning: true, endTimestamp: 12345, remaining: 10 }
    const result = pomodoroReducer(running, { type: 'SELECT_SESSION', sessionType: 'shortBreak' })
    expect(result.isRunning).toBe(false)
    expect(result.endTimestamp).toBeNull()
    expect(result.remaining).toBe(DURATIONS.shortBreak)
  })

  it('leaves the cycle and pomodoro count alone — picking a tab is not progress', () => {
    const midCycle = { ...initialPomodoroState, cyclePosition: 2, completedPomodoros: 2 }
    const result = pomodoroReducer(midCycle, { type: 'SELECT_SESSION', sessionType: 'shortBreak' })
    expect(result.cyclePosition).toBe(2)
    expect(result.completedPomodoros).toBe(2)
  })

  it('restarts from the full duration when re-picking the tab you are paused on', () => {
    const paused = { ...initialPomodoroState, remaining: 42 }
    const result = pomodoroReducer(paused, { type: 'SELECT_SESSION', sessionType: 'work' })
    expect(result.remaining).toBe(DURATIONS.work)
  })

  it('is a no-op when that tab is already running, so a stray click costs nothing', () => {
    const running = { ...initialPomodoroState, isRunning: true, endTimestamp: 12345, remaining: 10 }
    const result = pomodoroReducer(running, { type: 'SELECT_SESSION', sessionType: 'work' })
    expect(result).toBe(running)
  })
})

describe('SESSION_COMPLETE', () => {
  it('is a no-op when the session was not running (stale completion)', () => {
    const idle = { ...initialPomodoroState, isRunning: false }
    const result = pomodoroReducer(idle, { type: 'SESSION_COMPLETE' })
    expect(result).toBe(idle)
  })

  it('counts a naturally completed work session and advances to shortBreak', () => {
    const running = { ...initialPomodoroState, isRunning: true, endTimestamp: 1000 }
    const result = pomodoroReducer(running, { type: 'SESSION_COMPLETE' })
    expect(result.completedPomodoros).toBe(1)
    expect(result.sessionType).toBe('shortBreak')
    expect(result.lastCompletedSession).toBe('work')
    expect(result.finishToken).toBe(1)
    expect(result.isRunning).toBe(false)
  })

  it('does not count a completed break toward the pomodoro total', () => {
    const runningBreak = {
      ...initialPomodoroState,
      sessionType: 'shortBreak',
      isRunning: true,
      endTimestamp: 1000,
      completedPomodoros: 2,
    }
    const result = pomodoroReducer(runningBreak, { type: 'SESSION_COMPLETE' })
    expect(result.completedPomodoros).toBe(2)
    expect(result.sessionType).toBe('work')
    expect(result.lastCompletedSession).toBe('shortBreak')
  })

  it('reaches a long break after 3 completed work sessions, with the count intact', () => {
    let state = initialPomodoroState
    for (let i = 0; i < 3; i += 1) {
      state = pomodoroReducer({ ...state, isRunning: true, endTimestamp: 1000 }, { type: 'SESSION_COMPLETE' })
      if (state.sessionType !== 'longBreak') {
        // consume the short break naturally too, mirroring real usage
        state = pomodoroReducer({ ...state, isRunning: true, endTimestamp: 1000 }, { type: 'SESSION_COMPLETE' })
      }
    }
    expect(state.sessionType).toBe('longBreak')
    expect(state.cyclePosition).toBe(0)
    expect(state.completedPomodoros).toBe(3)
    expect(state.quoteUnlocked).toBe(true)
  })
})

describe('quoteUnlocked', () => {
  const complete = (state) =>
    pomodoroReducer({ ...state, isRunning: true, endTimestamp: 1000 }, { type: 'SESSION_COMPLETE' })

  it('stays false when a new visitor just picks the Long Break tab', () => {
    const state = pomodoroReducer(initialPomodoroState, { type: 'SELECT_SESSION', sessionType: 'longBreak' })
    expect(state.quoteUnlocked).toBe(false)
  })

  it('stays false after a manually picked Long Break finishes', () => {
    const picked = pomodoroReducer(initialPomodoroState, { type: 'SELECT_SESSION', sessionType: 'longBreak' })
    expect(complete(picked).quoteUnlocked).toBe(false)
  })

  it('survives the long break and clears when the next Focus session starts', () => {
    let state = initialPomodoroState
    for (let i = 0; i < 3; i += 1) {
      state = complete(state)
      if (state.sessionType === 'shortBreak') state = complete(state)
    }
    state = complete(state) // the long break itself
    expect(state.sessionType).toBe('work')
    expect(state.quoteUnlocked).toBe(true)
    state = pomodoroReducer(state, { type: 'START', now: 0 })
    expect(state.quoteUnlocked).toBe(false)
  })
})

describe('eyesOpen (background image state)', () => {
  it('opens on a completed Focus session', () => {
    const running = { ...initialPomodoroState, isRunning: true, endTimestamp: 1000 }
    const result = pomodoroReducer(running, { type: 'SESSION_COMPLETE' })
    expect(result.eyesOpen).toBe(true)
  })

  it('stays open through a completed break, not just the Focus session', () => {
    const runningBreak = {
      ...initialPomodoroState,
      sessionType: 'shortBreak',
      isRunning: true,
      endTimestamp: 1000,
      eyesOpen: true,
    }
    const result = pomodoroReducer(runningBreak, { type: 'SESSION_COMPLETE' })
    expect(result.eyesOpen).toBe(true)
  })

  it('stays open when you pick a different tab, not just on completion', () => {
    const afterFocus = { ...initialPomodoroState, sessionType: 'work', eyesOpen: true }
    const result = pomodoroReducer(afterFocus, {
      type: 'SELECT_SESSION',
      sessionType: 'shortBreak',
    })
    expect(result.eyesOpen).toBe(true)
  })

  it('closes only when a new Focus session is actually started', () => {
    const readyToFocus = { ...initialPomodoroState, sessionType: 'work', eyesOpen: true }
    const result = pomodoroReducer(readyToFocus, { type: 'START', now: 100000 })
    expect(result.eyesOpen).toBe(false)
  })

  it('does not close just from starting a break', () => {
    const readyForBreak = { ...initialPomodoroState, sessionType: 'shortBreak', eyesOpen: true }
    const result = pomodoroReducer(readyForBreak, { type: 'START', now: 100000 })
    expect(result.eyesOpen).toBe(true)
  })
})

describe('START / PAUSE', () => {
  it('computes an end timestamp from the remaining duration on start', () => {
    const result = pomodoroReducer(initialPomodoroState, { type: 'START', now: 100000 })
    expect(result.isRunning).toBe(true)
    expect(result.endTimestamp).toBe(100000 + DURATIONS.work * 1000)
  })

  it('is idempotent when already running', () => {
    const running = pomodoroReducer(initialPomodoroState, { type: 'START', now: 100000 })
    const again = pomodoroReducer(running, { type: 'START', now: 999999 })
    expect(again).toBe(running)
  })

  it('freezes the remaining time from the wall clock on pause', () => {
    const running = pomodoroReducer(initialPomodoroState, { type: 'START', now: 100000 })
    const paused = pomodoroReducer(running, { type: 'PAUSE', now: 100000 + 2000 })
    expect(paused.isRunning).toBe(false)
    expect(paused.endTimestamp).toBeNull()
    expect(paused.remaining).toBe(DURATIONS.work - 2)
  })
})

describe('notificationFor', () => {
  it('says the Pomodoro is done', () => {
    expect(notificationFor('work', false)).toEqual({ title: 'Pomodoro complete', body: 'Time for a break.' })
  })
  it('says a quote is unlocked after the 3rd Pomodoro', () => {
    expect(notificationFor('work', true)).toEqual({
      title: 'Quote unlocked',
      body: 'Naval has something to tell you.',
    })
  })
  it('says the break is over, short or long', () => {
    const over = { title: "Break's over", body: 'Ready for the next Pomodoro?' }
    expect(notificationFor('shortBreak', false)).toEqual(over)
    expect(notificationFor('longBreak', false)).toEqual(over)
  })
})
