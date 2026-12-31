import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb'
import { GetParameterCommand, SSMClient } from '@aws-sdk/client-ssm'
import { mockClient } from 'aws-sdk-client-mock'
import nock from 'nock'
import { beforeEach, describe, expect, it } from 'vitest'
import { fetchBalances, KEY_PARAMETER, readKey } from '../src/api/pocketsmith.ts'
import { DynamoStore } from '../src/api/store.ts'

const db = mockClient(DynamoDBDocumentClient)
const ssm = mockClient(SSMClient)
beforeEach(() => {
  db.reset()
  ssm.reset()
})

describe('DynamoDB', () => {
  it('D1 reads and writes under the one owner, following pages', async () => {
    db.on(GetCommand).resolves({})
    db.on(PutCommand).resolves({})
    db.on(QueryCommand)
      .resolvesOnce({ Items: [{ value: 1 }], LastEvaluatedKey: { pk: 'OWNER', sk: 'a' } })
      .resolvesOnce({ Items: [{ value: 2 }] })
    const store = new DynamoStore('test-planner')
    expect(await store.get('PLAN#CURRENT')).toBeNull()
    await store.put('BALANCES', { a: 1 })
    expect(await store.list('SNAP#')).toEqual([1, 2])
    expect(db.commandCalls(PutCommand)[0]!.args[0].input).toEqual({
      TableName: 'test-planner',
      Item: { pk: 'OWNER', sk: 'BALANCES', value: { a: 1 } },
    })
    // pk, sk and value are safe as written; a new attribute name needs checking against the reserved words.
    const query = db.commandCalls(QueryCommand)[0]!.args[0].input
    expect(query.KeyConditionExpression).toBe('pk = :p and begins_with(sk, :s)')
  })
})

describe('PocketSmith over the wire', () => {
  it('D2 reads the key from Parameter Store, decrypted', async () => {
    ssm.on(GetParameterCommand).resolves({ Parameter: { Value: 'test-key' } })
    expect(await readKey()).toBe('test-key')
    expect(ssm.commandCalls(GetParameterCommand)[0]!.args[0].input).toEqual({
      Name: KEY_PARAMETER,
      WithDecryption: true,
    })
  })
  it('D3 turns the accounts response into balances', async () => {
    const api = nock('https://api.pocketsmith.com', { reqheaders: { 'x-developer-key': 'test-key' } })
      .get('/v2/me')
      .reply(200, { id: 1 })
      .get('/v2/users/1/accounts')
      .reply(200, [{ id: 2, title: 'Savings', type: 'bank', current_balance: 10, current_balance_date: '2026-12-30' }])
    // The golden shape the website and the MCP server both rely on.
    expect(await fetchBalances('test-key', new Date('2026-12-31T00:00:00Z'))).toEqual({
      asAt: '2026-12-31T00:00:00.000Z',
      accounts: [{ id: '2', title: 'Savings', type: 'bank', balance: 10, balanceDate: '2026-12-30' }],
    })
    expect(api.isDone()).toBe(true)
  })
})
