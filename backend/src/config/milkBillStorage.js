import { mkdir, readdir, stat, unlink, utimes } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const backendDirectory = fileURLToPath(new URL("../../", import.meta.url));
export const milkBillUploadDirectory = path.join(
  backendDirectory,
  "uploads",
  "milk-bills-temp",
);
export const MILK_BILL_UPLOAD_MAX_AGE_MS = 24 * 60 * 60 * 1000;

const milkBillFilenamePattern =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(?:jpe?g|png|webp)$/i;
const activeMilkBillUploads = new Map();

export async function ensureMilkBillUploadDirectory() {
  await mkdir(milkBillUploadDirectory, { recursive: true });
}

export function getMilkBillPath(token) {
  if (
    typeof token !== "string" ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      token,
    )
  ) {
    return null;
  }

  return path.join(milkBillUploadDirectory, `${token}.`);
}

export function holdMilkBillUpload(token) {
  if (!getMilkBillPath(token)) {
    return () => {};
  }

  activeMilkBillUploads.set(
    token,
    (activeMilkBillUploads.get(token) ?? 0) + 1,
  );
  let released = false;
  return () => {
    if (released) {
      return;
    }
    released = true;
    const activeCount = activeMilkBillUploads.get(token) ?? 0;
    if (activeCount <= 1) {
      activeMilkBillUploads.delete(token);
    } else {
      activeMilkBillUploads.set(token, activeCount - 1);
    }
  };
}

export function isMilkBillUploadActive(token) {
  return activeMilkBillUploads.has(token);
}

export async function touchMilkBillUpload(filePath) {
  const now = new Date();
  await utimes(filePath, now, now);
}

export async function resolveMilkBillPath(token) {
  const prefix = getMilkBillPath(token);
  if (!prefix) {
    return null;
  }

  for (const extension of [".jpg", ".jpeg", ".png", ".webp"]) {
    const filePath = `${prefix}${extension.slice(1)}`;
    try {
      await stat(filePath);
      return filePath;
    } catch (error) {
      if (error.code !== "ENOENT") {
        throw error;
      }
    }
  }

  return null;
}

export async function removeMilkBillUpload(token) {
  const filePath = await resolveMilkBillPath(token);
  if (!filePath) {
    return false;
  }

  await unlink(filePath);
  return true;
}

export async function cleanupExpiredMilkBillUploads(
  now = Date.now(),
  maxAge = MILK_BILL_UPLOAD_MAX_AGE_MS,
) {
  await ensureMilkBillUploadDirectory();
  const filenames = await readdir(milkBillUploadDirectory);
  let removed = 0;

  for (const filename of filenames) {
    if (!milkBillFilenamePattern.test(filename)) {
      continue;
    }

    const token = filename.replace(/\.(?:jpe?g|png|webp)$/i, "");
    if (activeMilkBillUploads.has(token)) {
      continue;
    }

    const filePath = path.join(milkBillUploadDirectory, filename);
    const details = await stat(filePath);
    if (
      now - details.mtimeMs <= maxAge ||
      activeMilkBillUploads.has(token)
    ) {
      continue;
    }

    await unlink(filePath);
    removed += 1;
  }

  return removed;
}

const cleanupTimer = setInterval(() => {
  cleanupExpiredMilkBillUploads().catch((error) => {
    console.error("Temporary milk bill cleanup failed.", error);
  });
}, 60 * 60 * 1000);
cleanupTimer.unref();

cleanupExpiredMilkBillUploads().catch((error) => {
  console.error("Temporary milk bill startup cleanup failed.", error);
});
