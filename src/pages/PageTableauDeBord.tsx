// ============================================================================
// MODULE 3.1 — TABLEAU DE BORD DE PILOTAGE FINANCIER
// Tous les chiffres proviennent directement du grand livre et des documents.
// ============================================================================

import React, { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Landmark,
  Plus,
  Receipt,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BoutonPrincipal,
  BoutonSecondaire,
  BadgeStatut,
  Carte,
  CarteStatistique,
  EntetePage,
} from '../composants/interface/ComposantsCommuns';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import {
  calculerBalanceGenerale,
  calculerBilan,
  calculerCompteResultat,
  calculerSyntheseTaxes,
} from '../moteur/moteurComptable';
import {
  convertirCentimesVersBase,
  depuisCentimes,
  formaterDateFr,
  formaterMontant,
  formaterMontantCompact,
} from '../utilitaires/monnaie';

const COULEURS_GRAPHIQUES = ['#059669', '#0284c7', '#d97706', '#6366f1', '#dc2626', '#64748b'];

export function PageTableauDeBord() {
  const {
    obtenirEntrepriseActive,
    definirRoute,
    definirModaleRapide,
    definirAssistantOuvert,
    definirCompteDetailId,
  } = utiliserMagasinApplication();
  const company = obtenirEntrepriseActive();

  // Calculs comptables en direct à partir du grand livre
  const kpis = useMemo(() => {
    const tb = calculerBalanceGenerale(company.accounts, company.journalEntries, { endDate: '2026-11-22' });
    const cashCents = tb.rows
      .filter((r) => r.type === 'banque_caisse')
      .reduce((s, r) => s + r.netBalanceCents, 0);

    const openSales = company.salesDocuments.filter(
      (d) =>
        d.type === 'facture' &&
        d.status !== 'payée' &&
        d.status !== 'annulée' &&
        d.status !== 'brouillon'
    );
    const unpaidCents = openSales.reduce(
      (s, d) =>
        s +
        convertirCentimesVersBase(
          Math.max(0, d.totalCents - (d.withholdingCents || 0) - d.paidCents),
          d.exchangeRate || 1
        ),
      0
    );
    const overdueCount = openSales.filter((d) => d.status === 'en_retard').length;

    const monthPnl = calculerCompteResultat(company.accounts, company.journalEntries, '2026-11-01', '2026-11-30');
    const ytdPnl = calculerCompteResultat(company.accounts, company.journalEntries, '2026-10-01', '2026-11-30');
    const taxOct = calculerSyntheseTaxes({
      salesDocuments: company.salesDocuments,
      purchaseDocuments: company.purchaseDocuments,
      startDate: '2026-10-01',
      endDate: '2026-11-22',
    });
    const bs = calculerBilan(company.accounts, company.journalEntries, '2026-11-22');

    return {
      cashCents,
      unpaidCents,
      overdueCount,
      monthExpensesCents: monthPnl.totalExpensesCents + monthPnl.totalCogsCents,
      ytdNetIncomeCents: ytdPnl.netIncomeCents,
      ytdRevenueCents: ytdPnl.totalRevenueCents,
      tcaPayableCents: Math.max(0, taxOct.netTcaPayableCents),
      isBalanced: bs.isBalanced,
    };
  }, [company]);

  // Série 12 mois : Entrées vs Sorties (déc 2025 -> nov 2026)
  const monthlySeries = useMemo(() => {
    const months: { key: string; label: string }[] = [
      { key: '2025-12', label: 'Déc 25' },
      { key: '2026-01', label: 'Jan 26' },
      { key: '2026-02', label: 'Fév 26' },
      { key: '2026-03', label: 'Mar 26' },
      { key: '2026-04', label: 'Avr 26' },
      { key: '2026-05', label: 'Mai 26' },
      { key: '2026-06', label: 'Juin 26' },
      { key: '2026-07', label: 'Juil 26' },
      { key: '2026-08', label: 'Août 26' },
      { key: '2026-09', label: 'Sep 26' },
      { key: '2026-10', label: 'Oct 26' },
      { key: '2026-11', label: 'Nov 26' },
    ];

    let runningCash = depuisCentimes(kpis.cashCents) - 1_200_000;
    return months.map((m) => {
      const pnl = calculerCompteResultat(
        company.accounts,
        company.journalEntries,
        `${m.key}-01`,
        `${m.key}-31`
      );
      const entrees = Math.round(depuisCentimes(pnl.totalRevenueCents));
      const sorties = Math.round(depuisCentimes(pnl.totalCogsCents + pnl.totalExpensesCents));
      runningCash += entrees - sorties;
      return {
        name: m.label,
        Entrées: entrees,
        Sorties: sorties,
        Trésorerie: Math.max(0, Math.round(runningCash)),
      };
    });
  }, [company.accounts, company.journalEntries, kpis.cashCents]);

  // Projection de trésorerie à 30 / 60 / 90 jours
  const projectionSeries = useMemo(() => {
    const base = depuisCentimes(kpis.cashCents);
    const avgMonthlyNet =
      monthlySeries.slice(-4).reduce((s, m) => s + (m.Entrées - m.Sorties), 0) / 4;
    return [
      { horizon: "Aujourd'hui", solde: Math.round(base) },
      { horizon: '+30 jours', solde: Math.round(base + avgMonthlyNet * 0.9 + depuisCentimes(kpis.unpaidCents) * 0.45) },
      { horizon: '+60 jours', solde: Math.round(base + avgMonthlyNet * 1.85 + depuisCentimes(kpis.unpaidCents) * 0.65) },
      { horizon: '+90 jours', solde: Math.round(base + avgMonthlyNet * 2.8 + depuisCentimes(kpis.unpaidCents) * 0.75) },
    ];
  }, [kpis.cashCents, kpis.unpaidCents, monthlySeries]);

  // Répartition dépenses par catégorie (exercice en cours)
  const expenseCategories = useMemo(() => {
    const pnl = calculerCompteResultat(company.accounts, company.journalEntries, '2026-06-01', '2026-11-30');
    return [...pnl.expenseRows]
      .sort((a, b) => b.netBalanceCents - a.netBalanceCents)
      .slice(0, 6)
      .map((r) => ({
        name: r.name.split('—')[0].slice(0, 26),
        value: Math.round(depuisCentimes(r.netBalanceCents)),
        accountId: r.accountId,
      }));
  }, [company.accounts, company.journalEntries]);

  // Alertes opérationnelles
  const pendingBankCount = company.bankTransactions.filter((t) => t.status === 'à_catégoriser').length;
  const openBillsCount = company.purchaseDocuments.filter(
    (b) => b.type === 'facture_fournisseur' && b.status !== 'payée' && b.status !== 'annulée'
  ).length;
  const openReconciliation = company.bankReconciliations.find((r) => r.status === 'en_cours');
  const recentAudit = company.auditLogs.slice(0, 6);

  return (
    <div className="space-y-6">
      <EntetePage
        title="Tableau de bord financier"
        subtitle={`${company.settings.name} · Exercice ${company.settings.fiscalYearLabel} · Grand livre ${
          kpis.isBalanced ? 'équilibré' : 'à vérifier'
        }`}
        actions={
          <>
            <BoutonSecondaire onClick={() => definirAssistantOuvert(true)}>
              <Sparkles className="w-4 h-4 text-emerald-600" />
              Assistant financier
            </BoutonSecondaire>
            <BoutonSecondaire onClick={() => definirModaleRapide('expense')}>
              <Receipt className="w-4 h-4" />
              Saisir une dépense
            </BoutonSecondaire>
            <BoutonPrincipal onClick={() => definirModaleRapide('invoice')}>
              <Plus className="w-4 h-4" />
              Nouvelle facture
            </BoutonPrincipal>
          </>
        }
      />

      {/* 5 Cartes KPI principales */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <CarteStatistique
          label="Trésorerie disponible"
          value={formaterMontantCompact(kpis.cashCents, 'HTG')}
          meta={`${company.bankAccounts.length} comptes & caisses`}
          tone="positive"
          onClick={() => definirRoute('banque')}
        />
        <CarteStatistique
          label="Factures impayées"
          value={formaterMontantCompact(kpis.unpaidCents, 'HTG')}
          meta={`${kpis.overdueCount} facture(s) en retard`}
          tone={kpis.overdueCount > 0 ? 'danger' : 'neutral'}
          onClick={() => definirRoute('ventes', 'factures')}
        />
        <CarteStatistique
          label="Dépenses & CMV (Nov.)"
          value={formaterMontantCompact(kpis.monthExpensesCents, 'HTG')}
          meta={`${openBillsCount} facture(s) fournisseur à régler`}
          onClick={() => definirRoute('depenses')}
        />
        <CarteStatistique
          label="Bénéfice net (Exercice)"
          value={formaterMontantCompact(kpis.ytdNetIncomeCents, 'HTG')}
          meta={`CA cumulé : ${formaterMontantCompact(kpis.ytdRevenueCents, 'HTG')}`}
          tone={kpis.ytdNetIncomeCents >= 0 ? 'positive' : 'danger'}
          onClick={() => definirRoute('rapports')}
        />
        <CarteStatistique
          label="TCA à reverser (Oct-Nov)"
          value={formaterMontantCompact(kpis.tcaPayableCents, 'HTG')}
          meta="Échéance DGI le 15 du mois"
          tone="warning"
          onClick={() => definirRoute('taxes')}
        />
      </div>

      {/* Graphiques principaux : Entrées vs Sorties (12 mois) & Projection trésorerie */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Carte
          className="lg:col-span-8"
          title="Produits et charges sur 12 mois"
          subtitle="Calculés mensuellement à partir des écritures validées (en HTG)"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlySeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => `${Math.round(v / 1000)}k`}
                />
                <Tooltip
                  formatter={(value) => formaterMontant(Number(value) * 100, 'HTG')}
                  contentStyle={{ fontSize: 12, borderRadius: 8 }}
                />
                <Bar dataKey="Entrées" fill="#059669" radius={[4, 4, 0, 0]} />
                <Bar dataKey="Sorties" fill="#94a3b8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Carte>

        <Carte
          className="lg:col-span-4"
          title="Projection de trésorerie"
          subtitle="Horizon 30 / 60 / 90 jours (simulation)"
        >
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={projectionSeries} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="horizon" tick={{ fontSize: 11 }} />
                <YAxis
                  tick={{ fontSize: 11 }}
                  tickFormatter={(v) => `${(v / 1_000_000).toFixed(1)}M`}
                />
                <Tooltip
                  formatter={(value) => formaterMontant(Number(value) * 100, 'HTG')}
                  contentStyle={{ fontSize: 12, borderRadius: 8 }}
                />
                <Area
                  type="monotone"
                  dataKey="solde"
                  name="Trésorerie projetée"
                  stroke="#059669"
                  fill="#059669"
                  fillOpacity={0.15}
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Carte>
      </div>

      {/* Ligne inférieure : Dépenses par catégorie + Alertes & Tâches + Activité récente */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Carte
          className="lg:col-span-4"
          title="Principaux postes de charges (6 mois)"
          subtitle="Cliquez sur un poste pour forer dans le grand livre"
        >
          {expenseCategories.length === 0 ? (
            <div className="py-16 text-center text-xs text-slate-500 dark:text-slate-400">
              Aucune charge comptabilisée sur les 6 derniers mois.
            </div>
          ) : (
            <>
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={expenseCategories}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={45}
                      outerRadius={75}
                      paddingAngle={2}
                    >
                      {expenseCategories.map((entry, idx) => (
                        <Cell
                          key={entry.accountId}
                          fill={COULEURS_GRAPHIQUES[idx % COULEURS_GRAPHIQUES.length]}
                          className="cursor-pointer"
                          onClick={() => definirCompteDetailId(entry.accountId)}
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => formaterMontant(Number(value) * 100, 'HTG')} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 space-y-1.5 text-xs">
                {expenseCategories.map((ec, idx) => (
                  <button
                    key={ec.accountId}
                    type="button"
                    onClick={() => definirCompteDetailId(ec.accountId)}
                    className="w-full flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-800/60 px-2 py-1 rounded cursor-pointer"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: COULEURS_GRAPHIQUES[idx % COULEURS_GRAPHIQUES.length] }}
                      />
                      <span className="truncate">{ec.name}</span>
                    </span>
                    <span className="font-mono tabular-nums font-medium">
                      {formaterMontantCompact(ec.value * 100, 'HTG')}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </Carte>

        <Carte
          className="lg:col-span-4"
          title="Alertes & tâches prioritaires"
          subtitle="Actions recommandées aujourd'hui"
        >
          <div className="space-y-2.5 text-xs">
            <button
              type="button"
              onClick={() => definirRoute('banque')}
              className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-emerald-500 flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="flex items-start gap-2.5">
                <Landmark className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">{pendingBankCount} transactions bancaires à catégoriser</div>
                  <div className="text-slate-500">Suggestions automatiques prêtes</div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => definirRoute('ventes')}
              className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-emerald-500 flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">{kpis.overdueCount} factures clients en retard</div>
                  <div className="text-slate-500">Relancer ou enregistrer les encaissements</div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>

            {openReconciliation && (
              <button
                type="button"
                onClick={() => definirRoute('banque', 'rapprochement')}
                className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-emerald-500 flex items-center justify-between gap-2 cursor-pointer"
              >
                <div className="flex items-start gap-2.5">
                  <TrendingUp className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
                  <div>
                    <div className="font-semibold">Rapprochement Unibank en cours</div>
                    <div className="text-slate-500">Relevé du {formaterDateFr(openReconciliation.statementDate)} à finaliser</div>
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
              </button>
            )}

            <button
              type="button"
              onClick={() => definirRoute('taxes')}
              className="w-full text-left p-3 rounded-lg border border-slate-200 dark:border-slate-800 hover:border-emerald-500 flex items-center justify-between gap-2 cursor-pointer"
            >
              <div className="flex items-start gap-2.5">
                <Receipt className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">Déclaration TCA d'Octobre préparée</div>
                  <div className="text-slate-500">Solde estimé : {formaterMontant(kpis.tcaPayableCents, 'HTG')}</div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
            </button>
          </div>
        </Carte>

        <Carte
          className="lg:col-span-4"
          title="Activité récente & piste d'audit"
          action={
            <button
              type="button"
              onClick={() => definirRoute('utilisateurs')}
              className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              Voir tout
            </button>
          }
        >
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {recentAudit.length === 0 ? (
              <div className="py-8 text-center text-slate-500 dark:text-slate-400">
                Aucune activité enregistrée pour le moment.
              </div>
            ) : (
              recentAudit.map((log) => (
                <div key={log.id} className="py-2.5 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                      {log.entityType} · <span className="font-mono">{log.entityLabel}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 truncate">
                      {log.userName} · {formaterDateFr(log.timestamp)}
                    </div>
                  </div>
                  <BadgeStatut status={log.action === 'extourne' ? 'extournée' : 'validée'} />
                </div>
              ))
            )}
          </div>
        </Carte>
      </div>
    </div>
  );
}
