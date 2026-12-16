/**
 * Regenerates src/server/data/local-authority-details.js, the URL slug and map
 * centre and homepage for every local authority in the LAQM list, keyed by ONS
 * GSS code. The council's name, LAQM ID and links are not stored: they come
 * from LAQM when the page is shown. The homepage is only for councils whose
 * LAQM links are missing or not web addresses.
 *
 * Usage: node scripts/build-local-authority-details.js <laqm-local-authorities.json>
 *
 * The input is the saved response of the LAQM getLocalAuthorities endpoint,
 * which lists each council's "LA ONS ID". The endpoint needs the API key,
 * partner ID and a custom User-Agent header, for example:
 *   curl -A aqie-dataselector-frontend -H "X-API-Key: $LAQMAPIKEY" \
 *     -H "X-API-PartnerId: $LAQMAPIPARTNERID" \
 *     https://www.laqmportal.co.uk/xapi/getLocalAuthorities/json
 *
 * Sources, all joined on the GSS code:
 * - GOV.UK "Find your local council" list: the slug and homepage.
 * - ONS Local Authority Districts (UK): a centre point.
 * GSS_OVERRIDES covers GOV.UK slugs whose GSS code ONS has since replaced. The
 * script fails, listing them, if any LAQM council has no slug or centre.
 */
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
// A dev-only script, not shipped with the app, so a devDependency is fine.
// eslint-disable-next-line n/no-unpublished-import
import * as prettier from 'prettier'

const GOVUK_LOCAL_AUTHORITIES_URL =
  'https://raw.githubusercontent.com/alphagov/local-links-manager/main/data/local-authorities.csv'
// Swap for a newer LAD_*_UK_* service when ONS publishes one; update ONS_GSS_FIELD to match.
const ONS_LAD_URL =
  'https://services1.arcgis.com/ESMARspQHYMw9BZ9/arcgis/rest/services/LAD_MAY_2025_UK_BUC/FeatureServer/0/query?where=1%3D1&outFields=LAD25CD,LAT,LONG&returnGeometry=false&f=json'
const ONS_GSS_FIELD = 'LAD25CD'

// GOV.UK tier_id 1 is county councils; LAQM is run by district and unitary councils.
const COUNTY_TIER = '1'
const COORDINATE_DECIMALS = 4

// GOV.UK slug -> council website, where GOV.UK's homepage is out of date.
const WEBSITE_OVERRIDES = {
  'neath-port-talbot': 'https://www.npt.gov.uk/'
}

// GOV.UK slug -> current ONS GSS code, where GOV.UK still has a code ONS has
// since replaced after a boundary change or recoding.
const GSS_OVERRIDES = {
  barnsley: 'E08000038',
  fife: 'S12000047',
  glasgow: 'S12000049',
  'north-lanarkshire': 'S12000050',
  'north-yorkshire': 'E06000065',
  'perth-and-kinross': 'S12000048',
  sheffield: 'E08000039',
  somerset: 'E06000066'
}

const outputPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../src/server/data/local-authority-details.js'
)

/** Parses CSV with quoted fields, as published by local-links-manager. */
function parseCsv(text) {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const char = text[i]
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') {
        field += '"'
        i++
      } else if (char === '"') {
        quoted = false
      } else {
        field += char
      }
    } else if (char === '"') {
      quoted = true
    } else if (char === ',') {
      row.push(field)
      field = ''
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') {
        i++
      }
      row.push(field)
      rows.push(row)
      row = []
      field = ''
    } else {
      field += char
    }
  }
  if (field || row.length) {
    row.push(field)
    rows.push(row)
  }
  const [header, ...records] = rows.filter((r) => r.some(Boolean))
  return records.map((r) =>
    Object.fromEntries(header.map((key, i) => [key, r[i] ?? '']))
  )
}

async function fetchOk(url) {
  const response = await fetch(url)
  if (!response.ok) {
    throw new Error(`${url} returned ${response.status}`)
  }
  return response
}

async function loadGovukCouncils() {
  const csv = await (await fetchOk(GOVUK_LOCAL_AUTHORITIES_URL)).text()
  return parseCsv(csv).filter((council) => council.tier_id !== COUNTY_TIER)
}

async function loadOnsCentres() {
  const body = await (await fetchOk(ONS_LAD_URL)).json()
  if (!Array.isArray(body.features) || body.exceededTransferLimit) {
    throw new Error('Unexpected or truncated response from ONS')
  }
  return new Map(
    body.features.map(({ attributes }) => [
      attributes[ONS_GSS_FIELD],
      {
        lat: Number(attributes.LAT.toFixed(COORDINATE_DECIMALS)),
        lng: Number(attributes.LONG.toFixed(COORDINATE_DECIMALS))
      }
    ])
  )
}

/** The LAQM councils' GSS codes, from the saved getLocalAuthorities response. */
async function loadLaqmCouncils(file) {
  const body = JSON.parse(await readFile(file, 'utf8'))
  const rows = Array.isArray(body) ? body : body.data
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error(`${file} has no local authorities in it`)
  }
  return rows.map((row) => ({
    name: row['Local Authority Name'],
    gssCode: row['LA ONS ID']
  }))
}

/**
 * GOV.UK still lists some homepages as http://; every council site serves
 * https://, and most redirect http:// to it anyway.
 */
function websiteFor(council) {
  const website = WEBSITE_OVERRIDES[council.slug] ?? council.homepage_url
  return website.replace(/^http:\/\//, 'https://')
}

async function renderModule(details) {
  const source = `// Generated by scripts/build-local-authority-details.js - do not edit by hand.
// Keyed by the council's ONS GSS code, the same as the LAQM "LA ONS ID" and
// postcodes.io's codes.admin_district. slug and website are from GOV.UK's
// "Find your local council" list; centre is from the ONS Local Authority
// Districts (UK) dataset.
export const localAuthorityDetails = ${JSON.stringify(details)}
`
  const options = await prettier.resolveConfig(outputPath)
  return prettier.format(source, { ...options, filepath: outputPath })
}

async function main() {
  const [laqmFile] = process.argv.slice(2)
  if (!laqmFile) {
    throw new Error(
      'Usage: node scripts/build-local-authority-details.js <laqm-local-authorities.json>'
    )
  }

  const laqmCouncils = await loadLaqmCouncils(laqmFile)
  const [govukCouncils, onsCentres] = await Promise.all([
    loadGovukCouncils(),
    loadOnsCentres()
  ])
  const govukByGssCode = new Map(
    govukCouncils.map((council) => [
      GSS_OVERRIDES[council.slug] ?? council.gss,
      council
    ])
  )

  const problems = []
  const details = {}
  for (const { name, gssCode } of laqmCouncils.sort((a, b) =>
    a.gssCode.localeCompare(b.gssCode)
  )) {
    const council = govukByGssCode.get(gssCode)
    const centre = onsCentres.get(gssCode)
    if (!council) {
      problems.push(`No GOV.UK council for "${name}" (${gssCode})`)
    } else if (!centre) {
      problems.push(`No ONS centre point for "${name}" (${gssCode})`)
    } else if (!websiteFor(council)) {
      problems.push(`No website for "${name}" (${gssCode})`)
    } else if (details[gssCode]) {
      problems.push(`${gssCode} is listed more than once in LAQM ("${name}")`)
    } else {
      details[gssCode] = {
        slug: council.slug,
        website: websiteFor(council),
        centre
      }
    }
  }

  const slugs = Object.values(details).map((entry) => entry.slug)
  for (const slug of new Set(slugs)) {
    if (slugs.indexOf(slug) !== slugs.lastIndexOf(slug)) {
      problems.push(`More than one LAQM council matches GOV.UK slug "${slug}"`)
    }
  }

  if (problems.length) {
    throw new Error(
      `Fix these, usually with GSS_OVERRIDES or WEBSITE_OVERRIDES:\n${problems.join('\n')}`
    )
  }

  await writeFile(outputPath, await renderModule(details))
  process.stdout.write(
    `Wrote ${Object.keys(details).length} local authorities to ${path.relative(process.cwd(), outputPath)}\n`
  )
}

try {
  await main()
} catch (error) {
  const cause = error.cause?.message ? ` (${error.cause.message})` : ''
  process.stderr.write(`${error.message}${cause}\n`)
  process.exitCode = 1
}
