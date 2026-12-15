import {
  getLocalAuthorityNames,
  findLocalAuthority,
  findLocalAuthorityBySlug,
  getLocalAuthoritySlug,
  toWebsiteUrl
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

describe('findLocalAuthority', () => {
  it('matches ignoring case and surrounding whitespace', () => {
    expect(findLocalAuthority(laResult, '  leeds CITY council ')).toEqual(
      laResult.data[1]
    )
  })

  it('returns null for an unknown, empty or non-string name', () => {
    expect(findLocalAuthority(laResult, 'Leed')).toBeNull()
    expect(findLocalAuthority(laResult, '')).toBeNull()
    expect(findLocalAuthority(laResult, undefined)).toBeNull()
  })

  it('returns null when there is no data', () => {
    expect(findLocalAuthority(null, 'Leeds City Council')).toBeNull()
  })
})

describe('findLocalAuthorityBySlug', () => {
  const birmingham = {
    'LA ID': 18,
    'Local Authority Name': 'Birmingham City Council',
    'LA ONS ID': 'E08000025',
    'General Air Quality Website': 'https://bcc.example/air-quality',
    'Annual Report Website': 'https://bcc.example/reports',
    'AQAP Website': 'bcc.example/aqap'
  }

  it('joins the LAQM record, found by GSS code, with the slug and map centre', () => {
    expect(
      findLocalAuthorityBySlug({ data: [birmingham] }, 'birmingham')
    ).toEqual({
      slug: 'birmingham',
      gssCode: 'E08000025',
      laqmId: 18,
      name: 'Birmingham City Council',
      centre: { lat: 52.484, lng: -1.8814 },
      website: 'https://www.birmingham.gov.uk/',
      annualReportUrl: 'https://bcc.example/reports',
      aqapUrl: 'https://bcc.example/aqap'
    })
  })

  it('leaves out report links LAQM has no web address for', () => {
    const council = findLocalAuthorityBySlug(
      {
        data: [
          {
            ...birmingham,
            'Annual Report Website': 'n/a',
            'AQAP Website': 'Missing'
          }
        ]
      },
      'birmingham'
    )

    expect(council).toMatchObject({
      annualReportUrl: null,
      aqapUrl: null
    })
  })

  it('returns null for an unknown slug or a council LAQM does not list', () => {
    expect(
      findLocalAuthorityBySlug({ data: [birmingham] }, 'nowhere')
    ).toBeNull()
    expect(findLocalAuthorityBySlug({ data: [] }, 'birmingham')).toBeNull()
    expect(findLocalAuthorityBySlug(null, 'birmingham')).toBeNull()
  })
})

describe('getLocalAuthoritySlug', () => {
  it("finds the slug from the record's GSS code", () => {
    expect(getLocalAuthoritySlug({ 'LA ONS ID': 'E08000025' })).toBe(
      'birmingham'
    )
  })

  it('returns null when there is no slug for the record', () => {
    expect(getLocalAuthoritySlug({ 'LA ONS ID': 'E99999999' })).toBeNull()
    expect(getLocalAuthoritySlug({})).toBeNull()
    expect(getLocalAuthoritySlug(null)).toBeNull()
  })
})

describe('toWebsiteUrl', () => {
  it.each([
    ['https://example.gov.uk/air', 'https://example.gov.uk/air'],
    ['  http://example.gov.uk  ', 'http://example.gov.uk'],
    ['bexley.gov.uk', 'https://bexley.gov.uk'],
    ['www.example.gov.uk/air-quality', 'https://www.example.gov.uk/air-quality']
  ])('keeps or completes the address %s', (value, expected) => {
    expect(toWebsiteUrl(value)).toBe(expected)
  })

  it.each([
    'Missing',
    'n/a',
    'This is due to be updated shortly.',
    'javascript:alert(1)',
    '',
    null
  ])('drops %s', (value) => {
    expect(toWebsiteUrl(value)).toBeNull()
  })
})
