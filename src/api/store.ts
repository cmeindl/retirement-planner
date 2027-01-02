import { DynamoDBClient } from '@aws-sdk/client-dynamodb'
import { DynamoDBDocumentClient, GetCommand, PutCommand, QueryCommand } from '@aws-sdk/lib-dynamodb'

export interface Store {
  get<T>(key: string): Promise<T | null>
  put(key: string, value: unknown): Promise<void>
  /** Values whose key starts with `prefix`, in key order. */
  list<T>(prefix: string): Promise<T[]>
}

export class MemoryStore implements Store {
  private items = new Map<string, string>()
  async get<T>(key: string) {
    const v = this.items.get(key)
    return v === undefined ? null : (JSON.parse(v) as T)
  }
  async put(key: string, value: unknown) {
    this.items.set(key, JSON.stringify(value))
  }
  async list<T>(prefix: string) {
    return [...this.items.keys()]
      .filter((k) => k.startsWith(prefix))
      .sort()
      .map((k) => JSON.parse(this.items.get(k)!) as T)
  }
}

/** One owner, so every item shares a partition. */
export class DynamoStore implements Store {
  private db = DynamoDBDocumentClient.from(new DynamoDBClient({}), { marshallOptions: { removeUndefinedValues: true } })
  constructor(private table: string) {}
  async get<T>(key: string) {
    const r = await this.db.send(new GetCommand({ TableName: this.table, Key: { pk: 'OWNER', sk: key } }))
    return (r.Item?.value as T) ?? null
  }
  async put(key: string, value: unknown) {
    await this.db.send(new PutCommand({ TableName: this.table, Item: { pk: 'OWNER', sk: key, value } }))
  }
  async list<T>(prefix: string) {
    const out: T[] = []
    let exclusiveStartKey: Record<string, unknown> | undefined
    do {
      const r = await this.db.send(
        new QueryCommand({
          TableName: this.table,
          KeyConditionExpression: 'pk = :p and begins_with(sk, :s)',
          ExpressionAttributeValues: { ':p': 'OWNER', ':s': prefix },
          ExclusiveStartKey: exclusiveStartKey,
        }),
      )
      out.push(...(r.Items ?? []).map((i) => i.value as T))
      exclusiveStartKey = r.LastEvaluatedKey
    } while (exclusiveStartKey)
    return out
  }
}
