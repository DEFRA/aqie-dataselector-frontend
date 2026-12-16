import path from 'node:path'
import nunjucks from 'nunjucks'
import { load } from 'cheerio'

import * as globals from '~/src/config/nunjucks/globals/globals.js'
import { englishNew } from '~/src/server/data/en/content_aurn.js'
import * as filters from '~/src/config/nunjucks/filters/filters.js'

const environment = new nunjucks.Environment(
  new nunjucks.FileSystemLoader([
    path.resolve('node_modules/govuk-frontend/dist'),
    path.resolve('src/server/common/templates'),
    path.resolve('src/server/common/components'),
    path.resolve('src/server')
  ]),
  { autoescape: true, trimBlocks: true, lstripBlocks: true }
)
Object.entries(globals).forEach(([name, value]) =>
  environment.addGlobal(name, value)
)
Object.entries(filters).forEach(([name, value]) =>
  environment.addFilter(name, value)
)

describe('hub page template', () => {
  const renderHub = (texts) =>
    load(
      environment.render('hubpage/index.njk', {
        pageTitle: 'Get air pollution data',
        texts,
        getAssetPath: (asset) => `/public/${asset}`
      })
    )

  test('first link keeps its current wording and description while the local authority journey is off', () => {
    const $ = renderHub(englishNew.hub.texts)
    const card = $('a[href="/search-location"]').closest('li')

    expect(card.find('h2 a').text()).toBe(
      'Find monitoring stations by location'
    )
    expect(card.find('p.gem-c-cards__description').text()).toBe(
      'View and download data by town or postcode'
    )
  })

  test('first link offers local authority search, with no description, while the journey is on', () => {
    const $ = renderHub(englishNew.hub.localAuthorityTexts)
    const card = $('a[href="/search-location"]').closest('li')

    expect(card.find('h2 a').text()).toBe(
      'Search by town, postcode or local authority'
    )
    expect(card.find('p')).toHaveLength(0)
    expect($('ul.gem-c-cards__list li').first().is(card)).toBe(true)
  })

  test('the other links are the same whichever way the journey flag is set', () => {
    const links = (texts) => {
      const $ = renderHub(texts)
      return $('li h2 a')
        .map((_, a) => `${$(a).text().trim()} ${$(a).attr('href')}`)
        .get()
    }

    expect(links(englishNew.hub.localAuthorityTexts).slice(1)).toEqual(
      links(englishNew.hub.texts).slice(1)
    )
  })

  test('Search on a map card is hidden without JavaScript, as the map needs it', () => {
    const $ = load(
      environment.render('hubpage/index.njk', {
        pageTitle: 'Get air pollution data',
        texts: { e: 'Search on a map' },
        mapUrl: '/map',
        getAssetPath: (asset) => `/public/${asset}`
      })
    )
    const card = $('a[href="/map"]').closest('li')
    expect(card.text()).toContain('Search on a map')
    expect(card.hasClass('aq-js-only')).toBe(true)
  })
})
