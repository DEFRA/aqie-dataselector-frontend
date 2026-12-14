import Joi from 'joi'
import { config } from '~/src/config/config.js'
import { renderNotFound } from '~/src/server/common/helpers/navigation-helpers.js'
import { localAuthorityController } from '~/src/server/local-authority/controller.js'

const configureRoutes = (server) => {
  if (!config.get('featureFlags.localAuthorityJourney')) {
    return
  }

  server.route({
    method: 'GET',
    path: '/local-authority/{slug}',
    options: {
      validate: {
        params: Joi.object({
          slug: Joi.string()
            .pattern(/^[a-z0-9-]{1,100}$/)
            .required()
        }),
        // A malformed slug is just an unknown council, so show the same page.
        failAction: (_request, h) => renderNotFound(h).takeover()
      }
    },
    ...localAuthorityController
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
