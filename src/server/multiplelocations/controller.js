import { english } from '~/src/server/data/en/homecontent.js'
import {
  setErrorMessage,
  clearErrors
} from '~/src/server/common/helpers/errors_message.js'
import { createLogger } from '~/src/server/common/helpers/logging/logger.js'
import { postJson } from '~/src/server/common/helpers/api-client.js'
import { buildPollutantMap } from '~/src/server/common/helpers/monitoring-station-pollutants.js'
import { config } from '~/src/config/config.js'
import {
  SEARCH_LOCATION_BACK_URL,
  SEARCH_LOCATION_URL,
  SEARCH_TYPE_LOCAL_AUTHORITY,
  SEARCH_TYPE_TOWN_OR_POSTCODE,
  createSearchError,
  resolveSearchType,
  renderLocalAuthoritySearchView,
  renderSearchTypeError,
  handleLocalAuthoritySearch
} from '~/src/server/search-location/local-authority-search.js'
import {
  ApiResponseError,
  isApiErrorBody,
  redirectToProblemPage
} from '~/src/server/common/helpers/api-error-message.js'

import {
  HTTP_BAD_REQUEST,
  HTTP_INTERNAL_SERVER_ERROR
} from '~/src/server/common/constants/magic-numbers.js'

const logger = createLogger()
const OS_NAMES_LOG_KEYWORD = 'OSN_API_DEBUG'
const SEARCH_CONTEXT_LOG_KEYWORD = 'SEARCH_CTX_DEBUG'

// Anything outside this set makes the search query invalid.
const DISALLOWED_SEARCH_CHARACTERS = /[^a-zA-Z0-9 \-_.',]/

const invokeOsNameAPI = (userLocation) =>
  postJson({
    devUrlKey: 'osLocationDevUrl',
    urlKey: 'OS_NAMES_API_URL',
    payload: { userLocation },
    label: 'OS Names API'
  })

const invokeMonitoringStationAPI = (userLocation, usermiles) =>
  postJson({
    devUrlKey: 'osMonitoringStationDevUrl',
    urlKey: 'OS_NAMES_API_URL_1',
    payload: { userLocation, usermiles },
    label: 'Monitoring Station API'
  })

/**
 * Renders one of this journey's views. `ctx` carries the request-scoped values
 * the renderers share, and the three properties every one of these views needs
 * are filled in here so the call sites only list what differs.
 */
function renderView(ctx, template, viewData) {
  return ctx.h.view(template, {
    searchLocation: ctx.request.yar.get('searchLocation'),
    displayBacklink: true,
    hrefq: SEARCH_LOCATION_URL,
    ...viewData
  })
}

function renderNoLocationView(ctx, locations) {
  return renderView(ctx, 'multiplelocations/nolocation', {
    results: locations,
    serviceName: english.notFoundLocation.heading,
    paragraph: english.notFoundLocation.paragraphs
  })
}

function renderNoStationView(ctx) {
  return renderView(ctx, 'multiplelocations/nostation', {
    locationMiles: ctx.locationMiles,
    serviceName: english.noStation.heading,
    paragraph: english.noStation.paragraphs
  })
}

function renderMonitoringStationView(ctx, stations, pollutantMap) {
  return renderView(ctx, 'monitoring-station/index', {
    pageTitle: english.monitoringStation.pageTitle,
    title: english.monitoringStation.title,
    serviceName: english.monitoringStation.serviceName,
    paragraphs: english.monitoringStation.paragraphs,
    locationMiles: ctx.locationMiles,
    monitoring_station: stations,
    pollmap: pollutantMap
  })
}

function renderMultipleLocationsView(ctx, locations, stations) {
  return renderView(ctx, 'multiplelocations/index', {
    results: locations,
    pageTitle: english.multipleLocations.pageTitle,
    heading: english.multipleLocations.heading,
    page: english.multipleLocations.page,
    serviceName: english.searchLocation.serviceName,
    title: english.multipleLocations.title,
    params: english.multipleLocations.paragraphs,
    button: english.multipleLocations.button,
    locationMiles: ctx.locationMiles,
    monitoring_station: stations
  })
}

/** Sends the user back to the search page with an error summary. */
function renderSearchErrorView(ctx, fullSearchQuery, errorText) {
  const { request } = ctx
  const errorSection = errorText?.fields

  if (config.get('featureFlags.localAuthorityJourney')) {
    clearErrors(request)
    request.yar.set('fullSearchQuery', '')
    request.yar.set('osnameapiresult', '')
    return renderLocalAuthoritySearchView(ctx.h, {
      fullSearchQuery,
      hrefq: SEARCH_LOCATION_BACK_URL,
      searchType: SEARCH_TYPE_TOWN_OR_POSTCODE,
      error: createSearchError('fullSearchQuery', errorSection?.text)
    })
  }

  setErrorMessage(request, errorSection?.title, errorSection?.text)

  // Read the message setErrorMessage just stored, then clear it so it shows
  // once rather than on every later render.
  const errors = request.yar?.get('errors')
  const errorMessage = request.yar?.get('errorMessage')
  clearErrors(request)
  request.yar.set('fullSearchQuery', '')
  request.yar.set('osnameapiresult', '')

  return ctx.h.view('search-location/index', {
    pageTitle: english.searchLocation.pageTitle,
    heading: english.searchLocation.heading,
    page: english.searchLocation.page,
    serviceName: english.searchLocation.serviceName,
    params: english.searchLocation.searchParams,
    button: english.searchLocation.button,
    displayBacklink: true,
    fullSearchQuery,
    hrefq: '/',
    errors,
    errorMessage
  })
}

/** Resolves the location list from the cached session result or the OS Names API. */
async function resolveLocations(request, searchValue) {
  const cached = request.yar.get('osnameapiresult')

  // NOTE: the API returns an object, so Array.isArray is never true and this
  // cache never hits - every request calls the OS Names API. Preserved
  // deliberately; controller.test.js asserts both calls still happen.
  if (Array.isArray(cached) && cached.length > 0) {
    return cached.getOSPlaces
  }

  let result
  try {
    const endpoint = config.get('isDevelopment')
      ? config.get('osLocationDevUrl')
      : config.get('OS_NAMES_API_URL')
    logger.info(
      `[${OS_NAMES_LOG_KEYWORD}] POST ${endpoint} | payload=${JSON.stringify({ userLocation: searchValue })} | pathHint=/osnameplaces/userLocation='${searchValue}'`
    )
    result = await invokeOsNameAPI(searchValue)
  } catch (error) {
    // Unmatched queries (e.g. nonsense, Ireland) come back as client errors
    const status = error?.response?.status
    if (status >= HTTP_BAD_REQUEST && status < HTTP_INTERNAL_SERVER_ERROR) {
      logger.warn(`OS Names API found no match for query (status ${status})`)
      return []
    }
    throw error
  }
  if (isApiErrorBody(result)) {
    throw new ApiResponseError('OS Names API', result)
  }
  if (result !== null) {
    request.yar.set('osnameapiresult', result)
    return result.getOSPlaces ?? []
  }
  // API call failed; empty list routes to the "not found" view
  return []
}

/**
 * Calls the Monitoring Station API. Failures are no longer hidden behind an
 * empty "no stations" result. They throw, so the handler can show the user
 * the API's error message:
 * - a rejected call (non-2xx) is rethrown by postJson
 * - a 200 response with an error body throws ApiResponseError
 * - null (postJson's soft failure on localhost) throws ApiResponseError, and
 *   the user sees the generic message
 */
async function resolveMonitoringResult(request, searchValue, locationMiles) {
  const monitoringResult = await invokeMonitoringStationAPI(
    searchValue,
    locationMiles
  )
  if (monitoringResult === null || isApiErrorBody(monitoringResult)) {
    throw new ApiResponseError('Monitoring Station API', monitoringResult)
  }
  request.yar.set('MonitoringstResult', monitoringResult)
  return monitoringResult
}

/**
 * Runs the search and picks the view for however many locations came back:
 * none, exactly one (with or without monitoring stations), or several.
 */
async function processLocationsSearch(ctx, searchValue) {
  const { request } = ctx
  request.yar.set('mapReturnSiteId', null)
  logger.info(
    `[${SEARCH_CONTEXT_LOG_KEYWORD}] userLocation='${searchValue}' | locationMiles='${ctx.locationMiles}' | osNamesPathHint=/osnameplaces/userLocation='${searchValue}' | monitoringPayload=${JSON.stringify({ userLocation: searchValue, usermiles: ctx.locationMiles })}`
  )
  const locations = await resolveLocations(request, searchValue)
  // Capture the outcome rather than throwing straight away. The stations are
  // only shown for a single match. For no matches or several, the next step
  // (locationId) fetches them again, so a failure here mustn't replace the
  // "not found" or "choose a location" page.
  const monitoring = await resolveMonitoringResult(
    request,
    searchValue,
    ctx.locationMiles
  ).then(
    (result) => ({ result }),
    (error) => ({ error })
  )
  const stations = monitoring.result?.getmonitoringstation ?? []

  clearErrors(request)

  if (!locations?.length) {
    request.yar.set('nooflocation', 'none')
    return renderNoLocationView(ctx, locations)
  }

  if (locations.length === 1) {
    if (monitoring.error) {
      throw monitoring.error
    }
    request.yar.set('nooflocation', 'single')
    return stations.length === 0
      ? renderNoStationView(ctx)
      : renderMonitoringStationView(ctx, stations, buildPollutantMap(stations))
  }

  if (monitoring.error) {
    logger.warn(
      `Monitoring Station API failed for a multiple-location search: ${monitoring.error.message}`
    )
  }
  request.yar.set('nooflocation', 'multiple')
  return renderMultipleLocationsView(ctx, locations, stations)
}

/** Stores the query and radius from the payload when either has changed. */
function syncSearchSession(request) {
  const sessionQuery = request?.yar?.get('fullSearchQuery')?.value
  const payloadQuery = request.payload?.fullSearchQuery
  const sessionMiles = request?.yar?.get('locationMiles')
  const payloadMiles = request.payload?.locationMiles

  if (
    !sessionQuery ||
    (payloadQuery != null && payloadQuery !== sessionQuery)
  ) {
    request.yar.set('selectedLocation', '')
    request.yar.set(
      'hasSpecialCharacter',
      DISALLOWED_SEARCH_CHARACTERS.test(payloadQuery)
    )
    request.yar.set('fullSearchQuery', { value: payloadQuery })
    request.yar.set('searchQuery', { value: payloadQuery })
  }

  if (
    !sessionMiles ||
    (payloadMiles != null && payloadMiles !== sessionMiles)
  ) {
    request.yar.set('locationMiles', payloadMiles)
  }
}

const multipleLocationsController = {
  handler: async (request, h) => {
    try {
      if (
        config.get('featureFlags.localAuthorityJourney') &&
        request.method === 'post'
      ) {
        const searchType = resolveSearchType(request.payload)
        if (searchType === SEARCH_TYPE_LOCAL_AUTHORITY) {
          return await handleLocalAuthoritySearch(request, h)
        }
        if (!searchType) {
          return await renderSearchTypeError(request, h)
        }
      }

      h.state('js_enabled', 'false')
      clearErrors(request)
      syncSearchSession(request)

      const searchValue = request?.yar?.get('fullSearchQuery').value
      const ctx = {
        h,
        request,
        locationMiles: request?.yar?.get('locationMiles')
      }

      request.yar.set('searchLocation', searchValue || '')
      request.yar.set('searchValue', searchValue || '')

      if (searchValue && !request.yar.get('hasSpecialCharacter')) {
        clearErrors(request)
        return await processLocationsSearch(ctx, searchValue)
      }

      // Either the query was empty or it contained characters we reject.
      const errorText = request.yar.get('hasSpecialCharacter')
        ? english.searchLocation.errorText_sp.uk
        : english.searchLocation.errorText.uk

      return await renderSearchErrorView(
        ctx,
        request?.yar?.get('fullSearchQuery'),
        errorText
      )
    } catch (error) {
      logger.error(`Handler error: ${error.message}`)
      return redirectToProblemPage(h, error)
    }
  }
}

export { multipleLocationsController }
