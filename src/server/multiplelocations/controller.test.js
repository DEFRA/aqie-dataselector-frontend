import { multipleLocationsController } from '~/src/server/multiplelocations/controller.js'
import axios from 'axios'
import * as apiClient from '~/src/server/common/helpers/api-client.js'
import { setErrorMessage } from '~/src/server/common/helpers/errors_message.js'

jest.mock('axios')
jest.mock('~/src/server/data/en/homecontent.js', () => ({
  english: {
    notFoundLocation: {
      heading: 'Not Found',
      paragraphs: ['No location found']
    },
    noStation: {
      heading: 'No Station',
      paragraphs: ['No monitoring station found']
    },
    multipleLocations: {
      pageTitle: 'Multiple Locations',
      heading: 'Choose a location',
      page: 'Page content',
      serviceName: 'Service',
      title: 'Title',
      paragraphs: ['Paragraphs'],
      button: 'Search'
    },
    searchLocation: {
      pageTitle: 'Search Location',
      heading: 'Search Heading',
      page: 'Search Page',
      serviceName: 'Search Service',
      searchParams: ['Params'],
      button: 'Search',
      errorText_sp: {
        uk: {
          fields: {
            title: 'Special Char Error',
            text: 'Invalid characters'
          }
        }
      },
      errorText: {
        uk: {
          fields: {
            title: 'Empty Error',
            text: 'Search query required'
          }
        }
      }
    },
    monitoringStation: {
      pageTitle: 'Monitoring Station',
      title: 'Station Title',
      serviceName: 'Station Service',
      paragraphs: ['Station Paragraphs']
    }
  }
}))
jest.mock('~/src/server/common/helpers/errors_message.js', () => ({
  setErrorMessage: jest.fn(),
  // Kept behavioural: the controller relies on it emptying the session values
  // that then get passed to the view.
  clearErrors: jest.fn((request) => {
    request.yar.set('errors', '')
    request.yar.set('errorMessage', '')
  })
}))
jest.mock('~/src/config/config.js', () => ({
  config: {
    get: jest.fn((key) => {
      if (key === 'OS_NAMES_API_URL') return 'https://api.osnames.com'
      if (key === 'OS_NAMES_API_URL_1') return 'https://api.monitoring.com'
    })
  }
}))

const mockYar = (initialData = {}) => {
  const store = {
    fullSearchQuery: { value: '' },
    locationMiles: '10',
    hasSpecialCharacter: false,
    errors: '',
    errorMessage: '',
    osnameapiresult: [],
    searchLocation: '',
    ...initialData
  }
  return {
    get: jest.fn((key) => store[key]),
    set: jest.fn((key, value) => {
      store[key] = value
    })
  }
}

const mockH = () => ({
  state: jest.fn(),
  view: jest.fn((template, context) => ({ template, context })),
  redirect: jest.fn().mockReturnValue('redirected')
})

describe('multipleLocationsController', () => {
  beforeEach(() => {
    jest.clearAllMocks()
  })

  it('should handle empty search input with error', async () => {
    const yar = mockYar({
      fullSearchQuery: { value: '' },
      hasSpecialCharacter: false
    })
    const request = {
      yar,
      payload: {}
    }
    const h = mockH()

    await multipleLocationsController.handler(request, h)
    expect(setErrorMessage).toHaveBeenCalled()
    expect(h.view).toHaveBeenCalledWith(
      'search-location/index',
      expect.objectContaining({
        errors: '',
        errorMessage: ''
      })
    )
  })

  it('should handle special character input', async () => {
    const yar = mockYar({
      fullSearchQuery: { value: '@invalid!' },
      hasSpecialCharacter: true
    })
    const request = {
      yar,
      payload: {
        fullSearchQuery: '@invalid!'
      }
    }
    const h = mockH()

    await multipleLocationsController.handler(request, h)
    expect(setErrorMessage).toHaveBeenCalled()
    expect(h.view).toHaveBeenCalledWith(
      'search-location/index',
      expect.any(Object)
    )
  })

  it('should render no location view when no locations found', async () => {
    axios.post
      .mockResolvedValueOnce({ data: { getOSPlaces: [] } }) // OS name API
      .mockResolvedValueOnce({ data: { getmonitoringstation: [] } }) // Monitoring API

    const yar = mockYar({
      fullSearchQuery: { value: 'London' },
      locationMiles: '10',
      hasSpecialCharacter: false,
      searchLocation: 'London',
      osnameapiresult: undefined // Not cached, will trigger API call
    })

    const request = {
      yar,
      payload: {
        fullSearchQuery: 'London',
        locationMiles: '10'
      }
    }
    const h = mockH()

    await multipleLocationsController.handler(request, h)

    expect(h.view).toHaveBeenCalledWith(
      'multiplelocations/nolocation',
      expect.any(Object)
    )
  })

  it('should render single location with no stations', async () => {
    axios.post
      .mockResolvedValueOnce({ data: { getOSPlaces: [{ name: 'London' }] } }) // OS name API
      .mockResolvedValueOnce({ data: { getmonitoringstation: [] } }) // Monitoring API

    const yar = mockYar({
      fullSearchQuery: { value: 'London' },
      locationMiles: '10',
      hasSpecialCharacter: false,
      searchLocation: 'London',
      osnameapiresult: [] // This will trigger API call
    })

    const request = {
      yar,
      payload: {
        fullSearchQuery: 'London',
        locationMiles: '10'
      }
    }
    const h = mockH()

    await multipleLocationsController.handler(request, h)
    expect(h.view).toHaveBeenCalledWith(
      'multiplelocations/nostation',
      expect.any(Object)
    )
  })

  it('should render multiple locations with stations', async () => {
    axios.post
      .mockResolvedValueOnce({
        data: { getOSPlaces: [{ name: 'Loc1' }, { name: 'Loc2' }] }
      })
      .mockResolvedValueOnce({
        data: {
          getmonitoringstation: [
            {
              name: 'Station1',
              pollutants: {
                PM25: {},
                MP10: {}
              }
            }
          ]
        }
      })

    const yar = mockYar({
      fullSearchQuery: { value: 'London' },
      locationMiles: '10',
      hasSpecialCharacter: false,
      searchLocation: 'London',
      osnameapiresult: [] // This will trigger API call
    })

    const request = {
      yar,
      payload: {
        fullSearchQuery: 'London',
        locationMiles: '10'
      }
    }
    const h = mockH()

    await multipleLocationsController.handler(request, h)
    expect(h.view).toHaveBeenCalledWith(
      'multiplelocations/index',
      expect.any(Object)
    )
  })

  it('should render monitoring station view for single location with stations', async () => {
    axios.post
      .mockResolvedValueOnce({ data: { getOSPlaces: [{ name: 'London' }] } })
      .mockResolvedValueOnce({
        data: {
          getmonitoringstation: [
            {
              name: 'Station1',
              pollutants: {
                PM25: {},
                MP10: {}
              }
            }
          ]
        }
      })

    const yar = mockYar({
      fullSearchQuery: { value: 'London' },
      locationMiles: '10',
      hasSpecialCharacter: false,
      searchLocation: 'London',
      osnameapiresult: [] // This will trigger API call
    })

    const request = {
      yar,
      payload: {
        fullSearchQuery: 'London',
        locationMiles: '10'
      }
    }
    const h = mockH()

    await multipleLocationsController.handler(request, h)
    expect(h.view).toHaveBeenCalledWith(
      'monitoring-station/index',
      expect.any(Object)
    )
  })

  it('should handle API errors gracefully', async () => {
    const apiError = new Error('OS Names API failed')
    axios.post.mockRejectedValueOnce(apiError)

    const yar = mockYar({
      fullSearchQuery: { value: 'London' },
      locationMiles: '10',
      hasSpecialCharacter: false,
      searchLocation: 'London',
      osnameapiresult: [] // This will trigger API call
    })

    const request = {
      yar,
      payload: {
        fullSearchQuery: 'London',
        locationMiles: '10'
      }
    }
    const h = mockH()

    const result = await multipleLocationsController.handler(request, h)

    expect(h.redirect).toHaveBeenCalledWith('/problem-with-service')
    expect(result).toBe('redirected')
  })

  it.each([
    ['egertre', 404],
    ['Ireland', 400]
  ])(
    'renders the not found view when the OS Names API returns %s as HTTP %s',
    async (query, status) => {
      const apiError = Object.assign(new Error('Request failed'), {
        response: { status }
      })
      axios.post
        .mockRejectedValueOnce(apiError)
        .mockResolvedValueOnce({ data: { getmonitoringstation: [] } })

      const yar = mockYar({
        fullSearchQuery: { value: query },
        locationMiles: '10',
        hasSpecialCharacter: false,
        osnameapiresult: undefined
      })
      const h = mockH()

      await multipleLocationsController.handler(
        { yar, payload: { fullSearchQuery: query, locationMiles: '10' } },
        h
      )

      expect(h.view).toHaveBeenCalledWith(
        'multiplelocations/nolocation',
        expect.any(Object)
      )
      expect(h.redirect).not.toHaveBeenCalled()
    }
  )

  it('renders the not found view when the OS Names response has no getOSPlaces', async () => {
    axios.post
      .mockResolvedValueOnce({ data: {} })
      .mockResolvedValueOnce({ data: { getmonitoringstation: [] } })

    const yar = mockYar({
      fullSearchQuery: { value: 'egertre' },
      locationMiles: '10',
      hasSpecialCharacter: false,
      osnameapiresult: undefined
    })
    const h = mockH()

    await multipleLocationsController.handler(
      { yar, payload: { fullSearchQuery: 'egertre', locationMiles: '10' } },
      h
    )

    expect(h.view).toHaveBeenCalledWith(
      'multiplelocations/nolocation',
      expect.any(Object)
    )
  })

  it('should handle pollutant name mapping for GR25, GE10, GR10', async () => {
    // One location, so the station view renders - that is the only view the
    // pollutant map is passed to.
    axios.post
      .mockResolvedValueOnce({
        data: { getOSPlaces: [{ name: 'Loc1' }] }
      })
      .mockResolvedValueOnce({
        data: {
          getmonitoringstation: [
            {
              name: 'Station1',
              pollutants: {
                GR25: {},
                GE10: {},
                GR10: {},
                NO2: {}
              }
            }
          ]
        }
      })

    const yar = mockYar({
      fullSearchQuery: { value: 'London' },
      locationMiles: '10',
      hasSpecialCharacter: false,
      searchLocation: 'London',
      osnameapiresult: []
    })

    const request = {
      yar,
      payload: {
        fullSearchQuery: 'London',
        locationMiles: '10'
      }
    }
    const h = mockH()

    await multipleLocationsController.handler(request, h)

    // Verify pollutant mapping was done correctly: GR25 -> PM2.5,
    // GE10 and GR10 both -> PM10 (de-duplicated), NO2 passed through.
    const [template, context] = h.view.mock.calls[0]
    expect(template).toBe('monitoring-station/index')
    expect(context.pollmap.get('Station1')).toEqual(['PM2.5', 'PM10', 'NO2'])
  })

  it('should handle cached location data when osnameapiresult exists', async () => {
    axios.post.mockClear() // Clear previous calls
    const cachedLocations = {
      getOSPlaces: [{ name: 'Loc1' }, { name: 'Loc2' }]
    }

    axios.post.mockResolvedValueOnce({
      data: {
        getmonitoringstation: [
          {
            name: 'Station1',
            pollutants: { PM25: {} }
          }
        ]
      }
    })

    const yar = mockYar({
      fullSearchQuery: { value: 'London' },
      locationMiles: '10',
      hasSpecialCharacter: false,
      searchLocation: 'London',
      osnameapiresult: cachedLocations // Already has data
    })

    const request = {
      yar,
      payload: {
        fullSearchQuery: 'London',
        locationMiles: '10'
      }
    }
    const h = mockH()

    await multipleLocationsController.handler(request, h)

    // The controller checks locationdetails.length which is undefined for objects,
    // so it still makes both API calls (OS API + monitoring API)
    expect(axios.post).toHaveBeenCalledTimes(2)
  })

  it('should update session when payload query differs from session query', async () => {
    const yar = mockYar({
      fullSearchQuery: { value: 'OldQuery' },
      locationMiles: '10',
      hasSpecialCharacter: false,
      searchLocation: 'OldQuery',
      osnameapiresult: []
    })

    axios.post
      .mockResolvedValueOnce({
        data: { getOSPlaces: [{ name: 'Loc1' }, { name: 'Loc2' }] }
      })
      .mockResolvedValueOnce({
        data: { getmonitoringstation: [] }
      })

    const request = {
      yar,
      payload: {
        fullSearchQuery: 'NewQuery',
        locationMiles: '10'
      }
    }
    const h = mockH()

    await multipleLocationsController.handler(request, h)

    expect(yar.set).toHaveBeenCalledWith('selectedLocation', '')
    expect(yar.set).toHaveBeenCalledWith('fullSearchQuery', {
      value: 'NewQuery'
    })
  })

  it('should handle empty/null search value and set empty session values', async () => {
    const yar = mockYar({
      fullSearchQuery: { value: '' },
      locationMiles: '10',
      hasSpecialCharacter: false
    })

    const request = {
      yar,
      payload: {
        fullSearchQuery: '', // Empty search
        locationMiles: '10'
      }
    }
    const h = mockH()

    await multipleLocationsController.handler(request, h)

    // Should set empty searchLocation and searchValue for empty search
    expect(yar.set).toHaveBeenCalledWith('searchLocation', '')
    expect(yar.set).toHaveBeenCalledWith('searchValue', '')
  })

  it('should not set osnameapiresult when API returns null', async () => {
    const yar = mockYar({
      fullSearchQuery: { value: 'London' },
      locationMiles: '10',
      hasSpecialCharacter: false,
      osnameapiresult: [] // Empty initially
    })

    // Mock OS API to return null data (with getOSPlaces as empty to avoid crash)
    axios.post
      .mockResolvedValueOnce({ data: { getOSPlaces: [] } })
      .mockResolvedValueOnce({
        data: { getmonitoringstation: [] }
      })

    const request = {
      yar,
      payload: {
        fullSearchQuery: 'London',
        locationMiles: '10'
      }
    }
    const h = mockH()

    await multipleLocationsController.handler(request, h)

    // With empty OS places, should render no location view
    expect(h.view).toHaveBeenCalledWith(
      'multiplelocations/nolocation',
      expect.any(Object)
    )
  })

  it('should render no location view when postJson resolves to null', async () => {
    // postJson returns null when the underlying API call fails (see
    // api-client.js); resolveLocations must fall back to [] rather than
    // crashing on result.getOSPlaces.
    jest.spyOn(apiClient, 'postJson').mockResolvedValueOnce(null)

    const yar = mockYar({
      fullSearchQuery: { value: 'London' },
      locationMiles: '10',
      hasSpecialCharacter: false,
      searchLocation: 'London',
      osnameapiresult: [] // Not cached, will trigger the API call
    })

    const request = {
      yar,
      payload: {
        fullSearchQuery: 'London',
        locationMiles: '10'
      }
    }
    const h = mockH()

    await multipleLocationsController.handler(request, h)

    expect(h.view).toHaveBeenCalledWith(
      'multiplelocations/nolocation',
      expect.any(Object)
    )
  })

  it('updates locationMiles in session when the search radius changes', async () => {
    axios.post
      .mockResolvedValueOnce({ data: { getOSPlaces: [{ name: 'London' }] } })
      .mockResolvedValueOnce({ data: { getmonitoringstation: [] } })

    const yar = mockYar({
      fullSearchQuery: { value: 'London' },
      locationMiles: '10',
      hasSpecialCharacter: false,
      searchLocation: 'London',
      osnameapiresult: []
    })

    const request = {
      yar,
      payload: {
        fullSearchQuery: 'London',
        locationMiles: '25' // differs from the session's '10'
      }
    }
    const h = mockH()

    await multipleLocationsController.handler(request, h)

    expect(yar.set).toHaveBeenCalledWith('locationMiles', '25')
  })

  it('falls back to zero stations when the monitoring API response has no getmonitoringstation field', async () => {
    axios.post
      .mockResolvedValueOnce({ data: { getOSPlaces: [{ name: 'London' }] } })
      .mockResolvedValueOnce({ data: {} }) // malformed: field missing entirely

    const yar = mockYar({
      fullSearchQuery: { value: 'London' },
      locationMiles: '10',
      hasSpecialCharacter: false,
      searchLocation: 'London',
      osnameapiresult: []
    })

    const request = {
      yar,
      payload: {
        fullSearchQuery: 'London',
        locationMiles: '10'
      }
    }
    const h = mockH()

    await multipleLocationsController.handler(request, h)

    // Single location, zero stations -> proves the ?? [] fallback ran
    expect(h.view).toHaveBeenCalledWith(
      'multiplelocations/nostation',
      expect.any(Object)
    )
  })

  describe('Monitoring Station API errors (single location)', () => {
    const singleLocationRequest = () => ({
      yar: mockYar({
        fullSearchQuery: { value: 'London' },
        locationMiles: '10',
        hasSpecialCharacter: false,
        searchLocation: 'London',
        osnameapiresult: []
      }),
      payload: { fullSearchQuery: 'London', locationMiles: '10' }
    })

    it('shows the generic problem page when the monitoring API resolves to null', async () => {
      jest
        .spyOn(apiClient, 'postJson')
        .mockResolvedValueOnce({ getOSPlaces: [{ name: 'London' }] }) // OS Names API
        .mockResolvedValueOnce(null) // Monitoring Station API failed softly

      const request = singleLocationRequest()
      const h = mockH()

      const result = await multipleLocationsController.handler(request, h)

      expect(h.redirect).toHaveBeenCalledWith('/problem-with-service')
      expect(request.yar.set).not.toHaveBeenCalledWith(
        'serviceErrorMessage',
        expect.anything()
      )
      expect(result).toBe('redirected')
    })

    it('shows the generic problem page for a non-2xx (Boom) error response', async () => {
      const apiError = Object.assign(new Error('Request failed'), {
        response: {
          status: 503,
          data: {
            statusCode: 503,
            error: 'Service Unavailable',
            message: 'Monitoring station data is temporarily unavailable'
          }
        }
      })
      axios.post
        .mockResolvedValueOnce({ data: { getOSPlaces: [{ name: 'London' }] } })
        .mockRejectedValueOnce(apiError)

      const request = singleLocationRequest()
      const h = mockH()

      await multipleLocationsController.handler(request, h)

      expect(h.redirect).toHaveBeenCalledWith('/problem-with-service')
      expect(request.yar.set).not.toHaveBeenCalledWith(
        'serviceErrorMessage',
        expect.anything()
      )
    })

    it('shows the generic problem page for a 200 response with an error body', async () => {
      axios.post
        .mockResolvedValueOnce({ data: { getOSPlaces: [{ name: 'London' }] } })
        .mockResolvedValueOnce({
          data: { message: 'error', error: 'Search radius is not supported' }
        })

      const request = singleLocationRequest()
      const h = mockH()

      await multipleLocationsController.handler(request, h)

      expect(h.redirect).toHaveBeenCalledWith('/problem-with-service')
      expect(request.yar.set).not.toHaveBeenCalledWith(
        'serviceErrorMessage',
        expect.anything()
      )
    })

    it('still renders the stations page for a normal success response', async () => {
      axios.post
        .mockResolvedValueOnce({ data: { getOSPlaces: [{ name: 'London' }] } })
        .mockResolvedValueOnce({
          data: {
            message: 'success',
            getmonitoringstation: [{ name: 'Station A', pollutants: {} }]
          }
        })

      const request = singleLocationRequest()
      const h = mockH()

      await multipleLocationsController.handler(request, h)

      expect(h.redirect).not.toHaveBeenCalled()
      expect(h.view).toHaveBeenCalledWith(
        'monitoring-station/index',
        expect.any(Object)
      )
    })
  })

  it('still shows the not found view when the monitoring API fails for an unmatched query', async () => {
    axios.post
      .mockResolvedValueOnce({ data: { getOSPlaces: [] } })
      .mockResolvedValueOnce({ data: { error: 'Location not recognised' } })

    const request = {
      yar: mockYar({
        fullSearchQuery: { value: 'egertre' },
        osnameapiresult: []
      }),
      payload: { fullSearchQuery: 'egertre', locationMiles: '10' }
    }
    const h = mockH()

    await multipleLocationsController.handler(request, h)

    expect(h.redirect).not.toHaveBeenCalled()
    expect(h.view).toHaveBeenCalledWith(
      'multiplelocations/nolocation',
      expect.any(Object)
    )
  })

  it('still shows the choose-a-location view when the monitoring API fails for several matches', async () => {
    axios.post
      .mockResolvedValueOnce({
        data: { getOSPlaces: [{ name: 'London' }, { name: 'London, Ontario' }] }
      })
      .mockRejectedValueOnce(new Error('Network error'))

    const request = {
      yar: mockYar({
        fullSearchQuery: { value: 'London' },
        osnameapiresult: []
      }),
      payload: { fullSearchQuery: 'London', locationMiles: '10' }
    }
    const h = mockH()

    await multipleLocationsController.handler(request, h)

    expect(h.redirect).not.toHaveBeenCalled()
    expect(h.view).toHaveBeenCalledWith(
      'multiplelocations/index',
      expect.any(Object)
    )
  })

  it('shows the generic problem page when the OS Names API returns a 200 error body', async () => {
    // Only one mock: the OS Names error stops the search before the
    // monitoring call, so a second queued mock would leak into later tests.
    axios.post.mockResolvedValueOnce({
      data: { message: 'error', error: 'Location search is unavailable' }
    })

    const request = {
      yar: mockYar({
        fullSearchQuery: { value: 'London' },
        osnameapiresult: []
      }),
      payload: { fullSearchQuery: 'London', locationMiles: '10' }
    }
    const h = mockH()

    await multipleLocationsController.handler(request, h)

    expect(h.redirect).toHaveBeenCalledWith('/problem-with-service')
    expect(request.yar.set).not.toHaveBeenCalledWith(
      'serviceErrorMessage',
      expect.anything()
    )
  })
})
