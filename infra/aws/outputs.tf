output "prescriptions_bucket_name" {
  description = "Set this as S3_PRESCRIPTIONS_BUCKET in the backend environment."
  value       = aws_s3_bucket.prescriptions.bucket
}

output "aws_region" {
  description = "Set this as AWS_REGION in the backend environment."
  value       = var.aws_region
}
