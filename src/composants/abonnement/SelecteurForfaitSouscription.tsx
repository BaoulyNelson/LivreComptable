// ============================================================================
// SÉLECTEUR DE FORFAIT, MODALITÉ & FRÉQUENCE DE FACTURATION — CLAIRLIVRE
// Parcours structuré en 4 étapes : Forfait -> Modalité -> Fréquence -> Récapitulatif.
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CalendarClock, Check, CreditCard, ShieldCheck, Sparkles } from 'lucide-react';
import { clientApi } from '../../services/clientApi';
import {
  calculerDevisSouscription,
  formaterMontantAbonnement,
  obtenirCataloguePlans,
} from '../../services/serviceAbonnement';
import type {
  AbonnementEntreprise,
  DevisSouscription,
  FrequenceFacturation,
  ModaliteSouscription,
  PlanAbonnement,
} from '../../types/comptabilite';

export interface PropsSelecteurForfait {
  mode?: 'inscription' | 'gestion';
  plans: PlanAbonnement[];
  currentSubscription?: AbonnementEntreprise;
  selectedPlanCode: string;
  selectedModality: ModaliteSouscription;
  selectedCycle: FrequenceFacturation;
  onChangePlan: (code: string) => void;
  onChangeModality: (modality: ModaliteSouscription) => void;
  onChangeCycle: (cycle: FrequenceFacturation) => void;
  onQuoteChange?: (quote: DevisSouscription | null) => void;
}

function formaterDateCourte(iso: string | null | undefined): string {
  if (!iso) return 'Sans échéance';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function SelecteurForfaitSouscription({
  mode = 'inscription',
  plans,
  currentSubscription,
  selectedPlanCode,
  selectedModality,
  selectedCycle,
  onChangePlan,
  onChangeModality,
  onChangeCycle,
  onQuoteChange,
}: PropsSelecteurForfait) {
  const catalogue = useMemo(
    () => obtenirCataloguePlans(plans).filter((p) => p.isActive),
    [plans]
  );

  const planChoisi = useMemo(
    () => catalogue.find((p) => p.code === selectedPlanCode) || catalogue[0],
    [catalogue, selectedPlanCode]
  );

  const essaiDejaUtilise = useMemo(() => {
    if (mode !== 'gestion' || !currentSubscription) return false;
    return Boolean(
      currentSubscription.trialStartAt ||
        currentSubscription.status === 'essai' ||
        currentSubscription.status === 'expire'
    );
  }, [mode, currentSubscription]);

  const modaliteEffective: ModaliteSouscription = useMemo(() => {
    if (!planChoisi || planChoisi.isFree) return 'gratuit';
    if (selectedModality === 'essai' && (!planChoisi.trialEligible || essaiDejaUtilise)) {
      return 'achat';
    }
    return selectedModality === 'essai' || selectedModality === 'achat' ? selectedModality : 'essai';
  }, [planChoisi, selectedModality, essaiDejaUtilise]);

  const cycleEffectif: FrequenceFacturation = useMemo(() => {
    if (!planChoisi || planChoisi.isFree) return 'aucun';
    if (selectedCycle === 'annuel' && planChoisi.allowsAnnual) return 'annuel';
    if (selectedCycle === 'mensuel' && planChoisi.allowsMonthly) return 'mensuel';
    return planChoisi.allowsMonthly ? 'mensuel' : planChoisi.allowsAnnual ? 'annuel' : 'aucun';
  }, [planChoisi, selectedCycle]);

  const devisLocal = useMemo(() => {
    if (!planChoisi) return null;
    const res = calculerDevisSouscription({
      plan: planChoisi,
      modality: modaliteEffective,
      billingCycle: cycleEffectif,
    });
    return res.ok ? res.devis : null;
  }, [planChoisi, modaliteEffective, cycleEffectif]);

  const [devisServeur, setDevisServeur] = useState<DevisSouscription | null>(null);
  const [devisChargement, setDevisChargement] = useState(false);

  useEffect(() => {
    if (!planChoisi) return;
    let actif = true;
    setDevisChargement(true);
    void clientApi
      .calculerDevisAbonnement({
        planCode: planChoisi.code,
        modality: modaliteEffective,
        billingCycle: cycleEffectif,
      })
      .then((res) => {
        if (!actif) return;
        if (res.ok && res.quote) {
          setDevisServeur(res.quote);
          onQuoteChange?.(res.quote);
        } else {
          setDevisServeur(null);
          onQuoteChange?.(devisLocal);
        }
      })
      .catch(() => {
        if (!actif) return;
        setDevisServeur(null);
        onQuoteChange?.(devisLocal);
      })
      .finally(() => {
        if (actif) setDevisChargement(false);
      });
    return () => {
      actif = false;
    };
  }, [planChoisi?.code, modaliteEffective, cycleEffectif, devisLocal, onQuoteChange]);

  const devisAffiche = devisServeur || devisLocal;

  const selectionnerForfait = (plan: PlanAbonnement) => {
    onChangePlan(plan.code);
    if (plan.isFree) {
      onChangeModality('gratuit');
      onChangeCycle('aucun');
      return;
    }
    const peutEssai = plan.trialEligible && !essaiDejaUtilise;
    const prochaineMod: ModaliteSouscription =
      selectedModality === 'achat' ? 'achat' : peutEssai ? 'essai' : 'achat';
    onChangeModality(prochaineMod);
    if (selectedCycle === 'aucun') {
      onChangeCycle(plan.allowsMonthly ? 'mensuel' : 'annuel');
    }
  };

  if (!planChoisi) {
    return null;
  }

  return (
    <div className="space-y-4">
      {/* ÉTAPE 1 : CHOIX DU FORFAIT */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 text-xs font-semibold text-slate-800 dark:text-slate-200">
          <span>{mode === 'inscription' ? '3. Choisissez votre forfait' : '1. Choisissez votre forfait'}</span>
          <span className="text-[11px] font-normal text-slate-500 dark:text-slate-400">
            Données comptables conservées à tout moment
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {catalogue.map((plan) => {
            const choisi = plan.code === planChoisi.code;
            const estActuel = mode === 'gestion' && currentSubscription?.planCode === plan.code;
            const aTarifConfigure = plan.monthlyPriceCents > 0 || plan.annualPriceCents > 0;

            return (
              <button
                key={plan.code}
                type="button"
                onClick={() => selectionnerForfait(plan)}
                className={`p-4 rounded-lg border text-left transition-colors flex flex-col justify-between cursor-pointer ${
                  choisi
                    ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/35 ring-1 ring-emerald-600/30'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-600'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-sm font-bold text-slate-900 dark:text-slate-100">{plan.name}</div>
                      {plan.tagline && (
                        <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">{plan.tagline}</div>
                      )}
                    </div>
                    <span
                      className={`px-2 py-0.5 text-[11px] font-semibold rounded border whitespace-nowrap shrink-0 ${
                        estActuel
                          ? 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800'
                          : choisi
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {estActuel ? 'Forfait actuel' : choisi ? 'Sélectionné' : 'Choisir'}
                    </span>
                  </div>

                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{plan.description}</p>

                  <div className="mt-3 pt-2.5 border-t border-slate-200/80 dark:border-slate-800 text-xs">
                    {plan.isFree ? (
                      <div className="font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                        0 {plan.currency} <span className="font-sans font-normal text-slate-500">/ sans facturation</span>
                      </div>
                    ) : aTarifConfigure ? (
                      <div className="space-y-0.5 font-mono tabular-nums">
                        {plan.monthlyPriceCents > 0 && (
                          <div className="font-bold text-slate-900 dark:text-slate-100">
                            {formaterMontantAbonnement(plan.monthlyPriceCents, plan.currency)}
                            <span className="font-sans font-normal text-slate-500"> / mois</span>
                          </div>
                        )}
                        {plan.annualPriceCents > 0 && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300">
                            ou {formaterMontantAbonnement(plan.annualPriceCents, plan.currency)} / an
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                        Tarif payant à configurer par l'administrateur
                      </div>
                    )}

                    {plan.trialEligible && !plan.isFree && !essaiDejaUtilise && (
                      <div className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                        <Sparkles className="w-3 h-3 shrink-0" />
                        <span>Essai gratuit {plan.trialDurationDays || 30} jours disponible</span>
                      </div>
                    )}
                  </div>

                  <ul className="mt-3 space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                    {plan.features.slice(0, 4).map((feat) => (
                      <li key={feat} className="flex items-start gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-3 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-[11px] text-slate-500 dark:text-slate-400">
                  {plan.limits.maxUsers !== null
                    ? `Limite : ${plan.limits.maxUsers} utilisateur actif`
                    : 'Utilisateurs illimités · 9 rôles RBAC'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ÉTAPE 2 : MODALITÉ (ESSAI 30 JOURS OU SOUSCRIPTION IMMÉDIATE) */}
      {!planChoisi.isFree && (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            {mode === 'inscription' ? '4. Comment souhaitez-vous démarrer ?' : '2. Modalité de souscription'}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {planChoisi.trialEligible && (
              <button
                type="button"
                disabled={essaiDejaUtilise}
                onClick={() => onChangeModality('essai')}
                className={`p-3 rounded-lg border text-left transition-colors ${
                  essaiDejaUtilise
                    ? 'border-slate-200 dark:border-slate-800 bg-slate-100/80 dark:bg-slate-900/50 opacity-60 cursor-not-allowed'
                    : modaliteEffective === 'essai'
                      ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/35 cursor-pointer'
                      : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-900 cursor-pointer'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    Essai gratuit {planChoisi.trialDurationDays || 30} jours
                  </span>
                  <span className="text-[11px] font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                    0 {planChoisi.currency}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                  {essaiDejaUtilise
                    ? "Période d'essai déjà utilisée sur ce dossier."
                    : 'Accès Pro complet pendant 30 jours sans paiement immédiat.'}
                </p>
              </button>
            )}

            <button
              type="button"
              onClick={() => onChangeModality('achat')}
              className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                modaliteEffective === 'achat'
                  ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/35'
                  : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-900'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <CreditCard className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  Souscrire immédiatement
                </span>
              </div>
              <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                Activation du forfait payant dès confirmation du paiement par la passerelle.
              </p>
            </button>
          </div>
        </div>
      )}

      {/* ÉTAPE 3 : FRÉQUENCE DE FACTURATION (MENSUELLE / ANNUELLE) */}
      {!planChoisi.isFree && (
        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200">
            {mode === 'inscription' ? '5. Fréquence de facturation' : '3. Fréquence de facturation'}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {planChoisi.allowsMonthly && (
              <button
                type="button"
                onClick={() => onChangeCycle('mensuel')}
                className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                  cycleEffectif === 'mensuel'
                    ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/35'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">Facturation mensuelle</span>
                  <span className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {planChoisi.monthlyPriceCents > 0
                      ? `${formaterMontantAbonnement(planChoisi.monthlyPriceCents, planChoisi.currency)} / mois`
                      : 'Tarif à configurer'}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  Renouvellement tous les mois, résiliable à tout moment.
                </div>
              </button>
            )}

            {planChoisi.allowsAnnual && (
              <button
                type="button"
                onClick={() => onChangeCycle('annuel')}
                className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                  cycleEffectif === 'annuel'
                    ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/35'
                    : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-900'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 dark:text-slate-100">Facturation annuelle</span>
                  <span className="text-xs font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {planChoisi.annualPriceCents > 0
                      ? `${formaterMontantAbonnement(planChoisi.annualPriceCents, planChoisi.currency)} / an`
                      : 'Tarif à configurer'}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                  {devisAffiche && devisAffiche.annualSavingsCents > 0
                    ? `Économie calculée : ${formaterMontantAbonnement(devisAffiche.annualSavingsCents, devisAffiche.currency)}${
                        devisAffiche.annualSavingsPercent !== null ? ` (-${devisAffiche.annualSavingsPercent} %)` : ''
                      } vs 12 mensualités.`
                    : 'Facturation annuelle en une échéance sur 12 mois.'}
                </div>
              </button>
            )}
          </div>
        </div>
      )}

      {/* ÉTAPE 4 : RÉCAPITULATIF AVANT CONFIRMATION */}
      {devisAffiche && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
              <CalendarClock className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>Récapitulatif avant confirmation</span>
            </div>
            {devisChargement && (
              <span className="text-[11px] text-slate-500 dark:text-slate-400">Calcul serveur…</span>
            )}
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">Forfait</dt>
              <dd className="font-semibold text-slate-900 dark:text-slate-100">{devisAffiche.planName}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">Modalité</dt>
              <dd className="font-semibold text-slate-900 dark:text-slate-100">
                {devisAffiche.modality === 'gratuit'
                  ? 'Gratuit sans facturation'
                  : devisAffiche.modality === 'essai'
                    ? `Essai gratuit ${devisAffiche.trialDays} jours`
                    : 'Souscription immédiate'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">Fréquence</dt>
              <dd className="font-semibold text-slate-900 dark:text-slate-100">
                {devisAffiche.billingCycle === 'annuel'
                  ? 'Annuelle'
                  : devisAffiche.billingCycle === 'mensuel'
                    ? 'Mensuelle'
                    : 'Aucune'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-slate-500 dark:text-slate-400">
                {devisAffiche.modality === 'essai' ? "Fin d'essai" : 'Prochaine échéance'}
              </dt>
              <dd className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formaterDateCourte(devisAffiche.endOrRenewalDate)}
              </dd>
            </div>
          </dl>

          <div className="pt-2.5 border-t border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
              Total à payer aujourd'hui
            </span>
            <span className="text-base font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {devisAffiche.modality === 'achat' && !devisAffiche.pricingConfigured
                ? 'Tarif non configuré'
                : formaterMontantAbonnement(devisAffiche.immediateAmountCents, devisAffiche.currency)}
            </span>
          </div>

          {devisAffiche.modality === 'essai' && devisAffiche.unitPriceCents > 0 && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              À l'issue de votre essai de {devisAffiche.trialDays} jours, la souscription passe au tarif configuré de{' '}
              <span className="font-mono font-semibold">
                {formaterMontantAbonnement(devisAffiche.unitPriceCents, devisAffiche.currency)}
              </span>{' '}
              ({devisAffiche.billingCycle}) si vous confirmez le paiement.
            </p>
          )}

          {devisAffiche.modality === 'achat' && !devisAffiche.pricingConfigured && (
            <div className="p-2.5 rounded-md border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-[11px] text-amber-900 dark:text-amber-200 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                La souscription payante immédiate requiert qu'un tarif strictement positif soit configuré par
                l'administrateur. En attendant, vous pouvez démarrer avec l'essai gratuit 30 jours ou le forfait Gratuit
                limité.
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
