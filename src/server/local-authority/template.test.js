import path from 'node:path'
import nunjucks from 'nunjucks'
import { load } from 'cheerio'

import * as globals from '~/src/config/nunjucks/globals/globals.js'
import * as filters from '~/src/config/nunjucks/filters/filters.js'
import { english } from '~/src/server/data/en/homecontent.js'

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

const localAuthority = {
  name: 'Birmingham City Council',
  website: 'https://www.birmingham.gov.uk/',
  centre: { lat: 52.484, lng: -1.8814 }
}

const render = (context = {}) =>
  load(
    environment.render('local-authority/index.njk', {
      pageTitle: localAuthority.name,
      localAuthority,
      content: english.localAuthority,
      mapViewUrl: '/map/view',
      airPollutionReportsUrl: 'https://www.birmingham.gov.uk/asr',
      displayBacklink: true,
      hrefq: '/search-location',
      getAssetPath: (asset) => `/public/${asset}`,
      ...context
    })
  )

describe('local authority page template', () => {
  test('is headed with the council name', () => {
    const $ = render()

    expect($('h1').text()).toBe('Birmingham City Council')
    expect($('title').text()).toContain('Birmingham City Council')
  })

  test('Back returns to the search', () => {
    const $ = render()

    expect($('.govuk-back-link').attr('href')).toBe('/search-location')
  })

  test('posts the council centre to the map', () => {
    const $ = render()
    const form = $('main form')

    expect(form.attr('method')).toBe('post')
    expect(form.attr('action')).toBe('/map/view')
    expect(form.find('input[name="lat"]').val()).toBe('52.484')
    expect(form.find('input[name="lng"]').val()).toBe('-1.8814')
    expect(form.find('button[type="submit"]').text().trim()).toBe(
      'View map of nearby monitoring stations'
    )
  })

  test('hides the map button without JavaScript, as the map needs it', () => {
    const $ = render()

    expect($('main form').hasClass('aq-js-only')).toBe(true)
  })

  test('has no map button while the map is off', () => {
    const $ = render({ mapViewUrl: null })

    expect($('main form')).toHaveLength(0)
  })

  test('links to the council website', () => {
    const $ = render()
    const sentence = $('main p').first()

    expect(sentence.text().trim()).toBe(
      "For more information about what's being done about air pollution, go to the website for this council."
    )
    expect(sentence.find('a').attr('href')).toBe(
      'https://www.birmingham.gov.uk/'
    )
  })

  test('lists air pollution reports under related information', () => {
    const $ = render({ airPollutionReportsUrl: 'https://example.gov.uk/aq' })

    expect($('main h2').text()).toBe('Related information')
    const link = $('main a').filter(
      (_, el) => $(el).text() === 'Air pollution reports'
    )
    expect(link.attr('href')).toBe('https://example.gov.uk/aq')
  })
})
