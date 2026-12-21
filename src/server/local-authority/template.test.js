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
      airPollutionReportsUrl:
        '/local-authority/birmingham/air-pollution-reports',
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
      'Go to the website for this local authority to find out what it’s doing to reduce air pollution.'
    )
    expect(sentence.find('a').attr('href')).toBe(
      'https://www.birmingham.gov.uk/'
    )
  })

  test('lists air pollution reports under related information', () => {
    const $ = render({ airPollutionReportsUrl: '/reports-page' })

    expect($('main h2').text()).toBe('Related information')
    const link = $('main a').filter(
      (_, el) => $(el).text() === 'Air pollution reports'
    )
    expect(link.attr('href')).toBe('/reports-page')
  })
})

describe('air pollution reports page template', () => {
  const council = {
    ...localAuthority,
    annualReportUrl: 'https://example.gov.uk/asr',
    aqapUrl: 'https://example.gov.uk/aqap'
  }
  const renderReports = (context = {}) =>
    load(
      environment.render('local-authority/reports.njk', {
        pageTitle: english.localAuthority.reports.pageTitle,
        localAuthority: council,
        content: english.localAuthority.reports,
        displayBacklink: true,
        backLinkText: 'Back to Birmingham City Council',
        hrefq: '/local-authority/birmingham',
        getAssetPath: (asset) => `/public/${asset}`,
        ...context
      })
    )

  test('is headed Air pollution reports, with the council in the introduction', () => {
    const $ = renderReports()

    expect($('h1').text()).toBe('Air pollution reports')
    expect($('main p').first().text().trim()).toBe(
      'Reports from Birmingham City Council about local air quality and the actions it is taking to improve it.'
    )
  })

  test('Back returns to the council page and names it', () => {
    const $ = renderReports()
    const back = $('.govuk-back-link')

    expect(back.text().trim()).toBe('Back to Birmingham City Council')
    expect(back.attr('href')).toBe('/local-authority/birmingham')
  })

  test('links to the annual report and the AQAP', () => {
    const $ = renderReports()
    const links = $('main ul a')
      .map((_, el) => [[$(el).text(), $(el).attr('href')]])
      .get()

    expect(links).toEqual([
      ['Annual report', 'https://example.gov.uk/asr'],
      ['Air Quality Action Plan (AQAP)', 'https://example.gov.uk/aqap']
    ])
  })

  test('leaves out a link LAQM has no address for', () => {
    const $ = renderReports({ localAuthority: { ...council, aqapUrl: null } })

    expect(
      $('main ul a')
        .map((_, el) => $(el).text())
        .get()
    ).toEqual(['Annual report'])
  })

  test('points to the council website when there are no report links', () => {
    const $ = renderReports({
      localAuthority: { ...council, annualReportUrl: null, aqapUrl: null }
    })

    expect($('main ul')).toHaveLength(0)
    expect($('main p a').attr('href')).toBe('https://www.birmingham.gov.uk/')
  })

  test('a page without backLinkText keeps the standard Back link', () => {
    const $ = load(
      environment.render('local-authority/index.njk', {
        localAuthority,
        content: english.localAuthority,
        displayBacklink: true,
        hrefq: '/search-location',
        getAssetPath: (asset) => `/public/${asset}`
      })
    )

    expect($('.govuk-back-link').text().trim()).toBe('Back')
  })
})
