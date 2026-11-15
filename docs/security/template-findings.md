# Deployment-template findings: triage and remediation

Source: owner-supplied Checkov report from the 15 November 2026 batch. These are future Terraform templates, not a discovery of the running GCP PM2 host's effective configuration. Changes here have NOT been applied to any cloud. No finding is silently suppressed or accepted as harmless; all require a validating scan/plan and relevant design review.

| Check | Priority | Action / current status |
|---|---|---|
| CKV_AWS_23 | P3 | Added group/rule purpose descriptions. Pending scanner retest. |
| CKV_AWS_382 | P2 | Replaced arbitrary-protocol egress with web package/provider ports, scoped DNS/NTP and approved WireGuard endpoint. Pending scanner and boot/network retest. |
| CKV_AWS_88 | P2 design gate | Public IP supports the original single-node web/WireGuard edge. A private-node design needs a separate reachable edge/NAT/management path. Review topology/cost before changing; not resolved by deleting connectivity blindly. |
| CKV_AWS_126 | P3 operational gate | Detailed monitoring can create additional charges. Select a funded/native or portable monitoring plan; no silent opt-in. Finding remains open. |
| CKV_AWS_135 | P3 | Explicitly enable EBS optimization for the selected compatible instance class. Plan/provider validation and scan pending. |
| CKV_AZURE_160 | P2 design gate | Public HTTP was intended for redirect/ACME access, not administration. Review redirect-only exposure and certificate challenge method or remove port 80 after a working alternative is verified. Open. |
| CKV_AZURE_50 | P2 | Disable VM extension operations. Verify chosen bootstrap/patching process works without extensions. Scanner/plan retest pending. |
| CKV_GCP_26 | P2 operational gate | Select a flow-log collection/retention plan and assess costs; do not enable paid logging merely to clear a scanner. Open. |
| CKV_GCP_74 | P3 | Enable private Google API access on the prepared subnet. Pending plan/scan validation. |
| CKV_GCP_106 | P2 design gate | Same HTTP redirect/ACME review as Azure. No management ports should be exposed by this rule. Open. |
| CKV_GCP_38 | P2 key-custody gate | Disk encryption model must be explicitly selected. Do not paste customer-supplied keys into Terraform state to satisfy this check. Document supported key custody, encryption, rotation and recovery with portability requirements. Open. |
| CKV_GCP_40 | P2 design gate | Same private-node/reachable-edge redesign as AWS; do not strand the only WireGuard endpoint or application ingress. Open. |
| CKV2_AWS_11 | P2 operational gate | Select flow-log destination, access, retention and costs; no paid service activation. Open. |
| CKV2_AWS_12 | P2 | Explicitly clear default VPC security-group ingress and egress. Pending scanner/plan retest. |
| CKV_AZURE_119 | P2 design gate | Same edge/private-node decision; removing the public NIC IP without another entry path breaks the prepared design. Open. |
| CKV2_AWS_41 | P3 | Attach a dedicated instance identity with no cloud API permission policies, preserving application portability/least privilege. Pending IAM/provider scan/plan verification. |
| CKV2_AZURE_31 | P2 | Associate the subnet with the prepared NSG in addition to the NIC association. Pending plan and effective-rule verification. |

The owner must approve any residual-risk decision with expiry and compensating controls. No exception is approved by this document. Public IP and redirect HTTP requirements should be evaluated against the actual threat model, not converted into a zero-findings guarantee. Scanner compatibility and new checks may reveal additional findings. The safe corrective changes must still be tested in disposable infrastructure before deployment.

Kubernetes/ZAP finding IDs were not visible in the pasted diagnostic tail; structured extraction must precede remediation. No claim is made that those findings are fixed. The image archive read failure is a verifier artifact-permission defect: only the archive in the private temporary workspace is made scanner-readable, not production files or backup/key material.


## Latest reported template scan

The 15 November 2026 follow-up reports 10 remaining checks: CKV_AWS_260, CKV_AWS_88, CKV_AWS_126, CKV_AZURE_160, CKV_GCP_26, CKV_GCP_106, CKV_GCP_38, CKV_GCP_40, CKV2_AWS_11 and CKV_AZURE_119. CKV_AWS_260 is the AWS counterpart of the existing HTTP redirect/ACME design gate: P2, open until a reviewed HTTPS-only/challenge alternative or justified redirect-only edge design is validated. Other listed controls retain the priorities, cost/topology/key-custody rationale above. No exception or production applicability is inferred automatically.

Several earlier safe corrections are no longer reported by this subsequent source scan; that is configuration-scan evidence, not a tested cloud plan or proof of deployment. All remaining checks stay open and should not be cleared by adding paid services or storing plaintext encryption keys merely to improve a scanner count.
