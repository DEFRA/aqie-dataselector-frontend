function getLocalAuthorityNames(laResult) {
  if (Array.isArray(laResult?.data)) {
    return laResult.data
      .map((item) => item['Local Authority Name'])
      .filter(Boolean)
  }
  return []
}

/** The matching entry for a name, ignoring case and surrounding whitespace. */
function findLocalAuthority(laResult, name) {
  if (!Array.isArray(laResult?.data) || typeof name !== 'string') {
    return null
  }
  const wanted = name.toLowerCase().trim()
  return (
    laResult.data.find(
      (item) => item['Local Authority Name']?.toLowerCase().trim() === wanted
    ) ?? null
  )
}

export { getLocalAuthorityNames, findLocalAuthority }
