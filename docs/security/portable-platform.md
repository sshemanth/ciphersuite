# CipherSuite portable security platform

## Delivery status

These are repository changes for a staged rollout, not a completed Google Cloud deployment. The configured local GCP project could be read, but the environment denied access to gcloud credentials. No Kubernetes contexts are configured and Docker's daemon is not running. No cloud resources, DNS records, deployed accounts or production data were changed.

| Pillar | Implemented here | Activation / remaining verification |
|---|---|---|
| IaC | Separate Terraform/OpenTofu HCL roots for GCP, AWS and Azure; restricted network ingress, dedicated GCP node identity, protected disks/instances | Install the IaC CLI/providers, validate plans with real account inputs, configure encrypted remote state and lock providers; no resources have been applied |
| Identity | Keycloak realm requiring password + OTP, PostgreSQL-backed identity deployment, oauth2-proxy PKCE/nonce verification, private identity assertion bridge, explicit issuer/subject membership mapping | Run actual browser enrollment/MFA flow, verify subject header and issuer, provision accounts, rotate bootstrap admin; activate only after staging |
| Network | WireGuard node bootstrap with pinned K3s binary checksum, WireGuard-native inter-node transport, default-deny Kubernetes policies, private app loopback, TLS Gateway API routes | Bootstrap new node; verify CNI enforcement, actual client-IP handling, certificates, private API/admin reachability and edge service exposure |
| Supply chain | GitHub Actions tests, targeted local Semgrep rules, Checkov/Trivy, ZAP baseline, exact tested-image artifact, signed GHCR digest + SBOM, admission policy | First workflow run, dependency/image triage and scanner image digest pinning; authenticated staging DAST and admission negative tests |
| Secrets | SOPS/age policy template, encrypted-secret templates, mounted runtime secret support, consistent encrypted SQLite backup and offline restore utilities | Generate custodian-controlled age keys, replace template recipient, create actual encrypted secrets and test recovery; OpenBao is not deployed |

The example VM sizes are not a promise of free-tier eligibility and may incur charges, especially in the currently configured GCP region. No resources were created. Security software has no required license subscription; production infrastructure, storage and operations still need a budget.

The supported application storage remains SQLite, with exactly one writer and Recreate upgrades. PostgreSQL here stores Keycloak identity data only. Business-data conversion to PostgreSQL and high availability are separate, unimplemented changes. None of these files makes SQLite active-active across clouds.

## Customer payments paused until product completion

Customer payment collection is disabled by default, including when provider API keys are present. Keep PAYMENTS_ENABLED=0 (or unset). Public payment configuration reports enabled=false/isConfigured=false and hides the publishable key; payment mutations return 503 before provider calls or financial writes. The enquiry form remains available. This switch does not disable internal finance-module records. After product completion, run payment acceptance testing before explicitly setting PAYMENTS_ENABLED=1 and restarting the application; signed webhook delivery remains a separate implementation gate.

For the existing PM2 host, pull the new commit, build, and run `PAYMENTS_ENABLED=0 pm2 restart ciphersuite --update-env`. Confirm `/api/payments/hyperswitch/config` reports `enabled:false`. Keep the same value in the server's protected runtime configuration; do not paste credentials into terminal output.

## Application changes and behavioral impact

- Fresh production startup no longer seeds demo data. Existing demo logins and sessions for seeded companies are denied in production. Development retains seeded demo behavior.
- Contact inquiries no longer notify the first administrator globally. Set PLATFORM_SALES_USER_ID to an explicit non-demo admin or leave it empty to keep inquiries out of tenant notifications. Review and remove sensitive historic demo notifications separately.
- Payment confirmation retrieves the saved provider payment, verifies success, amount, currency, payment ID and inquiry metadata, and atomically settles once. An unconfigured provider or development mock cannot settle money. Provider failures no longer masquerade as a sandbox success.
- Webhooks return 503 without updating records until provider-specific authenticated delivery is implemented. This is deliberate containment, not a completed webhook integration. Existing webhook-driven integrations must be checked before rollout; browser confirmation now performs verification.
- Public field sizes/types, quotas, async error handling and login account/IP budgets were added. Quotas are process-local; use shared budgets before deploying multiple app instances.
- Notifications require current source-module access, including named recipients and historic reads/unread counts.
- Production cookies are Secure. Configure PUBLIC_ORIGIN to the exact HTTPS origin. Caddy preserves the original Host. Arbitrary forwarded-host headers no longer change the expected origin.
- Container runs as node (UID/GID 1000), with read-only root in Compose/Kubernetes. Existing data directory ownership must allow UID 1000; deploy.sh adjusts only the directory itself. Review existing file ownership before rollout, do not recursively change live data blindly.
- Optional Hyperswitch credentials are no longer bundled and management ports bind only localhost; Caddy no longer publishes payments/dashboard subdomains. Any previously deployed fixed secrets need independent rotation; merely editing configuration does not rotate existing PostgreSQL passwords or encrypted provider data.

## Existing GCP deployment: safe first release

1. Identify the actual instance/service, deployment method, mounted data volume, current image/commit, DNS and reverse proxy. The repository shows Compose/Caddy; live topology is unverified.
2. Create and restore-test a consistent database backup. Review backup.sh/restore.sh: the legacy scripts package plaintext .env and are not the hardened backup path. Do not rely on copying a live SQLite/WAL directory.
3. On a separate staging copy, change the data ownership to the container UID, set PUBLIC_ORIGIN, choose explicit inquiry routing and configure actual provider credentials.
4. Verify payment provider retrieval returns metadata.inquiry_id, amount, currency and status as expected for your deployed Hyperswitch version/merchant. Test genuine success, failure, mismatch and replay in its sandbox. Do not enable production payments until this passes.
5. Run npm ci, npm test, npm run lint and npm run build; build and scan the container. Regression tests deliberately use the complete Express middleware stack without binding sockets; they do not establish live TLS/proxy behavior.
6. Test your existing login and business workflows in staging. Production demo access will be disabled. Configure Keycloak separately; do not set DISABLE_PASSWORD_LOGIN=1 on the current Compose stack, which has no SSO gateway.
7. Deploy the hardened current-stack release with a known rollback image and consistent data backup. Check authenticated health, customer isolation, permissions, inquiry handling and payment verification.
8. Only then start the Kubernetes migration. Never terraform apply a new IaC root over an existing production machine without a reviewed import/migration plan.

## New portable staging environment

### Infrastructure

Each infra/cloud directory is an independent state root. Names default to ciphersuite-staging. Choose the current cloud first; later repeat the same process on another provider. These roots provision a single VM/network and run the version/checksum-pinned K3s/WireGuard bootstrap, not a production HA fleet.

Install a maintained Terraform CLI (licensing exception) or OpenTofu (strict open-source choice). Use short-lived, least-privilege provider credentials. Populate project/region/zone (GCP), region/AMI (AWS), or subscription/location/public SSH key (Azure), plus a narrow operator_cidr, exact k3s_version, independently reviewed k3s_sha256 and operator_public_key. Only the operator public key enters infrastructure metadata/state; the private key stays with its owner. The AMI/image and instance class must be reviewed for your region. Persist and review .terraform.lock.hcl after initialization.

From the selected root:

```sh
terraform init
terraform fmt -check
terraform validate
terraform plan -out=staging.tfplan
# Review the plan and scanner results before applying to the new staging environment.
terraform apply staging.tfplan
```

Substitute tofu for terraform when using OpenTofu. Keep state/plans outside Git, encrypted and access controlled. Before production use configure a remote backend supporting locking (for example a separately operated TLS-protected PostgreSQL state backend), backups and provider-independent recovery. The roots intentionally do not configure an unverified shared backend. CLI-generated state can contain sensitive information. The same 10.90.0.0 range is used in example roots: change ranges before directly interconnecting clouds to avoid overlap; use distinct WireGuard overlay addresses too.

Public firewall rules expose only web ports and WireGuard UDP to the operator CIDR; not SSH/Kubernetes APIs/databases. First access uses the cloud console, with minimal provider IAM still required. GCP's node service account has no attached roles. AWS/Azure nodes have no workload IAM identity configured. Encryption of underlying cloud disks remains a provider responsibility; application/backup keys are portable.

### Bootstrap and network

The IaC startup script supplies these validated bootstrap inputs automatically. For manual bootstrap on a NEW Ubuntu amd64 staging VM through its trusted console, set K3S_VERSION and an independently reviewed K3S_SHA256, WIREGUARD_ADDRESS=10.200.0.1/24 and OPERATOR_PUBLIC_KEY, then run scripts/security/bootstrap-node.sh as root. It downloads a versioned binary and checks the checksum; it never downloads an executable shell installer. It generates the node's private WireGuard key locally with restrictive permissions, enables encrypted inter-node transport and Kubernetes secret encryption, and disables bundled ingress/load balancing.

Configure the operator peer with a separately generated private key, address 10.200.0.2/32, destination overlay 10.200.0.1/32, node public endpoint UDP 51820, and the node public key printed by bootstrap. Transfer the kubeconfig through the trusted console/private channel and change its API endpoint to https://10.200.0.1:6443. Keep it out of Git. Review Kubernetes runtime audit logging and node patching before production; bootstrap is not a complete CIS benchmark implementation.

Install a maintained Envoy Gateway release with compatible Gateway API CRDs in namespace ingress-system. Install Kyverno and its CRDs. Select scanned, digest-pinned platform image versions; the provided version tags are starting inputs, not immutable approvals. Configure portable edge exposure using your chosen host routing/LB implementation; bootstrap disables ServiceLB and no public endpoint is created automatically. Do not expose port 6443 or database/service NodePorts to the Internet.

Deploy deploy/gateway/edge.yaml after creating edge-tls (covering app and identity hostnames) and identity-tls. BackendTLSPolicy uses Gateway API v1 and validates Keycloak's publicly trusted certificate; install compatible CRDs. A private CA requires an explicit CA-reference policy instead of System trust, never insecure verification. Obtain/renew certificates through cert-manager/ACME or an independently operated CA and verify issuer access without publishing admin routes. The public identity route excludes /admin and /realms/master.

Gateway/NetworkPolicy verification is mandatory: actual Envoy data-plane pods must run in ingress-system, and only they may reach the app listener. Nginx trusts X-Envoy-External-Address only from the configured K3s pod range 10.42.0.0/16; confirm Envoy overwrites this from the actual peer with zero untrusted XFF hops. Change this range if you change cluster addressing. Prove clients cannot spoof IP identity or reach app port 3000; the app binds loopback, proxy binds 8080. Verify metadata endpoint denial and denied cross-namespace connections. TLS protects customer/identity paths; WireGuard protects inter-node transport. This initial single-service system does not install a service mesh or claim service-level mTLS authorization.

### Secrets and identity

1. On a trusted custodian machine, generate age keys using age-keygen. Store recovery material separately from cluster/Git/backup data. No actual keys were generated in this change.
2. Replace the placeholder age recipient in .sops.yaml. Generate independent strong values for gateway, OAuth cookie, OIDC client, database and temporary bootstrap credentials. A gateway key must be at least 32 characters; use openssl rand -hex 32. Cookie secret must encode 32 random bytes. Never paste values into Git or logs.
3. Copy the two secrets.example.yaml files to a private working location, fill them, and encrypt to deploy/secrets/*.enc.yaml using SOPS. Never apply placeholder templates. Kubernetes secrets are base64 containers, not independently encrypted secret storage; bootstrap enables Kubernetes storage encryption and API RBAC still matters.
4. Create namespaces, decrypt/apply through a protected operator process, and securely discard temporary plaintext. An example application pipe is sops decrypt file.enc.yaml | kubectl --context STAGING apply -f -. Ensure the cluster encryption configuration and backups are protected.
5. Create identity-db-tls with a private-CA-signed certificate whose SAN is identity-db.identity.svc.cluster.local, and identity-db-ca ConfigMap with the CA under ca.crt. The JDBC connection uses sslmode=verify-full; do not disable verification to work around certificate errors. Deploy identity with kubectl --context STAGING apply -k deploy/identity. Check database/Keycloak readiness and real TLS. These manifests are single-node staging infrastructure, not highly available identity.
6. Configure the exact issuer/hostname/redirect URL. Realm JSON imports a confidential client, S256 PKCE and required OTP flow. Client secret uses Keycloak environment substitution. Realm import only applies when creating the realm: existing realm changes require an explicit reviewed migration. User email must be verified for oauth2-proxy; configure secure email verification or verified administrator provisioning.
7. Enroll a test user and require OTP, then test login failures, recovery, brute-force defenses and MFA prompts. Access bootstrap administration only through the overlay/port-forward using the canonical hostname/certificate, disable/rotate the bootstrap account after creating an MFA-protected administrator. No SMTP provider is configured by these files.
8. Link a Keycloak immutable subject to an EXISTING non-demo company member using scripts/link-identity.ts. No email auto-linking is performed; IdP roles/company claims cannot select a tenant. For a new company, scripts/provision-company.ts accepts a local JSON filename containing companyName/fullName/email/issuer/subject and creates the membership transactionally with an unguessable unused local password.
9. Apply the reviewed runtime ConfigMap. Enable SSO-only mode only on the Kubernetes gateway stack, after successful mapping tests. App sessions last one hour in SSO mode; IdP logout/disable does not immediately revoke an existing local session. Revoke application sessions explicitly for urgent disablement; implement coordinated back-channel logout before requiring immediate global revocation. Changing roles/modules is reflected on subsequent application requests.

The SSO bridge relies on oauth2-proxy validating the ID token, issuer, audience, nonce and authorization-code flow. Nginx accepts its subject only through auth_request and replaces untrusted identity headers. The application additionally checks a private shared gateway secret, then issuer/subject mapping. This trust boundary must stay private and have credential rotation. Do not expose the application directly or trust arbitrary reverse-proxy headers.

### Release and admission

Security workflow is local source until committed/pushed; it has not run remotely. It scans application/dependencies/IaC/images and runs ZAP baseline against a disposable public surface. Three local Semgrep rules are targeted checks, not complete SAST coverage. Add authenticated staging DAST and business-logic security tests before production approval. Gates fail closed; expected findings need documented remediation or narrowly scoped reviewed exceptions, not blanket ignore flags.

Trusted main pushes publish the exact image artifact tested by the verify job, sign its digest and attach a CycloneDX SBOM with GitHub OIDC. PR runs receive no publishing credentials. A signing action is not proof of a vulnerability-free image. Pin third-party scanner/runtime images to independently reviewed digests before enabling protected production publishing, and update those pins through reviewed changes. Current third-party images are version tags; container execution/scanning/signing could not be tested locally without Docker. Private GHCR pulls require namespace-scoped imagePullSecrets configured in the app service account; no registry token is included in this repository.

Apply deploy/kubernetes/admission.yaml after installing Kyverno. Confirm exact repository casing/workflow identity matches your actual Sigstore certificate. Test that unsigned images, wrong identities and modified digests are rejected. The policy covers CipherSuite GHCR images; separately approve/digest-pin platform images. Set Kyverno admission failure policy to fail closed and protect its RBAC/configuration; otherwise operators can bypass the intended gate.

Set an explicit staging KUBE_CONTEXT, immutable IMAGE and exact SIGNING_IDENTITY, then run scripts/security/deploy-staging.sh. This verifies the signature, performs a server dry-run/diff, applies to the named context and waits for rollout. It does not create secrets/runtime values, install controllers or change DNS. The script requires kubectl, kustomize and cosign. Do not point it at production until every staging acceptance condition passes.

## Backup, cutover and rollback

Use scripts/security/backup-sqlite.ts with DATABASE_PATH and BACKUP_AGE_RECIPIENT and a new .age destination. It creates a consistent VACUUM INTO snapshot, checks integrity and encrypts with age. Plaintext exists briefly in a private temporary directory; use encrypted local storage and controlled operator access. It does not include customer uploads, Keycloak/Postgres, TLS, Kubernetes encryption keys or secrets: back those up separately and encrypt them with independent recovery custody.

Restore offline with BACKUP_AGE_IDENTITY_FILE and scripts/security/restore-sqlite.ts, passing archive and a NEW database destination. It checks integrity/foreign keys, refuses overwrite and removes old sessions. Run with the runtime volume's intended UID. age is not installed in this environment, so actual encrypted backup/restore remains to be rehearsed; do not substitute a fake encryption tool for that check.

For Keycloak, take a consistent pg_dump plus protected realm/signing-key configuration and restore-test it. A realm export alone is not a complete substitute for the identity database. Keep issuer hostname and signing keys stable across the move or plan controlled user reauthentication. Keep the SOPS recovery identities and cluster encryption keys independent of the failed cluster.

For each cloud move: provision destination → install identical platform/policies → restore identity/secrets and a rehearsal database → run tests → stop/fence the source writer → take final consistent backup → restore destination → validate → switch traffic. Never let both SQLite writers run. This initial design has a controlled maintenance window; no zero-downtime/data-loss guarantee is claimed. If writes have occurred at the destination, rollback requires data reconciliation, not merely reverting DNS. Choose explicit RPO/RTO with the owner and measure them in the rehearsal.

## Local verification

- 21 tests pass through actual Express middleware and isolated SQLite, including previous business/tenant tests and new hardening regressions.
- npm run lint and npm run build pass.
- Compose base and optional payments configurations parse successfully; shell scripts pass bash -n.
- App and identity Kustomize configurations render successfully; YAML documents parse.
- Terraform/OpenTofu provider initialization/validation, vulnerability scans, container startup, Keycloak/MFA browser flow, live network enforcement, signatures/admission, encrypted backup/restore and actual GCP deployment remain unverified because required tools/runtime/credentials are unavailable.

Original assessment evidence is retained in docs/security/evidence as historical vulnerable-baseline reproductions. Those programs are not current passing regressions. Use server/hardening.test.ts for current behavior. All findings still need deployed acceptance verification before closure. OpenBao, Flux continuous deployment, metrics/security alerting, production HA, business PostgreSQL conversion and automated cross-cloud state/data synchronization are not implemented by this foundation.

## Primary references

- https://www.keycloak.org/server/configuration-production
- https://oauth2-proxy.github.io/oauth2-proxy/configuration/overview/
- https://kubernetes.io/docs/concepts/security/pod-security-standards/
- https://gateway.envoyproxy.io/docs/install/install-helm/
- https://gateway-api.sigs.k8s.io/reference/api-spec/main/spec/
- https://github.com/getsops/sops
- https://docs.github.com/en/actions/reference/secure-use-reference


## Reduced runtime image follow-up

The candidate container now builds frontend assets and a CommonJS production server bundle, then copies only that bundle, frontend, actual dependency lock inventory and third-party licences into the maintained open-source gcr.io/distroless/nodejs22-debian13 runtime. Registry hosting is an artifact source, not an application dependency on Google Cloud; the image can be mirrored into any OCI registry. The runtime has no npm/Yarn/tsx/Vite, shell, PAM/mount utilities or development-source tree. A dedicated production factory serves the frontend/API without importing Vite or loading .env/seeding demos. Runtime secret files and explicit environment configuration remain supported. Existing PM2 server.ts operation is unchanged.

Bundling does not remove the obligation to scan third-party code: package-lock.json and components.json in /app/runtime describe the actual bundled dependency graph, and the runner still scans the image without ignore-unfixed/blanket exclusions. The build stages still need their own maintained toolchain and source/dependency review. The builder uses a current Debian 13 Node 22 image and pulls current base manifests; production promotion must pin the resulting scanned digest rather than assume floating tags remain unchanged. New container startup, SQLite support, probes, mounts and real HTTP workflows must pass on the server before any production container migration.

The image runs as UID/GID 1000 and starts /nodejs/bin/node /app/server.cjs. PATH includes /nodejs/bin for existing node-based health checks; Kubernetes command was adjusted accordingly. Compose deployment remains a separate migration from the current PM2 service. A new image scan may still report findings: no zero-CVE claim is made from source changes or local bundle tests.
