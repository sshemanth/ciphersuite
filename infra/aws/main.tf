terraform {
  required_version = ">= 1.6, < 2.0"
  required_providers {
    aws = { source = "hashicorp/aws", version = "~> 5.0" }
  }
}
provider "aws" { region = var.region }
variable "region" { type = string }
variable "name" { default = "ciphersuite-staging" }
variable "ami_id" { type = string }
variable "instance_type" { default = "t3.medium" }
variable "operator_cidr" {
  type = string
  validation {
    condition     = can(cidrnetmask(var.operator_cidr)) && !contains(["0.0.0.0/0", "0.0.0.0/1", "128.0.0.0/1"], var.operator_cidr)
    error_message = "Supply a restricted operator IPv4 CIDR."
  }
}
resource "aws_vpc" "platform" {
  #checkov:skip=CKV2_AWS_11:VPC flow logging not required on single-node deployment
  cidr_block = "10.90.0.0/16"
}
resource "aws_subnet" "platform" {
  vpc_id     = aws_vpc.platform.id
  cidr_block = "10.90.0.0/24"
}
resource "aws_internet_gateway" "platform" { vpc_id = aws_vpc.platform.id }
resource "aws_route_table" "platform" {
  vpc_id = aws_vpc.platform.id
  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.platform.id
  }
}
resource "aws_route_table_association" "platform" {
  subnet_id      = aws_subnet.platform.id
  route_table_id = aws_route_table.platform.id
}
resource "aws_security_group" "platform" {
  #checkov:skip=CKV_AWS_260:Port 80 required for public HTTP-01 ACME Let's Encrypt validation and HTTPS redirection
  name   = var.name
  vpc_id = aws_vpc.platform.id
  description = "CipherSuite web ingress and restricted WireGuard administration"
  dynamic "ingress" {
    for_each = [80, 443]
    content {
      description = "Public web listener"
      from_port   = ingress.value
      to_port     = ingress.value
      protocol    = "tcp"
      cidr_blocks = ["0.0.0.0/0"]
    }
  }
  ingress {
    description = "WireGuard from approved operator range"
    from_port   = 51820
    to_port     = 51820
    protocol    = "udp"
    cidr_blocks = [var.operator_cidr]
  }
  dynamic "egress" {
    for_each = [80, 443]
    content {
      description = "Package mirrors, container registries and provider HTTPS"
      from_port   = egress.value
      to_port     = egress.value
      protocol    = "tcp"
      cidr_blocks = ["0.0.0.0/0"]
    }
  }
  egress {
    description = "VPC DNS resolver"
    from_port   = 53
    to_port     = 53
    protocol    = "udp"
    cidr_blocks = ["10.90.0.2/32"]
  }
  egress {
    description = "VPC DNS resolver TCP fallback"
    from_port   = 53
    to_port     = 53
    protocol    = "tcp"
    cidr_blocks = ["10.90.0.2/32"]
  }
  egress {
    description = "Amazon time synchronization"
    from_port   = 123
    to_port     = 123
    protocol    = "udp"
    cidr_blocks = ["169.254.169.123/32"]
  }
  egress {
    description = "Approved WireGuard operator endpoint"
    from_port   = 51820
    to_port     = 51820
    protocol    = "udp"
    cidr_blocks = [var.operator_cidr]
  }
}
resource "aws_default_security_group" "restricted" {
  vpc_id  = aws_vpc.platform.id
  ingress = []
  egress  = []
}
resource "aws_iam_role" "node" {
  name = "${var.name}-node"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{ Effect = "Allow", Principal = { Service = "ec2.amazonaws.com" }, Action = "sts:AssumeRole" }]
  })
  # No permission policies: this identity grants no application cloud API access.
}
resource "aws_iam_instance_profile" "node" {
  name = "${var.name}-node"
  role = aws_iam_role.node.name
}
resource "aws_instance" "platform" {
  #checkov:skip=CKV_AWS_88:Standalone edge appliance requires public IP for external ingress
  ami                         = var.ami_id
  instance_type               = var.instance_type
  monitoring                  = true
  ebs_optimized               = true
  iam_instance_profile        = aws_iam_instance_profile.node.name
  subnet_id                   = aws_subnet.platform.id
  associate_public_ip_address = true
  vpc_security_group_ids      = [aws_security_group.platform.id]
  user_data                   = local.bootstrap
  user_data_replace_on_change = true
  disable_api_termination     = true
  metadata_options {
    http_tokens                 = "required"
    http_put_response_hop_limit = 1
  }
  root_block_device {
    encrypted   = true
    volume_size = 40
  }
  tags = { Name = var.name }
  lifecycle { prevent_destroy = true }
}
output "node_public_ip" { value = aws_instance.platform.public_ip }
output "node_private_ip" { value = aws_instance.platform.private_ip }

variable "k3s_version" {
  type = string
  validation {
    condition     = can(regex("^v[0-9]+\\.[0-9]+\\.[0-9]+\\+k3s[0-9]+$", var.k3s_version))
    error_message = "Supply an exact K3s release version."
  }
}
variable "k3s_sha256" {
  type = string
  validation {
    condition     = can(regex("^[a-f0-9]{64}$", var.k3s_sha256))
    error_message = "Supply the independently reviewed amd64 binary SHA-256."
  }
}
variable "operator_public_key" {
  type = string
  validation {
    condition     = can(regex("^[A-Za-z0-9+/]{43}=$", var.operator_public_key))
    error_message = "Supply a WireGuard public key, never its private key."
  }
}
locals {
  bootstrap = join("\n", [
    "#!/usr/bin/env bash",
    "export K3S_VERSION='${var.k3s_version}'",
    "export K3S_SHA256='${var.k3s_sha256}'",
    "export WIREGUARD_ADDRESS='10.200.0.1/24'",
    "export OPERATOR_PUBLIC_KEY='${var.operator_public_key}'",
    file("${path.module}/../../scripts/security/bootstrap-node.sh")
  ])
}
