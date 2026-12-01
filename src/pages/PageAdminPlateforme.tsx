// ============================================================================
// CONSOLE D'ADMINISTRATION GÉNÉRALE DE LA PLATEFORME (SUPERUTILISATEUR)
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  CreditCard,
  ExternalLink,
  LayoutDashboard,
  Lock,
  Palette,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Upload,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import {
  BadgeStatut,
  BoutonPrincipal,
  BoutonSecondaire,
  Carte,
  CarteStatistique,
  EntetePage,
  Modale,
  OngletsSegmentes,
} from '../composants/interface/ComposantsCommuns';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import { formaterMontantAbonnement } from '../services/serviceAbonnement';
import type {
  CodeDevise,
  EntrepriseResumePlateforme,
  PlanAbonnement,
  UtilisateurResumePlateforme,
} from '../types/comptabilite';
import { estimerTailleDataUrlKo, preparerLogoDataUrl } from '../utilitaires/imageProfil';

const COULEURS_MARQUE = [
  { hex: '#059669', nom: 'Émeraude', pastille: 'bg-emerald-600' },
  { hex: '#2563EB', nom: 'Cobalt', pastille: 'bg-blue-600' },
  { hex: '#0F172A', nom: 'Ardoise', pastille: 'bg-slate-900' },
  { hex: '#4F46E5', nom: 'Indigo', pastille: 'bg-indigo-600' },
  { hex: '#D97706', nom: 'Ambre', pastille: 'bg-amber-600' },
  { hex: '#E11D48', nom: 'Carmin', pastille: 'bg-rose-600' },
];

const LIBELLES_SECTEURS: Record<string, string> = {
  commerce: 'Commerce',
  services: 'Services',
  ong: 'ONG / Assoc.',
  ecole: 'Éducation',
  construction: 'Construction',
  restaurant: 'Restauration',
};

function formaterDateCourte(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('fr-FR', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function EditeurPlanPlateforme({
  plan,
  onSave,
}: {
  plan: PlanAbonnement;
  onSave: (code: string, partiel: Partial<PlanAbonnement>) => Promise<{ ok: boolean; error?: string }>;
}) {
  const [monthlyUnits, setMonthlyUnits] = useState(String((plan.monthlyPriceCents || 0) / 100));
  const [annualUnits, setAnnualUnits] = useState(String((plan.annualPriceCents || 0) / 100));
  const [trialDays, setTrialDays] = useState(String(plan.trialDurationDays || 0));
  const [allowsMonthly, setAllowsMonthly] = useState(plan.allowsMonthly);
  const [allowsAnnual, setAllowsAnnual] = useState(plan.allowsAnnual);
  const [trialEligible, setTrialEligible] = useState(plan.trialEligible);
  const [isActive, setIsActive] = useState(plan.isActive);
  const [enCours, setEnCours] = useState(false);

  useEffect(() => {
    setMonthlyUnits(String((plan.monthlyPriceCents || 0) / 100));
    setAnnualUnits(String((plan.annualPriceCents || 0) / 100));
    setTrialDays(String(plan.trialDurationDays || 0));
    setAllowsMonthly(plan.allowsMonthly);
    setAllowsAnnual(plan.allowsAnnual);
    setTrialEligible(plan.trialEligible);
    setIsActive(plan.isActive);
  }, [plan]);

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault();
    setEnCours(true);
    await onSave(plan.code, {
      monthlyPriceCents: Math.max(0, Math.round((parseFloat(monthlyUnits) || 0) * 100)),
      annualPriceCents: Math.max(0, Math.round((parseFloat(annualUnits) || 0) * 100)),
      trialDurationDays: Math.max(0, parseInt(trialDays, 10) || 0),
      allowsMonthly,
      allowsAnnual,
      trialEligible,
      isActive,
    });
    setEnCours(false);
  };

  return (
    <Carte
      title={plan.name}
      subtitle={`${plan.code} · ${plan.tagline}`}
      action={
        <div className="flex items-center gap-2">
          <BadgeStatut status={plan.isActive ? 'actif' : 'annule'} />
          <span className="text-xs font-mono tabular-nums text-slate-500">{plan.currency}</span>
        </div>
      }
    >
      <form onSubmit={soumettre} className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Tarif mensuel ({plan.currency})
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              disabled={plan.isFree}
              value={monthlyUnits}
              onChange={(e) => setMonthlyUnits(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums disabled:opacity-50"
            />
            <span className="mt-1 block text-[11px] text-slate-400 font-mono tabular-nums">
              {formaterMontantAbonnement(
                Math.max(0, Math.round((parseFloat(monthlyUnits) || 0) * 100)),
                plan.currency
              )}
            </span>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Tarif annuel ({plan.currency})
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              disabled={plan.isFree}
              value={annualUnits}
              onChange={(e) => setAnnualUnits(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums disabled:opacity-50"
            />
            <span className="mt-1 block text-[11px] text-slate-400 font-mono tabular-nums">
              {formaterMontantAbonnement(
                Math.max(0, Math.round((parseFloat(annualUnits) || 0) * 100)),
                plan.currency
              )}
            </span>
          </div>
          <div>
            <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Durée d'essai (jours)
            </label>
            <input
              type="number"
              min={0}
              max={365}
              value={trialDays}
              onChange={(e) => setTrialDays(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={allowsMonthly}
              onChange={(e) => setAllowsMonthly(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>Facturation mensuelle</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={allowsAnnual}
              onChange={(e) => setAllowsAnnual(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>Facturation annuelle</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={trialEligible}
              onChange={(e) => setTrialEligible(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>Essai gratuit éligible</span>
          </label>
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>Forfait visible au catalogue</span>
          </label>
        </div>

        <div className="flex justify-end">
          <BoutonPrincipal type="submit" disabled={enCours}>
            {enCours ? 'Enregistrement…' : 'Enregistrer le forfait'}
          </BoutonPrincipal>
        </div>
      </form>
    </Carte>
  );
}

export function PageAdminPlateforme() {
  const {
    isSuperuser,
    currentUserId,
    attachedCompaniesCount,
    platformAdminOverview,
    platformAdminLoading,
    obtenirConfigPlateforme,
    chargerApercuPlateformeAdmin,
    majAbonnementEntreprisePlateforme,
    majUtilisateurPlateforme,
    mettreAJourTarifPlanAction,
    mettreAJourConfigPlateforme,
    reinitialiserConfigPlateforme,
    definirModaleNouvelleEntrepriseOuverte,
    definirRoute,
    afficherNotification,
  } = utiliserMagasinApplication();

  const plateforme = platformAdminOverview?.platform || obtenirConfigPlateforme();

  const [onglet, setOnglet] = useState<'entreprises' | 'forfaits' | 'utilisateurs' | 'plateforme'>('entreprises');
  const [rechercheEntreprise, setRechercheEntreprise] = useState('');
  const [filtreStatutSub, setFiltreStatutSub] = useState<string>('tous');
  const [rechercheUtilisateur, setRechercheUtilisateur] = useState('');
  const [filtreTypeUtilisateur, setFiltreTypeUtilisateur] = useState<'tous' | 'superusers' | 'staff' | 'actifs' | 'inactifs'>('tous');

  // Modale gestion abonnement entreprise
  const [entrepriseEditee, setEntrepriseEditee] = useState<EntrepriseResumePlateforme | null>(null);
  const [planCodeModal, setPlanCodeModal] = useState('pro');
  const [statutModal, setStatutModal] = useState('essai');
  const [extensionJoursModal, setExtensionJoursModal] = useState('');
  const [raisonModal, setRaisonModal] = useState('');
  const [savingEntreprise, setSavingEntreprise] = useState(false);

  // Formulaire identité plateforme
  const inputLogoRef = useRef<HTMLInputElement | null>(null);
  const [platformName, setPlatformName] = useState(plateforme.platformName);
  const [tagline, setTagline] = useState(plateforme.tagline);
  const [description, setDescription] = useState(plateforme.description);
  const [accentColor, setAccentColor] = useState(plateforme.accentColor);
  const [supportEmail, setSupportEmail] = useState(plateforme.supportEmail);
  const [supportPhone, setSupportPhone] = useState(plateforme.supportPhone);
  const [cityCountry, setCityCountry] = useState(plateforme.cityCountry);
  const [defaultCurrency, setDefaultCurrency] = useState<CodeDevise>(plateforme.defaultCurrency);
  const [copyrightText, setCopyrightText] = useState(plateforme.copyrightText);
  const [legalNotice, setLegalNotice] = useState(plateforme.legalNotice);
  const [maintenanceNotice, setMaintenanceNotice] = useState(plateforme.maintenanceNotice || '');
  const [allowPublicSignup, setAllowPublicSignup] = useState(plateforme.allowPublicSignup);
  const [traitementLogo, setTraitementLogo] = useState(false);
  const [userMutationId, setUserMutationId] = useState<string | null>(null);

  useEffect(() => {
    if (isSuperuser && !platformAdminOverview && !platformAdminLoading) {
      void chargerApercuPlateformeAdmin();
    }
  }, [isSuperuser, platformAdminOverview, platformAdminLoading, chargerApercuPlateformeAdmin]);

  useEffect(() => {
    setPlatformName(plateforme.platformName);
    setTagline(plateforme.tagline);
    setDescription(plateforme.description);
    setAccentColor(plateforme.accentColor);
    setSupportEmail(plateforme.supportEmail);
    setSupportPhone(plateforme.supportPhone);
    setCityCountry(plateforme.cityCountry);
    setDefaultCurrency(plateforme.defaultCurrency);
    setCopyrightText(plateforme.copyrightText);
    setLegalNotice(plateforme.legalNotice);
    setMaintenanceNotice(plateforme.maintenanceNotice || '');
    setAllowPublicSignup(plateforme.allowPublicSignup);
  }, [plateforme]);

  const entreprisesFiltrees = useMemo(() => {
    const liste = platformAdminOverview?.companies || [];
    const q = rechercheEntreprise.trim().toLowerCase();
    return liste.filter((comp) => {
      const statut = comp.subscription?.status || 'gratuit';
      if (filtreStatutSub !== 'tous' && statut !== filtreStatutSub) return false;
      if (!q) return true;
      return (
        comp.name.toLowerCase().includes(q) ||
        comp.city.toLowerCase().includes(q) ||
        comp.country.toLowerCase().includes(q) ||
        comp.nif.toLowerCase().includes(q)
      );
    });
  }, [platformAdminOverview?.companies, rechercheEntreprise, filtreStatutSub]);

  const utilisateursFiltres = useMemo(() => {
    const liste = platformAdminOverview?.users || [];
    const q = rechercheUtilisateur.trim().toLowerCase();
    return liste.filter((u) => {
      if (filtreTypeUtilisateur === 'superusers' && !u.isSuperuser) return false;
      if (filtreTypeUtilisateur === 'staff' && !u.isStaff) return false;
      if (filtreTypeUtilisateur === 'actifs' && !u.isActive) return false;
      if (filtreTypeUtilisateur === 'inactifs' && u.isActive) return false;
      if (!q) return true;
      return (
        u.fullName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        (u.phoneE164 || '').toLowerCase().includes(q) ||
        u.rolesSummary.toLowerCase().includes(q)
      );
    });
  }, [platformAdminOverview?.users, rechercheUtilisateur, filtreTypeUtilisateur]);

  if (!isSuperuser) {
    return (
      <div className="max-w-xl mx-auto py-12">
        <Carte title="Accès réservé au superutilisateur plateforme">
          <div className="space-y-4 text-sm text-slate-600 dark:text-slate-300">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
              <p>
                Cette console générale est exclusivement réservée aux comptes créés avec{' '}
                <code className="font-mono text-xs bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                  createsuperuser
                </code>
                . Les administrateurs d'entreprise gèrent uniquement leurs propres dossiers.
              </p>
            </div>
            <div className="flex justify-end">
              <BoutonSecondaire onClick={() => definirRoute('tableau-de-bord')}>
                Retour au tableau de bord
              </BoutonSecondaire>
            </div>
          </div>
        </Carte>
      </div>
    );
  }

  const ouvrirModaleEntreprise = (comp: EntrepriseResumePlateforme) => {
    setEntrepriseEditee(comp);
    setPlanCodeModal(comp.subscription?.planCode || 'pro');
    setStatutModal(comp.subscription?.status || 'essai');
    setExtensionJoursModal('');
    setRaisonModal('');
  };

  const sauvegarderAbonnementEntreprise = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entrepriseEditee) return;
    setSavingEntreprise(true);
    const payload: {
      planCode?: string;
      status?: string;
      extendTrialDays?: number;
      reason?: string;
    } = {
      planCode: planCodeModal,
      status: statutModal,
      reason: raisonModal.trim() || undefined,
    };
    const jours = parseInt(extensionJoursModal, 10);
    if (!Number.isNaN(jours) && jours > 0) {
      payload.extendTrialDays = jours;
    }
    const res = await majAbonnementEntreprisePlateforme(entrepriseEditee.id, payload);
    setSavingEntreprise(false);
    if (res.ok) {
      setEntrepriseEditee(null);
    }
  };

  const basculerEtatUtilisateur = async (
    u: UtilisateurResumePlateforme,
    champ: 'isActive' | 'isStaff'
  ) => {
    setUserMutationId(u.id);
    await majUtilisateurPlateforme(u.id, {
      [champ]: champ === 'isActive' ? !u.isActive : !u.isStaff,
    });
    setUserMutationId(null);
  };

  const televerserLogo = async (fichier: File) => {
    setTraitementLogo(true);
    try {
      const logoDataUrl = await preparerLogoDataUrl(fichier);
      mettreAJourConfigPlateforme({ logoDataUrl });
    } catch (err) {
      afficherNotification({
        title: 'Logo refusé',
        description: err instanceof Error ? err.message : 'Erreur lors du traitement du logo.',
        variant: 'erreur',
      });
    } finally {
      setTraitementLogo(false);
      if (inputLogoRef.current) inputLogoRef.current.value = '';
    }
  };

  const sauvegarderPlateforme = (e: React.FormEvent) => {
    e.preventDefault();
    if (!platformName.trim()) {
      afficherNotification({
        title: 'Nom de plateforme requis',
        variant: 'erreur',
      });
      return;
    }
    mettreAJourConfigPlateforme({
      platformName: platformName.trim(),
      tagline: tagline.trim() || "Comptabilité & gestion d'entreprise",
      description: description.trim(),
      accentColor,
      supportEmail: supportEmail.trim() || 'contact@clairlivre.ht',
      supportPhone: supportPhone.trim(),
      cityCountry: cityCountry.trim(),
      defaultCurrency,
      copyrightText: copyrightText.trim() || `© 2026 ${platformName.trim()}. Tous droits réservés.`,
      legalNotice: legalNotice.trim(),
      maintenanceNotice: maintenanceNotice.trim() || undefined,
      allowPublicSignup,
    });
  };

  const kpis = platformAdminOverview?.kpis;
  const plans = platformAdminOverview?.plans || [];

  return (
    <div className="space-y-6">
      <EntetePage
        title="Administration générale de la plateforme"
        subtitle="Supervision transversale des entreprises, abonnements, forfaits officiels, comptes utilisateurs et configuration Django."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {attachedCompaniesCount > 0 ? (
              <BoutonPrincipal onClick={() => definirRoute('tableau-de-bord')}>
                <LayoutDashboard className="w-3.5 h-3.5" />
                Mon espace comptable
              </BoutonPrincipal>
            ) : (
              <BoutonPrincipal onClick={() => definirModaleNouvelleEntrepriseOuverte(true)}>
                <Plus className="w-3.5 h-3.5" />
                Créer mon entreprise
              </BoutonPrincipal>
            )}
            <BoutonSecondaire
              onClick={() => void chargerApercuPlateformeAdmin()}
              disabled={platformAdminLoading}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${platformAdminLoading ? 'animate-spin' : ''}`} />
              Actualiser
            </BoutonSecondaire>
          </div>
        }
      />

      {platformAdminLoading && !platformAdminOverview ? (
        <Carte>
          <div className="py-12 text-center text-sm text-slate-500">
            Chargement de la supervision générale…
          </div>
        </Carte>
      ) : !platformAdminOverview ? (
        <Carte title="Données de supervision indisponibles">
          <div className="flex items-center justify-between gap-4 text-sm text-slate-600 dark:text-slate-300">
            <span>Impossible de charger l'aperçu général de la plateforme pour le moment.</span>
            <BoutonPrincipal onClick={() => void chargerApercuPlateformeAdmin()}>
              Réessayer
            </BoutonPrincipal>
          </div>
        </Carte>
      ) : (
        <>
          {/* KPIs transversaux */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <CarteStatistique
              label="Entreprises inscrites"
              value={String(kpis?.totalCompanies ?? 0)}
              meta={`${kpis?.freeCount ?? 0} gratuit · ${kpis?.expiredCount ?? 0} expiré ou annulé`}
            />
            <CarteStatistique
              label="Essais 30 jours en cours"
              value={String(kpis?.trialsCount ?? 0)}
              tone={(kpis?.trialsCount ?? 0) > 0 ? 'warning' : 'neutral'}
              meta="Périodes d'évaluation actives"
            />
            <CarteStatistique
              label="Abonnements payants actifs"
              value={String(kpis?.activePaidCount ?? 0)}
              tone="positive"
              meta={`${kpis?.pendingPaymentsCount ?? 0} paiement(s) en attente`}
            />
            <CarteStatistique
              label="Utilisateurs globaux actifs"
              value={`${kpis?.activeUsers ?? 0} / ${kpis?.totalUsers ?? 0}`}
              meta="Comptes plateforme et membres"
            />
          </div>

          <OngletsSegmentes
            activeTab={onglet}
            onChange={(id) =>
              setOnglet(id as 'entreprises' | 'forfaits' | 'utilisateurs' | 'plateforme')
            }
            tabs={[
              {
                id: 'entreprises',
                label: 'Entreprises & abonnements',
                count: platformAdminOverview.companies.length,
              },
              {
                id: 'forfaits',
                label: 'Forfaits & tarifs',
                count: plans.length,
              },
              {
                id: 'utilisateurs',
                label: 'Utilisateurs globaux',
                count: platformAdminOverview.users.length,
              },
              {
                id: 'plateforme',
                label: 'Identité, logo & Django Admin',
              },
            ]}
          />

          {/* ONGLET 1 : ENTREPRISES & ABONNEMENTS */}
          {onglet === 'entreprises' && (
            <div className="space-y-4">
              <div className="flex items-start gap-2.5 px-3.5 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs text-slate-600 dark:text-slate-300">
                <Lock className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Isolation comptable active : cette vue expose uniquement les métadonnées d'inscription et de
                  facturation SaaS. Aucune écriture, facture ou transaction bancaire d'entreprise tierce n'est
                  exposée ici.
                </span>
              </div>

              <Carte>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={rechercheEntreprise}
                      onChange={(e) => setRechercheEntreprise(e.target.value)}
                      placeholder="Rechercher par nom, ville, pays ou NIF…"
                      className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <label htmlFor="filtre-statut-sub" className="text-xs text-slate-500 whitespace-nowrap">
                      Statut :
                    </label>
                    <select
                      id="filtre-statut-sub"
                      value={filtreStatutSub}
                      onChange={(e) => setFiltreStatutSub(e.target.value)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="tous">Tous les statuts</option>
                      <option value="essai">Essai gratuit</option>
                      <option value="actif">Actif payant</option>
                      <option value="gratuit">Gratuit</option>
                      <option value="en_attente_paiement">En attente paiement</option>
                      <option value="expire">Expiré</option>
                      <option value="annule">Annulé</option>
                    </select>
                  </div>
                </div>

                {entreprisesFiltrees.length === 0 ? (
                  <div className="py-10 text-center text-sm text-slate-500">
                    Aucune entreprise ne correspond à ces critères.
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          <th className="py-2.5 pr-4">Entreprise</th>
                          <th className="py-2.5 px-3 text-right">Membres</th>
                          <th className="py-2.5 px-3">Forfait</th>
                          <th className="py-2.5 px-3">Statut</th>
                          <th className="py-2.5 px-3">Échéance / Fin d'essai</th>
                          <th className="py-2.5 pl-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                        {entreprisesFiltrees.map((comp) => {
                          const sub = comp.subscription;
                          const echeance = sub?.trialEndAt || sub?.currentPeriodEnd;
                          return (
                            <tr
                              key={comp.id}
                              className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                            >
                              <td className="py-3 pr-4">
                                <div className="font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                                  <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                  <span>{comp.name}</span>
                                </div>
                                <div className="mt-0.5 text-[11px] text-slate-500">
                                  {LIBELLES_SECTEURS[comp.sector] || comp.sector} · {comp.city || '—'} ·{' '}
                                  {comp.primaryCurrency}
                                  {comp.nif ? ` · NIF ${comp.nif}` : ''}
                                </div>
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                {comp.membersCount}
                              </td>
                              <td className="py-3 px-3">
                                <span className="font-medium text-slate-800 dark:text-slate-200">
                                  {sub?.planNameSnapshot || '—'}
                                </span>
                                {sub?.billingCycle && sub.billingCycle !== 'aucun' && (
                                  <span className="block text-[11px] text-slate-400">
                                    Cycle {sub.billingCycle}
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-3">
                                <BadgeStatut status={sub?.status || 'gratuit'} />
                              </td>
                              <td className="py-3 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                                {formaterDateCourte(echeance)}
                              </td>
                              <td className="py-3 pl-3 text-right">
                                <BoutonSecondaire onClick={() => ouvrirModaleEntreprise(comp)}>
                                  <CreditCard className="w-3.5 h-3.5" />
                                  Gérer
                                </BoutonSecondaire>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </Carte>
            </div>
          )}

          {/* ONGLET 2 : FORFAITS & TARIFS */}
          {onglet === 'forfaits' && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
              {plans.map((plan) => (
                <EditeurPlanPlateforme
                  key={plan.code}
                  plan={plan}
                  onSave={mettreAJourTarifPlanAction}
                />
              ))}
            </div>
          )}

          {/* ONGLET 3 : UTILISATEURS GLOBAUX */}
          {onglet === 'utilisateurs' && (
            <Carte>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                <div className="relative flex-1 max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={rechercheUtilisateur}
                    onChange={(e) => setRechercheUtilisateur(e.target.value)}
                    placeholder="Rechercher nom, courriel, identifiant, téléphone…"
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <label htmlFor="filtre-type-usr" className="text-xs text-slate-500 whitespace-nowrap">
                    Filtre :
                  </label>
                  <select
                    id="filtre-type-usr"
                    value={filtreTypeUtilisateur}
                    onChange={(e) =>
                      setFiltreTypeUtilisateur(
                        e.target.value as 'tous' | 'superusers' | 'staff' | 'actifs' | 'inactifs'
                      )
                    }
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="tous">Tous les comptes</option>
                    <option value="superusers">Superutilisateurs</option>
                    <option value="staff">Accès staff Django</option>
                    <option value="actifs">Actifs</option>
                    <option value="inactifs">Désactivés</option>
                  </select>
                </div>
              </div>

              {utilisateursFiltres.length === 0 ? (
                <div className="py-10 text-center text-sm text-slate-500">
                  Aucun utilisateur trouvé pour ce filtre.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 pr-4">Utilisateur</th>
                        <th className="py-2.5 px-3">Téléphone</th>
                        <th className="py-2.5 px-3">Dossiers &amp; rôles</th>
                        <th className="py-2.5 px-3">Privilèges plateforme</th>
                        <th className="py-2.5 px-3">Statut</th>
                        <th className="py-2.5 pl-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                      {utilisateursFiltres.map((u) => {
                        const estSoi = u.id === currentUserId;
                        const busy = userMutationId === u.id;
                        return (
                          <tr
                            key={u.id}
                            className="hover:bg-slate-50/80 dark:hover:bg-slate-800/30 transition-colors"
                          >
                            <td className="py-3 pr-4">
                              <div className="font-semibold text-slate-900 dark:text-slate-100">
                                {u.fullName}
                                {estSoi && (
                                  <span className="ml-2 text-[11px] font-normal text-emerald-600 dark:text-emerald-400">
                                    (Vous)
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                {u.email}
                                {u.username ? ` · @${u.username}` : ''}
                              </div>
                            </td>
                            <td className="py-3 px-3 font-mono tabular-nums text-slate-600 dark:text-slate-300">
                              {u.phoneE164 ? (
                                <span>
                                  {u.phoneE164}
                                  <span className="block text-[10px] font-sans text-slate-400">
                                    {u.phoneVerified ? 'Vérifié SMS' : 'Non vérifié'}
                                  </span>
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                                {u.companiesCount} dossier(s)
                              </div>
                              <div className="text-[11px] text-slate-500">{u.rolesSummary}</div>
                            </td>
                            <td className="py-3 px-3 text-slate-600 dark:text-slate-300">
                              {u.isSuperuser
                                ? 'Superutilisateur plateforme'
                                : u.isStaff
                                  ? 'Staff Django'
                                  : 'Utilisateur standard'}
                            </td>
                            <td className="py-3 px-3">
                              <BadgeStatut status={u.isActive ? 'actif' : 'annule'} />
                            </td>
                            <td className="py-3 pl-3 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <BoutonSecondaire
                                  disabled={estSoi || busy}
                                  onClick={() => void basculerEtatUtilisateur(u, 'isActive')}
                                >
                                  {u.isActive ? (
                                    <>
                                      <UserX className="w-3.5 h-3.5" /> Désactiver
                                    </>
                                  ) : (
                                    <>
                                      <UserCheck className="w-3.5 h-3.5" /> Activer
                                    </>
                                  )}
                                </BoutonSecondaire>
                                <BoutonSecondaire
                                  disabled={estSoi || busy}
                                  onClick={() => void basculerEtatUtilisateur(u, 'isStaff')}
                                >
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  {u.isStaff ? 'Retirer staff' : 'Donner staff'}
                                </BoutonSecondaire>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </Carte>
          )}

          {/* ONGLET 4 : IDENTITÉ, LOGO & DJANGO ADMIN */}
          {onglet === 'plateforme' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-4 space-y-6">
                <Carte
                  title="Logo de la plateforme"
                  subtitle="Synchronisé avec le site, le footer public et l'en-tête Django /admin/"
                >
                  <div className="space-y-4">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="p-4 rounded-lg border border-slate-200 bg-white flex flex-col items-center justify-center min-h-[104px]">
                        {plateforme.logoDataUrl ? (
                          <img
                            src={plateforme.logoDataUrl}
                            alt={plateforme.platformName}
                            referrerPolicy="no-referrer"
                            className="max-h-14 max-w-full object-contain"
                          />
                        ) : (
                          <span className="text-xs font-display font-bold text-slate-900">
                            {platformName || 'ClairLivre'}
                          </span>
                        )}
                        <span className="mt-2 text-[10px] text-slate-400">Fond clair</span>
                      </div>
                      <div className="p-4 rounded-lg border border-slate-800 bg-slate-950 flex flex-col items-center justify-center min-h-[104px]">
                        {plateforme.logoDataUrl ? (
                          <img
                            src={plateforme.logoDataUrl}
                            alt={plateforme.platformName}
                            referrerPolicy="no-referrer"
                            className="max-h-14 max-w-full object-contain"
                          />
                        ) : (
                          <span className="text-xs font-display font-bold text-slate-100">
                            {platformName || 'ClairLivre'}
                          </span>
                        )}
                        <span className="mt-2 text-[10px] text-slate-500">Fond sombre</span>
                      </div>
                    </div>

                    <input
                      ref={inputLogoRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/svg+xml"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void televerserLogo(f);
                      }}
                    />

                    <div className="flex flex-wrap items-center gap-2">
                      <BoutonPrincipal
                        onClick={() => inputLogoRef.current?.click()}
                        disabled={traitementLogo}
                      >
                        <Upload className="w-3.5 h-3.5" />
                        {traitementLogo
                          ? 'Traitement…'
                          : plateforme.logoDataUrl
                            ? 'Remplacer le logo'
                            : 'Importer un logo'}
                      </BoutonPrincipal>
                      {plateforme.logoDataUrl && (
                        <BoutonSecondaire
                          onClick={() => mettreAJourConfigPlateforme({ logoDataUrl: undefined })}
                        >
                          <Trash2 className="w-3.5 h-3.5" /> Supprimer
                        </BoutonSecondaire>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      PNG, SVG, JPG ou WebP
                      {plateforme.logoDataUrl
                        ? ` · ${estimerTailleDataUrlKo(plateforme.logoDataUrl)} Ko`
                        : ''}
                    </p>

                    <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                        <Palette className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Couleur d'accentuation</span>
                      </div>
                      <div className="grid grid-cols-3 gap-2">
                        {COULEURS_MARQUE.map((c) => {
                          const active = accentColor === c.hex;
                          return (
                            <button
                              key={c.hex}
                              type="button"
                              onClick={() => setAccentColor(c.hex)}
                              className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                                active
                                  ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 text-slate-900 dark:text-slate-100'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                              }`}
                            >
                              <span
                                className={`w-3.5 h-3.5 rounded-sm shrink-0 ${c.pastille} flex items-center justify-center`}
                              >
                                {active && <Check className="w-2.5 h-2.5 text-white" />}
                              </span>
                              <span className="truncate">{c.nom}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </Carte>

                <Carte
                  title="Administration Django (/admin/)"
                  subtitle="Accès direct aux modèles techniques MySQL/Django"
                >
                  <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    <p>
                      Les comptes staff et superutilisateurs créés via{' '}
                      <code className="font-mono bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded">
                        createsuperuser
                      </code>{' '}
                      ouvrent automatiquement une session Django synchronisée sur le même domaine afin d'éviter une
                      double authentification sur{' '}
                      <code className="font-mono bg-slate-100 dark:bg-slate-800 px-1 py-0.5 rounded">
                        /admin/
                      </code>
                      .
                    </p>
                    <a
                      href="/admin/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 font-semibold whitespace-nowrap"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      Ouvrir l'interface /admin/
                    </a>
                  </div>
                </Carte>
              </div>

              <Carte
                className="lg:col-span-8"
                title="Configuration générale de la plateforme"
                subtitle="Paramètres publics, support, inscriptions et bannière de maintenance"
              >
                <form onSubmit={sauvegarderPlateforme} className="space-y-4 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="adm-cfg-nom" className="block font-semibold mb-1">
                        Nom de la plateforme *
                      </label>
                      <input
                        id="adm-cfg-nom"
                        required
                        value={platformName}
                        onChange={(e) => setPlatformName(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-cfg-slogan" className="block font-semibold mb-1">
                        Slogan / Sous-titre
                      </label>
                      <input
                        id="adm-cfg-slogan"
                        value={tagline}
                        onChange={(e) => setTagline(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="adm-cfg-desc" className="block font-semibold mb-1">
                      Description publique
                    </label>
                    <textarea
                      id="adm-cfg-desc"
                      rows={2}
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label htmlFor="adm-cfg-email" className="block font-semibold mb-1">
                        Courriel support
                      </label>
                      <input
                        id="adm-cfg-email"
                        type="email"
                        value={supportEmail}
                        onChange={(e) => setSupportEmail(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-cfg-tel" className="block font-semibold mb-1">
                        Téléphone
                      </label>
                      <input
                        id="adm-cfg-tel"
                        value={supportPhone}
                        onChange={(e) => setSupportPhone(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-cfg-ville" className="block font-semibold mb-1">
                        Ville &amp; pays
                      </label>
                      <input
                        id="adm-cfg-ville"
                        value={cityCountry}
                        onChange={(e) => setCityCountry(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-cfg-devise" className="block font-semibold mb-1">
                        Devise par défaut
                      </label>
                      <select
                        id="adm-cfg-devise"
                        value={defaultCurrency}
                        onChange={(e) => setDefaultCurrency(e.target.value as CodeDevise)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option value="HTG">HTG</option>
                        <option value="USD">USD</option>
                        <option value="EUR">EUR</option>
                        <option value="CAD">CAD</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="adm-cfg-copy" className="block font-semibold mb-1">
                        Copyright
                      </label>
                      <input
                        id="adm-cfg-copy"
                        value={copyrightText}
                        onChange={(e) => setCopyrightText(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                    <div>
                      <label htmlFor="adm-cfg-legal" className="block font-semibold mb-1">
                        Mention de conformité
                      </label>
                      <input
                        id="adm-cfg-legal"
                        value={legalNotice}
                        onChange={(e) => setLegalNotice(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="adm-cfg-annonce" className="block font-semibold mb-1">
                      Bannière d'information publique (optionnelle)
                    </label>
                    <input
                      id="adm-cfg-annonce"
                      value={maintenanceNotice}
                      onChange={(e) => setMaintenanceNotice(e.target.value)}
                      placeholder="Ex : Maintenance planifiée dimanche de 23h à 01h."
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>

                  <label className="flex items-center gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowPublicSignup}
                      onChange={(e) => setAllowPublicSignup(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>
                      <strong className="text-slate-800 dark:text-slate-200">
                        Autoriser l'inscription publique « Créer un compte »
                      </strong>
                      <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                        Si décoché, seuls les comptes existants et les invitations restent utilisables.
                      </span>
                    </span>
                  </label>

                  <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                    <BoutonSecondaire onClick={reinitialiserConfigPlateforme}>
                      <RotateCcw className="w-3.5 h-3.5" /> Rétablir par défaut
                    </BoutonSecondaire>
                    <BoutonPrincipal type="submit">
                      <Settings className="w-3.5 h-3.5" /> Enregistrer la plateforme
                    </BoutonPrincipal>
                  </div>
                </form>
              </Carte>
            </div>
          )}
        </>
      )}

      {/* Modale de gestion manuelle de l'abonnement d'une entreprise */}
      <Modale
        open={Boolean(entrepriseEditee)}
        onClose={() => setEntrepriseEditee(null)}
        title={entrepriseEditee ? `Abonnement · ${entrepriseEditee.name}` : 'Abonnement'}
        subtitle="Ajustement administratif du forfait, du statut ou prolongation de la période d'essai."
        maxWidthClass="max-w-lg"
      >
        {entrepriseEditee && (
          <form onSubmit={sauvegarderAbonnementEntreprise} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Forfait</label>
                <select
                  value={planCodeModal}
                  onChange={(e) => setPlanCodeModal(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {plans.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.name} ({p.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Statut</label>
                <select
                  value={statutModal}
                  onChange={(e) => setStatutModal(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="essai">Essai gratuit</option>
                  <option value="actif">Actif payant</option>
                  <option value="gratuit">Gratuit</option>
                  <option value="expire">Expiré</option>
                  <option value="annule">Annulé</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">
                Prolonger l'essai (nombre de jours supplémentaires, optionnel)
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={1}
                  max={365}
                  value={extensionJoursModal}
                  onChange={(e) => setExtensionJoursModal(e.target.value)}
                  placeholder="Ex : 14"
                  className="flex-1 px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-mono tabular-nums"
                />
                <BoutonSecondaire
                  onClick={() => {
                    setStatutModal('essai');
                    setExtensionJoursModal('14');
                  }}
                >
                  +14 j
                </BoutonSecondaire>
                <BoutonSecondaire
                  onClick={() => {
                    setStatutModal('essai');
                    setExtensionJoursModal('30');
                  }}
                >
                  +30 j
                </BoutonSecondaire>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1">Motif administratif (journalisé)</label>
              <input
                type="text"
                value={raisonModal}
                onChange={(e) => setRaisonModal(e.target.value)}
                placeholder="Ex : Geste commercial suite à démonstration"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <BoutonSecondaire onClick={() => setEntrepriseEditee(null)}>Annuler</BoutonSecondaire>
              <BoutonPrincipal type="submit" disabled={savingEntreprise}>
                {savingEntreprise ? 'Enregistrement…' : 'Appliquer'}
              </BoutonPrincipal>
            </div>
          </form>
        )}
      </Modale>
    </div>
  );
}
