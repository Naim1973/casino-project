import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";

import {
  deriveFloats,
  hashServerSeed,
  newClientSeed,
  newServerSeed,
  shortHash,
} from "../src/lib/provably-fair.ts";

test("server seeds are 32 random bytes and hash with sha256", () => {
  const seed = newServerSeed();
  assert.match(seed, /^[0-9a-f]{64}$/);
  assert.notEqual(seed, newServerSeed());
  const expected = crypto.createHash("sha256").update(seed, "utf8").digest("hex");
  assert.equal(hashServerSeed(seed), expected);
  assert.match(newClientSeed(), /^[0-9a-f]{16}$/);
  assert.match(shortHash(expected), /…/);
});

test("derived floats are deterministic, bounded and seed-dependent", () => {
  const seed = newServerSeed();
  const a = deriveFloats(seed, "client-seed", 42, 7, 20);
  const b = deriveFloats(seed, "client-seed", 42, 7, 20);
  assert.deepEqual(a, b);
  assert.equal(a.length, 20);
  for (const f of a) assert.ok(f >= 0 && f < 1, `float out of range: ${f}`);

  const otherNonce = deriveFloats(seed, "client-seed", 42, 8, 20);
  assert.notDeepEqual(a, otherNonce);
  const otherUser = deriveFloats(seed, "client-seed", 43, 7, 20);
  assert.notDeepEqual(a, otherUser);
  const otherClient = deriveFloats(seed, "another-client", 42, 7, 20);
  assert.notDeepEqual(a, otherClient);
  const otherSeed = deriveFloats(newServerSeed(), "client-seed", 42, 7, 20);
  assert.notDeepEqual(a, otherSeed);
});

test("a revealed seed reproduces the committed hash", () => {
  const seed = newServerSeed();
  const commitment = hashServerSeed(seed);
  // Simulates a player who only had the published hash before the rotation.
  assert.equal(crypto.createHash("sha256").update(seed, "utf8").digest("hex"), commitment);
});
