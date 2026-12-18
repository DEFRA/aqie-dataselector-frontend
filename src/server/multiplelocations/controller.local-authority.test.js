import { multipleLocationsController } from '~/src/server/multiplelocations/controller.js'
import { config } from '~/src/config/config.js'
import {
  renderLocalAuthoritySearchView,
  renderSearchTypeError,
  handleLocalAuthoritySearch
} from '~/src/server/search-location/local-authority-search.js'

jest.mock('~/src/config/config.js', () => ({
  config: { get: jest.fn() }
}))
jest.mock('~/src/server/search-location/local-authority-search.js', () => ({
  ...jest.requireActual(
    '~/src/server/search-location/local-authority-search.js'
  ),
  renderSearchTypeError: jest.fn().mockResolvedValue('search-type-error'),
  renderLocalAuthoritySearchView: jest.fn().mockResolvedValue('la-view'),
  handleLocalAuthoritySearch: jest.fn().mockResolvedValue('la-redirect')
}))
jest.mock('~/src/server/common/helpers/api-client.js', () => ({
  postJson: jest.fn()
}))

describe('multipleLocationsController with the local authority journey on', () => {
  const store = {}
  const buildRequest = (payload, method = 'post') => ({
    method,
    payload,
    yar: {
      get: jest.fn((key) => store[key]),
      set: jest.fn((key, value) => {
        store[key] = value
      })
    }
  })
  const h = { state: jest.fn(), view: jest.fn(), redirect: jest.fn() }

  beforeEach(() => {
    jest.clearAllMocks()
    Object.keys(store).forEach((key) => delete store[key])
    config.get.mockImplementation(
      (key) => key === 'featureFlags.localAuthorityJourney'
    )
  })

  it('hands a local authority submission to the local authority search', async () => {
    const request = buildRequest({ searchType: 'local-authority' })

    const result = await multipleLocationsController.handler(request, h)

    expect(handleLocalAuthoritySearch).toHaveBeenCalledWith(request, h)
    expect(result).toBe('la-redirect')
  })

  it('hands a local authority chosen without its option to the local authority search', async () => {
    const request = buildRequest({
      fullSearchQuery: '',
      localAuthority: 'Leeds City Council'
    })

    await multipleLocationsController.handler(request, h)

    expect(handleLocalAuthoritySearch).toHaveBeenCalledWith(request, h)
  })

  it('asks the user to choose an option when none was chosen and nothing entered', async () => {
    const request = buildRequest({ fullSearchQuery: '', localAuthority: '' })

    const result = await multipleLocationsController.handler(request, h)

    expect(renderSearchTypeError).toHaveBeenCalledWith(request, h)
    expect(handleLocalAuthoritySearch).not.toHaveBeenCalled()
    expect(result).toBe('search-type-error')
  })

  it('does not check the option on the way back from a station page', async () => {
    store.fullSearchQuery = { value: 'Leeds' }
    const request = buildRequest(undefined, 'get')

    await multipleLocationsController.handler(request, h)

    expect(renderSearchTypeError).not.toHaveBeenCalled()
    expect(handleLocalAuthoritySearch).not.toHaveBeenCalled()
  })

  it('re-renders the local authority search page when the town or postcode is empty', async () => {
    const request = buildRequest({
      searchType: 'town-or-postcode',
      fullSearchQuery: '',
      locationMiles: '50'
    })

    const result = await multipleLocationsController.handler(request, h)

    expect(handleLocalAuthoritySearch).not.toHaveBeenCalled()
    expect(renderLocalAuthoritySearchView).toHaveBeenCalledWith(
      h,
      expect.objectContaining({
        hrefq: '/',
        searchType: 'town-or-postcode',
        error: expect.objectContaining({
          field: 'fullSearchQuery',
          href: '#search-input'
        })
      })
    )
    expect(result).toBe('la-view')
  })

  it('ignores the search type while the journey is off', async () => {
    config.get.mockReturnValue(undefined)
    const request = buildRequest({
      searchType: 'local-authority',
      fullSearchQuery: '',
      locationMiles: '50'
    })

    await multipleLocationsController.handler(request, h)

    expect(handleLocalAuthoritySearch).not.toHaveBeenCalled()
    expect(h.view).toHaveBeenCalledWith(
      'search-location/index',
      expect.anything()
    )
  })
})
