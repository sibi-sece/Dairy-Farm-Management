import { readFile } from "node:fs/promises";
import MilkRecord from "../models/MilkRecord.js";
import {
  getMilkBillToken,
} from "../middleware/milkBillUpload.middleware.js";
import {
  holdMilkBillUpload,
  isMilkBillUploadActive,
  removeMilkBillUpload,
  resolveMilkBillPath,
  touchMilkBillUpload,
} from "../config/milkBillStorage.js";
import { hasSupportedMilkBillSignature } from "../utils/milkBillImageValidation.js";
import { extractMilkBillRecords } from "../utils/milkBillOCR.js";
import { validateMilkInput } from "../utils/milkValidation.js";

function sendFailure(response, statusCode, message) {
  return response.status(statusCode).json({
    success: false,
    message,
  });
}

function getMilkRecordKey(date, session) {
  return `${new Date(date).toISOString()}:${session}`;
}

async function findExistingMilkRecordKeys(records) {
  const existing = await MilkRecord.find({
    $or: records.map(({ date, session }) => ({ date, session })),
  })
    .select({ date: 1, session: 1 })
    .lean();

  return new Set(
    existing.map((record) => getMilkRecordKey(record.date, record.session)),
  );
}

function getDuplicateFailures(records, existingKeys) {
  return records.flatMap((record, index) =>
    existingKeys.has(getMilkRecordKey(record.date, record.session))
      ? [{
          index,
          date: record.date,
          session: record.session,
          message: "A milk record already exists for this date and session.",
        }]
      : [],
  );
}

export async function processMilkBillUpload(request, response, next) {
  if (!request.file) {
    return sendFailure(response, 400, "Select a milk bill image to process.");
  }

  const token = getMilkBillToken(request.file.path);
  try {
    const image = await readFile(request.file.path);
    if (!hasSupportedMilkBillSignature(image, request.file.mimetype)) {
      await removeMilkBillUpload(token);
      return sendFailure(
        response,
        400,
        "Milk bill image content does not match its file type.",
      );
    }

    const records = await extractMilkBillRecords(request.file.path);
    response.status(200).json({
      success: true,
      message: "OCR suggestions are ready for review.",
      data: { uploadId: token, records },
    });
  } catch (error) {
    try {
      await removeMilkBillUpload(token);
    } catch (cleanupError) {
      console.error("Failed to remove a rejected temporary milk bill upload.");
    }
    if (!error.statusCode) {
      error.statusCode = 503;
      error.message =
        "Milk bill OCR could not be completed. Check the OCR language data and try again.";
    }
    next(error);
  }
}

export async function saveConfirmedMilkBillRecords(request, response, next) {
  const releaseUpload = holdMilkBillUpload(request.params.uploadId);
  try {
    const imagePath = await resolveMilkBillPath(request.params.uploadId);
    if (!imagePath) {
      return sendFailure(
        response,
        404,
        "The temporary milk bill upload expired or was cancelled.",
      );
    }
    await touchMilkBillUpload(imagePath);

    const records = request.body?.records;
    if (!Array.isArray(records) || records.length === 0 || records.length > 14) {
      return sendFailure(
        response,
        400,
        "Provide between 1 and 14 confirmed milk records.",
      );
    }

    const validatedRecords = new Map();
    const validationFailures = new Map();
    const seen = new Set();
    for (const [index, input] of records.entries()) {
      let payload;
      try {
        payload = validateMilkInput(input);
      } catch (error) {
        validationFailures.set(index, error.message);
        continue;
      }

      const uniqueKey = `${payload.date.toISOString()}:${payload.session}`;
      if (seen.has(uniqueKey)) {
        validationFailures.set(
          index,
          "This date and session appears more than once in this upload.",
        );
        continue;
      }
      seen.add(uniqueKey);
      validatedRecords.set(index, payload);
    }

    if (validationFailures.size > 0) {
      response.status(400).json({
        success: false,
        message: "No records were saved because this upload needs corrections.",
        data: {
          inserted: [],
          failures: [...validationFailures.entries()].map(([index, message]) => ({
            index,
            date: records[index]?.date ?? null,
            session: records[index]?.session ?? null,
            message,
          })),
          cleanupPending: false,
        },
      });
      return;
    }

    const existingKeys = await findExistingMilkRecordKeys(
      [...validatedRecords.values()],
    );
    const duplicateFailures = getDuplicateFailures(records, existingKeys);
    if (duplicateFailures.length > 0) {
      response.status(409).json({
        success: false,
        message:
          "No records were saved. Some date/session entries already exist; review the highlighted rows.",
        data: {
          inserted: [],
          failures: duplicateFailures,
          cleanupPending: false,
        },
      });
      return;
    }

    let inserted = null;
    let transactionUnsupported = false;
    const session = await MilkRecord.db.startSession();
    try {
      await session.withTransaction(async () => {
        inserted = await MilkRecord.create(
          [...validatedRecords.values()],
          { session, ordered: true },
        );
      });
    } catch (error) {
      transactionUnsupported =
        error.code === 20 ||
        error.codeName === "IllegalOperation" ||
        error.message?.includes(
          "Transaction numbers are only allowed on a replica set member or mongos",
        );

      if (!transactionUnsupported) {
        if (error.code !== 11000) {
          console.error("Confirmed milk bill transaction failed.");
        }

        if (error.code === 11000) {
          const currentKeys = await findExistingMilkRecordKeys(
            [...validatedRecords.values()],
          );
          const conflicts = getDuplicateFailures(records, currentKeys);
          response.status(409).json({
            success: false,
            message:
              "No records were saved. Some date/session entries already exist; review the highlighted rows.",
            data: {
              inserted: [],
              failures:
                conflicts.length > 0
                  ? conflicts
                  : [
                      {
                        index: -1,
                        date: null,
                        session: null,
                        message:
                          "A milk date/session conflict prevented the atomic save. Reload the records and retry.",
                      },
                    ],
              cleanupPending: false,
            },
          });
          return;
        }

        response.status(503).json({
          success: false,
          message:
            "No records were saved because the database could not complete the atomic save. Your bill image is retained; try again shortly.",
        });
        return;
      }
    } finally {
      await session.endSession();
    }

    const results = [];
    if (transactionUnsupported) {
      for (const [index, input] of records.entries()) {
        const payload = validatedRecords.get(index);
        try {
          const record = await MilkRecord.create(payload);
          results.push({
            index,
            date: input.date,
            session: input.session,
            success: true,
            data: record,
          });
        } catch (error) {
          const validationFailure = error.name === "ValidationError";
          const duplicate = error.code === 11000;
          if (!validationFailure && !duplicate) {
            console.error("Confirmed milk bill record insert failed.");
          }
          results.push({
            index,
            date: input.date,
            session: input.session,
            success: false,
            message: duplicate
              ? "A milk record already exists for this date and session."
              : validationFailure
                ? Object.values(error.errors)
                    .map((item) => item.message)
                    .join(" ")
                : "Unable to save this milk record due to a server error.",
          });
        }
      }
    } else {
      for (const [index, record] of inserted.entries()) {
        const input = records[index];
        results.push({
          index,
          date: input.date,
          session: input.session,
          success: true,
          data: record,
        });
      }
    }

    const savedRecords = results.filter((result) => result.success);
    const failures = results.filter((result) => !result.success);
    let cleanupPending = false;
    if (failures.length === 0) {
      try {
        await removeMilkBillUpload(request.params.uploadId);
      } catch (error) {
        cleanupPending = true;
        console.error("Saved milk bill image cleanup failed; expiry cleanup will retry.");
      }
    }

    response
      .status(failures.length ? (savedRecords.length ? 207 : 400) : 201)
      .json({
        success: failures.length === 0,
        message: `${savedRecords.length} record(s) saved; ${failures.length} record(s) failed.`,
        data: {
          inserted: savedRecords.map((result) => result.data),
          failures: failures.map(({ index, date, session, message }) => ({
            index,
            date,
            session,
            message,
          })),
          cleanupPending,
        },
      });
  } catch (error) {
    next(error);
  } finally {
    releaseUpload();
  }
}

export async function cancelMilkBillUpload(request, response, next) {
  try {
    if (isMilkBillUploadActive(request.params.uploadId)) {
      return sendFailure(
        response,
        409,
        "The milk bill is being saved and cannot be cancelled yet.",
      );
    }

    const removed = await removeMilkBillUpload(request.params.uploadId);
    if (!removed) {
      return sendFailure(
        response,
        404,
        "The temporary milk bill upload expired or was already removed.",
      );
    }

    response.status(200).json({
      success: true,
      message: "Temporary milk bill image removed.",
    });
  } catch (error) {
    next(error);
  }
}
