import { english } from '~/src/server/data/en/homecontent.js'
import { statusCodes } from '~/src/server/common/constants/status-codes.js'
import { STATUS_CODE_LIMITS } from '~/src/server/common/constants/magic-numbers.js'
import { SERVICE_ERROR_MESSAGE_KEY } from '~/src/server/common/helpers/api-error-message.js'

const content = english.errorpages

function statusCodeMessage(statusCode) {
  switch (true) {
    case statusCode === statusCodes.notFound:
      return 'Page not found'
    case statusCode === statusCodes.forbidden:
      return 'Forbidden'
    case statusCode === statusCodes.unauthorized:
      return 'Unauthorized'
    case statusCode === statusCodes.badRequest:
      return 'Bad Request'
    case statusCode === statusCodes.internalServerError:
      return 'Sorry, there is a problem with the service'
    default:
      return 'Sorry, there is a problem with the service'
  }
}

function parseStatusCode(input) {
  const value = Number.parseInt(String(input ?? ''), 10)
  if (
    Number.isFinite(value) &&
    value >= STATUS_CODE_LIMITS.MIN &&
    value <= STATUS_CODE_LIMITS.MAX
  ) {
    return value
  }
  return statusCodes.internalServerError
}

/** Reads the API error message saved before the redirect, then clears it so it shows only once. */
function takeServiceErrorMessage(request) {
  const message = request.yar?.get(SERVICE_ERROR_MESSAGE_KEY)
  if (message) {
    request.yar.clear(SERVICE_ERROR_MESSAGE_KEY)
  }
  return typeof message === 'string' && message ? message : null
}

export const problemWithServiceController = {
  handler: (request, h) => {
    const statusCode = parseStatusCode(request.query?.statusCode)
    const message = statusCodeMessage(statusCode)
    const apiErrorMessage = takeServiceErrorMessage(request)

    return h
      .view('error/index', {
        pageTitle: message,
        statusCode,
        message,
        content,
        ...(apiErrorMessage && { apiErrorMessage })
      })
      .code(statusCode)
  }
}

/**
 * @import { ServerRoute } from '@hapi/hapi'
 */
