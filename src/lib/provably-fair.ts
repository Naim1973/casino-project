import crypto from "node:crypto";

/** 32 random bytes, hex encoded. This is the secret committed to players. */
export function newServerSeed(): string {
  return crypto.randomBytes(32).toString("hex");
}

export function hashServerSeed(seed: string): string {
  return crypto.createHash("sha256").update(seed, "utf8").digest("hex");
}

export function newClientSeed(): string {
  return crypto.randomBytes(8).toString("hex");
}

/**
 * Derives deterministic floats in [0, 1) from the committed server seed,
 * the player's client seed, their user id and the bet nonce.
 * Deterministic and reproducible: nobody (including the server) can change
 * an outcome after the seed hash has been published.
 */
export function deriveFloats(
  serverSeed: string,
  clientSeed: string,
  userId: number,
  nonce: number,
  count: number,
): number[] {
  const key = Buffer.from(serverSeed, "hex");
  const out: number[] = [];
  let block = 0;
  while (out.length < count) {
    const message = `${userId}:${clientSeed}:${nonce}:${block}`;
    const digest = crypto.createHmac("sha256", key).update(message, "utf8").digest();
    for (let i = 0; i + 4 <= digest.length && out.length < count; i += 4) {
      out.push(digest.readUInt32BE(i) / 4294967296);
    }
    block++;
    if (block > 64) break;
  }
  return out;
}

export function shortHash(hash: string): string {
  return `${hash.slice(0, 10)}…${hash.slice(-6)}`;
}
