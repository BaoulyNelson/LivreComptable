// ============================================================================
// CRÉATION D'ENTREPRISE À PARTIR D'UN MODÈLE SECTORIEL
// ============================================================================

import {
  construireEcritureValidee,
  scellerChaineAudit,
  scellerChaineEcritures,
} from '../moteur/moteurComptable';
import type {
  AbonnementEntreprise,
  Client,
  CodeDevise,
  CompteBancaire,
  CompteUtilisateur,
  DossierEntreprise,
  HistoriqueAbonnement,
  PaiementAbonnement,
  ParametresEntreprise,
  PeriodeFiscale,
  Produit,
} from '../types/comptabilite';
import {
  ajouterMoisIso,
  construirePlansAbonnementParDefaut,
  trouverPlanParCode,
} from '../services/serviceAbonnement';
import { versCentimes } from '../utilitaires/monnaie';
import { construirePlanComptableParDefaut, construireTaxesParDefaut } from './planComptableEtTaxes';

/** Crée une nouvelle entreprise (vide ou pré-structurée) à partir d'un modèle sectoriel. */
export function creerEntrepriseDepuisModele(parametres: {
  id: string;
  name: string;
  sector: ParametresEntreprise['sector'];
  country?: string;
  city: string;
  primaryCurrency: CodeDevise;
  nif: string;
  fiscalYearStartMonth?: number;
  subscription?: AbonnementEntreprise;
  payments?: PaiementAbonnement[];
  subscriptionHistory?: HistoriqueAbonnement[];
  owner?: {
    id: string;
    name: string;
    username?: string;
    email: string;
    phone?: string;
    phoneE164?: string;
    phoneVerified?: boolean;
    passwordHash?: string;
    planTier?: CompteUtilisateur['planTier'];
    twoFactorEnabled?: boolean;
    authProvider?: CompteUtilisateur['authProvider'];
    googleSub?: string;
    googleEmail?: string;
    hasUsablePassword?: boolean;
    avatarDataUrl?: string;
    jobTitle?: string;
    bio?: string;
    isSuperuser?: boolean;
    isStaff?: boolean;
  };
}): DossierEntreprise {
  const pays = parametres.country || 'Haïti';
  const moisDebut = parametres.fiscalYearStartMonth || 10;
  const proprietaire: CompteUtilisateur = {
    id: parametres.owner?.id || `usr_owner_${parametres.id}`,
    name: parametres.owner?.name || 'Administrateur',
    username: parametres.owner?.username,
    email: parametres.owner?.email || 'admin@entreprise.ht',
    phone: parametres.owner?.phone,
    phoneE164: parametres.owner?.phoneE164,
    phoneVerified: parametres.owner?.phoneVerified ?? false,
    role: 'Propriétaire',
    twoFactorEnabled: Boolean(parametres.owner?.twoFactorEnabled),
    lastLoginAt: new Date().toISOString(),
    isActive: true,
    passwordHash: parametres.owner?.passwordHash,
    planTier: parametres.owner?.planTier || 'essai_30j',
    authProvider: parametres.owner?.authProvider || 'local',
    googleSub: parametres.owner?.googleSub,
    googleEmail: parametres.owner?.googleEmail,
    hasUsablePassword:
      parametres.owner?.hasUsablePassword ?? Boolean(parametres.owner?.passwordHash),
    avatarDataUrl: parametres.owner?.avatarDataUrl,
    jobTitle: parametres.owner?.jobTitle,
    bio: parametres.owner?.bio,
    ...(parametres.owner?.isSuperuser ? { isSuperuser: true } : {}),
    ...(parametres.owner?.isStaff ? { isStaff: true } : {}),
  };
  const accounts = construirePlanComptableParDefaut();
  const taxRates = construireTaxesParDefaut();
  const fiscalPeriods: PeriodeFiscale[] = [
    {
      id: `fp_${parametres.id}_1`,
      name: moisDebut === 1 ? 'Exercice 2026 (En cours)' : 'Exercice 2026-2027 (En cours)',
      startDate: moisDebut === 1 ? '2026-01-01' : '2026-10-01',
      endDate: moisDebut === 1 ? '2026-12-31' : '2027-09-30',
      isLocked: false,
    },
  ];

  const bankAccounts: CompteBancaire[] = [
    {
      id: `ba_${parametres.id}_1`,
      name: `Compte Principal (${parametres.primaryCurrency})`,
      bankName: 'Unibank S.A.',
      accountNumberMasked: '•••• 1001',
      type: 'courant',
      currency: parametres.primaryCurrency,
      glAccountId: 'acc_1110',
      openingBalanceCents: versCentimes(500_000),
      lastSyncedAt: new Date().toISOString(),
      isSimulatedConnected: true,
    },
    {
      id: `ba_${parametres.id}_2`,
      name: 'Caisse Principale',
      bankName: 'Caisse interne',
      accountNumberMasked: 'Caisse #01',
      type: 'caisse',
      currency: parametres.primaryCurrency,
      glAccountId: 'acc_1130',
      openingBalanceCents: versCentimes(50_000),
      lastSyncedAt: new Date().toISOString(),
      isSimulatedConnected: false,
    },
  ];

  const stockInitialCentimes = parametres.sector === 'commerce' ? 25 * versCentimes(14_000) : 0;
  const lignesOuverture = [
    {
      id: 'new_1',
      accountId: 'acc_1110',
      accountCode: '1110',
      accountName: 'Compte Principal',
      description: 'Apport banque',
      debitCents: versCentimes(500_000),
      creditCents: 0,
      currency: parametres.primaryCurrency,
    },
    {
      id: 'new_2',
      accountId: 'acc_1130',
      accountCode: '1130',
      accountName: 'Caisse Principale',
      description: 'Apport caisse',
      debitCents: versCentimes(50_000),
      creditCents: 0,
      currency: parametres.primaryCurrency,
    },
    ...(stockInitialCentimes > 0
      ? [
          {
            id: 'new_2b',
            accountId: 'acc_1300',
            accountCode: '1300',
            accountName: 'Stocks de marchandises',
            description: 'Stock initial de départ',
            debitCents: stockInitialCentimes,
            creditCents: 0,
            currency: parametres.primaryCurrency,
          },
        ]
      : []),
    {
      id: 'new_3',
      accountId: 'acc_3100',
      accountCode: '3100',
      accountName: 'Capital social libéré',
      description: 'Capital social initial',
      debitCents: 0,
      creditCents: versCentimes(550_000) + stockInitialCentimes,
      currency: parametres.primaryCurrency,
    },
  ];

  const ecritureOuverture = construireEcritureValidee({
    entryNumber: 'AN-2026-0001',
    date: moisDebut === 1 ? '2026-01-01' : '2026-10-01',
    journal: 'AN',
    reference: 'CAPITAL-OUV',
    memo: `Constitution du capital — ${parametres.name}`,
    lines: lignesOuverture,
    sourceType: 'ecriture_manuelle',
    createdBy: proprietaire.name,
    periods: fiscalPeriods,
  });

  const libellesSecteur: Record<ParametresEntreprise['sector'], string> = {
    commerce: 'Commerce & distribution',
    services: 'Prestation de services',
    ong: 'ONG / Association',
    ecole: 'Établissement scolaire',
    construction: 'Bâtiment & Travaux Publics',
    restaurant: 'Restauration & Hôtellerie',
  };

  const clientExemple: Client = {
    id: `cust_${parametres.id}_1`,
    code: 'CLI-001',
    name: `Client Référence (${libellesSecteur[parametres.sector]})`,
    email: 'client@exemple.ht',
    phone: '+509 3700-0001',
    address: 'Port-au-Prince',
    city: parametres.city || 'Port-au-Prince',
    paymentTermsDays: 30,
    currency: parametres.primaryCurrency,
    defaultTaxId:
      parametres.sector === 'ong' || parametres.sector === 'ecole' ? 'tax_exo' : 'tax_tca10',
    category: parametres.sector === 'restaurant' ? 'commerce' : parametres.sector,
    isActive: true,
    createdAt: '2026-10-01',
  };

  const produitExemple: Produit = {
    id: `prod_${parametres.id}_1`,
    sku: 'ART-001',
    name:
      parametres.sector === 'construction'
        ? 'Lot travaux gros œuvre'
        : parametres.sector === 'ecole'
          ? 'Frais de scolarité trimestriels'
          : 'Prestation standard',
    description: `Article modèle (${libellesSecteur[parametres.sector]})`,
    type: parametres.sector === 'commerce' ? 'produit' : 'service',
    category: libellesSecteur[parametres.sector],
    unit: 'unité',
    salePriceCents: versCentimes(25_000),
    purchaseCostCents: parametres.sector === 'commerce' ? versCentimes(14_000) : 0,
    taxRateId:
      parametres.sector === 'ong' || parametres.sector === 'ecole' ? 'tax_exo' : 'tax_tca10',
    salesAccountId: parametres.sector === 'commerce' ? 'acc_4100' : 'acc_4120',
    cogsAccountId: 'acc_5100',
    inventoryAccountId: 'acc_1300',
    trackInventory: parametres.sector === 'commerce',
    stockQty: parametres.sector === 'commerce' ? 25 : 0,
    reorderPoint: 5,
    isActive: true,
  };

  const ecrituresScellees = scellerChaineEcritures([ecritureOuverture]);
  const auditInitial = scellerChaineAudit([
    {
      id: `aud_${parametres.id}_1`,
      timestamp: new Date().toISOString(),
      userId: proprietaire.id,
      userName: proprietaire.name,
      userRole: 'Propriétaire',
      action: 'création',
      entityType: 'Entreprise',
      entityId: parametres.id,
      entityLabel: parametres.name,
      afterSummary: "Initialisation comptable et capital d'ouverture",
    },
  ]);

  const maintenantIso = new Date().toISOString();
  const plansDefaut = construirePlansAbonnementParDefaut(maintenantIso);
  const planPro = trouverPlanParCode(plansDefaut, 'pro')!;
  const finPeriodeDefaut = ajouterMoisIso(maintenantIso, 1);
  const abonnementInitial: AbonnementEntreprise = parametres.subscription || {
    id: `sub_${parametres.id}`,
    companyId: parametres.id,
    planCode: planPro.code,
    planNameSnapshot: planPro.name,
    status: 'actif',
    modality: 'achat',
    billingCycle: 'mensuel',
    unitPriceCentsSnapshot: planPro.monthlyPriceCents,
    currencySnapshot: planPro.currency,
    trialDaysSnapshot: 0,
    startedAt: maintenantIso,
    trialStartAt: null,
    trialEndAt: null,
    currentPeriodStart: maintenantIso,
    currentPeriodEnd: finPeriodeDefaut,
    nextBillingAt: finPeriodeDefaut,
    autoRenew: true,
    cancelAtPeriodEnd: false,
    cancelledAt: null,
    expirationNotifiedAt: null,
    updatedAt: maintenantIso,
  };

  return {
    settings: {
      id: parametres.id,
      name: parametres.name,
      sector: parametres.sector,
      country: pays,
      city: parametres.city || 'Port-au-Prince',
      address: `${parametres.city || 'Port-au-Prince'}, ${pays}`,
      phone: '+509 2810-0000',
      email: proprietaire.email,
      nif: parametres.nif || '000-000-000-0',
      registreCommerce: 'RC-2026-001',
      primaryCurrency: parametres.primaryCurrency,
      secondaryCurrencies: ['USD', 'EUR'],
      fiscalYearStartMonth: moisDebut,
      fiscalYearLabel:
        moisDebut === 1 ? '1er janvier au 31 décembre' : '1er octobre au 30 septembre',
      costingMethod: 'CMUP',
      invoicePrefix: 'FAC',
      quotePrefix: 'DEV',
      billPrefix: 'FFR',
      defaultInvoiceTerms: 'Paiement à 30 jours.',
      defaultLegalMentions: 'Document généré via ClairLivre.',
      expenseApprovalThresholdCents: versCentimes(50_000),
      brandColor: '#059669',
      onboardingCompleted: false,
      onboardingSteps: {
        identity: true,
        taxes: true,
        bank: true,
        firstInvoice: false,
        firstExpense: false,
      },
    },
    accounts,
    journalEntries: ecrituresScellees,
    fiscalPeriods,
    taxRates,
    taxDeclarations: [],
    customers: [clientExemple],
    vendors: [
      {
        id: `vend_${parametres.id}_1`,
        code: 'FRN-001',
        name: 'Fournisseur Local S.A.',
        email: 'fournisseur@exemple.ht',
        phone: '+509 2811-1111',
        address: 'Delmas',
        city: parametres.city || 'Port-au-Prince',
        paymentTermsDays: 30,
        currency: parametres.primaryCurrency,
        defaultExpenseAccountId: 'acc_6140',
        defaultTaxId: 'tax_tca10',
        subjectToWithholding: false,
        isActive: true,
        createdAt: '2026-10-01',
      },
    ],
    products: [produitExemple],
    inventoryMovements: [],
    salesDocuments: [],
    customerPayments: [],
    purchaseDocuments: [],
    vendorPayments: [],
    bankAccounts,
    bankTransactions: [],
    bankRules: [],
    bankReconciliations: [],
    checks: [],
    employees: [],
    payRuns: [],
    leaveRequests: [],
    projects: [],
    timeEntries: [],
    fixedAssets: [],
    budgets: [],
    costCenters: [
      {
        id: `cc_${parametres.id}_1`,
        code: 'CC-GEN',
        name: 'Activité Principale',
        type: 'departement',
        isActive: true,
      },
    ],
    locations: [
      {
        id: `loc_${parametres.id}_1`,
        code: 'SUC-01',
        name: 'Siège Principal',
        city: parametres.city || 'Port-au-Prince',
        isDefault: true,
        isActive: true,
      },
    ],
    warehouses: [
      {
        id: `wh_${parametres.id}_1`,
        code: 'ENT-01',
        name: 'Entrepôt Principal',
        city: parametres.city || 'Port-au-Prince',
        isDefault: true,
        isActive: true,
      },
    ],
    customFieldDefs: [],
    recurringTemplates: [],
    purchaseOrders: [],
    goodsReceipts: [],
    deferredSchedules: [],
    workflowRules: [],
    expenseClaims: [],
    savedReports: [],
    attachments: [],
    integrations: [],
    users: [proprietaire],
    invitations: [],
    auditLogs: auditInitial,
    exchangeRates: [
      { currency: 'HTG', rateToBase: 1, updatedAt: '2026-11-22' },
      { currency: 'USD', rateToBase: 131.5, updatedAt: '2026-11-22' },
      { currency: 'EUR', rateToBase: 141.2, updatedAt: '2026-11-22' },
      { currency: 'CAD', rateToBase: 94.8, updatedAt: '2026-11-22' },
    ],
    accountantChecklist: [],
    accountantComments: [],
    crmOpportunities: [],
    crmContracts: [],
    customerReviews: [],
    internalTasks: [],
    subscription: abonnementInitial,
    payments: parametres.payments || [],
    subscriptionHistory: parametres.subscriptionHistory || [],
  };
}
