import {
  ApiResponseError,
  getApiErrorMessage,
  isApiErrorBody,
  redirectToProblemPage
} from '~/src/server/common/helpers/api-error-message.js'

import { createLogger } from '~/src/server/common/helpers/logging/logger.js'

// The helper creates its logger when it loads, so the mock logger is built
// inside the factory and shared through createLogger().
jest.mock('~/src/server/common/helpers/logging/logger.js', () => {
  const logger = { error: jest.fn(), warn: jest.fn(), info: jest.fn() }
  return { createLogger: () => logger }
})
const mockLogger = createLogger()

const axiosError = (status, data) =>
  Object.assign(new Error('Request failed'), { response: { status, data } })

describe('getApiErrorMessage', () => {
  it('reads the message from a Boom (non-2xx) error response', () => {
    const error = axiosError(500, {
      statusCode: 500,
      error: 'Internal Server Error',
      message: 'Monitoring data unavailable'
    })
    expect(getApiErrorMessage(error)).toBe('Monitoring data unavailable')
  })

  it('reads the error field from a 200 error body', () => {
    expect(
      getApiErrorMessage({ message: 'error', error: 'Radius not supported' })
    ).toBe('Radius not supported')
  })

  it('prefers errorMessage when present', () => {
    expect(
      getApiErrorMessage({ errorMessage: 'Specific', message: 'Less specific' })
    ).toBe('Specific')
  })

  it('reads a nested error.message', () => {
    expect(getApiErrorMessage({ error: { message: 'Nested message' } })).toBe(
      'Nested message'
    )
  })

  it('reads the body from an ApiResponseError', () => {
    const error = new ApiResponseError('Test API', { error: 'From body' })
    expect(getApiErrorMessage(error)).toBe('From body')
  })

  it.each([
    ['no body', new Error('Network error')],
    ['null', null],
    ['a placeholder message', { message: 'error' }],
    ['an HTML gateway page', axiosError(502, '<html>Bad gateway</html>')],
    ['an HTML string in a field', { message: '<html><body>502</body></html>' }],
    ['a blank message', { message: '   ' }]
  ])('returns null for %s', (_label, source) => {
    expect(getApiErrorMessage(source)).toBeNull()
  })

  it('shortens an over-long message for the log', () => {
    const message = getApiErrorMessage({ message: 'x'.repeat(400) })
    expect(message).toBe(`${'x'.repeat(300)}…`)
  })

  it('collapses newlines so a message cannot forge extra log lines', () => {
    expect(
      getApiErrorMessage({ message: 'Failed\nINFO fake log line\r\nmore' })
    ).toBe('Failed INFO fake log line more')
  })
})

describe('isApiErrorBody', () => {
  it('is false for a normal success body', () => {
    expect(
      isApiErrorBody({ message: 'success', getmonitoringstation: [] })
    ).toBe(false)
  })

  it.each([
    [{ error: 'Something failed' }],
    [{ message: 'error' }],
    [{ message: 'Failed' }],
    [{ statusCode: 500, message: 'Boom' }]
  ])('is true for %j', (body) => {
    expect(isApiErrorBody(body)).toBe(true)
  })

  it.each([[null], [undefined], ['text']])('is false for %p', (body) => {
    expect(isApiErrorBody(body)).toBe(false)
  })
})

describe('redirectToProblemPage', () => {
  beforeEach(() => mockLogger.error.mockClear())

  it('logs the API status and message, then redirects to the generic page', () => {
    const h = { redirect: jest.fn().mockReturnValue('redirected') }

    const result = redirectToProblemPage(
      h,
      axiosError(503, { statusCode: 503, message: 'Specific failure' })
    )

    expect(mockLogger.error).toHaveBeenCalledWith(
      'API error -> problem page | status=503 | apiMessage=Specific failure'
    )
    expect(h.redirect).toHaveBeenCalledWith('/problem-with-service')
    expect(result).toBe('redirected')
  })

  it('passes nothing about the error to the browser', () => {
    const h = { redirect: jest.fn() }

    redirectToProblemPage(h, { error: 'Specific failure' })

    // Only the bare URL. No query string, so nothing can reach the page.
    expect(h.redirect).toHaveBeenCalledWith('/problem-with-service')
  })

  it('logs "none" when the API gave no message', () => {
    redirectToProblemPage({ redirect: jest.fn() }, new Error('socket hang up'))

    expect(mockLogger.error).toHaveBeenCalledWith(
      'API error -> problem page | status=n/a | apiMessage=none'
    )
  })
})
