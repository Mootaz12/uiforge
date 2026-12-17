variable "aws_region" {
  description = "AWS region for the deployment."
  type        = string
  default     = "us-east-1"
}

variable "name" {
  description = "Prefix used for AWS resource names."
  type        = string
  default     = "uiforge"
}

variable "vpc_cidr" {
  description = "CIDR range for the deployment VPC."
  type        = string
  default     = "10.40.0.0/16"
}

variable "instance_type" {
  description = "EC2 instance type."
  type        = string
  default     = "t3.micro"
}

variable "model_id" {
  description = "Small model loaded by vLLM."
  type        = string
  default     = "Qwen/Qwen2.5-0.5B-Instruct"
}

variable "repository_url" {
  description = "HTTPS URL used by EC2 to clone the application source."
  type        = string
  default     = "https://github.com/Mootaz12/uiforge.git"
}

variable "repository_ref" {
  description = "Branch or tag EC2 checks out during bootstrap."
  type        = string
  default     = "main"
}