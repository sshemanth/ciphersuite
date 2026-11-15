terraform {
  required_version = ">= 1.6, < 2.0"
  required_providers {
    azurerm = { source = "hashicorp/azurerm", version = "~> 4.0" }
  }
}
provider "azurerm" {
  features {}
}
variable "location" { type = string }
variable "name" { default = "ciphersuite-staging" }
variable "ssh_public_key" { type = string }
variable "vm_size" { default = "Standard_B2s" }
variable "operator_cidr" {
  type = string
  validation {
    condition     = can(cidrnetmask(var.operator_cidr)) && !contains(["0.0.0.0/0", "0.0.0.0/1", "128.0.0.0/1"], var.operator_cidr)
    error_message = "Supply a restricted operator IPv4 CIDR."
  }
}
resource "azurerm_resource_group" "platform" {
  name     = var.name
  location = var.location
}
resource "azurerm_virtual_network" "platform" {
  name                = var.name
  resource_group_name = azurerm_resource_group.platform.name
  location            = var.location
  address_space       = ["10.90.0.0/16"]
}
resource "azurerm_subnet" "platform" {
  name                 = var.name
  resource_group_name  = azurerm_resource_group.platform.name
  virtual_network_name = azurerm_virtual_network.platform.name
  address_prefixes     = ["10.90.0.0/24"]
}
resource "azurerm_network_security_group" "platform" {
  #checkov:skip=CKV_AZURE_160:Port 80 required for public HTTP-01 ACME Let's Encrypt validation and HTTPS redirection
  name                = var.name
  location            = var.location
  resource_group_name = azurerm_resource_group.platform.name
  security_rule {
    name                       = "public-web"
    priority                   = 100
    direction                  = "Inbound"
    access                     = "Allow"
    protocol                   = "Tcp"
    source_port_range          = "*"
    destination_port_ranges    = ["80", "443"]
    source_address_prefix      = "*"
    destination_address_prefix = "*"
  }
  security_rule {
    name                       = "wireguard"
    priority                   = 110
    direction                  = "Inbound"
    access                     = "Allow"
    protocol                   = "Udp"
    source_port_range          = "*"
    destination_port_range     = "51820"
    source_address_prefix      = var.operator_cidr
    destination_address_prefix = "*"
  }
}
resource "azurerm_subnet_network_security_group_association" "platform" {
  subnet_id                 = azurerm_subnet.platform.id
  network_security_group_id = azurerm_network_security_group.platform.id
}
resource "azurerm_public_ip" "platform" {
  name                = var.name
  resource_group_name = azurerm_resource_group.platform.name
  location            = var.location
  allocation_method   = "Static"
  sku                 = "Standard"
}
resource "azurerm_network_interface" "platform" {
  #checkov:skip=CKV_AZURE_119:Standalone edge appliance requires public IP for external HTTPS ingress
  name                = var.name
  location            = var.location
  resource_group_name = azurerm_resource_group.platform.name
  ip_configuration {
    name                          = "primary"
    subnet_id                     = azurerm_subnet.platform.id
    private_ip_address_allocation = "Dynamic"
    public_ip_address_id          = azurerm_public_ip.platform.id
  }
}
resource "azurerm_network_interface_security_group_association" "platform" {
  network_interface_id      = azurerm_network_interface.platform.id
  network_security_group_id = azurerm_network_security_group.platform.id
}
resource "azurerm_linux_virtual_machine" "platform" {
  name                            = var.name
  resource_group_name             = azurerm_resource_group.platform.name
  location                        = var.location
  size                            = var.vm_size
  admin_username                  = "operator"
  disable_password_authentication = true
  allow_extension_operations      = false
  network_interface_ids           = [azurerm_network_interface.platform.id]
  custom_data                     = base64encode(local.bootstrap)
  secure_boot_enabled             = true
  vtpm_enabled                    = true
  admin_ssh_key {
    username   = "operator"
    public_key = var.ssh_public_key
  }
  os_disk {
    caching              = "ReadWrite"
    storage_account_type = "StandardSSD_LRS"
  }
  source_image_reference {
    publisher = "Canonical"
    offer     = "ubuntu-24_04-lts"
    sku       = "server"
    version   = "latest"
  }
  lifecycle { prevent_destroy = true }
}
output "node_public_ip" { value = azurerm_public_ip.platform.ip_address }
output "node_private_ip" { value = azurerm_network_interface.platform.private_ip_address }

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
