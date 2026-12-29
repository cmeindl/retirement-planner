import { App } from 'aws-cdk-lib';
import { PlannerStack } from './stack.ts';

const app = new App();
new PlannerStack(app, 'RetirementPlanner', {
  env: { account: process.env.CDK_DEFAULT_ACCOUNT, region: 'ap-southeast-1' },
});
