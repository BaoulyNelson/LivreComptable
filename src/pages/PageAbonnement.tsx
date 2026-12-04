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
import {
  libelleDeviseSelonLangue,
  listerDevises,
  obtenirDecimalesDevise,
} from '../configuration/devises';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import {
  formaterMontantAbonnement,
  obtenirAlertePreExpiration,
  obtenirCataloguePlans,
  trouverPlanParCode,
} from '../services/serviceAbonnement';
import { utiliserTraduction, type DictionnaireTraduction } from '../traductions';
import type {
  CodeDevise,
  DevisSouscription,
  FrequenceFacturation,
  ModaliteSouscription,
} from '../types/comptabilite';
import {
  depuisCentimes,
  formaterDateLongue,
  versCentimes,
} from '../utilitaires/monnaie';

function formaterDateTimeFr(iso?: string | null): string {
  if (!iso) return '—';
  return formaterDateLongue(iso);
}

function libelleModalite(ab: DictionnaireTraduction['abonnementPage'], mod?: ModaliteSouscription): string {
  if (mod === 'essai') return ab.modEssai;
  if (mod === 'achat') return ab.modAchat;
  return ab.modGratuit;
}

function libelleCycle(ab: DictionnaireTraduction['abonnementPage'], cycle?: FrequenceFacturation): string {
  if (cycle === 'annuel') return ab.cycleAnnuel;
  if (cycle === 'mensuel') return ab.cycleMensuel;
  return ab.cycleAucune;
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

  const { langue, dict, t } = utiliserTraduction();
  const ab = dict.abonnementPage;
  const entreprise = obtenirEntrepriseActive();
  const activeCompanyId = entreprise.settings.id;
  const fallbackDevise = entreprise.settings.primaryCurrency || 'USD';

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
  const deviseInitiale = planPro?.currency || fallbackDevise;
  const [tarifMensuelUnite, setTarifMensuelUnite] = useState<string>(
    planPro ? String(depuisCentimes(planPro.monthlyPriceCents || 0, deviseInitiale)) : '0'
  );
  const [tarifAnnuelUnite, setTarifAnnuelUnite] = useState<string>(
    planPro ? String(depuisCentimes(planPro.annualPriceCents || 0, deviseInitiale)) : '0'
  );
  const [tarifDevise, setTarifDevise] = useState<CodeDevise>(deviseInitiale);
  const [joursEssai, setJoursEssai] = useState<string>(
    String(planPro?.trialDurationDays ?? 30)
  );
  const [tarifEnCours, setTarifEnCours] = useState(false);

  useEffect(() => {
    if (planPro) {
      const dev = planPro.currency || fallbackDevise;
      setTarifMensuelUnite(String(depuisCentimes(planPro.monthlyPriceCents || 0, dev)));
      setTarifAnnuelUnite(String(depuisCentimes(planPro.annualPriceCents || 0, dev)));
      setTarifDevise(dev);
      setJoursEssai(String(planPro.trialDurationDays ?? 30));
    }
  }, [
    planPro?.monthlyPriceCents,
    planPro?.annualPriceCents,
    planPro?.currency,
    planPro?.trialDurationDays,
    fallbackDevise,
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
      { nom: ab.modMultiDevises, actif: accesProOuvert && Boolean(planActuel?.limits.multiCurrency) },
      { nom: ab.modRapprochement, actif: accesProOuvert && Boolean(planActuel?.limits.bankReconciliation) },
      { nom: ab.modPaie, actif: accesProOuvert && Boolean(planActuel?.limits.payroll) },
      { nom: ab.modProjets, actif: accesProOuvert && Boolean(planActuel?.limits.projects) },
      { nom: ab.modStocks, actif: accesProOuvert && Boolean(planActuel?.limits.inventoryAdvanced) },
      { nom: ab.modAutomatisation, actif: accesProOuvert && Boolean(planActuel?.limits.automation) },
      { nom: ab.modPortailComptable, actif: accesProOuvert && Boolean(planActuel?.limits.externalAccountant) },
    ],
    [accesProOuvert, planActuel, ab]
  );

  const gererChangementForfait = async () => {
    const estGratuit = selectedPlanCode === 'gratuit_limite';
    const mod: ModaliteSouscription = estGratuit ? 'gratuit' : selectedModality;
    const cycle: FrequenceFacturation = estGratuit ? 'aucun' : selectedCycle;

    if (!estGratuit && mod === 'achat' && devisSelection && !devisSelection.pricingConfigured) {
      afficherNotification({
        title: ab.errTarifNonConfigTitre,
        description: ab.errTarifNonConfigDesc,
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
    const mensuel = versCentimes(Math.max(0, Number(tarifMensuelUnite) || 0), tarifDevise);
    const annuel = versCentimes(Math.max(0, Number(tarifAnnuelUnite) || 0), tarifDevise);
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
    const m = versCentimes(Math.max(0, Number(tarifMensuelUnite) || 0), tarifDevise);
    const a = versCentimes(Math.max(0, Number(tarifAnnuelUnite) || 0), tarifDevise);
    if (m > 0 && a > 0 && a < m * 12) {
      const diff = m * 12 - a;
      return {
        cents: diff,
        percent: Math.round((diff / (m * 12)) * 100),
      };
    }
    return null;
  }, [tarifMensuelUnite, tarifAnnuelUnite, tarifDevise]);

  return (
    <div className="space-y-6">
      <EntetePage
        title={ab.titre}
        subtitle={t('abonnementPage.sousTitre', { nom: entreprise.settings.name })}
        actions={
          <BoutonSecondaire onClick={() => void rafraichirMonAbonnement()}>
            <RefreshCw className="w-3.5 h-3.5" /> {ab.actualiserEtatServeur}
          </BoutonSecondaire>
        }
      />

      {/* Bannières d'état critiques */}
      {abonnement?.status === 'expire' && (
        <div className="p-4 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/35 text-xs text-red-900 dark:text-red-200 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-bold text-sm">{ab.banExpireTitre}</div>
            <p>
              <strong>{ab.banExpireDesc1}</strong>{' '}
              {ab.banExpireDesc2}
            </p>
          </div>
        </div>
      )}

      {alerteEssai.isWarning && alerteEssai.message && (
        <div className="p-4 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 text-xs text-amber-900 dark:text-amber-100 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-sm">{ab.banEssaiTitre}</div>
            <p className="mt-0.5">{alerteEssai.message}</p>
          </div>
        </div>
      )}

      {(abonnement?.status === 'en_attente_paiement' || abonnement?.pendingUpgradePlanCode) && (
        <div className="p-4 rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 text-xs text-amber-900 dark:text-amber-100 flex items-start gap-3">
          <CreditCard className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold text-sm">{ab.banPaiementAttenteTitre}</div>
            <p className="mt-0.5">
              {abonnement.pendingUpgradePlanCode
                ? t('abonnementPage.banUpgradeAttente', {
                    plan: abonnement.pendingUpgradePlanCode,
                    cycle: libelleCycle(ab, abonnement.pendingUpgradeCycle),
                  })
                : ab.banSouscriptionAttente}
            </p>
          </div>
        </div>
      )}

      {/* KPI Résumé */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <CarteStatistique
          label={ab.kpiForfaitActif}
          value={abonnement?.planNameSnapshot || planActuel?.name || dict.abonnementSelecteur.plansDefaults.proName}
          meta={libelleModalite(ab, abonnement?.modality)}
          tone={abonnement?.status === 'expire' ? 'danger' : 'positive'}
        />
        <CarteStatistique
          label={ab.kpiFreqTarif}
          value={
            planActuel?.isFree
              ? `0 ${planActuel.currency}`
              : abonnement && abonnement.unitPriceCentsSnapshot > 0
                ? formaterMontantAbonnement(abonnement.unitPriceCentsSnapshot, abonnement.currencySnapshot)
                : ab.tarifAConfigurer
          }
          meta={t('abonnementPage.cycleMeta', { cycle: libelleCycle(ab, abonnement?.billingCycle) })}
        />
        <CarteStatistique
          label={abonnement?.status === 'essai' ? ab.kpiFinEssai : ab.kpiProchaineEcheance}
          value={
            abonnement?.status === 'essai'
              ? formaterDateTimeFr(abonnement.trialEndAt)
              : formaterDateTimeFr(abonnement?.currentPeriodEnd || abonnement?.nextBillingAt)
          }
          meta={t('abonnementPage.demarreLe', { date: formaterDateTimeFr(abonnement?.startedAt) })}
          tone={alerteEssai.isWarning ? 'warning' : 'neutral'}
        />
        <CarteStatistique
          label={ab.kpiUtilisateursActifs}
          value={
            limiteUtilisateurs.maxUsers !== null
              ? `${limiteUtilisateurs.currentActiveUsers} / ${limiteUtilisateurs.maxUsers}`
              : `${limiteUtilisateurs.currentActiveUsers} / ${ab.illimite}`
          }
          meta={
            limiteUtilisateurs.allowed
              ? ab.quotaDisponible
              : ab.limiteAtteinte
          }
          tone={limiteUtilisateurs.allowed ? 'neutral' : 'warning'}
        />
      </div>

      {/* Paiement en attente / Finalisation */}
      {(paiementEnAttente ||
        abonnement?.status === 'en_attente_paiement' ||
        abonnement?.pendingUpgradePlanCode) && (
        <Carte
          title={ab.cartePaiementTitre}
          subtitle={ab.cartePaiementSousTitre}
          action={
            <BoutonSecondaire onClick={() => void rafraichirMonAbonnement()}>
              <RefreshCw className="w-3.5 h-3.5" /> {ab.verifierStatut}
            </BoutonSecondaire>
          }
        >
          <div className="space-y-4 text-xs">
            {paiementEnAttente ? (
              <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-slate-500 dark:text-slate-400">{ab.referenceTransaction}</div>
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
                    <span className="text-slate-500 dark:text-slate-400">{ab.passerelleLabel} </span>
                    <span className="font-semibold">{paiementEnAttente.provider}</span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">{ab.forfaitViseLabel} </span>
                    <span className="font-semibold">
                      {paiementEnAttente.planCode} ({libelleCycle(ab, paiementEnAttente.billingCycle)})
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-500 dark:text-slate-400">{ab.configPasserelleLabel} </span>
                    <span className="font-semibold">
                      {gateway.configured ? ab.configPasserelleOui : ab.configPasserelleNon}
                    </span>
                  </div>
                </div>

                {paiementEnAttente.providerTransactionId && (
                  <div className="text-[11px] text-slate-600 dark:text-slate-300">
                    {ab.idTxPasserelle}{' '}
                    <code className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 font-mono">
                      {paiementEnAttente.providerTransactionId}
                    </code>
                  </div>
                )}

                {estProprietaire && gateway.devSimulationAllowed && (
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {ab.envDevActif}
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
                        <CheckCircle2 className="w-3.5 h-3.5" /> {ab.simulerPaiementReussi}
                      </BoutonPrincipal>
                      <BoutonSecondaire
                        onClick={() =>
                          void confirmerPaiementDevAction({
                            transactionReference: paiementEnAttente.transactionReference,
                            outcome: 'ECHOUE',
                            reason: ab.refusSimuleDev,
                          })
                        }
                      >
                        <X className="w-3.5 h-3.5" /> {ab.simulerPaiementEchec}
                      </BoutonSecondaire>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              estProprietaire && (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-slate-600 dark:text-slate-300">
                    {ab.aucuneTentativeActive}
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
                    <CreditCard className="w-3.5 h-3.5" /> {ab.initierPaiement}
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
          title={ab.detailsAbonnementTitre}
          action={abonnement && <BadgeStatut status={abonnement.status} />}
        >
          <div className="space-y-3 text-xs">
            <dl className="space-y-2">
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">{ab.entrepriseLabel}</dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100">{entreprise.settings.name}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">{ab.codeForfaitLabel}</dt>
                <dd className="font-mono text-slate-900 dark:text-slate-100">{abonnement?.planCode || 'pro'}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">{ab.modaliteLabel}</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  {libelleModalite(ab, abonnement?.modality)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">{ab.frequenceLabel}</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  {libelleCycle(ab, abonnement?.billingCycle)}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="text-slate-500 dark:text-slate-400">{ab.renouvellementAutoLabel}</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">
                  {planActuel?.isFree
                    ? ab.nonApplicableGratuit
                    : abonnement?.cancelAtPeriodEnd
                      ? ab.annuleFinPeriode
                      : abonnement?.autoRenew
                        ? ab.actif
                        : ab.desactive}
                </dd>
              </div>
            </dl>

            {estProprietaire && abonnement && !planActuel?.isFree && abonnement.status === 'actif' && (
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
                <BoutonSecondaire
                  onClick={() => void basculerRenouvellementAuto(!abonnement.cancelAtPeriodEnd)}
                >
                  {abonnement.cancelAtPeriodEnd
                    ? ab.reactiverRenouvellement
                    : ab.annulerRenouvellement}
                </BoutonSecondaire>
              </div>
            )}
          </div>
        </Carte>

        <Carte
          className="lg:col-span-7"
          title={ab.perimetreTitre}
          subtitle={ab.perimetreSousTitre}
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
                    <Check className="w-3.5 h-3.5" /> {ab.inclus}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400 font-medium shrink-0">
                    <Lock className="w-3.5 h-3.5" /> {ab.verrouille}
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
          title={ab.changerForfaitTitre}
          subtitle={ab.changerForfaitSousTitre}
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
                {ab.noteConservationDonnees}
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
                  ? ab.traitementEnCours
                  : selectedPlanCode === 'gratuit_limite'
                    ? ab.passerGratuitLimite
                    : selectedModality === 'essai'
                      ? ab.demarrerEssaiGratuit
                      : ab.validerPasserPaiement}
              </BoutonPrincipal>
            </div>
          </div>
        </Carte>
      )}

      {/* Configuration des tarifs administrateur / propriétaire */}
      {estProprietaire && (
        <Carte
          title={ab.configTarifsTitre}
          subtitle={ab.configTarifsSousTitre}
          action={<Settings className="w-4 h-4 text-slate-400" />}
        >
          <form onSubmit={gererEnregistrementTarifs} className="space-y-4 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label htmlFor="tarif-mensuel" className="block font-semibold mb-1">
                  {t('abonnementPage.tarifMensuelLabel', { dev: tarifDevise })}
                </label>
                <input
                  id="tarif-mensuel"
                  type="number"
                  min={0}
                  step={obtenirDecimalesDevise(tarifDevise) === 0 ? '1' : obtenirDecimalesDevise(tarifDevise) === 3 ? '0.001' : '0.01'}
                  value={tarifMensuelUnite}
                  onChange={(e) => setTarifMensuelUnite(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="tarif-annuel" className="block font-semibold mb-1">
                  {t('abonnementPage.tarifAnnuelLabel', { dev: tarifDevise })}
                </label>
                <input
                  id="tarif-annuel"
                  type="number"
                  min={0}
                  step={obtenirDecimalesDevise(tarifDevise) === 0 ? '1' : obtenirDecimalesDevise(tarifDevise) === 3 ? '0.001' : '0.01'}
                  value={tarifAnnuelUnite}
                  onChange={(e) => setTarifAnnuelUnite(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label htmlFor="tarif-devise" className="block font-semibold mb-1">
                  {ab.deviseFacturationLabel}
                </label>
                <select
                  id="tarif-devise"
                  value={tarifDevise}
                  onChange={(e) => setTarifDevise(e.target.value as CodeDevise)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {listerDevises().map((d) => (
                    <option key={d.code} value={d.code}>
                      {libelleDeviseSelonLangue(d.code, langue)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="tarif-essai" className="block font-semibold mb-1">
                  {ab.dureeEssaiJoursLabel}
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
                    {ab.economieAnnuelleCalculee}{' '}
                    <strong className="font-mono text-emerald-700 dark:text-emerald-400">
                      {formaterMontantAbonnement(apercuEconomieAnnuelle.cents, tarifDevise)} (-
                      {apercuEconomieAnnuelle.percent} %)
                    </strong>
                  </span>
                ) : (
                  <span>{ab.aucuneRemiseAnnuelle}</span>
                )}
              </div>
              <BoutonPrincipal type="submit" disabled={tarifEnCours}>
                {tarifEnCours ? ab.enregistrement : ab.enregistrerTarifs}
              </BoutonPrincipal>
            </div>
          </form>
        </Carte>
      )}

      {/* Historique des paiements & journal des événements */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <Carte
          className="lg:col-span-6"
          title={ab.historiquePaiementsTitre}
          subtitle={t('abonnementPage.historiquePaiementsSousTitre', { count: paiements.length })}
        >
          {paiements.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              {ab.aucunPaiementEnregistre}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2 pr-3 font-medium">{ab.colReference}</th>
                    <th className="py-2 pr-3 font-medium">{ab.colCycle}</th>
                    <th className="py-2 pr-3 font-medium text-right">{ab.colMontant}</th>
                    <th className="py-2 font-medium">{ab.colStatut}</th>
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
                      <td className="py-2 pr-3">{libelleCycle(ab, p.billingCycle)}</td>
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
          title={ab.journalEvenementsTitre}
          subtitle={t('abonnementPage.journalEvenementsSousTitre', { count: historique.length })}
        >
          {historique.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 py-4">
              {ab.aucunEvenement}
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
                    <span>{t('abonnementPage.parActeur', { nom: ev.actorName })}</span>
                    {ev.newPlanCode && <span>{t('abonnementPage.evtForfait', { code: ev.newPlanCode })}</span>}
                    {ev.newStatus && (
                      <span>
                        {t('abonnementPage.evtStatut', {
                          statut: (dict.statuts as Record<string, string>)[ev.newStatus] || ev.newStatus,
                        })}
                      </span>
                    )}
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
