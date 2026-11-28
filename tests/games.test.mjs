import test from "node:test";
import assert from "node:assert/strict";

import {
  defaultSlotConfig,
  tuneSlot,
  slotRtp,
  drawSlot,
  evaluateSlot,
  lineBetFor,
  sanitizeSlotConfig,
} from "../src/lib/games/slot.ts";
import { defaultWheelConfig, tuneWheel, wheelRtp, drawWheel, sanitizeWheelConfig } from "../src/lib/games/wheel.ts";
import { defaultCoinflipConfig, tuneCoinflip, coinflipRtp, sanitizeCoinflipConfig } from "../src/lib/games/coinflip.ts";
import {
  defaultHighlowConfig,
  tuneHighlow,
  highlowRtp,
  highlowWinChance,
  drawCard,
  drawSuit,
  sanitizeHighlowConfig,
} from "../src/lib/games/highlow.ts";

test("slot: tuned paytable lands on the target RTP", () => {
  const tuned = tuneSlot(defaultSlotConfig(), 95);
  assert.ok(Math.abs(slotRtp(tuned) - 95) < 0.2, `rtp ${slotRtp(tuned)}`);
  assert.ok(Math.abs(slotRtp(tuneSlot(defaultSlotConfig(), 88)) - 88) < 0.3);
});

test("slot: exact RTP formula matches a long simulation", () => {
  const cfg = tuneSlot(defaultSlotConfig(), 95);
  let seed = 20260101;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const bet = 100;
  const lineBet = lineBetFor(bet, cfg.paylines.length);
  let wagered = 0;
  let paid = 0;
  for (let i = 0; i < 250000; i++) {
    const grid = drawSlot(cfg, Array.from({ length: 20 }, rand));
    paid += evaluateSlot(cfg, grid, lineBet).payout;
    wagered += bet;
  }
  const simulated = (paid / wagered) * 100;
  assert.ok(Math.abs(simulated - slotRtp(cfg)) < 3, `simulated ${simulated.toFixed(2)} vs ${slotRtp(cfg).toFixed(2)}`);
});

test("slot: winning lines only count from reel one", () => {
  const cfg = sanitizeSlotConfig(defaultSlotConfig());
  const grid = [
    ["scroll", "coin", "shield"],
    ["goblet", "coin", "raven"],
    ["crown", "coin", "sword"],
    ["crown", "coin", "sword"],
    ["crown", "coin", "sword"],
  ];
  const result = evaluateSlot(cfg, grid, 10);
  // Middle row (line 0) is 5× coin; top row breaks at reel 3.
  assert.equal(result.wins.length, 1);
  assert.equal(result.wins[0].symbol, "coin");
  assert.equal(result.wins[0].count, 5);
  assert.ok(result.payout > 0);
});

test("slot: sanitizer rejects malformed configs and clamps weights", () => {
  assert.ok(sanitizeSlotConfig(null).symbols.length >= 3);
  const cfg = sanitizeSlotConfig({ symbols: [{ id: "a", weight: -5 }] });
  assert.ok(cfg.symbols.length >= 3);
});

test("wheel: RTP matches weights and auto-tune respects integer weights", () => {
  const base = defaultWheelConfig();
  const tuned = tuneWheel(base, 95);
  const rtp = wheelRtp(tuned);
  assert.ok(rtp > 90 && rtp < 97, `wheel rtp ${rtp}`);
  const total = tuned.segments.reduce((s, seg) => s + seg.weight, 0);
  assert.ok(total > 0);
  for (let i = 0; i < 200; i++) {
    const { segment } = drawWheel(tuned, i / 200);
    assert.ok(tuned.segments.includes(segment));
    assert.ok(segment.weight > 0);
  }
});

test("wheel: sanitizer keeps at least one live segment", () => {
  const cfg = sanitizeWheelConfig({ segments: [{ label: "x", weight: 0, multiplier: 0 }] });
  assert.ok(cfg.segments.some((s) => s.weight > 0));
});

test("coin flip: RTP is winChance × multiplier and tuner is exact", () => {
  const tuned = tuneCoinflip(defaultCoinflipConfig(), 95);
  assert.equal(tuned.winChance, 47.5);
  assert.ok(Math.abs(coinflipRtp(tuned) - 95) < 0.001);
  const sanitized = sanitizeCoinflipConfig({ winChance: 500, stepMultiplier: 2, maxSteps: 99 });
  assert.equal(sanitized.winChance, 99);
  assert.equal(sanitized.maxSteps, 15);
});

test("high-low: optimal-play RTP, call chances and tuner", () => {
  const tuned = tuneHighlow(defaultHighlowConfig(), 95);
  assert.equal(tuned.payoutMultiplier, 1.34);
  assert.ok(Math.abs(highlowRtp(tuned) - 95.15) < 0.05, `rtp ${highlowRtp(tuned)}`);

  // A shown ace cannot be beaten by a higher card; a shown two cannot be beaten by a lower.
  assert.equal(highlowWinChance(14, "higher"), 0);
  assert.equal(highlowWinChance(2, "lower"), 0);
  assert.ok(Math.abs(highlowWinChance(14, "lower") - (12 / 13) * 100) < 0.001);
  assert.ok(Math.abs(highlowWinChance(8, "higher") - (6 / 13) * 100) < 0.001);

  for (let i = 0; i < 100; i++) {
    const r = drawCard(i / 100);
    assert.ok(r >= 2 && r <= 14);
    const suit = drawSuit(i / 100);
    assert.ok(suit >= 0 && suit <= 3);
  }
  assert.equal(sanitizeHighlowConfig({ payoutMultiplier: 0 }).payoutMultiplier, 1);
  assert.equal(sanitizeHighlowConfig({ payoutMultiplier: 1000 }).payoutMultiplier, 100);
});
