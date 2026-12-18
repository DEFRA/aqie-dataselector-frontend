import { english } from '~/src/server/data/en/homecontent.js'
import {
  getLocalAuthorityNames,
  findLocalAuthority,
  getLocalAuthoritySlug
} from '~/src/server/common/helpers/local-authorities.js'
import { getLocalAuthorities } from '~/src/server/common/helpers/laqm-api-client.js'
import { getMapUrlIfEnabled } from '~/src/server/common/helpers/map-url.js'

const SEARCH_LOCATION_URL = '/search-location'
const LOCAL_AUTHORITY_PAGE_URL = '/local-authority'

// Values of the "Select one option" radios
const SEARCH_TYPE_TOWN_OR_POSTCODE = 'town-or-postcode'
const SEARCH_TYPE_LOCAL_AUTHORITY = 'local-authority'
// Keeps the chosen option across the redirect back to the search page
const SEARCH_TYPE_SESSION_KEY = 'searchType'

const hasValue = (value) => typeof value === 'string' && value.trim() !== ''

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
 * used while featureFlags.localAuthorityJourney is on.
 */
async function renderLocalAuthoritySearchView(
  h,
  { fullSearchQuery, hrefq, errors, errorMessage, searchType }
) {
  const laResult = await getLocalAuthorities()
  const { localAuthorityParams } = english.searchLocation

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
    errors,
    errorMessage,
    searchType,
    localAuthorityNames: getLocalAuthorityNames(laResult),
    laqmUnavailable: Boolean(laResult?._meta?.unavailable),
    mapUrl: getMapUrlIfEnabled()
  })
}

/**
 * Takes the user to the chosen local authority's page. Validation of a missing
 * or unknown local authority is not part of this journey yet, so for now the
 * user is sent back to the search page with the local authority option chosen,
 * as they are when we hold no page for the council.
 */
async function handleLocalAuthoritySearch(request, h) {
  const laResult = await getLocalAuthorities()
  const localAuthority = findLocalAuthority(
    laResult,
    request.payload?.localAuthority
  )
  const slug = getLocalAuthoritySlug(localAuthority)

  if (!slug) {
    request.yar.set(SEARCH_TYPE_SESSION_KEY, SEARCH_TYPE_LOCAL_AUTHORITY)
    return h.redirect(SEARCH_LOCATION_URL)
  }

  return h.redirect(`${LOCAL_AUTHORITY_PAGE_URL}/${slug}`)
}

export {
  SEARCH_TYPE_TOWN_OR_POSTCODE,
  SEARCH_TYPE_LOCAL_AUTHORITY,
  SEARCH_TYPE_SESSION_KEY,
  resolveSearchType,
  renderLocalAuthoritySearchView,
  handleLocalAuthoritySearch
}
