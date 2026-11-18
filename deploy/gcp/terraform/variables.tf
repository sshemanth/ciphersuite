terraform {
  required_version = ">= 1.5.0"
  required_providers {
    google = {
      source  = "hashicorp/google"
      version = "~> 6.0"
    }
  }
}

provider "google" {
  project = var.project_id
  region  = var.region
  zone    = var.zone
}

variable "project_id" { type = string }
variable "region" {
  type    = string
  default = "australia-southeast1"
}
variable "zone" {
  type    = string
  default = "australia-southeast1-a"
}
variable "instance_name" {
  type    = string
  default = "ciphersuite-prod"
}
variable "machine_type" {
  type    = string
  default = "e2-small"
}
variable "disk_size_gb" {
  type    = number
  default = 40
}
variable "domain" {
  type        = string
  default     = "ciphersuite.software"
  description = "Public hostname served by Caddy (DNS is managed in Cloudflare)."
}
variable "backup_bucket_name" {
  type        = string
  default     = ""
  description = "Globally unique GCS bucket. Defaults to <project>-ciphersuite-backups."
}
variable "admin_members" {
  type        = list(string)
  default     = []
  description = "Google identities allowed to use OS Login and IAP TCP forwarding, e.g. user:you@example.com."
}
variable "cloudflare_ip_ranges" {
  type = list(string)
  default = [
    "173.245.48.0/20", "103.21.244.0/22", "103.22.200.0/22", "103.31.4.0/22",
    "141.101.64.0/18", "108.162.192.0/18", "190.93.240.0/20", "188.114.96.0/20",
    "197.234.240.0/22", "198.41.128.0/17", "162.158.0.0/15", "104.16.0.0/13",
    "104.24.0.0/14", "172.64.0.0/13", "131.0.72.0/22",
  ]
}
variable "iap_source_ranges" {
  type    = list(string)
  default = ["35.235.240.0/20"]
}

variable "alert_email" {
  type        = string
  default     = "contact@ciphersuite.software"
  description = "Email address for uptime and error alerts."
}
