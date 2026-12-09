import { config } from '~/src/config/config.js'
import {
  hasAutomaticNo2Data,
  hasDiffusionTubeData
} from '~/src/server/common/helpers/laqm-api-client.js'
import { isLast7DaysSelection } from '~/src/server/customdataset/datasource-category.js'

export const LA_DATA_CATEGORY = 'Local authority data'
export const LA_NO2_DATA_SOURCE = 'Local air quality management data'
export const LA_NO2_AVAILABLE_SESSION_KEY = 'laNo2DataAvailable'

const NO2_POLLUTANT = 'Nitrogen dioxide (NO2)'
// Local authority diffusion tube data starts at the 2021 reporting year
const FIRST_LA_DATA_YEAR = 2021
// Automatic monitoring (ADES) data starts at the 2025 reporting year
const FIRST_AUTOMATIC_DATA_YEAR = 2025

const LA_DATA_CACHE_TTL_HOURS = 12
const MS_PER_HOUR = 60 * 60 * 1000
const LA_DATA_CACHE_TTL_MS = LA_DATA_CACHE_TTL_HOURS * MS_PER_HOUR
// Answers per "year:laId", kept in memory like the local authority list cache
const laDataCache = new Map()

export function clearLaDataCache() {
  laDataCache.clear()
}

// Unknown (null) results come from failed requests and are never cached
async function lookupLaNo2Data(year, laId) {
  const diffusionTubes = await hasDiffusionTubeData(year, laId)
  if (diffusionTubes) {
    return true
  }
  if (year < FIRST_AUTOMATIC_DATA_YEAR) {
    return diffusionTubes
  }
  const automatic = await hasAutomaticNo2Data(year, laId)
  if (automatic) {
    return true
  }
  return diffusionTubes === null ? null : automatic
}

async function hasLaNo2Data(year, laId) {
  const key = `${year}:${laId}`
  const cached = laDataCache.get(key)
  if (cached && Date.now() < cached.expiresAt) {
    return cached.value
  }

  const result = await lookupLaNo2Data(year, laId)
  if (result === null) {
    return false
  }
  laDataCache.set(key, {
    value: result,
    expiresAt: Date.now() + LA_DATA_CACHE_TTL_MS
  })
  return result
}

export function isLaNo2DataEnabled() {
  return Boolean(
    config.get('featureFlags.localAuthorityJourney') &&
      config.get('featureFlags.localAuthorityNo2Data')
  )
}

function isNo2Selected(selectedpollutant) {
  const pollutants = Array.isArray(selectedpollutant)
    ? selectedpollutant
    : String(selectedpollutant || '').split(',')
  return pollutants.some((item) => String(item).trim() === NO2_POLLUTANT)
}

function getSelectedLaIds(request) {
  if (request.yar.get('Location') !== 'LocalAuthority') {
    return []
  }
  return String(request.yar.get('selectedLAIDs') || '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean)
}

// Years to check, or [] when LA data does not apply to the time period.
// Before a time period is chosen the configured default year is used.
function getYearsToCheck(request) {
  const selectedyear = request.yar.get('selectedyear')
  if (!selectedyear) {
    return [config.get('laqmApi.defaultYear')]
  }
  if (isLast7DaysSelection(request)) {
    return []
  }

  const found = String(selectedyear)
    .match(/\d{4}/g)
    ?.map((year) => Number.parseInt(year, 10))
  if (!found?.length) {
    return []
  }

  const start = Math.max(found[0], FIRST_LA_DATA_YEAR)
  // Future years have no data, so never query beyond the current year
  const end = Math.min(
    found.length === 2 ? found[1] : found[0],
    new Date().getFullYear()
  )
  const years = []
  for (let year = start; year <= end; year++) {
    years.push(year)
  }
  return years
}

async function checkLaNo2DataAvailable(request) {
  if (!isNo2Selected(request.yar.get('selectedpollutant'))) {
    return false
  }

  const laIds = getSelectedLaIds(request)
  const years = getYearsToCheck(request)
  if (laIds.length === 0 || years.length === 0) {
    return false
  }

  const checks = years.flatMap((year) =>
    laIds.map((laId) => hasLaNo2Data(year, laId))
  )
  const results = await Promise.all(checks)
  return results.some(Boolean)
}

/**
 * Re-evaluates whether LA submitted NO2 data matches the current selections
 * and stores the outcome in the session for the view builders.
 * @param {object} request hapi request
 */
export async function resolveLaNo2DataAvailability(request) {
  const available =
    isLaNo2DataEnabled() && (await checkLaNo2DataAvailable(request))
  request.yar.set(LA_NO2_AVAILABLE_SESSION_KEY, available)
}

/**
 * The "Local authority data" group for the Data sources row, or [] when
 * LA submitted NO2 data does not apply to the current selections.
 * @param {object} request hapi request
 * @returns {{category: string, networks: string[]}[]}
 */
export function getLaDataSourceGroups(request) {
  return request.yar.get(LA_NO2_AVAILABLE_SESSION_KEY)
    ? [{ category: LA_DATA_CATEGORY, networks: [LA_NO2_DATA_SOURCE] }]
    : []
}
