/**
 * A GDS styled example home page controller.
 * Provided as an example, remove or modify as required.
 * @satisfies {Partial<ServerRoute>}
 */

// import { englishNew } from '~/src/server/data/en/content_aurn.js'
import { config } from '~/src/config/config.js'
import { english } from '~/src/server/data/en/homecontent.js'

export const homeController = {
  handler(request, h) {
    // const { home } = englishNew
    const { home } = english
    request.yar.set('searchQuery', null)
    request.yar.set('fullSearchQuery', null)
    request.yar.set('searchLocation', '')
    request.yar.set('osnameapiresult', '')
    request.yar.set('selectedLocation', '')
    request.yar.set('nooflocation', '')
    request.yar.set('yearselected', new Date().getFullYear().toString())
    request.yar.set('selectedYear', new Date().getFullYear().toString())
    request.yar.set('selectedpollutant', '')
    request.yar.set('selectedyear', '')
    request.yar.set('selectedlocation', '')
    request.yar.set('mapReturnSiteId', null)
    return h.view('home/index', {
      pageTitle: home.pageTitle,
      text: {
        ...home.texts,
        b: config.get('featureFlags.localAuthorityJourney')
          ? home.texts.bLocalAuthority
          : home.texts.b
      },
      buttontxt: home.buttonText,
      subheading: home.subheading,
      links: home.links,
      showWarning: config.get('featureFlags.showWarning'),
      warningText: config.get('featureFlags.warningText')
    })
  }
}

/**
 * @import { ServerRoute } from '@hapi/hapi'
 */
