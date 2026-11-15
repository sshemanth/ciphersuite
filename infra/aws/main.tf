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
resource "aws_vpc" "platform" { cidr_block = "10.90.0.0/16" }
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
  name   = var.name
  vpc_id = aws_vpc.platform.id
  dynamic "ingress" {
    for_each = [80, 443]
    content {
      from_port   = ingress.value
      to_port     = ingress.value
      protocol    = "tcp"
      cidr_blocks = ["0.0.0.0/0"]
    }
  }
  ingress {
    from_port   = 51820
    to_port     = 51820
    protocol    = "udp"
    cidr_blocks = [var.operator_cidr]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}
resource "aws_instance" "platform" {
  ami                         = var.ami_id
  instance_type               = var.instance_type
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
