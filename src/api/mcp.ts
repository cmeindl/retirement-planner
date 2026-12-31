import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { CognitoJwtVerifier } from 'aws-jwt-verify'
import type { APIGatewayProxyEventV2, APIGatewayProxyStructuredResultV2 } from 'aws-lambda'
import { planner } from './deps.ts'
import { buildServer } from './mcp-server.ts'
import { isOwner } from './owner.ts'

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

export async function handle(
  event: APIGatewayProxyEventV2,
  verify: Verify,
  build = (canWrite: boolean) => buildServer(planner(), canWrite),
): Promise<APIGatewayProxyStructuredResultV2> {
  const origin = `https://${event.requestContext.domainName}`
  if (event.rawPath.startsWith(METADATA_PATH)) {
    return {
      statusCode: 200,
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        resource: `${origin}/mcp`,
        authorization_servers: [process.env.ISSUER],
        scopes_supported: ['planner/read', 'planner/write'],
      }),
    }
  }
  const unauthorised: APIGatewayProxyStructuredResultV2 = {
    statusCode: 401,
    headers: {
      'www-authenticate': `Bearer resource_metadata="${origin}${METADATA_PATH}/mcp", scope="planner/read planner/write"`,
    },
  }
  const token = /^Bearer (.+)$/i.exec(event.headers.authorization ?? '')?.[1]
  if (!token) return unauthorised
  let auth: McpAuth
  try {
    auth = await verify(token)
  } catch {
    return unauthorised
  }
  if (!isOwner(auth.groups)) return { statusCode: 403 }
  if (!auth.scopes.includes('planner/read')) return { statusCode: 403 }
  if (event.requestContext.http.method !== 'POST') return { statusCode: 405, headers: { allow: 'POST' } }

  const server = build(auth.scopes.includes('planner/write'))
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  })
  await server.connect(transport)
  const body = event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body
  const headers = Object.fromEntries(
    Object.entries(event.headers).filter((e): e is [string, string] => e[1] !== undefined),
  )
  const response = await transport.handleRequest(new Request(`${origin}/mcp`, { method: 'POST', headers, body }))
  const text = await response.text()
  await server.close()
  return { statusCode: response.status, headers: Object.fromEntries(response.headers), body: text }
}

export const handler = (event: APIGatewayProxyEventV2) => handle(event, cognito)
