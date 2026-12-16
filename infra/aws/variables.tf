variable "aws_region" {
  description = "AWS region for the prescription bucket."
  type        = string
  default     = "us-east-1"
}

variable "prescriptions_bucket_name" {
  description = "Globally unique S3 bucket name for sanitized prescription files."
  type        = string

  validation {
    condition     = length(var.prescriptions_bucket_name) >= 3 && length(var.prescriptions_bucket_name) <= 63
    error_message = "The S3 bucket name must contain between 3 and 63 characters."
  }
}

variable "api_task_role_name" {
  description = "Optional existing ECS task role name that may upload prescription objects."
  type        = string
  default     = ""
}
