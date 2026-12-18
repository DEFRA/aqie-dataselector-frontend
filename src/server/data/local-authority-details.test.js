import { localAuthorityDetails } from '~/src/server/data/local-authority-details.js'
import { nearbyStationsPayloadSchema } from '~/src/server/map/schema.js'

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
// E = England, N = Northern Ireland, S = Scotland, W = Wales.
const GSS_CODE_PATTERN = /^[ENSW]\d{8}$/

describe('local authority details', () => {
  it('gives every GSS code a slug, an https website and a centre the map accepts', () => {
    const invalid = Object.entries(localAuthorityDetails)
      .filter(
        ([gssCode, la]) =>
          !GSS_CODE_PATTERN.test(gssCode) ||
          !SLUG_PATTERN.test(la.slug) ||
          !la.website.startsWith('https://') ||
          nearbyStationsPayloadSchema.validate(la.centre).error
      )
      .map(([gssCode]) => gssCode)

    expect(invalid).toEqual([])
  })

  it('has no duplicate slugs', () => {
    const slugs = Object.values(localAuthorityDetails).map((la) => la.slug)

    expect(new Set(slugs).size).toBe(slugs.length)
  })
})
