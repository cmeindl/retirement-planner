import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda'
import { planner } from './deps.ts'
import { isOwner } from './owner.ts'
import { PocketSmithError } from './pocketsmith.ts'
import { UserError, type Planner } from './service.ts'

const reply = (statusCode: number, body: unknown): APIGatewayProxyResultV2 => ({
  statusCode,
  headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  body: JSON.stringify(body),
})

/** API Gateway has already checked the Cognito token before this runs. */
export async function route(p: Planner, method: string, path: string, body: unknown): Promise<APIGatewayProxyResultV2> {
  try {
    switch (`${method} ${path}`) {
      case 'GET /api/state':
        return reply(200, await p.state())
      case 'PUT /api/plan':
        return reply(200, await p.savePlan(body, 'you'))
      case 'GET /api/plan/versions':
        return reply(200, await p.versions())
      case 'POST /api/plan/restore':
        return reply(200, await p.restore(String((body as { id?: unknown })?.id), 'you'))
      case 'POST /api/sync':
        return reply(200, await p.sync())
      case 'GET /api/progress':
        return reply(200, await p.progress())
      case 'POST /api/baseline':
        return reply(200, await p.setBaseline())
      default:
        return reply(404, { error: 'Not found' })
    }
  } catch (e) {
    if (e instanceof UserError) return reply(400, { error: e.message })
    if (e instanceof PocketSmithError) return reply(502, { error: e.message })
    console.error('request failed', e instanceof Error ? e.name : 'unknown')
    return reply(500, { error: 'Something went wrong' })
  }
}

/** The groups API Gateway read from the token it verified. */
const groupsOf = (event: APIGatewayProxyEventV2): unknown =>
  (event.requestContext as { authorizer?: { jwt?: { claims?: Record<string, unknown> } } }).authorizer?.jwt?.claims?.[
    'cognito:groups'
  ]

export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  if (!isOwner(groupsOf(event))) return reply(403, { error: 'This account is not allowed to use the planner' })
  let body: unknown
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body
    body = raw ? JSON.parse(raw) : undefined
  } catch {
    return reply(400, { error: 'Body is not valid JSON' })
  }
  return route(planner(), event.requestContext.http.method, event.rawPath, body)
}
