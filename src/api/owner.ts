/**
 * Only members of the `owner` Cognito group may use the planner. A shared user pool also holds other
 * apps' users, and a valid token on its own says nothing about who they are.
 */
export const OWNER_GROUP = 'owner'

/** The claim is an array in a verified token, and a string such as "[admin owner]" from the API Gateway authorizer. */
export function isOwner(claim: unknown): boolean {
  const groups = Array.isArray(claim)
    ? claim.map(String)
    : typeof claim === 'string'
      ? claim.replace(/^\[|\]$/g, '').split(/[\s,]+/)
      : []
  return groups.includes(OWNER_GROUP)
}
