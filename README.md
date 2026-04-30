<div align="center">

# Growth Function Fight Club

A math-based betting game where players learn asymptotic growth functions by wagering on arena battles between two randomly generated fighters. Each fighter's health and attack are mathematical growth functions of n — as n approaches a hidden billion-scale value, the dominant functions determine who wins. The game was built almost entirely with AI assistance using Perplexity (GPT-4.1), with character art from deepai.org (backgrounds removed via remove.bg) and sound effects from pixabay.com.

**Play it live:** [growthfunctionfightclub.onrender.com](https://growthfunctionfightclub.onrender.com)

</div>

## Overview

**Problem:** Students struggle to build intuition for asymptotic growth — memorizing big-O notation is not the same as understanding which functions dominate at scale.

**Motivation:** By framing growth functions as fighter stats and letting players bet real (in-game) gold on outcomes, the game creates a feedback loop where correct asymptotic reasoning is rewarded and mistakes are explained by an AI tutor in plain language.

### Goals

- Give players hands-on intuition for how functions like n², n log(n), √n, and constants compare at large n
- Reward correct asymptotic reasoning through a betting/currency system
- Provide immediate post-round AI explanations so players learn from every outcome
- Keep gameplay fun and replayable through randomized matchups and character variety

### Features

**Gameplay**
- [x] Randomized fighter matchups — 10 character classes × 25 growth function formulas for HP and ATK
- [x] Live battle simulation — animated tug-of-war bar sweeping from n=0 to n=1,000,000,000
- [x] Betting system — wager 100–500 gold per round with Min/Max quick buttons, win/lose based on asymptotic outcome
- [x] Game win/loss state — start with 500 gold; treasury hits 0 = game over, reach a high threshold = champion
- [x] MathJax formula rendering — formulas displayed as proper math notation (e.g., n², √n, n log n)

**AI Tutor**
- [x] Post-round AI explanation via OpenRouter → Google Gemini — plain-language breakdown of which functions dominated and why the player's bet was right or wrong
- [x] Rate limiting — 10 AI requests per minute per IP to prevent abuse

**Polish**
- [x] Immersive sound effects — betting sound, fight loop, win/lose/game-over/champion audio
- [x] Character model images per class
- [x] Share on X button on game-over and champion screens

### Software Stack / Technologies Used

**Frontend**
- HTML, CSS, JavaScript (ES modules)
- MathJax 4 for formula rendering

**Backend**
- Node.js + Express 5 (ESM)
- OpenRouter API → Google Gemini 3.1 Flash Lite (AI explanations)
- `express-rate-limit` — IP-based rate limiting on the AI endpoint

**Testing**
- Jest 30 + Supertest — unit tests for game logic (`gameLogic.test.js`) and server routes (`app.test.js`)
- Playwright — end-to-end tests covering all primary happy-path flows in a real Chromium browser (`tests/e2e/gffc.spec.js`)
- autocannon — performance benchmarks for static serving throughput and AI endpoint latency (`performance/benchmark.js`)
- `npm test` runs unit/integration tests; `npm run test_coverage` generates a coverage report; `npm run e2e` runs E2E tests; `npm run perf` runs the performance benchmark

**Hosting**
- Deployed on Render at [growthfunctionfightclub.onrender.com](https://growthfunctionfightclub.onrender.com)

## Quickstart

### Prerequisites

- Node.js 20+
- An [OpenRouter](https://openrouter.ai) API key

### Instructions

1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```
2. Create a `.env` file in the project root with your OpenRouter key:
   ```
   OPENROUTER_API_KEY=your_key_here
   ```
3. Start the server:
   ```bash
   npm start
   ```
4. Open `http://localhost:5000` in your browser.

### Running Tests

**Unit + integration tests:**
```bash
npm test
```

**Coverage report:**
```bash
npm run test_coverage
```

**End-to-end tests** (first-time setup downloads Chromium — only needed once):
```bash
npm run e2e:install
npm run e2e
```

After each run, an interactive HTML report is written to `playwright-report/index.html`. Open it in any browser to see per-test pass/fail status, timing, and screenshots of any failures — no extra command needed.

See [E2ETESTS.md](E2ETESTS.md) for a full breakdown of what each test covers and the design decisions behind Playwright's fake-clock and route-mocking setup.

**Performance benchmark:**
```bash
npm run perf
```

Starts the server automatically, benchmarks both endpoints, prints results to the terminal, and saves them to `performance/results.json`. Requires `OPENROUTER_API_KEY` in `.env` since Benchmark 2 makes real AI calls.

See [PERFORMANCETESTS.md](PERFORMANCETESTS.md) for methodology and established baselines.

### API Endpoints

| Method | Route | Description |
|--------|-------|-------------|
| `GET` | `/` | Serves the game HTML |
| `GET` | `/AiResponse/` | Returns an AI-generated explanation of the round outcome |

**`GET /AiResponse/` query parameters:**

| Parameter | Description |
|-----------|-------------|
| `leftHealthFormula` | Growth formula string for left fighter HP |
| `leftAttackFormula` | Growth formula string for left fighter ATK |
| `rightHealthFormula` | Growth formula string for right fighter HP |
| `rightAttackFormula` | Growth formula string for right fighter ATK |
| `userBetSide` | `"left"` or `"right"` |
| `winner` | `"left"` or `"right"` |

The endpoint is rate-limited to 10 requests per minute per IP.

## Structure

```
GFFC/
├── src/
│   ├── app.js              — Express app: static serving, GET /, GET /AiResponse/ with rate limiter
│   ├── server.js           — HTTP server entry point
│   └── app.test.js         — Supertest integration tests for server routes
├── public/
│   ├── GFFC.html           — Game UI: fighter panels, simulation bar, betting controls, end screens
│   ├── GFFC.css            — All game styles (dark fantasy theme, Cinzel fonts, glow effects)
│   ├── GFFC.js             — Game controller: battle generation, animation loop, UI updates, AI fetch
│   ├── gameLogic.js        — Pure functions: growth formula evaluation, battle simulation, win/loss math
│   ├── gameLogic.test.js   — Jest unit tests for all gameLogic exports
│   └── imgs/               — Character class images (Warrior, Mage, Rogue, Paladin, etc.)
│   └── sounds/             — Audio files (betSound, fightLoop, winSound, loseSound, etc.)
├── tests/
│   └── e2e/
│       └── gffc.spec.js    — Playwright E2E tests (15 tests across 7 suites)
├── playwright-report/
│   └── index.html          — Interactive HTML report, overwritten after every npm run e2e
├── performance/
│   ├── benchmark.js        — autocannon benchmark script for both endpoints
│   └── results.json        — Latest benchmark output (overwritten on each run)
├── playwright.config.js    — Playwright config: Chromium, webServer auto-start, 30 s timeout
├── E2ETESTS.md             — E2E test documentation: design decisions, suite breakdown
├── PERFORMANCETESTS.md     — Performance test documentation: methodology and baselines
├── package.json
└── .env                    — OPENROUTER_API_KEY (not committed)
```

**Growth formulas available** (25 total): `n`, `2n`, `3n`, `n²`, `2n²`, `n³`, `0.5n²`, `√n`, `log n`, `n log n`, `1000`, `500`, `2000`, `1/n`, `1/√n`, `1/log n`, `500+n²`, `500+n³`, `1000+n`, `1000+2n`, `0.1n³`, `0.01n³`, `2^(log₂n)`, `2^(1.2 log₂n)`, `n^2.5`

**Character classes** (10 total): Warrior, Mage, Rogue, Paladin, Archer, Necromancer, Monk, Berserker, Ranger, Assassin

## Coding & Collaboration Conventions

- Use semantic commit messages (see `CONTRIBUTING.md` for full details).
- Open an Issue for every distinct unit of work (lab task, feature, bug, refactor, research).
- Create branches from `main` named after the Issue: `<type>/short-kebab` (e.g., `feat/scheduler-phase1`).
- Commit changes incrementally with semantic commit messages.
- Open a Pull Request early (draft) and link the Issue.
- Request peer review (if required) before merging.
- Squash merge or rebase to keep `main` linear (unless told otherwise).
