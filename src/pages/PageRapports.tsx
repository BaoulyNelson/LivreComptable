// ============================================================================
// MODULE 3.9 — RAPPORTS FINANCIERS, CONSTRUCTEUR & FORAGE (DRILL-DOWN)
// Tous les états sont calculés en direct à partir des écritures comptables.
// ============================================================================

import React, { useMemo, useState } from 'react';
import { Bookmark, CheckCircle2, Download, Mail, Printer, Star, Trash2 } from 'lucide-react';
import {
  BoutonPrincipal,
  BoutonSecondaire,
  Carte,
  EntetePage,
  OngletsSegmentes,
} from '../composants/interface/ComposantsCommuns';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import {
  calculerBalanceGenerale,
  calculerBilan,
  calculerCompteResultat,
  calculerFluxTresorerie,
} from '../moteur/moteurComptable';
import type { VueRapportEnregistree } from '../types/comptabilite';
import {
  exporterVersCsv,
  exporterVersExcel,
  genererPdfRapportGestion,
  genererPdfRapportSimple,
} from '../utilitaires/exportations';
import { formaterDateFr, formaterMontant } from '../utilitaires/monnaie';

export function PageRapports() {
  const {
    obtenirEntrepriseActive,
    activeSubTab,
    definirSousOnglet,
    definirCompteDetailId,
    enregistrerVueRapport,
    supprimerVueRapport,
    afficherNotification,
    currentUserName,
  } = utiliserMagasinApplication();
  const company = obtenirEntrepriseActive();
  const tab = activeSubTab || 'resultat';

  const [startDate, setStartDate] = useState('2025-10-01');
  const [endDate, setEndDate] = useState('2026-11-22');
  const [costCenterId, setCostCenterId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [comparePrior, setComparePrior] = useState(true);
  const [showPercentOfRevenue, setShowPercentOfRevenue] = useState(true);
  const [newViewName, setNewViewName] = useState('');
  const [favorites, setFavorites] = useState<string[]>(['resultat', 'bilan']);
  const [customCols, setCustomCols] = useState({ code: true, nature: true, debit: true, credit: true, net: true });

  const pnl = useMemo(
    () =>
      calculerCompteResultat(company.accounts, company.journalEntries, startDate, endDate, {
        costCenterId: costCenterId || undefined,
        locationId: locationId || undefined,
      }),
    [company.accounts, company.journalEntries, startDate, endDate, costCenterId, locationId]
  );

  // Période comparative N-1 (exercice 2024-2025 dans la démo)
  const pnlPrior = useMemo(
    () =>
      calculerCompteResultat(company.accounts, company.journalEntries, '2025-05-01', '2025-09-30', {
        costCenterId: costCenterId || undefined,
        locationId: locationId || undefined,
      }),
    [company.accounts, company.journalEntries, costCenterId, locationId]
  );

  const balanceSheet = useMemo(
    () => calculerBilan(company.accounts, company.journalEntries, endDate),
    [company.accounts, company.journalEntries, endDate]
  );

  const cashFlow = useMemo(
    () => calculerFluxTresorerie(company.accounts, company.journalEntries, startDate, endDate),
    [company.accounts, company.journalEntries, startDate, endDate]
  );

  const tb = useMemo(
    () =>
      calculerBalanceGenerale(company.accounts, company.journalEntries, {
        startDate,
        endDate,
        costCenterId: costCenterId || undefined,
        locationId: locationId || undefined,
      }),
    [company.accounts, company.journalEntries, startDate, endDate, costCenterId, locationId]
  );

  const locationBreakdowns = useMemo(
    () =>
      (company.locations || []).map((loc) => ({
        loc,
        pnl: calculerCompteResultat(company.accounts, company.journalEntries, startDate, endDate, {
          locationId: loc.id,
        }),
      })),
    [company.locations, company.accounts, company.journalEntries, startDate, endDate]
  );

  const costCenterBreakdowns = useMemo(
    () =>
      company.costCenters.map((cc) => ({
        cc,
        pnl: calculerCompteResultat(company.accounts, company.journalEntries, startDate, endDate, {
          costCenterId: cc.id,
        }),
      })),
    [company.costCenters, company.accounts, company.journalEntries, startDate, endDate]
  );

  const pctCa = (valCents: number) =>
    pnl.totalRevenueCents > 0 ? `${((valCents / pnl.totalRevenueCents) * 100).toFixed(1)} %` : '—';

  const formatVariance = (cur: number, prev: number) => {
    const diff = cur - prev;
    const pct = prev !== 0 ? ` (${diff >= 0 ? '+' : ''}${((diff / Math.abs(prev)) * 100).toFixed(1)}%)` : '';
    return `${diff >= 0 ? '+' : ''}${formaterMontant(diff, 'HTG')}${pct}`;
  };

  const pnlColCount = 2 + (showPercentOfRevenue ? 1 : 0) + (comparePrior ? 2 : 0);

  const toggleFav = (id: string) => {
    setFavorites((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));
  };

  const handleExportCurrent = (fmt: 'pdf' | 'excel' | 'csv') => {
    if (tab === 'bilan') {
      const rows = [
        ...balanceSheet.currentAssets.map((r) => ({ Section: 'Actif courant', Compte: `${r.code} ${r.name}`, Montant: (r.netBalanceCents / 100).toFixed(2) })),
        ...balanceSheet.fixedAssets.map((r) => ({ Section: 'Immobilisations', Compte: `${r.code} ${r.name}`, Montant: (r.netBalanceCents / 100).toFixed(2) })),
        ...balanceSheet.currentLiabilities.map((r) => ({ Section: 'Passif courant', Compte: `${r.code} ${r.name}`, Montant: (r.netBalanceCents / 100).toFixed(2) })),
        ...balanceSheet.equityRows.map((r) => ({ Section: 'Capitaux propres', Compte: `${r.code} ${r.name}`, Montant: (r.netBalanceCents / 100).toFixed(2) })),
      ];
      if (fmt === 'excel') exporterVersExcel('bilan_comptable.xlsx', 'Bilan', rows);
      else if (fmt === 'csv') exporterVersCsv('bilan_comptable.csv', rows);
      else
        genererPdfRapportSimple({
          title: 'Bilan comptable',
          subtitle: `Au ${formaterDateFr(endDate)}`,
          companyName: company.settings.name,
          columns: ['Section', 'Compte', 'Montant (HTG)'],
          rows: rows.map((r) => [r.Section, r.Compte, r.Montant]),
        });
    } else {
      const rows = [...pnl.revenueRows, ...pnl.cogsRows, ...pnl.expenseRows].map((r) => ({
        Nature: r.nature,
        Compte: `${r.code} ${r.name}`,
        MontantHTG: (r.netBalanceCents / 100).toFixed(2),
      }));
      if (fmt === 'excel') exporterVersExcel('compte_resultat.xlsx', 'Résultat', rows);
      else if (fmt === 'csv') exporterVersCsv('compte_resultat.csv', rows);
      else
        genererPdfRapportSimple({
          title: 'Compte de résultat',
          subtitle: `Du ${formaterDateFr(startDate)} au ${formaterDateFr(endDate)}`,
          companyName: company.settings.name,
          columns: ['Nature', 'Compte', 'Montant (HTG)'],
          rows: rows.map((r) => [r.Nature, r.Compte, r.MontantHTG]),
        });
    }
  };

  return (
    <div className="space-y-6">
      <EntetePage
        title="Rapports financiers & constructeur"
        subtitle="Calculés en temps réel à partir du grand livre · Cliquez sur un montant pour forer dans les écritures"
        actions={
          <>
            <BoutonSecondaire onClick={() => handleExportCurrent('csv')}>
              <Download className="w-3.5 h-3.5" /> CSV
            </BoutonSecondaire>
            <BoutonSecondaire onClick={() => handleExportCurrent('excel')}>
              <Download className="w-3.5 h-3.5" /> Excel
            </BoutonSecondaire>
            <BoutonSecondaire onClick={() => handleExportCurrent('pdf')}>
              <Printer className="w-3.5 h-3.5" /> PDF A4
            </BoutonSecondaire>
            <BoutonSecondaire
              onClick={() =>
                genererPdfRapportGestion({
                  company: company.settings,
                  authorName: currentUserName,
                  startDate,
                  endDate,
                  pnl,
                  balanceSheet,
                  cashFlow,
                })
              }
            >
              <Printer className="w-3.5 h-3.5" /> Dossier gestion PDF
            </BoutonSecondaire>
            <BoutonPrincipal
              onClick={() =>
                afficherNotification({
                  title: 'Envoi planifié simulé',
                  description: `Rapport « ${tab} » programmé chaque lundi à 08h00 vers ${company.settings.email}.`,
                  variant: 'info',
                })
              }
            >
              <Mail className="w-3.5 h-3.5" /> Planifier envoi
            </BoutonPrincipal>
          </>
        }
      />

      {/* Barre de filtres période, succursale, classe & vues mémorisées */}
      <Carte>
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block font-semibold text-slate-500 mb-1">Du</label>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-semibold text-slate-500 mb-1">Au</label>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-semibold text-slate-500 mb-1">Succursale</label>
                <select value={locationId} onChange={(e) => setLocationId(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="">Tous les sites</option>
                  {(company.locations || []).map((loc) => (
                    <option key={loc.id} value={loc.id}>{loc.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-500 mb-1">Centre de coûts / Classe</label>
                <select value={costCenterId} onChange={(e) => setCostCenterId(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="">Toute l'entreprise</option>
                  {company.costCenters.map((cc) => (
                    <option key={cc.id} value={cc.id}>{cc.name}</option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 py-1.5 cursor-pointer">
                <input type="checkbox" checked={comparePrior} onChange={(e) => setComparePrior(e.target.checked)} />
                <span>Comparatif N-1</span>
              </label>
              <label className="flex items-center gap-2 py-1.5 cursor-pointer">
                <input type="checkbox" checked={showPercentOfRevenue} onChange={(e) => setShowPercentOfRevenue(e.target.checked)} />
                <span>% du CA</span>
              </label>
            </div>
            <button
              type="button"
              onClick={() => toggleFav(tab)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Star className={`w-3.5 h-3.5 ${favorites.includes(tab) ? 'fill-amber-400 text-amber-500' : 'text-slate-400'}`} />
              <span>{favorites.includes(tab) ? 'Rapport favori' : 'Ajouter aux favoris'}</span>
            </button>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-500 font-semibold flex items-center gap-1 mr-1">
                <Bookmark className="w-3.5 h-3.5" /> Vues mémorisées :
              </span>
              {(company.savedReports || []).map((v) => (
                <span
                  key={v.id}
                  className="inline-flex items-center rounded border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <button
                    type="button"
                    onClick={() => {
                      definirSousOnglet(v.reportTab);
                      setStartDate(v.startDate);
                      setEndDate(v.endDate);
                      setCostCenterId(v.costCenterId || '');
                      setLocationId(v.locationId || '');
                      setComparePrior(v.comparePrior);
                      setShowPercentOfRevenue(Boolean(v.showPercentOfRevenue));
                    }}
                    className="px-2 py-1 hover:text-emerald-700 dark:hover:text-emerald-400 font-medium cursor-pointer"
                  >
                    {v.name}
                  </button>
                  <button
                    type="button"
                    onClick={() => supprimerVueRapport(v.id)}
                    title="Supprimer la vue"
                    className="px-1.5 py-1 text-slate-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <input
                value={newViewName}
                onChange={(e) => setNewViewName(e.target.value)}
                placeholder="Nom de la vue…"
                className="w-40 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <BoutonSecondaire
                onClick={() => {
                  const name = newViewName.trim() || `Vue ${tab} (${formaterDateFr(endDate)})`;
                  const reportTab: VueRapportEnregistree['reportTab'] =
                    tab === 'bilan' || tab === 'tresorerie' || tab === 'constructeur' || tab === 'analytique'
                      ? tab
                      : 'resultat';
                  enregistrerVueRapport({
                    name,
                    reportTab,
                    startDate,
                    endDate,
                    costCenterId: costCenterId || undefined,
                    locationId: locationId || undefined,
                    comparePrior,
                    showPercentOfRevenue,
                  });
                  setNewViewName('');
                }}
              >
                + Mémoriser vue
              </BoutonSecondaire>
            </div>
          </div>
        </div>
      </Carte>

      <OngletsSegmentes
        activeTab={tab}
        onChange={(id) => definirSousOnglet(id)}
        tabs={[
          { id: 'resultat', label: 'Compte de résultat' },
          { id: 'bilan', label: 'Bilan comptable' },
          { id: 'tresorerie', label: 'Flux de trésorerie' },
          { id: 'analytique', label: 'Analytique par succursale & classe' },
          { id: 'constructeur', label: 'Constructeur personnalisé' },
        ]}
      />

      {/* 1. COMPTE DE RÉSULTAT */}
      {tab === 'resultat' && (
        <Carte
          title="Compte de résultat (Produits & Charges)"
          subtitle={`Période du ${formaterDateFr(startDate)} au ${formaterDateFr(endDate)}`}
        >
          {pnl.revenueRows.length === 0 && pnl.cogsRows.length === 0 && pnl.expenseRows.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              Aucun produit ni charge comptabilisé sur cette période / sélection.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 text-left">Rubrique / Compte</th>
                    <th className="py-2 text-right">Période actuelle</th>
                    {showPercentOfRevenue && <th className="py-2 text-right">% CA</th>}
                    {comparePrior && <th className="py-2 text-right">Comparatif N-1</th>}
                    {comparePrior && <th className="py-2 text-right">Écart (HTG / %)</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  <tr className="bg-slate-50 dark:bg-slate-950 font-bold">
                    <td className="py-2 px-2" colSpan={pnlColCount}>PRODUITS D'EXPLOITATION</td>
                  </tr>
                  {pnl.revenueRows.map((r) => {
                    const prev = pnlPrior.revenueRows.find((x) => x.accountId === r.accountId)?.netBalanceCents || 0;
                    return (
                      <tr
                        key={r.accountId}
                        onClick={() => definirCompteDetailId(r.accountId)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                      >
                        <td className="py-2 pl-4">
                          <span className="font-mono text-emerald-700 dark:text-emerald-400 mr-2">{r.code}</span>
                          {r.name}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(r.netBalanceCents, 'HTG')}</td>
                        {showPercentOfRevenue && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{pctCa(r.netBalanceCents)}</td>}
                        {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formaterMontant(prev, 'HTG')}</td>}
                        {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formatVariance(r.netBalanceCents, prev)}</td>}
                      </tr>
                    );
                  })}
                  <tr className="font-bold border-t border-slate-300 dark:border-slate-700">
                    <td className="py-2 px-2">Total Produits</td>
                    <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(pnl.totalRevenueCents, 'HTG')}</td>
                    {showPercentOfRevenue && <td className="py-2 text-right font-mono tabular-nums">100.0 %</td>}
                    {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formaterMontant(pnlPrior.totalRevenueCents, 'HTG')}</td>}
                    {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formatVariance(pnl.totalRevenueCents, pnlPrior.totalRevenueCents)}</td>}
                  </tr>

                  <tr className="bg-slate-50 dark:bg-slate-950 font-bold">
                    <td className="py-2 px-2" colSpan={pnlColCount}>COÛT DES VENTES & MARGE BRUTE</td>
                  </tr>
                  {pnl.cogsRows.map((r) => {
                    const prev = pnlPrior.cogsRows.find((x) => x.accountId === r.accountId)?.netBalanceCents || 0;
                    return (
                      <tr
                        key={r.accountId}
                        onClick={() => definirCompteDetailId(r.accountId)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                      >
                        <td className="py-2 pl-4">
                          <span className="font-mono text-emerald-700 dark:text-emerald-400 mr-2">{r.code}</span>
                          {r.name}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(r.netBalanceCents, 'HTG')}</td>
                        {showPercentOfRevenue && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{pctCa(r.netBalanceCents)}</td>}
                        {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formaterMontant(prev, 'HTG')}</td>}
                        {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formatVariance(r.netBalanceCents, prev)}</td>}
                      </tr>
                    );
                  })}
                  <tr className="font-bold bg-emerald-50/50 dark:bg-emerald-950/20">
                    <td className="py-2 px-2">MARGE BRUTE</td>
                    <td className="py-2 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{formaterMontant(pnl.grossProfitCents, 'HTG')}</td>
                    {showPercentOfRevenue && <td className="py-2 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{pctCa(pnl.grossProfitCents)}</td>}
                    {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formaterMontant(pnlPrior.grossProfitCents, 'HTG')}</td>}
                    {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formatVariance(pnl.grossProfitCents, pnlPrior.grossProfitCents)}</td>}
                  </tr>

                  <tr className="bg-slate-50 dark:bg-slate-950 font-bold">
                    <td className="py-2 px-2" colSpan={pnlColCount}>CHARGES D'EXPLOITATION & FINANCIÈRES</td>
                  </tr>
                  {pnl.expenseRows.map((r) => {
                    const prev = pnlPrior.expenseRows.find((x) => x.accountId === r.accountId)?.netBalanceCents || 0;
                    return (
                      <tr
                        key={r.accountId}
                        onClick={() => definirCompteDetailId(r.accountId)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                      >
                        <td className="py-2 pl-4">
                          <span className="font-mono text-emerald-700 dark:text-emerald-400 mr-2">{r.code}</span>
                          {r.name}
                        </td>
                        <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(r.netBalanceCents, 'HTG')}</td>
                        {showPercentOfRevenue && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{pctCa(r.netBalanceCents)}</td>}
                        {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formaterMontant(prev, 'HTG')}</td>}
                        {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formatVariance(r.netBalanceCents, prev)}</td>}
                      </tr>
                    );
                  })}
                  <tr className="font-bold border-t-2 border-slate-300 dark:border-slate-700 text-sm">
                    <td className="py-3 px-2">RÉSULTAT NET DE LA PÉRIODE</td>
                    <td className={`py-3 text-right font-mono tabular-nums ${pnl.netIncomeCents >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}`}>
                      {formaterMontant(pnl.netIncomeCents, 'HTG')}
                    </td>
                    {showPercentOfRevenue && <td className="py-3 text-right font-mono tabular-nums">{pctCa(pnl.netIncomeCents)}</td>}
                    {comparePrior && <td className="py-3 text-right font-mono tabular-nums text-slate-500">{formaterMontant(pnlPrior.netIncomeCents, 'HTG')}</td>}
                    {comparePrior && <td className="py-3 text-right font-mono tabular-nums text-slate-500">{formatVariance(pnl.netIncomeCents, pnlPrior.netIncomeCents)}</td>}
                  </tr>
                </tbody>
              </table>
            </div>
          )}
        </Carte>
      )}

      {/* 2. BILAN COMPTABLE */}
      {tab === 'bilan' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
            <CheckCircle2 className="w-4 h-4" />
            {balanceSheet.isBalanced
              ? `Bilan strictement équilibré au ${formaterDateFr(endDate)} : Actif = Passif + Capitaux propres (${formaterMontant(balanceSheet.totalAssetsCents, 'HTG')})`
              : `Écart détecté : ${formaterMontant(balanceSheet.discrepancyCents, 'HTG')}`}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Carte title="ACTIF">
              <div className="space-y-3 text-xs">
                <div className="font-bold text-slate-500">Actif courant</div>
                {balanceSheet.currentAssets.map((r) => (
                  <button
                    key={r.accountId}
                    type="button"
                    onClick={() => definirCompteDetailId(r.accountId)}
                    className="w-full flex justify-between py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 px-1 rounded cursor-pointer"
                  >
                    <span><span className="font-mono text-emerald-700 dark:text-emerald-400 mr-1.5">{r.code}</span>{r.name}</span>
                    <span className="font-mono tabular-nums">{formaterMontant(r.netBalanceCents, 'HTG')}</span>
                  </button>
                ))}
                <div className="font-bold text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-800">Actif immobilisé (net d'amortissements)</div>
                {balanceSheet.fixedAssets.map((r) => (
                  <button
                    key={r.accountId}
                    type="button"
                    onClick={() => definirCompteDetailId(r.accountId)}
                    className="w-full flex justify-between py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 px-1 rounded cursor-pointer"
                  >
                    <span><span className="font-mono text-emerald-700 dark:text-emerald-400 mr-1.5">{r.code}</span>{r.name}</span>
                    <span className="font-mono tabular-nums">{formaterMontant(r.netBalanceCents, 'HTG')}</span>
                  </button>
                ))}
                <div className="pt-3 border-t-2 border-slate-300 dark:border-slate-700 flex justify-between font-bold text-sm">
                  <span>TOTAL ACTIF</span>
                  <span className="font-mono">{formaterMontant(balanceSheet.totalAssetsCents, 'HTG')}</span>
                </div>
              </div>
            </Carte>

            <Carte title="PASSIF & CAPITAUX PROPRES">
              <div className="space-y-3 text-xs">
                <div className="font-bold text-slate-500">Passif courant</div>
                {balanceSheet.currentLiabilities.map((r) => (
                  <button
                    key={r.accountId}
                    type="button"
                    onClick={() => definirCompteDetailId(r.accountId)}
                    className="w-full flex justify-between py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 px-1 rounded cursor-pointer"
                  >
                    <span><span className="font-mono text-emerald-700 dark:text-emerald-400 mr-1.5">{r.code}</span>{r.name}</span>
                    <span className="font-mono tabular-nums">{formaterMontant(r.netBalanceCents, 'HTG')}</span>
                  </button>
                ))}
                <div className="font-bold text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-800">Passif non courant</div>
                {balanceSheet.nonCurrentLiabilities.map((r) => (
                  <button
                    key={r.accountId}
                    type="button"
                    onClick={() => definirCompteDetailId(r.accountId)}
                    className="w-full flex justify-between py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 px-1 rounded cursor-pointer"
                  >
                    <span><span className="font-mono text-emerald-700 dark:text-emerald-400 mr-1.5">{r.code}</span>{r.name}</span>
                    <span className="font-mono tabular-nums">{formaterMontant(r.netBalanceCents, 'HTG')}</span>
                  </button>
                ))}
                <div className="font-bold text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-800">Capitaux propres</div>
                {balanceSheet.equityRows.map((r) => (
                  <div key={r.accountId} className="flex justify-between py-1 px-1">
                    <span><span className="font-mono text-emerald-700 dark:text-emerald-400 mr-1.5">{r.code}</span>{r.name}</span>
                    <span className="font-mono tabular-nums">{formaterMontant(r.netBalanceCents, 'HTG')}</span>
                  </div>
                ))}
                <div className="flex justify-between py-1 px-1 font-semibold text-emerald-700 dark:text-emerald-400">
                  <span>Résultat net cumulé de l'exercice</span>
                  <span className="font-mono tabular-nums">{formaterMontant(balanceSheet.currentNetIncomeCents, 'HTG')}</span>
                </div>
                <div className="pt-3 border-t-2 border-slate-300 dark:border-slate-700 flex justify-between font-bold text-sm">
                  <span>TOTAL PASSIF & CAPITAUX</span>
                  <span className="font-mono">{formaterMontant(balanceSheet.totalLiabilitiesAndEquityCents, 'HTG')}</span>
                </div>
              </div>
            </Carte>
          </div>
        </div>
      )}

      {/* 3. TABLEAU DES FLUX DE TRÉSORERIE */}
      {tab === 'tresorerie' && (
        <Carte title="Tableau des flux de trésorerie (méthode indirecte)" subtitle={`Du ${formaterDateFr(startDate)} au ${formaterDateFr(endDate)}`}>
          <div className="space-y-2 text-xs max-w-2xl">
            <div className="flex justify-between py-1.5">
              <span>Résultat net comptable</span>
              <span className="font-mono font-semibold">{formaterMontant(cashFlow.netIncomeCents, 'HTG')}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span>+ Dotations aux amortissements</span>
              <span className="font-mono">{formaterMontant(cashFlow.depreciationAddBackCents, 'HTG')}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span>Variation des créances clients</span>
              <span className="font-mono">{formaterMontant(cashFlow.arChangeCents, 'HTG')}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span>Variation des stocks</span>
              <span className="font-mono">{formaterMontant(cashFlow.inventoryChangeCents, 'HTG')}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span>Variation des dettes fournisseurs & fiscales</span>
              <span className="font-mono">{formaterMontant(cashFlow.apAndTaxChangeCents, 'HTG')}</span>
            </div>
            <div className="flex justify-between py-2 border-t border-slate-200 dark:border-slate-800 font-bold">
              <span>Flux nets de trésorerie d'exploitation</span>
              <span className="font-mono">{formaterMontant(cashFlow.operatingCashFlowCents, 'HTG')}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span>Flux nets d'investissement (immobilisations)</span>
              <span className="font-mono">{formaterMontant(cashFlow.investingCashFlowCents, 'HTG')}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span>Flux nets de financement</span>
              <span className="font-mono">{formaterMontant(cashFlow.financingCashFlowCents, 'HTG')}</span>
            </div>
            <div className="flex justify-between py-2 border-t border-slate-200 dark:border-slate-800">
              <span>Trésorerie à l'ouverture</span>
              <span className="font-mono">{formaterMontant(cashFlow.openingCashCents, 'HTG')}</span>
            </div>
            <div className="flex justify-between py-2.5 border-t-2 border-slate-300 dark:border-slate-700 font-bold text-sm text-emerald-700 dark:text-emerald-400">
              <span>TRÉSORERIE À LA CLÔTURE</span>
              <span className="font-mono">{formaterMontant(cashFlow.endingCashCents, 'HTG')}</span>
            </div>
          </div>
        </Carte>
      )}

      {/* 3B. ANALYTIQUE PAR SUCCURSALE & CLASSE */}
      {tab === 'analytique' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Carte title="Rentabilité par succursale / établissement" subtitle={`Du ${formaterDateFr(startDate)} au ${formaterDateFr(endDate)}`}>
            {locationBreakdowns.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">Aucune succursale définie.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 text-left">Succursale</th>
                      <th className="py-2 text-right">Produits</th>
                      <th className="py-2 text-right">Marge brute</th>
                      <th className="py-2 text-right">Résultat net</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {locationBreakdowns.map(({ loc, pnl: lp }) => (
                      <tr key={loc.id}>
                        <td className="py-2.5 font-medium">
                          <span className="font-mono text-emerald-700 dark:text-emerald-400 mr-1.5">{loc.code}</span>
                          {loc.name}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(lp.totalRevenueCents, 'HTG')}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(lp.grossProfitCents, 'HTG')}</td>
                        <td className={`py-2.5 text-right font-mono tabular-nums font-bold ${lp.netIncomeCents >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                          {formaterMontant(lp.netIncomeCents, 'HTG')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Carte>

          <Carte title="Rentabilité par centre de coûts / classe" subtitle={`Du ${formaterDateFr(startDate)} au ${formaterDateFr(endDate)}`}>
            {costCenterBreakdowns.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">Aucun centre de coûts défini.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 text-left">Centre / Classe</th>
                      <th className="py-2 text-right">Produits</th>
                      <th className="py-2 text-right">Marge brute</th>
                      <th className="py-2 text-right">Résultat net</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {costCenterBreakdowns.map(({ cc, pnl: cp }) => (
                      <tr key={cc.id}>
                        <td className="py-2.5 font-medium">
                          <span className="font-mono text-emerald-700 dark:text-emerald-400 mr-1.5">{cc.code}</span>
                          {cc.name}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(cp.totalRevenueCents, 'HTG')}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(cp.grossProfitCents, 'HTG')}</td>
                        <td className={`py-2.5 text-right font-mono tabular-nums font-bold ${cp.netIncomeCents >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                          {formaterMontant(cp.netIncomeCents, 'HTG')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Carte>
        </div>
      )}

      {/* 4. CONSTRUCTEUR DE RAPPORTS PERSONNALISÉS */}
      {tab === 'constructeur' && (
        <div className="space-y-4">
          <Carte title="Colonnes affichées dans le rapport sur mesure">
            <div className="flex flex-wrap gap-4 text-xs">
              {(
                [
                  ['code', 'Code compte'],
                  ['nature', 'Nature'],
                  ['debit', 'Mouvements Débit'],
                  ['credit', 'Mouvements Crédit'],
                  ['net', 'Solde net'],
                ] as const
              ).map(([key, label]) => (
                <label key={key} className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={customCols[key]}
                    onChange={(e) => setCustomCols((prev) => ({ ...prev, [key]: e.target.checked }))}
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>
          </Carte>

          <Carte>
            {tb.rows.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                Aucune écriture comptable sur cette plage de dates.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      {customCols.code && <th className="py-2 text-left">Code</th>}
                      <th className="py-2 text-left">Compte</th>
                      {customCols.nature && <th className="py-2 text-left">Nature</th>}
                      {customCols.debit && <th className="py-2 text-right">Débit</th>}
                      {customCols.credit && <th className="py-2 text-right">Crédit</th>}
                      {customCols.net && <th className="py-2 text-right">Solde net</th>}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {tb.rows.map((r) => (
                      <tr
                        key={r.accountId}
                        onClick={() => definirCompteDetailId(r.accountId)}
                        className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                      >
                        {customCols.code && <td className="py-2 font-mono text-emerald-700 dark:text-emerald-400">{r.code}</td>}
                        <td className="py-2 font-medium">{r.name}</td>
                        {customCols.nature && <td className="py-2 capitalize text-slate-500">{r.nature}</td>}
                        {customCols.debit && <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(r.totalDebitCents, 'HTG', false)}</td>}
                        {customCols.credit && <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(r.totalCreditCents, 'HTG', false)}</td>}
                        {customCols.net && <td className="py-2 text-right font-mono tabular-nums font-bold">{formaterMontant(r.netBalanceCents, 'HTG')}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Carte>
        </div>
      )}
    </div>
  );
}
