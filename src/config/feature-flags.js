// Feature flag schema, kept apart from config.js to keep that file small.
// Each flag is off unless its env var is explicitly set to true.
export const featureFlags = {
  viewGraphSummary: {
    doc: 'Show the view graph and pollutant summary CTA on station detail pages and serve its destination page. Off unless explicitly enabled for the environment',
    format: Boolean,
    default: false,
    env: 'VIEW_GRAPH_SUMMARY_ENABLED'
  },
  viewDaqiTab: {
    doc: 'Show the DAQI tab on station detail pages, make it the default view and serve its routes. Off unless explicitly enabled for the environment',
    format: Boolean,
    default: false,
    env: 'VIEW_DAQI_TAB_ENABLED'
  },
  searchOnMap: {
    doc: 'Show the "Search on a map" link on the hub page. Off unless explicitly enabled for the environment, and only shown when MAPS_FRONT_END_URL is also set',
    format: Boolean,
    default: false,
    env: 'SEARCH_ON_MAP_ENABLED'
  },
  mapInDataselector: {
    doc: 'Serve the air quality map from this service (/map and its /api routes) instead of linking to aqie-maps-frontend. Off unless explicitly enabled for the environment',
    format: Boolean,
    default: false,
    env: 'MAP_IN_DATASELECTOR_ENABLED'
  },
  mapForecasts: {
    doc: 'Fetch forecasts for the map from the upstream forecast API. While off, /api/forecasts returns an empty list and the map shows no forecast data',
    format: Boolean,
    default: false,
    env: 'MAP_FORECASTS_ENABLED'
  },
  localAuthorityJourney: {
    doc: 'Show the local authority journey pages, search option and wording. Off unless explicitly enabled for the environment',
    format: Boolean,
    default: false,
    env: 'LOCAL_AUTHORITY_JOURNEY_ENABLED'
  },
  localAuthorityNo2Data: {
    doc: 'Include local authority NO2 data in custom selections and downloads. Enable only with localAuthorityJourney. Off unless explicitly enabled for the environment',
    format: Boolean,
    default: false,
    env: 'LOCAL_AUTHORITY_NO2_DATA_ENABLED'
  },
  showWarning: {
    doc: 'Show warning messages on the hub page. Off unless explicitly enabled for the environment',
    format: Boolean,
    default: false,
    env: 'SHOW_WARNING'
  },
  warningText: {
    doc: 'The text to display in the warning message on the hub page. Only used if showWarning is enabled.',
    format: String,
    default: '',
    env: 'WARNING_TEXT'
  }
}
