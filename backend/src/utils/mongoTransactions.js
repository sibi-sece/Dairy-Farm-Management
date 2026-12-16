import mongoose from "mongoose";

function isTransactionUnavailable(error) {
  return (
    error?.code === 20 ||
    error?.code === 303 ||
    /transactions are not supported|transaction numbers are only allowed/i.test(
      error?.message ?? "",
    )
  );
}

export async function withMongoTransaction(work) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await work(session);
    });
    return result;
  } catch (error) {
    if (isTransactionUnavailable(error)) {
      throw Object.assign(
        new Error(
          "This operation requires MongoDB transactions. Configure MongoDB as a replica set and retry.",
        ),
        { statusCode: 503, transactionUnavailable: true, cause: error },
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }
}

export async function withMongoTransactionOrFallback(work, fallback) {
  try {
    return await withMongoTransaction(work);
  } catch (error) {
    if (!error?.transactionUnavailable) {
      throw error;
    }
    return fallback();
  }
}
