import { localAuthorityDetails } from '~/src/server/data/local-authority-details.js'
import { nearbyStationsPayloadSchema } from '~/src/server/map/schema.js'

const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/
// E = England, N = Northern Ireland, S = Scotland, W = Wales.
const GSS_CODE_PATTERN = /^[ENSW]\d{8}$/

describe('local authority details', () => {
  it('gives every council a slug, a GSS code, an https website and a centre the map accepts', () => {
    const invalid = localAuthorityDetails
      .filter(
        (la) =>
          !SLUG_PATTERN.test(la.slug) ||
          !GSS_CODE_PATTERN.test(la.gssCode) ||
          !la.website.startsWith('https://') ||
          nearbyStationsPayloadSchema.validate(la.centre).error
      )
      .map((la) => la.name)

    expect(invalid).toEqual([])
  })

  it('has no duplicate slugs, GSS codes or names', () => {
    const slugs = localAuthorityDetails.map((la) => la.slug)
    const gssCodes = localAuthorityDetails.map((la) => la.gssCode)
    const names = localAuthorityDetails.map((la) => la.name.toLowerCase())

    expect(new Set(slugs).size).toBe(slugs.length)
    expect(new Set(gssCodes).size).toBe(gssCodes.length)
    expect(new Set(names).size).toBe(names.length)
  })
})
