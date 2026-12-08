import { config } from '~/src/config/config.js'
import { hasDiffusionTubeData } from '~/src/server/common/helpers/laqm-api-client.js'
import {
  LA_NO2_AVAILABLE_SESSION_KEY,
  getLaDataSourceGroups,
  resolveLaNo2DataAvailability
} from '~/src/server/customdataset/la-data-source.js'

jest.mock('~/src/server/common/helpers/laqm-api-client.js', () => ({
  hasDiffusionTubeData: jest.fn()
}))

const NO2 = 'Nitrogen dioxide (NO2)'

function makeRequest(session = {}) {
  const values = {
    selectedpollutant: [NO2],
    Location: 'LocalAuthority',
    selectedLAIDs: '12,34',
    ...session
  }
  return {
    yar: {
      get: jest.fn((key) => values[key]),
      set: jest.fn((key, value) => {
        values[key] = value
      })
    }
  }
}

function setFlags({ journey = true, no2 = true } = {}) {
  jest.spyOn(config, 'get').mockImplementation((key) => {
    const settings = {
      'featureFlags.localAuthorityJourney': journey,
      'featureFlags.localAuthorityNo2Data': no2,
      'laqmApi.defaultYear': 2025
    }
    return settings[key]
  })
}

describe('LA submitted NO2 data source', () => {
  beforeEach(() => {
    jest.restoreAllMocks()
    hasDiffusionTubeData.mockReset().mockResolvedValue(true)
    setFlags()
  })

  it('is shown when NO2 is selected with other pollutants and LA data exists', async () => {
    const request = makeRequest({
      selectedpollutant: ['Ozone (O3)', NO2],
      selectedyear: '1 January to 31 December 2024'
    })

    await resolveLaNo2DataAvailability(request)

    expect(hasDiffusionTubeData).toHaveBeenCalledWith(2024, '12')
    expect(hasDiffusionTubeData).toHaveBeenCalledWith(2024, '34')
    expect(getLaDataSourceGroups(request)).toEqual([
      { category: 'Local authority data', networks: ['LA submitted NO2 data'] }
    ])
  })

  it('checks the default year before a time period is selected', async () => {
    await resolveLaNo2DataAvailability(makeRequest())

    expect(hasDiffusionTubeData).toHaveBeenCalledWith(2025, '12')
  })

  it('checks every year in a range, from the first year with LA data', async () => {
    hasDiffusionTubeData.mockResolvedValue(false)

    await resolveLaNo2DataAvailability(
      makeRequest({
        selectedLAIDs: '12',
        selectedyear: '1 January 2019 to 31 December 2022'
      })
    )

    expect(hasDiffusionTubeData.mock.calls.map(([year]) => year)).toEqual([
      2021, 2022
    ])
  })

  it.each([
    ['NO2 is not selected', { selectedpollutant: ['Ozone (O3)'] }],
    [
      'NOx as NO2 is selected without NO2',
      {
        selectedpollutant: ['Nitrogen oxides as nitrogen dioxide (NOx as NO2)']
      }
    ],
    ['the location is not a local authority', { Location: 'Zone' }],
    ['no local authority IDs are stored', { selectedLAIDs: '' }],
    [
      'the time period is last 7 days',
      {
        selectedyear: '1 December to 7 December 2026',
        TimeSelectionMode: 'last7days'
      }
    ]
  ])('is not shown when %s', async (_name, session) => {
    const request = makeRequest(session)

    await resolveLaNo2DataAvailability(request)

    expect(hasDiffusionTubeData).not.toHaveBeenCalled()
    expect(getLaDataSourceGroups(request)).toEqual([])
  })

  it('is not shown when no LA data matches', async () => {
    hasDiffusionTubeData.mockResolvedValue(false)
    const request = makeRequest()

    await resolveLaNo2DataAvailability(request)

    expect(getLaDataSourceGroups(request)).toEqual([])
  })

  it.each([
    ['localAuthorityNo2Data', { no2: false }],
    ['localAuthorityJourney', { journey: false }]
  ])('does nothing when %s is off', async (_name, flags) => {
    setFlags(flags)
    const request = makeRequest()

    await resolveLaNo2DataAvailability(request)

    expect(hasDiffusionTubeData).not.toHaveBeenCalled()
    expect(request.yar.set).toHaveBeenCalledWith(
      LA_NO2_AVAILABLE_SESSION_KEY,
      false
    )
  })
})
