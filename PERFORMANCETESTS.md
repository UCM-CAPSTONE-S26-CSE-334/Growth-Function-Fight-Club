# GFFC — Performance Tests

## Overview

Performance benchmarks for Growth Function Fight Club live in `performance/benchmark.js` and are run with:

```bash
npm run perf
```

The script starts the Express server on a random port automatically — no server needs to be running beforehand. It runs both benchmarks sequentially, prints a results table to the terminal, then shuts down and exits.

> **Requires** `OPENROUTER_API_KEY` in `.env` because Benchmark 2 fires real requests at the AI endpoint.

---

## Tool: autocannon

[autocannon](https://github.com/mcollina/autocannon) is a Node.js HTTP benchmarking library. You give it a URL, a concurrency level, and a duration. It opens that many persistent connections and fires as many requests as possible for the given time window, recording every response. At the end it reports:

- **Throughput** — total requests completed and requests/sec (avg and max)
- **Latency distribution** — avg, p50, p97.5, p99, and max response time in milliseconds
- **Error count** — any non-2xx or connection-failed responses

It was chosen over Artillery because GFFC has only two routes and needs simple baseline numbers, not complex multi-step scenario scripts. autocannon requires zero config files and runs entirely in Node.js, matching the project's existing stack.

---

## Benchmark 1 — Static Serving (`GET /`)

### What it does
Opens **10 concurrent connections** to `GET /` and fires requests for **5 seconds** using autocannon's programmatic API.

### What it measures
- Requests per second (throughput)
- Latency at p50, p97.5, p99, and max
- Error rate

### Why this endpoint
`GET /` is served by `express.static()`, which reads `GFFC.html` from disk and streams it to the client. This is the first thing every player hits — if the server is slow or misconfigured here, nobody reaches the game. Benchmarking it under 10 concurrent connections approximates a small burst of simultaneous players and establishes whether Express is serving static assets efficiently.

### Why 10 connections / 5 seconds
10 concurrent connections is a realistic small-burst load for a course project deployment. 5 seconds gives autocannon enough samples to produce a stable distribution without running long. Together they generate thousands of requests — enough for the latency percentiles (p97.5, p99) to be statistically meaningful rather than noise.

### Established baseline (measured on this machine)

| Metric | Value |
|---|---|
| Total requests | 32,156 |
| Req / sec (avg) | 6,431.6 |
| Req / sec (max) | 7,039 |
| Latency avg | 1.17 ms |
| Latency p50 | 1 ms |
| Latency p97.5 | 2 ms |
| Latency p99 | 3 ms |
| Latency max | 27 ms |
| Errors | 0 |

These numbers mean the static serving layer is healthy: sub-2 ms for 97.5% of requests with zero errors under sustained concurrent load.

---

## Benchmark 2 — AI Endpoint (`GET /AiResponse/`)

### What it does
Fires **8 sequential timed requests** to `GET /AiResponse/` using Node's built-in `fetch`, recording wall-clock milliseconds for each. Calculates average, min, and max response time across the 8 samples.

### What it measures
- End-to-end response time per request (avg, min, max)
- Whether all requests return HTTP 200 within the rate limit window

### Why not use autocannon here
The AI endpoint is protected by `express-rate-limit` at **10 requests per minute per IP**. A high-concurrency autocannon run would immediately exhaust that cap and collect nothing but HTTP 429 responses — throughput and latency numbers derived from rate-limit rejections are meaningless as a performance baseline. Sequential requests spaced naturally by the time each one takes stay well under the 10 req/min ceiling.

### Why 8 requests
8 is enough samples to compute a representative average while staying safely under the 10 req/min cap. Even at the fastest observed response time (~1,469 ms), 8 sequential requests take roughly 12 seconds of real time — far below the 60-second rate-limit window.

### What the latency includes
The measured time is the full round-trip:

```
benchmark → Express route handler → OpenRouter API → Gemini model → Express → benchmark
```

The Express route itself adds negligible overhead (a few milliseconds at most). The dominant cost is the external AI call to OpenRouter/Gemini. This is intentional — the number a player experiences when clicking "❓ Why did I win/lose?" is this full end-to-end latency, so that is the number worth documenting.

### Why the rate limit itself is a performance characteristic
The 10 req/min cap is configured in `src/app.js` via `express-rate-limit`. It exists to prevent a single client from flooding the OpenRouter API and exhausting the project's token quota. Documenting it here means anyone reviewing the project understands the designed throughput ceiling for this endpoint: **10 AI explanations per minute per user**, after which the server returns HTTP 429 with a friendly retry message instead of crashing or silently dropping requests.

### Established baseline (measured on this machine)

| Request | Response time |
|---|---|
| 1 | 1,684 ms |
| 2 | 1,469 ms |
| 3 | 7,963 ms ← outlier (external API cold-start) |
| 4 | 1,485 ms |
| 5 | 1,960 ms |
| 6 | 1,546 ms |
| 7 | 1,587 ms |
| 8 | 1,638 ms |

| Metric | Value |
|---|---|
| Average | 2,417 ms |
| Min | 1,469 ms |
| Max | 7,963 ms |
| HTTP errors | 0 |

Request 3 is a clear outlier at ~8 seconds, consistent with a Gemini model cold-start. Excluding it, the remaining 7 requests cluster tightly between 1,469–1,960 ms, giving a realistic steady-state average closer to **1,624 ms**. Both the full average and the cold-start outlier are worth keeping in the documented baseline because players will occasionally experience that slower first call.

---

## Persisted Results (`results.json`)

After every run the script writes `performance/results.json` alongside the terminal output. The file is overwritten each time, so it always reflects the most recent benchmark. Committing it to the repository serves as documented baseline evidence.

Example structure:

```json
{
  "timestamp": "2026-04-30T21:42:52.658Z",
  "staticServing": {
    "url": "GET /",
    "connections": 10,
    "durationSeconds": 5,
    "totalRequests": 32928,
    "reqPerSecAvg": 6586,
    "reqPerSecMax": 7202,
    "latencyMs": {
      "avg": 1.15,
      "p50": 1,
      "p97_5": 2,
      "p99": 3,
      "max": 39
    },
    "errors": 0
  },
  "aiEndpoint": {
    "url": "GET /AiResponse/",
    "samples": 8,
    "responseTimesMs": [1821, 1747, 1782, 6344, 1976, 1492, 1937, 11615],
    "latencyMs": {
      "avg": 3589,
      "min": 1492,
      "max": 11615
    },
    "rateLimitPerMinute": 10,
    "note": "Latency includes full round-trip to OpenRouter/Gemini API."
  }
}
```

---

## Re-running the Benchmark

Run `npm run perf` at any time to produce a fresh set of numbers. The terminal output and `performance/results.json` are both updated on each run. Results will vary slightly based on:

- Machine load at the time of the run
- OpenRouter/Gemini API response time (network latency, model load)
- Node.js file-system cache state for the static file

If the static serving latency climbs significantly above the baseline (e.g., avg > 10 ms) or errors appear, that signals a regression in how Express is configured. If AI endpoint latency consistently exceeds 10 seconds, it likely indicates an issue with the OpenRouter API key or quota.
