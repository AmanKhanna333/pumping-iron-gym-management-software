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
| Lambda function | `pumping-iron-desk-api`, Node.js 22.x, arm64, 512 MB, 15 s, handler `index.handler`, code from `api/` (`npm --prefix api run build` makes the zip) |
| Lambda settings | `TABLE=pumping-iron-desk`, `PHOTOS_BUCKET=pumping-iron-desk-photos-2026`, `USER_POOL_ID=ap-south-1_GtOsQSgUm`, `RECEIPTS_BUCKET=pumping-iron-gym-site`, `SITE_URL=https://d1uijlrasy0kvf.cloudfront.net` (change SITE_URL at the domain step, and also `liveSite` in `src/data/gym.ts` and `LIVE_SITE` in `app/src/lib/cards.ts`: WhatsApp fetches card and site pictures from there), `CALENDARIFIC_KEY=<key from calendarific.com>` (online festival calendar; leave out to use the built-in dates) |
| Lambda role permission | inline policy `pumping-iron-desk-api-access`: the table; read, write and delete `members/*` in the photos bucket, and list it under `members/`; write and delete `r/*` in the site bucket (receipt PDFs); staff-login admin actions on the user pool |
| Online festival calendar | Calendarific free plan (500 lookups a month; the server uses about 5). Dates are shown with "Festival dates by Calendarific", as the free plan asks |
| API Gateway (HTTP API) | `pumping-iron-desk-api`, `https://9i6t3xule6.execute-api.ap-south-1.amazonaws.com` |
| API routes | `GET /{proxy+}` and `POST /{proxy+}` (JWT authorizer `staff-login`), `GET /health` (open); stage `$default`, auto-deploy |
| API sign-in check | JWT issuer `https://cognito-idp.ap-south-1.amazonaws.com/ap-south-1_GtOsQSgUm`, audience = the app client ID |
| API CORS | origin `https://d1uijlrasy0kvf.cloudfront.net`; headers authorization, content-type; methods GET, POST, OPTIONS; max age 600 |
| API throttling | burst 50, rate 20 |
| App address | `https://d1uijlrasy0kvf.cloudfront.net/app/` (files in the site bucket under `app/`) |
| Receipt PDFs | `r/<random>.pdf` in the site bucket, sent to members as links; never delete `r/` when uploading the site |
| Greeting cards | `g/<card>/` pages and `g/<card>.jpg`, `g/<card>-share.jpg` pictures, built with the website from `src/assets/greetings/`; the festival greetings link to them |

These values are also in `app/src/config.ts`.
