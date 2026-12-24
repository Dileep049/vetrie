export function splitApplicantFullName(fullName: string) {
  const normalized = fullName.trim().replace(/\s+/g, ' ')
  const spaceIndex = normalized.indexOf(' ')
  if (spaceIndex === -1) {
    return { applicantFirstName: normalized, applicantLastName: '-' }
  }
  return {
    applicantFirstName: normalized.slice(0, spaceIndex),
    applicantLastName: normalized.slice(spaceIndex + 1),
  }
}

export function joinApplicantFullName(firstName: string, lastName: string) {
  const last = lastName === '-' ? '' : lastName
  return `${firstName}${last ? ` ${last}` : ''}`.trim()
}
