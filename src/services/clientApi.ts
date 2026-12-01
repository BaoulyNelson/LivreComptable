// ============================================================================
// CLIENT HTTP REST — CLAIRLIVRE (100 % API, ZÉRO localStorage)
// Dialogue avec le serveur API (/api/v1/...) ou directement avec Django/MySQL
// via VITE_API_URL / le proxy serveur.
// ============================================================================

import type {
  AbonnementEntreprise,
  ApercuAdminPlateforme,
  CodeDevise,
  ConfigPlateforme,
  DevisSouscription,
  EntrepriseResumePlateforme,
  FrequenceFacturation,
  HistoriqueAbonnement,
  ModaliteSouscription,
  PaiementAbonnement,
  ParametresEntreprise,
  PlanAbonnement,
  TypeRole,
  UtilisateurResumePlateforme,
} from '../types/comptabilite';
import type { InstantaneEspace } from './serviceDonnees';

const BASE_API = (
  (typeof import.meta !== 'undefined' &&
    (import.meta as unknown as { env?: Record<string, string | undefined> }).env?.VITE_API_URL) ||
  ''
).replace(/\/$/, '');

let jetonSessionMemoire: string | null = null;
let entrepriseActiveMemoire: string | null = null;

export function definirContexteApi(options: {
  token?: string | null;
  companyId?: string | null;
}): void {
  if (options.token !== undefined) {
    jetonSessionMemoire = options.token;
  }
  if (options.companyId !== undefined) {
    entrepriseActiveMemoire = options.companyId;
  }
}

export interface ReponseEspaceApi {
  authenticated: boolean;
  sessionToken?: string;
  currentUserId?: string;
  currentUserName?: string;
  currentUserRole?: TypeRole;
  isSuperuser?: boolean;
  isStaff?: boolean;
  attachedCompaniesCount?: number;
  platform?: ConfigPlateforme;
  workspace: InstantaneEspace | null;
  usedBytes?: number;
  updatedAt?: string;
}

export interface ReponseAuthApi {
  ok: boolean;
  status?: 'authenticated' | 'onboarding_required';
  requires2FA?: boolean;
  requiresPhoneOtp?: boolean;
  challengeId?: string;
  maskedPhone?: string;
  expiresInSeconds?: number;
  resendCooldownSeconds?: number;
  retryAfterSeconds?: number;
  phoneE164?: string;
  phoneVerified?: boolean;
  phoneVerifiedAt?: string;
  userPreview?: { name: string; role: TypeRole; companyName: string };
  error?: string;
  code?: string;
  invitedEmail?: string;
  googleEmail?: string;
  email?: string;
  name?: string;
  googleSub?: string;
  googleIdToken?: string;
  mode?: 'existing' | 'invitation' | 'created';
  sessionToken?: string;
  access?: string;
  currentUserId?: string;
  currentUserName?: string;
  currentUserRole?: TypeRole;
  isSuperuser?: boolean;
  isStaff?: boolean;
  attachedCompaniesCount?: number;
  workspace?: InstantaneEspace;
  subscription?: AbonnementEntreprise;
  payment?: PaiementAbonnement | null;
  quote?: DevisSouscription;
}

export interface ReponseMonAbonnementApi {
  ok: boolean;
  canManage: boolean;
  subscription?: AbonnementEntreprise;
  plan?: PlanAbonnement;
  plans: PlanAbonnement[];
  trialAlert: {
    isWarning: boolean;
    daysRemaining: number | null;
    message: string | null;
  };
  userLimit: {
    allowed: boolean;
    currentActiveUsers: number;
    maxUsers: number | null;
    reason?: string;
  };
  payments: PaiementAbonnement[];
  history: HistoriqueAbonnement[];
  gateway: {
    code: string;
    configured: boolean;
    devSimulationAllowed: boolean;
  };
  error?: string;
}

async function appelApi<T>(chemin: string, init: RequestInit = {}): Promise<{
  status: number;
  ok: boolean;
  data: T;
}> {
  const entetes = new Headers(init.headers);
  if (!entetes.has('Content-Type') && init.body) {
    entetes.set('Content-Type', 'application/json');
  }
  if (jetonSessionMemoire) {
    entetes.set('Authorization', `Bearer ${jetonSessionMemoire}`);
  }
  if (entrepriseActiveMemoire) {
    entetes.set('X-Company-Id', entrepriseActiveMemoire);
  }

  const reponse = await fetch(`${BASE_API}${chemin}`, {
    ...init,
    headers: entetes,
    credentials: 'include',
  });

  const texte = await reponse.text();
  let data = {} as T;
  if (texte) {
    try {
      data = JSON.parse(texte) as T;
    } catch {
      data = {} as T;
    }
  }
  return { status: reponse.status, ok: reponse.ok, data };
}

export const clientApi = {
  async chargerEspaceEtSession(): Promise<ReponseEspaceApi> {
    const res = await appelApi<ReponseEspaceApi>('/api/v1/noyau/espace/', { method: 'GET' });
    if (res.data.workspace?.activeCompanyId) {
      entrepriseActiveMemoire = res.data.workspace.activeCompanyId;
    }
    return res.data;
  },

  async sauvegarderEspace(workspace: InstantaneEspace): Promise<{ ok: boolean; usedBytes?: number }> {
    if (workspace.activeCompanyId) {
      entrepriseActiveMemoire = workspace.activeCompanyId;
    }
    const res = await appelApi<{ ok?: boolean; usedBytes?: number }>('/api/v1/noyau/espace/', {
      method: 'PUT',
      body: JSON.stringify({ workspace }),
    });
    return { ok: res.ok && (res.data.ok ?? true), usedBytes: res.data.usedBytes };
  },

  async reinitialiserEspace(): Promise<ReponseEspaceApi> {
    const res = await appelApi<ReponseEspaceApi>('/api/v1/noyau/espace/reinitialiser/', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    return res.data;
  },

  async mettreAJourPlateforme(partiel: Partial<ConfigPlateforme>): Promise<ConfigPlateforme | null> {
    const res = await appelApi<ConfigPlateforme>('/api/v1/noyau/plateforme/', {
      method: 'PATCH',
      body: JSON.stringify(partiel),
    });
    return res.ok ? res.data : null;
  },

  async connexionRapide(utilisateurId?: string): Promise<ReponseAuthApi> {
    const res = await appelApi<ReponseAuthApi>('/api/v1/auth/connexion-rapide/', {
      method: 'POST',
      body: JSON.stringify({ utilisateurId }),
    });
    const token = res.data.sessionToken || res.data.access;
    if (token) jetonSessionMemoire = token;
    if (res.data.workspace?.activeCompanyId) {
      entrepriseActiveMemoire = res.data.workspace.activeCompanyId;
    }
    return res.data;
  },

  async connexionIdentifiants(parametres: {
    identifier?: string;
    email?: string;
    password: string;
    twoFactorCode?: string;
  }): Promise<ReponseAuthApi> {
    const identifier = (parametres.identifier ?? parametres.email ?? '').trim();
    const res = await appelApi<ReponseAuthApi & { detail?: string }>('/api/v1/auth/connexion/', {
      method: 'POST',
      body: JSON.stringify({
        identifier,
        password: parametres.password,
        twoFactorCode: parametres.twoFactorCode,
      }),
    });
    const token = res.data.sessionToken || res.data.access;
    if (res.ok && token) jetonSessionMemoire = token;
    if (res.data.workspace?.activeCompanyId) {
      entrepriseActiveMemoire = res.data.workspace.activeCompanyId;
    }
    if (!res.ok && !res.data.error && res.data.detail) {
      return {
        ok: false,
        error: res.data.detail,
        requires2FA: res.data.requires2FA,
        userPreview: res.data.userPreview,
        retryAfterSeconds: res.data.retryAfterSeconds,
      };
    }
    return res.data;
  },

  async demanderConnexionTelephone(parametres: {
    phone: string;
    countryCode: string;
    password: string;
  }): Promise<ReponseAuthApi> {
    const res = await appelApi<ReponseAuthApi & { detail?: string }>('/api/v1/auth/telephone/connexion/', {
      method: 'POST',
      body: JSON.stringify({
        phone: parametres.phone,
        countryCode: parametres.countryCode,
        country_code: parametres.countryCode,
        password: parametres.password,
      }),
    });
    if (!res.ok) {
      return {
        ok: false,
        error: res.data.error || res.data.detail || 'Impossible de lancer la connexion par téléphone.',
        retryAfterSeconds: res.data.retryAfterSeconds,
      };
    }
    return res.data;
  },

  async verifierOtpTelephone(parametres: {
    challengeId: string;
    code: string;
  }): Promise<ReponseAuthApi> {
    const res = await appelApi<ReponseAuthApi & { detail?: string }>('/api/v1/auth/telephone/verifier-otp/', {
      method: 'POST',
      body: JSON.stringify({
        challengeId: parametres.challengeId,
        challenge_id: parametres.challengeId,
        code: parametres.code,
      }),
    });
    const token = res.data.sessionToken || res.data.access;
    if (res.ok && token) jetonSessionMemoire = token;
    if (res.data.workspace?.activeCompanyId) {
      entrepriseActiveMemoire = res.data.workspace.activeCompanyId;
    }
    if (!res.ok) {
      return {
        ok: false,
        error: res.data.error || res.data.detail || 'Code de vérification invalide.',
        retryAfterSeconds: res.data.retryAfterSeconds,
      };
    }
    return res.data;
  },

  async renvoyerOtpTelephone(parametres: {
    challengeId: string;
  }): Promise<ReponseAuthApi> {
    const res = await appelApi<ReponseAuthApi & { detail?: string }>('/api/v1/auth/telephone/renvoyer-otp/', {
      method: 'POST',
      body: JSON.stringify({
        challengeId: parametres.challengeId,
        challenge_id: parametres.challengeId,
      }),
    });
    if (!res.ok) {
      return {
        ok: false,
        error: res.data.error || res.data.detail || 'Impossible de renvoyer le code SMS.',
        retryAfterSeconds: res.data.retryAfterSeconds,
      };
    }
    return res.data;
  },

  async demanderOtpVerificationTelephoneProfil(parametres: {
    phone: string;
    countryCode: string;
  }): Promise<ReponseAuthApi> {
    const res = await appelApi<ReponseAuthApi & { detail?: string }>(
      '/api/v1/auth/profil/telephone/demander-otp/',
      {
        method: 'POST',
        body: JSON.stringify({
          phone: parametres.phone,
          countryCode: parametres.countryCode,
          country_code: parametres.countryCode,
        }),
      }
    );
    if (!res.ok) {
      return {
        ok: false,
        error: res.data.error || res.data.detail || "Impossible d'envoyer le code SMS.",
        retryAfterSeconds: res.data.retryAfterSeconds,
        workspace: res.data.workspace,
      };
    }
    return res.data;
  },

  async verifierOtpTelephoneProfil(parametres: {
    challengeId: string;
    code: string;
  }): Promise<ReponseAuthApi> {
    const res = await appelApi<ReponseAuthApi & { detail?: string }>(
      '/api/v1/auth/profil/telephone/verifier-otp/',
      {
        method: 'POST',
        body: JSON.stringify({
          challengeId: parametres.challengeId,
          challenge_id: parametres.challengeId,
          code: parametres.code,
        }),
      }
    );
    if (!res.ok) {
      return {
        ok: false,
        error: res.data.error || res.data.detail || 'Code de vérification invalide.',
        retryAfterSeconds: res.data.retryAfterSeconds,
      };
    }
    return res.data;
  },

  async inscriptionEspace(parametres: {
    fullName: string;
    email: string;
    username?: string;
    phone?: string;
    countryCode?: string;
    password: string;
    companyName: string;
    sector: ParametresEntreprise['sector'];
    country: string;
    city: string;
    primaryCurrency: CodeDevise;
    nif?: string;
    fiscalYearStartMonth?: number;
    planTier?: 'essai_30j' | 'gratuit_limite' | 'pro';
    planCode?: string;
    modality?: ModaliteSouscription;
    billingCycle?: FrequenceFacturation;
    idempotencyKey?: string;
    twoFactorEnabled?: boolean;
  }): Promise<ReponseAuthApi> {
    const corps = {
      ...parametres,
      full_name: parametres.fullName,
      country_code: parametres.countryCode,
      company_name: parametres.companyName,
      primary_currency: parametres.primaryCurrency,
      fiscal_year_start_month: parametres.fiscalYearStartMonth,
      plan_tier: parametres.planTier,
      plan_code: parametres.planCode,
      billing_cycle: parametres.billingCycle,
      idempotency_key: parametres.idempotencyKey,
      two_factor_enabled: parametres.twoFactorEnabled,
    };
    const res = await appelApi<ReponseAuthApi & { detail?: string }>('/api/v1/auth/inscription/', {
      method: 'POST',
      body: JSON.stringify(corps),
    });
    const token = res.data.sessionToken || res.data.access;
    if (res.ok && token) jetonSessionMemoire = token;
    if (res.data.workspace?.activeCompanyId) {
      entrepriseActiveMemoire = res.data.workspace.activeCompanyId;
    }
    if (!res.ok && !res.data.error && res.data.detail) {
      return { ok: false, error: res.data.detail };
    }
    return res.data;
  },

  async accepterInvitation(parametres: {
    codeOrEmail: string;
    fullName: string;
    email: string;
    username?: string;
    phone?: string;
    countryCode?: string;
    password: string;
    twoFactorEnabled?: boolean;
  }): Promise<ReponseAuthApi> {
    const corps = {
      ...parametres,
      code_or_email: parametres.codeOrEmail,
      full_name: parametres.fullName,
      country_code: parametres.countryCode,
      two_factor_enabled: parametres.twoFactorEnabled,
    };
    const res = await appelApi<ReponseAuthApi & { detail?: string }>('/api/v1/auth/invitation/', {
      method: 'POST',
      body: JSON.stringify(corps),
    });
    const token = res.data.sessionToken || res.data.access;
    if (res.ok && token) jetonSessionMemoire = token;
    if (res.data.workspace?.activeCompanyId) {
      entrepriseActiveMemoire = res.data.workspace.activeCompanyId;
    }
    if (!res.ok && !res.data.error && res.data.detail) {
      return { ok: false, error: res.data.detail };
    }
    return res.data;
  },

  async connexionGoogle(parametres: {
    flow?: 'login' | 'register' | 'invite';
    idToken?: string;
    email?: string;
    fullName?: string;
    phone?: string;
    countryCode?: string;
    googleSub?: string;
    companyName?: string;
    sector?: ParametresEntreprise['sector'];
    country?: string;
    city?: string;
    primaryCurrency?: CodeDevise;
    nif?: string;
    fiscalYearStartMonth?: number;
    planTier?: 'essai_30j' | 'gratuit_limite' | 'pro';
    planCode?: string;
    modality?: ModaliteSouscription;
    billingCycle?: FrequenceFacturation;
    idempotencyKey?: string;
    twoFactorEnabled?: boolean;
    invitationCode?: string;
  }): Promise<ReponseAuthApi> {
    const corps = {
      ...parametres,
      id_token: parametres.idToken,
      country_code: parametres.countryCode,
      company_name: parametres.companyName,
      primary_currency: parametres.primaryCurrency,
      fiscal_year_start_month: parametres.fiscalYearStartMonth,
      plan_tier: parametres.planTier,
      plan_code: parametres.planCode,
      billing_cycle: parametres.billingCycle,
      idempotency_key: parametres.idempotencyKey,
      two_factor_enabled: parametres.twoFactorEnabled,
      invitation_code: parametres.invitationCode,
    };
    const res = await appelApi<
      ReponseAuthApi & {
        detail?: string;
        invited_email?: string;
        google_email?: string;
        google_sub?: string;
      }
    >('/api/v1/auth/google/', {
      method: 'POST',
      body: JSON.stringify(corps),
    });

    if (res.data.status === 'onboarding_required') {
      return {
        ok: true,
        status: 'onboarding_required',
        email: res.data.email,
        name: res.data.name,
        googleSub: res.data.googleSub || res.data.google_sub,
        googleIdToken: res.data.googleIdToken || parametres.idToken,
      };
    }

    const token = res.data.sessionToken || res.data.access;
    if (res.ok && token) jetonSessionMemoire = token;
    if (res.data.workspace?.activeCompanyId) {
      entrepriseActiveMemoire = res.data.workspace.activeCompanyId;
    }
    if (!res.ok) {
      return {
        ok: false,
        error: res.data.error || res.data.detail || 'Connexion Google impossible.',
        code: res.data.code,
        invitedEmail: res.data.invitedEmail || res.data.invited_email,
        googleEmail: res.data.googleEmail || res.data.google_email,
      };
    }
    return res.data;
  },

  async definirMotDePasse(parametres: {
    currentPassword?: string;
    newPassword: string;
  }): Promise<{ ok: boolean; error?: string; workspace?: InstantaneEspace }> {
    const res = await appelApi<{
      ok?: boolean;
      error?: string;
      detail?: string;
      workspace?: InstantaneEspace;
    }>('/api/v1/auth/mot-de-passe/', {
      method: 'POST',
      body: JSON.stringify({
        currentPassword: parametres.currentPassword,
        newPassword: parametres.newPassword,
        current_password: parametres.currentPassword,
        new_password: parametres.newPassword,
      }),
    });
    if (!res.ok) {
      return { ok: false, error: res.data.error || res.data.detail || 'Impossible de modifier le mot de passe.' };
    }
    return { ok: true, workspace: res.data.workspace };
  },

  async obtenirPlansAbonnement(all = false): Promise<{ ok: boolean; plans: PlanAbonnement[]; error?: string }> {
    const res = await appelApi<{ ok?: boolean; plans?: PlanAbonnement[]; error?: string; detail?: string }>(
      `/api/v1/abonnements/plans/${all ? '?all=1' : ''}`,
      { method: 'GET' }
    );
    if (!res.ok) {
      return { ok: false, plans: [], error: res.data.error || res.data.detail };
    }
    return { ok: true, plans: res.data.plans || [] };
  },

  async mettreAJourPlanAdmin(
    code: string,
    partiel: Partial<PlanAbonnement>
  ): Promise<{ ok: boolean; plan?: PlanAbonnement; plans?: PlanAbonnement[]; workspace?: InstantaneEspace; error?: string }> {
    const res = await appelApi<{
      ok?: boolean;
      plan?: PlanAbonnement;
      plans?: PlanAbonnement[];
      workspace?: InstantaneEspace;
      error?: string;
      detail?: string;
    }>(`/api/v1/abonnements/plans/${encodeURIComponent(code)}/`, {
      method: 'PATCH',
      body: JSON.stringify(partiel),
    });
    if (!res.ok) {
      return { ok: false, error: res.data.error || res.data.detail || 'Impossible de mettre à jour le forfait.' };
    }
    return {
      ok: true,
      plan: res.data.plan,
      plans: res.data.plans,
      workspace: res.data.workspace,
    };
  },

  async calculerDevisAbonnement(parametres: {
    planCode: string;
    modality?: ModaliteSouscription;
    billingCycle?: FrequenceFacturation;
  }): Promise<{ ok: boolean; quote?: DevisSouscription; error?: string }> {
    const res = await appelApi<{
      ok?: boolean;
      quote?: DevisSouscription;
      error?: string;
      detail?: string;
    }>('/api/v1/abonnements/devis/', {
      method: 'POST',
      body: JSON.stringify(parametres),
    });
    if (!res.ok || !res.data.quote) {
      return { ok: false, error: res.data.error || res.data.detail || 'Calcul du devis impossible.' };
    }
    return { ok: true, quote: res.data.quote };
  },

  async chargerMonAbonnement(): Promise<ReponseMonAbonnementApi> {
    const res = await appelApi<ReponseMonAbonnementApi & { detail?: string }>('/api/v1/abonnements/mon-espace/', {
      method: 'GET',
    });
    if (!res.ok) {
      return {
        ok: false,
        canManage: false,
        plans: [],
        trialAlert: { isWarning: false, daysRemaining: null, message: null },
        userLimit: { allowed: true, currentActiveUsers: 1, maxUsers: null },
        payments: [],
        history: [],
        gateway: { code: 'non_configuree', configured: false, devSimulationAllowed: false },
        error: res.data.error || res.data.detail || "Impossible de lire l'abonnement.",
      };
    }
    return res.data;
  },

  async changerAbonnement(parametres: {
    planCode: string;
    modality?: ModaliteSouscription;
    billingCycle?: FrequenceFacturation;
    idempotencyKey?: string;
    companyId?: string;
  }): Promise<{
    ok: boolean;
    requiresPayment?: boolean;
    subscription?: AbonnementEntreprise;
    payment?: PaiementAbonnement;
    quote?: DevisSouscription;
    workspace?: InstantaneEspace;
    error?: string;
  }> {
    const res = await appelApi<{
      ok?: boolean;
      requiresPayment?: boolean;
      subscription?: AbonnementEntreprise;
      payment?: PaiementAbonnement;
      quote?: DevisSouscription;
      workspace?: InstantaneEspace;
      error?: string;
      detail?: string;
    }>('/api/v1/abonnements/changer/', {
      method: 'POST',
      body: JSON.stringify(parametres),
    });
    if (!res.ok) {
      return { ok: false, error: res.data.error || res.data.detail || "Changement d'abonnement impossible." };
    }
    return {
      ok: true,
      requiresPayment: res.data.requiresPayment,
      subscription: res.data.subscription,
      payment: res.data.payment,
      quote: res.data.quote,
      workspace: res.data.workspace,
    };
  },

  async annulerRenouvellementAbonnement(cancel: boolean, companyId?: string): Promise<{
    ok: boolean;
    subscription?: AbonnementEntreprise;
    workspace?: InstantaneEspace;
    error?: string;
  }> {
    const res = await appelApi<{
      ok?: boolean;
      subscription?: AbonnementEntreprise;
      workspace?: InstantaneEspace;
      error?: string;
      detail?: string;
    }>('/api/v1/abonnements/annuler-renouvellement/', {
      method: 'POST',
      body: JSON.stringify({ cancel, companyId }),
    });
    if (!res.ok) {
      return { ok: false, error: res.data.error || res.data.detail || 'Action impossible.' };
    }
    return { ok: true, subscription: res.data.subscription, workspace: res.data.workspace };
  },

  async initierPaiementAbonnement(parametres: {
    planCode?: string;
    billingCycle?: FrequenceFacturation;
    idempotencyKey?: string;
    companyId?: string;
  }): Promise<{
    ok: boolean;
    payment?: PaiementAbonnement;
    subscription?: AbonnementEntreprise;
    workspace?: InstantaneEspace;
    error?: string;
  }> {
    const res = await appelApi<{
      ok?: boolean;
      payment?: PaiementAbonnement;
      subscription?: AbonnementEntreprise;
      workspace?: InstantaneEspace;
      error?: string;
      detail?: string;
    }>('/api/v1/abonnements/initier-paiement/', {
      method: 'POST',
      body: JSON.stringify(parametres),
    });
    if (!res.ok) {
      return { ok: false, error: res.data.error || res.data.detail || "Initiation du paiement impossible." };
    }
    return {
      ok: true,
      payment: res.data.payment,
      subscription: res.data.subscription,
      workspace: res.data.workspace,
    };
  },

  async confirmerPaiementDev(parametres: {
    transactionReference?: string;
    paymentId?: string;
    outcome: 'REUSSI' | 'ECHOUE';
    reason?: string;
    companyId?: string;
  }): Promise<{
    ok: boolean;
    idempotent?: boolean;
    payment?: PaiementAbonnement;
    subscription?: AbonnementEntreprise;
    workspace?: InstantaneEspace;
    error?: string;
  }> {
    const res = await appelApi<{
      ok?: boolean;
      idempotent?: boolean;
      payment?: PaiementAbonnement;
      subscription?: AbonnementEntreprise;
      workspace?: InstantaneEspace;
      error?: string;
      detail?: string;
    }>('/api/v1/abonnements/paiements/confirmer-dev/', {
      method: 'POST',
      body: JSON.stringify(parametres),
    });
    if (!res.ok) {
      return { ok: false, error: res.data.error || res.data.detail || 'Confirmation de paiement refusée.' };
    }
    return {
      ok: true,
      idempotent: res.data.idempotent,
      payment: res.data.payment,
      subscription: res.data.subscription,
      workspace: res.data.workspace,
    };
  },

  async obtenirApercuPlateformeAdmin(): Promise<{
    ok: boolean;
    data?: ApercuAdminPlateforme;
    error?: string;
  }> {
    const res = await appelApi<ApercuAdminPlateforme & { detail?: string; error?: string }>(
      '/api/v1/noyau/plateforme-admin/apercu/',
      { method: 'GET' }
    );
    if (!res.ok) {
      return {
        ok: false,
        error: res.data.error || res.data.detail || "Accès refusé à l'administration plateforme.",
      };
    }
    return { ok: true, data: res.data };
  },

  async majAbonnementEntreprisePlateformeAdmin(
    companyId: string,
    payload: {
      planCode?: string;
      status?: string;
      extendTrialDays?: number;
      reason?: string;
    }
  ): Promise<{ ok: boolean; company?: EntrepriseResumePlateforme; error?: string }> {
    const res = await appelApi<{
      ok?: boolean;
      company?: EntrepriseResumePlateforme;
      detail?: string;
      error?: string;
    }>(`/api/v1/noyau/plateforme-admin/entreprises/${encodeURIComponent(companyId)}/abonnement/`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return {
        ok: false,
        error: res.data.error || res.data.detail || "Impossible de modifier l'abonnement de cette entreprise.",
      };
    }
    return { ok: true, company: res.data.company };
  },

  async majUtilisateurPlateformeAdmin(
    userId: string,
    payload: { isActive?: boolean; isStaff?: boolean }
  ): Promise<{ ok: boolean; user?: UtilisateurResumePlateforme; error?: string }> {
    const res = await appelApi<{
      ok?: boolean;
      user?: UtilisateurResumePlateforme;
      detail?: string;
      error?: string;
    }>(`/api/v1/noyau/plateforme-admin/utilisateurs/${encodeURIComponent(userId)}/`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return {
        ok: false,
        error: res.data.error || res.data.detail || "Impossible de modifier ce compte utilisateur.",
      };
    }
    return { ok: true, user: res.data.user };
  },

  async majProfilSuperuserPlateforme(payload: {
    name?: string;
    jobTitle?: string;
    bio?: string;
    avatarDataUrl?: string | null;
  }): Promise<{ ok: boolean; superuser?: any; workspace?: InstantaneEspace; error?: string }> {
    const res = await appelApi<{
      ok?: boolean;
      superuser?: any;
      workspace?: InstantaneEspace;
      detail?: string;
      error?: string;
    }>('/api/v1/noyau/plateforme-admin/mon-profil/', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
    if (!res.ok || !res.data.ok) {
      return {
        ok: false,
        error: res.data.error || res.data.detail || 'Impossible de mettre à jour le profil superutilisateur.',
      };
    }
    return {
      ok: true,
      superuser: res.data.superuser,
      workspace: res.data.workspace,
    };
  },

  async creerEntrepriseServeur(payload: {
    name: string;
    sector: ParametresEntreprise['sector'];
    city: string;
    primaryCurrency: CodeDevise;
    nif: string;
    country?: string;
  }): Promise<{
    ok: boolean;
    companyId?: string;
    attachedCompaniesCount?: number;
    workspace?: InstantaneEspace;
    error?: string;
  }> {
    const res = await appelApi<{
      ok?: boolean;
      companyId?: string;
      attachedCompaniesCount?: number;
      workspace?: InstantaneEspace;
      detail?: string;
      error?: string;
    }>('/api/v1/noyau/entreprises/', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    if (!res.ok || !res.data.ok) {
      return {
        ok: false,
        error: res.data.error || res.data.detail || "Impossible de créer l'entreprise.",
      };
    }
    return {
      ok: true,
      companyId: res.data.companyId,
      attachedCompaniesCount: res.data.attachedCompaniesCount,
      workspace: res.data.workspace,
    };
  },

  async poserQuestionAssistant(parametres: {
    question: string;
    history?: { role: 'user' | 'assistant'; text: string }[];
    companyId?: string;
  }): Promise<{
    ok: boolean;
    answer?: string;
    model?: string;
    companyId?: string;
    companyName?: string;
    memberRole?: TypeRole;
    scope?: string;
    dateReference?: string;
    diagnostics?: {
      dateReference: string;
      bilanEquilibre: boolean;
      ecartBilanCentimes: number;
      ecartBilanFormate: string;
      tousControlesCroisesReussis: boolean;
      chaineEcrituresValide: boolean;
      chaineAuditValide: boolean;
      controlesEchoues: { id: string; label: string; differenceFormatee: string; details: string }[];
    };
    generatedAt?: string;
    code?: string;
    error?: string;
  }> {
    const res = await appelApi<{
      ok?: boolean;
      answer?: string;
      model?: string;
      companyId?: string;
      companyName?: string;
      memberRole?: TypeRole;
      scope?: string;
      dateReference?: string;
      diagnostics?: {
        dateReference: string;
        bilanEquilibre: boolean;
        ecartBilanCentimes: number;
        ecartBilanFormate: string;
        tousControlesCroisesReussis: boolean;
        chaineEcrituresValide: boolean;
        chaineAuditValide: boolean;
        controlesEchoues: { id: string; label: string; differenceFormatee: string; details: string }[];
      };
      generatedAt?: string;
      code?: string;
      error?: string;
      detail?: string;
    }>('/api/v1/assistant/question/', {
      method: 'POST',
      body: JSON.stringify(parametres),
    });

    if (!res.ok || !res.data.ok || !res.data.answer) {
      return {
        ok: false,
        code: res.data.code,
        error:
          res.data.error ||
          res.data.detail ||
          "Impossible d'obtenir une réponse de l'assistant IA pour le moment.",
      };
    }
    return {
      ok: true,
      answer: res.data.answer,
      model: res.data.model,
      companyId: res.data.companyId,
      companyName: res.data.companyName,
      memberRole: res.data.memberRole,
      scope: res.data.scope,
      dateReference: res.data.dateReference,
      diagnostics: res.data.diagnostics,
      generatedAt: res.data.generatedAt,
    };
  },

  async deconnexion(): Promise<void> {
    try {
      await appelApi('/api/v1/auth/deconnexion/', {
        method: 'POST',
        body: JSON.stringify({}),
      });
    } finally {
      jetonSessionMemoire = null;
    }
  },
};
