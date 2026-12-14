/**
 * Regenerates src/server/data/local-authority-details.js, the GOV.UK slug,
 * ONS GSS code, website and map centre for every local authority in the LAQM
 * list.
 *
 * Usage: node scripts/build-local-authority-details.js <laqm-names.txt>
 *
 * The LAQM API only accepts requests from allowlisted addresses, so the names
 * are read from a file (one per line), e.g. the values of the local authority
 * dropdown on /search-location in an environment where LAQM is reachable.
 *
 * Sources, joined on the ONS GSS code wherever possible:
 * - GOV.UK "Find your local council" list: slug, website and GSS code.
 * - ONS Local Authority Districts (UK): a centre point for each GSS code.
 * LAQM names are matched to GOV.UK names, with NAME_OVERRIDES for the few that
 * differ by more than wording like "Council" or "London Borough of", and
 * GSS_OVERRIDES where GOV.UK has an out-of-date GSS code. WEBSITE_OVERRIDES
 * fixes out-of-date homepages. The script fails, listing them, if any LAQM name
 * can't be matched to a slug, website and centre.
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

// LAQM name -> GOV.UK slug, where normalising the names isn't enough.
const NAME_OVERRIDES = {
  'Armagh Banbridge and Craigavon District Council':
    'armagh-banbridge-craigavon',
  'Comhairle nan Eilean Siar (Formerly Western Isles Council)': 'eilean-siar',
  'Corporation of the City of London': 'city-of-london',
  'Derby City Council': 'derby',
  'Isles of Scilly - Council of the': 'isles-of-scilly',
  'Kingston-upon-Hull City Council': 'kingston-upon-hull',
  'Lisburn City and Castlereagh District Council': 'lisburn-castlereagh',
  'Neath & Port Talbot County Borough Council': 'neath-port-talbot',
  'Rhondda-Cynon-Taff Council': 'rhondda-cynon-taff',
  'Richmond - London Borough of': 'richmond-upon-thames',
  'Southend Borough Council': 'southend-on-sea',
  'St Albans District Council': 'st-albans',
  'Swansea City and County Council': 'swansea'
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

// GOV.UK slug -> council website, where GOV.UK's homepage is out of date.
const WEBSITE_OVERRIDES = {
  'neath-port-talbot': 'https://www.npt.gov.uk/'
}

// Wording that varies between the two lists without changing which council it is.
const GENERIC_WORDS = [
  'london borough of',
  'royal borough of',
  'borough council of',
  'borough of',
  'county borough council',
  'metropolitan borough council',
  'metropolitan district council',
  'metropolitan council',
  'district council',
  'borough council',
  'city council',
  'county council',
  'council',
  'city of',
  'the'
]
const GENERIC_WORDS_PATTERN = new RegExp(
  `\\b(${GENERIC_WORDS.join('|')})\\b`,
  'g'
)

const outputPath = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../src/server/data/local-authority-details.js'
)

function normaliseName(name) {
  return name
    .toLowerCase()
    .replaceAll('&', ' and ')
    .replaceAll(/[^a-z0-9]+/g, ' ')
    .replaceAll(GENERIC_WORDS_PATTERN, ' ')
    .replaceAll(/\s+/g, ' ')
    .trim()
}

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

function matchCouncils(laqmNames, govukCouncils) {
  const bySlug = new Map(govukCouncils.map((c) => [c.slug, c]))
  const byNormalisedName = new Map()
  for (const council of govukCouncils) {
    const key = normaliseName(council.name)
    byNormalisedName.set(key, [...(byNormalisedName.get(key) ?? []), council])
  }

  const matched = []
  const unmatched = []
  for (const name of laqmNames) {
    const overrideSlug = NAME_OVERRIDES[name]
    const candidates = overrideSlug
      ? [bySlug.get(overrideSlug)].filter(Boolean)
      : (byNormalisedName.get(normaliseName(name)) ?? [])
    if (candidates.length === 1) {
      matched.push({ name, council: candidates[0] })
    } else {
      unmatched.push(name)
    }
  }
  return { matched, unmatched }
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
// name is the LAQM name; slug and website are from GOV.UK's "Find your local
// council" list; gssCode is the ONS code for the council, the same as
// postcodes.io's codes.admin_district; centre is from the ONS Local Authority
// Districts (UK) dataset.
export const localAuthorityDetails = ${JSON.stringify(details)}
`
  const options = await prettier.resolveConfig(outputPath)
  return prettier.format(source, { ...options, filepath: outputPath })
}

async function main() {
  const [namesFile] = process.argv.slice(2)
  if (!namesFile) {
    throw new Error(
      'Usage: node scripts/build-local-authority-details.js <laqm-names.txt>'
    )
  }

  const laqmNames = [
    ...new Set(
      (await readFile(namesFile, 'utf8'))
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
    )
  ]
  const [govukCouncils, onsCentres] = await Promise.all([
    loadGovukCouncils(),
    loadOnsCentres()
  ])

  const { matched, unmatched } = matchCouncils(laqmNames, govukCouncils)
  const problems = unmatched.map((name) => `No GOV.UK council for "${name}"`)

  const details = matched
    .map(({ name, council }) => {
      const gssCode = GSS_OVERRIDES[council.slug] ?? council.gss
      return {
        name,
        slug: council.slug,
        gssCode,
        website: websiteFor(council),
        centre: onsCentres.get(gssCode) ?? null
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name))

  for (const entry of details) {
    if (!entry.centre) {
      problems.push(
        `No ONS centre point for "${entry.name}" (add to GSS_OVERRIDES)`
      )
    }
    if (!entry.website) {
      problems.push(`No website for "${entry.name}"`)
    }
  }
  const slugs = details.map((entry) => entry.slug)
  for (const slug of new Set(slugs)) {
    if (slugs.indexOf(slug) !== slugs.lastIndexOf(slug)) {
      problems.push(`More than one LAQM name matches GOV.UK slug "${slug}"`)
    }
  }

  if (problems.length) {
    throw new Error(
      `Fix these, usually with NAME_OVERRIDES or GSS_OVERRIDES:\n${problems.join('\n')}`
    )
  }

  await writeFile(outputPath, await renderModule(details))
  process.stdout.write(
    `Wrote ${details.length} local authorities to ${path.relative(process.cwd(), outputPath)}\n`
  )
}

try {
  await main()
} catch (error) {
  const cause = error.cause?.message ? ` (${error.cause.message})` : ''
  process.stderr.write(`${error.message}${cause}\n`)
  process.exitCode = 1
}
