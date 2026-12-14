import { config } from '~/src/config/config.js'
import { statusCodes } from '~/src/server/common/constants/status-codes.js'
import {
  LAQM_CACHE_TTL_MS,
  LAQM_TIMEOUT_MS
} from '~/src/server/common/constants/magic-numbers.js'
import { catchProxyFetchError } from '~/src/server/common/helpers/catch-proxy-fetch-error.js'
import { createLogger } from '~/src/server/common/helpers/logging/logger.js'
import { localAuthorityDetails } from '~/src/server/data/local-authority-details.js'

const logger = createLogger() // NOSONAR

const LAQM_LOCAL_AUTHORITIES_URL =
  'https://www.laqmportal.co.uk/xapi/getLocalAuthorities/json'

let laqmCache = {
  // NOSONAR
  value: /** @type {any} */ (null),
  expiresAt: 0
}

function handleLaqmError(statusOrError, cache, log) {
  const message =
    statusOrError instanceof Error
      ? statusOrError.message
      : statusOrError?.message

  const isTimeout =
    typeof message === 'string' &&
    (message.toLowerCase().includes('aborted') ||
      message.toLowerCase().includes('abort') ||
      message.toLowerCase().includes('timeout'))

  log.warn(
    `LAQM local authorities request failed${isTimeout ? ' (timeout)' : ''}: ${message}`
  )

  if (cache.value) {
    log.warn('Using cached LAQM local authorities after failure')
    return cache.value
  }

  return {
    data: [],
    _meta: { unavailable: true, reason: isTimeout ? 'timeout' : 'error' }
  }
}

function handleNon200Status(statuslaqm, cache, log) {
  log.warn(`LAQM returned non-200 status: ${statuslaqm}`)
  if (cache.value) {
    log.warn('Using cached LAQM local authorities after non-200')
    return cache.value
  }
  return { data: [], _meta: { unavailable: true, reason: 'non-200' } }
}

function handleBadPayload(cache, log) {
  log.error('LAQM returned an unexpected payload shape')
  if (cache.value) {
    log.warn('Using cached LAQM local authorities after bad payload')
    return cache.value
  }
  return { data: [], _meta: { unavailable: true, reason: 'bad-payload' } }
}

async function fetchWithTimeout(laqmurl, optionslaqm) {
  const abortController = new AbortController()
  const timeoutId = setTimeout(() => {
    try {
      abortController.abort()
    } catch {
      // ignore
    }
  }, LAQM_TIMEOUT_MS)

  const result = await catchProxyFetchError(laqmurl, {
    ...optionslaqm,
    signal: abortController.signal
  })
  clearTimeout(timeoutId)
  return result
}

function parseLaqmResult(result) {
  const [statusOrError, responselaqm] = Array.isArray(result)
    ? result
    : [new Error('Invalid response from catchProxyFetchError')]

  if (
    statusOrError instanceof Error ||
    (typeof statusOrError === 'object' && statusOrError?.message)
  ) {
    return { error: statusOrError }
  }

  if (statusOrError !== statusCodes.ok) {
    return { status: statusOrError }
  }

  if (!responselaqm || typeof responselaqm !== 'object') {
    return { badPayload: true }
  }

  const count = Array.isArray(responselaqm.data) ? responselaqm.data.length : 0
  logger.info(`LAQM local authorities received: ${count}`)

  return { response: responselaqm }
}

/**
 * Fetches the LAQM local authority list, cached for 12 hours. If the request
 * fails it returns the cached list if there is one. Otherwise, or when the
 * LAQM credentials are not set, it returns an empty list with
 * `_meta.unavailable` set.
 */
async function invokeLocalAuthority() {
  const apiKey = config.get('laqmAPIkey')
  const partnerId = config.get('laqmAPIPartnerId')

  if (laqmCache.value && Date.now() < laqmCache.expiresAt) {
    return laqmCache.value
  }

  if (!apiKey || !partnerId) {
    logger.error('Missing LAQM API credentials (laqmAPIkey / laqmAPIPartnerId)')
    return {
      data: [],
      _meta: { unavailable: true, reason: 'missing-credentials' }
    }
  }

  const optionslaqm = {
    method: 'get',
    headers: {
      'Content-Type': 'text/json',
      preserveWhitespace: true,
      'X-API-Key': apiKey,
      'X-API-PartnerId': partnerId
    }
  }

  const result = await fetchWithTimeout(LAQM_LOCAL_AUTHORITIES_URL, optionslaqm)
  const parsed = parseLaqmResult(result)

  if (parsed.error) {
    return handleLaqmError(parsed.error, laqmCache, logger)
  }
  if (parsed.status) {
    return handleNon200Status(parsed.status, laqmCache, logger)
  }
  if (parsed.badPayload) {
    return handleBadPayload(laqmCache, logger)
  }

  laqmCache = {
    value: parsed.response,
    expiresAt: Date.now() + LAQM_CACHE_TTL_MS
  }

  return parsed.response
}

function getLocalAuthorityNames(laResult) {
  if (Array.isArray(laResult?.data)) {
    return laResult.data
      .map((item) => item['Local Authority Name'])
      .filter(Boolean)
  }
  return []
}

/**
 * The landing page details for a local authority picked by name, ignoring
 * case and surrounding whitespace, or null if it isn't in the details file.
 * @param {unknown} name
 * @returns {LocalAuthorityDetails|null}
 */
function findLocalAuthorityByName(name) {
  if (typeof name !== 'string') {
    return null
  }
  const wanted = name.toLowerCase().trim()
  return (
    localAuthorityDetails.find((la) => la.name.toLowerCase() === wanted) ?? null
  )
}

/**
 * The landing page details for a GOV.UK local authority slug, or null.
 * @param {unknown} slug
 * @returns {LocalAuthorityDetails|null}
 */
function findLocalAuthorityBySlug(slug) {
  return localAuthorityDetails.find((la) => la.slug === slug) ?? null
}

export {
  invokeLocalAuthority,
  getLocalAuthorityNames,
  findLocalAuthorityByName,
  findLocalAuthorityBySlug
}

/**
 * @typedef {(typeof localAuthorityDetails)[number]} LocalAuthorityDetails
 */
