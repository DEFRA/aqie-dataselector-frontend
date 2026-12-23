/**
 * @jest-environment jsdom
 */
import {
  mountLocalAuthorityAutocomplete,
  enhanceLocalAuthoritySelect
} from './local-authority-autocomplete.js'

describe('local authority autocomplete', () => {
  const names = ['Birmingham City Council', 'Leeds City Council']
  let accessibleAutocomplete

  beforeEach(() => {
    jest.useFakeTimers()
    document.body.innerHTML = ''
    accessibleAutocomplete = jest.fn(({ element, id, name }) => {
      element.innerHTML = `<input id="${id}" name="${name}"><ul class="autocomplete__menu"></ul>`
    })
    globalThis.accessibleAutocomplete = accessibleAutocomplete
  })

  afterEach(() => {
    jest.useRealTimers()
    delete globalThis.accessibleAutocomplete
  })

  describe('mountLocalAuthorityAutocomplete', () => {
    const mount = (extra = {}) => {
      const container = document.createElement('div')
      document.body.append(container)
      const mounted = mountLocalAuthorityAutocomplete({
        container,
        id: 'la',
        name: 'localAuthority',
        names,
        ...extra
      })
      return { container, mounted }
    }

    test('does nothing and returns false when the library is not loaded', () => {
      delete globalThis.accessibleAutocomplete

      const { container, mounted } = mount()

      expect(mounted).toBe(false)
      expect(container.innerHTML).toBe('')
    })

    test('suggests after 3 characters, without autoselecting', () => {
      mount()

      expect(accessibleAutocomplete).toHaveBeenCalledWith(
        expect.objectContaining({
          minLength: 3,
          autoselect: false,
          confirmOnBlur: false
        })
      )
    })

    test('filters the names by what was typed, after the delay', () => {
      mount()
      const { source } = accessibleAutocomplete.mock.calls[0][0]
      const populateResults = jest.fn()

      source('LEED', populateResults)
      expect(populateResults).not.toHaveBeenCalled()
      jest.advanceTimersByTime(1000)

      expect(populateResults).toHaveBeenCalledWith(['Leeds City Council'])
    })

    test('only answers the latest query', () => {
      mount()
      const { source } = accessibleAutocomplete.mock.calls[0][0]
      const first = jest.fn()
      const second = jest.fn()

      source('bir', first)
      source('lee', second)
      jest.advanceTimersByTime(1000)

      expect(first).not.toHaveBeenCalled()
      expect(second).toHaveBeenCalledWith(['Leeds City Council'])
    })

    test('hides the menu while typing and calls onInput', () => {
      const onInput = jest.fn()
      const { container } = mount({ onInput })

      container.querySelector('#la').dispatchEvent(new Event('input'))

      expect(container.querySelector('.autocomplete__menu').style.display).toBe(
        'none'
      )
      expect(onInput).toHaveBeenCalled()
    })

    test('closes the menu once a suggestion is chosen', () => {
      const { container } = mount()
      const { onConfirm } = accessibleAutocomplete.mock.calls[0][0]

      onConfirm('Leeds City Council')
      jest.advanceTimersByTime(50)

      expect(container.querySelector('.autocomplete__menu').style.display).toBe(
        'none'
      )
    })
  })

  describe('enhanceLocalAuthoritySelect', () => {
    const renderSelect = () => {
      document.body.innerHTML = `
        <select id="local-authority" name="localAuthority">
          <option value="">Select a local authority</option>
          <option value="Birmingham City Council">Birmingham City Council</option>
          <option value="Leeds City Council" selected>Leeds City Council</option>
        </select>`
      return document.querySelector('select')
    }

    test('replaces the select with an input that keeps its id and name', () => {
      const select = renderSelect()

      expect(enhanceLocalAuthoritySelect(select)).toBe(true)

      expect(document.querySelector('select')).toBeNull()
      const input = document.querySelector('input')
      expect(input.closest('.govuk-body')).not.toBeNull()
      expect(input.id).toBe('local-authority')
      expect(input.name).toBe('localAuthority')
      expect(accessibleAutocomplete).toHaveBeenCalledWith(
        expect.objectContaining({
          defaultValue: 'Leeds City Council',
          inputClasses: undefined
        })
      )
    })

    test('keeps the error message, its styling and a name that is not in the list', () => {
      document.body.innerHTML = `
        <select id="local-authority" name="localAuthority"
          class="govuk-select govuk-select--error"
          aria-describedby="local-authority-error" data-default-value="Leed">
          <option value="">Select a local authority</option>
          <option value="Leeds City Council">Leeds City Council</option>
        </select>`
      accessibleAutocomplete.mockImplementation(({ element, id }) => {
        element.innerHTML = `<input id="${id}" aria-describedby="${id}__assistiveHint">`
      })

      enhanceLocalAuthoritySelect(document.querySelector('select'))

      expect(accessibleAutocomplete).toHaveBeenCalledWith(
        expect.objectContaining({
          defaultValue: 'Leed',
          inputClasses: 'govuk-input--error'
        })
      )
      expect(
        document.querySelector('input').getAttribute('aria-describedby')
      ).toBe('local-authority__assistiveHint local-authority-error')
    })

    test('leaves the select alone when the library is not loaded', () => {
      delete globalThis.accessibleAutocomplete
      const select = renderSelect()

      expect(enhanceLocalAuthoritySelect(select)).toBe(false)

      expect(document.querySelector('select')).toBe(select)
    })
  })
})
