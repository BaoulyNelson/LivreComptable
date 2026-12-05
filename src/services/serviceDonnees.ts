// ============================================================================
// COUCHE DE PERSISTANCE API, SAUVEGARDE & MIGRATION — CLAIRLIVRE
// Toute persistance applicative transite par l'API HTTP (/api/v1/noyau/espace/)
// sans stockage localStorage.
// ============================================================================

import { resoudrePackPaysPourPays } from '../configuration/packsPays';
import { construireEntrepriseDemoPrincipale } from '../donnees/donneesDemo';
import { creerEntrepriseDepuisModele } from '../donnees/modelesSectoriels';
import { construirePlanComptableParDefaut } from '../donnees/planComptableEtTaxes';
import { scellerChaineAudit, scellerChaineEcritures } from '../moteur/moteurComptable';
import type { AbonnementEntreprise, ConfigPlateforme, DossierEntreprise, PlanAbonnement } from '../types/comptabilite';
import { calculerSha256Hex, jsonCanonique } from '../utilitaires/hachage';
import { clientApi, type ReponseEspaceApi } from './clientApi';
import {
  construireAbonnementLegacyDepuisDossier,
  construirePlansAbonnementParDefaut,
} from './serviceAbonnement';

export const VERSION_SCHEMA_ACTUELLE = 3;
export const QUOTA_STOCKAGE_SERVEUR_OCTETS = 50 * 1024 * 1024; // Capacité nominale instantané API (50 Mio)
export const QUOTA_STOCKAGE_NAVIGATEUR_OCTETS = QUOTA_STOCKAGE_SERVEUR_OCTETS;

export const CONFIG_PLATEFORME_DEFAUT: ConfigPlateforme = {
  platformName: 'ClairLivre',
  tagline: "Comptabilité & gestion d'entreprise",
  description:
    'Plateforme SaaS multi-devises et multi-pays de comptabilité en partie double, facturation, rapprochement bancaire, stocks et paie pour PME.',
  accentColor: '#059669',
  supportEmail: 'contact@clairlivre.com',
  supportPhone: '',
  cityCountry: 'International',
  defaultCurrency: 'USD',
  defaultCountryCode: '',
  defaultLanguage: 'fr',
  defaultTimezone: 'UTC',
  copyrightText: '© 2026 ClairLivre. Tous droits réservés.',
  legalNotice: 'Base de données API sécurisée · Empreintes SHA-256',
  allowPublicSignup: true,
};

export interface SuperutilisateurPlateforme {
  id: string;
  name: string;
  email: string;
  username?: string;
  role?: string;
  jobTitle?: string;
  bio?: string;
  avatarDataUrl?: string;
  isSuperuser: boolean;
  isStaff?: boolean;
  isActive: boolean;
  authProvider?: 'local' | 'google' | 'phone';
  googleEmail?: string;
  hasUsablePassword?: boolean;
  mustChangePassword?: boolean;
  passwordUpdatedAt?: string;
  lastLoginAt?: string;
}

export interface InstantaneEspace {
  version: number;
  schemaVersion?: number;
  activeCompanyId: string;
  darkMode: boolean;
  lastBackupAt?: string;
  platform?: ConfigPlateforme;
  plans?: PlanAbonnement[];
  platformSuperusers?: SuperutilisateurPlateforme[];
  companies: Record<string, DossierEntreprise>;
}

export interface EnveloppeSauvegarde {
  app: 'ClairLivre';
  schemaVersion: number;
  exportedAt: string;
  checksumAlgorithm: 'SHA-256';
  integrityChecksum: string;
  payload: InstantaneEspace;
}

export interface InfoQuotaStockage {
  usedBytes: number;
  quotaBytes: number;
  percentUsed: number;
  isWarning: boolean;
  isCritical: boolean;
  quotaExceeded: boolean;
}

let dernierEchecApi = false;
let fileSauvegarde: Promise<boolean> = Promise.resolve(true);

export function creerEspaceInitial(): InstantaneEspace {
  const principale = construireEntrepriseDemoPrincipale();
  const secondaire = creerEntrepriseDepuisModele({
    id: 'comp_kreyol_btp',
    name: 'Atelier Kreyòl Construction S.A.',
    sector: 'construction',
    country: 'Haïti',
    countryCode: 'HT',
    countryPackCode: 'HT_PCGH',
    city: 'Cap-Haïtien',
    primaryCurrency: 'HTG',
    nif: '007-921-114-5',
  });

  return {
    version: VERSION_SCHEMA_ACTUELLE,
    schemaVersion: VERSION_SCHEMA_ACTUELLE,
    activeCompanyId: principale.settings.id,
    darkMode: false,
    platform: { ...CONFIG_PLATEFORME_DEFAUT },
    plans: construirePlansAbonnementParDefaut(),
    companies: {
      [principale.settings.id]: principale,
      [secondaire.settings.id]: secondaire,
    },
  };
}

/**
 * Migre un espace de travail d'une version de schéma antérieure (v1 / v2 -> v3).
 * - Complète le plan comptable (2180, 4280, 4820, 4860, 4870, 6185, 6820, 7180).
 * - Renseigne les métadonnées régionales/pack manquantes avec rétrocompatibilité.
 * - Scelle les écritures et la piste d'audit si les empreintes SHA-256 sont absentes.
 * - Initialise les collections avancées sans altérer les données existantes.
 */
export function migrerInstantaneEspace(brut: InstantaneEspace): {
  snapshot: InstantaneEspace;
  migratedFrom: number | null;
} {
  const versionSource = brut.schemaVersion ?? brut.version ?? 1;
  const codesRequis = ['2180', '4280', '4820', '4860', '4870', '6185', '6820', '7180'];

  const plansCatalogue =
    brut.plans && brut.plans.length > 0 ? brut.plans : construirePlansAbonnementParDefaut();

  const entreprisesMigrees: Record<string, DossierEntreprise> = {};
  for (const [compId, comp] of Object.entries(brut.companies)) {
    const devBase = (comp.settings?.primaryCurrency || 'USD').toUpperCase();
    const packResolu = resoudrePackPaysPourPays(
      comp.settings?.countryPackCode ||
        comp.settings?.countryCode ||
        comp.settings?.country ||
        (devBase === 'HTG' ? 'HT_PCGH' : devBase === 'XOF' || devBase === 'XAF' ? 'OHADA_SYSCOHADA' : devBase === 'DOP' ? 'DO_NIIF' : '')
    );

    const accounts = [...(comp.accounts || [])];
    const comptesParDefaut = construirePlanComptableParDefaut({
      primaryCurrency: devBase,
      secondaryCurrency: comp.settings?.secondaryCurrencies?.[0] || packResolu.secondaryCurrencies[0] || 'USD',
      packCode: comp.settings?.countryPackCode || packResolu.code,
    });
    for (const code of codesRequis) {
      const compteDefaut = comptesParDefaut.find((a) => a.code === code);
      if (compteDefaut && !accounts.some((a) => a.code === code)) {
        accounts.push(compteDefaut);
      }
    }

    const empreintesEcrituresManquantes = comp.journalEntries.some(
      (e) => !e.hash || typeof e.chainIndex !== 'number'
    );
    const journalEntries = empreintesEcrituresManquantes
      ? scellerChaineEcritures(
          [...comp.journalEntries].sort(
            (a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt)
          )
        ).reverse()
      : comp.journalEntries;

    const empreintesAuditManquantes = comp.auditLogs.some(
      (l) => !l.hash || typeof l.chainIndex !== 'number'
    );
    const auditLogs = empreintesAuditManquantes
      ? scellerChaineAudit(
          [...comp.auditLogs].sort((a, b) => a.timestamp.localeCompare(b.timestamp))
        ).reverse()
      : comp.auditLogs;

    const subscription: AbonnementEntreprise =
      comp.subscription || construireAbonnementLegacyDepuisDossier(comp, plansCatalogue);

    const settingsComplets = {
      ...comp.settings,
      countryCode: comp.settings.countryCode || packResolu.countryCode,
      locale: comp.settings.locale || packResolu.defaultLocale,
      language: comp.settings.language || packResolu.defaultLanguage,
      timezone: comp.settings.timezone || packResolu.defaultTimezone,
      dateFormat: comp.settings.dateFormat || packResolu.dateFormat,
      countryPackCode: comp.settings.countryPackCode || packResolu.code,
      accountingStandard: comp.settings.accountingStandard || packResolu.accountingStandard,
      taxIdLabel: comp.settings.taxIdLabel || packResolu.taxIdLabel,
      indirectTaxLabel: comp.settings.indirectTaxLabel || packResolu.indirectTaxName,
      taxAuthorityName: comp.settings.taxAuthorityName || packResolu.taxAuthorityName,
    };

    entreprisesMigrees[compId] = {
      ...comp,
      settings: settingsComplets,
      subscription,
      payments: comp.payments || [],
      subscriptionHistory: comp.subscriptionHistory || [],
      accounts,
      journalEntries,
      auditLogs,
      locations: comp.locations || [
        {
          id: `loc_${compId}_1`,
          code: 'SUC-01',
          name: 'Siège Principal',
          city: comp.settings.city || '',
          isDefault: true,
          isActive: true,
        },
      ],
      warehouses: comp.warehouses || [
        {
          id: `wh_${compId}_1`,
          code: 'ENT-01',
          name: 'Entrepôt Principal',
          city: comp.settings.city || '',
          isDefault: true,
          isActive: true,
        },
      ],
      customFieldDefs: comp.customFieldDefs || [],
      recurringTemplates: comp.recurringTemplates || [],
      purchaseOrders: comp.purchaseOrders || [],
      goodsReceipts: comp.goodsReceipts || [],
      deferredSchedules: comp.deferredSchedules || [],
      workflowRules: comp.workflowRules || [],
      expenseClaims: comp.expenseClaims || [],
      savedReports: comp.savedReports || [],
      reportSchedules: comp.reportSchedules || [],
      invitations: comp.invitations || [],
      crmOpportunities: comp.crmOpportunities || [],
      crmContracts: comp.crmContracts || [],
      customerReviews: comp.customerReviews || [],
      internalTasks: comp.internalTasks || [],
    };
  }

  return {
    snapshot: {
      ...brut,
      version: VERSION_SCHEMA_ACTUELLE,
      schemaVersion: VERSION_SCHEMA_ACTUELLE,
      platform: { ...CONFIG_PLATEFORME_DEFAUT, ...(brut.platform || {}) },
      plans: plansCatalogue,
      ...(Array.isArray(brut.platformSuperusers) ? { platformSuperusers: brut.platformSuperusers } : {}),
      companies: entreprisesMigrees,
    },
    migratedFrom: versionSource < VERSION_SCHEMA_ACTUELLE ? versionSource : null,
  };
}

export function obtenirInfoQuotaStockage(instantane?: InstantaneEspace): InfoQuotaStockage {
  const octetsUtilises = instantane ? JSON.stringify(instantane).length : 0;
  const pourcentageUtilise = Math.min(
    100,
    Math.round((octetsUtilises / QUOTA_STOCKAGE_SERVEUR_OCTETS) * 100)
  );
  return {
    usedBytes: octetsUtilises,
    quotaBytes: QUOTA_STOCKAGE_SERVEUR_OCTETS,
    percentUsed: pourcentageUtilise,
    isWarning: pourcentageUtilise >= 70 || dernierEchecApi,
    isCritical: pourcentageUtilise >= 85 || dernierEchecApi,
    quotaExceeded: dernierEchecApi,
  };
}

export function sauvegardeHebdomadaireRequise(
  instantane: InstantaneEspace,
  maintenantMs = Date.now()
): boolean {
  if (!instantane.lastBackupAt) return true;
  const analyse = Date.parse(instantane.lastBackupAt);
  if (Number.isNaN(analyse)) return true;
  return maintenantMs - analyse > 7 * 24 * 60 * 60 * 1000;
}

export const serviceDonnees = {
  async chargerDepuisApi(companyId?: string | null): Promise<ReponseEspaceApi> {
    const res = await clientApi.chargerEspaceEtSession(companyId);
    if (res.workspace) {
      const { snapshot, migratedFrom } = migrerInstantaneEspace(res.workspace);
      if (migratedFrom !== null && res.authenticated) {
        void this.sauvegarderVersApi(snapshot);
      }
      return { ...res, workspace: snapshot };
    }
    return res;
  },

  sauvegarderVersApi(instantane: InstantaneEspace): Promise<boolean> {
    fileSauvegarde = fileSauvegarde
      .catch(() => false)
      .then(async () => {
        try {
          const res = await clientApi.sauvegarderEspace(instantane);
          dernierEchecApi = !res.ok;
          return res.ok;
        } catch {
          dernierEchecApi = true;
          return false;
        }
      });
    return fileSauvegarde;
  },

  async reinitialiserViaApi(): Promise<ReponseEspaceApi> {
    const res = await clientApi.reinitialiserEspace();
    if (res.workspace) {
      const { snapshot } = migrerInstantaneEspace(res.workspace);
      return { ...res, workspace: snapshot };
    }
    return res;
  },

  exporterSauvegardeJson(instantane: InstantaneEspace): string {
    const normalise: InstantaneEspace = {
      ...instantane,
      version: VERSION_SCHEMA_ACTUELLE,
      schemaVersion: VERSION_SCHEMA_ACTUELLE,
    };
    const integrityChecksum = calculerSha256Hex(jsonCanonique(normalise));
    const enveloppe: EnveloppeSauvegarde = {
      app: 'ClairLivre',
      schemaVersion: VERSION_SCHEMA_ACTUELLE,
      exportedAt: new Date().toISOString(),
      checksumAlgorithm: 'SHA-256',
      integrityChecksum,
      payload: normalise,
    };
    return JSON.stringify(enveloppe, null, 2);
  },

  analyserSauvegardeJson(texteJson: string): {
    snapshot: InstantaneEspace;
    migratedFrom: number | null;
    checksumVerified: boolean;
    exportedAt?: string;
  } {
    let analyseBrute: unknown;
    try {
      analyseBrute = JSON.parse(texteJson);
    } catch {
      throw new Error('Fichier JSON illisible ou syntaxiquement corrompu.');
    }

    if (!analyseBrute || typeof analyseBrute !== 'object') {
      throw new Error('Fichier de sauvegarde invalide : objet JSON attendu.');
    }

    const commeObjet = analyseBrute as Record<string, unknown>;

    // Format v2+ avec enveloppe et somme de contrôle SHA-256
    if (
      commeObjet.app === 'ClairLivre' &&
      commeObjet.payload &&
      typeof commeObjet.integrityChecksum === 'string'
    ) {
      const env = analyseBrute as EnveloppeSauvegarde;
      const empreinteAttendue = calculerSha256Hex(jsonCanonique(env.payload));
      if (empreinteAttendue !== env.integrityChecksum) {
        throw new Error(
          'Contrôle d’intégrité échoué : l’empreinte SHA-256 de la sauvegarde ne correspond pas (fichier modifié ou corrompu).'
        );
      }
      if (
        !env.payload.companies ||
        !env.payload.activeCompanyId ||
        !env.payload.companies[env.payload.activeCompanyId]
      ) {
        throw new Error('Sauvegarde invalide : entreprise active manquante dans le payload.');
      }
      const { snapshot, migratedFrom } = migrerInstantaneEspace(env.payload);
      return {
        snapshot,
        migratedFrom,
        checksumVerified: true,
        exportedAt: env.exportedAt,
      };
    }

    // Format historique v1 (sans enveloppe) -> migration automatique
    const ancien = analyseBrute as InstantaneEspace;
    if (
      !ancien.companies ||
      !ancien.activeCompanyId ||
      !ancien.companies[ancien.activeCompanyId]
    ) {
      throw new Error('Fichier de sauvegarde invalide : structure ClairLivre non reconnue.');
    }
    const { snapshot, migratedFrom } = migrerInstantaneEspace(ancien);
    return {
      snapshot,
      migratedFrom: migratedFrom ?? 1,
      checksumVerified: false,
    };
  },
};
