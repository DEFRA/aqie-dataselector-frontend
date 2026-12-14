import { english } from '~/src/server/data/en/homecontent.js'
import { renderNotFound } from '~/src/server/common/helpers/navigation-helpers.js'
import { findLocalAuthorityBySlug } from '~/src/server/common/helpers/local-authorities.js'
import { getMapViewUrlIfEnabled } from '~/src/server/common/helpers/map-url.js'
import {
  SEARCH_TYPE_SESSION_KEY,
  SEARCH_TYPE_LOCAL_AUTHORITY
} from '~/src/server/search-location/local-authority-search.js'

const localAuthorityController = {
  handler: (request, h) => {
    const localAuthority = findLocalAuthorityBySlug(request.params.slug)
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
      // Until AQD-1872 adds the reports page, this goes to the council website.
      airPollutionReportsUrl: localAuthority.website,
      displayBacklink: true,
      hrefq: '/search-location'
    })
  }
}

export { localAuthorityController }
