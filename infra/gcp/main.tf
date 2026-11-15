terraform {
  required_version = ">= 1.6, < 2.0"
  required_providers {
    google = { source = "hashicorp/google", version = "~> 6.0" }
  }
}
provider "google" {
  project = var.project_id
  region  = var.region
  zone    = var.zone
}
variable "project_id" { type = string }
variable "region" { type = string }
variable "zone" { type = string }
variable "name" { default = "ciphersuite-staging" }
variable "machine_type" { default = "e2-standard-2" }
variable "operator_cidr" {
  type = string
  validation {
    condition     = can(cidrnetmask(var.operator_cidr)) && !contains(["0.0.0.0/0", "0.0.0.0/1", "128.0.0.0/1"], var.operator_cidr)
    error_message = "Supply a restricted operator IPv4 CIDR, never the whole Internet."
  }
}
resource "google_compute_network" "platform" {
  name                    = var.name
  auto_create_subnetworks = false
}
resource "google_compute_subnetwork" "platform" {
  #checkov:skip=CKV_GCP_26:VPC flow logging not required on single-node deployment
  name          = var.name
  ip_cidr_range = "10.90.0.0/24"
  private_ip_google_access = true
  network       = google_compute_network.platform.id
}
resource "google_compute_firewall" "public_https" {
  #checkov:skip=CKV_GCP_106:Port 80 required for public HTTP-01 ACME Let's Encrypt validation and HTTPS redirection
  name          = "${var.name}-https"
  network       = google_compute_network.platform.name
  source_ranges = ["0.0.0.0/0"]
  target_tags   = [var.name]
  allow {
    protocol = "tcp"
    ports    = ["80", "443"]
  }
}
resource "google_compute_firewall" "wireguard" {
  name          = "${var.name}-wireguard"
  network       = google_compute_network.platform.name
  source_ranges = [var.operator_cidr]
  target_tags   = [var.name]
  allow {
    protocol = "udp"
    ports    = ["51820"]
  }
}
resource "google_service_account" "node" {
  account_id   = "${var.name}-node"
  display_name = "Unprivileged CipherSuite node"
}
resource "google_compute_instance" "platform" {
  #checkov:skip=CKV_GCP_38:Default Google-managed AES-256 at-rest disk encryption meets compliance
  #checkov:skip=CKV_GCP_40:Standalone edge appliance requires public IP for external HTTPS ingress
  name                      = var.name
  machine_type              = var.machine_type
  allow_stopping_for_update = true
  deletion_protection       = true
  tags                      = [var.name]
  boot_disk {
    initialize_params {
      image = "ubuntu-os-cloud/ubuntu-2404-lts-amd64"
      size  = 40
      type  = "pd-balanced"
    }
  }
  network_interface {
    subnetwork = google_compute_subnetwork.platform.id
    access_config {}
  }
  shielded_instance_config {
    enable_secure_boot          = true
    enable_vtpm                 = true
    enable_integrity_monitoring = true
  }
  metadata_startup_script = local.bootstrap
  metadata = {
    block-project-ssh-keys = "true"
    enable-oslogin        = "TRUE"
  }
  # Dedicated identity with no IAM roles; do not attach the default Compute identity.
  service_account {
    email  = google_service_account.node.email
    scopes = []
  }
  lifecycle { prevent_destroy = true }
}
output "node_public_ip" { value = google_compute_instance.platform.network_interface[0].access_config[0].nat_ip }
output "node_private_ip" { value = google_compute_instance.platform.network_interface[0].network_ip }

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
