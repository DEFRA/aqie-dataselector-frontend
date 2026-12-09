import { english } from '~/src/server/data/en/homecontent.js'
import {
  renderLocalAuthoritySearchView,
  handleLocalAuthoritySearch
} from '~/src/server/search-location/local-authority-search.js'
import { invokeLocalAuthority } from '~/src/server/common/helpers/local-authorities.js'
import { getMapUrlIfEnabled } from '~/src/server/common/helpers/map-url.js'

jest.mock('~/src/server/common/helpers/local-authorities.js', () => ({
  ...jest.requireActual('~/src/server/common/helpers/local-authorities.js'),
  invokeLocalAuthority: jest.fn()
}))
jest.mock('~/src/server/common/helpers/map-url.js', () => ({
  getMapUrlIfEnabled: jest.fn()
}))

const laResult = {
  data: [
    { 'Local Authority Name': 'Birmingham City Council', 'LA ID': 'A/1' },
    { 'Local Authority Name': 'Leeds City Council', 'LA ID': 'B2' }
  ]
}

describe('renderLocalAuthoritySearchView', () => {
  const h = { view: jest.fn() }

  it('renders the local authority search view with the names and map link', async () => {
    invokeLocalAuthority.mockResolvedValue(laResult)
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
      errors: undefined,
      errorMessage: undefined,
      searchType: undefined,
      localAuthorityNames: ['Birmingham City Council', 'Leeds City Council'],
      laqmUnavailable: false,
      mapUrl: '/map'
    })
  })

  it('flags local authorities as unavailable when the list could not be loaded', async () => {
    invokeLocalAuthority.mockResolvedValue({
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

describe('handleLocalAuthoritySearch', () => {
  const h = { redirect: jest.fn() }
  const yar = { set: jest.fn() }
  const search = (localAuthority) =>
    handleLocalAuthoritySearch({ payload: { localAuthority }, yar }, h)

  beforeEach(() => {
    invokeLocalAuthority.mockResolvedValue(laResult)
    yar.set.mockClear()
  })

  it('redirects to the chosen local authority page', async () => {
    await search('leeds city council')

    expect(h.redirect).toHaveBeenCalledWith('/local-authority/B2')
    expect(yar.set).not.toHaveBeenCalled()
  })

  it('encodes the local authority ID in the path', async () => {
    await search('Birmingham City Council')

    expect(h.redirect).toHaveBeenCalledWith('/local-authority/A%2F1')
  })

  it('sends the user back to the search page when the name is not a local authority', async () => {
    await search('Leed')

    expect(yar.set).toHaveBeenCalledWith('searchType', 'local-authority')
    expect(h.redirect).toHaveBeenCalledWith('/search-location')
  })

  it('sends the user back to the search page when nothing was submitted', async () => {
    await handleLocalAuthoritySearch({ payload: undefined, yar }, h)

    expect(h.redirect).toHaveBeenCalledWith('/search-location')
  })
})
