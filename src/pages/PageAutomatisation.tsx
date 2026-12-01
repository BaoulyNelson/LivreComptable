// ============================================================================
// MODULE PARITÉ AVANCÉE — AUTOMATISATION, RÉCURRENCE, ÉTALEMENT,
// CHAMPS PERSONNALISÉS & STRUCTURE (SUCCURSALES / CLASSES)
// ============================================================================

import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CalendarClock,
  Layers,
  Pause,
  Play,
  Plus,
  Sparkles,
  Tag,
  Zap,
} from 'lucide-react';
import {
  BadgeStatut,
  BoutonPrincipal,
  BoutonSecondaire,
  Carte,
  CarteStatistique,
  EntetePage,
  OngletsSegmentes,
  TableauDonnees,
} from '../composants/interface/ComposantsCommuns';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import {
  construireCalendrierEtalement,
  evaluerReglesAutomatisation,
} from '../moteur/moteurAvance';
import { identifiantSuivantMoteur } from '../moteur/moteurComptable';
import type {
  CalendrierEtalement,
  CentreCout,
  DefinitionChampPersonnalise,
  Etablissement,
  RegleAutomatisation,
} from '../types/comptabilite';
import { formaterDateFr, formaterMontant, versCentimes } from '../utilitaires/monnaie';

export function PageAutomatisation() {
  const {
    obtenirEntrepriseActive,
    activeSubTab,
    definirSousOnglet,
    definirRoute,
    definirModaleRapide,
    basculerStatutModeleRecurrent,
    executerModeleRecurrentMaintenant,
    executerTousModelesRecurrentsEchus,
    enregistrerRegleAutomatisation,
    basculerRegleAutomatisation,
    creerCalendrierEtalement,
    comptabiliserTrancheEtalement,
    enregistrerChampPersonnalise,
    enregistrerSuccursale,
    enregistrerCentreCout,
  } = utiliserMagasinApplication();

  const company = obtenirEntrepriseActive();
  const tab = activeSubTab || 'workflows';

  // Formulaire nouvelle règle Workflow
  const [wfName, setWfName] = useState('');
  const [wfTrigger, setWfTrigger] = useState<RegleAutomatisation['trigger']>('facture_retard_jours');
  const [wfThreshold, setWfThreshold] = useState('15');
  const [wfActionLabel, setWfActionLabel] = useState('Notifier responsable recouvrement');

  // Formulaire nouvel échéancier PCA / CCA
  const [defKind, setDefKind] = useState<CalendrierEtalement['kind']>('produit_constate_avance');
  const [defLabel, setDefLabel] = useState('');
  const [defAmount, setDefAmount] = useState('120000');
  const [defMonths, setDefMonths] = useState('6');
  const [defStart, setDefStart] = useState('2026-11-01');
  const [expandedSchedId, setExpandedSchedId] = useState<string | null>(
    company.deferredSchedules?.[0]?.id || null
  );

  // Formulaire champ personnalisé
  const [cfLabel, setCfLabel] = useState('');
  const [cfScope, setCfScope] = useState<DefinitionChampPersonnalise['entityScope']>('facture');
  const [cfType, setCfType] = useState<DefinitionChampPersonnalise['fieldType']>('texte');
  const [cfOptions, setCfOptions] = useState('');

  // Formulaires Succursale & Classe
  const [locCode, setLocCode] = useState('');
  const [locName, setLocName] = useState('');
  const [locCity] = useState('Port-au-Prince');
  const [ccCode, setCcCode] = useState('');
  const [ccName, setCcName] = useState('');
  const [ccType, setCcType] = useState<CentreCout['type']>('departement');

  const alerts = useMemo(() => evaluerReglesAutomatisation(company, '2026-11-22'), [company]);

  const recurringList = company.recurringTemplates || [];
  const activeRecurring = recurringList.filter((r) => r.status === 'actif');
  const dueRecurring = activeRecurring.filter((r) => r.nextRunDate <= '2026-11-22');

  const deferredList = company.deferredSchedules || [];
  const unpostedDeferredCents = deferredList.reduce(
    (sum, s) =>
      sum + s.installments.filter((i) => !i.posted).reduce((acc, i) => acc + i.amountCents, 0),
    0
  );

  const handleTriggerJump = (trigger: RegleAutomatisation['trigger']) => {
    if (trigger === 'echeance_recurrente') {
      executerTousModelesRecurrentsEchus('2026-11-22');
    } else if (trigger === 'facture_retard_jours') {
      definirRoute('ventes', 'factures');
    } else if (trigger === 'depense_seuil_approbation') {
      definirRoute('depenses', 'factures');
    } else if (trigger === 'stock_sous_seuil') {
      definirRoute('comptabilite', 'stocks');
    } else if (trigger === 'ecart_rapprochement') {
      definirRoute('banque', 'rapprochement');
    }
  };

  const handleAddWorkflow = (e: React.FormEvent) => {
    e.preventDefault();
    if (!wfName.trim()) return;
    enregistrerRegleAutomatisation({
      id: identifiantSuivantMoteur('wf'),
      name: wfName.trim(),
      trigger: wfTrigger,
      thresholdValue: parseInt(wfThreshold, 10) || 1,
      actionLabel: wfActionLabel.trim() || 'Alerte tableau de bord',
      notifyEmail: company.settings.email,
      isActive: true,
    });
    setWfName('');
  };

  const handleAddDeferred = (e: React.FormEvent) => {
    e.preventDefault();
    const totalCents = versCentimes(parseFloat(defAmount) || 0);
    if (!defLabel.trim() || totalCents <= 0) return;

    const pcaAcc = company.accounts.find((a) => a.code === '4870') || company.accounts[0];
    const ccaAcc = company.accounts.find((a) => a.code === '4860') || company.accounts[0];
    const revAcc = company.accounts.find((a) => a.code === '4120') || company.accounts[0];
    const expAcc = company.accounts.find((a) => a.code === '6170') || company.accounts[0];

    const sched = construireCalendrierEtalement({
      code: `${defKind === 'produit_constate_avance' ? 'PCA' : 'CCA'}-2026-${String(deferredList.length + 1).padStart(3, '0')}`,
      kind: defKind,
      label: defLabel.trim(),
      totalAmountCents: totalCents,
      startDate: defStart,
      monthsCount: parseInt(defMonths, 10) || 6,
      balanceAccountId: defKind === 'produit_constate_avance' ? pcaAcc.id : ccaAcc.id,
      recognitionAccountId: defKind === 'produit_constate_avance' ? revAcc.id : expAcc.id,
    });
    creerCalendrierEtalement(sched);
    setExpandedSchedId(sched.id);
    setDefLabel('');
  };

  const handleAddCustomField = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cfLabel.trim()) return;
    const key = cfLabel
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_');
    enregistrerChampPersonnalise({
      id: identifiantSuivantMoteur('cf'),
      key,
      label: cfLabel.trim(),
      entityScope: cfScope,
      fieldType: cfType,
      options:
        cfType === 'liste'
          ? cfOptions
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean)
          : undefined,
      required: false,
      isActive: true,
    });
    setCfLabel('');
    setCfOptions('');
  };

  const handleAddLocation = (e: React.FormEvent) => {
    e.preventDefault();
    if (!locCode.trim() || !locName.trim()) return;
    const loc: Etablissement = {
      id: identifiantSuivantMoteur('loc'),
      code: locCode.trim().toUpperCase(),
      name: locName.trim(),
      city: locCity.trim() || 'Port-au-Prince',
      isActive: true,
    };
    enregistrerSuccursale(loc);
    setLocCode('');
    setLocName('');
  };

  const handleAddCostCenter = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ccCode.trim() || !ccName.trim()) return;
    enregistrerCentreCout({
      id: identifiantSuivantMoteur('cc'),
      code: ccCode.trim().toUpperCase(),
      name: ccName.trim(),
      type: ccType,
      isActive: true,
    });
    setCcCode('');
    setCcName('');
  };

  const triggerLabels: Record<RegleAutomatisation['trigger'], string> = {
    facture_retard_jours: 'Facture en retard ≥ N jours',
    depense_seuil_approbation: 'Dépense à approuver ≥ N cts',
    stock_sous_seuil: 'Stock sous seuil d’alerte',
    echeance_recurrente: 'Modèle récurrent à échéance',
    ecart_rapprochement: 'Rapprochement bancaire ouvert',
  };

  return (
    <div className="space-y-6">
      <EntetePage
        title="Automatisation, récurrence & outils avancés"
        subtitle="Workflows Si/Alors, modèles récurrents, étalements comptables (PCA/CCA), champs personnalisés et multi-sites"
        actions={
          <>
            <BoutonSecondaire onClick={() => definirModaleRapide('batch_entry')}>
              <Layers className="w-4 h-4" /> Saisie par lots
            </BoutonSecondaire>
            <BoutonPrincipal onClick={() => definirModaleRapide('recurring_tpl')}>
              <Plus className="w-4 h-4" /> Modèle récurrent
            </BoutonPrincipal>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <CarteStatistique
          label="Alertes workflows actives"
          value={String(alerts.length)}
          tone={alerts.length > 0 ? 'warning' : 'positive'}
          meta={`${alerts.reduce((s, a) => s + a.matchedCount, 0)} élément(s) détecté(s)`}
        />
        <CarteStatistique
          label="Modèles récurrents actifs"
          value={String(activeRecurring.length)}
          meta={`${dueRecurring.length} échéance(s) prête(s) à générer`}
        />
        <CarteStatistique
          label="Reste à étaler (PCA / CCA)"
          value={formaterMontant(unpostedDeferredCents, 'HTG')}
          meta={`${deferredList.filter((d) => d.status === 'en_cours').length} échéancier(s) en cours`}
        />
        <CarteStatistique
          label="Structure & champs actifs"
          value={`${(company.locations || []).length} succursales`}
          meta={`${company.costCenters.length} classes · ${(company.customFieldDefs || []).length} champs`}
        />
      </div>

      <OngletsSegmentes
        activeTab={tab}
        onChange={(id) => definirSousOnglet(id)}
        tabs={[
          { id: 'workflows', label: 'Workflows Si / Alors', count: alerts.length },
          { id: 'recurrence', label: 'Transactions récurrentes', count: recurringList.length },
          { id: 'etalement', label: 'Étalement PCA / CCA', count: deferredList.length },
          { id: 'champs', label: 'Champs personnalisés', count: (company.customFieldDefs || []).length },
          { id: 'structure', label: 'Succursales & classes', count: (company.locations || []).length + company.costCenters.length },
        ]}
      />

      {/* ONGLET 1 : WORKFLOWS SI / ALORS */}
      {tab === 'workflows' && (
        <div className="space-y-4">
          <Carte
            title="Détections en direct sur les écritures & documents"
            subtitle="Évaluation instantanée des règles actives au 22/11/2026"
          >
            {alerts.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">
                Aucune règle déclenchée pour le moment : tous vos indicateurs sont conformes.
              </div>
            ) : (
              <div className="divide-y divide-slate-200 dark:divide-slate-800">
                {alerts.map((al) => (
                  <div key={al.ruleId} className="py-3 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                        <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                        <span>{al.ruleName}</span>
                        <span className="font-mono text-amber-700 dark:text-amber-400">
                          · {al.matchedCount} élément(s)
                        </span>
                      </div>
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {al.actionLabel} —{' '}
                        {al.items
                          .slice(0, 3)
                          .map((i) => `${i.label} (${i.detail})`)
                          .join(' · ')}
                      </div>
                    </div>
                    <BoutonSecondaire onClick={() => handleTriggerJump(al.trigger)}>
                      {al.trigger === 'echeance_recurrente' ? 'Exécuter maintenant' : 'Traiter'}
                      <ArrowRight className="w-3.5 h-3.5" />
                    </BoutonSecondaire>
                  </div>
                ))}
              </div>
            )}
          </Carte>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <Carte className="lg:col-span-4" title="Nouvelle règle Si / Alors">
              <form onSubmit={handleAddWorkflow} className="space-y-3 text-xs">
                <div>
                  <label className="block font-semibold mb-1">Nom de la règle *</label>
                  <input
                    required
                    value={wfName}
                    onChange={(e) => setWfName(e.target.value)}
                    placeholder="Ex : Relance facture > 30 j"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Condition (Si…)</label>
                  <select
                    value={wfTrigger}
                    onChange={(e) => setWfTrigger(e.target.value as RegleAutomatisation['trigger'])}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    {Object.entries(triggerLabels).map(([k, lbl]) => (
                      <option key={k} value={k}>
                        {lbl}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Seuil numérique (jours ou centimes)</label>
                  <input
                    type="number"
                    value={wfThreshold}
                    onChange={(e) => setWfThreshold(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Action (Alors…)</label>
                  <input
                    value={wfActionLabel}
                    onChange={(e) => setWfActionLabel(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <BoutonPrincipal type="submit" className="w-full">
                  <Zap className="w-3.5 h-3.5" /> Activer la règle
                </BoutonPrincipal>
              </form>
            </Carte>

            <div className="lg:col-span-8">
              <TableauDonnees
                data={company.workflowRules || []}
                columns={[
                  {
                    key: 'name',
                    header: 'Règle',
                    render: (r) => (
                      <div>
                        <div className="text-xs font-semibold">{r.name}</div>
                        <div className="text-[11px] text-slate-400">{r.actionLabel}</div>
                      </div>
                    ),
                  },
                  {
                    key: 'trig',
                    header: 'Déclencheur',
                    render: (r) => (
                      <span className="text-xs text-slate-600 dark:text-slate-300">
                        {triggerLabels[r.trigger]} ({r.thresholdValue})
                      </span>
                    ),
                  },
                  {
                    key: 'st',
                    header: 'Statut',
                    render: (r) => <BadgeStatut status={r.isActive ? 'actif' : 'brouillon'} />,
                  },
                  {
                    key: 'act',
                    header: 'Contrôle',
                    align: 'right',
                    render: (r) => (
                      <BoutonSecondaire onClick={() => basculerRegleAutomatisation(r.id)}>
                        {r.isActive ? 'Suspendre' : 'Activer'}
                      </BoutonSecondaire>
                    ),
                  },
                ]}
              />
            </div>
          </div>
        </div>
      )}

      {/* ONGLET 2 : TRANSACTIONS RÉCURRENTES */}
      {tab === 'recurrence' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs text-slate-500">
              Générez vos factures d’abonnement, loyers et charges périodiques en comptabilité équilibrée.
            </div>
            <div className="flex items-center gap-2">
              <BoutonSecondaire onClick={() => executerTousModelesRecurrentsEchus('2026-11-22')}>
                <Sparkles className="w-3.5 h-3.5" /> Exécuter les échéances dues ({dueRecurring.length})
              </BoutonSecondaire>
              <BoutonPrincipal onClick={() => definirModaleRapide('recurring_tpl')}>
                <Plus className="w-3.5 h-3.5" /> Nouveau modèle
              </BoutonPrincipal>
            </div>
          </div>

          <TableauDonnees
            data={recurringList}
            searchPlaceholder="Rechercher un modèle ou tiers…"
            searchFilter={(r, q) =>
              r.name.toLowerCase().includes(q) || (r.contactName || '').toLowerCase().includes(q)
            }
            columns={[
              {
                key: 'name',
                header: 'Modèle & tiers',
                render: (r) => (
                  <div>
                    <div className="text-xs font-semibold">{r.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {r.docCategory.replace('_', ' ')} · {r.contactName || 'Écriture interne'}
                    </div>
                  </div>
                ),
              },
              {
                key: 'freq',
                header: 'Fréquence',
                render: (r) => <span className="text-xs capitalize">{r.frequency}</span>,
              },
              {
                key: 'next',
                header: 'Prochaine date',
                render: (r) => (
                  <span className={`font-mono text-xs ${r.nextRunDate <= '2026-11-22' && r.status === 'actif' ? 'text-amber-600 font-bold' : ''}`}>
                    {formaterDateFr(r.nextRunDate)}
                  </span>
                ),
              },
              {
                key: 'amt',
                header: 'Montant',
                align: 'right',
                render: (r) => {
                  const tot =
                    r.docCategory === 'ecriture'
                      ? (r.journalLines || []).reduce((s, l) => s + l.debitCents, 0)
                      : r.lines.reduce((s, l) => s + l.totalCents, 0);
                  return <span className="text-xs font-semibold">{formaterMontant(tot, r.currency)}</span>;
                },
              },
              {
                key: 'occ',
                header: 'Exéc.',
                align: 'right',
                render: (r) => <span className="font-mono text-xs">{r.occurrencesGenerated}</span>,
              },
              {
                key: 'st',
                header: 'Statut',
                render: (r) => <BadgeStatut status={r.status === 'en_pause' ? 'brouillon' : r.status} />,
              },
              {
                key: 'act',
                header: 'Actions',
                align: 'right',
                render: (r) => (
                  <div className="flex items-center justify-end gap-1.5">
                    <BoutonPrincipal onClick={() => executerModeleRecurrentMaintenant(r.id, '2026-11-22')}>
                      <Play className="w-3 h-3" /> Générer
                    </BoutonPrincipal>
                    <BoutonSecondaire onClick={() => basculerStatutModeleRecurrent(r.id)}>
                      <Pause className="w-3 h-3" /> {r.status === 'actif' ? 'Pause' : 'Activer'}
                    </BoutonSecondaire>
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* ONGLET 3 : ÉTALEMENT PCA / CCA */}
      {tab === 'etalement' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Carte className="lg:col-span-4" title="Nouvel échéancier d’étalement">
            <form onSubmit={handleAddDeferred} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Type d’étalement</label>
                <select
                  value={defKind}
                  onChange={(e) => setDefKind(e.target.value as CalendrierEtalement['kind'])}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  <option value="produit_constate_avance">Produit constaté d’avance (4870 → 41xx)</option>
                  <option value="charge_constatee_avance">Charge constatée d’avance (4860 → 61xx)</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Libellé du contrat / police *</label>
                <input
                  required
                  value={defLabel}
                  onChange={(e) => setDefLabel(e.target.value)}
                  placeholder="Ex : Contrat annuel maintenance"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Montant total (HTG)</label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={defAmount}
                    onChange={(e) => setDefAmount(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Durée (mois)</label>
                  <input
                    type="number"
                    min="2"
                    max="60"
                    value={defMonths}
                    onChange={(e) => setDefMonths(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1">Date 1re échéance</label>
                <input
                  type="date"
                  value={defStart}
                  onChange={(e) => setDefStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <BoutonPrincipal type="submit" className="w-full">
                <CalendarClock className="w-3.5 h-3.5" /> Créer l’échéancier
              </BoutonPrincipal>
            </form>
          </Carte>

          <div className="lg:col-span-8 space-y-3">
            {deferredList.length === 0 ? (
              <Carte>
                <div className="py-10 text-center text-xs text-slate-500">
                  Aucun échéancier d’étalement enregistré.
                </div>
              </Carte>
            ) : (
              deferredList.map((sched) => {
                const postedCount = sched.installments.filter((i) => i.posted).length;
                const isOpen = expandedSchedId === sched.id;
                return (
                  <Carte
                    key={sched.id}
                    title={`${sched.code} — ${sched.label}`}
                    subtitle={`${sched.kind === 'produit_constate_avance' ? 'PCA (4870)' : 'CCA (4860)'} · ${postedCount}/${sched.monthsCount} tranches comptabilisées · Total ${formaterMontant(sched.totalAmountCents, 'HTG')}`}
                    action={
                      <div className="flex items-center gap-2">
                        <BadgeStatut status={sched.status} />
                        <BoutonSecondaire
                          onClick={() => setExpandedSchedId(isOpen ? null : sched.id)}
                        >
                          {isOpen ? 'Masquer' : 'Échéances'}
                        </BoutonSecondaire>
                      </div>
                    }
                  >
                    {isOpen && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                              <th className="py-1.5 text-left">Tranche</th>
                              <th className="py-1.5 text-left">Date</th>
                              <th className="py-1.5 text-right">Montant</th>
                              <th className="py-1.5 text-right">Comptabilisation</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                            {sched.installments.map((inst) => (
                              <tr key={inst.index}>
                                <td className="py-2 font-mono">#{inst.index}/{sched.monthsCount}</td>
                                <td className="py-2 font-mono">{formaterDateFr(inst.dueDate)}</td>
                                <td className="py-2 text-right font-mono tabular-nums font-semibold">
                                  {formaterMontant(inst.amountCents, 'HTG')}
                                </td>
                                <td className="py-2 text-right">
                                  {inst.posted ? (
                                    <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                                      Comptabilisée
                                    </span>
                                  ) : (
                                    <BoutonPrincipal
                                      onClick={() => comptabiliserTrancheEtalement(sched.id, inst.index)}
                                    >
                                      Comptabiliser
                                    </BoutonPrincipal>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </Carte>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ONGLET 4 : CHAMPS PERSONNALISÉS */}
      {tab === 'champs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Carte className="lg:col-span-4" title="Ajouter un champ personnalisé">
            <form onSubmit={handleAddCustomField} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">Libellé du champ *</label>
                <input
                  required
                  value={cfLabel}
                  onChange={(e) => setCfLabel(e.target.value)}
                  placeholder="Ex : N° Bon de livraison"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block font-semibold mb-1">Portée</label>
                  <select
                    value={cfScope}
                    onChange={(e) => setCfScope(e.target.value as DefinitionChampPersonnalise['entityScope'])}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="facture">Factures / Ventes</option>
                    <option value="depense">Dépenses / Achats</option>
                    <option value="tiers">Tiers</option>
                    <option value="tous">Tous documents</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Type</label>
                  <select
                    value={cfType}
                    onChange={(e) => setCfType(e.target.value as DefinitionChampPersonnalise['fieldType'])}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="texte">Texte libre</option>
                    <option value="nombre">Nombre</option>
                    <option value="date">Date</option>
                    <option value="liste">Liste déroulante</option>
                  </select>
                </div>
              </div>
              {cfType === 'liste' && (
                <div>
                  <label className="block font-semibold mb-1">Choix (séparés par virgule)</label>
                  <input
                    value={cfOptions}
                    onChange={(e) => setCfOptions(e.target.value)}
                    placeholder="Ex : Urgent, Normal, VIP"
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              )}
              <BoutonPrincipal type="submit" className="w-full">
                <Tag className="w-3.5 h-3.5" /> Créer le champ
              </BoutonPrincipal>
            </form>
          </Carte>

          <div className="lg:col-span-8">
            <TableauDonnees
              data={company.customFieldDefs || []}
              columns={[
                { key: 'lbl', header: 'Libellé', render: (c) => <span className="text-xs font-semibold">{c.label}</span> },
                { key: 'key', header: 'Clé technique', render: (c) => <span className="font-mono text-xs text-slate-500">{c.key}</span> },
                { key: 'scope', header: 'Portée', render: (c) => <span className="text-xs capitalize">{c.entityScope}</span> },
                { key: 'type', header: 'Type', render: (c) => <span className="text-xs capitalize">{c.fieldType}</span> },
                { key: 'st', header: 'Statut', render: (c) => <BadgeStatut status={c.isActive ? 'actif' : 'brouillon'} /> },
              ]}
            />
          </div>
        </div>
      )}

      {/* ONGLET 5 : SUCCURSALES & CLASSES */}
      {tab === 'structure' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Carte title="Succursales / Établissements" subtitle="Ventilez vos ventes, achats et comptes de résultat par site">
            <form onSubmit={handleAddLocation} className="grid grid-cols-1 sm:grid-cols-4 gap-2 mb-4 text-xs">
              <input
                required
                value={locCode}
                onChange={(e) => setLocCode(e.target.value)}
                placeholder="Code (CAP)"
                className="px-2.5 py-1.5 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                required
                value={locName}
                onChange={(e) => setLocName(e.target.value)}
                placeholder="Nom succursale *"
                className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <BoutonPrincipal type="submit">
                <Building2 className="w-3.5 h-3.5" /> Ajouter
              </BoutonPrincipal>
            </form>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {(company.locations || []).map((l) => (
                <div key={l.id} className="py-2 flex items-center justify-between">
                  <div>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 mr-2">{l.code}</span>
                    <span className="font-semibold">{l.name}</span>
                    <span className="text-slate-400 ml-2">· {l.city}</span>
                  </div>
                  <BadgeStatut status={l.isActive ? 'actif' : 'brouillon'} />
                </div>
              ))}
            </div>
          </Carte>

          <Carte title="Classes & centres analytiques" subtitle="Suivi analytique transversal par département, boutique ou projet">
            <form onSubmit={handleAddCostCenter} className="grid grid-cols-1 sm:grid-cols-4 gap-2 mb-4 text-xs">
              <input
                required
                value={ccCode}
                onChange={(e) => setCcCode(e.target.value)}
                placeholder="Code (CC-04)"
                className="px-2.5 py-1.5 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                required
                value={ccName}
                onChange={(e) => setCcName(e.target.value)}
                placeholder="Libellé classe *"
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <select
                value={ccType}
                onChange={(e) => setCcType(e.target.value as CentreCout['type'])}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="departement">Département</option>
                <option value="boutique">Boutique</option>
                <option value="projet">Projet</option>
              </select>
              <BoutonPrincipal type="submit">Ajouter</BoutonPrincipal>
            </form>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {company.costCenters.map((c) => (
                <div key={c.id} className="py-2 flex items-center justify-between">
                  <div>
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 mr-2">{c.code}</span>
                    <span className="font-semibold">{c.name}</span>
                    <span className="text-slate-400 ml-2 capitalize">· {c.type}</span>
                  </div>
                  <BadgeStatut status={c.isActive ? 'actif' : 'brouillon'} />
                </div>
              ))}
            </div>
          </Carte>
        </div>
      )}
    </div>
  );
}
