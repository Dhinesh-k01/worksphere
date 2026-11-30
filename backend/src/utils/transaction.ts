import mongoose, { ClientSession } from 'mongoose';
import { ApiError } from './ApiError.js';

const MAX_RETRIES = 6;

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

const backoff = (attempt: number) =>
  new Promise((resolve) => setTimeout(resolve, 25 * 2 ** attempt + Math.random() * 50));

/**
 * Runs the operation in a MongoDB transaction, retrying transient errors
 * (write conflicts between concurrent transactions) with jittered backoff.
 * If contention persists the caller receives a 409 instead of a 500.
 */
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
        if (hasTransientLabel(error)) {
          if (attempt < MAX_RETRIES) {
            await backoff(attempt);
            continue;
          }
          throw new ApiError(
            409,
            'This record is being updated by another request. Please try again.'
          );
        }
        throw error;
      }
    }
    throw new Error('Transaction failed after maximum retries.');
  } finally {
    await session.endSession();
  }
};
