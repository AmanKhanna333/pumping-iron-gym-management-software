# AWS pieces made in the console

Everything below is in the existing AWS account and is named for the gym. All of it is in **ap-south-1 (Mumbai)**, except CloudFront, which is global.

## Website

| Piece | Name / ID |
| --- | --- |
| S3 bucket (site files) | `pumping-iron-gym-site` |
| CloudFront distribution | `E26OMQP43VTDAO` |
| CloudFront address | `https://d1uijlrasy0kvf.cloudfront.net/` |
| CloudFront Function (page addresses) | `pumping-iron-gym-router` |
| Response headers policy | `pumping-iron-gym-headers` |
| Error pages | 403 and 404 both show `/404.html` with status 404 |
| Pricing plan | CloudFront Free plan; no WAF |

## Desk app

| Piece | Name / ID |
| --- | --- |
| Cognito user pool | `ap-south-1_GtOsQSgUm` (sign in with phone number) |
| Cognito app client | `141iu4orfs39inqntatu84il8n` (single-page app, no secret) |
| Cognito settings | No public sign-up, no self-service recovery (the owner resets passwords), no MFA, deletion protection on |
| Cognito groups | `owner` (1), `desk` (2), `trainer` (3) |
| S3 bucket (member photos) | `pumping-iron-desk-photos-2026`, private, CORS: GET/PUT from the CloudFront address |
| DynamoDB table | `pumping-iron-desk`, keys `pk` + `sk` (strings), on-demand, deletion protection, PITR 35 days |

These values are also in `app/src/config.ts`.
