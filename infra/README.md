# Putting the site on AWS

The site runs from your existing AWS account, kept fully separate from anything already there:

- **Separate stacks:** everything is made by its own CloudFormation stacks.
- **Its own names:** every resource starts with `pumping-iron-gym-`.
- **Tagged:** everything carries the tag `Project=pumping-iron-gym`.

The Mumbai region (`ap-south-1`) is home base. Later, the app's database and API will live there too.

```
Visitor ──HTTPS──▶ CloudFront (edge locations, incl. Mumbai, Delhi, Chennai…)
                     │  router function: www → main address, /plans → /plans/ → /plans/index.html
                     │  security headers, 404 page, gzip/brotli
                     ▼
                   S3 bucket pumping-iron-gym-site-<account id>  (private, Mumbai, old versions kept 30 days)
```

| File | What it makes |
| --- | --- |
| `site.yaml` | Bucket, CloudFront distribution, router function, security headers. Has empty slots for the domain. |
| `deploy-site.sh` | Uploads `dist/` with the right cache settings, then refreshes CloudFront. |
| `github-deploy.yaml` | A role GitHub Actions can use to upload the site. No AWS keys are stored in GitHub. |
| `../.github/workflows/deploy.yml` | Builds and uploads the site on every push to `main`. |

**Cost:** close to nothing for a gym site. CloudFront's free allowance covers far more traffic than the site will get. S3 storage is a few rupees. A Route 53 zone (domain step) is about $0.50 a month.

---

## Step 1: Hosting, and a first look on a temporary link

You need to be signed in to the AWS console as your admin IAM user (not the root email login).

1. In the AWS console, set the region (top right) to **Asia Pacific (Mumbai) ap-south-1**.
2. Open **CloudShell** (the `>_` icon in the top bar).
3. **Actions → Upload file** → choose `pumping-iron-gym-aws-kit.zip`.
4. Paste these one at a time:

```bash
unzip -oq pumping-iron-gym-aws-kit.zip -d pumping-iron-gym && cd pumping-iron-gym

# Who am I signed in as? (should be your admin user, not root)
aws sts get-caller-identity --query Arn --output text

# Build the hosting. Takes about 5 minutes; it prints "Successfully created/updated stack".
aws cloudformation deploy \
  --stack-name pumping-iron-gym-site \
  --template-file infra/site.yaml \
  --region ap-south-1 \
  --tags Project=pumping-iron-gym

# Upload the site. Prints the link at the end.
bash infra/deploy-site.sh dist
```

5. Open the link on your phone and laptop. Things to try:
   - `/plans` (it should add the `/`)
   - `/hi/`
   - a made-up address such as `/xyz` (it should show the 404 page)

If something fails, CloudFormation → Stacks → `pumping-iron-gym-site` → **Events** shows the reason.

## Step 2: Put the project on GitHub

1. On github.com, create a **private** repository called `pumping-iron-gym`. Leave it empty, with no README.
2. Push the project to it, including the `.github/workflows/deploy.yml` file.

The first push builds the site on GitHub and stops before uploading, with a notice that AWS isn't connected yet. That's expected.

## Step 3: Auto-deploy from GitHub

In CloudShell (Mumbai), from the `pumping-iron-gym` folder:

```bash
# Does this account already trust GitHub Actions (for example, from another project)?
aws iam list-open-id-connect-providers --output text | grep -c token.actions.githubusercontent.com
#   0 → use CreateGitHubLogin=yes below.   1 → use CreateGitHubLogin=no

aws cloudformation deploy \
  --stack-name pumping-iron-gym-github-deploy \
  --template-file infra/github-deploy.yaml \
  --region ap-south-1 \
  --capabilities CAPABILITY_NAMED_IAM \
  --tags Project=pumping-iron-gym \
  --parameter-overrides GitHubRepo=YOUR-GITHUB-NAME/pumping-iron-gym CreateGitHubLogin=yes

# The role's address, for GitHub:
aws cloudformation describe-stacks --stack-name pumping-iron-gym-github-deploy --region ap-south-1 \
  --query "Stacks[0].Outputs[?OutputKey=='DeployRoleArn'].OutputValue" --output text
```

Then, on GitHub:

1. Go to the repository → **Settings → Secrets and variables → Actions → Variables → New repository variable**.
2. Set the name to `AWS_DEPLOY_ROLE_ARN` and the value to the role address printed above.
3. Go to **Actions → Deploy website → Run workflow**.

From then on, every push to `main` goes live in about 2 minutes.

The role can only write to this site's bucket and refresh this site's CloudFront. It can't touch anything else in the account.

## Step 4: The domain (when it's ready)

1. **DNS zone:** create a Route 53 hosted zone for the domain.
2. **Certificate:** request a free ACM certificate in **us-east-1** for `domain` and `www.domain`. Validate it with the DNS records it gives you; Route 53 can add them in one click.
3. **Attach the domain:** run step 1's `deploy` command again with `--parameter-overrides DomainName=pumpingirongym.com CertificateArn=arn:aws:acm:us-east-1:…`.
4. **Point the names at CloudFront:** in Route 53, add **A** and **AAAA** alias records for `domain` and `www.domain`, pointing to the CloudFront distribution.
5. **Switch the registrar:** at the registrar, change the nameservers to the four Route 53 ones.
6. **Update the site address:** if the domain isn't `pumpingirongym.com`, change `site` in `astro.config.mjs`, then push.

## Later: the app and its data

These will be added in Mumbai, next to the site:

- an API (API Gateway + Lambda)
- a DynamoDB table for enquiries, members and payments
- Cognito logins for the owner

The enquiry form can then save to the database as well as opening WhatsApp, so the owner's app can pull the enquiries.

## Undo

```bash
aws cloudformation delete-stack --stack-name pumping-iron-gym-github-deploy --region ap-south-1
aws cloudformation delete-stack --stack-name pumping-iron-gym-site --region ap-south-1
```

The bucket is kept on purpose so files are never lost by accident. Empty and delete it in the S3 console if you really want it gone.
