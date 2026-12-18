import Joi from 'joi'
import { config } from '~/src/config/config.js'
import { renderNotFound } from '~/src/server/common/helpers/navigation-helpers.js'
import {
  localAuthorityController,
  localAuthorityReportsController
} from '~/src/server/local-authority/controller.js'

const configureRoutes = (server) => {
  if (!config.get('featureFlags.localAuthorityJourney')) {
    return
  }

  const validate = {
    params: Joi.object({
      slug: Joi.string()
        .pattern(/^[a-z0-9-]{1,100}$/)
        .required()
    }),
    // A malformed slug is just an unknown council, so show the same page.
    failAction: (_request, h) => renderNotFound(h).takeover()
  }

  server.route({
    method: 'GET',
    path: '/local-authority/{slug}',
    options: { validate },
    ...localAuthorityController
  })

  server.route({
    method: 'GET',
    path: '/local-authority/{slug}/air-pollution-reports',
    options: { validate },
    ...localAuthorityReportsController
  })
}

const localAuthority = {
  plugin: {
    name: 'local-authority',
    register: (server) => {
      configureRoutes(server)
    }
  }
}

export { localAuthority, configureRoutes }
