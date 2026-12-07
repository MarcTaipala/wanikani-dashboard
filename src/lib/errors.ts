import { InvalidTokenError, WaniKaniApiError } from '../api/client'

export interface FriendlyError {
  message: string
  /** True when the token itself is the problem, so the fix is to replace it. */
  invalidToken: boolean
}

/** Turn anything thrown by the API client or sync into a message for people. */
export function describeError(error: unknown): FriendlyError {
  if (error instanceof InvalidTokenError) {
    return { message: error.message, invalidToken: true }
  }
  if (error instanceof WaniKaniApiError) {
    return { message: `WaniKani returned an error: ${error.message}`, invalidToken: false }
  }
  // fetch rejects with a TypeError when the network is down or the request is blocked.
  if (error instanceof TypeError) {
    return {
      message: "Couldn't reach WaniKani. Check your internet connection and try again.",
      invalidToken: false,
    }
  }
  if (error instanceof Error && error.name === 'AbortError') {
    return { message: 'The sync was cancelled.', invalidToken: false }
  }
  return {
    message: error instanceof Error ? error.message : 'Something went wrong while talking to WaniKani.',
    invalidToken: false,
  }
}
