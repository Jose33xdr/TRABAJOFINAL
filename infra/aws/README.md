# AWS prescription storage

This Terraform configuration creates a private S3 bucket for prescription
documents. It blocks public access, enforces bucket-owner ownership, enables
server-side encryption and versioning, and denies non-TLS requests. It does not
deploy the API, frontend, or PostgreSQL database.

## Provision the bucket

Use an AWS CLI profile or an IAM role configured on your machine; do not put
AWS access keys in Terraform files or application environment files.

```powershell
aws sts get-caller-identity
terraform -chdir=infra/aws init
terraform -chdir=infra/aws plan -var="prescriptions_bucket_name=unique-farmacia-prescriptions"
terraform -chdir=infra/aws apply -var="prescriptions_bucket_name=unique-farmacia-prescriptions"
```

Set the Terraform output values in the backend deployment environment:

```env
AWS_REGION=us-east-1
S3_PRESCRIPTIONS_BUCKET=unique-farmacia-prescriptions
```

The backend must use an IAM role with `s3:GetObject` and `s3:PutObject` on
`arn:aws:s3:::<bucket>/prescriptions/*`. To attach that least-privilege
permission to an existing ECS task role, pass
`-var="api_task_role_name=<task-role-name>"` to `terraform apply`. For other
hosting options, grant that permission to the API's runtime role instead.

Recipe uploads are processed by the API before storage: images are decoded,
rotated, resized and re-encoded as PNG (removing embedded metadata); PDFs are
parsed and re-saved after interactive actions, forms, annotations, and
embedded-file name trees are removed. Uploads are limited to 10 MB and checked
against their file signatures. This reduces risky content but is not a
replacement for malware scanning or a legal retention policy.

Objects are private and the API stores only their S3 keys with the prescription
record. Do not make this bucket public or enable public website hosting for it.
