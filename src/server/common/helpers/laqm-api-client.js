import { config } from '~/src/config/config.js'
import {
  LAQM_CACHE_TTL_MS,
  LAQM_TIMEOUT_MS
} from '~/src/server/common/constants/magic-numbers.js'
import { statusCodes } from '~/src/server/common/constants/status-codes.js'
import { catchProxyFetchError } from '~/src/server/common/helpers/catch-proxy-fetch-error.js'
import { createLogger } from '~/src/server/common/helpers/logging/logger.js'

const logger = createLogger()

// A few rows are enough to tell whether ADES data has NO2 columns
const AUTOMATIC_CHECK_PAGE_SIZE = 5

function trimTrailingSlashes(value) {
  let end = value.length
  while (end > 0 && value[end - 1] === '/') {
    end--
  }
  return value.slice(0, end)
}

// The LAQM Portal only accepts whole numbers for these path parameters
function toPathInteger(value, label) {
  const number = Number(String(value).trim())
  if (!Number.isInteger(number) || number < 0) {
    throw new TypeError(`Invalid ${label}: "${value}"`)
  }
  return number
}

const LOCAL_AUTHORITIES_PATH = '/xapi/getLocalAuthorities/json'
const BAD_PAYLOAD_REASON = 'bad-payload'

let localAuthoritiesCache = { value: null, expiresAt: 0 }

export function clearLocalAuthoritiesCache() {
  localAuthoritiesCache = { value: null, expiresAt: 0 }
}

function isTimeoutError(error) {
  const message = String(error?.message ?? '').toLowerCase()
  return message.includes('abort') || message.includes('timeout')
}

// Resolves to { body } on success, or { reason } with why there is no body
async function laqmRequest(path, timeoutMs) {
  const { baseUrl, apiKey, partnerId } = config.get('laqmApi')
  if (!apiKey || !partnerId) {
    logger.error('Missing LAQM API credentials (LAQMAPIKEY / LAQMAPIPARTNERID)')
    return { reason: 'missing-credentials' }
  }

  const url = `${trimTrailingSlashes(baseUrl)}${path}`
  const abortController = new AbortController()
  const timeoutId = setTimeout(() => abortController.abort(), timeoutMs)
  let result
  try {
    result = await catchProxyFetchError(url, {
      method: 'GET',
      headers: {
        'X-API-Key': apiKey,
        'X-API-PartnerId': partnerId,
        Accept: 'application/json',
        // The portal's edge rejects default client user agents
        'User-Agent': 'aqie-dataselector-frontend'
      },
      signal: abortController.signal
    })
  } finally {
    clearTimeout(timeoutId)
  }

  const [statusOrError, body] = result
  if (statusOrError instanceof Error || statusOrError?.message) {
    return { reason: isTimeoutError(statusOrError) ? 'timeout' : 'error' }
  }
  if (statusOrError !== statusCodes.ok) {
    return { reason: 'non-200' }
  }
  if (!body || typeof body !== 'object') {
    return { reason: BAD_PAYLOAD_REASON }
  }
  return { body }
}

async function laqmGet(path) {
  const { timeoutMs } = config.get('laqmApi')
  const { body } = await laqmRequest(path, timeoutMs)
  return body ?? null
}

function unavailableLocalAuthorities(reason) {
  return { data: [], _meta: { unavailable: true, reason } }
}

/**
 * The LAQM local authority list, cached for 12 hours. If the request fails it
 * returns the cached list when there is one. Otherwise, or when the LAQM
 * credentials are not set, it returns an empty list with `_meta.unavailable`
 * set and the reason.
 * @returns {Promise<{data: object[], _meta?: {unavailable: boolean, reason: string}}>}
 */
export async function getLocalAuthorities() {
  if (
    localAuthoritiesCache.value &&
    Date.now() < localAuthoritiesCache.expiresAt
  ) {
    return localAuthoritiesCache.value
  }

  const { body, reason } = await laqmRequest(
    LOCAL_AUTHORITIES_PATH,
    LAQM_TIMEOUT_MS
  )
  if (!body || !Array.isArray(body.data)) {
    const failure = reason ?? BAD_PAYLOAD_REASON
    logger.warn(`LAQM local authorities unavailable: ${failure}`)
    return localAuthoritiesCache.value ?? unavailableLocalAuthorities(failure)
  }

  logger.info(`LAQM local authorities received: ${body.data.length}`)
  localAuthoritiesCache = {
    value: body,
    expiresAt: Date.now() + LAQM_CACHE_TTL_MS
  }
  return body
}

/**
 * Diffusion tube NO2 monitoring data for one local authority and year.
 * @param {number|string} year reporting year
 * @param {number|string} laId LAQM local authority ID
 * @param {number} [page] 1-based page number
 * @param {number} [perPage] rows per page
 * @returns {Promise<{data: object[]}|null>} null when the request fails
 */
export function getDiffusionTubeData(year, laId, page = 1, perPage = 30) {
  const y = toPathInteger(year, 'year')
  const id = toPathInteger(laId, 'local authority ID')
  const p = toPathInteger(page, 'page number')
  const pp = toPathInteger(perPage, 'items per page')
  return laqmGet(`/xapi/getSingleDTDataByYear/${y}/${id}/${p}/${pp}/json`)
}

/**
 * Whether the local authority submitted any diffusion tube NO2 data for a year.
 * @param {number|string} year reporting year
 * @param {number|string} laId LAQM local authority ID
 * @returns {Promise<boolean|null>} null when the request failed, so the answer is unknown
 */
export async function hasDiffusionTubeData(year, laId) {
  try {
    const body = await getDiffusionTubeData(year, laId, 1, 1)
    if (!body) {
      return null
    }
    return Array.isArray(body.data) && body.data.length > 0
  } catch (error) {
    logger.error(
      `LAQM availability check failed for LA ${laId}, year ${year}: ${error.message}`
    )
    return null
  }
}

/**
 * Automatic monitoring (ADES) data for one local authority and year.
 * Available from the 2025 reporting year.
 * @param {number|string} year reporting year
 * @param {number|string} laId LAQM local authority ID
 * @param {number} [page] 1-based page number
 * @param {number} [perPage] rows per page
 * @returns {Promise<{data: object[]}|null>} null when the request fails
 */
export function getAutomaticData(year, laId, page = 1, perPage = 30) {
  const y = toPathInteger(year, 'year')
  const id = toPathInteger(laId, 'local authority ID')
  const p = toPathInteger(page, 'page number')
  const pp = toPathInteger(perPage, 'items per page')
  return laqmGet(`/xapi/getADESDataByYear/${y}/${id}/${p}/${pp}/json`)
}

/**
 * Whether the local authority submitted automatic monitoring NO2 data for a
 * year. ADES rows cover several pollutants, so NO2 columns must be present.
 * @param {number|string} year reporting year
 * @param {number|string} laId LAQM local authority ID
 * @returns {Promise<boolean|null>} null when the request failed, so the answer is unknown
 */
export async function hasAutomaticNo2Data(year, laId) {
  try {
    const body = await getAutomaticData(
      year,
      laId,
      1,
      AUTOMATIC_CHECK_PAGE_SIZE
    )
    if (!body) {
      return null
    }
    return (
      Array.isArray(body.data) &&
      body.data.some((row) => Object.keys(row).some((key) => /no2/i.test(key)))
    )
  } catch (error) {
    logger.error(
      `LAQM automatic data check failed for LA ${laId}, year ${year}: ${error.message}`
    )
    return null
  }
}
