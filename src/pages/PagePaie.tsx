// ============================================================================
// MODULE 3.7 — PAIE, EMPLOYÉS, NOTES DE FRAIS & PRESTATAIRES
// ============================================================================

import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  FileCheck2,
  Play,
  Plus,
  Printer,
  X,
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
  TableauDonnees,
} from '../composants/interface/ComposantsCommuns';
import {
  OngletNotesFrais,
  OngletPrestataires,
} from '../composants/paie/SectionNotesFraisEtPrestataires';
import {
  AVERTISSEMENT_FISCAL_GLOBAL,
  REGLES_FISCALES_HT,
  VERSION_REGLES_FISCALES_HT,
} from '../configuration/regles_fiscales_ht';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import { identifiantSuivantMoteur } from '../moteur/moteurComptable';
import { genererPdfBulletinPaie } from '../utilitaires/exportations';
import { formaterDateFr, formaterMontant, formaterNombreFr, versCentimes } from '../utilitaires/monnaie';

export function PagePaie() {
  const {
    obtenirEntrepriseActive,
    ajouterEmploye,
    executerPaieMensuelle,
    mettreAJourStatutConge,
  } = utiliserMagasinApplication();
  const company = obtenirEntrepriseActive();
  const [tab, setTab] = useState('cycles');
  const [newEmpOpen, setNewEmpOpen] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [roleTitle, setRoleTitle] = useState('');
  const [baseSalary, setBaseSalary] = useState('55000');

  const [runModalOpen, setRunModalOpen] = useState(false);
  const [periodLabel, setPeriodLabel] = useState('Décembre 2026');
  const [payDate, setPayDate] = useState('2026-12-22');
  const [payImmediate, setPayImmediate] = useState(true);
  const [showPayrollRules, setShowPayrollRules] = useState(false);

  const latestRun = company.payRuns[0];
  const paieCfg = REGLES_FISCALES_HT.paie;

  return (
    <div className="space-y-6">
      <EntetePage
        title="Paie, employés, notes de frais & prestataires"
        subtitle="Calcul brut/net, ONA 6 %, OFATMA 2 %, IRI progressif, notes de frais (4280) et suivi des prestataires"
        actions={
          <>
            <BoutonSecondaire onClick={() => setNewEmpOpen(true)}>
              <Plus className="w-4 h-4" /> Nouvel employé
            </BoutonSecondaire>
            <BoutonPrincipal onClick={() => setRunModalOpen(true)}>
              <Play className="w-4 h-4" /> Lancer un cycle de paie
            </BoutonPrincipal>
          </>
        }
      />

      <div
        role="alert"
        className="rounded-lg border border-amber-300 dark:border-amber-700/80 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-950 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
      >
        <div className="flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <div className="font-bold">
              Paramètres indicatifs : à valider avec votre comptable
            </div>
            <div className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5">
              {AVERTISSEMENT_FISCAL_GLOBAL} · Plafond ONA et majoration sectorielle OFATMA non déterminés par défaut (<span className="font-mono">null</span>), abattement IRI à <span className="font-mono">0</span>.
            </div>
          </div>
        </div>
        <BoutonSecondaire onClick={() => setShowPayrollRules((v) => !v)}>
          <FileCheck2 className="w-3.5 h-3.5" />
          {showPayrollRules ? 'Masquer barèmes' : 'Barèmes & sources'}
        </BoutonSecondaire>
      </div>

      {showPayrollRules && (
        <Carte
          title={`Barèmes sociaux & IRI utilisés (${VERSION_REGLES_FISCALES_HT})`}
          subtitle="Paramètres issus de regles_fiscales_ht.ts — chaque ligne porte la mention À VALIDER PAR UN COMPTABLE."
        >
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-1.5 text-left">Cotisation / Plafond</th>
                    <th className="py-1.5 text-right">Valeur</th>
                    <th className="py-1.5 text-left pl-2">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {[
                    paieCfg.onaSalariePourcent,
                    paieCfg.onaPatronalPourcent,
                    paieCfg.plafondCotisationOnaCents,
                    paieCfg.ofatmaPatronalIndicatifPourcent,
                    paieCfg.ofatmaRisqueProfessionnelSelonSecteurPourcent,
                    paieCfg.abattementForfaitaireAnnuelCents,
                  ].map((p) => (
                    <tr key={p.code}>
                      <td className="py-2 pr-2">
                        <div className="font-semibold">{p.libelle}</div>
                        <div className="text-[11px] text-slate-500">{p.sourceAVerifier} (Effet : {p.dateEffet})</div>
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums whitespace-nowrap">
                        {p.valeur === null ? 'null (non fixé)' : `${p.valeur} ${p.unite}`}
                      </td>
                      <td className="py-2 pl-2">
                        <span className="px-1.5 py-0.5 rounded border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[10px] font-semibold whitespace-nowrap">
                          {p.mention}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="overflow-x-auto">
              <div className="font-semibold mb-1.5">{paieCfg.baremeIriAnnuel.libelle}</div>
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-1.5 text-left">Tranche annuelle (HTG)</th>
                    <th className="py-1.5 text-right">Taux</th>
                    <th className="py-1.5 text-right">Validation</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {paieCfg.baremeIriAnnuel.tranches.map((tr, i) => (
                    <tr key={i}>
                      <td className="py-1.5 font-mono">
                        {formaterNombreFr(tr.minHtg, 0, 0)} →{' '}
                        {tr.maxHtg === null ? '∞' : formaterNombreFr(tr.maxHtg, 0, 0)} HTG
                      </td>
                      <td className="py-1.5 text-right font-mono tabular-nums font-semibold">{tr.tauxPourcent} %</td>
                      <td className="py-1.5 text-right text-[10px] text-amber-700 dark:text-amber-400 font-semibold">{tr.mention}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </Carte>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <CarteStatistique label="Effectif actif" value={`${company.employees.filter((e) => e.isActive).length} employés`} meta="Contrats CDI & CDD" />
        <CarteStatistique
          label="Masse salariale brute (dernier cycle)"
          value={formaterMontant(latestRun?.totalGrossCents || 0, 'HTG')}
          meta={latestRun?.periodLabel || '—'}
        />
        <CarteStatistique
          label="Net à payer"
          value={formaterMontant(latestRun?.totalNetCents || 0, 'HTG')}
          tone="positive"
        />
        <CarteStatistique
          label="Coût total employeur"
          value={formaterMontant(latestRun?.totalEmployerCostCents || 0, 'HTG')}
          meta="Inclut ONA 6 % & OFATMA 2 % (indicatifs)"
        />
      </div>

      <OngletsSegmentes
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'cycles', label: 'Cycles & bulletins de paie', count: company.payRuns.length },
          { id: 'employes', label: 'Fiches employés', count: company.employees.length },
          { id: 'conges', label: 'Congés & absences', count: company.leaveRequests.length },
          { id: 'notes_frais', label: 'Notes de frais', count: (company.expenseClaims || []).length },
          {
            id: 'prestataires',
            label: 'Prestataires',
            count: company.vendors.filter((v) => v.isContractor).length,
          },
        ]}
      />

      {tab === 'cycles' && (
        <div className="space-y-4">
          {company.payRuns.length === 0 ? (
            <Carte>
              <div className="py-10 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                  Aucun cycle de paie comptabilisé pour cette entreprise
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Ajoutez au moins un employé puis lancez un cycle pour générer automatiquement les bulletins PDF et l'écriture comptable.
                </p>
                <BoutonPrincipal onClick={() => setRunModalOpen(true)}>
                  <Play className="w-4 h-4" /> Lancer le premier cycle de paie
                </BoutonPrincipal>
              </div>
            </Carte>
          ) : (
            company.payRuns.map((pr) => (
              <Carte
                key={pr.id}
                title={`Paie — ${pr.periodLabel}`}
                subtitle={`Date de paie : ${formaterDateFr(pr.payDate)} · ${pr.payslips.length} bulletins · Coût employeur : ${formaterMontant(pr.totalEmployerCostCents, 'HTG')}`}
                action={<BadgeStatut status={pr.status} />}
              >
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                        <th className="py-2 text-left">Employé</th>
                        <th className="py-2 text-right">Brut</th>
                        <th className="py-2 text-right">ONA (6%)</th>
                        <th className="py-2 text-right">IRI</th>
                        <th className="py-2 text-right">Net à payer</th>
                        <th className="py-2 text-right">Bulletin PDF</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {pr.payslips.map((ps) => {
                        const emp = company.employees.find((e) => e.id === ps.employeeId);
                        return (
                          <tr key={ps.id}>
                            <td className="py-2 font-medium">{ps.employeeName}</td>
                            <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(ps.grossSalaryCents, 'HTG', false)}</td>
                            <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formaterMontant(ps.onaEmployeeCents, 'HTG', false)}</td>
                            <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formaterMontant(ps.iriTaxCents, 'HTG', false)}</td>
                            <td className="py-2 text-right font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">{formaterMontant(ps.netPayableCents, 'HTG')}</td>
                            <td className="py-2 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  genererPdfBulletinPaie({
                                    payslip: ps,
                                    company: company.settings,
                                    employeeRole: emp?.roleTitle || 'Employé',
                                    employeeCode: emp?.code || 'EMP',
                                  })
                                }
                                className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                              >
                                <Printer className="w-3.5 h-3.5" /> PDF
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </Carte>
            ))
          )}
        </div>
      )}

      {tab === 'employes' && (
        <TableauDonnees
          data={company.employees}
          columns={[
            { key: 'code', header: 'Matricule', render: (e) => <span className="font-mono text-xs">{e.code}</span> },
            {
              key: 'name',
              header: 'Nom & Poste',
              render: (e) => (
                <div>
                  <div className="text-xs font-semibold">{e.firstName} {e.lastName}</div>
                  <div className="text-[11px] text-slate-400">{e.roleTitle} · {e.department}</div>
                </div>
              ),
            },
            { key: 'contract', header: 'Contrat', render: (e) => <span className="text-xs">{e.contractType}</span> },
            { key: 'sal', header: 'Salaire de base', align: 'right', render: (e) => <span className="text-xs font-semibold">{formaterMontant(e.baseSalaryCents, 'HTG')}</span> },
            { key: 'lv', header: 'Solde congés', align: 'right', render: (e) => <span className="font-mono text-xs">{e.leaveBalanceDays} j</span> },
          ]}
        />
      )}

      {tab === 'conges' && (
        <TableauDonnees
          data={company.leaveRequests}
          columns={[
            {
              key: 'emp',
              header: 'Employé',
              render: (l) => {
                const emp = company.employees.find((e) => e.id === l.employeeId);
                return <span className="text-xs font-semibold">{emp ? `${emp.firstName} ${emp.lastName}` : '—'}</span>;
              },
            },
            { key: 'type', header: 'Type', render: (l) => <span className="text-xs capitalize">{l.type}</span> },
            { key: 'dates', header: 'Période', render: (l) => <span className="font-mono text-xs">{formaterDateFr(l.startDate)} → {formaterDateFr(l.endDate)} ({l.daysCount} j)</span> },
            { key: 'st', header: 'Statut', render: (l) => <BadgeStatut status={l.status} /> },
            {
              key: 'act',
              header: 'Décision',
              align: 'right',
              render: (l) =>
                l.status === 'en_attente' ? (
                  <div className="flex justify-end gap-1.5">
                    <button type="button" onClick={() => mettreAJourStatutConge(l.id, 'approuvé')} className="p-1 text-emerald-600 hover:bg-emerald-50 rounded cursor-pointer"><Check className="w-4 h-4" /></button>
                    <button type="button" onClick={() => mettreAJourStatutConge(l.id, 'refusé')} className="p-1 text-red-600 hover:bg-red-50 rounded cursor-pointer"><X className="w-4 h-4" /></button>
                  </div>
                ) : (
                  <span className="text-xs text-slate-400">Traitée</span>
                ),
            },
          ]}
        />
      )}

      {tab === 'notes_frais' && <OngletNotesFrais />}

      {tab === 'prestataires' && <OngletPrestataires />}

      <Modale open={newEmpOpen} onClose={() => setNewEmpOpen(false)} title="Nouvel employé" maxWidthClass="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!firstName || !lastName) return;
            ajouterEmploye({
              id: identifiantSuivantMoteur('emp'),
              code: `EMP-${String(company.employees.length + 1).padStart(2, '0')}`,
              firstName,
              lastName,
              roleTitle: roleTitle || 'Collaborateur',
              department: 'Opérations',
              email: `${firstName.toLowerCase()}@caraibedist.ht`,
              phone: '+509 3700-0000',
              hireDate: '2026-11-22',
              contractType: 'CDI',
              baseSalaryCents: versCentimes(parseFloat(baseSalary) || 0),
              transportAllowanceCents: versCentimes(6000),
              paymentMethod: 'virement',
              leaveBalanceDays: 15,
              isActive: true,
            });
            setFirstName('');
            setLastName('');
            setNewEmpOpen(false);
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1">Prénom *</label>
              <input required value={firstName} onChange={(e) => setFirstName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Nom *</label>
              <input required value={lastName} onChange={(e) => setLastName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
          </div>
          <div>
            <label className="block font-semibold mb-1">Poste</label>
            <input value={roleTitle} onChange={(e) => setRoleTitle(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Salaire de base mensuel (HTG)</label>
            <input type="number" value={baseSalary} onChange={(e) => setBaseSalary(e.target.value)} className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <BoutonSecondaire onClick={() => setNewEmpOpen(false)}>Annuler</BoutonSecondaire>
            <BoutonPrincipal type="submit">Créer l'employé</BoutonPrincipal>
          </div>
        </form>
      </Modale>

      <Modale open={runModalOpen} onClose={() => setRunModalOpen(false)} title="Calculer et comptabiliser un cycle de paie" maxWidthClass="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const res = executerPaieMensuelle(periodLabel, payDate, payImmediate, company.bankAccounts[0]?.id);
            if (res.ok) setRunModalOpen(false);
          }}
          className="space-y-3 text-xs"
        >
          <div>
            <label className="block font-semibold mb-1">Libellé de la période</label>
            <input required value={periodLabel} onChange={(e) => setPeriodLabel(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Date de comptabilisation</label>
            <input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={payImmediate} onChange={(e) => setPayImmediate(e.target.checked)} />
            <span>Décaisser immédiatement depuis Unibank HTG</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <BoutonSecondaire onClick={() => setRunModalOpen(false)}>Annuler</BoutonSecondaire>
            <BoutonPrincipal type="submit">Lancer la paie</BoutonPrincipal>
          </div>
        </form>
      </Modale>
    </div>
  );
}
