# GFFC — End-to-End Tests

## Overview

End-to-end tests for Growth Function Fight Club are written with [Playwright](https://playwright.dev/) and live in `tests/e2e/gffc.spec.js`. They spin up the real Express server, open a real Chromium browser, and exercise the game the same way a player would — clicking buttons, reading the DOM, and verifying outcomes.

**Run the tests:**
```bash
npm run e2e
```

**First-time setup** (downloads Chromium, only needed once):
```bash
npm run e2e:install
```

After every run, Playwright writes an interactive HTML report to `playwright-report/index.html`. Open it in any browser to see per-test pass/fail status, individual timing, and screenshots of any failures. The file is overwritten on each run — no extra command is needed to generate it.

---

## Key Design Decisions

### 1. Why Playwright?
The game is a browser-based single-page app. The core value proposition — fighters are randomly generated, a simulation animates over time, and betting outcomes change the treasury — cannot be verified by unit tests alone. Playwright lets us test the full stack: the Express server, the static file serving, the browser-side JavaScript, and the DOM updates all at once.

### 2. Fake Clock (`page.clock`)
The simulation loop in `runSimulation()` runs 161 steps with a 40 ms delay between each:
```js
for (let i = 0; i <= SIM_STEPS; i++) {
    // ... update DOM ...
    await new Promise(r => setTimeout(r, STEP_DELAY_MS)); // 40 ms
}
```
That is **6,440 ms of real waiting per bet**. With five simulation tests that would add over 30 seconds to the suite.

Before navigating to the page, each affected test calls:
```js
await page.clock.install();
await page.goto('/');
```

`page.clock.install()` must happen before `goto()` so the page's scripts start up using the fake clock. Then:
```js
await page.clock.runFor(7_000);
```
This advances the fake clock by 7,000 ms, firing every registered `setTimeout` callback along the way — including the ones registered *during* execution (because each loop iteration registers the next timer only after the previous one resolves). The entire 161-step simulation completes in milliseconds.

### 3. AI Endpoint Mocking (`page.route`)
After each battle, the `❓ Why did I win/lose?` button fetches `GET /AiResponse/` which calls the OpenRouter/Gemini API. Running real API calls in tests would:
- Require a valid `OPENROUTER_API_KEY` in every environment
- Make tests non-deterministic (network latency, rate limits, model output changes)
- Burn tokens on every test run

Instead, tests intercept the request at the browser level before it ever leaves the browser:
```js
await page.route('**/AiResponse/**', route =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ explanation: 'Mocked AI explanation for testing.' }),
  })
);
```
The server never receives the request. No tokens are spent. The response is 100% deterministic.

### 4. Game Over / Won via DOM Manipulation
The `playerCurrency` variable is scoped inside `GFFC.js` and not exposed on `window`. That means there is no clean way to force a specific battle outcome (win vs. loss) from outside the module. Waiting for random battles to produce a game-over or game-won state would make these tests slow and non-deterministic.

Instead, the end-screen tests trigger the overlays the same way `runSimulation()` does — by toggling the `hidden` CSS class directly:
```js
await page.evaluate(() => {
    document.getElementById('gameScreen').classList.add('hidden');
    document.getElementById('gameOver').classList.remove('hidden');
});
```
This is intentional: the unit tests for `checkGameEnd()` already prove the logic that decides *when* the screen should appear. The E2E tests focus on what happens *after* it appears — that the overlay is visible and that clicking `.btn-restart` fully resets the game.

---

## Test Suites

### Suite 1 — Page Load (3 tests)
Verifies the server serves the HTML and that `restartGame()` runs correctly on `window.onload` before the player does anything.

| Test | What it checks |
|---|---|
| Loads with correct initial game state | `#currency` = 500, `#betAmount` = 100, bet buttons visible, `#gameScreen` visible, `#gameOver` and `#gameWon` hidden |
| Populates fighter cards with valid class names | `#char1Class` and `#char2Class` each contain one of the 10 valid class names, confirming `generateBattle()` and `updateDisplay()` ran |
| Battle history is empty before any bet | `#battleHistory` contains zero `.battle-result` elements, confirming `restartGame()` cleared it |

---

### Suite 2 — Bet Controls (2 tests)
Verifies the Min / Max shortcut buttons update `#betAmount` without triggering a simulation.

| Test | What it checks |
|---|---|
| Max button sets stake to full treasury | Clicking Max writes `playerCurrency` (500) to `#betAmount` |
| Min button resets stake to 100 | After pressing Max, pressing Min snaps the value back to 100 |

---

### Suite 3 — Simulation Happy Path (5 tests)
The core game loop. All tests in this suite install the fake clock in `beforeEach` so `setTimeout` calls resolve instantly.

| Test | What it checks |
|---|---|
| Buttons disable immediately on bet | `#betWarriorBtn`, `#betMageBtn`, and `#betAmount` are all disabled the moment `gamble()` is called — preventing double-bets during animation |
| Treasury updates after simulation | After `runFor(7000)`, `#currency` is no longer 500; the only valid values are 400 (loss) or 600 (win) with the default 100-gold stake |
| Buttons re-enable after simulation | `setButtonsDisabled(false)` at the end of `runSimulation()` restores all three interactive elements |
| Battle-result card appears in history | `addBattleResult()` creates exactly one `.battle-result` card in `#battleHistory` |
| nDisplay increments during simulation | After advancing 250 ms (≈ 6 steps), `#nDisplay` is no longer `"n : 0 / 1,000,000,000"`, confirming the animation loop is actively writing n values to the DOM |

> **Note on the nDisplay test:** The final value of `n = 1,000,000,000` cannot be asserted after a full simulation because `updateDisplay()` immediately resets `#nDisplay` to `"n : 0 / 1,000,000,000"` when setting up the next battle. Checking a mid-simulation snapshot is the correct approach.

---

### Suite 4 — Multiple Bets (1 test)

| Test | What it checks |
|---|---|
| History accumulates one entry per bet | Two sequential bets produce exactly two `.battle-result` cards — no duplication, no missed updates |

Starting gold is 500 and each bet is 100, so the worst-case treasury after two bets is 300 — well above the 99-gold game-over threshold. The game is guaranteed to stay in the `continue` branch for both bets, keeping this test deterministic.

---

### Suite 5 — Game End Screens (2 tests)

| Test | What it checks |
|---|---|
| Game-over overlay + restart | After DOM manipulation shows `#gameOver`, clicking `.btn-restart` calls `restartGame()`: `#gameScreen` reappears, `#gameOver` hides, treasury resets to 500, history clears |
| Game-won overlay + restart | Same flow for `#gameWon` |

---

### Suite 6 — AI Explanation Button (1 test)

| Test | What it checks |
|---|---|
| "Why did I win/lose?" shows mocked explanation | After a completed bet, clicking `.why-btn` fires a `fetch` to `/AiResponse/`, which is intercepted by `page.route()`. The `.ai-text` div becomes visible and displays the hardcoded mock response |

---

### Suite 7 — Input Validation (1 test)

| Test | What it checks |
|---|---|
| Stake below 100 blocks simulation | Setting `#betAmount` to 50 and clicking bet triggers a browser `alert` (auto-dismissed by Playwright's dialog handler) and leaves all buttons enabled — `setButtonsDisabled(true)` is never reached |
