/**
 * Where the app's AWS pieces live (Mumbai region). None of these are secret: the login screen
 * has to know them to talk to AWS. The VITE_ overrides are only for local testing.
 */
const env = import.meta.env;

export const AWS_CONFIG = {
  region: 'ap-south-1',
  /** Cognito user pool: staff logins (phone number + password). */
  userPoolId: (env.VITE_USER_POOL_ID as string | undefined) || 'ap-south-1_GtOsQSgUm',
  /** Cognito app client for this single-page app (no client secret). */
  userPoolClientId: (env.VITE_CLIENT_ID as string | undefined) || '141iu4orfs39inqntatu84il8n',
  /** Only set when testing against a local stand-in for Cognito. */
  cognitoEndpoint: (env.VITE_COGNITO_ENDPOINT as string | undefined) || undefined,
  /** DynamoDB table holding all the gym's records (on-demand, point-in-time recovery on). */
  table: 'pumping-iron-desk',
  /** Private S3 bucket for member photos (CORS allows the site address only). */
  photosBucket: 'pumping-iron-desk-photos-2026',
  /** API Gateway (HTTP API, staff-login JWT check) in front of the pumping-iron-desk-api Lambda. */
  apiUrl: (env.VITE_API_URL as string | undefined) || 'https://9i6t3xule6.execute-api.ap-south-1.amazonaws.com',
} as const;
