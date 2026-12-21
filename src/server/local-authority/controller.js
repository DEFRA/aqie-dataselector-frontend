import { english } from '~/src/server/data/en/homecontent.js'
import { HTTP_SERVICE_UNAVAILABLE } from '~/src/server/common/constants/magic-numbers.js'
import { renderNotFound } from '~/src/server/common/helpers/navigation-helpers.js'
import { getLocalAuthorities } from '~/src/server/common/helpers/laqm-api-client.js'
import { findLocalAuthorityBySlug } from '~/src/server/common/helpers/local-authorities.js'
import { getMapViewUrlIfEnabled } from '~/src/server/common/helpers/map-url.js'
import {
  SEARCH_TYPE_SESSION_KEY,
  SEARCH_TYPE_LOCAL_AUTHORITY
} from '~/src/server/search-location/local-authority-search.js'

// The council's name and links come from LAQM, so there is no page without it.
function renderUnavailable(h) {
  return h
    .view('error/index', {
      pageTitle: 'Sorry, there is a problem with the service',
      statusCode: HTTP_SERVICE_UNAVAILABLE,
      message: 'Sorry, there is a problem with the service',
      content: english.errorpages
    })
    .code(HTTP_SERVICE_UNAVAILABLE)
}

const reportsPath = (slug) => `/local-authority/${slug}/air-pollution-reports`

// The council from the LAQM list, or the page to show instead.
async function findCouncil(request, h) {
  const laResult = await getLocalAuthorities()
  if (laResult._meta?.unavailable) {
    return { response: renderUnavailable(h) }
  }
  const localAuthority = findLocalAuthorityBySlug(laResult, request.params.slug)
  return localAuthority ? { localAuthority } : { response: renderNotFound(h) }
}

const localAuthorityController = {
  handler: async (request, h) => {
    const { localAuthority, response } = await findCouncil(request, h)
    if (!localAuthority) {
      return response
    }

    // So Back reopens the search with the local authority option selected.
    request.yar.set(SEARCH_TYPE_SESSION_KEY, SEARCH_TYPE_LOCAL_AUTHORITY)

    return h.view('local-authority/index', {
      pageTitle: localAuthority.name,
      localAuthority,
      content: english.localAuthority,
      mapViewUrl: getMapViewUrlIfEnabled(),
      airPollutionReportsUrl: reportsPath(localAuthority.slug),
      displayBacklink: true,
      hrefq: '/search-location'
    })
  }
}

const localAuthorityReportsController = {
  handler: async (request, h) => {
    const { localAuthority, response } = await findCouncil(request, h)
    if (!localAuthority) {
      return response
    }

    const { reports } = english.localAuthority
    return h.view('local-authority/reports', {
      pageTitle: `${reports.pageTitle}${reports.pageTitleFor}${localAuthority.name}`,
      localAuthority,
      content: reports,
      displayBacklink: true,
      backLinkText: `${reports.backTo}${localAuthority.name}`,
      hrefq: `/local-authority/${localAuthority.slug}`
    })
  }
}

export { localAuthorityController, localAuthorityReportsController }
