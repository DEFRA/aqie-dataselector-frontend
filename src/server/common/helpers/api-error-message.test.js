import {
  ApiResponseError,
  getApiErrorMessage,
  isApiErrorBody,
  redirectToProblemPage
} from '~/src/server/common/helpers/api-error-message.js'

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
    ['an over-long message', { message: 'x'.repeat(301) }],
    ['a blank message', { message: '   ' }]
  ])('returns null for %s, so the generic text is shown', (_label, source) => {
    expect(getApiErrorMessage(source)).toBeNull()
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
  it('stores the message in the session and redirects', () => {
    const request = { yar: { set: jest.fn() } }
    const h = { redirect: jest.fn().mockReturnValue('redirected') }

    const result = redirectToProblemPage(request, h, {
      error: 'Specific failure'
    })

    expect(request.yar.set).toHaveBeenCalledWith(
      'serviceErrorMessage',
      'Specific failure'
    )
    expect(h.redirect).toHaveBeenCalledWith('/problem-with-service')
    expect(result).toBe('redirected')
  })
})
