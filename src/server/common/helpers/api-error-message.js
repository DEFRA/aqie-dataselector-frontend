import { createLogger } from '~/src/server/common/helpers/logging/logger.js'

/**
 * Error handling for backend API failures.
 *
 * Users only ever see the generic "problem with the service" page. The
 * backend's own error message is written to the server log for diagnosis and
 * is never shown in the browser, in line with OWASP guidance on error handling
 * (no raw or internal error details shown to users).
 *
 * The backends report failures in one of two shapes, and we detect both:
 * - a non-2xx response with a Hapi Boom body, e.g.
 *   `{ statusCode: 500, error: 'Internal Server Error', message: '...' }`
 *   (axios rejects, and the body is on `error.response.data`)
 * - a 200 response whose body carries the failure, e.g.
 *   `{ message: 'error', error: '...' }`
 */

export const PROBLEM_WITH_SERVICE_URL = '/problem-with-service'

const logger = createLogger()

const MAX_MESSAGE_LENGTH = 300
const MIN_ERROR_STATUS = 400

// Values that say "it failed" but not why. They aren't worth logging.
const PLACEHOLDER_MESSAGES = new Set([
  'error',
  'failed',
  'failure',
  'success',
  'ok'
])

function toLoggableMessage(value) {
  if (typeof value !== 'string') {
    return null
  }
  // Collapse whitespace and newlines so an API message can't forge extra log lines.
  const text = value.replace(/\s+/g, ' ').trim()
  if (
    !text ||
    PLACEHOLDER_MESSAGES.has(text.toLowerCase()) ||
    // Gateway and proxy errors can come back as HTML pages.
    /<[a-z!/]/i.test(text)
  ) {
    return null
  }
  return text.length > MAX_MESSAGE_LENGTH
    ? `${text.slice(0, MAX_MESSAGE_LENGTH)}…`
    : text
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
 * Gets the backend's error message from an API error or body, for logging.
 * It is never shown to users.
 * @param {unknown} source an axios error, or a response body
 * @returns {string | null}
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
    const message = toLoggableMessage(candidate)
    if (message) {
      return message
    }
  }
  return null
}

/**
 * Logs the API failure (status and backend message) and sends the user to
 * the generic problem page. No error detail is passed to the browser.
 * @param {object} h Hapi toolkit
 * @param {unknown} source an axios error, or an error response body
 */
export function redirectToProblemPage(h, source) {
  const status = source?.response?.status ?? getBody(source)?.statusCode
  const apiMessage = getApiErrorMessage(source)
  logger.error(
    `API error -> problem page | status=${status ?? 'n/a'} | apiMessage=${apiMessage ?? 'none'}`
  )
  return h.redirect(PROBLEM_WITH_SERVICE_URL)
}
