import { english } from '~/src/server/data/en/homecontent.js'
import {
  renderLocalAuthoritySearchView,
  renderSearchTypeError,
  resolveSearchType,
  handleLocalAuthoritySearch
} from '~/src/server/search-location/local-authority-search.js'
import { getLocalAuthorities } from '~/src/server/common/helpers/laqm-api-client.js'
import { getMapUrlIfEnabled } from '~/src/server/common/helpers/map-url.js'

jest.mock('~/src/server/common/helpers/laqm-api-client.js', () => ({
  getLocalAuthorities: jest.fn()
}))
jest.mock('~/src/server/common/helpers/map-url.js', () => ({
  getMapUrlIfEnabled: jest.fn()
}))

const laResult = {
  data: [
    {
      'Local Authority Name': 'Birmingham City Council',
      'LA ID': 18,
      'LA ONS ID': 'E08000025'
    },
    {
      'Local Authority Name': 'Leeds City Council',
      'LA ID': 91,
      'LA ONS ID': 'E08000035'
    },
    {
      'Local Authority Name': 'Not In Our Data Council',
      'LA ID': 999,
      'LA ONS ID': 'E99999999'
    }
  ]
}

describe('renderLocalAuthoritySearchView', () => {
  const h = { view: jest.fn() }

  it('renders the local authority search view with the names and map link', async () => {
    getLocalAuthorities.mockResolvedValue(laResult)
    getMapUrlIfEnabled.mockReturnValue('/map')

    await renderLocalAuthoritySearchView(h, {
      fullSearchQuery: { value: 'Leeds' },
      hrefq: '/hubpage'
    })

    expect(h.view).toHaveBeenCalledWith('search-location/local-authority', {
      pageTitle: english.searchLocation.localAuthorityParams.heading,
      heading: english.searchLocation.heading,
      page: english.searchLocation.page,
      serviceName: english.searchLocation.serviceName,
      params: english.searchLocation.localAuthorityParams,
      button: english.searchLocation.button,
      displayBacklink: true,
      fullSearchQuery: { value: 'Leeds' },
      hrefq: '/hubpage',
      searchType: undefined,
      searchTypes: {
        townOrPostcode: 'town-or-postcode',
        localAuthority: 'local-authority'
      },
      localAuthority: undefined,
      error: undefined,
      fieldErrors: {},
      localAuthorityNames: [
        'Birmingham City Council',
        'Leeds City Council',
        'Not In Our Data Council'
      ],
      laqmUnavailable: false,
      mapUrl: '/map'
    })
  })

  it('flags local authorities as unavailable when the list could not be loaded', async () => {
    getLocalAuthorities.mockResolvedValue({
      data: [],
      _meta: { unavailable: true, reason: 'timeout' }
    })

    await renderLocalAuthoritySearchView(h, { hrefq: '/' })

    expect(h.view).toHaveBeenCalledWith(
      'search-location/local-authority',
      expect.objectContaining({
        localAuthorityNames: [],
        laqmUnavailable: true
      })
    )
  })
})

describe('resolveSearchType', () => {
  it.each([
    ['the chosen option', { searchType: 'local-authority' }, 'local-authority'],
    [
      'the local authority option when only a local authority was chosen',
      { fullSearchQuery: '', localAuthority: 'Leeds City Council' },
      'local-authority'
    ],
    [
      'the town option when only a town was entered',
      { fullSearchQuery: 'Leeds', localAuthority: '' },
      'town-or-postcode'
    ],
    [
      'nothing when neither was filled in',
      { fullSearchQuery: ' ', localAuthority: '' },
      null
    ],
    [
      'nothing when both were filled in',
      { fullSearchQuery: 'Leeds', localAuthority: 'Leeds City Council' },
      null
    ],
    ['nothing for an unknown option', { searchType: 'other' }, null],
    ['nothing without a payload', undefined, null]
  ])('returns %s', (_, payload, expected) => {
    expect(resolveSearchType(payload)).toBe(expected)
  })
})

describe('renderSearchTypeError', () => {
  it('asks the user to choose an option, keeping what they entered', async () => {
    getLocalAuthorities.mockResolvedValue(laResult)
    const h = { view: jest.fn() }

    await renderSearchTypeError(
      {
        payload: {
          fullSearchQuery: 'Leeds',
          localAuthority: 'Leeds City Council'
        }
      },
      h
    )

    expect(h.view).toHaveBeenCalledWith(
      'search-location/local-authority',
      expect.objectContaining({
        fullSearchQuery: { value: 'Leeds' },
        localAuthority: 'Leeds City Council',
        searchType: undefined,
        error: {
          field: 'searchType',
          text: 'Select if you want to search by town or postcode, or local authority',
          href: '#searchType'
        }
      })
    )
  })
})

describe('handleLocalAuthoritySearch', () => {
  const h = { redirect: jest.fn(), view: jest.fn() }
  const yar = { set: jest.fn() }
  const search = (localAuthority) =>
    handleLocalAuthoritySearch({ payload: { localAuthority }, yar }, h)
  const expectError = (localAuthority, text) =>
    expect(h.view).toHaveBeenCalledWith(
      'search-location/local-authority',
      expect.objectContaining({
        searchType: 'local-authority',
        localAuthority,
        error: { field: 'localAuthority', text, href: '#local-authority' }
      })
    )

  beforeEach(() => {
    getLocalAuthorities.mockResolvedValue(laResult)
  })

  it('redirects to the chosen local authority page', async () => {
    await search('leeds city council')

    expect(h.redirect).toHaveBeenCalledWith('/local-authority/leeds')
    expect(yar.set).not.toHaveBeenCalled()
  })

  it('sends the user back to the search page when we hold no page for the council', async () => {
    await search('Not In Our Data Council')

    expect(yar.set).toHaveBeenCalledWith('searchType', 'local-authority')
    expect(h.redirect).toHaveBeenCalledWith('/search-location')
  })

  it('asks the user to choose from the list when the name is not a local authority', async () => {
    await search('Leed')

    expectError('Leed', 'Select a local authority from the list')
    expect(h.redirect).not.toHaveBeenCalled()
  })

  it('asks the user to enter a local authority when nothing was submitted', async () => {
    await handleLocalAuthoritySearch({ payload: undefined, yar }, h)

    expectError(undefined, 'Enter a local authority')
    expect(h.redirect).not.toHaveBeenCalled()
  })

  it('loads the local authorities once when showing an error', async () => {
    await search('Leed')

    expect(getLocalAuthorities).toHaveBeenCalledTimes(1)
  })

  it('shows an error linked to the local authority option when local authorities are unavailable', async () => {
    getLocalAuthorities.mockResolvedValue({
      data: [],
      _meta: { unavailable: true }
    })

    await search('')

    expect(h.view).toHaveBeenCalledWith(
      'search-location/local-authority',
      expect.objectContaining({
        searchType: 'local-authority',
        laqmUnavailable: true,
        error: {
          field: 'localAuthorityUnavailable',
          text: english.searchLocation.localAuthorityParams
            .localAuthorityUnavailable,
          href: '#searchType-2'
        },
        fieldErrors: {
          localAuthorityUnavailable: {
            text: english.searchLocation.localAuthorityParams
              .localAuthorityUnavailable
          }
        }
      })
    )
  })
})
