import crypto from "node:crypto";

export function generateCowId() {
  const year = new Date().getUTCFullYear();
  const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
  return `COW-${year}-${suffix}`;
}
