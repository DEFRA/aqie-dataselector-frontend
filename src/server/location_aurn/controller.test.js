jest.mock('~/src/config/config.js', () => ({
  config: { get: jest.fn() }
}))

jest.mock('~/src/server/data/en/content_aurn.js', () => ({
  englishNew: {
    custom: {
      pageTitle: 'Add location(s)',
      heading: 'Test Heading',
      texts: ['Test text 1', 'Test text 2']
    }
  }
}))

jest.mock('~/src/server/common/helpers/catch-proxy-fetch-error.js', () => ({
  catchProxyFetchError: jest.fn(() =>
    Promise.resolve([
      200,
      {
        data: [
          { 'Local Authority Name': 'City of London', 'LA ID': '1' },
          { 'Local Authority Name': 'Westminster', 'LA ID': '2' },
          { 'Local Authority Name': 'Tower Hamlets', 'LA ID': '3' }
        ]
      }
    ])
  )
}))

jest.mock('axios', () => ({
  get: jest.fn(() => Promise.resolve({ data: [] }))
}))

jest.mock('@hapi/wreck', () => ({
  get: jest.fn(() => Promise.resolve({ payload: [] }))
}))

// Constants matching controller.js
const SESSION_LOCATION = 'Location'
const SESSION_SELECTED_LOCATION = 'selectedLocation'
const SESSION_SELECTED_LOCATIONS = 'selectedLocations'
const SESSION_SELECTED_COUNTRIES = 'selectedCountries'
const SESSION_SELECTED_LOCATION_LOWER = 'selectedlocation'
const SESSION_SELECTED_LA_IDS = 'selectedLAIDs'
const FIELD_LOCAL_AUTHORITY = 'local-authority'
const ANCHOR_MY_AUTOCOMPLETE = '#my-autocomplete'

describe('locationaurnController', () => {
  let locationaurnController
  let locationaurnChangeController
  let mockRequest
  let mockH
  let mockConfigGet
  let catchProxyFetchError

  beforeEach(() => {
    jest.clearAllMocks()

    // Reset module state so module-level cache in controller doesn't leak between tests
    jest.resetModules()

    mockRequest = {
      method: 'get',
      yar: { set: jest.fn(), get: jest.fn().mockReturnValue(null) },
      params: {},
      payload: {},
      query: {},
      path: '/location_aurn',
      headers: {}
    }
    mockH = {
      view: jest.fn().mockReturnValue('location-aurn-view-response'),
      redirect: jest.fn().mockReturnValue('redirect-response')
    }
  })

  async function loadController() {
    ;({ locationaurnController, locationaurnChangeController } = await import(
      './controller.js'
    ))
    ;({
      config: { get: mockConfigGet }
    } = await import('~/src/config/config.js'))
    ;({ catchProxyFetchError } = await import(
      '~/src/server/common/helpers/catch-proxy-fetch-error.js'
    ))

    mockConfigGet.mockImplementation((key) => {
      switch (key) {
        case 'laqmApi':
          return {
            baseUrl: 'https://laqm.example',
            apiKey: 'test-api-key',
            partnerId: 'test-partner-id',
            timeoutMs: 15000
          }
        default:
          return undefined
      }
    })
  }

  describe('GET requests', () => {
    it('renders with API data and preserves session prepopulation', async () => {
      await loadController()
      const result = await locationaurnController.handler(mockRequest, mockH)

      expect(mockRequest.yar.set).toHaveBeenCalledWith('searchQuery', null)
      expect(mockRequest.yar.set).toHaveBeenCalledWith('fullSearchQuery', null)
      expect(mockRequest.yar.set).toHaveBeenCalledWith('osnameapiresult', '')
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          pageTitle: 'Add location(s)',
          heading: 'Test Heading',
          texts: ['Test text 1', 'Test text 2'],
          displayBacklink: true,
          hrefq: '/customdataset',
          laResult: {
            data: [
              { 'Local Authority Name': 'City of London', 'LA ID': '1' },
              { 'Local Authority Name': 'Westminster', 'LA ID': '2' },
              { 'Local Authority Name': 'Tower Hamlets', 'LA ID': '3' }
            ]
          },
          localAuthorityNames: [
            'City of London',
            'Westminster',
            'Tower Hamlets'
          ],
          regionList: [],
          zonesUnavailable: true,
          laqmUnavailable: false,
          laqmUnavailableReason: undefined,
          formData: {}
        })
      )
      expect(result).toBe('location-aurn-view-response')
    })

    it('handles API error via catchProxyFetchError and returns empty data', async () => {
      await loadController()
      catchProxyFetchError.mockResolvedValueOnce([500, null])
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          laResult: expect.objectContaining({
            data: [],
            _meta: { unavailable: true, reason: 'non-200' }
          }),
          localAuthorityNames: [],
          laqmUnavailable: true,
          laqmUnavailableReason: 'non-200',
          formData: {}
        })
      )
    })

    it('handles malformed response structure', async () => {
      await loadController()
      catchProxyFetchError.mockResolvedValueOnce([200, 'not-an-object'])
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          laResult: expect.objectContaining({
            data: [],
            _meta: { unavailable: true, reason: 'bad-payload' }
          }),
          localAuthorityNames: [],
          laqmUnavailable: true,
          laqmUnavailableReason: 'bad-payload',
          formData: {}
        })
      )
    })

    it('pre-populates countries from session', async () => {
      await loadController()
      mockRequest.yar.get.mockImplementation((key) => {
        switch (key) {
          case SESSION_LOCATION:
            return 'Country'
          case SESSION_SELECTED_COUNTRIES:
            return ['England', 'Wales']
          case SESSION_SELECTED_LOCATION_LOWER:
            return ['England', 'Wales']
          default:
            return null
        }
      })
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          formData: { location: 'countries', country: ['England', 'Wales'] }
        })
      )
    })

    it('pre-populates local authorities from session', async () => {
      await loadController()
      mockRequest.yar.get.mockImplementation((key) => {
        switch (key) {
          case SESSION_LOCATION:
            return 'LocalAuthority'
          case SESSION_SELECTED_LOCATIONS:
            return ['City of London', 'Westminster']
          default:
            return null
        }
      })
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          formData: {
            location: 'la',
            'selected-locations': ['City of London', 'Westminster']
          }
        })
      )
    })

    it('renders no-JS template when nojs query param is present', async () => {
      await loadController()
      mockRequest.query = { nojs: 'true' }
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index_nojs',
        expect.objectContaining({
          pageTitle: 'Add location(s)',
          localAuthorityNames: [
            'City of London',
            'Westminster',
            'Tower Hamlets'
          ]
        })
      )
    })

    it('renders no-JS template when path includes nojs', async () => {
      await loadController()
      mockRequest.path = '/location-aurn/nojs'
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index_nojs',
        expect.objectContaining({
          pageTitle: 'Add location(s)'
        })
      )
    })

    it('renders JS template by default', async () => {
      await loadController()
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          pageTitle: 'Add location(s)'
        })
      )
    })
  })

  describe('POST requests - Validation', () => {
    beforeEach(() => {
      mockRequest.method = 'post'
    })

    it('countries selected but none chosen', async () => {
      await loadController()
      mockRequest.payload = { location: 'countries' }
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          errors: {
            list: [
              { text: 'Select at least one country', href: '#country-england' }
            ],
            details: { country: 'Select at least one country' }
          },
          formData: { location: 'countries' }
        })
      )
    })

    it('local authority selected but none provided', async () => {
      await loadController()
      mockRequest.payload = { location: 'la' }
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          errors: {
            list: [
              {
                text: 'Add at least one local authority',
                href: ANCHOR_MY_AUTOCOMPLETE
              }
            ],
            details: {
              [FIELD_LOCAL_AUTHORITY]: 'Add at least one local authority'
            }
          },
          formData: { location: 'la' }
        })
      )
    })

    it('invalid local authorities', async () => {
      await loadController()
      mockRequest.payload = {
        location: 'la',
        'selected-locations': ['Invalid Authority']
      }
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          errors: {
            list: [
              {
                text: 'Select local authorities from the list',
                href: ANCHOR_MY_AUTOCOMPLETE
              }
            ],
            details: {
              [FIELD_LOCAL_AUTHORITY]: 'Select local authorities from the list'
            }
          },
          formData: {
            location: 'la',
            'selected-locations': ['Invalid Authority']
          }
        })
      )
    })

    it('duplicate local authorities', async () => {
      await loadController()
      mockRequest.payload = {
        location: 'la',
        'selected-locations': ['City of London', 'city of london']
      }
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          errors: {
            list: expect.arrayContaining([
              {
                text: 'Remove duplicate local authorities',
                href: ANCHOR_MY_AUTOCOMPLETE
              }
            ]),
            details: {
              [FIELD_LOCAL_AUTHORITY]: 'Remove duplicate local authorities'
            }
          },
          formData: {
            location: 'la',
            'selected-locations': ['City of London', 'city of london']
          }
        })
      )
    })

    it('too many local authorities (>10)', async () => {
      await loadController()
      mockRequest.payload = {
        location: 'la',
        'selected-locations': new Array(11).fill('City of London')
      }
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          errors: expect.objectContaining({
            list: expect.arrayContaining([
              {
                text: 'You can only select up to 10 local authorities',
                href: ANCHOR_MY_AUTOCOMPLETE
              }
            ])
          }),
          formData: expect.objectContaining({ location: 'la' })
        })
      )
    })

    it('preserves form data when validation fails', async () => {
      await loadController()
      const payloadData = {
        location: 'countries',
        someField: 'someValue',
        country: []
      }
      mockRequest.payload = payloadData
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({ formData: payloadData })
      )
    })

    it('renders no-JS template when validation fails and path includes nojs', async () => {
      await loadController()
      mockRequest.path = '/location-aurn/nojs'
      mockRequest.payload = { location: 'countries' }
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index_nojs',
        expect.objectContaining({
          errors: {
            list: [
              { text: 'Select at least one country', href: '#country-england' }
            ],
            details: { country: 'Select at least one country' }
          }
        })
      )
    })
  })

  describe('POST requests - Success', () => {
    beforeEach(() => {
      mockRequest.method = 'post'
    })

    it('handles countries selection and redirects', async () => {
      await loadController()
      mockRequest.payload = {
        location: 'countries',
        country: ['England', 'Wales']
      }
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_COUNTRIES,
        ['England', 'Wales']
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_LOCATION,
        'Countries: England, Wales'
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_LOCATION,
        'Country'
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_LOCATION_LOWER,
        ['England', 'Wales']
      )
      expect(mockH.redirect).toHaveBeenCalledWith('/customdataset')
    })

    it('handles single country selection and redirects', async () => {
      await loadController()
      mockRequest.payload = { location: 'countries', country: 'Scotland' }
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_COUNTRIES,
        ['Scotland']
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_LOCATION,
        'Countries: Scotland'
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_LOCATION,
        'Country'
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_LOCATION_LOWER,
        ['Scotland']
      )
      expect(mockH.redirect).toHaveBeenCalledWith('/customdataset')
    })

    it('handles local authorities selection and redirects with LA IDs', async () => {
      await loadController()
      mockRequest.payload = {
        location: 'la',
        'selected-locations': ['City of London', 'Westminster']
      }
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_LOCATIONS,
        ['City of London', 'Westminster']
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_LOCATION,
        'Local Authorities: City of London, Westminster'
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_LA_IDS,
        '1,2'
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_LOCATION,
        'LocalAuthority'
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_LOCATION_LOWER,
        ['City of London', 'Westminster']
      )
      expect(mockH.redirect).toHaveBeenCalledWith('/customdataset')
    })

    it('handles local authorities without LA IDs gracefully', async () => {
      await loadController()
      catchProxyFetchError.mockResolvedValueOnce([
        200,
        {
          data: [
            { 'Local Authority Name': 'City of London' },
            { 'Local Authority Name': 'Westminster' }
          ]
        }
      ])
      mockRequest.payload = {
        location: 'la',
        'selected-locations': ['City of London']
      }
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_LOCATIONS,
        ['City of London']
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_LOCATION,
        'Local Authorities: City of London'
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_LA_IDS,
        ''
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_LOCATION,
        'LocalAuthority'
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_LOCATION_LOWER,
        ['City of London']
      )
      expect(mockH.redirect).toHaveBeenCalledWith('/customdataset')
    })
  })

  describe('GET requests - session prepopulation via selectedlocation', () => {
    it('prepopulates countries from selectedlocation array', async () => {
      await loadController()
      mockRequest.yar.get.mockImplementation((key) => {
        if (key === SESSION_SELECTED_LOCATION_LOWER) {
          return ['England', 'Scotland']
        }
        return null
      })
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          formData: {
            location: 'countries',
            country: ['England', 'Scotland']
          }
        })
      )
    })

    it('prepopulates local authorities from selectedlocation array', async () => {
      await loadController()
      mockRequest.yar.get.mockImplementation((key) => {
        if (key === SESSION_SELECTED_LOCATION_LOWER) {
          return ['City of London', 'Westminster']
        }
        return null
      })
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          formData: {
            location: 'la',
            'selected-locations': ['City of London', 'Westminster']
          }
        })
      )
    })
  })

  describe('GET requests - LAQM availability', () => {
    it('returns cached result on the second call without re-fetching', async () => {
      await loadController()
      await locationaurnController.handler(mockRequest, mockH)
      expect(catchProxyFetchError).toHaveBeenCalledTimes(1)

      await locationaurnController.handler(mockRequest, mockH)
      // Second call is served from the module-level cache
      expect(catchProxyFetchError).toHaveBeenCalledTimes(1)
    })

    it('flags timeout when the LAQM request is aborted', async () => {
      await loadController()
      catchProxyFetchError.mockResolvedValueOnce([new Error('Request aborted')])
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          laqmUnavailable: true,
          laqmUnavailableReason: 'timeout'
        })
      )
    })

    it('flags a generic error when LAQM returns an error-like object', async () => {
      await loadController()
      catchProxyFetchError.mockResolvedValueOnce([
        { message: 'something broke' },
        null
      ])
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          laqmUnavailable: true,
          laqmUnavailableReason: 'error'
        })
      )
    })

    it('reports local authorities unavailable when LAQM credentials are missing', async () => {
      await loadController()
      mockConfigGet.mockReturnValue({ apiKey: '', partnerId: '' })
      await locationaurnController.handler(mockRequest, mockH)
      expect(catchProxyFetchError).not.toHaveBeenCalled()
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          localAuthorityNames: [],
          laqmUnavailable: true,
          formData: {}
        })
      )
    })

    // Helper: prime the cache with a good response, expire it, then make the
    // next fetch fail in the supplied way. The controller should fall back to
    // the cached value rather than report unavailable.
    async function expectCacheFallbackAfter(failureResult) {
      await loadController()
      let now = 1_000_000
      const nowSpy = jest.spyOn(Date, 'now').mockImplementation(() => now)

      await locationaurnController.handler(mockRequest, mockH) // primes cache
      now += 1_000_000_000_000 // advance well past the cache TTL

      catchProxyFetchError.mockResolvedValueOnce(failureResult)
      await locationaurnController.handler(mockRequest, mockH)

      const lastCall = mockH.view.mock.calls.at(-1)
      expect(lastCall[1].laqmUnavailable).toBe(false)
      expect(lastCall[1].localAuthorityNames).toEqual([
        'City of London',
        'Westminster',
        'Tower Hamlets'
      ])
      nowSpy.mockRestore()
    }

    it('falls back to cached data after a later request error', async () => {
      await expectCacheFallbackAfter([new Error('Request aborted')])
    })

    it('falls back to cached data after a later non-200 status', async () => {
      await expectCacheFallbackAfter([500, null])
    })

    it('falls back to cached data after a later bad payload', async () => {
      await expectCacheFallbackAfter([200, 'not-an-object'])
    })
  })

  describe('Fallback for non-GET/POST methods', () => {
    it('renders the view for an unsupported method', async () => {
      await loadController()
      mockRequest.method = 'put'
      const result = await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({ pageTitle: 'Add location(s)' })
      )
      expect(result).toBe('location-aurn-view-response')
    })
  })

  describe('POST requests - additional branches', () => {
    beforeEach(() => {
      mockRequest.method = 'post'
    })

    it('returns error when no location type is selected', async () => {
      await loadController()
      mockRequest.payload = { country: ['England'] }
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          errors: expect.objectContaining({
            list: expect.arrayContaining([
              expect.objectContaining({
                text: 'Select an option before continuing',
                href: '#location-2'
              })
            ])
          })
        })
      )
    })

    it('returns error for an unknown location type', async () => {
      await loadController()
      mockRequest.payload = { location: 'unknown-type' }
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          errors: expect.objectContaining({
            list: expect.arrayContaining([
              expect.objectContaining({
                text: 'Select a valid location type'
              })
            ])
          })
        })
      )
    })

    it('returns error when local authorities are unavailable', async () => {
      await loadController()
      mockConfigGet.mockReturnValue({ apiKey: '', partnerId: '' }) // no credentials -> empty LA list
      mockRequest.payload = {
        location: 'la',
        'selected-locations': ['City of London']
      }
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          errors: expect.objectContaining({
            list: expect.arrayContaining([
              expect.objectContaining({
                text: 'Local authorities are currently unavailable. Try again later.'
              })
            ])
          })
        })
      )
    })

    it('accepts a single selected-locations string and redirects', async () => {
      await loadController()
      mockRequest.payload = {
        location: 'la',
        'selected-locations': 'City of London'
      }
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_LOCATIONS,
        ['City of London']
      )
      expect(mockH.redirect).toHaveBeenCalledWith('/customdataset')
    })

    it('accepts a local authority from the autocomplete field and redirects', async () => {
      await loadController()
      mockRequest.payload = {
        location: 'la',
        'local-authority-autocomplete': 'Westminster'
      }
      await locationaurnController.handler(mockRequest, mockH)
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_LOCATIONS,
        ['Westminster']
      )
      expect(mockH.redirect).toHaveBeenCalledWith('/customdataset')
    })
  })

  describe('locationaurnChangeController', () => {
    let codeMock
    let changeMockH

    beforeEach(() => {
      codeMock = jest.fn().mockReturnValue('404-response')
      changeMockH = {
        view: jest.fn().mockReturnValue({ code: codeMock }),
        redirect: jest.fn().mockReturnValue('redirect-response')
      }
      mockRequest.info = { host: 'example.com' }
    })

    it('returns a 404 page when accessed directly without a referer', async () => {
      await loadController()
      const result = await locationaurnChangeController.handler(
        mockRequest,
        changeMockH
      )
      expect(changeMockH.view).toHaveBeenCalledWith(
        'error/index',
        expect.objectContaining({ statusCode: '404' })
      )
      expect(codeMock).toHaveBeenCalledWith(404)
      expect(result).toBe('404-response')
    })

    it('delegates to the main controller for internal navigation', async () => {
      await loadController()
      mockRequest.headers.referer = 'https://example.com/location-aurn'
      await locationaurnChangeController.handler(mockRequest, changeMockH)
      expect(changeMockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({ pageTitle: 'Add location(s)' })
      )
      expect(codeMock).not.toHaveBeenCalled()
    })
  })

  // describe('Edge cases', () => {
  //   it('default fallback for non-GET/POST returns view with API data (JS version)', async () => {
  //     await loadController()
  //     mockRequest.method = 'put'
  //     const result = await locationaurnController.handler(mockRequest, mockH)
  //     expect(mockH.view).toHaveBeenCalledWith('location_aurn/index', {
  //       pageTitle: 'Test Location Page',
  //       heading: 'Test Heading',
  //       texts: ['Test text 1', 'Test text 2'],
  //       displayBacklink: true,
  //       hrefq: '/customdataset',
  //       laResult: {
  //         data: [
  //           { 'Local Authority Name': 'City of London', 'LA ID': '1' },
  //           { 'Local Authority Name': 'Westminster', 'LA ID': '2' },
  //           { 'Local Authority Name': 'Tower Hamlets', 'LA ID': '3' }
  //         ]
  //       },
  //       localAuthorityNames: ['City of London', 'Westminster', 'Tower Hamlets']
  //     })
  //     expect(result).toBe('location-aurn-view-response')
  //   })

  //   it('default fallback for non-GET/POST returns no-JS view when nojs in path', async () => {
  //     await loadController()
  //     mockRequest.method = 'put'
  //     mockRequest.path = '/location-aurn/nojs'
  //     const result = await locationaurnController.handler(mockRequest, mockH)
  //     expect(mockH.view).toHaveBeenCalledWith('location_aurn/index_nojs', {
  //       pageTitle: 'Test Location Page',
  //       heading: 'Test Heading',
  //       texts: ['Test text 1', 'Test text 2'],
  //       displayBacklink: true,
  //       hrefq: '/customdataset',
  //       laResult: {
  //         data: [
  //           { 'Local Authority Name': 'City of London', 'LA ID': '1' },
  //           { 'Local Authority Name': 'Westminster', 'LA ID': '2' },
  //           { 'Local Authority Name': 'Tower Hamlets', 'LA ID': '3' }
  //         ]
  //       },
  //       localAuthorityNames: ['City of London', 'Westminster', 'Tower Hamlets']
  //     })
  //     expect(result).toBe('location-aurn-view-response')
  //   })

  //   it('missing config values returns empty', async () => {
  //     await loadController()
  //     mockConfigGet.mockReturnValue({ apiKey: '', partnerId: '' })
  //     await locationaurnController.handler(mockRequest, mockH)
  //     expect(mockH.view).toHaveBeenCalledWith(
  //       'location_aurn/index',
  //       expect.objectContaining({
  //         laResult: { data: [] },
  //         localAuthorityNames: [],
  //         formData: {}
  //       })
  //     )
  //   })

  //   it('null payload from API returns empty names', async () => {
  //     await loadController()
  //     catchProxyFetchError.mockResolvedValueOnce([200, null])
  //     await locationaurnController.handler(mockRequest, mockH)
  //     expect(mockH.view).toHaveBeenCalledWith(
  //       'location_aurn/index',
  //       expect.objectContaining({
  //         laResult: expect.objectContaining({
  //           data: [],
  //           _meta: { unavailable: true, reason: 'bad-payload' }
  //         }),
  //         localAuthorityNames: [],
  //         formData: {}
  //       })
  //     )
  //   })

  //   it('extracts local authority names from API response', async () => {
  //     await loadController()
  //     const mockApiData = {
  //       data: [
  //         { 'Local Authority Name': 'Test Authority 1', 'LA ID': 'T1' },
  //         { 'Local Authority Name': 'Test Authority 2', 'LA ID': 'T2' },
  //         { 'Local Authority Name': 'Test Authority 3', 'LA ID': 'T3' }
  //       ]
  //     }
  //     catchProxyFetchError.mockResolvedValueOnce([200, mockApiData])
  //     await locationaurnController.handler(mockRequest, mockH)
  //     expect(mockH.view).toHaveBeenCalledWith(
  //       'location_aurn/index',
  //       expect.objectContaining({
  //         laResult: mockApiData,
  //         localAuthorityNames: [
  //           'Test Authority 1',
  //           'Test Authority 2',
  //           'Test Authority 3'
  //         ]
  //       })
  //     )
  //   })

  //   it('handles local authority validation when LAQM data unavailable', async () => {
  //     await loadController()
  //     mockRequest.method = 'post'
  //     mockConfigGet.mockReturnValue({ apiKey: '', partnerId: '' }) // Missing credentials
  //     mockRequest.payload = {
  //       location: 'la',
  //       'local-authority-autocomplete': 'Test Authority'
  //     }

  //     const result = await locationaurnController.handler(mockRequest, mockH)

  //     expect(mockH.view).toHaveBeenCalledWith(
  //       'location_aurn/index',
  //       expect.objectContaining({
  //         errors: expect.objectContaining({
  //           list: expect.arrayContaining([
  //             expect.objectContaining({
  //               text: 'Local authorities are currently unavailable. Try again later.'
  //             })
  //           ])
  //         })
  //       })
  //     )
  //   })

  //   it('returns error when no location type is selected', async () => {
  //     await loadController()
  //     mockRequest.method = 'post'
  //     mockRequest.payload = {
  //       // No location field provided
  //       country: ['England']
  //     }

  //     await locationaurnController.handler(mockRequest, mockH)

  //     expect(mockH.view).toHaveBeenCalledWith(
  //       'location_aurn/index',
  //       expect.objectContaining({
  //         errors: expect.objectContaining({
  //           list: expect.arrayContaining([
  //             expect.objectContaining({
  //               text: 'Select an option before continuing',
  //               href: '#location-2'
  //             })
  //           ]),
  //           details: expect.objectContaining({
  //             location: 'Select an option before continuing'
  //           })
  //         })
  //       })
  //     )
  //   })

  //   // it('handles non-array selected-locations in POST payload', async () => {
  //   //   await loadController()
  //   //   mockRequest.method = 'post'
  //   //   mockRequest.payload = {
  //   //     location: 'la',
  //   //     'selected-locations': 'Single Location String'
  //   //   }

  //   //   await locationaurnController.handler(mockRequest, mockH)

  //   //   // Should redirect after processing single string as array
  //   //   expect(mockH.redirect).toHaveBeenCalledWith(expect.any(String))
  //   // })

  //   it('handles unknown location type', async () => {
  //     await loadController()
  //     mockRequest.method = 'post'
  //     mockRequest.payload = {
  //       location: 'unknown-type',
  //       selectedLocations: ['Test Location']
  //     }

  //     const result = await locationaurnController.handler(mockRequest, mockH)

  //     // Should redirect (unknown location type falls into else branch)
  //     expect(mockH.redirect).toHaveBeenCalledWith(expect.any(String))
  //   })
  // })

  describe('fetchRegionList (AtomDataSelectionRegionMaster)', () => {
    const regions = [
      { regionID: 2, regionName: 'East Midlands' },
      { regionID: 1, regionName: 'Central Scotland' }
    ]
    // Normalised to { id, name } and sorted by name
    const normalised = [
      { id: '1', name: 'Central Scotland' },
      { id: '2', name: 'East Midlands' }
    ]

    async function setEnv(isDevelopment) {
      await loadController()
      const base = mockConfigGet.getMockImplementation()
      mockConfigGet.mockImplementation((key) => {
        if (key === 'isDevelopment') return isDevelopment
        if (key === 'regionMasterApiUrl')
          return 'https://api.example.com/AtomDataSelectionRegionMaster'
        if (key === 'regionMasterDevUrl')
          return 'https://dev.example.com/AtomDataSelectionRegionMaster'
        if (key === 'DevApiKey') return 'dev-key'
        return base(key)
      })
    }

    it('passes region list to the view on page load (prod)', async () => {
      await setEnv(false)
      const axios = (await import('axios')).default ?? (await import('axios'))
      axios.get.mockResolvedValueOnce({ data: regions })

      await locationaurnController.handler(mockRequest, mockH)

      expect(axios.get).toHaveBeenCalledWith(
        'https://api.example.com/AtomDataSelectionRegionMaster'
      )
      expect(mockH.view).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ regionList: normalised })
      )
    })

    it('uses Wreck with the dev API key in development', async () => {
      await setEnv(true)
      const Wreck =
        (await import('@hapi/wreck')).default ?? (await import('@hapi/wreck'))
      Wreck.get.mockResolvedValueOnce({ payload: regions })

      await locationaurnController.handler(mockRequest, mockH)

      expect(Wreck.get).toHaveBeenCalledWith(
        'https://dev.example.com/AtomDataSelectionRegionMaster',
        expect.objectContaining({ headers: { 'x-api-key': 'dev-key' } })
      )
      expect(mockH.view).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ regionList: normalised })
      )
    })

    it('returns an empty region list and flags zones unavailable when the API fails', async () => {
      await setEnv(false)
      const axios = (await import('axios')).default ?? (await import('axios'))
      axios.get.mockRejectedValueOnce(new Error('network down'))

      await locationaurnController.handler(mockRequest, mockH)

      expect(mockH.view).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ regionList: [], zonesUnavailable: true })
      )
    })

    it('does not flag zones unavailable when the API returns zones', async () => {
      await setEnv(false)
      const axios = (await import('axios')).default ?? (await import('axios'))
      axios.get.mockResolvedValueOnce({ data: regions })

      await locationaurnController.handler(mockRequest, mockH)

      expect(mockH.view).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ zonesUnavailable: false })
      )
    })

    it('returns an empty region list for a non-array payload', async () => {
      await setEnv(false)
      const axios = (await import('axios')).default ?? (await import('axios'))
      axios.get.mockResolvedValueOnce({ data: { unexpected: true } })

      await locationaurnController.handler(mockRequest, mockH)

      expect(mockH.view).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({ regionList: [] })
      )
    })
  })

  describe('normaliseRegionList', () => {
    it('handles strings, alternative keys and drops items without a name', async () => {
      await loadController()
      const { normaliseRegionList } = await import('./controller.js')

      expect(
        normaliseRegionList([
          'Highland',
          { RegionID: 7, RegionName: ' Eastern ' },
          { id: 9 },
          null
        ])
      ).toEqual([
        { id: '7', name: 'Eastern' },
        { id: 'Highland', name: 'Highland' }
      ])
    })
  })

  describe('zones selection', () => {
    const regions = [
      { regionID: 10, regionName: 'Central Scotland' },
      { regionID: 20, regionName: 'Greater London' },
      { regionID: 30, regionName: 'North East' }
    ]

    async function loadWithRegions(data = regions) {
      await loadController()
      const axios = (await import('axios')).default ?? (await import('axios'))
      axios.get.mockResolvedValue({ data })
      mockRequest.method = 'post'
    }

    afterEach(async () => {
      const axios = (await import('axios')).default ?? (await import('axios'))
      axios.get.mockReset()
      axios.get.mockResolvedValue({ data: [] })
    })

    it('saves selected zones and IDs to session and redirects', async () => {
      await loadWithRegions()
      mockRequest.payload = {
        location: 'zones',
        zone: ['North East', 'Central Scotland']
      }

      const result = await locationaurnController.handler(mockRequest, mockH)

      expect(mockRequest.yar.set).toHaveBeenCalledWith('selectedZones', [
        'North East',
        'Central Scotland'
      ])
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        'selectedZoneIDs',
        '30,10'
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_LOCATION,
        'Zones: North East, Central Scotland'
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(SESSION_LOCATION, 'Zone')
      expect(result).toBe('redirect-response')
    })

    it('accepts a single zone as a string', async () => {
      await loadWithRegions()
      mockRequest.payload = { location: 'zones', zone: 'Greater London' }

      await locationaurnController.handler(mockRequest, mockH)

      expect(mockRequest.yar.set).toHaveBeenCalledWith('selectedZones', [
        'Greater London'
      ])
      expect(mockH.redirect).toHaveBeenCalledWith('/customdataset')
    })

    it.each([
      [
        'no zone is selected',
        regions,
        { location: 'zones' },
        'Select at least one zone'
      ],
      [
        'an unknown zone is submitted',
        regions,
        { location: 'zones', zone: ['Atlantis'] },
        'Select zones from the list'
      ],
      [
        'the region API returned nothing',
        [],
        { location: 'zones', zone: ['Greater London'] },
        'Zones are currently unavailable. Try again later.'
      ]
    ])('shows an error when %s', async (_label, data, payload, message) => {
      await loadWithRegions(data)
      mockRequest.payload = payload

      await locationaurnController.handler(mockRequest, mockH)

      expect(mockH.redirect).not.toHaveBeenCalled()
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          errors: {
            list: [{ text: message, href: '#zone-1' }],
            details: { zone: message }
          }
        })
      )
    })

    it('renders the no-JS view with the zone error and region list', async () => {
      await loadWithRegions()
      mockRequest.path = '/location-aurn/nojs'
      mockRequest.payload = { location: 'zones' }

      await locationaurnController.handler(mockRequest, mockH)

      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index_nojs',
        expect.objectContaining({
          regionList: expect.arrayContaining([
            { id: '20', name: 'Greater London' }
          ]),
          errors: expect.objectContaining({
            details: { zone: 'Select at least one zone' }
          })
        })
      )
    })

    it('flags zones unavailable on the no-JS page when the API returns nothing', async () => {
      await loadWithRegions([])
      mockRequest.method = 'get'
      mockRequest.path = '/location-aurn/nojs'

      await locationaurnController.handler(mockRequest, mockH)

      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index_nojs',
        expect.objectContaining({ regionList: [], zonesUnavailable: true })
      )
    })

    it('rejects an unknown zone on the no-JS form', async () => {
      await loadWithRegions()
      mockRequest.path = '/location-aurn/nojs'
      mockRequest.payload = { location: 'zones', zone: 'Atlantis' }

      await locationaurnController.handler(mockRequest, mockH)

      expect(mockH.redirect).not.toHaveBeenCalled()
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index_nojs',
        expect.objectContaining({
          errors: expect.objectContaining({
            details: { zone: 'Select zones from the list' }
          })
        })
      )
    })

    it('saves zones from the no-JS form and redirects', async () => {
      await loadWithRegions()
      mockRequest.path = '/location-aurn/nojs'
      mockRequest.payload = { location: 'zones', zone: 'Greater London' }

      await locationaurnController.handler(mockRequest, mockH)

      expect(mockRequest.yar.set).toHaveBeenCalledWith('selectedZoneIDs', '20')
      expect(mockH.redirect).toHaveBeenCalledWith('/customdataset')
    })

    it('prepopulates zones from session on GET', async () => {
      await loadWithRegions()
      mockRequest.method = 'get'
      mockRequest.yar.get.mockImplementation((key) => {
        if (key === SESSION_LOCATION) return 'Zone'
        if (key === 'selectedZones') return ['Greater London']
        return null
      })

      await locationaurnController.handler(mockRequest, mockH)

      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          formData: { location: 'zones', zone: ['Greater London'] }
        })
      )
    })
  })

  describe('agglomerations', () => {
    const agglomerations = [
      { agglomerationId: 5, agglomerationRegion: 'Tyneside' },
      { agglomerationId: 3, agglomerationRegion: 'Greater Manchester' },
      { AgglomerationId: 8, AgglomerationRegion: ' Bristol Urban Area ' }
    ]
    const normalised = [
      { id: '8', name: 'Bristol Urban Area' },
      { id: '3', name: 'Greater Manchester' },
      { id: '5', name: 'Tyneside' }
    ]

    async function getAxios() {
      return (await import('axios')).default ?? (await import('axios'))
    }

    async function getWreck() {
      return (
        (await import('@hapi/wreck')).default ?? (await import('@hapi/wreck'))
      )
    }

    async function loadWithAgglomerations(
      data = agglomerations,
      isDevelopment = false
    ) {
      await loadController()
      const base = mockConfigGet.getMockImplementation()
      mockConfigGet.mockImplementation((key) => {
        if (key === 'isDevelopment') return isDevelopment
        if (key === 'agglomerationMasterApiUrl') return 'agglomeration-url'
        if (key === 'agglomerationMasterDevUrl') return 'agglomeration-dev-url'
        if (key === 'DevApiKey') return 'dev-key'
        return base(key)
      })
      const axios = await getAxios()
      axios.get.mockImplementation((url) =>
        Promise.resolve({ data: url === 'agglomeration-url' ? data : [] })
      )
      mockRequest.method = 'post'
    }

    afterEach(async () => {
      const axios = await getAxios()
      axios.get.mockReset()
      axios.get.mockResolvedValue({ data: [] })
      const Wreck = await getWreck()
      Wreck.get.mockReset()
      Wreck.get.mockResolvedValue({ payload: [] })
    })

    it('saves selected agglomerations and IDs to session and redirects', async () => {
      await loadWithAgglomerations()
      mockRequest.payload = {
        location: 'agglomerations',
        agglomeration: ['tyneside ', 'Greater Manchester', 'Tyneside']
      }

      const result = await locationaurnController.handler(mockRequest, mockH)

      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        'selectedAgglomerations',
        ['Tyneside', 'Greater Manchester']
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        'selectedAgglomerationIDs',
        '5,3'
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_LOCATION,
        'Agglomerations: Tyneside, Greater Manchester'
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_LOCATION,
        'Agglomeration'
      )
      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        SESSION_SELECTED_LOCATION_LOWER,
        ['Tyneside', 'Greater Manchester']
      )
      expect(result).toBe('redirect-response')
    })

    it('accepts a single agglomeration as a string', async () => {
      await loadWithAgglomerations()
      mockRequest.payload = {
        location: 'agglomerations',
        agglomeration: 'Bristol Urban Area'
      }

      await locationaurnController.handler(mockRequest, mockH)

      expect(mockRequest.yar.set).toHaveBeenCalledWith(
        'selectedAgglomerationIDs',
        '8'
      )
      expect(mockH.redirect).toHaveBeenCalledWith('/customdataset')
    })

    it.each([
      [
        'no agglomeration is selected',
        agglomerations,
        { location: 'agglomerations', agglomeration: ['  '] },
        'Select at least one agglomeration'
      ],
      [
        'an unknown agglomeration is submitted',
        agglomerations,
        { location: 'agglomerations', agglomeration: ['Atlantis'] },
        'Select agglomerations from the list'
      ],
      [
        'the agglomeration API returned nothing',
        [],
        { location: 'agglomerations', agglomeration: ['Tyneside'] },
        'Agglomerations are currently unavailable. Try again later.'
      ]
    ])('shows an error when %s', async (_label, data, payload, message) => {
      await loadWithAgglomerations(data)
      mockRequest.payload = payload

      await locationaurnController.handler(mockRequest, mockH)

      expect(mockH.redirect).not.toHaveBeenCalled()
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          errors: {
            list: [{ text: message, href: '#agglomeration-1' }],
            details: { agglomeration: message }
          }
        })
      )
    })

    it('passes the normalised agglomeration list to the view', async () => {
      await loadWithAgglomerations()
      mockRequest.method = 'get'

      await locationaurnController.handler(mockRequest, mockH)

      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          agglomerationList: normalised,
          agglomerationsUnavailable: false
        })
      )
    })

    it('flags agglomerations unavailable when the API fails', async () => {
      await loadWithAgglomerations()
      const axios = await getAxios()
      axios.get.mockImplementation((url) =>
        url === 'agglomeration-url'
          ? Promise.reject(new Error('network down'))
          : Promise.resolve({ data: [] })
      )
      mockRequest.method = 'get'

      await locationaurnController.handler(mockRequest, mockH)

      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          agglomerationList: [],
          agglomerationsUnavailable: true
        })
      )
    })

    it('returns an empty list for a non-array payload', async () => {
      await loadWithAgglomerations({ unexpected: true })
      mockRequest.method = 'get'

      await locationaurnController.handler(mockRequest, mockH)

      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({ agglomerationList: [] })
      )
    })

    it('uses Wreck with the dev API key in development', async () => {
      await loadWithAgglomerations(agglomerations, true)
      const Wreck = await getWreck()
      Wreck.get.mockImplementation((url) =>
        Promise.resolve({
          payload: url === 'agglomeration-dev-url' ? agglomerations : []
        })
      )
      mockRequest.method = 'get'

      await locationaurnController.handler(mockRequest, mockH)

      expect(Wreck.get).toHaveBeenCalledWith(
        'agglomeration-dev-url',
        expect.objectContaining({ headers: { 'x-api-key': 'dev-key' } })
      )
      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({ agglomerationList: normalised })
      )
    })

    it.each([
      ['fails', () => Promise.reject(new Error('refused'))],
      ['returns a non-array payload', () => Promise.resolve({ payload: {} })]
    ])(
      'returns an empty list when the dev API %s',
      async (_label, response) => {
        await loadWithAgglomerations(agglomerations, true)
        const Wreck = await getWreck()
        Wreck.get.mockImplementation((url) =>
          url === 'agglomeration-dev-url'
            ? response()
            : Promise.resolve({ payload: [] })
        )
        mockRequest.method = 'get'

        await locationaurnController.handler(mockRequest, mockH)

        expect(mockH.view).toHaveBeenCalledWith(
          'location_aurn/index',
          expect.objectContaining({
            agglomerationList: [],
            agglomerationsUnavailable: true
          })
        )
      }
    )

    it('prepopulates agglomerations from session on GET', async () => {
      await loadWithAgglomerations()
      mockRequest.method = 'get'
      mockRequest.yar.get.mockImplementation((key) => {
        if (key === SESSION_LOCATION) return 'Agglomeration'
        if (key === 'selectedAgglomerations') return ['Tyneside']
        return null
      })

      await locationaurnController.handler(mockRequest, mockH)

      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({
          formData: { location: 'agglomerations', agglomeration: ['Tyneside'] }
        })
      )
    })
  })

  describe('normaliseAgglomerationList', () => {
    it('handles strings, alternative keys and drops invalid items', async () => {
      await loadController()
      const { normaliseAgglomerationList } = await import('./controller.js')

      expect(
        normaliseAgglomerationList([
          'Leeds',
          { id: 4, name: 'Cardiff' },
          { agglomerationRegion: 'Sheffield' },
          { agglomerationId: 9 },
          null,
          42
        ])
      ).toEqual([
        { id: '4', name: 'Cardiff' },
        { id: 'Leeds', name: 'Leeds' },
        { id: 'Sheffield', name: 'Sheffield' }
      ])
    })
  })

  describe('region list from the dev API', () => {
    it.each([
      ['fails', () => Promise.reject(new Error('refused'))],
      ['returns a non-array payload', () => Promise.resolve({ payload: {} })]
    ])('returns an empty region list when it %s', async (_label, response) => {
      await loadController()
      const base = mockConfigGet.getMockImplementation()
      mockConfigGet.mockImplementation((key) =>
        key === 'isDevelopment' ? true : base(key)
      )
      const Wreck =
        (await import('@hapi/wreck')).default ?? (await import('@hapi/wreck'))
      Wreck.get.mockImplementationOnce(response)

      await locationaurnController.handler(mockRequest, mockH)

      expect(mockH.view).toHaveBeenCalledWith(
        'location_aurn/index',
        expect.objectContaining({ regionList: [], zonesUnavailable: true })
      )
    })
  })
})
