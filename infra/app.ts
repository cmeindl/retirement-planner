import { App } from 'aws-cdk-lib';
import { PlannerStack } from './stack.ts';

const app = new App();
new PlannerStack(app, 'RetirementPlanner', {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'ap-southeast-1' },
  // The certificate must be in us-east-1 for CloudFront, so it was requested outside this stack.
  domain: {
    name: 'retirement.cmeindl.com',
    zoneName: 'cmeindl.com',
    zoneId: 'ZHHUB732O9QIM',
    certificateArn: 'arn:aws:acm:us-east-1:621675582047:certificate/d06004f3-dbb1-4197-976d-8418af4507f0',
  },
});
