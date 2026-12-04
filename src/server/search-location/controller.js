import { english } from '~/src/server/data/en/homecontent.js'
import { config } from '~/src/config/config.js'
import { renderLocalAuthoritySearchView } from '~/src/server/search-location/local-authority-search.js'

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
      return renderLocalAuthoritySearchView(h, {
        fullSearchQuery,
        hrefq: '/hubpage'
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
      hrefq: '/hubpage'
    })
  }
}

export { searchLocationController }
