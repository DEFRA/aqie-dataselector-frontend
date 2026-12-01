import path from 'node:path'
import nunjucks from 'nunjucks'
import * as cheerio from 'cheerio'

import { english } from '~/src/server/data/en/homecontent.js'

const templates = path.resolve(process.cwd(), 'src/server/common/templates')

function render(context = {}) {
  const env = nunjucks.configure([templates], {
    autoescape: true,
    noCache: true
  })
  return cheerio.load(
    env.render('partials/error-500.njk', {
      content: english.errorpages,
      ...context
    })
  )
}

describe('error-500.njk', () => {
  it('shows the API error message under the heading when one is given', () => {
    const $ = render({ apiErrorMessage: 'Monitoring data unavailable' })

    expect($('h1').text()).toBe(english.errorpages.texts_500.a)
    expect($('[data-testid="api-error-message"]').text()).toBe(
      'Monitoring data unavailable'
    )
  })

  it('shows only the generic text when there is no API message', () => {
    const $ = render()

    expect($('[data-testid="api-error-message"]')).toHaveLength(0)
    expect($('body').text()).toContain(english.errorpages.texts_500.b)
  })

  it('escapes HTML in the API message', () => {
    const $ = render({ apiErrorMessage: '<script>alert(1)</script>' })

    expect($('script')).toHaveLength(0)
    expect($('[data-testid="api-error-message"]').text()).toBe(
      '<script>alert(1)</script>'
    )
  })
})
