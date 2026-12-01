/**
 * Turns error responses from the backend APIs into a message the user can see.
 *
 * The backends report failures in one of two shapes, and we accept both:
 * - a non-2xx response with a Hapi Boom body, e.g.
 *   `{ statusCode: 500, error: 'Internal Server Error', message: '...' }`
 *   (axios rejects, and the body is on `error.response.data`)
 * - a 200 response whose body carries the failure, e.g.
 *   `{ message: 'error', error: '...' }`
 *
 * The message is stored in the session rather than the URL, so users can't
 * edit it and it doesn't end up in browser history or access logs.
 * The problem-with-service page reads it once and then clears it.
 */

export const SERVICE_ERROR_MESSAGE_KEY = 'serviceErrorMessage'
export const PROBLEM_WITH_SERVICE_URL = '/problem-with-service'

const MAX_MESSAGE_LENGTH = 300
const MIN_ERROR_STATUS = 400

// Values that say "it failed" but not why. They aren't worth showing.
const PLACEHOLDER_MESSAGES = new Set([
  'error',
  'failed',
  'failure',
  'success',
  'ok'
])

function toDisplayableMessage(value) {
  if (typeof value !== 'string') {
    return null
  }
  const text = value.trim()
  if (
    !text ||
    text.length > MAX_MESSAGE_LENGTH ||
    PLACEHOLDER_MESSAGES.has(text.toLowerCase()) ||
    // Gateway and proxy errors can come back as HTML pages.
    /<[a-z!/]/i.test(text)
  ) {
    return null
  }
  return text
}

/**
 * Thrown when an API call "succeeds" but returns an error body, or returns no
 * body at all. The body sits on `response.data`, the same place as an axios
 * error, so one handler can deal with both.
 */
export class ApiResponseError extends Error {
  /**
   * @param {string} label name of the API, for logs
   * @param {unknown} body the response body (may be null)
   */
  constructor(label, body) {
    super(`${label} returned an error response`)
    this.name = 'ApiResponseError'
    this.response = { data: body }
  }
}

/**
 * Finds the response body, whether it's given an axios error or a body.
 * @param {unknown} source
 * @returns {Record<string, unknown> | null}
 */
function getBody(source) {
  // For an Error, only look at the API's response body. The Error's own
  // message is internal (e.g. "socket hang up") and mustn't reach users.
  const body = source instanceof Error ? source.response?.data : source
  return body && typeof body === 'object' ? body : null
}

/**
 * True when a successful (2xx) response body actually reports a failure.
 * A normal success body such as `{ message: 'success', getmonitoringstation }`
 * returns false.
 * @param {unknown} body
 * @returns {boolean}
 */
export function isApiErrorBody(body) {
  if (!body || typeof body !== 'object') {
    return false
  }
  const message =
    typeof body.message === 'string' ? body.message.trim().toLowerCase() : ''
  return (
    Boolean(body.error) ||
    Number(body.statusCode) >= MIN_ERROR_STATUS ||
    message === 'error' ||
    message === 'failed' ||
    message === 'failure'
  )
}

/**
 * Gets the most specific user-facing message from an API error or body.
 * @param {unknown} source an axios error, or a response body
 * @returns {string | null} null when there's no usable message, in which
 *   case the generic text is shown
 */
export function getApiErrorMessage(source) {
  const body = getBody(source)
  if (!body) {
    return null
  }
  const candidates = [
    body.errorMessage,
    body.message,
    body.error?.message,
    body.error
  ]
  for (const candidate of candidates) {
    const message = toDisplayableMessage(candidate)
    if (message) {
      return message
    }
  }
  return null
}

/**
 * Saves the API's error message (if any) and redirects to the problem page.
 * @param {object} request Hapi request (with yar)
 * @param {object} h Hapi toolkit
 * @param {unknown} source an axios error, or an error response body
 */
export function redirectToProblemPage(request, h, source) {
  request.yar?.set(SERVICE_ERROR_MESSAGE_KEY, getApiErrorMessage(source))
  return h.redirect(PROBLEM_WITH_SERVICE_URL)
}
