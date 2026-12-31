// No test may reach the network or a real AWS account.
import nock from 'nock'
import { afterAll } from 'vitest'

process.env.TZ = 'UTC'
process.env.AWS_ACCESS_KEY_ID = 'test'
process.env.AWS_SECRET_ACCESS_KEY = 'test'
process.env.AWS_SESSION_TOKEN = 'test'
process.env.AWS_REGION = 'ap-southeast-1'
process.env.AWS_EC2_METADATA_DISABLED = 'true'
process.env.TABLE = 'test-planner'

nock.disableNetConnect()
afterAll(() => nock.cleanAll())
