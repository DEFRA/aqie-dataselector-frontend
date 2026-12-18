import hapi from '@hapi/hapi'
import { config } from '~/src/config/config.js'
import { configureRoutes } from '~/src/server/local-authority/index.js'
import { getLocalAuthorities } from '~/src/server/common/helpers/laqm-api-client.js'

jest.mock('~/src/server/common/helpers/laqm-api-client.js', () => ({
  getLocalAuthorities: jest.fn()
}))

const birmingham = {
  'LA ID': 18,
  'Local Authority Name': 'Birmingham City Council',
  'LA ONS ID': 'E08000025',
  'General Air Quality Website': 'https://www.birmingham.gov.uk/airquality',
  'Annual Report Website': 'https://www.birmingham.gov.uk/asr',
  'AQAP Website': 'https://www.birmingham.gov.uk/aqap'
}

const FLAGS = [
  'featureFlags.localAuthorityJourney',
  'featureFlags.searchOnMap',
  'featureFlags.mapInDataselector'
]
const originalFlags = Object.fromEntries(
  FLAGS.map((key) => [key, config.get(key)])
)

// A real Hapi server, so the route's own validation runs. Only the view and the
// session are stubbed: the view echoes what the controller asked to render.
async function buildServer(session = new Map()) {
  const server = hapi.server()
  server.decorate('toolkit', 'view', function (template, context) {
    return this.response({ template, context })
  })
  server.decorate(
    'request',
    'yar',
    () => ({
      get: (key) => session.get(key),
      set: (key, value) => session.set(key, value)
    }),
    { apply: true }
  )
  configureRoutes(server)
  await server.initialize()
  return server
}

describe('local authority route', () => {
  let server
  let session

  beforeEach(async () => {
    config.set('featureFlags.localAuthorityJourney', true)
    config.set('featureFlags.searchOnMap', true)
    config.set('featureFlags.mapInDataselector', true)
    getLocalAuthorities.mockResolvedValue({ data: [birmingham] })
    session = new Map()
    server = await buildServer(session)
  })

  afterEach(async () => {
    await server.stop()
    FLAGS.forEach((key) => config.set(key, originalFlags[key]))
  })

  it('renders the council found by its slug', async () => {
    const response = await server.inject('/local-authority/birmingham')

    expect(response.statusCode).toBe(200)
    expect(response.result.template).toBe('local-authority/index')
    expect(response.result.context).toMatchObject({
      pageTitle: 'Birmingham City Council',
      localAuthority: {
        name: 'Birmingham City Council',
        website: 'https://www.birmingham.gov.uk/',
        centre: { lat: 52.484, lng: -1.8814 }
      },
      airPollutionReportsUrl:
        '/local-authority/birmingham/air-pollution-reports',
      mapViewUrl: '/map/view',
      displayBacklink: true,
      hrefq: '/search-location'
    })
  })

  it('sends Back to the search with the local authority option selected', async () => {
    await server.inject('/local-authority/birmingham')

    expect(session.get('searchType')).toBe('local-authority')
  })

  it('hides the map button while the map is off', async () => {
    config.set('featureFlags.searchOnMap', false)

    const response = await server.inject('/local-authority/birmingham')

    expect(response.result.context.mapViewUrl).toBeNull()
  })

  it('shows the service problem page when LAQM is unavailable', async () => {
    getLocalAuthorities.mockResolvedValue({
      data: [],
      _meta: { unavailable: true, reason: 'timeout' }
    })

    const response = await server.inject('/local-authority/birmingham')

    expect(response.statusCode).toBe(503)
    expect(response.result.template).toBe('error/index')
    expect(session.has('searchType')).toBe(false)
  })

  it('shows the not found page for a council LAQM does not list', async () => {
    getLocalAuthorities.mockResolvedValue({ data: [] })

    const response = await server.inject('/local-authority/birmingham')

    expect(response.statusCode).toBe(404)
  })

  it.each([
    ['an unknown slug', '/local-authority/not-a-council'],
    ['a malformed slug', '/local-authority/Birmingham%20City']
  ])('shows the not found page for %s', async (_label, url) => {
    const response = await server.inject(url)

    expect(response.statusCode).toBe(404)
    expect(response.result.template).toBe('error/index')
    expect(session.has('searchType')).toBe(false)
  })

  describe('air pollution reports page', () => {
    const url = '/local-authority/birmingham/air-pollution-reports'

    it("renders the council's report links, with Back to the council page", async () => {
      const response = await server.inject(url)

      expect(response.statusCode).toBe(200)
      expect(response.result.template).toBe('local-authority/reports')
      expect(response.result.context).toMatchObject({
        pageTitle: 'Air pollution reports for Birmingham City Council',
        localAuthority: {
          name: 'Birmingham City Council',
          annualReportUrl: 'https://www.birmingham.gov.uk/asr',
          aqapUrl: 'https://www.birmingham.gov.uk/aqap'
        },
        displayBacklink: true,
        backLinkText: 'Back to Birmingham City Council',
        hrefq: '/local-authority/birmingham'
      })
    })

    it('shows the service problem page when LAQM is unavailable', async () => {
      getLocalAuthorities.mockResolvedValue({
        data: [],
        _meta: { unavailable: true, reason: 'timeout' }
      })

      const response = await server.inject(url)

      expect(response.statusCode).toBe(503)
    })

    it.each([
      [
        'an unknown slug',
        '/local-authority/not-a-council/air-pollution-reports'
      ],
      [
        'a malformed slug',
        '/local-authority/Birmingham%20City/air-pollution-reports'
      ]
    ])('shows the not found page for %s', async (_label, badUrl) => {
      const response = await server.inject(badUrl)

      expect(response.statusCode).toBe(404)
      expect(response.result.template).toBe('error/index')
    })
  })

  it('is not registered while the local authority journey is off', async () => {
    await server.stop()
    config.set('featureFlags.localAuthorityJourney', false)
    server = await buildServer()

    const response = await server.inject('/local-authority/birmingham')

    expect(response.statusCode).toBe(404)
    expect(response.result.template).toBeUndefined()
  })
})
