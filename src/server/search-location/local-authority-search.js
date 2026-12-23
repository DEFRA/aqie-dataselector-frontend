import { english } from '~/src/server/data/en/homecontent.js'
import {
  getLocalAuthorityNames,
  findLocalAuthority,
  getLocalAuthoritySlug
} from '~/src/server/common/helpers/local-authorities.js'
import { getLocalAuthorities } from '~/src/server/common/helpers/laqm-api-client.js'
import { getMapUrlIfEnabled } from '~/src/server/common/helpers/map-url.js'

const SEARCH_LOCATION_URL = '/search-location'
const SEARCH_LOCATION_BACK_URL = '/hubpage'
const LOCAL_AUTHORITY_PAGE_URL = '/local-authority'

// Values of the "Select one option" radios
const SEARCH_TYPE_TOWN_OR_POSTCODE = 'town-or-postcode'
const SEARCH_TYPE_LOCAL_AUTHORITY = 'local-authority'
// Keeps the chosen option across the redirect back to the search page
const SEARCH_TYPE_SESSION_KEY = 'searchType'

const SEARCH_ERROR_TARGETS = {
  searchType: '#searchType',
  fullSearchQuery: '#search-input',
  localAuthority: '#local-authority',
  // govukRadios gives the second option the id searchType-2
  localAuthorityUnavailable: '#searchType-2'
}

const { localAuthorityParams } = english.searchLocation

/**
 * An error for the search page, shown in the error summary and inline against
 * `field`.
 * @param {keyof typeof SEARCH_ERROR_TARGETS} field
 * @param {string} text
 */
function createSearchError(field, text) {
  return { field, text, href: SEARCH_ERROR_TARGETS[field] }
}

function hasValue(value) {
  return typeof value === 'string' && value.trim() !== ''
}

/**
 * The search option the user chose. Without JavaScript both options' fields
 * are shown, so a user can fill one in without choosing its option; that
 * field's option is used. Null when there is no way to tell.
 * @param {object|null|undefined} payload
 * @returns {string|null}
 */
function resolveSearchType(payload) {
  const searchType = payload?.searchType
  if (
    searchType === SEARCH_TYPE_TOWN_OR_POSTCODE ||
    searchType === SEARCH_TYPE_LOCAL_AUTHORITY
  ) {
    return searchType
  }

  const hasTownOrPostcode = hasValue(payload?.fullSearchQuery)
  const hasLocalAuthority = hasValue(payload?.localAuthority)
  if (hasTownOrPostcode === hasLocalAuthority) {
    return null
  }
  return hasTownOrPostcode
    ? SEARCH_TYPE_TOWN_OR_POSTCODE
    : SEARCH_TYPE_LOCAL_AUTHORITY
}

/**
 * Renders the search page with the town/postcode and local authority options,
 * used while featureFlags.localAuthorityJourney is on. Pass `laResult` when the
 * list has already been loaded for this request.
 */
async function renderLocalAuthoritySearchView(
  h,
  {
    fullSearchQuery,
    hrefq,
    searchType,
    localAuthority,
    error,
    laResult: loadedLaResult
  }
) {
  const laResult = loadedLaResult ?? (await getLocalAuthorities())

  return h.view('search-location/local-authority', {
    pageTitle: localAuthorityParams.heading,
    heading: english.searchLocation.heading,
    page: english.searchLocation.page,
    serviceName: english.searchLocation.serviceName,
    params: localAuthorityParams,
    button: english.searchLocation.button,
    displayBacklink: true,
    fullSearchQuery,
    hrefq,
    searchType,
    searchTypes: {
      townOrPostcode: SEARCH_TYPE_TOWN_OR_POSTCODE,
      localAuthority: SEARCH_TYPE_LOCAL_AUTHORITY
    },
    localAuthority,
    error,
    fieldErrors: error ? { [error.field]: { text: error.text } } : {},
    localAuthorityNames: getLocalAuthorityNames(laResult),
    laqmUnavailable: Boolean(laResult?._meta?.unavailable),
    mapUrl: getMapUrlIfEnabled()
  })
}

/** Shows the search page again, asking the user to choose an option. */
function renderSearchTypeError(request, h) {
  return renderLocalAuthoritySearchView(h, {
    fullSearchQuery: { value: request.payload?.fullSearchQuery },
    localAuthority: request.payload?.localAuthority,
    hrefq: SEARCH_LOCATION_BACK_URL,
    error: createSearchError(
      'searchType',
      localAuthorityParams.errorSelectSearchType
    )
  })
}

/**
 * Takes the user to the chosen local authority's page, or shows the search
 * page again with an error when none, or an unknown one, was chosen, or the
 * list could not be loaded.
 */
async function handleLocalAuthoritySearch(request, h) {
  const name = request.payload?.localAuthority
  const laResult = await getLocalAuthorities()
  function renderAgain(text, field = 'localAuthority') {
    return renderLocalAuthoritySearchView(h, {
      hrefq: SEARCH_LOCATION_BACK_URL,
      searchType: SEARCH_TYPE_LOCAL_AUTHORITY,
      localAuthority: name,
      laResult,
      error: createSearchError(field, text)
    })
  }

  if (laResult?._meta?.unavailable) {
    return renderAgain(
      localAuthorityParams.localAuthorityUnavailable,
      'localAuthorityUnavailable'
    )
  }
  if (!hasValue(name)) {
    return renderAgain(localAuthorityParams.errorEnterLocalAuthority)
  }

  const localAuthority = findLocalAuthority(laResult, name)
  if (!localAuthority) {
    return renderAgain(localAuthorityParams.errorSelectLocalAuthorityFromList)
  }

  // A council in the LAQM list we hold no page for
  const slug = getLocalAuthoritySlug(localAuthority)
  if (!slug) {
    request.yar.set(SEARCH_TYPE_SESSION_KEY, SEARCH_TYPE_LOCAL_AUTHORITY)
    return h.redirect(SEARCH_LOCATION_URL)
  }

  return h.redirect(`${LOCAL_AUTHORITY_PAGE_URL}/${slug}`)
}

export {
  SEARCH_LOCATION_URL,
  SEARCH_LOCATION_BACK_URL,
  SEARCH_TYPE_TOWN_OR_POSTCODE,
  SEARCH_TYPE_LOCAL_AUTHORITY,
  SEARCH_TYPE_SESSION_KEY,
  createSearchError,
  resolveSearchType,
  renderLocalAuthoritySearchView,
  renderSearchTypeError,
  handleLocalAuthoritySearch
}
