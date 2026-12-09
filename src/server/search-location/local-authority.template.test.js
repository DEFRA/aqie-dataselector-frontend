import path from 'node:path'
import nunjucks from 'nunjucks'
import { load } from 'cheerio'

import * as globals from '~/src/config/nunjucks/globals/globals.js'
import { english } from '~/src/server/data/en/homecontent.js'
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

describe('search location template with the local authority journey on', () => {
  const params = english.searchLocation.localAuthorityParams
  const render = (context = {}) =>
    load(
      environment.render('search-location/local-authority.njk', {
        params,
        button: 'Continue',
        localAuthorityNames: ['Birmingham City Council', 'Leeds City Council'],
        getAssetPath: (asset) => `/public/${asset}`,
        ...context
      })
    )

  test('shows the heading and the two options, neither selected', () => {
    const $ = render()

    expect($('h1').text()).toBe('Search by town, postcode or local authority')
    expect($('legend').text().trim()).toBe('Select one option')
    expect(
      $('input[name="searchType"]')
        .map((_, el) => $(el).val())
        .get()
    ).toEqual(['town-or-postcode', 'local-authority'])
    expect($('input[name="searchType"][checked]')).toHaveLength(0)
  })

  test('puts the Northern Ireland hint under the town or postcode option', () => {
    const $ = render()
    const hint = $('#searchType-item-hint, .govuk-radios__hint').first()

    expect(hint.text().trim()).toBe(
      'For locations in Northern Ireland, you can only search by postcode.'
    )
  })

  test('posts a fixed 50 mile radius and no search area options', () => {
    const $ = render()

    const form = $('form[action="/multiplelocations"]')

    expect(form).toHaveLength(1)
    expect(form.attr('method')).toBe('post')
    expect($('input[type="hidden"][name="locationMiles"]').val()).toBe('50')
    expect($('input[type="radio"][name="locationMiles"]')).toHaveLength(0)
    expect($('body').text()).not.toContain('Approximate search area')
  })

  test('has a town input and a local authority select to enhance', () => {
    const $ = render()
    const select = $('select[name="localAuthority"]')

    expect($('input[name="fullSearchQuery"]')).toHaveLength(1)
    expect(select.attr('data-module')).toBe('local-authority-autocomplete')
    expect(
      select
        .find('option')
        .map((_, el) => $(el).text())
        .get()
    ).toEqual([
      'Select a local authority',
      'Birmingham City Council',
      'Leeds City Council'
    ])
  })

  test('shows a message instead of the select when local authorities are unavailable', () => {
    const $ = render({ localAuthorityNames: [], laqmUnavailable: true })

    expect($('select[name="localAuthority"]')).toHaveLength(0)
    expect($('.govuk-warning-text').text()).toContain(
      params.localAuthorityUnavailable
    )
  })

  test('links to the local authority finder, and to the map only when there is a map URL', () => {
    const withoutMap = render()
    const withMap = render({ mapUrl: '/map' })

    expect(
      withoutMap('a[href="https://www.gov.uk/find-local-council"]').text()
    ).toBe('Find your local authority (local council)')
    expect(withoutMap('a[href="/map"]')).toHaveLength(0)
    expect(withMap('a[href="/map"]').text()).toBe('Skip to map')
  })

  test('selects only the local authority option when a local authority search was sent back', () => {
    const $ = render({
      searchType: 'local-authority',
      fullSearchQuery: { value: 'Leeds' }
    })

    expect($('input[value="local-authority"]').attr('checked')).toBeDefined()
    expect($('input[value="town-or-postcode"]').attr('checked')).toBeUndefined()
  })

  test('selects the town option and shows the error when the search was rejected', () => {
    const $ = render({
      fullSearchQuery: { value: '' },
      errors: { list: [{}] },
      errorMessage: { message: { text: 'Enter a town or postcode' } }
    })

    expect($('input[value="town-or-postcode"]').attr('checked')).toBeDefined()
    expect($('.govuk-error-summary a').attr('href')).toBe('#search-input')
    expect($('.govuk-error-message').text()).toContain(
      'Enter a town or postcode'
    )
  })
})
