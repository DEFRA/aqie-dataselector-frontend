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
  it('shows the generic problem-with-the-service content', () => {
    const $ = render()

    expect($('h1').text()).toBe(english.errorpages.texts_500.a)
    expect($('body').text()).toContain(english.errorpages.texts_500.b)
  })

  it('never shows a raw API error message, even if one is passed in', () => {
    const $ = render({
      apiErrorMessage: 'MongoServerError: connection refused'
    })

    expect($('body').text()).not.toContain('MongoServerError')
  })
})
