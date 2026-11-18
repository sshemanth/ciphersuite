locals {
  backup_bucket = var.backup_bucket_name != "" ? var.backup_bucket_name : "${var.project_id}-ciphersuite-backups"
  app_secrets = [
    "RESEND_API_KEY",
    "BREVO_API_KEY",
    "GOOGLE_CLIENT_SECRET",
    "MICROSOFT_CLIENT_SECRET",
    "OUTLOOK_WEBHOOK_CLIENT_STATE",
    "GMAIL_WEBHOOK_SECRET",
    "HYPERSWITCH_API_KEY",
    "SSO_GATEWAY_SECRET",
    "INVOICE_SIGNING_KEY",
    "INVOICE_SIGNING_CERT",
    "PLATFORM_SIGNING_KEY",
    "ENCRYPTION_KEY",
    "AI_SEAL_SECRET",
  ]
}

resource "google_project_service" "services" {
  for_each = toset([
    "compute.googleapis.com",
    "iap.googleapis.com",
    "storage.googleapis.com",
    "secretmanager.googleapis.com",
    "logging.googleapis.com",
    "monitoring.googleapis.com",
    "oslogin.googleapis.com",
  ])
  service            = each.key
  disable_on_destroy = false
}

resource "google_compute_network" "net" {
  name                    = "${var.instance_name}-net"
  auto_create_subnetworks = false
  depends_on              = [google_project_service.services]
}

resource "google_compute_subnetwork" "subnet" {
  name                     = "${var.instance_name}-subnet"
  ip_cidr_range            = "10.20.0.0/24"
  region                   = var.region
  network                  = google_compute_network.net.id
  private_ip_google_access = true
}

resource "google_compute_firewall" "web" {
  name          = "${var.instance_name}-web"
  network       = google_compute_network.net.name
  direction     = "INGRESS"
  source_ranges = var.cloudflare_ip_ranges
  target_tags   = ["ciphersuite"]

  allow {
    protocol = "tcp"
    ports    = ["80", "443"]
  }
}

resource "google_compute_firewall" "iap_ssh" {
  name          = "${var.instance_name}-iap-ssh"
  network       = google_compute_network.net.name
  direction     = "INGRESS"
  source_ranges = var.iap_source_ranges
  target_tags   = ["ciphersuite"]

  allow {
    protocol = "tcp"
    ports    = ["22"]
  }
}

resource "google_compute_address" "app" {
  name   = "${var.instance_name}-ip"
  region = var.region
}

resource "google_service_account" "app" {
  account_id   = "${var.instance_name}-app"
  display_name = "CipherSuite production VM"
}

resource "google_storage_bucket" "backups" {
  name                        = local.backup_bucket
  location                    = var.region
  uniform_bucket_level_access = true
  public_access_prevention    = "enforced"
  force_destroy               = false

  versioning {
    enabled = true
  }

  lifecycle_rule {
    condition {
      age = 30
    }
    action {
      type = "Delete"
    }
  }

  depends_on = [google_project_service.services]
}

resource "google_storage_bucket_iam_member" "app_backups" {
  bucket = google_storage_bucket.backups.name
  role   = "roles/storage.objectAdmin"
  member = "serviceAccount:${google_service_account.app.email}"
}

resource "google_project_iam_member" "app_logging" {
  project = var.project_id
  role    = "roles/logging.logWriter"
  member  = "serviceAccount:${google_service_account.app.email}"
}

resource "google_project_iam_member" "app_monitoring" {
  project = var.project_id
  role    = "roles/monitoring.metricWriter"
  member  = "serviceAccount:${google_service_account.app.email}"
}

resource "google_secret_manager_secret" "app" {
  for_each  = toset(local.app_secrets)
  secret_id = "ciphersuite-${lower(replace(each.key, "_", "-"))}"

  replication {
    auto {}
  }

  labels = {
    app = "ciphersuite"
  }

  depends_on = [google_project_service.services]
}

resource "google_secret_manager_secret_iam_member" "app" {
  for_each  = google_secret_manager_secret.app
  secret_id = each.value.secret_id
  role      = "roles/secretmanager.secretAccessor"
  member    = "serviceAccount:${google_service_account.app.email}"
}

resource "google_project_iam_member" "admin_os_login" {
  for_each = toset(var.admin_members)
  project  = var.project_id
  role     = "roles/compute.osAdminLogin"
  member   = each.key
}

resource "google_project_iam_member" "admin_iap" {
  for_each = toset(var.admin_members)
  project  = var.project_id
  role     = "roles/iap.tunnelResourceAccessor"
  member   = each.key
}

#trivy:ignore:AVD-GCP-0031
# Public IP is required as the Cloudflare origin. Ingress is restricted to
# Cloudflare ranges on 80/443 and to IAP on 22; no other ports are exposed.
resource "google_compute_instance" "app" {
  name         = var.instance_name
  machine_type = var.machine_type
  zone         = var.zone
  tags         = ["ciphersuite"]
  labels = {
    app = "ciphersuite"
    env = "production"
  }

  boot_disk {
    initialize_params {
      image = "ubuntu-os-cloud/ubuntu-2404-lts-amd64"
      size  = var.disk_size_gb
      type  = "pd-balanced"
    }
  }

  network_interface {
    network    = google_compute_network.net.id
    subnetwork = google_compute_subnetwork.subnet.id

    access_config {
      nat_ip = google_compute_address.app.address
    }
  }

  service_account {
    email  = google_service_account.app.email
    scopes = ["cloud-platform"]
  }

  metadata = {
    enable-oslogin         = "TRUE"
    block-project-ssh-keys = "TRUE"
    startup-script         = file("${path.module}/../cloud-init.sh")
  }

  shielded_instance_config {
    enable_secure_boot          = true
    enable_vtpm                 = true
    enable_integrity_monitoring = true
  }

  allow_stopping_for_update = true
  deletion_protection       = true

  depends_on = [
    google_project_service.services,
    google_compute_firewall.web,
    google_compute_firewall.iap_ssh,
  ]
}

resource "google_compute_resource_policy" "daily_snapshot" {
  name   = "${var.instance_name}-daily-snapshot"
  region = var.region

  snapshot_schedule_policy {
    schedule {
      daily_schedule {
        days_in_cycle = 1
        start_time    = "03:00"
      }
    }

    retention_policy {
      max_retention_days    = 14
      on_source_disk_delete = "KEEP_AUTO_SNAPSHOTS"
    }
  }
}

resource "google_compute_disk_resource_policy_attachment" "daily_snapshot" {
  name = google_compute_resource_policy.daily_snapshot.name
  disk = google_compute_instance.app.name
  zone = var.zone
}

resource "google_monitoring_notification_channel" "email" {
  display_name = "CipherSuite on-call"
  type         = "email"
  labels = {
    email_address = var.alert_email
  }
}

resource "google_monitoring_uptime_check_config" "health" {
  display_name = "CipherSuite public health"
  timeout      = "10s"
  period       = "60s"

  http_check {
    path         = "/healthz"
    port         = 443
    use_ssl      = true
    validate_ssl = true
  }

  monitored_resource {
    type = "uptime_url"
    labels = {
      project_id = var.project_id
      host       = var.domain
    }
  }
}

resource "google_monitoring_alert_policy" "uptime" {
  display_name = "CipherSuite health check failing"
  combiner     = "OR"

  conditions {
    display_name = "Uptime check failed for 2 minutes"

    condition_threshold {
      filter          = "metric.type=\"monitoring.googleapis.com/uptime_check/check_passed\" AND resource.type=\"uptime_url\" AND metric.label.check_id=\"${google_monitoring_uptime_check_config.health.uptime_check_id}\""
      comparison      = "COMPARISON_LT"
      threshold_value = 1
      duration        = "120s"

      trigger {
        count = 1
      }
    }
  }

  notification_channels = [google_monitoring_notification_channel.email.id]

  alert_strategy {
    auto_close = "1800s"
  }
}

resource "google_logging_metric" "auth_failure" {
  name        = "ciphersuite_auth_failure"
  description = "401 responses on authentication endpoints"
  filter      = "resource.type=\"gce_instance\" AND jsonPayload.message:\"auth_failure\""

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
  }
}

resource "google_logging_metric" "http_5xx" {
  name        = "ciphersuite_http_5xx"
  description = "Server responses with status >= 500"
  filter      = "resource.type=\"gce_instance\" AND jsonPayload.message:\"http_5xx\""

  metric_descriptor {
    metric_kind = "DELTA"
    value_type  = "INT64"
  }
}

resource "google_monitoring_alert_policy" "auth_failure" {
  depends_on   = [google_logging_metric.auth_failure]
  display_name = "CipherSuite authentication failure spike"
  combiner     = "OR"

  conditions {
    display_name = "Auth failures observed"

    condition_threshold {
      filter          = "metric.type=\"logging.googleapis.com/user/ciphersuite_auth_failure\" AND resource.type=\"gce_instance\""
      comparison      = "COMPARISON_GT"
      threshold_value = 0
      duration        = "60s"

      aggregations {
        alignment_period   = "300s"
        per_series_aligner = "ALIGN_COUNT"
      }

      trigger {
        count = 1
      }
    }
  }

  notification_channels = [google_monitoring_notification_channel.email.id]

  alert_strategy {
    auto_close = "1800s"
  }
}

resource "google_monitoring_alert_policy" "http_5xx" {
  depends_on   = [google_logging_metric.http_5xx]
  display_name = "CipherSuite server errors"
  combiner     = "OR"

  conditions {
    display_name = "5xx responses observed"

    condition_threshold {
      filter          = "metric.type=\"logging.googleapis.com/user/ciphersuite_http_5xx\" AND resource.type=\"gce_instance\""
      comparison      = "COMPARISON_GT"
      threshold_value = 0
      duration        = "60s"

      aggregations {
        alignment_period   = "300s"
        per_series_aligner = "ALIGN_COUNT"
      }

      trigger {
        count = 1
      }
    }
  }

  notification_channels = [google_monitoring_notification_channel.email.id]

  alert_strategy {
    auto_close = "1800s"
  }
}
