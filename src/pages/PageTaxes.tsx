// ============================================================================
// MODULE 3.5 BIS — TAXES (TCA, RETENUES, DÉCLARATIONS)
// ============================================================================

import React, { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileCheck2, Plus } from 'lucide-react';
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
  AVERTISSEMENT_FISCAL_GLOBAL,
  listerParametresFiscauxPourAudit,
  VERSION_REGLES_FISCALES_HT,
} from '../configuration/regles_fiscales_ht';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import {
  calculerSyntheseTaxes,
  identifiantSuivantMoteur,
} from '../moteur/moteurComptable';
import { formaterDateFr, formaterMontant } from '../utilitaires/monnaie';

export function PageTaxes() {
  const {
    obtenirEntrepriseActive,
    enregistrerTauxTaxe,
    creerDeclarationTaxe,
    payerDeclarationTaxe,
  } = utiliserMagasinApplication();
  const company = obtenirEntrepriseActive();

  const [tab, setTab] = useState('declarations');
  const [newTaxOpen, setNewTaxOpen] = useState(false);
  const [taxCode, setTaxCode] = useState('');
  const [taxName, setTaxName] = useState('');
  const [taxPercent, setTaxPercent] = useState('10');
  const [isWithholding, setIsWithholding] = useState(false);
  const [showAuditParams, setShowAuditParams] = useState(false);

  const fiscalParams = useMemo(() => listerParametresFiscauxPourAudit(), []);

  const novSummary = useMemo(
    () =>
      calculerSyntheseTaxes({
        salesDocuments: company.salesDocuments,
        purchaseDocuments: company.purchaseDocuments,
        startDate: '2026-11-01',
        endDate: '2026-11-22',
      }),
    [company.salesDocuments, company.purchaseDocuments]
  );

  return (
    <div className="space-y-6">
      <EntetePage
        title="Taxes, TCA & retenues à la source"
        subtitle="Moteur fiscal configurable : TCA 10 %, retenues DGI, acomptes, déclarations et règlements"
        actions={
          <>
            <BoutonSecondaire onClick={() => setNewTaxOpen(true)}>
              <Plus className="w-4 h-4" /> Nouveau taux de taxe
            </BoutonSecondaire>
            <BoutonPrincipal onClick={() => creerDeclarationTaxe('2026-11-01', '2026-11-30', 'Novembre 2026')}>
              Préparer déclaration Nov. 2026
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
              {AVERTISSEMENT_FISCAL_GLOBAL} · Référentiel versionné : <span className="font-mono font-semibold">{VERSION_REGLES_FISCALES_HT}</span>
            </div>
          </div>
        </div>
        <BoutonSecondaire onClick={() => setShowAuditParams((v) => !v)}>
          <FileCheck2 className="w-3.5 h-3.5" />
          {showAuditParams ? 'Masquer le référentiel' : 'Sources & paramètres'}
        </BoutonSecondaire>
      </div>

      {showAuditParams && (
        <Carte
          title={`Référentiel fiscal transparent (${VERSION_REGLES_FISCALES_HT})`}
          subtitle="Chaque taux, plafond ou abattement affiche sa date d'effet, la source légale à vérifier et porte la mention À VALIDER PAR UN COMPTABLE."
        >
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 text-left">Code & paramètre</th>
                  <th className="py-2 text-right">Valeur</th>
                  <th className="py-2 text-left pl-3">Date d'effet</th>
                  <th className="py-2 text-left">Source à vérifier</th>
                  <th className="py-2 text-right">Mention</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {fiscalParams.map((p) => (
                  <tr key={p.code}>
                    <td className="py-2 pr-3">
                      <div className="font-mono font-bold text-emerald-700 dark:text-emerald-400">{p.code}</div>
                      <div className="font-medium text-slate-800 dark:text-slate-200">{p.libelle}</div>
                      {p.note && <div className="text-[11px] text-slate-500 mt-0.5">{p.note}</div>}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums whitespace-nowrap">
                      {p.valeur === null ? (
                        <span className="text-slate-400 italic">Non déterminé (null)</span>
                      ) : (
                        <span className="font-semibold">{p.valeur} {p.unite}</span>
                      )}
                    </td>
                    <td className="py-2 pl-3 font-mono whitespace-nowrap">{p.dateEffet}</td>
                    <td className="py-2 text-slate-600 dark:text-slate-400 max-w-xs">{p.sourceAVerifier}</td>
                    <td className="py-2 text-right whitespace-nowrap">
                      <span className="px-2 py-0.5 rounded border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 font-semibold text-[10px]">
                        {p.mention}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Carte>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <CarteStatistique
          label="TCA collectée (Novembre)"
          value={formaterMontant(novSummary.tcaCollectedCents, 'HTG')}
          meta={`Base ventes : ${formaterMontant(novSummary.taxableSalesCents, 'HTG')}`}
        />
        <CarteStatistique
          label="TCA déductible (Novembre)"
          value={formaterMontant(novSummary.tcaDeductibleCents, 'HTG')}
          meta={`Base achats : ${formaterMontant(novSummary.taxablePurchasesCents, 'HTG')}`}
        />
        <CarteStatistique
          label="Retenues à reverser"
          value={formaterMontant(novSummary.withholdingCollectedCents, 'HTG')}
          meta="Retenues fournisseurs 2 % / 10 %"
        />
        <CarteStatistique
          label="Solde net estimé (Novembre)"
          value={formaterMontant(novSummary.netTcaPayableCents, 'HTG')}
          tone="warning"
          meta="Échéance DGI : 15/12/2026 (indicatif)"
        />
      </div>

      <OngletsSegmentes
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'declarations', label: 'Déclarations & paiements', count: company.taxDeclarations.length },
          { id: 'taux', label: 'Configuration des taxes', count: company.taxRates.length },
        ]}
      />

      {tab === 'declarations' && (
        <TableauDonnees
          data={company.taxDeclarations}
          columns={[
            { key: 'per', header: 'Période', render: (d) => <span className="font-semibold text-xs">{d.periodLabel}</span> },
            { key: 'due', header: 'Échéance', render: (d) => <span className="font-mono text-xs">{formaterDateFr(d.dueDate)}</span> },
            { key: 'col', header: 'TCA Collectée', align: 'right', render: (d) => <span className="text-xs">{formaterMontant(d.tcaCollectedCents, 'HTG')}</span> },
            { key: 'ded', header: 'TCA Déductible', align: 'right', render: (d) => <span className="text-xs">{formaterMontant(d.tcaDeductibleCents, 'HTG')}</span> },
            { key: 'ret', header: 'Retenues', align: 'right', render: (d) => <span className="text-xs">{formaterMontant(d.withholdingCents, 'HTG')}</span> },
            { key: 'net', header: 'Net à payer', align: 'right', render: (d) => <span className="text-xs font-bold">{formaterMontant(d.netPayableCents, 'HTG')}</span> },
            { key: 'st', header: 'Statut', render: (d) => <BadgeStatut status={d.status} /> },
            {
              key: 'act',
              header: 'Action',
              align: 'right',
              render: (d) =>
                d.status !== 'payée' ? (
                  <BoutonPrincipal onClick={() => payerDeclarationTaxe(d.id, company.bankAccounts[0].id, '2026-11-22')}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> Déclarer & payer
                  </BoutonPrincipal>
                ) : (
                  <span className="text-xs text-slate-400">Réglée le {formaterDateFr(d.paidAt || '')}</span>
                ),
            },
          ]}
        />
      )}

      {tab === 'taux' && (
        <TableauDonnees
          data={company.taxRates}
          columns={[
            { key: 'code', header: 'Code', render: (t) => <span className="font-mono font-bold text-xs">{t.code}</span> },
            { key: 'name', header: 'Libellé de taxe', render: (t) => <span className="text-xs font-medium">{t.name}</span> },
            { key: 'rate', header: 'Taux', align: 'right', render: (t) => <span className="font-mono text-xs font-bold">{t.ratePercent} %</span> },
            { key: 'cat', header: 'Catégorie', render: (t) => <span className="text-xs capitalize">{t.category.replace('_', ' ')}</span> },
            { key: 'wh', header: 'Retenue à la source', render: (t) => <span className="text-xs">{t.isWithholding ? 'Oui (déduite du net)' : 'Non'}</span> },
            { key: 'st', header: 'Statut', render: (t) => <BadgeStatut status={t.isActive ? 'actif' : 'brouillon'} /> },
          ]}
        />
      )}

      <Modale open={newTaxOpen} onClose={() => setNewTaxOpen(false)} title="Configurer un taux de taxe" maxWidthClass="max-w-md">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!taxCode || !taxName) return;
            enregistrerTauxTaxe({
              id: identifiantSuivantMoteur('tax'),
              code: taxCode.toUpperCase(),
              name: taxName,
              ratePercent: parseFloat(taxPercent) || 0,
              scope: 'les_deux',
              category: isWithholding ? 'retenue_source' : 'tca',
              isCompound: false,
              isWithholding,
              collectedAccountId: isWithholding ? 'acc_2420' : 'acc_2410',
              deductibleAccountId: isWithholding ? 'acc_1420' : 'acc_1410',
              isActive: true,
            });
            setTaxCode('');
            setTaxName('');
            setNewTaxOpen(false);
          }}
          className="space-y-3 text-xs"
        >
          <div>
            <label className="block font-semibold mb-1">Code taxe *</label>
            <input required value={taxCode} onChange={(e) => setTaxCode(e.target.value)} placeholder="Ex : TCA12" className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Nom de la taxe *</label>
            <input required value={taxName} onChange={(e) => setTaxName(e.target.value)} placeholder="Ex : Taxe municipale 2 %" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Taux (%)</label>
            <input type="number" step="0.1" value={taxPercent} onChange={(e) => setTaxPercent(e.target.value)} className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={isWithholding} onChange={(e) => setIsWithholding(e.target.checked)} />
            <span>Il s'agit d'une retenue à la source</span>
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <BoutonSecondaire onClick={() => setNewTaxOpen(false)}>Annuler</BoutonSecondaire>
            <BoutonPrincipal type="submit">Enregistrer</BoutonPrincipal>
          </div>
        </form>
      </Modale>
    </div>
  );
}
