output "client_url" {
  description = "HTTP URL for the uiforge web client."
  value       = "http://${aws_instance.app.public_ip}:4173"
}

output "instance_id" {
  description = "EC2 instance ID for AWS Systems Manager."
  value       = aws_instance.app.id
}

output "public_ip" {
  description = "Public IPv4 address of the EC2 host."
  value       = aws_instance.app.public_ip
}

output "aws_region" {
  description = "AWS region used by this deployment."
  value       = var.aws_region
}