import type { APIGatewayProxyEventV2 } from 'aws-lambda'

/** The request body as text, whether or not API Gateway sent it as base64. */
export const bodyText = (event: APIGatewayProxyEventV2): string | undefined =>
  event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body
