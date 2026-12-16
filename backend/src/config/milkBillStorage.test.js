import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { access, unlink, utimes, writeFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import {
  cleanupExpiredMilkBillUploads,
  ensureMilkBillUploadDirectory,
  getMilkBillPath,
  holdMilkBillUpload,
  milkBillUploadDirectory,
} from "./milkBillStorage.js";

test("expiry cleanup removes expired image uploads only", async () => {
  await ensureMilkBillUploadDirectory();
  const token = randomUUID();
  const expiredImage = `${getMilkBillPath(token)}png`;
  const unrelatedFile = path.join(
    milkBillUploadDirectory,
    `keep-${randomUUID()}.txt`,
  );
  const oldTime = new Date(Date.now() - 60 * 60 * 1000);
  const release = holdMilkBillUpload(token);

  try {
    await writeFile(expiredImage, "temporary image");
    await utimes(expiredImage, oldTime, oldTime);
    await writeFile(unrelatedFile, "not a milk bill image");

    await cleanupExpiredMilkBillUploads(Date.now(), 1000);
    await access(expiredImage);
    release();
    await cleanupExpiredMilkBillUploads(Date.now(), 1000);

    await assert.rejects(access(expiredImage), { code: "ENOENT" });
    await access(unrelatedFile);
  } finally {
    release();
    await unlink(unrelatedFile).catch(() => {});
    await unlink(expiredImage).catch(() => {});
  }
});
