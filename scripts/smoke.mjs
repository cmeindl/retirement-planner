// Read-only checks to run after every deploy: npm run smoke [site] [api]
const site = process.argv[2] ?? 'https://retirement.cmeindl.com'

const failures = []
const check = (name, ok) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}`)
  if (!ok) failures.push(name)
}
const get = (url, init) => fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(20_000), ...init })

const page = await get(`${site}/`)
check('site answers', page.status === 200)
for (const header of ['content-security-policy', 'strict-transport-security', 'x-content-type-options']) {
  check(`site sends ${header}`, page.headers.has(header))
}
const config = await (await get(`${site}/config.json`)).json()
check('site has its settings', Boolean(config.clientId && config.signInUrl && config.mcpUrl))
check('API refuses a caller with no token', (await get(`${site}/api/state`)).status === 401)
check('MCP refuses a caller with no token', (await get(config.mcpUrl, { method: 'POST' })).status === 401)
const metadata = new URL('/.well-known/oauth-protected-resource/mcp', config.mcpUrl)
check('MCP says where to sign in', (await get(metadata)).status === 200)

process.exit(failures.length ? 1 : 0)
