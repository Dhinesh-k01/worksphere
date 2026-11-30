import mongoose, { ClientSession } from 'mongoose';

const MAX_RETRIES = 3;

const hasTransientLabel = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) return false;
  const maybeError = error as { hasErrorLabel?: (label: string) => boolean; errorLabels?: string[] };
  if (typeof maybeError.hasErrorLabel === 'function') {
    return (
      maybeError.hasErrorLabel('TransientTransactionError') ||
      maybeError.hasErrorLabel('UnknownTransactionCommitResult')
    );
  }
  if (Array.isArray(maybeError.errorLabels)) {
    return (
      maybeError.errorLabels.includes('TransientTransactionError') ||
      maybeError.errorLabels.includes('UnknownTransactionCommitResult')
    );
  }
  return false;
};

export const withTransaction = async <T>(
  operation: (session: ClientSession) => Promise<T>
): Promise<T> => {
  const session = await mongoose.startSession();
  try {
    for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
      session.startTransaction();
      try {
        const result = await operation(session);
        await session.commitTransaction();
        return result;
      } catch (error) {
        if (session.inTransaction()) {
          await session.abortTransaction();
        }
        if (attempt < MAX_RETRIES && hasTransientLabel(error)) {
          continue;
        }
        throw error;
      }
    }
    throw new Error('Transaction failed after maximum retries.');
  } finally {
    await session.endSession();
  }
};
