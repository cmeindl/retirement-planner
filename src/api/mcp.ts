import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { CognitoJwtVerifier } from 'aws-jwt-verify'
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { planner } from './deps.ts'
import { buildServer } from './mcp-server.ts'
import { isOwner } from './owner.ts'
import { bodyText } from './request.ts'

export interface McpAuth {
  sub: string
  scopes: string[]
  groups?: unknown
}
export type Verify = (token: string) => Promise<McpAuth>

let verifier: Verify | undefined
const cognito: Verify = (token) => {
  if (!verifier) {
    const v = CognitoJwtVerifier.create({
      userPoolId: process.env.USER_POOL_ID!,
      clientId: process.env.MCP_CLIENT_ID!,
      tokenUse: 'access',
    })
    verifier = async (t) => {
      const claims = await v.verify(t)
      return { sub: claims.sub, scopes: String(claims.scope ?? '').split(' '), groups: claims['cognito:groups'] }
    }
  }
  return verifier(token)
}

const METADATA_PATH = '/.well-known/oauth-protected-resource'

/** Tells Claude where to sign in (OAuth protected resource metadata). */
const resourceMetadata = (origin: string): APIGatewayProxyStructuredResultV2 => ({
  statusCode: 200,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({
    resource: `${origin}/mcp`,
    authorization_servers: [process.env.ISSUER],
    scopes_supported: ['planner/read', 'planner/write'],
  }),
})

const unauthorised = (origin: string): APIGatewayProxyStructuredResultV2 => ({
  statusCode: 401,
  headers: {
    'www-authenticate': `Bearer resource_metadata="${origin}${METADATA_PATH}/mcp", scope="planner/read planner/write"`,
  },
})

/** The caller, or null when there is no token or it does not verify. */
async function authenticate(event: APIGatewayProxyEventV2, verify: Verify): Promise<McpAuth | null> {
  const token = /^Bearer (.+)$/i.exec(event.headers.authorization ?? '')?.[1]
  if (!token) return null
  try {
    return await verify(token)
  } catch {
    return null
  }
}

/** Passes one stateless request to the MCP server and turns its answer into a Lambda result. */
async function forward(
  event: APIGatewayProxyEventV2,
  url: string,
  server: ReturnType<typeof buildServer>,
): Promise<APIGatewayProxyStructuredResultV2> {
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })
  await server.connect(transport)
  const headers = Object.fromEntries(
    Object.entries(event.headers).filter((entry): entry is [string, string] => entry[1] !== undefined),
  )
  const response = await transport.handleRequest(new Request(url, { method: 'POST', headers, body: bodyText(event) }))
  const text = await response.text()
  await server.close()
  return { statusCode: response.status, headers: Object.fromEntries(response.headers), body: text }
}

export async function handle(
  event: APIGatewayProxyEventV2,
  verify: Verify,
  build = (canWrite: boolean) => buildServer(planner(), canWrite),
): Promise<APIGatewayProxyStructuredResultV2> {
  const origin = `https://${event.requestContext.domainName}`
  if (event.rawPath.startsWith(METADATA_PATH)) return resourceMetadata(origin)

  const auth = await authenticate(event, verify)
  if (!auth) return unauthorised(origin)
  if (!isOwner(auth.groups) || !auth.scopes.includes('planner/read')) return { statusCode: 403 }
  if (event.requestContext.http.method !== 'POST') return { statusCode: 405, headers: { allow: 'POST' } }

  return forward(event, `${origin}/mcp`, build(auth.scopes.includes('planner/write')))
}

export const handler = (event: APIGatewayProxyEventV2) => handle(event, cognito)
