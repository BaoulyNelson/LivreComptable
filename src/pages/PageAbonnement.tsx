// ============================================================================
// PAGE ABONNEMENT, FORFAITS, ESSAI & PAIEMENTS — CLAIRLIVRE
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  CreditCard,
  Lock,
  RefreshCw,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import { SelecteurForfaitSouscription } from '../composants/abonnement/SelecteurForfaitSouscription';
import {
  BadgeStatut,
  BoutonPrincipal,
  BoutonSecondaire,
  Carte,
  CarteStatistique,
  EntetePage,
} from '../composants/interface/ComposantsCommuns';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import {
  formaterMontantAbonnement,
  obtenirAlertePreExpiration,
  obtenirCataloguePlans,
  trouverPlanParCode,
} from '../services/serviceAbonnement';
import type {
  CodeDevise,
  DevisSouscription,
  FrequenceFacturation,
  ModaliteSouscription,
} from '../types/comptabilite';

function formaterDateTimeFr(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function libelleModalite(mod?: ModaliteSouscription): string {
  if (mod === 'essai') return 'Essai gratuit 30 jours';
  if (mod === 'achat') return 'Souscription payante';
  return 'Gratuit sans facturation';
}

function libelleCycle(cycle?: FrequenceFacturation): string {
  if (cycle === 'annuel') return 'Annuelle';
  if (cycle === 'mensuel') return 'Mensuelle';
  return 'Aucune';
}

export function PageAbonnement() {
  const {
    workspace,
    subscriptionSummary,
    currentUserRole,
    obtenirEntrepriseActive,
    rafraichirMonAbonnement,
    changerForfaitOuFrequence,
    basculerRenouvellementAuto,
    initierPaiementAbonnementAction,
    confirmerPaiementDevAction,
    mettreAJourTarifPlanAction,
    afficherNotification,
  } = utiliserMagasinApplication();

  const entreprise = obtenirEntrepriseActive();
  const activeCompanyId = entreprise.settings.id;

  useEffect(() => {
    void rafraichirMonAbonnement();
  }, [activeCompanyId, rafraichirMonAbonnement]);

  const plansCatalogue = useMemo(
    () =>
      obtenirCataloguePlans(
        subscriptionSummary?.plans?.length ? subscriptionSummary.plans : workspace.plans
      ),
    [subscriptionSummary?.plans, workspace.plans]
  );

  const abonnement = subscriptionSummary?.subscription || entreprise.subscription;
  const paiements = subscriptionSummary?.payments || entreprise.payments || [];
  const historique = subscriptionSummary?.history || entreprise.subscriptionHistory || [];
  const gateway = subscriptionSummary?.gateway || {
    code: 'non_configuree',
    configured: false,
    devSimulationAllowed: false,
  };
  const alerteEssai =
    subscriptionSummary?.trialAlert || obtenirAlertePreExpiration(abonnement);
  const limiteUtilisateurs = subscriptionSummary?.userLimit || {
    allowed: true,
    currentActiveUsers: entreprise.users.filter((u) => u.isActive).length,
    maxUsers: trouverPlanParCode(plansCatalogue, abonnement?.planCode)?.limits.maxUsers ?? null,
  };

  const estProprietaire =
    currentUserRole === 'Propriétaire' || Boolean(subscriptionSummary?.canManage);

  const planActuel = trouverPlanParCode(plansCatalogue, abonnement?.planCode);
  const planPro = trouverPlanParCode(plansCatalogue, 'pro');

  const [selectedPlanCode, setSelectedPlanCode] = useState<string>(
    abonnement?.pendingUpgradePlanCode || abonnement?.planCode || 'pro'
  );
  const [selectedModality, setSelectedModality] = useState<ModaliteSouscription>('achat');
  const [selectedCycle, setSelectedCycle] = useState<FrequenceFacturation>(
    abonnement?.pendingUpgradeCycle ||
      (abonnement?.billingCycle && abonnement.billingCycle !== 'aucun'
        ? abonnement.billingCycle
        : 'mensuel')
  );
  const [devisSelection, setDevisSelection] = useState<DevisSouscription | null>(null);
  const [actionEnCours, setActionEnCours] = useState(false);

  // Formulaire de configuration des tarifs (Propriétaire)
  const [tarifMensuelUnite, setTarifMensuelUnite] = useState<string>(
    planPro ? String((planPro.monthlyPriceCents || 0) / 100) : '0'
  );
  const [tarifAnnuelUnite, setTarifAnnuelUnite] = useState<string>(
    planPro ? String((planPro.annualPriceCents || 0) / 100) : '0'
  );
  const [tarifDevise, setTarifDevise] = useState<CodeDevise>(planPro?.currency || 'HTG');
  const [joursEssai, setJoursEssai] = useState<string>(
    String(planPro?.trialDurationDays ?? 30)
  );
  const [tarifEnCours, setTarifEnCours] = useState(false);

  useEffect(() => {
    if (planPro) {
      setTarifMensuelUnite(String((planPro.monthlyPriceCents || 0) / 100));
      setTarifAnnuelUnite(String((planPro.annualPriceCents || 0) / 100));
      setTarifDevise(planPro.currency || 'HTG');
      setJoursEssai(String(planPro.trialDurationDays ?? 30));
    }
  }, [
    planPro?.monthlyPriceCents,
    planPro?.annualPriceCents,
    planPro?.currency,
    planPro?.trialDurationDays,
  ]);

  const paiementEnAttente = useMemo(
    () => paiements.find((p) => p.status === 'EN_ATTENTE'),
    [paiements]
  );

  const accesProOuvert = useMemo(() => {
    if (!abonnement) return true;
    if (abonnement.status === 'expire' || abonnement.status === 'annule') return false;
    if (abonnement.status === 'en_attente_paiement' && !abonnement.pendingUpgradePlanCode) return false;
    return !planActuel?.isFree;
  }, [abonnement, planActuel]);

  const modulesAcces = useMemo(
    () => [
      { nom: 'Multi-devises & réévaluation', actif: accesProOuvert && Boolean(planActuel?.limits.multiCurrency) },
      { nom: 'Rapprochement bancaire & règles', actif: accesProOuvert && Boolean(planActuel?.limits.bankReconciliation) },
      { nom: 'Paie mensuelle & employés', actif: accesProOuvert && Boolean(planActuel?.limits.payroll) },
      { nom: 'Projets & temps facturable', actif: accesProOuvert && Boolean(planActuel?.limits.projects) },
      { nom: 'Stocks avancés & bons de commande', actif: accesProOuvert && Boolean(planActuel?.limits.inventoryAdvanced) },
      { nom: 'Automatisations récurrentes', actif: accesProOuvert && Boolean(planActuel?.limits.automation) },
      { nom: 'Portail comptable externe', actif: accesProOuvert && Boolean(planActuel?.limits.externalAccountant) },
    ],
    [accesProOuvert, planActuel]
  );

  const gererChangementForfait = async () => {
    const estGratuit = selectedPlanCode === 'gratuit_limite';
    const mod: ModaliteSouscription = estGratuit ? 'gratuit' : selectedModality;
    const cycle: FrequenceFacturation = estGratuit ? 'aucun' : selectedCycle;

    if (!estGratuit && mod === 'achat' && devisSelection && !devisSelection.pricingConfigured) {
      afficherNotification({
        title: 'Tarif payant non configuré',
        description:
          "Configurez d'abord un tarif mensuel ou annuel supérieur à 0 dans la section ci-dessous avant d'initier un paiement.",
        variant: 'erreur',
      });
      return;
    }

    const idempotencyKey =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `chg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

    setActionEnCours(true);
    try {
      await changerForfaitOuFrequence({
        planCode: selectedPlanCode,
        modality: mod,
        billingCycle: cycle,
        idempotencyKey,
      });
    } finally {
      setActionEnCours(false);
    }
  };

  const gererEnregistrementTarifs = async (e: React.FormEvent) => {
    e.preventDefault();
    const mensuel = Math.round(Math.max(0, Number(tarifMensuelUnite) || 0) * 100);
    const annuel = Math.round(Math.max(0, Number(tarifAnnuelUnite) || 0) * 100);
    const essai = Math.max(0, Math.round(Number(joursEssai) || 0));
    setTarifEnCours(true);
    try {
      await mettreAJourTarifPlanAction('pro', {
        monthlyPriceCents: mensuel,
        annualPriceCents: annuel,
        currency: tarifDevise,
        trialDurationDays: essai,
      });
    } finally {
      setTarifEnCours(false);
    }
  };

  const apercuEconomieAnnuelle = useMemo(() => {
    const m = Math.round(Math.max(0, Number(tarifMensuelUnite) || 0) * 100);
    const a = Math.round(Math.max(0, Number(tarifAnnuelUnite) || 0) * 100);
    if (m > 0 && a > 0 && a < m * 12) {
      const diff = m * 12 - a;
      return {
        cents: diff,
        percent: Math.round((diff / (m * 12)) * 100),
      };
    }
    return null;
  }, [tarifMensuelUnite, tarifAnnuelUnite]);

  return (
    <div className="space-y-6">
      <EntetePage
        title="Forfait & abonnement"
        subtitle={`Gestion du forfait, de la période d'essai et des paiements pour « ${entreprise.settings.name} »`}
        actions={
          <BoutonSecondaire onClick={() => void rafraichirMonAbonnement()}>
            <RefreshCw className="w-3.5 h-3.5" /> Actualiser l'état serveur
          </BoutonSecondaire>
        }
      />

      {/* Bannières d'état critiques */}
      {abonnement?.status === 'expire' && (
        <div className="p-4 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/35 text-xs text-red-900 dark:text-red-200 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-sm">Période d'essai ou abonnement expiré</div>
            <p>
              <strong>100 % de vos données comptables, factures, clients et écritures sont conservées intactes.</strong>{' '}
              Les fonctions avancées Pro et l'ajout de nouveaux utilisateurs sont suspendus jusqu'à l'activation d'un
              abonnement payant ou le passage au forfait Gratuit limité.
            </p>
          </div>
        </div>
      )}

      {alerteEssai.isWarning && alerteEssai.message && (
        <div className="p-4 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 text-xs text-amber-900 dark:text-amber-100 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-sm">Fin de période d'essai imminente</div>
            <p className="mt-0.5">{alerteEssai.message}</p>
          </div>
        </div>
      )}

      {(abonnement?.status === 'en_attente_paiement' || abonnement?.pendingUpgradePlanCode) && (
        <div className="p-4 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 text-xs text-amber-900 dark:text-amber-100 flex items-start gap-3">
          <CreditCard className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-sm">Confirmation de paiement en attente</div>
            <p className="mt-0.5">
              {abonnement.pendingUpgradePlanCode
                ? `Une demande de passage vers « ${abonnement.pendingUpgradePlanCode} » (${libelleCycle(abonnement.pendingUpgradeCycle)}) attend la validation serveur du paiement.`
                : "Votre souscription payante attend la confirmation de la passerelle de paiement avant l'activation complète."}
            </p>
          </div>
        </div>
      )}

      {/* KPI Résumé */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <CarteStatistique
          label="Forfait actif"
          value={abonnement?.planNameSnapshot || planActuel?.name || 'Formule Pro PME'}
          meta={libelleModalite(abonnement?.modality)}
          tone={abonnement?.status === 'expire' ? 'danger' : 'positive'}
        />
        <CarteStatistique
          label="Fréquence & tarif enregistré"
          value={
            planActuel?.isFree
              ? `0 ${planActuel.currency}`
              : abonnement && abonnement.unitPriceCentsSnapshot > 0
                ? formaterMontantAbonnement(abonnement.unitPriceCentsSnapshot, abonnement.currencySnapshot)
                : 'Tarif à configurer'
          }
          meta={`Cycle : ${libelleCycle(abonnement?.billingCycle)}`}
        />
        <CarteStatistique
          label={abonnement?.status === 'essai' ? "Fin de l'essai" : 'Prochaine échéance'}
          value={
            abonnement?.status === 'essai'
              ? formaterDateTimeFr(abonnement.trialEndAt)
              : formaterDateTimeFr(abonnement?.currentPeriodEnd || abonnement?.nextBillingAt)
          }
          meta={`Démarré le ${formaterDateTimeFr(abonnement?.startedAt)}`}
          tone={alerteEssai.isWarning ? 'warning' : 'neutral'}
        />
        <CarteStatistique
          label="Utilisateurs actifs"
          value={
            limiteUtilisateurs.maxUsers !== null
              ? `${limiteUtilisateurs.currentActiveUsers} / ${limiteUtilisateurs.maxUsers}`
              : `${limiteUtilisateurs.currentActiveUsers} / Illimité`
          }
          meta={
            limiteUtilisateurs.allowed
              ? 'Quota disponible'
              : 'Limite atteinte sur le forfait'
          }
          tone={limiteUtilisateurs.allowed ? 'neutral' : 'warning'}
        />
      </div>

      {/* Paiement en attente / Finalisation */}
      {(paiementEnAttente ||
        abonnement?.status === 'en_attente_paiement' ||
        abonnement?.pendingUpgradePlanCode) && (
        <Carte
          title="Finalisation du paiement en attente"
          subtitle="L'activation de la formule payante dépend exclusivement de la confirmation vérifiée par le serveur."
          action={
            <BoutonSecondaire onClick={() => void rafraichirMonAbonnement()}>
              <RefreshCw className="w-3.5 h-3.5" /> Vérifier le statut
            </BoutonSecondaire>
          }
        >
          <div className="space-y-4 text-xs">
            {paiementEnAttente ? (
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">Référence transaction</div>
                    <div className="font-mono font-bold text-sm text-slate-900 dark:text-slate-100">
                      {paiementEnAttente.transactionReference}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono tabular-nums font-bold text-base text-slate-900 dark:text-slate-100">
                      {formaterMontantAbonnement(paiementEnAttente.amountCents, paiementEnAttente.currency)}
                    </span>
                    <BadgeStatut status={paiementEnAttente.status} />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Passerelle : </span>
                    <span className="font-semibold">{paiementEnAttente.provider}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Forfait visé : </span>
                    <span className="font-semibold">
                      {paiementEnAttente.planCode} ({libelleCycle(paiementEnAttente.billingCycle)})
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">Configuration passerelle : </span>
                    <span className="font-semibold">
                      {gateway.configured ? 'Configurée' : 'Mode hors ligne / dev'}
                    </span>
                  </div>
                </div>

                {paiementEnAttente.providerTransactionId && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    ID transaction passerelle :{' '}
                    <code className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 font-mono">
                      {paiementEnAttente.providerTransactionId}
                    </code>
                  </div>
                )}

                {estProprietaire && gateway.devSimulationAllowed && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Environnement de développement actif (simulation désactivée en production HTTP 403) :
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                      <BoutonPrincipal
                        onClick={() =>
                          void confirmerPaiementDevAction({
                            transactionReference: paiementEnAttente.transactionReference,
                            outcome: 'REUSSI',
                          })
                        }
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> Simuler paiement réussi (dev)
                      </BoutonPrincipal>
                      <BoutonSecondaire
                        onClick={() =>
                          void confirmerPaiementDevAction({
                            transactionReference: paiementEnAttente.transactionReference,
                            outcome: 'ECHOUE',
                            reason: 'Refus simulé en environnement de développement',
                          })
                        }
                      >
                        <X className="w-3.5 h-3.5" /> Simuler échec paiement (dev)
                      </BoutonSecondaire>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              estProprietaire && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-slate-600 dark:text-slate-300">
                    Aucune tentative de paiement en attente active. Initiez une session pour obtenir une référence de
                    transaction sécurisée.
                  </p>
                  <BoutonPrincipal
                    onClick={() =>
                      void initierPaiementAbonnementAction({
                        planCode: abonnement?.pendingUpgradePlanCode || abonnement?.planCode || 'pro',
                        billingCycle:
                          abonnement?.pendingUpgradeCycle ||
                          (abonnement?.billingCycle && abonnement.billingCycle !== 'aucun'
                            ? abonnement.billingCycle
                            : 'mensuel'),
                      })
                    }
                  >
                    <CreditCard className="w-3.5 h-3.5" /> Initier une tentative de paiement
                  </BoutonPrincipal>
                </div>
              )
            )}
          </div>
        </Carte>
      )}

      {/* Détails de l'abonnement & droits inclus */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Carte
          className="lg:col-span-5"
          title="Détails de l'abonnement actif"
          action={abonnement && <BadgeStatut status={abonnement.status} />}
        >
          <div className="space-y-3 text-xs">
            <dl className="space-y-2">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Entreprise</dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100">{entreprise.settings.name}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Code du forfait</dt>
                <dd className="font-mono text-slate-900 dark:text-slate-100">{abonnement?.planCode || 'pro'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Modalité</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  {libelleModalite(abonnement?.modality)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Fréquence</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  {libelleCycle(abonnement?.billingCycle)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">Renouvellement automatique</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  {planActuel?.isFree
                    ? 'Non applicable (gratuit)'
                    : abonnement?.cancelAtPeriodEnd
                      ? 'Annulé en fin de période'
                      : abonnement?.autoRenew
                        ? 'Actif'
                        : 'Désactivé'}
                </dd>
              </div>
            </dl>

            {estProprietaire && abonnement && !planActuel?.isFree && abonnement.status === 'actif' && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <BoutonSecondaire
                  onClick={() => void basculerRenouvellementAuto(!abonnement.cancelAtPeriodEnd)}
                >
                  {abonnement.cancelAtPeriodEnd
                    ? 'Réactiver le renouvellement automatique'
                    : 'Annuler le renouvellement automatique'}
                </BoutonSecondaire>
              </div>
            )}
          </div>
        </Carte>

        <Carte
          className="lg:col-span-7"
          title="Périmètre fonctionnel de votre forfait"
          subtitle="État des modules activés pour votre dossier actif"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
            {modulesAcces.map((m) => (
              <div
                key={m.nom}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800"
              >
                <span className="text-slate-700 dark:text-slate-200">{m.nom}</span>
                {m.actif ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold shrink-0">
                    <Check className="w-3.5 h-3.5" /> Inclus
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 font-medium shrink-0">
                    <Lock className="w-3.5 h-3.5" /> Verrouillé
                  </span>
                )}
              </div>
            ))}
          </div>
        </Carte>
      </div>

      {/* Changer de forfait ou fréquence */}
      {estProprietaire && (
        <Carte
          title="Changer de forfait ou de fréquence de facturation"
          subtitle="Le serveur recalcule automatiquement le devis et préserve l'ensemble de vos données comptables."
        >
          <div className="space-y-4">
            <SelecteurForfaitSouscription
              mode="gestion"
              plans={plansCatalogue}
              currentSubscription={abonnement}
              selectedPlanCode={selectedPlanCode}
              selectedModality={selectedModality}
              selectedCycle={selectedCycle}
              onChangePlan={setSelectedPlanCode}
              onChangeModality={setSelectedModality}
              onChangeCycle={setSelectedCycle}
              onQuoteChange={setDevisSelection}
            />

            <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                Aucune donnée comptable n'est supprimée lors d'un changement ou d'une rétrogradation.
              </span>
              <BoutonPrincipal
                disabled={
                  actionEnCours ||
                  (selectedPlanCode !== 'gratuit_limite' &&
                    selectedModality === 'achat' &&
                    Boolean(devisSelection && !devisSelection.pricingConfigured))
                }
                onClick={() => void gererChangementForfait()}
              >
                {actionEnCours
                  ? 'Traitement en cours…'
                  : selectedPlanCode === 'gratuit_limite'
                    ? 'Passer au forfait Gratuit limité'
                    : selectedModality === 'essai'
                      ? "Démarrer l'essai gratuit"
                      : 'Valider et passer au paiement'}
              </BoutonPrincipal>
            </div>
          </div>
        </Carte>
      )}

      {/* Configuration des tarifs administrateur / propriétaire */}
      {estProprietaire && (
        <Carte
          title="Configuration des tarifs commerciaux (Formule Pro PME)"
          subtitle="Les montants définis ici servent de référence serveur pour tous les devis et paiements. Laissez à 0 tant que la grille tarifaire n'est pas publiée."
          action={<Settings className="w-4 h-4 text-slate-400" />}
        >
          <form onSubmit={gererEnregistrementTarifs} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="tarif-mensuel" className="block font-semibold mb-1">
                  Tarif mensuel ({tarifDevise})
                </label>
                <input
                  id="tarif-mensuel"
                  type="number"
                  min={0}
                  step="0.01"
                  value={tarifMensuelUnite}
                  onChange={(e) => setTarifMensuelUnite(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="tarif-annuel" className="block font-semibold mb-1">
                  Tarif annuel ({tarifDevise})
                </label>
                <input
                  id="tarif-annuel"
                  type="number"
                  min={0}
                  step="0.01"
                  value={tarifAnnuelUnite}
                  onChange={(e) => setTarifAnnuelUnite(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="tarif-devise" className="block font-semibold mb-1">
                  Devise de facturation
                </label>
                <select
                  id="tarif-devise"
                  value={tarifDevise}
                  onChange={(e) => setTarifDevise(e.target.value as CodeDevise)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="HTG">HTG</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="CAD">CAD</option>
                </select>
              </div>
              <div>
                <label htmlFor="tarif-essai" className="block font-semibold mb-1">
                  Durée d'essai (jours)
                </label>
                <input
                  id="tarif-essai"
                  type="number"
                  min={0}
                  max={90}
                  value={joursEssai}
                  onChange={(e) => setJoursEssai(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {apercuEconomieAnnuelle ? (
                  <span>
                    Économie annuelle réelle calculée :{' '}
                    <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                      {formaterMontantAbonnement(apercuEconomieAnnuelle.cents, tarifDevise)} (-
                      {apercuEconomieAnnuelle.percent} %)
                    </strong>
                  </span>
                ) : (
                  <span>Aucune remise annuelle calculée tant que annuel n'est pas inférieur à 12 × mensuel.</span>
                )}
              </div>
              <BoutonPrincipal type="submit" disabled={tarifEnCours}>
                {tarifEnCours ? 'Enregistrement…' : 'Enregistrer les tarifs'}
              </BoutonPrincipal>
            </div>
          </form>
        </Carte>
      )}

      {/* Historique des paiements & journal des événements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Carte
          className="lg:col-span-6"
          title="Historique des paiements"
          subtitle={`${paiements.length} transaction(s) enregistrée(s)`}
        >
          {paiements.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              Aucun paiement d'abonnement enregistré pour ce dossier.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">Référence</th>
                    <th className="py-2 pr-3 font-medium">Cycle</th>
                    <th className="py-2 pr-3 font-medium text-right">Montant</th>
                    <th className="py-2 font-medium">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {paiements.map((p) => (
                    <tr key={p.id}>
                      <td className="py-2 pr-3 font-mono text-slate-900 dark:text-slate-100">
                        <div>{p.transactionReference}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {formaterDateTimeFr(p.createdAt)}
                        </div>
                      </td>
                      <td className="py-2 pr-3">{libelleCycle(p.billingCycle)}</td>
                      <td className="py-2 pr-3 text-right font-mono tabular-nums font-semibold">
                        {formaterMontantAbonnement(p.amountCents, p.currency)}
                      </td>
                      <td className="py-2">
                        <BadgeStatut status={p.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Carte>

        <Carte
          className="lg:col-span-6"
          title="Journal des événements d'abonnement"
          subtitle={`${historique.length} événement(s) tracé(s)`}
        >
          {historique.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              Aucun événement d'abonnement consigné.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1 text-xs">
              {historique.map((ev) => (
                <div
                  key={ev.id}
                  className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {ev.reason || ev.action}
                    </span>
                    <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                      {formaterDateTimeFr(ev.createdAt)}
                    </span>
                  </div>
                  <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 flex flex-wrap gap-2">
                    <span>Par {ev.actorName}</span>
                    {ev.newPlanCode && <span>· Forfait : {ev.newPlanCode}</span>}
                    {ev.newStatus && <span>· Statut : {ev.newStatus}</span>}
                    {ev.amountCents > 0 && (
                      <span className="font-mono tabular-nums">
                        · {formaterMontantAbonnement(ev.amountCents, ev.currency)}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Carte>
      </div>
    </div>
  );
}
