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
        searchTypes: {
          townOrPostcode: 'town-or-postcode',
          localAuthority: 'local-authority'
        },
        getAssetPath: (asset) => `/public/${asset}`,
        ...context
      })
    )

  test('shows the heading and the two options, neither selected', () => {
    const $ = render()

    expect($('legend h1').text().trim()).toBe(
      'Search by town, postcode or local authority'
    )
    expect($('#searchType-hint').text().trim()).toBe('Select one option')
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

  const errorFor = (field, text, href) => ({
    error: { field, text, href },
    fieldErrors: { [field]: { text } }
  })

  test('shows the town or postcode error against the town option', () => {
    const $ = render({
      searchType: 'town-or-postcode',
      fullSearchQuery: { value: '' },
      ...errorFor(
        'fullSearchQuery',
        'Enter a town or postcode',
        '#search-input'
      )
    })

    expect($('title').text().trim()).toMatch(/^Error- /)
    expect($('.govuk-error-summary__title').text().trim()).toBe(
      'There is a problem'
    )
    expect($('.govuk-error-summary a').attr('href')).toBe('#search-input')
    expect($('input[value="town-or-postcode"]').attr('checked')).toBeDefined()
    expect($('#search-input').hasClass('govuk-input--error')).toBe(true)
    expect($('#search-input-error').text()).toContain(
      'Enter a town or postcode'
    )
    expect($('.govuk-error-message')).toHaveLength(1)
  })

  test('shows the local authority error against the local authority option, keeping the name', () => {
    const $ = render({
      searchType: 'local-authority',
      localAuthority: 'Leed',
      ...errorFor(
        'localAuthority',
        'Select a local authority from the list',
        '#local-authority'
      )
    })
    const select = $('#local-authority')

    expect($('.govuk-error-summary a').attr('href')).toBe('#local-authority')
    expect($('input[value="local-authority"]').attr('checked')).toBeDefined()
    expect(select.hasClass('govuk-select--error')).toBe(true)
    expect(select.attr('aria-describedby')).toContain('local-authority-error')
    expect(select.attr('data-default-value')).toBe('Leed')
    expect($('#local-authority-error').text()).toContain(
      'Select a local authority from the list'
    )
  })

  test('links the unavailable error to the local authority option', () => {
    const $ = render({
      searchType: 'local-authority',
      localAuthorityNames: [],
      laqmUnavailable: true,
      ...errorFor(
        'localAuthorityUnavailable',
        params.localAuthorityUnavailable,
        '#searchType-2'
      )
    })

    expect($('title').text().trim()).toMatch(/^Error- /)
    expect($('.govuk-error-summary a').attr('href')).toBe('#searchType-2')
    expect($('#searchType-2').val()).toBe('local-authority')
    expect($('.govuk-error-message')).toHaveLength(0)
  })

  test('keeps a chosen local authority selected', () => {
    const $ = render({
      searchType: 'local-authority',
      localAuthority: 'Leeds City Council'
    })

    expect($('#local-authority option:selected').text()).toBe(
      'Leeds City Council'
    )
  })

  test('shows the option error above the radios with neither selected', () => {
    const $ = render({
      fullSearchQuery: { value: 'Leeds' },
      ...errorFor(
        'searchType',
        'Select if you want to search by town or postcode, or local authority',
        '#searchType'
      )
    })

    expect($('.govuk-error-summary a').attr('href')).toBe('#searchType')
    expect($('#searchType').attr('type')).toBe('radio')
    expect($('input[name="searchType"][checked]')).toHaveLength(0)
    expect($('.govuk-form-group--error #searchType-error').text()).toContain(
      'Select if you want to search by town or postcode, or local authority'
    )
    expect($('#search-input').val()).toBe('Leeds')
  })
})
