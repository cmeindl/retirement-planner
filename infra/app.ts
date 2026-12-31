import { App } from 'aws-cdk-lib'
import { SignInStack } from './sign-in.ts'
import { PlannerStack } from './stack.ts'

const app = new App()
const account = process.env.CDK_DEFAULT_ACCOUNT
// The planner's app clients live in the shared pool's region.
const signIn = new SignInStack(app, 'RetirementPlannerSignIn', {
  env: { account, region: 'us-west-2' },
  crossRegionReferences: true,
  terminationProtection: true,
  userPoolId: 'us-west-2_lRdFvs6Ef',
  signInUrl: 'https://auth.cmeindl.com',
  siteUrls: ['https://retirement.cmeindl.com/', 'https://d1rxc9uuibhvui.cloudfront.net/'],
})
new PlannerStack(app, 'RetirementPlanner', {
  env: { account, region: 'ap-southeast-1' },
  crossRegionReferences: true,
  terminationProtection: true,
  signIn: signIn.shared,
  // The certificate must be in us-east-1 for CloudFront, so it was requested outside this stack.
  domain: {
    name: 'retirement.cmeindl.com',
    zoneName: 'cmeindl.com',
    zoneId: 'ZHHUB732O9QIM',
    certificateArn: 'arn:aws:acm:us-east-1:621675582047:certificate/d06004f3-dbb1-4197-976d-8418af4507f0',
  },
})
