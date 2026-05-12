#!/usr/bin/env bash
set -euo pipefail

AWS_REGION="${AWS_REGION:-us-east-1}"
RAW_BUCKET_NAME="${RAW_BUCKET_NAME:-techchallenge-fase5-raw}"
ACCOUNT_ID="$(aws sts get-caller-identity --query Account --output text)"
FRONTEND_BUCKET="${FRONTEND_BUCKET:-techchallenge-fase5-hackaton-frontend-${ACCOUNT_ID}}"
ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WEBSITE_URL="http://${FRONTEND_BUCKET}.s3-website-${AWS_REGION}.amazonaws.com"

echo "Publicando frontend no bucket ${FRONTEND_BUCKET} (${AWS_REGION})"

if ! aws s3api head-bucket --bucket "${FRONTEND_BUCKET}" >/dev/null 2>&1; then
  aws s3api create-bucket --bucket "${FRONTEND_BUCKET}" --region "${AWS_REGION}" >/dev/null
fi

aws s3api put-public-access-block \
  --bucket "${FRONTEND_BUCKET}" \
  --public-access-block-configuration \
  BlockPublicAcls=false,IgnorePublicAcls=false,BlockPublicPolicy=false,RestrictPublicBuckets=false >/dev/null

aws s3api put-bucket-website \
  --bucket "${FRONTEND_BUCKET}" \
  --website-configuration '{"IndexDocument":{"Suffix":"index.html"},"ErrorDocument":{"Key":"index.html"}}' >/dev/null

cat > /tmp/hackaton-frontend-policy.json <<POLICY
{
  "Version": "2012-10-17",
  "Statement": [
    {
      "Sid": "PublicReadStaticWebsite",
      "Effect": "Allow",
      "Principal": "*",
      "Action": "s3:GetObject",
      "Resource": "arn:aws:s3:::${FRONTEND_BUCKET}/*"
    }
  ]
}
POLICY
aws s3api put-bucket-policy --bucket "${FRONTEND_BUCKET}" --policy file:///tmp/hackaton-frontend-policy.json

aws s3 cp "${ROOT_DIR}/index.html" "s3://${FRONTEND_BUCKET}/index.html" --content-type "text/html; charset=utf-8"
aws s3 cp "${ROOT_DIR}/styles.css" "s3://${FRONTEND_BUCKET}/styles.css" --content-type "text/css; charset=utf-8"
aws s3 cp "${ROOT_DIR}/app.js" "s3://${FRONTEND_BUCKET}/app.js" --content-type "application/javascript; charset=utf-8"

cat > /tmp/hackaton-raw-cors.json <<CORS
{
  "CORSRules": [
    {
      "AllowedOrigins": ["${WEBSITE_URL}", "http://localhost:5173"],
      "AllowedMethods": ["PUT", "GET", "HEAD"],
      "AllowedHeaders": ["*"],
      "ExposeHeaders": ["ETag"],
      "MaxAgeSeconds": 3000
    }
  ]
}
CORS
aws s3api put-bucket-cors --bucket "${RAW_BUCKET_NAME}" --cors-configuration file:///tmp/hackaton-raw-cors.json

echo
echo "Frontend publicado:"
echo "${WEBSITE_URL}"
echo
echo "Bucket raw atualizado com CORS para upload via navegador:"
echo "${RAW_BUCKET_NAME}"
