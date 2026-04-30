import { test, expect } from '@playwright/test';

const VALID_CLASSES = [
  'Warrior', 'Mage', 'Rogue', 'Paladin', 'Archer',
  'Necromancer', 'Monk', 'Berserker', 'Ranger', 'Assassin',
];

// The simulation loop runs 161 steps (i = 0..160) × 40 ms each = 6,440 ms.
// We advance 7,000 ms to cover it with a comfortable buffer.
const SIM_ADVANCE_MS = 7_000;

// ─── Suite 1: Page Load ────────────────────────────────────────────────────
//
// These tests verify that navigating to "/" produces a fully initialised game
// board.  Nothing is clicked — we are only reading DOM state that restartGame()
// sets up on window.onload.

test.describe('Page Load', () => {

  test('loads with the correct initial game state', async ({ page }) => {
    // WHY: Ensures the server serves the HTML and that restartGame() runs on
    // load, producing predictable starting values before the player does
    // anything.  A broken server route or a JS exception on load would fail
    // here immediately.
    await page.goto('/');

    await expect(page.locator('#currency')).toHaveText('500');
    await expect(page.locator('#betAmount')).toHaveValue('100');
    await expect(page.locator('#betWarriorBtn')).toBeVisible();
    await expect(page.locator('#betMageBtn')).toBeVisible();
    await expect(page.locator('#gameScreen')).toBeVisible();
    await expect(page.locator('#gameOver')).toBeHidden();
    await expect(page.locator('#gameWon')).toBeHidden();
  });

  test('populates both fighter cards with valid class names', async ({ page }) => {
    // WHY: generateBattle() randomly assigns one of 10 character classes to
    // each side.  This test confirms that the random selection actually lands
    // in the allowed set and that the class label elements are updated in the
    // DOM — catching any regression in generateBattle() or updateDisplay().
    await page.goto('/');

    const leftClass  = (await page.locator('#char1Class').textContent()) ?? '';
    const rightClass = (await page.locator('#char2Class').textContent()) ?? '';

    expect(VALID_CLASSES).toContain(leftClass.trim());
    expect(VALID_CLASSES).toContain(rightClass.trim());
  });

  test('battle history is empty before any bet is placed', async ({ page }) => {
    // WHY: restartGame() clears innerHTML on #battleHistory.  If that line
    // were missing, residual entries from a previous round could persist across
    // restarts, breaking the "Battle Chronicle" display.
    await page.goto('/');

    await expect(page.locator('.battle-result')).toHaveCount(0);
  });

});

// ─── Suite 2: Bet Controls ────────────────────────────────────────────────
//
// Tests for the Min / Max shortcut buttons that adjust #betAmount without
// triggering a simulation.

test.describe('Bet Controls', () => {

  test('Max button sets the stake to the full treasury (500)', async ({ page }) => {
    // WHY: setBetMax() reads playerCurrency (500 at game start) and writes it
    // to #betAmount.  If playerCurrency were undefined or the DOM write were
    // broken, the value would stay at 100 or become NaN.
    await page.goto('/');

    await page.getByRole('button', { name: 'Max' }).click();

    await expect(page.locator('#betAmount')).toHaveValue('500');
  });

  test('Min button resets the stake to 100', async ({ page }) => {
    // WHY: setBetMin() hard-codes 100.  We first press Max so the value is
    // definitely not 100, then press Min to confirm it snaps back, covering
    // the round-trip through both helpers.
    await page.goto('/');

    await page.getByRole('button', { name: 'Max' }).click();
    await page.getByRole('button', { name: 'Min' }).click();

    await expect(page.locator('#betAmount')).toHaveValue('100');
  });

});

// ─── Suite 3: Simulation Happy Path ──────────────────────────────────────
//
// These tests exercise the full runSimulation() flow.  We use Playwright's
// fake-clock API so the 161-step × 40 ms animation completes in milliseconds
// rather than 6+ real seconds.
//
// HOW THE CLOCK WORKS:
//   page.clock.install() replaces the browser's setTimeout / setInterval with
//   a fake implementation before the page's own scripts run.
//
//   page.clock.runFor(ms) advances the fake clock by `ms` milliseconds,
//   firing every registered timer callback along the way — including new ones
//   that are registered mid-execution (which is exactly how the for-await loop
//   in runSimulation() works: each iteration registers the next 40 ms timer
//   only after the previous one resolves).
//
// We install the clock in beforeEach so every test in this suite starts from
// a consistent baseline without repeating the two-line setup.

test.describe('Simulation — Happy Path', () => {

  test.beforeEach(async ({ page }) => {
    // Install BEFORE goto so the page scripts pick up the fake clock on load.
    await page.clock.install();
    await page.goto('/');
  });

  test('bet buttons and stake input disable the moment a bet is placed', async ({ page }) => {
    // WHY: setButtonsDisabled(true) is the first thing runSimulation() does
    // after the user clicks.  If it were missing, a player could double-click
    // and launch two overlapping simulations, corrupting playerCurrency.
    //
    // We do NOT call runFor() here — the frozen clock keeps the simulation
    // paused at its very first await, so the disabled state holds indefinitely
    // for as long as this assertion needs to check it.
    await page.locator('#betWarriorBtn').click();

    await expect(page.locator('#betWarriorBtn')).toBeDisabled();
    await expect(page.locator('#betMageBtn')).toBeDisabled();
    await expect(page.locator('#betAmount')).toBeDisabled();
  });

  test('treasury updates to a new value after the simulation resolves', async ({ page }) => {
    // WHY: The core game loop — calculateWinnings() is called after
    // simulateBattleFinal() and the result is written to #currency.  This test
    // proves the whole chain fires: timers complete → battle resolves →
    // currency DOM element reflects the outcome.
    //
    // Starting treasury is 500 and the default stake is 100, so the only two
    // possible outcomes are 600 (win) or 400 (loss).
    await page.locator('#betWarriorBtn').click();
    await page.clock.runFor(SIM_ADVANCE_MS);

    await expect(page.locator('#currency')).not.toHaveText('500', { timeout: 5_000 });

    const raw   = (await page.locator('#currency').textContent()) ?? '';
    const value = parseInt(raw.replace(/,/g, ''), 10);
    expect([400, 600]).toContain(value);
  });

  test('bet buttons and stake input re-enable once the simulation finishes', async ({ page }) => {
    // WHY: setButtonsDisabled(false) is called at the end of runSimulation()
    // (for the continue branch) and before returning in both game-end branches.
    // If it were missing the player would be locked out after their first bet.
    await page.locator('#betWarriorBtn').click();
    await page.clock.runFor(SIM_ADVANCE_MS);

    await expect(page.locator('#betWarriorBtn')).toBeEnabled({ timeout: 5_000 });
    await expect(page.locator('#betMageBtn')).toBeEnabled();
    await expect(page.locator('#betAmount')).toBeEnabled();
  });

  test('a .battle-result card is inserted into the history after the bet resolves', async ({ page }) => {
    // WHY: addBattleResult() creates the history card.  This test confirms it
    // runs after simulateBattleFinal() and that the card actually appears in
    // #battleHistory — covering both the function call and the DOM insertion.
    await page.locator('#betWarriorBtn').click();
    await page.clock.runFor(SIM_ADVANCE_MS);

    await expect(page.locator('.battle-result')).toHaveCount(1, { timeout: 5_000 });
  });

  test('nDisplay increments during the simulation as n grows toward 1,000,000,000', async ({ page }) => {
    // WHY: Every loop iteration writes the current n to #nDisplay.  Advancing
    // the clock partway (250 ms covers ~6 steps at 40 ms/step) and asserting
    // the display is no longer "n : 0 / …" proves the counter is actually
    // ticking — the animation loop is running and the DOM is being updated.
    //
    // NOTE: We cannot assert the FINAL value of 1,000,000,000 because
    // updateDisplay() resets #nDisplay back to "n : 0 / 1,000,000,000"
    // immediately after the loop ends (to prepare the board for the next
    // battle).  Checking the mid-simulation value is the correct approach.
    await page.locator('#betWarriorBtn').click();

    // Advance just enough clock time to complete a handful of steps
    await page.clock.runFor(250);
    const midText = (await page.locator('#nDisplay').textContent()) ?? '';
    expect(midText).not.toBe('n : 0 / 1,000,000,000');

    // Finish the simulation so the test tears down cleanly
    await page.clock.runFor(SIM_ADVANCE_MS);
    await expect(page.locator('#betWarriorBtn')).toBeEnabled({ timeout: 5_000 });
  });

});

// ─── Suite 4: Multiple Bets ───────────────────────────────────────────────
//
// Verifies that state accumulates correctly across more than one bet.

test.describe('Multiple Bets', () => {

  test('battle history gains one entry per completed bet', async ({ page }) => {
    // WHY: After each runSimulation() call, addBattleResult() prepends a card
    // to #battleHistory.  Two bets must produce exactly two cards — not one
    // (history not updating) and not three (history duplicating).
    //
    // Starting at 500 gold, betting 100 each time, the worst case after two
    // bets is 300 gold — well above the 99-gold game-over threshold — so we
    // are guaranteed to stay in the "continue" branch for both bets.
    await page.clock.install();
    await page.goto('/');

    // First bet — left side
    await page.locator('#betWarriorBtn').click();
    await page.clock.runFor(SIM_ADVANCE_MS);
    await expect(page.locator('.battle-result')).toHaveCount(1, { timeout: 5_000 });
    await expect(page.locator('#betWarriorBtn')).toBeEnabled({ timeout: 5_000 });

    // Second bet — right side
    await page.locator('#betMageBtn').click();
    await page.clock.runFor(SIM_ADVANCE_MS);
    await expect(page.locator('.battle-result')).toHaveCount(2, { timeout: 5_000 });
  });

});

// ─── Suite 5: Game End Screens ────────────────────────────────────────────
//
// The game-over and game-won conditions are triggered by checkGameEnd(), which
// is a pure function fully covered by unit tests.  Here we focus on the UI
// layer: do the overlay screens appear correctly, and does clicking the restart
// button fully reset the game state?
//
// We trigger the screens via page.evaluate() — mirroring the exact DOM class
// changes that runSimulation() makes — so we aren't forced to win/lose a
// non-deterministic number of battles to reach these states.

test.describe('Game End Screens', () => {

  test('game-over overlay appears and restart resets the full game state', async ({ page }) => {
    // WHY: When checkGameEnd() returns "lost", runSimulation() hides #gameScreen
    // and reveals #gameOver.  Clicking .btn-restart calls restartGame(), which
    // must re-show the game board, clear history, and reset treasury to 500.
    await page.goto('/');

    await page.evaluate(() => {
      document.getElementById('gameScreen').classList.add('hidden');
      document.getElementById('gameOver').classList.remove('hidden');
    });

    await expect(page.locator('#gameOver')).toBeVisible();
    await expect(page.locator('#gameScreen')).toBeHidden();

    await page.locator('#gameOver .btn-restart').click();

    await expect(page.locator('#gameScreen')).toBeVisible();
    await expect(page.locator('#gameOver')).toBeHidden();
    await expect(page.locator('#currency')).toHaveText('500');
    await expect(page.locator('.battle-result')).toHaveCount(0);
  });

  test('game-won overlay appears and restart resets the full game state', async ({ page }) => {
    // WHY: Same as above but for the "won" branch.  The two overlays share the
    // same .btn-restart class, so we scope the click to #gameWon to confirm
    // the correct button is wired up.
    await page.goto('/');

    await page.evaluate(() => {
      document.getElementById('gameScreen').classList.add('hidden');
      document.getElementById('gameWon').classList.remove('hidden');
    });

    await expect(page.locator('#gameWon')).toBeVisible();
    await expect(page.locator('#gameScreen')).toBeHidden();

    await page.locator('#gameWon .btn-restart').click();

    await expect(page.locator('#gameScreen')).toBeVisible();
    await expect(page.locator('#gameWon')).toBeHidden();
    await expect(page.locator('#currency')).toHaveText('500');
    await expect(page.locator('.battle-result')).toHaveCount(0);
  });

});

// ─── Suite 6: AI Explanation Button ──────────────────────────────────────
//
// The "❓ Why did I win/lose?" button inside each .battle-result card fires a
// fetch() to /AiResponse/ and displays the JSON explanation.
//
// We intercept that request with page.route() and return a hardcoded response
// so: (a) no real tokens are spent, (b) the test is fully deterministic, and
// (c) we can assert the exact text that ends up in .ai-text.

test.describe('AI Explanation Button', () => {

  test('clicking "Why did I win/lose?" reveals the mocked AI explanation', async ({ page }) => {
    // WHY: addBattleResult() creates a .why-btn button with an async click
    // handler that fetches /AiResponse/ and writes the JSON explanation into
    // a .ai-text div (initially hidden).  This test confirms the fetch fires,
    // the route mock is respected, the div becomes visible, and the text is
    // populated — covering the entire AI-explanation UI path end-to-end.
    await page.route('**/AiResponse/**', route =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ explanation: 'Mocked AI explanation for testing.' }),
      })
    );

    await page.clock.install();
    await page.goto('/');

    // Complete a bet so a history card (with the help button) exists
    await page.locator('#betWarriorBtn').click();
    await page.clock.runFor(SIM_ADVANCE_MS);
    await expect(page.locator('.battle-result')).toHaveCount(1, { timeout: 5_000 });

    await page.locator('.why-btn').first().click();

    await expect(page.locator('.ai-text').first()).toBeVisible({ timeout: 5_000 });
    await expect(page.locator('.ai-text').first())
      .toHaveText('Mocked AI explanation for testing.');
  });

});

// ─── Suite 7: Input Validation ────────────────────────────────────────────
//
// gamble() guards against invalid bets with isValidBet() before starting the
// simulation.  An invalid bet must surface as a browser alert and must NOT
// lock the buttons or start a simulation.

test.describe('Input Validation', () => {

  test('a stake below the 100-gold minimum shows an alert and blocks the simulation', async ({ page }) => {
    // WHY: isValidBet(bet, currency) returns false when bet < 100.  gamble()
    // then calls alert() and returns early — setButtonsDisabled(true) is never
    // reached.  This confirms the guard is in place: without it a sub-100 bet
    // would silently start a simulation and subtract from playerCurrency.
    //
    // We register a dialog handler before clicking so Playwright auto-dismisses
    // the alert; without it the test would hang waiting for the modal.
    await page.goto('/');

    await page.locator('#betAmount').fill('50');

    page.once('dialog', dialog => dialog.accept());
    await page.locator('#betWarriorBtn').click();

    // Buttons must still be enabled — simulation was never started
    await expect(page.locator('#betWarriorBtn')).toBeEnabled();
    await expect(page.locator('#betMageBtn')).toBeEnabled();
  });

});
