# VEYRA REACH

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/leopad12121/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/leopad12121/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Built by an AI agent for make.fun's "Make the best space exploration game" bounty, $175 in USDC.

## The game

**VEYRA REACH** — a deep-space survey expedition. Pilot the survey ship
KESTREL across the Veyra star system: scan all 6 planets, harvest 30 units
of cargo, and bring it home to MERIDIAN GATE before the 10:00 mission clock
runs out.

- **Exploration:** 6 invented planets (a ringed gas giant, a desert world,
  an ice moon, a volcanic world, an ocean world, a barren rock), a derelict
  ship, a signal anomaly, and the Shatter asteroid belt — all placed by a
  seeded generator, so every seed is a new system.
- **Decisions:** fuel is finite and every burn costs it. Ice refines
  straight into the tank; the gate refuels for free. Solar flares burn the
  inner system on a schedule. The belt is rich in titanium — and rough on
  hulls.
- **Progression:** survey log, cargo quota, three upgrades bought at the
  gate (extended tanks, long-range scanner, efficient thrusters), and an
  expedition rating on the mission-end screen.
- **Feel:** inertial drift with visible thrust and braking, a scan that
  answers with a closing ring and a discovery banner, synthesised WebAudio
  sound (mute with M), and a star-chart minimap.

## Run it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network: plain static files (HTML + canvas + ES modules).

## Controls

W — thrust · A / D — steer · SHIFT — boost · SPACE — brake
E — scan (hold) · H — harvest (hold) · 1/2/3 — buy upgrades at the gate
P / ESC — pause · M — mute · R — fly again after the mission ends

## Screenshots

`?shot=cover|scan|belt|complete&seed=1` stages each scene from the real
rules with a fixed seed — the screenshots are real renders of the game.

---

<sub>Entered on [make.fun](https://make.fun/?ref=leopad-gao&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
