import { config } from '~/src/config/config.js'
import {
  getLocalAuthorityNames,
  findLocalAuthorityByName,
  findLocalAuthorityBySlug,
  invokeLocalAuthority
} from '~/src/server/common/helpers/local-authorities.js'

const laResult = {
  data: [
    { 'Local Authority Name': 'Birmingham City Council', 'LA ID': 12 },
    { 'Local Authority Name': 'Leeds City Council', 'LA ID': 34 },
    { 'LA ID': 56 }
  ]
}

describe('getLocalAuthorityNames', () => {
  it('returns the names and skips entries without one', () => {
    expect(getLocalAuthorityNames(laResult)).toEqual([
      'Birmingham City Council',
      'Leeds City Council'
    ])
  })

  it('returns an empty list when there is no data', () => {
    expect(getLocalAuthorityNames({ data: [] })).toEqual([])
    expect(getLocalAuthorityNames(null)).toEqual([])
  })
})

describe('findLocalAuthorityByName', () => {
  it('finds a council by its LAQM name, ignoring case and surrounding whitespace', () => {
    expect(findLocalAuthorityByName('  birmingham CITY council ')).toEqual({
      name: 'Birmingham City Council',
      slug: 'birmingham',
      gssCode: 'E08000025',
      website: 'https://www.birmingham.gov.uk/',
      centre: { lat: 52.484, lng: -1.8814 }
    })
  })

  it('returns null for an unknown, empty or non-string name', () => {
    expect(findLocalAuthorityByName('Birmingham')).toBeNull()
    expect(findLocalAuthorityByName('')).toBeNull()
    expect(findLocalAuthorityByName(undefined)).toBeNull()
  })
})

describe('findLocalAuthorityBySlug', () => {
  it('finds a council whose slug differs from its LAQM name', () => {
    expect(findLocalAuthorityBySlug('derry-strabane')?.name).toBe(
      'Derry City and Strabane District Council'
    )
  })

  it('returns null for an unknown slug', () => {
    expect(findLocalAuthorityBySlug('not-a-council')).toBeNull()
    expect(findLocalAuthorityBySlug(undefined)).toBeNull()
  })
})

describe('invokeLocalAuthority', () => {
  afterEach(() => jest.restoreAllMocks())

  it('marks the list as unavailable when the LAQM credentials are not set', async () => {
    jest.spyOn(config, 'get').mockReturnValue('')

    await expect(invokeLocalAuthority()).resolves.toEqual({
      data: [],
      _meta: { unavailable: true, reason: 'missing-credentials' }
    })
  })
})
