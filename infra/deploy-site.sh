#!/usr/bin/env bash
# Uploads the built site to the S3 bucket and refreshes CloudFront.
#
#   bash infra/deploy-site.sh            # uploads ./dist
#   bash infra/deploy-site.sh path/to/built-site
#
# Finds the bucket and distribution from the CloudFormation stack (infra/site.yaml).
# Works in AWS CloudShell, on a computer with the AWS CLI, and in GitHub Actions.
# Optional settings: STACK_NAME (default pumping-iron-gym-site), AWS_REGION (default ap-south-1),
# or skip the stack lookup with SITE_BUCKET, DISTRIBUTION_ID and SITE_URL.
set -euo pipefail

DIST="${1:-dist}"
STACK="${STACK_NAME:-pumping-iron-gym-site}"
REGION="${AWS_REGION:-ap-south-1}"

if [ ! -f "$DIST/index.html" ]; then
  echo "No $DIST/index.html found. Build the site first (npm run build) or pass the folder that has it." >&2
  exit 1
fi

output() {
  aws cloudformation describe-stacks --stack-name "$STACK" --region "$REGION" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
}
BUCKET="${SITE_BUCKET:-$(output BucketName)}"
DIST_ID="${DISTRIBUTION_ID:-$(output DistributionId)}"
URL="${SITE_URL:-$(output SiteUrl)}"

# Files in _astro/ have a fingerprint in their name, so browsers can keep them for a year.
LONG="public, max-age=31536000, immutable"
# Pages and other files: browsers check for a new version on each visit;
# CloudFront keeps its copy until the next upload clears it (step 3).
SHORT="public, max-age=0, s-maxage=86400, must-revalidate"

echo "Uploading $DIST to s3://$BUCKET ..."

# The desk app lives at /app/. If this build has no app, leave the one in the bucket alone.
KEEP_APP=()
if [ -f "$DIST/app/index.html" ]; then
  FINGERPRINTED=("_astro" "app/assets")
else
  echo "No $DIST/app in this build: the desk app already in the bucket is left as it is."
  FINGERPRINTED=("_astro")
  KEEP_APP=(--exclude "app/*")
fi

# 1. Fingerprinted files first, so new pages never point at a file that isn't there yet.
#    Fonts and modern image formats get their content type set explicitly.
for dir in "${FINGERPRINTED[@]}"; do
  aws s3 sync "$DIST/$dir" "s3://$BUCKET/$dir" --region "$REGION" --only-show-errors \
    --cache-control "$LONG" \
    --exclude "*.woff2" --exclude "*.woff" --exclude "*.avif" --exclude "*.webp"
  for pair in "woff2:font/woff2" "woff:font/woff" "avif:image/avif" "webp:image/webp"; do
    ext="${pair%%:*}"
    type="${pair#*:}"
    aws s3 sync "$DIST/$dir" "s3://$BUCKET/$dir" --region "$REGION" --only-show-errors \
      --cache-control "$LONG" --exclude "*" --include "*.$ext" --content-type "$type"
  done
done

# 2. Pages, icons, sitemap and the rest. --delete removes files that are no longer in the build
#    (never r/: receipt PDFs the app saved there).
#    _headers is only for other hosts; CloudFront sets the same headers itself.
aws s3 sync "$DIST" "s3://$BUCKET" --region "$REGION" --only-show-errors \
  --cache-control "$SHORT" --exclude "_astro/*" --exclude "app/assets/*" --exclude "r/*" --exclude "_headers" "${KEEP_APP[@]}" --delete

# 3. Clear CloudFront's copies so the new version shows straight away.
INVALIDATION="$(aws cloudfront create-invalidation --region "$REGION" --distribution-id "$DIST_ID" --paths "/*" \
  --query "Invalidation.Id" --output text)"

echo "Uploaded. CloudFront refresh $INVALIDATION started (about a minute)."
echo "Site: $URL"
