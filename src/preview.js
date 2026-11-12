// Hidden URL switches for previewing taste work without playing through the
// timer. Nothing links to them; they only change what's drawn, never the
// timer state, the streak or anything saved in localStorage.
//
//   ?leaves=1   show the falling leaves right away (normally they need 3
//               finished Pomodoros)
function readParams() {
  try {
    return new URLSearchParams(window.location.search)
  } catch {
    return new URLSearchParams()
  }
}

export function previewLeaves() {
  return readParams().get('leaves') === '1'
}
