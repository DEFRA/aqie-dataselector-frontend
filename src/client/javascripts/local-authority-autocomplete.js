const MIN_QUERY_LENGTH = 3
const SOURCE_DELAY_MS = 1000
const MENU_CLOSE_DELAY_MS = 50
const ARIA_DESCRIBEDBY = 'aria-describedby'
const SELECT_ERROR_CLASS = 'govuk-select--error'
const INPUT_ERROR_CLASS = 'govuk-input--error'

/**
 * Autocomplete behaviour shared by every local authority field: suggestions
 * appear once three characters are typed, after a short delay, and the menu
 * closes once a suggestion is chosen.
 */

function getMenu(container) {
  return container.querySelector('.autocomplete__menu')
}

function createSource(names, container) {
  let debounceTimer = null
  return (query, populateResults) => {
    clearTimeout(debounceTimer)
    debounceTimer = setTimeout(() => {
      const q = (query || '').toLowerCase()
      populateResults(
        names.filter((name) => String(name).toLowerCase().includes(q))
      )
      // The menu is hidden while typing; show it once results are in
      setTimeout(() => getMenu(container)?.style.removeProperty('display'), 0)
    }, SOURCE_DELAY_MS)
  }
}

/**
 * Mounts the accessible autocomplete into `container`. Returns false, leaving
 * the container untouched, when the library is not available.
 * @param {object} options
 * @param {HTMLElement} options.container
 * @param {string} options.id
 * @param {string} options.name
 * @param {string[]} options.names
 * @param {string} [options.ariaLabelledBy]
 * @param {string} [options.defaultValue]
 * @param {string} [options.describedBy] ids, such as an error message's, the
 *   input is described by as well as the autocomplete's own hint
 * @param {string} [options.inputClasses] extra classes for the input
 * @param {() => void} [options.onInput]
 * @returns {boolean}
 */
function mountLocalAuthorityAutocomplete({
  container,
  id,
  name,
  names,
  ariaLabelledBy,
  defaultValue,
  describedBy,
  inputClasses,
  onInput
}) {
  if (typeof globalThis.accessibleAutocomplete !== 'function') {
    return false
  }

  globalThis.accessibleAutocomplete({
    element: container,
    id,
    name,
    source: createSource(names, container),
    minLength: MIN_QUERY_LENGTH,
    ariaLabelledBy,
    defaultValue,
    inputClasses,
    autoselect: false,
    confirmOnBlur: false,
    onConfirm: (confirmed) => {
      if (confirmed) {
        setTimeout(() => {
          const menu = getMenu(container)
          if (menu) {
            menu.style.display = 'none'
          }
        }, MENU_CLOSE_DELAY_MS)
      }
    }
  })

  const input = container.querySelector(`#${id}`)
  if (input && describedBy) {
    const ids = [input.getAttribute(ARIA_DESCRIBEDBY), describedBy]
    input.setAttribute(ARIA_DESCRIBEDBY, ids.filter(Boolean).join(' '))
  }

  input?.addEventListener('input', () => {
    const menu = getMenu(container)
    if (menu) {
      menu.style.display = 'none'
    }
    onInput?.()
  })
  return true
}

/**
 * Replaces a server-rendered local authority <select>, which is what users
 * without JavaScript get, with the autocomplete. The input keeps the select's
 * id and name, so the label, error summary link and form post are unchanged,
 * and keeps the select's error message and styling, and any name it was shown
 * again with.
 * @param {HTMLSelectElement} select
 * @returns {boolean}
 */
function enhanceLocalAuthoritySelect(select) {
  if (typeof globalThis.accessibleAutocomplete !== 'function') {
    return false
  }

  const names = Array.from(select.options)
    .map((option) => option.value)
    .filter(Boolean)
  const container = document.createElement('div')
  container.className = 'govuk-body'
  const { id, name, value } = select
  const describedBy = select.getAttribute(ARIA_DESCRIBEDBY) ?? undefined
  const inputClasses = select.classList.contains(SELECT_ERROR_CLASS)
    ? INPUT_ERROR_CLASS
    : undefined
  select.replaceWith(container)

  return mountLocalAuthorityAutocomplete({
    container,
    id,
    name,
    names,
    defaultValue: value || select.dataset.defaultValue,
    describedBy,
    inputClasses
  })
}

export { mountLocalAuthorityAutocomplete, enhanceLocalAuthoritySelect }
