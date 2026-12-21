import { searchLocationController } from '~/src/server/search-location/controller.js'
import { config } from '~/src/config/config.js'
import { renderLocalAuthoritySearchView } from '~/src/server/search-location/local-authority-search.js'

jest.mock('~/src/config/config.js', () => ({
  config: { get: jest.fn() }
}))
jest.mock('~/src/server/search-location/local-authority-search.js', () => ({
  ...jest.requireActual(
    '~/src/server/search-location/local-authority-search.js'
  ),
  renderLocalAuthoritySearchView: jest.fn().mockResolvedValue('la-view')
}))

describe('searchLocationController with the local authority journey on', () => {
  const request = {
    url: { pathname: '/search-location' },
    yar: {
      get: jest.fn(
        (key) =>
          ({
            fullSearchQuery: { value: 'Leeds' },
            searchType: 'local-authority'
          })[key]
      ),
      set: jest.fn()
    }
  }
  const h = { view: jest.fn() }

  it('renders the local authority search view instead of the town search view', async () => {
    config.get.mockImplementation(
      (key) => key === 'featureFlags.localAuthorityJourney'
    )

    const result = await searchLocationController.handler(request, h)

    expect(renderLocalAuthoritySearchView).toHaveBeenCalledWith(h, {
      fullSearchQuery: { value: 'Leeds' },
      hrefq: '/hubpage',
      searchType: 'local-authority'
    })
    expect(request.yar.set).toHaveBeenCalledWith('searchType', '')
    expect(h.view).not.toHaveBeenCalled()
    expect(result).toBe('la-view')
  })
})
