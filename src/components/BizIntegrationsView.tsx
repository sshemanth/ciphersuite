import { WorkspaceHeading } from './WorkspaceUI';
import {
  CheckCircle2,
  Copy,
  Download,
  Fingerprint,
  KeyRound,
  Link2,
  Mail,
  MessageSquare,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { FormEvent, useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../utils/apiClient';
import {
  clearProofPin,
  getStoredProofPin,
  storeProofPin,
} from '../utils/proofPin';
import { registerBrowserPasskey, WebAuthnRegisterOptions } from '../utils/webauthn';

export type IntegrationsTab = 'channels' | 'spam' | 'passkeys';

interface IntegrationConnection {
  id: string;
  tenantId: string;
  userId: string;
  provider: 'gmail' | 'outlook';
  accountIdentifier: string;
  tokenExpiresAt: string;
  webhookSubscriptionId: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

interface TenantSpamRules {
  companyId?: string;
  blockDisposable: boolean;
  blockPlusAliases: boolean;
  requireMxRecords: boolean;
  filterBulkHeaders: boolean;
  allowlistDomains: string[];
  blocklistDomains: string[];
  updatedAt?: string;
}

interface RegisteredPasskey {
  id: string;
  credentialId: string;
  deviceName: string;
  counter: number;
  transports: string[];
  createdAt: string;
  lastUsedAt: string;
}

interface LinkedIdentityProvider {
  id: string;
  provider: 'google' | 'microsoft';
  email: string;
  createdAt: string;
  updatedAt: string;
}

interface BizIntegrationsViewProps {
  initialTab?: IntegrationsTab;
  embedded?: boolean;
  companyId?: string;
}

const CHANNEL_CATALOG: Array<{
  provider: 'gmail' | 'outlook';
  title: string;
  subtitle: string;
  webhookBadge: string;
  defaultIdentifier: string;
  placeholder: string;
}> = [
  {
    provider: 'gmail',
    title: 'Google Gmail API',
    subtitle: 'Real-time Gmail inbox & outbound sync via Google Cloud Pub/Sub users.watch notifications',
    webhookBadge: 'POST /api/webhooks/gmail · Pub/Sub Push',
    defaultIdentifier: 'sales-desk@meridian.io',
    placeholder: 'team@company.com',
  },
  {
    provider: 'outlook',
    title: 'Microsoft Graph Outlook',
    subtitle: 'Bidirectional Microsoft 365 & Exchange Online mail sync via /me/messages subscriptions',
    webhookBadge: 'POST /api/webhooks/outlook · validationToken + clientState',
    defaultIdentifier: 'enterprise-desk@meridian.io',
    placeholder: 'desk@company.com',
  },
];

export function BizIntegrationsView({ initialTab = 'channels', embedded = false, companyId }: BizIntegrationsViewProps) {
  const [activeTab, setActiveTab] = useState<IntegrationsTab>(initialTab);
  const [connections, setConnections] = useState<IntegrationConnection[]>([]);
  const [spamRules, setSpamRules] = useState<TenantSpamRules>({
    blockDisposable: true,
    blockPlusAliases: true,
    requireMxRecords: true,
    filterBulkHeaders: true,
    allowlistDomains: [],
    blocklistDomains: [],
  });
  const [passkeys, setPasskeys] = useState<RegisteredPasskey[]>([]);
  const [identityProviders, setIdentityProviders] = useState<LinkedIdentityProvider[]>([]);

  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Connect Channel Modal State
  const [connectingProvider, setConnectingProvider] = useState<'gmail' | 'outlook' | null>(null);
  const [accountIdentifier, setAccountIdentifier] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [refreshToken, setRefreshToken] = useState('');
  const [webhookSecret, setWebhookSecret] = useState('');
  const [submittingChannel, setSubmittingChannel] = useState(false);

  // Domain Allowlist / Blocklist inputs
  const [newAllowDomain, setNewAllowDomain] = useState('');
  const [newBlockDomain, setNewBlockDomain] = useState('');
  const [savingRules, setSavingRules] = useState(false);

  // Live Email Guard Tester
  const [testEmailInput, setTestEmailInput] = useState('john.doe+trial@yopmail.com');
  const [testingEmail, setTestingEmail] = useState(false);
  const [testEmailVerdict, setTestEmailVerdict] = useState<{
    valid: boolean;
    normalizedEmail: string;
    canonicalEmail: string;
    domain: string;
    hasPlusTag: boolean;
    disposable: boolean;
    mxValid: boolean;
    mxRecords: string[];
    reason?: string;
    errorCode?: string;
  } | null>(null);

  // New Passkey Registration State
  const [newPasskeyDeviceName, setNewPasskeyDeviceName] = useState('MacBook Pro Touch ID · Enterprise Key');
  const [registeringPasskey, setRegisteringPasskey] = useState(false);

  // Tenant Proof Key Pinning State
  const [proofPublicKey, setProofPublicKey] = useState<{
    keyFingerprint: string;
    publicKeyPem: string;
    algorithm: string;
  } | null>(null);
  const [proofSavedSeparately, setProofSavedSeparately] = useState(false);
  const [storedProofPin, setStoredProofPin] = useState(() =>
    companyId ? getStoredProofPin(companyId) : ''
  );

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    setStoredProofPin(companyId ? getStoredProofPin(companyId) : '');
  }, [companyId]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [intRes, pkRes] = await Promise.all([
        apiRequest<{ connections: IntegrationConnection[]; spamRules: TenantSpamRules }>('/api/integrations'),
        apiRequest<{ passkeys: RegisteredPasskey[]; identityProviders: LinkedIdentityProvider[] }>('/api/auth/passkeys'),
      ]);
      setConnections(intRes.connections);
      setSpamRules(intRes.spamRules);
      setPasskeys(pkRes.passkeys);
      setIdentityProviders(pkRes.identityProviders);
      if (companyId) {
        try {
          const pkInfo = await apiRequest<{
            keyFingerprint: string;
            publicKeyPem: string;
            algorithm: string;
          }>(`/api/proof/${encodeURIComponent(companyId)}/public-key`);
          setProofPublicKey(pkInfo);
        } catch {
          // Evidence CRM may be disabled by feature flag
        }
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openConnectModal = (provider: 'gmail' | 'outlook') => {
    const spec = CHANNEL_CATALOG.find((c) => c.provider === provider);
    setConnectingProvider(provider);
    setAccountIdentifier(spec?.defaultIdentifier ?? '');
    setAccessToken('');
    setRefreshToken('');
    setWebhookSecret('');
    setError(null);
  };

  const handleConnectChannel = async (e: FormEvent) => {
    e.preventDefault();
    if (!connectingProvider) return;
    setSubmittingChannel(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/integrations/${connectingProvider}/connect`, {
        method: 'POST',
        body: JSON.stringify({
          accountIdentifier: accountIdentifier.trim(),
          accessToken: accessToken.trim() || undefined,
          refreshToken: refreshToken.trim() || undefined,
          webhookSecret: webhookSecret.trim() || undefined,
        }),
      });
      setConnectingProvider(null);
      setNotice(
        `Connected ${connectingProvider.toUpperCase()} channel (${accountIdentifier.trim()}) with AES-256-GCM encrypted token custody.`
      );
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmittingChannel(false);
    }
  };

  const handleRefreshToken = async (conn: IntegrationConnection) => {
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{
        ok: boolean;
        refreshed: boolean;
        tokenExpiresAt: string;
      }>(`/api/integrations/${conn.id}/refresh`, {
        method: 'POST',
        body: JSON.stringify({}),
      });
      setNotice(
        `Verified & refreshed ${conn.provider.toUpperCase()} token for ${conn.accountIdentifier} (Valid until ${res.tokenExpiresAt.slice(0, 19).replace('T', ' ')} UTC).`
      );
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDisconnectChannel = async (conn: IntegrationConnection) => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/integrations/${conn.id}`, { method: 'DELETE' });
      setNotice(`Disconnected ${conn.provider.toUpperCase()} channel (${conn.accountIdentifier}).`);
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleSimulateWebhook = async (provider: 'gmail' | 'outlook') => {
    setError(null);
    setNotice(null);
    try {
      const msgId = `sim_${provider}_${Date.now()}`;
      if (provider === 'gmail') {
        await apiRequest('/api/integrations/gmail/simulate', {
          method: 'POST',
          body: JSON.stringify({
            externalMessageId: msgId,
            from: 'h.lindqvist@nordicsfreight.se',
            to: 'sales-desk@meridian.io',
            subject: 'Gmail Pub/Sub Sync: Updated Q4 Freight Telemetry Order',
            bodyText:
              'Hello team, confirming our Q4 telemetry rollout schedule for Stockholm and Gothenburg.',
          }),
        });
      } else {
        await apiRequest('/api/webhooks/outlook', {
          method: 'POST',
          body: JSON.stringify({
            value: [
              {
                resourceData: {
                  externalMessageId: msgId,
                  from: 'n.patel@heliosclearing.com',
                  to: 'enterprise-desk@meridian.io',
                  subject: 'Microsoft Graph Webhook: Settlement Node Approval',
                  bodyPreview:
                    'Our compliance board signed off on the Frankfurt clearing node expansion.',
                },
              },
            ],
          }),
        });
      }
      setNotice(
        `Simulated inbound ${provider.toUpperCase()} webhook (${msgId}) — synced to CRM Contact Timeline!`
      );
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleSaveSpamRules = async (nextRules: TenantSpamRules) => {
    setSavingRules(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiRequest<{ ok: boolean; rules: TenantSpamRules }>('/api/spam-rules', {
        method: 'PUT',
        body: JSON.stringify(nextRules),
      });
      setSpamRules(res.rules);
      setNotice('Saved tenant Email & Spam Guard rules.');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSavingRules(false);
    }
  };

  const handleAddAllowDomain = () => {
    const clean = newAllowDomain.trim().toLowerCase().replace(/^@/, '');
    if (!clean) return;
    if (spamRules.allowlistDomains.includes(clean)) {
      setNewAllowDomain('');
      return;
    }
    const next = {
      ...spamRules,
      allowlistDomains: [...spamRules.allowlistDomains, clean],
    };
    setNewAllowDomain('');
    void handleSaveSpamRules(next);
  };

  const handleRemoveAllowDomain = (domain: string) => {
    const next = {
      ...spamRules,
      allowlistDomains: spamRules.allowlistDomains.filter((d) => d !== domain),
    };
    void handleSaveSpamRules(next);
  };

  const handleAddBlockDomain = () => {
    const clean = newBlockDomain.trim().toLowerCase().replace(/^@/, '');
    if (!clean) return;
    if (spamRules.blocklistDomains.includes(clean)) {
      setNewBlockDomain('');
      return;
    }
    const next = {
      ...spamRules,
      blocklistDomains: [...spamRules.blocklistDomains, clean],
    };
    setNewBlockDomain('');
    void handleSaveSpamRules(next);
  };

  const handleRemoveBlockDomain = (domain: string) => {
    const next = {
      ...spamRules,
      blocklistDomains: spamRules.blocklistDomains.filter((d) => d !== domain),
    };
    void handleSaveSpamRules(next);
  };

  const handleTestEmailGuard = async (e: FormEvent) => {
    e.preventDefault();
    if (!testEmailInput.trim()) return;
    setTestingEmail(true);
    setError(null);
    try {
      const res = await apiRequest<NonNullable<typeof testEmailVerdict>>('/api/auth/validate-email', {
        method: 'POST',
        body: JSON.stringify({
          email: testEmailInput.trim(),
          rejectPlusAliases: spamRules.blockPlusAliases,
          checkMx: spamRules.requireMxRecords,
        }),
      });
      setTestEmailVerdict(res);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setTestingEmail(false);
    }
  };

  const handleRegisterPasskey = async (e: FormEvent) => {
    e.preventDefault();
    setRegisteringPasskey(true);
    setError(null);
    setNotice(null);
    try {
      const deviceLabel = newPasskeyDeviceName.trim() || 'MacBook Pro Touch ID · Enterprise Key';
      const options = await apiRequest<WebAuthnRegisterOptions>('/api/auth/passkeys/register/options', {
        method: 'POST',
        body: JSON.stringify({ deviceName: deviceLabel }),
      });

      const regPayload = await registerBrowserPasskey(options, deviceLabel);

      await apiRequest('/api/auth/passkeys/register/verify', {
        method: 'POST',
        body: JSON.stringify(regPayload),
      });

      setNotice(`Registered WebAuthn Passkey "${deviceLabel}".`);
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setRegisteringPasskey(false);
    }
  };

  const handleRevokePasskey = async (id: string, deviceName: string) => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/api/auth/passkeys/${id}`, { method: 'DELETE' });
      setNotice(`Revoked Passkey "${deviceName}".`);
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div className="workspace-integrations workspace-page space-y-6">
      {!embedded && <WorkspaceHeading eyebrow="Workspace settings / Connections" title="Connected tools. Protected work." description="Bring your email into the workspace, manage sign-in methods and control unwanted messages." icon={ShieldCheck} />}
      {/* Sub-navigation Tabs */}
      <div
        role="tablist"
        aria-label="Integrations and security sections"
        className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-300 w-fit"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'channels'}
          onClick={() => setActiveTab('channels')}
          className={`px-3.5 py-1.5 text-sm rounded-md transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'channels'
              ? 'bg-white text-slate-950 font-bold shadow-xs border border-slate-300'
              : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/60 font-semibold'
          }`}
        >
          <Link2 className="w-3.5 h-3.5 text-sky-700" />
          <span>Email connections</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'spam'}
          onClick={() => setActiveTab('spam')}
          className={`px-3.5 py-1.5 text-sm rounded-md transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'spam'
              ? 'bg-white text-slate-950 font-bold shadow-xs border border-slate-300'
              : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/60 font-semibold'
          }`}
        >
          <ShieldAlert className="w-3.5 h-3.5 text-emerald-700" />
          <span>Spam &amp; Domain Guard Rules</span>
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'passkeys'}
          onClick={() => setActiveTab('passkeys')}
          className={`px-3.5 py-1.5 text-sm rounded-md transition-colors cursor-pointer flex items-center gap-1.5 ${
            activeTab === 'passkeys'
              ? 'bg-white text-slate-950 font-bold shadow-xs border border-slate-300'
              : 'text-slate-700 hover:text-slate-950 hover:bg-slate-200/60 font-semibold'
          }`}
        >
          <KeyRound className="w-3.5 h-3.5 text-[#0B1220]" />
          <span>Passkeys &amp; Linked Identity Providers ({passkeys.length})</span>
        </button>
      </div>

      {notice && (
        <div className="px-4 py-2.5 rounded-lg border border-emerald-200 bg-emerald-50 text-sm font-semibold text-emerald-900 flex items-center justify-between gap-3">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            aria-label="Dismiss notice"
            className="text-emerald-800 hover:text-emerald-950"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="px-4 py-2.5 rounded-lg border border-red-300 bg-red-50 text-sm font-semibold text-red-900 flex items-center justify-between gap-3"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="text-red-800 hover:text-red-950"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* TAB 1: EXTERNAL CHANNELS */}
      {activeTab === 'channels' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {CHANNEL_CATALOG.map((item) => {
            const conn = connections.find((c) => c.provider === item.provider);
            return (
              <div
                key={item.provider}
                className="ep-card p-5 bg-white border border-slate-300 shadow-xs flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700">
                        <Mail className="w-4 h-4" />
                      </div>
                      <div>
                        <h2 className="font-display text-base font-bold text-slate-900">{item.title}</h2>
                        <span className="font-mono text-sm text-slate-600 font-semibold">
                          {item.webhookBadge}
                        </span>
                      </div>
                    </div>
                    {conn ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-sm font-mono font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        Connected
                      </span>
                    ) : (
                      <span className="inline-flex items-center px-2 py-0.5 rounded-full text-sm font-mono font-semibold bg-slate-100 text-slate-700 border border-slate-300">
                        Not Connected
                      </span>
                    )}
                  </div>

                  <p className="text-sm text-slate-700 font-medium leading-relaxed">{item.subtitle}</p>

                  {conn && (
                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm space-y-1 font-mono">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600">Account:</span>
                        <span className="font-bold text-slate-900 truncate">{conn.accountIdentifier}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600">Subscription:</span>
                        <span className="text-slate-800 truncate">{conn.webhookSubscriptionId}</span>
                      </div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-slate-600">Expires:</span>
                        <span className="text-slate-800 truncate">
                          {conn.tokenExpiresAt ? conn.tokenExpiresAt.slice(0, 16).replace('T', ' ') : 'Auto-Renew'}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openConnectModal(item.provider)}
                    className="h-8 px-3 rounded-[10px] bg-[#0B5CAB] hover:bg-[#0A2857] text-white text-sm font-semibold cursor-pointer inline-flex items-center gap-1.5 shadow-2xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>{conn ? 'Update Credentials' : 'Connect Channel'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSimulateWebhook(item.provider)}
                    className="h-8 px-2.5 rounded-lg border border-sky-300 bg-sky-50 hover:bg-sky-100 text-sky-900 text-sm font-semibold cursor-pointer inline-flex items-center gap-1"
                    title="Send a test inbound webhook event into the CRM Contact Timeline"
                  >
                    <Send className="w-3 h-3 text-sky-700" />
                    <span>Simulate Inbound Webhook</span>
                  </button>

                  {conn && (
                    <>
                      <button
                        type="button"
                        onClick={() => void handleRefreshToken(conn)}
                        className="h-8 px-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Refresh Token Now</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDisconnectChannel(conn)}
                        className="h-8 px-2.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-sm font-semibold cursor-pointer inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Disconnect</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Connect Channel Modal */}
      {connectingProvider && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/35 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="connect-channel-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-white border border-slate-300 shadow-2xl p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 id="connect-channel-title" className="font-display text-lg font-bold text-slate-900">
                  Connect {connectingProvider.toUpperCase()} Channel
                </h3>
                <p className="text-sm text-slate-600 font-medium mt-0.5">
                  OAuth tokens are sealed at rest with AES-256-GCM (12-byte IV + 16-byte authentication tag).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setConnectingProvider(null)}
                className="p-1 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleConnectChannel} className="space-y-3.5">
              <div>
                <label htmlFor="conn-identifier" className="block text-sm font-bold text-slate-900 mb-1">
                  Connected Mailbox Email Address
                </label>
                <input
                  id="conn-identifier"
                  type="text"
                  required
                  value={accountIdentifier}
                  onChange={(e) => setAccountIdentifier(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-[#445E78]/20 focus:border-[#445E78]"
                />
              </div>

              <div>
                <label htmlFor="conn-access-token" className="block text-sm font-bold text-slate-900 mb-1">
                  OAuth Access Token / System User Token (Optional in Sandbox)
                </label>
                <input
                  id="conn-access-token"
                  type="password"
                  value={accessToken}
                  onChange={(e) => setAccessToken(e.target.value)}
                  placeholder="Leave blank to provision sandbox token automatically"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-[#445E78]/20 focus:border-[#445E78]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="conn-refresh-token" className="block text-sm font-bold text-slate-900 mb-1">
                    Refresh Token (Optional)
                  </label>
                  <input
                    id="conn-refresh-token"
                    type="password"
                    value={refreshToken}
                    onChange={(e) => setRefreshToken(e.target.value)}
                    placeholder="Auto-refresh token"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 font-medium"
                  />
                </div>
                <div>
                  <label htmlFor="conn-webhook-secret" className="block text-sm font-bold text-slate-900 mb-1">
                    Webhook Secret / ClientState
                  </label>
                  <input
                    id="conn-webhook-secret"
                    type="password"
                    value={webhookSecret}
                    onChange={(e) => setWebhookSecret(e.target.value)}
                    placeholder="HMAC / clientState secret"
                    className="w-full h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 font-medium"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setConnectingProvider(null)}
                  className="h-9 px-3.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingChannel}
                  className="h-9 px-4 rounded-[10px] bg-[#0B5CAB] hover:bg-[#0A2857] text-white text-sm font-semibold shadow-xs cursor-pointer"
                >
                  {submittingChannel ? 'Encrypting & Connecting…' : 'Save & Seal Connection'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: SPAM & DOMAIN GUARD RULES */}
      {activeTab === 'spam' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="ep-card p-5 bg-white border border-slate-300 shadow-xs space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Zero-Trust Email &amp; Inbound Spam Guard Controls
              </h2>
              <p className="text-sm text-slate-600 font-medium mt-0.5">
                Applied across signup, OAuth 2.0 callbacks, CRM contact creation, and inbound webhooks.
              </p>
            </div>

            <div className="divide-y divide-slate-200">
              {[
                {
                  key: 'blockDisposable' as const,
                  title: 'Block Disposable & Temporary Email Domains',
                  desc: 'Rejects 400+ disposable providers (yopmail.com, mailinator.com, 10minutemail.com) and any subdomains.',
                },
                {
                  key: 'blockPlusAliases' as const,
                  title: 'Normalize +tag Aliases & Gmail Dots',
                  desc: 'Canonicalizes user+tag@domain.com and Gmail dots so duplicate accounts cannot bypass limits.',
                },
                {
                  key: 'requireMxRecords' as const,
                  title: 'Require Live DNS MX Record Verification',
                  desc: 'Performs live dns.resolveMx() checks with 15-minute TTL cache and rejects domains without mail servers.',
                },
                {
                  key: 'filterBulkHeaders' as const,
                  title: 'Filter Bulk & Automated Inbound Emails',
                  desc: 'Ignores inbound webhook emails carrying Auto-Submitted, Precedence: bulk/junk/list, or X-Spam-Flag: YES.',
                },
              ].map((item) => {
                const enabled = spamRules[item.key];
                return (
                  <div key={item.key} className="py-3 flex items-center justify-between gap-4">
                    <div>
                      <div className="text-sm font-bold text-slate-900">{item.title}</div>
                      <div className="text-sm text-slate-600 font-medium mt-0.5">{item.desc}</div>
                    </div>
                    <button
                      type="button"
                      disabled={savingRules}
                      onClick={() =>
                        void handleSaveSpamRules({
                          ...spamRules,
                          [item.key]: !enabled,
                        })
                      }
                      aria-pressed={enabled}
                      className={`px-3 py-1 rounded-full text-sm font-mono font-bold border transition-colors cursor-pointer shrink-0 ${
                        enabled
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : 'bg-slate-100 border-slate-300 text-slate-600'
                      }`}
                    >
                      {enabled ? 'ENABLED' : 'PAUSED'}
                    </button>
                  </div>
                );
              })}
            </div>

            {/* Allowlist & Blocklist Editors */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200">
              <div className="space-y-2">
                <label htmlFor="allowlist-domain-input" className="block text-sm font-bold text-slate-900">
                  Tenant Allowlist Domains ({spamRules.allowlistDomains.length})
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="allowlist-domain-input"
                    type="text"
                    value={newAllowDomain}
                    onChange={(e) => setNewAllowDomain(e.target.value)}
                    placeholder="partner.io"
                    className="flex-1 h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleAddAllowDomain}
                    className="h-8 px-3 rounded-lg bg-[#0B1220] text-white text-sm font-semibold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {spamRules.allowlistDomains.map((d) => (
                    <span
                      key={d}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-sm font-mono font-semibold text-emerald-900"
                    >
                      {d}
                      <button
                        type="button"
                        onClick={() => handleRemoveAllowDomain(d)}
                        aria-label={`Remove ${d} from allowlist`}
                        className="text-emerald-700 hover:text-emerald-950 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label htmlFor="blocklist-domain-input" className="block text-sm font-bold text-slate-900">
                  Tenant Blocklist Domains ({spamRules.blocklistDomains.length})
                </label>
                <div className="flex gap-1.5">
                  <input
                    id="blocklist-domain-input"
                    type="text"
                    value={newBlockDomain}
                    onChange={(e) => setNewBlockDomain(e.target.value)}
                    placeholder="competitor-spam.org"
                    className="flex-1 h-8 px-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 font-mono"
                  />
                  <button
                    type="button"
                    onClick={handleAddBlockDomain}
                    className="h-8 px-3 rounded-lg bg-[#0B1220] text-white text-sm font-semibold cursor-pointer"
                  >
                    Block
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {spamRules.blocklistDomains.map((d) => (
                    <span
                      key={d}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-red-50 border border-red-200 text-sm font-mono font-semibold text-red-900"
                    >
                      {d}
                      <button
                        type="button"
                        onClick={() => handleRemoveBlockDomain(d)}
                        aria-label={`Remove ${d} from blocklist`}
                        className="text-red-700 hover:text-red-950 cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Live Email Guard Inspector */}
          <div className="ep-card p-5 bg-white border border-slate-300 shadow-xs space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Test Any Email Against Guard
              </h2>
              <p className="text-sm text-slate-600 font-medium mt-0.5">
                Inspect disposable domain detection, subdomain walking, +alias canonicalization, and live DNS MX lookup.
              </p>
            </div>

            <form onSubmit={handleTestEmailGuard} className="flex gap-2">
              <input
                type="text"
                value={testEmailInput}
                onChange={(e) => setTestEmailInput(e.target.value)}
                placeholder="e.g. user+tag@sub.yopmail.com"
                className="flex-1 h-10 px-3 rounded-lg border border-slate-300 bg-white text-sm font-mono text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#445E78]/20 focus:border-[#445E78]"
              />
              <button
                type="submit"
                disabled={testingEmail}
                className="h-10 px-4 rounded-[10px] bg-[#0B5CAB] hover:bg-[#0A2857] text-white text-sm font-semibold cursor-pointer shrink-0"
              >
                {testingEmail ? 'Checking…' : 'Verify Email'}
              </button>
            </form>

            {testEmailVerdict && (
              <div
                className={`p-4 rounded-xl border space-y-2.5 text-sm ${
                  testEmailVerdict.valid
                    ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950'
                    : 'bg-red-50/70 border-red-300 text-red-950'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-display font-bold text-sm">
                    Verdict: {testEmailVerdict.valid ? 'Allowed (Valid Corporate Email)' : 'Blocked by Spam Guard'}
                  </span>
                  <span className="font-mono text-sm font-bold px-2 py-0.5 rounded bg-white border border-slate-300">
                    {testEmailVerdict.errorCode || 'OK'}
                  </span>
                </div>
                {testEmailVerdict.reason && (
                  <p className="font-semibold text-red-800">{testEmailVerdict.reason}</p>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200/80 font-mono text-sm">
                  <div>
                    <span className="text-slate-600">Normalized:</span>{' '}
                    <span className="font-bold text-slate-900">{testEmailVerdict.normalizedEmail}</span>
                  </div>
                  <div>
                    <span className="text-slate-600">Canonical:</span>{' '}
                    <span className="font-bold text-slate-900">{testEmailVerdict.canonicalEmail}</span>
                  </div>
                  <div>
                    <span className="text-slate-600">Disposable:</span>{' '}
                    <span className="font-bold text-slate-900">
                      {testEmailVerdict.disposable ? 'YES (Blocked)' : 'NO'}
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-600">MX Records:</span>{' '}
                    <span className="font-bold text-slate-900">
                      {testEmailVerdict.mxValid
                        ? testEmailVerdict.mxRecords.join(', ') || 'Verified'
                        : 'Invalid / Missing'}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: PASSKEYS & LINKED IDENTITY PROVIDERS */}
      {activeTab === 'passkeys' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <div className="ep-card p-5 bg-white border border-slate-300 shadow-xs space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                  <Fingerprint className="w-4 h-4 text-[#445E78]" />
                  <span>WebAuthn Hardware Passkeys (FIDO2)</span>
                </h2>
                <p className="text-sm text-slate-600 font-medium mt-0.5">
                  Phishing-resistant P-256 / RS256 hardware security keys and biometric authenticators with clone-detection counters.
                </p>
              </div>
            </div>

            <form onSubmit={handleRegisterPasskey} className="flex flex-wrap sm:flex-nowrap gap-2">
              <input
                type="text"
                value={newPasskeyDeviceName}
                onChange={(e) => setNewPasskeyDeviceName(e.target.value)}
                placeholder="e.g. YubiKey 5C NFC or Touch ID"
                className="flex-1 h-9 px-3 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 font-medium"
              />
              <button
                type="submit"
                disabled={registeringPasskey}
                className="h-9 px-3.5 rounded-[10px] bg-[#0B5CAB] hover:bg-[#0A2857] text-white text-sm font-semibold cursor-pointer inline-flex items-center gap-1.5 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{registeringPasskey ? 'Registering…' : 'Register New Passkey'}</span>
              </button>
            </form>

            {loading ? (
              <div className="h-24 bg-slate-100 rounded-lg animate-pulse" />
            ) : passkeys.length === 0 ? (
              <div className="p-6 text-center rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-600 font-medium">
                No passkeys registered yet. Click &ldquo;Register New Passkey&rdquo; above to enroll a hardware key or biometric passkey.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {passkeys.map((pk) => (
                  <div key={pk.id} className="p-3.5 bg-white flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-slate-900 truncate">{pk.deviceName}</span>
                        <span className="px-1.5 py-0.5 rounded bg-sky-50 border border-sky-200 font-mono text-sm font-bold text-sky-800">
                          Counter: {pk.counter}
                        </span>
                      </div>
                      <div className="font-mono text-sm text-slate-600 truncate mt-0.5">
                        ID: {pk.credentialId} · Transports: {pk.transports.join(', ') || 'internal'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleRevokePasskey(pk.id, pk.deviceName)}
                      aria-label={`Revoke passkey ${pk.deviceName}`}
                      className="h-8 px-2.5 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-sm font-semibold cursor-pointer inline-flex items-center gap-1 shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Revoke</span>
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="ep-card p-5 bg-white border border-slate-300 shadow-xs space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Linked OAuth 2.0 Identity Providers
              </h2>
              <p className="text-sm text-slate-600 font-medium mt-0.5">
                Direct PKCE (S256) identity bindings verified with cryptographic state and OIDC nonce.
              </p>
            </div>

            {identityProviders.length === 0 ? (
              <div className="p-6 text-center rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-600 font-medium">
                No external OAuth identity providers linked to this user yet. Sign in with Google or Microsoft on the login screen to auto-link your verified corporate email.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl overflow-hidden">
                {identityProviders.map((idp) => (
                  <div key={idp.id} className="p-3.5 bg-white flex items-center justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-slate-900 uppercase font-mono">
                        {idp.provider === 'google' ? 'Google Workspace OAuth 2.0' : 'Microsoft Entra ID OIDC'}
                      </div>
                      <div className="font-mono text-sm text-slate-600 mt-0.5">{idp.email}</div>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 font-mono text-sm font-bold text-emerald-800">
                      PKCE Verified
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="ep-card p-5 bg-white border border-slate-300 shadow-xs space-y-4 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                  <KeyRound className="w-4 h-4 text-[#445E78]" />
                  <span>Proof key (Company Settings)</span>
                </h2>
                <p className="text-sm text-slate-600 font-medium mt-0.5">
                  Save and pin your company Ed25519 proof key fingerprint locally. The server endpoint only discovers the key; your browser pin is the trust anchor.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full font-mono text-xs font-bold border ${
                  storedProofPin
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-amber-50 border-amber-200 text-amber-800'
                }`}
              >
                {storedProofPin ? 'Pinned' : 'Not pinned — authenticity cannot be verified.'}
              </span>
            </div>

            {proofPublicKey && companyId ? (
              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Current Ed25519 key fingerprint (SHA-256)
                  </div>
                  <pre className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 font-mono text-xs text-slate-900 break-all whitespace-pre-wrap">
                    {proofPublicKey.keyFingerprint}
                  </pre>
                </div>

                <div className="space-y-1">
                  <div className="text-xs font-bold uppercase tracking-wider text-slate-600">
                    Current Ed25519 public key (PEM)
                  </div>
                  <pre className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 font-mono text-xs text-slate-900 break-all whitespace-pre-wrap">
                    {proofPublicKey.publicKeyPem}
                  </pre>
                </div>

                <label className="inline-flex items-center gap-2 text-sm text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={proofSavedSeparately}
                    onChange={(e) => setProofSavedSeparately(e.target.checked)}
                    className="accent-[#0B1220]"
                  />
                  <span>I have saved this fingerprint outside CipherSuite</span>
                </label>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard?.writeText(proofPublicKey.keyFingerprint);
                      setNotice('Proof key fingerprint copied.');
                    }}
                    className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy fingerprint</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const blob = new Blob([proofPublicKey.publicKeyPem], {
                        type: 'application/x-pem-file',
                      });
                      const url = URL.createObjectURL(blob);
                      const link = document.createElement('a');
                      link.href = url;
                      link.download = `ciphersuite-proof-public-key-${companyId}.pem`;
                      link.click();
                      URL.revokeObjectURL(url);
                    }}
                    className="h-9 px-3 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-semibold cursor-pointer inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download public key</span>
                  </button>
                  <button
                    type="button"
                    disabled={!proofSavedSeparately}
                    onClick={() => {
                      storeProofPin(companyId, proofPublicKey.keyFingerprint);
                      const persisted = getStoredProofPin(companyId);
                      setStoredProofPin(persisted);
                      if (persisted) {
                        setNotice('Proof key pinned in browser local storage.');
                      }
                    }}
                    className="h-9 px-3.5 rounded-[10px] bg-[#0B5CAB] hover:bg-[#0A2857] disabled:opacity-50 text-white text-sm font-semibold cursor-pointer"
                  >
                    Pin this key
                  </button>
                  {storedProofPin && (
                    <button
                      type="button"
                      onClick={() => {
                        clearProofPin(companyId);
                        setStoredProofPin('');
                        setProofSavedSeparately(false);
                        setNotice('Cleared stored proof key pin from this browser.');
                      }}
                      className="h-9 px-3 rounded-lg border border-red-200 bg-white hover:bg-red-50 text-red-700 text-sm font-semibold cursor-pointer"
                    >
                      Clear pin
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 text-sm text-slate-600 font-medium">
                No company proof signing key loaded for discovery.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
