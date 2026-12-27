import { randomBytes, scrypt, timingSafeEqual, type ScryptOptions } from "node:crypto";

const KEY_LENGTH = 32;
const COST: ScryptOptions = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((resolve, reject) =>
    scrypt(password.normalize("NFKC"), salt, KEY_LENGTH, COST, (error, key) =>
      error ? reject(error) : resolve(key),
    ),
  );

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `${salt.toString("base64")}:${(await derive(password, salt)).toString("base64")}`;
}

const UNKNOWN_USER = `${Buffer.alloc(16).toString("base64")}:${Buffer.alloc(KEY_LENGTH).toString("base64")}`;

/** Pass null for an unknown user: the same work is done, so timing does not reveal who exists. */
export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  const [salt, key] = (stored ?? UNKNOWN_USER).split(":").map((part) => Buffer.from(part, "base64"));
  const matches = timingSafeEqual(await derive(password, salt), key);
  return matches && stored !== null;
}
