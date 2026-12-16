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

const localAuthorityController = {
  handler: async (request, h) => {
    const laResult = await getLocalAuthorities()
    if (laResult._meta?.unavailable) {
      return renderUnavailable(h)
    }

    const localAuthority = findLocalAuthorityBySlug(
      laResult,
      request.params.slug
    )
    if (!localAuthority) {
      return renderNotFound(h)
    }

    // So Back reopens the search with the local authority option selected.
    request.yar.set(SEARCH_TYPE_SESSION_KEY, SEARCH_TYPE_LOCAL_AUTHORITY)

    return h.view('local-authority/index', {
      pageTitle: localAuthority.name,
      localAuthority,
      content: english.localAuthority,
      mapViewUrl: getMapViewUrlIfEnabled(),
      // Until AQD-1872 adds the reports page, this goes to the council's annual report page.
      airPollutionReportsUrl: localAuthority.reportsUrl,
      displayBacklink: true,
      hrefq: '/search-location'
    })
  }
}

export { localAuthorityController }
