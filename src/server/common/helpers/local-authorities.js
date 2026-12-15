import { localAuthorityDetails } from '~/src/server/data/local-authority-details.js'

const BARE_DOMAIN_PATTERN = /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/\S*)?$/i

const gssCodeBySlug = new Map(
  Object.entries(localAuthorityDetails).map(([gssCode, { slug }]) => [
    slug,
    gssCode
  ])
)

function getLocalAuthorityNames(laResult) {
  if (Array.isArray(laResult?.data)) {
    return laResult.data
      .map((item) => item['Local Authority Name'])
      .filter(Boolean)
  }
  return []
}

/** The matching entry for a name, ignoring case and surrounding whitespace. */
function findLocalAuthority(laResult, name) {
  if (!Array.isArray(laResult?.data) || typeof name !== 'string') {
    return null
  }
  const wanted = name.toLowerCase().trim()
  return (
    laResult.data.find(
      (item) => item['Local Authority Name']?.toLowerCase().trim() === wanted
    ) ?? null
  )
}

/**
 * The landing page slug for a LAQM local authority record, found by its GSS
 * code, or null when we hold no slug for it.
 * @param {object|null|undefined} localAuthority an entry from the LAQM list
 * @returns {string|null}
 */
function getLocalAuthoritySlug(localAuthority) {
  return localAuthorityDetails[localAuthority?.['LA ONS ID']]?.slug ?? null
}

/**
 * A web address LAQM holds for a council, or null when it isn't one. The
 * councils type these in, so some are bare domains ("bexley.gov.uk") or text
 * such as "Missing" or "n/a".
 * @param {unknown} value
 * @returns {string|null}
 */
function toWebsiteUrl(value) {
  if (typeof value !== 'string') {
    return null
  }
  const text = value.trim()
  const candidate = BARE_DOMAIN_PATTERN.test(text) ? `https://${text}` : text
  try {
    const { protocol } = new URL(candidate)
    return protocol === 'https:' || protocol === 'http:' ? candidate : null
  } catch {
    return null
  }
}

/**
 * The landing page details for a GOV.UK local authority slug: the LAQM record,
 * found by GSS code, with the slug's map centre and the council's homepage as
 * its website. The report links are LAQM's, or null where it has no web
 * address for them. Null when the slug isn't one we hold, or LAQM has no
 * council with its GSS code.
 * @param {{data?: object[]}|null|undefined} laResult the LAQM local authority list
 * @param {unknown} slug
 */
function findLocalAuthorityBySlug(laResult, slug) {
  const gssCode = gssCodeBySlug.get(slug)
  const record = Array.isArray(laResult?.data)
    ? laResult.data.find((item) => item['LA ONS ID'] === gssCode)
    : null
  if (!gssCode || !record) {
    return null
  }
  const {
    slug: knownSlug,
    centre,
    website: homepage
  } = localAuthorityDetails[gssCode]
  return {
    slug: knownSlug,
    gssCode,
    laqmId: record['LA ID'],
    name: record['Local Authority Name'],
    centre,
    website: homepage,
    annualReportUrl: toWebsiteUrl(record['Annual Report Website']),
    aqapUrl: toWebsiteUrl(record['AQAP Website'])
  }
}

export {
  getLocalAuthorityNames,
  findLocalAuthority,
  findLocalAuthorityBySlug,
  getLocalAuthoritySlug,
  toWebsiteUrl
}
