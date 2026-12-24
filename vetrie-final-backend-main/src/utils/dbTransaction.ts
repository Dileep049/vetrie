import mongoose, { type ClientSession } from 'mongoose'

function isUnsupportedTransactionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false
  const e = err as { code?: number; message?: string }
  if (e.code === 20) return true
  const msg = String(e.message || '')
  return /Transaction numbers are only allowed on a replica set|does not support transactions/i.test(msg)
}

/**
 * Runs an operation inside a MongoDB multi-document transaction when supported
 * by the deployment (replica set / Atlas). On standalone dev instances that disallow
 * transactions, executes directly inside the caller's compensating rollback handler.
 */
export async function runWithOptionalTransaction<T>(
  work: (session: ClientSession | undefined) => Promise<T>,
  onStandaloneRollback?: () => Promise<void>,
): Promise<T> {
  const session = await mongoose.startSession()
  try {
    let result!: T
    try {
      await session.withTransaction(async () => {
        result = await work(session)
      })
      return result
    } catch (err) {
      if (!isUnsupportedTransactionError(err)) throw err
      // Fallback for standalone MongoDB without replica set
      try {
        return await work(undefined)
      } catch (innerErr) {
        if (onStandaloneRollback) {
          await onStandaloneRollback().catch(() => undefined)
        }
        throw innerErr
      }
    }
  } finally {
    await session.endSession()
  }
}
