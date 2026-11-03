/**
 * Where the app's AWS pieces live (Mumbai region). None of these are secret: the login screen
 * has to know them to talk to AWS. Fill in the rest as each service is created in the console.
 */
export const AWS_CONFIG = {
  region: 'ap-south-1',
  /** Cognito user pool: staff logins (phone number + password). */
  userPoolId: 'ap-south-1_GtOsQSgUm',
  /** Cognito app client for this single-page app (no client secret). */
  userPoolClientId: '141iu4orfs39inqntatu84il8n',
  /** DynamoDB table holding all the gym's records (on-demand, point-in-time recovery on). */
  table: 'pumping-iron-desk',
  /** Private S3 bucket for member photos (CORS allows the site address only). */
  photosBucket: 'pumping-iron-desk-photos-2026',
  /** API Gateway address, once it exists. */
  apiUrl: '',
} as const;
