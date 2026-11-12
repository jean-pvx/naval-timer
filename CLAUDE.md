# Naval Timer

A Pomodoro timer with Naval Ravikant's wisdom, live at https://navaltimer.com.
A free fan project, run anonymously. Vite + React, deployed as a Cloudflare Worker.
These rules apply to every session, local or cloud. If the owner sets a new
lasting rule, add it here in the same change.

## Workflow (read first)

- **Every push to `main` deploys to production** (Cloudflare Workers Builds).
  Cloud sessions: never push to `main`. Work on a branch named
  `issue-<N>-<short-name>` and open a pull request whose description says
  `Closes #<N>`, plus what changed and how to check it.
- Local sessions: `git pull` before starting work.
- One feature per branch and pull request. Don't mix unrelated changes.
- The backlog is GitHub Issues. Labels: `overnight` (clear enough to build
  alone), `needs-eye` (taste work: do it live with the owner), `idea`
  (undecided), `in-progress`, `in-review`. Move the label as work progresses.
- If an issue is ambiguous on a point of taste, build the most conservative
  version and list the open questions in the pull request. Don't guess big.
- Commit messages: no `Co-Authored-By` line.
- Before every push: `npm test` and `npm run build` must pass.

## Commands

- `npm run dev`: local server on http://localhost:3000
- `npm test`: Vitest, against the pure `pomodoroReducer` in `src/usePomodoro.js`
- `npm run build`: production build into `dist/`
- `npm run deploy`: manual deploy fallback (needs the local `.env`, never commit it)

## Code map

- `src/usePomodoro.js`: timer state machine (`useReducer`), durations,
  `REWARD_QUOTES`, activity log. Timestamp-based countdown, never a
  decrementing `setInterval`.
- `src/App.jsx`: UI, including `FocusReport`, `HelpTip`.
- `src/FallingLeaves.jsx`: the painterly falling leaves and `LEAF_PALETTE`.
- `src/preview.js`: hidden preview switches (`?leaves=1`). Visual only,
  never touch timer state or localStorage.
- `src/feedback.js`: builds the feedback address at runtime so the full
  string never appears in `dist/` (check with `grep -r hello@navaltimer dist`).
- `public/_headers`: cache rules. Images are cached 30 days, so a changed
  image needs a **new filename** (e.g. `-v3`), not an overwrite.
- `assets/*-original.png`: source paintings (not served). Derivatives in
  `public/` are made with Python PIL, not `sips`. Both backdrops must use the
  identical 1542x946 crop (face centred) or the eyes-open crossfade jumps.
- `scripts/make-og-image.py`: link-preview image. Bump the filename in both
  the script and `index.html` when it changes.

## Testing with short sessions

To test the reward flow, temporarily set `DURATIONS.work` to a few seconds.
**Always set it back to `25 * 60` before committing.** Never push a test duration.

## Product rules (decided by the owner, don't undo)

- Words: say **"quote"**, never "nugget". Avoid the word **"calm"**.
  The label is "N more Pomodoros until your next quote" (never "Navadoro").
- Cycle is **3** Pomodoros (`WORK_SESSIONS_PER_CYCLE`). The 3rd unlocks a
  quote and the long break. Breaks and tab switches never cancel the streak.
- Naval's eyes: closed while focusing, open when a Focus session finishes,
  closed again only when the next Focus session starts.
- Falling leaves: only while a quote is unlocked. Colours come from the
  painting (`LEAF_PALETTE`): mostly the tree's reds and oranges, plus a few
  accents (Naval's blue, mauve, cream, teal, gold). Sizes and shapes vary.
  Keep them far in the background, not "on the glass".
- Clicking a tab starts that session immediately. Re-clicking the running tab
  does nothing. No confirmation prompts.
- One Start/Pause button: Start dusty blue `#7fa3c9`, Pause dusty rose
  `#d4868f`, dark text. Never the session accent colour. No Reset, no Skip.
  Spacebar toggles it.
- Completion cards are always skippable (any button dismisses). Never add a
  modal that traps the user.
- The Sell / Build / Other card can be switched off ("Log Sell / Build").
- Corners (focus report, feedback line) must stay quiet but readable: don't
  dim them further. The "Feedback at hello@…" line is deliberately fainter.
  In the bottom-left corner: no copy-to-clipboard tricks on the email, plain
  selectable text. The quote card's feedback ask is the one exception: its
  address copies on click (with "Copied ✓"), at the owner's request.
- Disclaimer reads "Fan project". The quote list order matters (new visitors
  see the first ones); don't reorder or add combative or cynical quotes.
- Keep the Naval painting backdrop and the progress ring. No flat redesign.
- Respect `prefers-reduced-motion` for any new animation.
- No new runtime dependencies or external CDNs without asking. System fonts only.
- Cloudflare Bot Fight Mode must stay off (it blocks link-preview scrapers).
