const SERVICE_NAME = 'Get air pollution data'
const problemtitle = 'There is a problem'
const hubTexts = {
  a: 'Find monitoring stations by location',
  b: 'View and download data by town or postcode',
  c: 'Create a custom dataset',
  d: 'View and download data by pollutant, year and location',
  e: 'Search on a map'
}
export const englishNew = {
  home: {
    pageTitle: SERVICE_NAME,
    heading: 'This is a private beta',
    subheading: ' Related content',
    buttonText: 'Start now',
    texts: {
      a: 'Use this service to view and download air pollution data from monitoring networks across the UK.',
      b: 'To get air pollution data, you can:',
      c: 'find monitoring stations by location',
      d: 'create a custom dataset'
    }
  },
  hub: {
    pageTitle: SERVICE_NAME,
    heading: 'Welcome to the Air Quality Hub',
    subheading: 'Explore air quality data and insights',
    buttonText: 'Get Started',
    texts: hubTexts,
    // Used while featureFlags.localAuthorityJourney is on. The prototype has no
    // description under this link, so b is empty
    localAuthorityTexts: {
      ...hubTexts,
      a: 'Search by town, postcode or local authority',
      b: ''
    }
  },
  custom: {
    pageTitle: SERVICE_NAME,
    heading: 'Create a custom dataset',
    subheading: 'Explore air quality data and insights',
    buttonText: 'Get Started',
    texts: {
      a: 'Clear selections',
      b: 'Pollutant',
      c: 'Add',
      d: 'View',
      e: ' Data sources',
      f: 'Time period',
      g: 'None selected',
      h: 'time period',
      i: 'Location',
      j: 'location',
      k: 'Continue',
      l: 'pollutant',
      m: 'Any',
      n: 'Change',

      datasource: 'Near real-time data from Defra',
      datasource1: 'Automatic Urban and Rural Network (AURN)',
      datasource2: 'Other data from Defra',
      datasource3: 'UK Urban NO2 Network'
    },
    errorText: {
      uk: {
        fields: {
          title: problemtitle,

          text: 'Select an option before continuing'
        }
      },
      ni: {
        fields: {
          title: problemtitle,
          list: {
            text: 'Enter a town or postcode using only numbers and letters'
          }
        }
      }
    }
  }
}
