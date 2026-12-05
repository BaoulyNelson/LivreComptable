// ============================================================================
// MODULE 3.9 — RAPPORTS FINANCIERS, CONSTRUCTEUR & FORAGE (DRILL-DOWN)
// Tous les états sont calculés en direct à partir des écritures comptables.
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import { Bookmark, CalendarClock, CheckCircle2, Download, Mail, Printer, Star, Trash2 } from 'lucide-react';
import {
  BoutonPrincipal,
  BoutonSecondaire,
  Carte,
  EntetePage,
  Modale,
  OngletsSegmentes,
} from '../composants/interface/ComposantsCommuns';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import { clientApi } from '../services/clientApi';
import { utiliserTraduction } from '../traductions';
import { obtenirPermissionsDepuisEtat } from '../utilitaires/permissionsActions';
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
import { obtenirDecimalesDevise } from '../configuration/devises';
import { dateDuJourDansFuseau, depuisCentimes, formaterDateFr, formaterMontant } from '../utilitaires/monnaie';

function decalerAnneeIso(iso: string, delta: number): string {
  const m = iso.match(/^(\d{4})-(\d{2}-\d{2})$/);
  if (!m) return iso;
  return `${Number(m[1]) + delta}-${m[2]}`;
}

export function PageRapports() {
  const {
    obtenirEntrepriseActive,
    activeSubTab,
    definirSousOnglet,
    definirCompteDetailId,
    enregistrerVueRapport,
    supprimerVueRapport,
    definirRapportsPlanifies,
    afficherNotification,
    currentUserName,
    currentUserRole,
    isAuthenticated,
    isSuperuser,
    permissions,
  } = utiliserMagasinApplication();
  const { dict, t } = utiliserTraduction();
  const rp = dict.rapports;
  const company = obtenirEntrepriseActive();
  const baseCurrency = company.settings.primaryCurrency || 'USD';
  const baseDecimals = obtenirDecimalesDevise(baseCurrency);
  const todayIso = dateDuJourDansFuseau(company.settings.timezone);
  const tab = activeSubTab || 'resultat';
  const perms = obtenirPermissionsDepuisEtat({
    currentUserRole,
    isSuperuser,
    permissions,
  });

  const defaultRange = useMemo(() => {
    const activePeriod =
      company.fiscalPeriods.find((p) => !p.isLocked) || company.fiscalPeriods[0];
    const latestEntry = company.journalEntries.reduce(
      (max, e) => (e.date > max ? e.date : max),
      ''
    );
    const earliestEntry = company.journalEntries.reduce(
      (min, e) => (!min || e.date < min ? e.date : min),
      ''
    );
    const startMonth = String(company.settings.fiscalYearStartMonth || 1).padStart(2, '0');
    const yearNum = Number((latestEntry || todayIso).slice(0, 4));
    const currentMonth = Number((latestEntry || todayIso).slice(5, 7));
    const fyStartYear = currentMonth < (company.settings.fiscalYearStartMonth || 1) ? yearNum - 1 : yearNum;
    const start = activePeriod?.startDate || earliestEntry || `${fyStartYear}-${startMonth}-01`;
    const end = latestEntry || todayIso;
    return { start: start <= end ? start : `${end.slice(0, 4)}-01-01`, end };
  }, [company.fiscalPeriods, company.journalEntries, company.settings.fiscalYearStartMonth, todayIso]);

  const [startDate, setStartDate] = useState(defaultRange.start);
  const [endDate, setEndDate] = useState(defaultRange.end);
  const [costCenterId, setCostCenterId] = useState('');
  const [locationId, setLocationId] = useState('');
  const [comparePrior, setComparePrior] = useState(true);
  const [showPercentOfRevenue, setShowPercentOfRevenue] = useState(true);
  const [newViewName, setNewViewName] = useState('');
  const [favorites, setFavorites] = useState<string[]>(['resultat', 'bilan']);
  const [customCols, setCustomCols] = useState({ code: true, nature: true, debit: true, credit: true, net: true });

  const [scheduleModalOpen, setScheduleModalOpen] = useState(false);
  const [schedType, setSchedType] = useState('resultat');
  const [schedTitle, setSchedTitle] = useState('Compte de résultat');
  const [schedEmail, setSchedEmail] = useState(company.settings.email || '');
  const [schedFreq, setSchedFreq] = useState<'hebdomadaire' | 'mensuel' | 'trimestriel'>('mensuel');
  const [schedFormat, setSchedFormat] = useState<'pdf' | 'csv' | 'xlsx'>('pdf');
  const [schedSaving, setSchedSaving] = useState(false);
  const [schedError, setSchedError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;
    let annule = false;
    void clientApi.listerRapportsPlanifies().then((res) => {
      if (!annule && res.ok) {
        definirRapportsPlanifies(res.schedules);
      }
    });
    return () => {
      annule = true;
    };
  }, [isAuthenticated, company.settings.id, definirRapportsPlanifies]);

  const pnl = useMemo(
    () =>
      calculerCompteResultat(company.accounts, company.journalEntries, startDate, endDate, {
        costCenterId: costCenterId || undefined,
        locationId: locationId || undefined,
      }),
    [company.accounts, company.journalEntries, startDate, endDate, costCenterId, locationId]
  );

  // Période comparative N-1 calculée dynamiquement selon la plage active
  const pnlPrior = useMemo(
    () =>
      calculerCompteResultat(
        company.accounts,
        company.journalEntries,
        decalerAnneeIso(startDate, -1),
        decalerAnneeIso(endDate, -1),
        {
          costCenterId: costCenterId || undefined,
          locationId: locationId || undefined,
        }
      ),
    [company.accounts, company.journalEntries, startDate, endDate, costCenterId, locationId]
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
    return `${diff >= 0 ? '+' : ''}${formaterMontant(diff, baseCurrency)}${pct}`;
  };

  const pnlColCount = 2 + (showPercentOfRevenue ? 1 : 0) + (comparePrior ? 2 : 0);

  const toggleFav = (id: string) => {
    setFavorites((f) => (f.includes(id) ? f.filter((x) => x !== id) : [...f, id]));
  };

  const handleExportCurrent = (fmt: 'pdf' | 'excel' | 'csv') => {
    const colMontant = t('rapports.exportMontantCol', '', { devise: baseCurrency });
    if (tab === 'bilan') {
      const rows = [
        ...balanceSheet.currentAssets.map((r) => ({ [rp.exportSectionCol]: rp.actifCourant, [rp.exportCompteCol]: `${r.code} ${r.name}`, [colMontant]: depuisCentimes(r.netBalanceCents, baseCurrency).toFixed(baseDecimals) })),
        ...balanceSheet.fixedAssets.map((r) => ({ [rp.exportSectionCol]: rp.immobilisationsCourt, [rp.exportCompteCol]: `${r.code} ${r.name}`, [colMontant]: depuisCentimes(r.netBalanceCents, baseCurrency).toFixed(baseDecimals) })),
        ...balanceSheet.currentLiabilities.map((r) => ({ [rp.exportSectionCol]: rp.passifCourant, [rp.exportCompteCol]: `${r.code} ${r.name}`, [colMontant]: depuisCentimes(r.netBalanceCents, baseCurrency).toFixed(baseDecimals) })),
        ...balanceSheet.equityRows.map((r) => ({ [rp.exportSectionCol]: rp.capitauxPropres, [rp.exportCompteCol]: `${r.code} ${r.name}`, [colMontant]: depuisCentimes(r.netBalanceCents, baseCurrency).toFixed(baseDecimals) })),
      ];
      if (fmt === 'excel') exporterVersExcel('bilan_comptable.xlsx', rp.exportFeuilleBilan, rows);
      else if (fmt === 'csv') exporterVersCsv('bilan_comptable.csv', rows);
      else
        genererPdfRapportSimple({
          title: rp.tabBilan,
          subtitle: t('rapports.exportAuDate', '', { date: formaterDateFr(endDate) }),
          companyName: company.settings.name,
          columns: [rp.exportSectionCol, rp.exportCompteCol, colMontant],
          rows: rows.map((r) => [r[rp.exportSectionCol], r[rp.exportCompteCol], r[colMontant]]),
        });
    } else {
      const rows = [...pnl.revenueRows, ...pnl.cogsRows, ...pnl.expenseRows].map((r) => ({
        [rp.exportNatureCol]: r.nature,
        [rp.exportCompteCol]: `${r.code} ${r.name}`,
        [colMontant]: depuisCentimes(r.netBalanceCents, baseCurrency).toFixed(baseDecimals),
      }));
      if (fmt === 'excel') exporterVersExcel('compte_resultat.xlsx', rp.exportFeuilleResultat, rows);
      else if (fmt === 'csv') exporterVersCsv('compte_resultat.csv', rows);
      else
        genererPdfRapportSimple({
          title: rp.tabResultat,
          subtitle: t('rapports.duAu', '', {
            debut: formaterDateFr(startDate),
            fin: formaterDateFr(endDate),
          }),
          companyName: company.settings.name,
          columns: [rp.exportNatureCol, rp.exportCompteCol, colMontant],
          rows: rows.map((r) => [r[rp.exportNatureCol], r[rp.exportCompteCol], r[colMontant]]),
        });
    }
  };

  return (
    <div className="space-y-6">
      <EntetePage
        title={rp.titre}
        subtitle={rp.sousTitre}
        actions={
          <>
            <BoutonSecondaire onClick={() => handleExportCurrent('csv')}>
              <Download className="w-3.5 h-3.5" /> {rp.csv}
            </BoutonSecondaire>
            <BoutonSecondaire onClick={() => handleExportCurrent('excel')}>
              <Download className="w-3.5 h-3.5" /> {rp.excel}
            </BoutonSecondaire>
            <BoutonSecondaire onClick={() => handleExportCurrent('pdf')}>
              <Printer className="w-3.5 h-3.5" /> {rp.pdfA4}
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
              <Printer className="w-3.5 h-3.5" /> {rp.dossierGestionPdf}
            </BoutonSecondaire>
            {perms.peutPlanifierRapports && (
              <BoutonPrincipal
                onClick={() => {
                  const titreParDefaut =
                    tab === 'bilan'
                      ? rp.tabBilan
                      : tab === 'tresorerie'
                        ? rp.tabTresorerie
                        : tab === 'analytique'
                          ? rp.tabAnalytique
                          : tab === 'constructeur'
                            ? rp.tabConstructeur
                            : rp.tabResultat;
                  setSchedType(tab);
                  setSchedTitle(titreParDefaut);
                  setSchedEmail(company.settings.email || '');
                  setSchedError(null);
                  setScheduleModalOpen(true);
                }}
              >
                <Mail className="w-3.5 h-3.5" /> {rp.planifierEnvoi}
              </BoutonPrincipal>
            )}
          </>
        }
      />

      {/* Barre de filtres période, succursale, classe & vues mémorisées */}
      <Carte>
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="block font-semibold text-slate-500 mb-1">{rp.du}</label>
                <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-semibold text-slate-500 mb-1">{rp.au}</label>
                <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-semibold text-slate-500 mb-1">{rp.succursale}</label>
                <select value={locationId} onChange={(e) => setLocationId(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="">{rp.tousSites}</option>
                  {(company.locations || []).map((loc) => (
                    <option key={loc.id} value={loc.id}>{loc.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold text-slate-500 mb-1">{rp.centreCouts}</label>
                <select value={costCenterId} onChange={(e) => setCostCenterId(e.target.value)} className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="">{rp.touteEntreprise}</option>
                  {company.costCenters.map((cc) => (
                    <option key={cc.id} value={cc.id}>{cc.name}</option>
                  ))}
                </select>
              </div>
              <label className="flex items-center gap-2 py-1.5 cursor-pointer">
                <input type="checkbox" checked={comparePrior} onChange={(e) => setComparePrior(e.target.checked)} />
                <span>{rp.comparatifN1}</span>
              </label>
              <label className="flex items-center gap-2 py-1.5 cursor-pointer">
                <input type="checkbox" checked={showPercentOfRevenue} onChange={(e) => setShowPercentOfRevenue(e.target.checked)} />
                <span>{rp.pctDuCa}</span>
              </label>
            </div>
            <button
              type="button"
              onClick={() => toggleFav(tab)}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Star className={`w-3.5 h-3.5 ${favorites.includes(tab) ? 'fill-amber-400 text-amber-500' : 'text-slate-400'}`} />
              <span>{favorites.includes(tab) ? rp.rapportFavori : rp.ajouterFavoris}</span>
            </button>
          </div>

          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-slate-500 font-semibold flex items-center gap-1 mr-1">
                <Bookmark className="w-3.5 h-3.5" /> {rp.vuesMemorisees}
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
                    title={rp.supprimerVue}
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
                placeholder={rp.nomVuePlaceholder}
                className="w-40 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <BoutonSecondaire
                onClick={() => {
                  const name =
                    newViewName.trim() ||
                    t('rapports.vueParDefaut', '', { tab, date: formaterDateFr(endDate) });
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
                {rp.memoriserVueBtn}
              </BoutonSecondaire>
            </div>
          </div>
        </div>
      </Carte>

      <OngletsSegmentes
        activeTab={tab}
        onChange={(id) => definirSousOnglet(id)}
        tabs={[
          { id: 'resultat', label: rp.tabResultat },
          { id: 'bilan', label: rp.tabBilan },
          { id: 'tresorerie', label: rp.tabTresorerie },
          { id: 'analytique', label: rp.tabAnalytique },
          { id: 'constructeur', label: rp.tabConstructeur },
        ]}
      />

      {/* 1. COMPTE DE RÉSULTAT */}
      {tab === 'resultat' && (
        <Carte
          title={rp.resultatTitre}
          subtitle={t('rapports.periodeDuAu', '', {
            debut: formaterDateFr(startDate),
            fin: formaterDateFr(endDate),
          })}
        >
          {pnl.revenueRows.length === 0 && pnl.cogsRows.length === 0 && pnl.expenseRows.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              {rp.aucunProduitCharge}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 text-left">{rp.colRubrique}</th>
                    <th className="py-2 text-right">{rp.colPeriodeActuelle}</th>
                    {showPercentOfRevenue && <th className="py-2 text-right">{rp.colPctCa}</th>}
                    {comparePrior && <th className="py-2 text-right">{rp.colComparatifN1}</th>}
                    {comparePrior && <th className="py-2 text-right">{t('rapports.colEcart', '', { devise: baseCurrency })}</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  <tr className="bg-slate-50 dark:bg-slate-950 font-bold">
                    <td className="py-2 px-2" colSpan={pnlColCount}>{rp.produitsExploitation}</td>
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
                        <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(r.netBalanceCents, baseCurrency)}</td>
                        {showPercentOfRevenue && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{pctCa(r.netBalanceCents)}</td>}
                        {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formaterMontant(prev, baseCurrency)}</td>}
                        {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formatVariance(r.netBalanceCents, prev)}</td>}
                      </tr>
                    );
                  })}
                  <tr className="font-bold border-t border-slate-300 dark:border-slate-700">
                    <td className="py-2 px-2">{rp.totalProduits}</td>
                    <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(pnl.totalRevenueCents, baseCurrency)}</td>
                    {showPercentOfRevenue && <td className="py-2 text-right font-mono tabular-nums">100.0 %</td>}
                    {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formaterMontant(pnlPrior.totalRevenueCents, baseCurrency)}</td>}
                    {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formatVariance(pnl.totalRevenueCents, pnlPrior.totalRevenueCents)}</td>}
                  </tr>

                  <tr className="bg-slate-50 dark:bg-slate-950 font-bold">
                    <td className="py-2 px-2" colSpan={pnlColCount}>{rp.coutVentesMarge}</td>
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
                        <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(r.netBalanceCents, baseCurrency)}</td>
                        {showPercentOfRevenue && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{pctCa(r.netBalanceCents)}</td>}
                        {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formaterMontant(prev, baseCurrency)}</td>}
                        {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formatVariance(r.netBalanceCents, prev)}</td>}
                      </tr>
                    );
                  })}
                  <tr className="font-bold bg-emerald-50/50 dark:bg-emerald-950/20">
                    <td className="py-2 px-2">{rp.margeBrute}</td>
                    <td className="py-2 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{formaterMontant(pnl.grossProfitCents, baseCurrency)}</td>
                    {showPercentOfRevenue && <td className="py-2 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400">{pctCa(pnl.grossProfitCents)}</td>}
                    {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formaterMontant(pnlPrior.grossProfitCents, baseCurrency)}</td>}
                    {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formatVariance(pnl.grossProfitCents, pnlPrior.grossProfitCents)}</td>}
                  </tr>

                  <tr className="bg-slate-50 dark:bg-slate-950 font-bold">
                    <td className="py-2 px-2" colSpan={pnlColCount}>{rp.chargesExploitation}</td>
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
                        <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(r.netBalanceCents, baseCurrency)}</td>
                        {showPercentOfRevenue && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{pctCa(r.netBalanceCents)}</td>}
                        {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formaterMontant(prev, baseCurrency)}</td>}
                        {comparePrior && <td className="py-2 text-right font-mono tabular-nums text-slate-500">{formatVariance(r.netBalanceCents, prev)}</td>}
                      </tr>
                    );
                  })}
                  <tr className="font-bold border-t-2 border-slate-300 dark:border-slate-700 text-sm">
                    <td className="py-3 px-2">{rp.resultatNetPeriode}</td>
                    <td className={`py-3 text-right font-mono tabular-nums ${pnl.netIncomeCents >= 0 ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600'}`}>
                      {formaterMontant(pnl.netIncomeCents, baseCurrency)}
                    </td>
                    {showPercentOfRevenue && <td className="py-3 text-right font-mono tabular-nums">{pctCa(pnl.netIncomeCents)}</td>}
                    {comparePrior && <td className="py-3 text-right font-mono tabular-nums text-slate-500">{formaterMontant(pnlPrior.netIncomeCents, baseCurrency)}</td>}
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
              ? t('rapports.bilanEquilibre', '', {
                  date: formaterDateFr(endDate),
                  montant: formaterMontant(balanceSheet.totalAssetsCents, baseCurrency),
                })
              : t('rapports.bilanEcart', '', {
                  montant: formaterMontant(balanceSheet.discrepancyCents, baseCurrency),
                })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <Carte title={rp.actifTitre}>
              <div className="space-y-3 text-xs">
                <div className="font-bold text-slate-500">{rp.actifCourant}</div>
                {balanceSheet.currentAssets.map((r) => (
                  <button
                    key={r.accountId}
                    type="button"
                    onClick={() => definirCompteDetailId(r.accountId)}
                    className="w-full flex justify-between py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 px-1 rounded cursor-pointer"
                  >
                    <span><span className="font-mono text-emerald-700 dark:text-emerald-400 mr-1.5">{r.code}</span>{r.name}</span>
                    <span className="font-mono tabular-nums">{formaterMontant(r.netBalanceCents, baseCurrency)}</span>
                  </button>
                ))}
                <div className="font-bold text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-800">{rp.actifImmobilise}</div>
                {balanceSheet.fixedAssets.map((r) => (
                  <button
                    key={r.accountId}
                    type="button"
                    onClick={() => definirCompteDetailId(r.accountId)}
                    className="w-full flex justify-between py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 px-1 rounded cursor-pointer"
                  >
                    <span><span className="font-mono text-emerald-700 dark:text-emerald-400 mr-1.5">{r.code}</span>{r.name}</span>
                    <span className="font-mono tabular-nums">{formaterMontant(r.netBalanceCents, baseCurrency)}</span>
                  </button>
                ))}
                <div className="pt-3 border-t-2 border-slate-300 dark:border-slate-700 flex justify-between font-bold text-sm">
                  <span>{rp.totalActif}</span>
                  <span className="font-mono">{formaterMontant(balanceSheet.totalAssetsCents, baseCurrency)}</span>
                </div>
              </div>
            </Carte>

            <Carte title={rp.passifCapitauxTitre}>
              <div className="space-y-3 text-xs">
                <div className="font-bold text-slate-500">{rp.passifCourant}</div>
                {balanceSheet.currentLiabilities.map((r) => (
                  <button
                    key={r.accountId}
                    type="button"
                    onClick={() => definirCompteDetailId(r.accountId)}
                    className="w-full flex justify-between py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 px-1 rounded cursor-pointer"
                  >
                    <span><span className="font-mono text-emerald-700 dark:text-emerald-400 mr-1.5">{r.code}</span>{r.name}</span>
                    <span className="font-mono tabular-nums">{formaterMontant(r.netBalanceCents, baseCurrency)}</span>
                  </button>
                ))}
                <div className="font-bold text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-800">{rp.passifNonCourant}</div>
                {balanceSheet.nonCurrentLiabilities.map((r) => (
                  <button
                    key={r.accountId}
                    type="button"
                    onClick={() => definirCompteDetailId(r.accountId)}
                    className="w-full flex justify-between py-1 hover:bg-slate-50 dark:hover:bg-slate-800/50 px-1 rounded cursor-pointer"
                  >
                    <span><span className="font-mono text-emerald-700 dark:text-emerald-400 mr-1.5">{r.code}</span>{r.name}</span>
                    <span className="font-mono tabular-nums">{formaterMontant(r.netBalanceCents, baseCurrency)}</span>
                  </button>
                ))}
                <div className="font-bold text-slate-500 pt-2 border-t border-slate-200 dark:border-slate-800">{rp.capitauxPropres}</div>
                {balanceSheet.equityRows.map((r) => (
                  <div key={r.accountId} className="flex justify-between py-1 px-1">
                    <span><span className="font-mono text-emerald-700 dark:text-emerald-400 mr-1.5">{r.code}</span>{r.name}</span>
                    <span className="font-mono tabular-nums">{formaterMontant(r.netBalanceCents, baseCurrency)}</span>
                  </div>
                ))}
                <div className="flex justify-between py-1 px-1 font-semibold text-emerald-700 dark:text-emerald-400">
                  <span>{rp.resultatNetCumule}</span>
                  <span className="font-mono tabular-nums">{formaterMontant(balanceSheet.currentNetIncomeCents, baseCurrency)}</span>
                </div>
                <div className="pt-3 border-t-2 border-slate-300 dark:border-slate-700 flex justify-between font-bold text-sm">
                  <span>{rp.totalPassifCapitaux}</span>
                  <span className="font-mono">{formaterMontant(balanceSheet.totalLiabilitiesAndEquityCents, baseCurrency)}</span>
                </div>
              </div>
            </Carte>
          </div>
        </div>
      )}

      {/* 3. TABLEAU DES FLUX DE TRÉSORERIE */}
      {tab === 'tresorerie' && (
        <Carte
          title={rp.fluxTitre}
          subtitle={t('rapports.duAu', '', {
            debut: formaterDateFr(startDate),
            fin: formaterDateFr(endDate),
          })}
        >
          <div className="space-y-2 text-xs max-w-2xl">
            <div className="flex justify-between py-1.5">
              <span>{rp.resultatNetComptable}</span>
              <span className="font-mono font-semibold">{formaterMontant(cashFlow.netIncomeCents, baseCurrency)}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span>{rp.dotationsAmortissements}</span>
              <span className="font-mono">{formaterMontant(cashFlow.depreciationAddBackCents, baseCurrency)}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span>{rp.varCreances}</span>
              <span className="font-mono">{formaterMontant(cashFlow.arChangeCents, baseCurrency)}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span>{rp.varStocks}</span>
              <span className="font-mono">{formaterMontant(cashFlow.inventoryChangeCents, baseCurrency)}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span>{rp.varDettes}</span>
              <span className="font-mono">{formaterMontant(cashFlow.apAndTaxChangeCents, baseCurrency)}</span>
            </div>
            <div className="flex justify-between py-2 border-t border-slate-200 dark:border-slate-800 font-bold">
              <span>{rp.fluxExploitation}</span>
              <span className="font-mono">{formaterMontant(cashFlow.operatingCashFlowCents, baseCurrency)}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span>{rp.fluxInvestissement}</span>
              <span className="font-mono">{formaterMontant(cashFlow.investingCashFlowCents, baseCurrency)}</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span>{rp.fluxFinancement}</span>
              <span className="font-mono">{formaterMontant(cashFlow.financingCashFlowCents, baseCurrency)}</span>
            </div>
            <div className="flex justify-between py-2 border-t border-slate-200 dark:border-slate-800">
              <span>{rp.tresorerieOuverture}</span>
              <span className="font-mono">{formaterMontant(cashFlow.openingCashCents, baseCurrency)}</span>
            </div>
            <div className="flex justify-between py-2.5 border-t-2 border-slate-300 dark:border-slate-700 font-bold text-sm text-emerald-700 dark:text-emerald-400">
              <span>{rp.tresorerieCloture}</span>
              <span className="font-mono">{formaterMontant(cashFlow.endingCashCents, baseCurrency)}</span>
            </div>
          </div>
        </Carte>
      )}

      {/* 3B. ANALYTIQUE PAR SUCCURSALE & CLASSE */}
      {tab === 'analytique' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Carte
            title={rp.rentabiliteSuccursale}
            subtitle={t('rapports.duAu', '', {
              debut: formaterDateFr(startDate),
              fin: formaterDateFr(endDate),
            })}
          >
            {locationBreakdowns.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">{rp.aucuneSuccursale}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 text-left">{rp.colSuccursale}</th>
                      <th className="py-2 text-right">{rp.colProduits}</th>
                      <th className="py-2 text-right">{rp.colMargeBrute}</th>
                      <th className="py-2 text-right">{rp.colResultatNet}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {locationBreakdowns.map(({ loc, pnl: lp }) => (
                      <tr key={loc.id}>
                        <td className="py-2.5 font-medium">
                          <span className="font-mono text-emerald-700 dark:text-emerald-400 mr-1.5">{loc.code}</span>
                          {loc.name}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(lp.totalRevenueCents, baseCurrency)}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(lp.grossProfitCents, baseCurrency)}</td>
                        <td className={`py-2.5 text-right font-mono tabular-nums font-bold ${lp.netIncomeCents >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                          {formaterMontant(lp.netIncomeCents, baseCurrency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Carte>

          <Carte
            title={rp.rentabiliteCentre}
            subtitle={t('rapports.duAu', '', {
              debut: formaterDateFr(startDate),
              fin: formaterDateFr(endDate),
            })}
          >
            {costCenterBreakdowns.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500">{rp.aucunCentre}</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-2 text-left">{rp.colCentre}</th>
                      <th className="py-2 text-right">{rp.colProduits}</th>
                      <th className="py-2 text-right">{rp.colMargeBrute}</th>
                      <th className="py-2 text-right">{rp.colResultatNet}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {costCenterBreakdowns.map(({ cc, pnl: cp }) => (
                      <tr key={cc.id}>
                        <td className="py-2.5 font-medium">
                          <span className="font-mono text-emerald-700 dark:text-emerald-400 mr-1.5">{cc.code}</span>
                          {cc.name}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(cp.totalRevenueCents, baseCurrency)}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(cp.grossProfitCents, baseCurrency)}</td>
                        <td className={`py-2.5 text-right font-mono tabular-nums font-bold ${cp.netIncomeCents >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                          {formaterMontant(cp.netIncomeCents, baseCurrency)}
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
          <Carte title={rp.colonnesTitre}>
            <div className="flex flex-wrap gap-4 text-xs">
              {(
                [
                  ['code', rp.colOptCode],
                  ['nature', rp.colOptNature],
                  ['debit', rp.colOptDebit],
                  ['credit', rp.colOptCredit],
                  ['net', rp.colOptNet],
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
                {rp.aucuneEcriturePlage}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      {customCols.code && <th className="py-2 text-left">{rp.colCode}</th>}
                      <th className="py-2 text-left">{rp.colCompte}</th>
                      {customCols.nature && <th className="py-2 text-left">{rp.colNature}</th>}
                      {customCols.debit && <th className="py-2 text-right">{rp.colDebit}</th>}
                      {customCols.credit && <th className="py-2 text-right">{rp.colCredit}</th>}
                      {customCols.net && <th className="py-2 text-right">{rp.colSoldeNet}</th>}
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
                        {customCols.debit && <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(r.totalDebitCents, baseCurrency, false)}</td>}
                        {customCols.credit && <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(r.totalCreditCents, baseCurrency, false)}</td>}
                        {customCols.net && <td className="py-2 text-right font-mono tabular-nums font-bold">{formaterMontant(r.netBalanceCents, baseCurrency)}</td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Carte>
        </div>
      )}

      {/* Planifications actives de rapports */}
      <Carte
        title="Envois automatiques planifiés"
        subtitle="Rapports périodiques persistés sur le serveur pour cette entreprise"
      >
        {(company.reportSchedules || []).length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
            Aucun envoi automatique configuré pour le moment.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {(company.reportSchedules || []).map((sc) => (
              <div key={sc.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <CalendarClock className="w-4 h-4 text-emerald-600 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {sc.reportTitle} · <span className="uppercase font-mono">{sc.formatExport}</span>
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {sc.recipientEmail} · Fréquence {sc.frequency} · Prochain envoi :{' '}
                      {formaterDateFr(sc.nextSendDate)}
                    </div>
                  </div>
                </div>
                {perms.peutPlanifierRapports && (
                  <BoutonSecondaire
                    onClick={async () => {
                      const res = await clientApi.supprimerRapportPlanifie(sc.id);
                      if (!res.ok) {
                        afficherNotification({
                          title: 'Suppression impossible',
                          description: res.error || 'Impossible de supprimer cette planification.',
                          variant: 'erreur',
                        });
                        return;
                      }
                      definirRapportsPlanifies(
                        (company.reportSchedules || []).filter((item) => item.id !== sc.id)
                      );
                      afficherNotification({
                        title: 'Planification supprimée',
                        description: `${sc.reportTitle} ne sera plus envoyé automatiquement.`,
                        variant: 'info',
                      });
                    }}
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Supprimer
                  </BoutonSecondaire>
                )}
              </div>
            ))}
          </div>
        )}
      </Carte>

      <Modale
        open={scheduleModalOpen}
        onClose={() => setScheduleModalOpen(false)}
        title={rp.planifierEnvoi}
        subtitle="Configurer un envoi automatique récurrent par courriel"
        maxWidthClass="max-w-lg"
      >
        <form
          noValidate
          onSubmit={async (e) => {
            e.preventDefault();
            setSchedError(null);
            const emailNet = schedEmail.trim().toLowerCase();
            if (!schedTitle.trim()) {
              setSchedError('Veuillez saisir un intitulé pour ce rapport planifié.');
              return;
            }
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNet)) {
              setSchedError('Veuillez saisir une adresse e-mail de destinataire valide.');
              return;
            }
            setSchedSaving(true);
            try {
              const res = await clientApi.creerRapportPlanifie({
                reportType: schedType,
                reportTitle: schedTitle.trim(),
                recipientEmail: emailNet,
                frequency: schedFreq,
                formatExport: schedFormat,
              });
              if (!res.ok || !res.schedule) {
                setSchedError(res.error || 'Impossible d’enregistrer la planification.');
                return;
              }
              definirRapportsPlanifies([res.schedule, ...(company.reportSchedules || [])]);
              afficherNotification({
                title: rp.envoiPlanifieTitre,
                description: t('rapports.envoiPlanifieDesc', '', {
                  tab: schedTitle.trim(),
                  email: emailNet,
                }),
                variant: 'succes',
              });
              setScheduleModalOpen(false);
            } finally {
              setSchedSaving(false);
            }
          }}
          className="space-y-3.5 text-xs"
        >
          {schedError && (
            <p
              role="alert"
              className="p-2.5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300"
            >
              {schedError}
            </p>
          )}
          <div>
            <label htmlFor="sched-title" className="block font-semibold mb-1">
              Intitulé du rapport
            </label>
            <input
              id="sched-title"
              value={schedTitle}
              onChange={(e) => {
                setSchedTitle(e.target.value);
                if (schedError) setSchedError(null);
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label htmlFor="sched-email" className="block font-semibold mb-1">
              Destinataire (e-mail)
            </label>
            <input
              id="sched-email"
              type="email"
              value={schedEmail}
              onChange={(e) => {
                setSchedEmail(e.target.value);
                if (schedError) setSchedError(null);
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sched-freq" className="block font-semibold mb-1">
                Fréquence
              </label>
              <select
                id="sched-freq"
                value={schedFreq}
                onChange={(e) => setSchedFreq(e.target.value as 'hebdomadaire' | 'mensuel' | 'trimestriel')}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="hebdomadaire">Hebdomadaire</option>
                <option value="mensuel">Mensuel</option>
                <option value="trimestriel">Trimestriel</option>
              </select>
            </div>
            <div>
              <label htmlFor="sched-fmt" className="block font-semibold mb-1">
                Format d’export
              </label>
              <select
                id="sched-fmt"
                value={schedFormat}
                onChange={(e) => setSchedFormat(e.target.value as 'pdf' | 'csv' | 'xlsx')}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="pdf">PDF A4</option>
                <option value="xlsx">Excel (.xlsx)</option>
                <option value="csv">CSV</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <BoutonSecondaire type="button" onClick={() => setScheduleModalOpen(false)}>
              Annuler
            </BoutonSecondaire>
            <BoutonPrincipal type="submit" disabled={schedSaving}>
              <Mail className="w-3.5 h-3.5" />
              {schedSaving ? 'Enregistrement…' : 'Activer la planification'}
            </BoutonPrincipal>
          </div>
        </form>
      </Modale>
    </div>
  );
}
