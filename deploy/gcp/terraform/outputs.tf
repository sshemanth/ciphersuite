output "instance_name" {
  value = google_compute_instance.app.name
}

output "external_ip" {
  value = google_compute_address.app.address
}

output "backup_bucket" {
  value = google_storage_bucket.backups.name
}

output "domain" {
  value = var.domain
}

output "iap_ssh" {
  value = "gcloud compute ssh ${google_compute_instance.app.name} --zone ${var.zone} --tunnel-through-iap"
}

output "secret_ids" {
  value = { for key, secret in google_secret_manager_secret.app : key => secret.secret_id }
}

output "dns_instruction" {
  value = "Create a proxied A record for ${var.domain} pointing at ${google_compute_address.app.address}, then deploy."
}
