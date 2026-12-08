import { config } from '~/src/config/config.js'
import { catchProxyFetchError } from '~/src/server/common/helpers/catch-proxy-fetch-error.js'
import {
  getDiffusionTubeData,
  hasDiffusionTubeData
} from '~/src/server/common/helpers/laqm-api-client.js'

jest.mock('~/src/server/common/helpers/catch-proxy-fetch-error.js', () => ({
  catchProxyFetchError: jest.fn()
}))

describe('laqm-api-client', () => {
  beforeEach(() => {
    catchProxyFetchError.mockReset()
    jest.spyOn(config, 'get').mockImplementation((key) =>
      key === 'laqmApi'
        ? {
            baseUrl: 'https://laqm.example/',
            apiKey: 'test-key',
            partnerId: '1035',
            timeoutMs: 15000
          }
        : undefined
    )
  })

  afterEach(() => jest.restoreAllMocks())

  it('calls the diffusion tube endpoint with credentials headers', async () => {
    catchProxyFetchError.mockResolvedValue([200, { data: [{}] }])

    await getDiffusionTubeData(2024, 12, 1, 1)

    const [url, options] = catchProxyFetchError.mock.calls[0]
    expect(url).toBe(
      'https://laqm.example/xapi/getSingleDTDataByYear/2024/12/1/1/json'
    )
    expect(options.headers).toMatchObject({
      'X-API-Key': 'test-key',
      'X-API-PartnerId': '1035'
    })
  })

  it('rejects non-numeric path parameters', () => {
    expect(() => getDiffusionTubeData('2024/../x', 12)).toThrow('Invalid year')
  })

  it('reports data available only when rows are returned', async () => {
    catchProxyFetchError.mockResolvedValueOnce([200, { data: [{ id: 1 }] }])
    catchProxyFetchError.mockResolvedValueOnce([200, { data: [] }])

    await expect(hasDiffusionTubeData(2024, 12)).resolves.toBe(true)
    await expect(hasDiffusionTubeData(2024, 12)).resolves.toBe(false)
  })

  it('treats a failed request as no data', async () => {
    catchProxyFetchError.mockResolvedValue([new Error('boom')])

    await expect(hasDiffusionTubeData(2024, 12)).resolves.toBe(false)
  })

  it('does not call the API without credentials', async () => {
    config.get.mockImplementation(() => ({
      baseUrl: 'https://laqm.example',
      apiKey: '',
      partnerId: '',
      timeoutMs: 1
    }))

    await expect(hasDiffusionTubeData(2024, 12)).resolves.toBe(false)
    expect(catchProxyFetchError).not.toHaveBeenCalled()
  })
})
