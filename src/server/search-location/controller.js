import { english } from '~/src/server/data/en/homecontent.js'
import { config } from '~/src/config/config.js'
import {
  SEARCH_LOCATION_BACK_URL,
  SEARCH_TYPE_SESSION_KEY,
  renderLocalAuthoritySearchView
} from '~/src/server/search-location/local-authority-search.js'

const searchLocationController = {
  handler: (request, h) => {
    request.yar.set('errors', '')
    request.yar.set('errorMessage', '')
    request.yar.get('osnameapiresult', '')
    if (request.url.pathname === '/search-location/searchagain') {
      request.yar.set('fullSearchQuery', '')
    }
    const fullSearchQuery = request?.yar?.get('fullSearchQuery')

    if (config.get('featureFlags.localAuthorityJourney')) {
      // Set when a local authority search is sent back here; show it once
      const searchType = request.yar.get(SEARCH_TYPE_SESSION_KEY)
      request.yar.set(SEARCH_TYPE_SESSION_KEY, '')
      return renderLocalAuthoritySearchView(h, {
        fullSearchQuery,
        hrefq: SEARCH_LOCATION_BACK_URL,
        searchType
      })
    }

    return h.view('search-location/index', {
      pageTitle: english.searchLocation.pageTitle,
      heading: english.searchLocation.heading,
      page: english.searchLocation.page,
      serviceName: english.searchLocation.serviceName,
      params: english.searchLocation.searchParams,
      button: english.searchLocation.button,
      displayBacklink: true,
      fullSearchQuery,
      hrefq: SEARCH_LOCATION_BACK_URL
    })
  }
}

export { searchLocationController }
