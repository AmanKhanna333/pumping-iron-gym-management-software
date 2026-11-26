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
| Pricing plan | CloudFront Free flat-rate plan: no overage charges, even under attack; core WAF protections on (rate limiting needs a non-S3 origin, so it isn't offered) |

## Desk app

| Piece | Name / ID |
| --- | --- |
| Cognito user pool | `ap-south-1_GtOsQSgUm` (sign in with phone number) |
| Cognito app client | `141iu4orfs39inqntatu84il8n` (single-page app, no secret) |
| Cognito settings | No public sign-up, no self-service recovery (the owner resets passwords), no MFA, deletion protection on |
| Cognito groups | `owner` (1), `desk` (2), `trainer` (3) |
| S3 bucket (member photos) | `pumping-iron-desk-photos-2026`, private, CORS: GET/PUT from `https://pumpingirongym.com` and `https://www.pumpingirongym.com` (and the old CloudFront address) |
| DynamoDB table | `pumping-iron-desk`, keys `pk` + `sk` (strings), on-demand with maximum throughput 1000 reads and 100 writes a second (a hard cap on its cost), deletion protection, PITR 35 days |
| Lambda function | `pumping-iron-desk-api`, Node.js 22.x, arm64, 512 MB, 15 s, handler `index.handler`, code from `api/` (`npm --prefix api run build` makes the zip) |
| Lambda settings | `TABLE=pumping-iron-desk`, `PHOTOS_BUCKET=pumping-iron-desk-photos-2026`, `USER_POOL_ID=ap-south-1_GtOsQSgUm`, `RECEIPTS_BUCKET=pumping-iron-gym-site`, `SITE_URL=https://pumpingirongym.com` (`liveSite` in `src/data/gym.ts` and `LIVE_SITE` in `app/src/lib/cards.ts` are the same address: WhatsApp fetches card and site pictures from there), `CALENDARIFIC_KEY=<key from calendarific.com>` (online festival calendar; leave out to use the built-in dates) |
| Lambda role permission | inline policy `pumping-iron-desk-api-access`: the table; read, write and delete `members/*` in the photos bucket, and list it under `members/`; write and delete `r/*` in the site bucket (receipt PDFs); staff-login admin actions on the user pool |
| Online festival calendar | Calendarific free plan (500 lookups a month; the server uses about 5). Dates are shown with "Festival dates by Calendarific", as the free plan asks |
| API Gateway (HTTP API) | `pumping-iron-desk-api`, `https://9i6t3xule6.execute-api.ap-south-1.amazonaws.com` |
| API routes | `GET /{proxy+}` and `POST /{proxy+}` (JWT authorizer `staff-login`); stage `$default`, auto-deploy. The open `GET /health` route is removed: nothing without a login reaches the function (test health from the Lambda console instead) |
| API sign-in check | JWT issuer `https://cognito-idp.ap-south-1.amazonaws.com/ap-south-1_GtOsQSgUm`, audience = the app client ID |
| API CORS | origins `https://pumpingirongym.com`, `https://www.pumpingirongym.com` and `https://d1uijlrasy0kvf.cloudfront.net`; headers authorization, content-type; methods GET, POST, OPTIONS; max age 600 |
| API throttling | default burst 10, rate 5; route `GET /{proxy+}` (loading all the gym's data) burst 5, rate 1; route `POST /{proxy+}` burst 10, rate 2. Emergency switch: Lambda → the function → **Throttle** (sets its concurrency to 0: every call is refused and nothing behind it runs or costs) until **Edit concurrency** turns it back. Setting the API's default to 0 is not enough on its own, because the two route limits override it |
| App address | `https://d1uijlrasy0kvf.cloudfront.net/app/` (files in the site bucket under `app/`) |
| Receipt PDFs | `r/<random>.pdf` in the site bucket, sent to members as links; never delete `r/` when uploading the site |
| Greeting cards | `g/<card>/` pages and `g/<card>.jpg`, `g/<card>-share.jpg` pictures, built with the website from `src/assets/greetings/`; the festival greetings link to them |

These values are also in `app/src/config.ts`.

## Account safety and spending

| Piece | Setting |
| --- | --- |
| Root sign-in | MFA on (authenticator app or passkey); no access keys |
| Budget | `pumping-iron-monthly`, USD 3 a month (monthly cost budget template: emails at 85% and 100% actual, 100% forecast); to be narrowed to the tag `Project = pumping-iron-gym`. The account also has a whole-account $10 budget (it also hosts a hotel site) |
| Tags | `Project = pumping-iron-gym` on both buckets, the table, the function, the API (set with CloudShell: the HTTP API page has no Tags section), the log group, CloudFront and the user pool |
| Cost Anomaly Detection | default services monitor; subscription `anomaly-alerts`, daily summary, threshold $3 (AWS's own Default-Services-Subscription, $100 and 40%, left as is) |
| Lambda logs | `/aws/lambda/pumping-iron-desk-api`, kept 1 month |
| Cognito app client | token revocation on (needed for "sign out every other phone") |
| S3 | Block Public Access on for both buckets (the site is served only through CloudFront) |

