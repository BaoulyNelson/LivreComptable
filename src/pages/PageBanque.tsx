// ============================================================================
// MODULE 3.2 — BANQUE, FLUX À CATÉGORISER, RÈGLES, RAPPROCHEMENT & IMPORT
// ============================================================================

import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  CheckCircle2,
  FileSpreadsheet,
  Link2,
  Plus,
  Printer,
  RefreshCw,
  RotateCcw,
  Split,
  XCircle,
} from 'lucide-react';
import {
  BadgeStatut,
  BoutonPrincipal,
  BoutonSecondaire,
  Carte,
  EntetePage,
  Modale,
  OngletsSegmentes,
  TableauDonnees,
} from '../composants/interface/ComposantsCommuns';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import { calculerEtatRapprochementDetaille } from '../moteur/moteurAvance';
import {
  calculerEcartRapprochement,
  calculerSoldeBancaireGrandLivreCentimes,
  identifiantSuivantMoteur,
} from '../moteur/moteurComptable';
import type { TransactionBancaire } from '../types/comptabilite';
import { analyserTableurImporte, genererPdfRapportSimple } from '../utilitaires/exportations';
import { depuisCentimes, formaterDateFr, formaterMontant, versCentimes } from '../utilitaires/monnaie';

export function PageBanque() {
  const {
    obtenirEntrepriseActive,
    activeSubTab,
    definirSousOnglet,
    definirModaleRapide,
    categoriserTransactionBancaire,
    rapprocherTransactionAvecDocument,
    ventilerTransactionBancaire,
    exclureTransactionBancaire,
    ajouterRegleBancaire,
    creerRapprochementBancaire,
    basculerPointageTransactionRapprochement,
    mettreAJourSoldeReleveRapprochement,
    finaliserRapprochement,
    rouvrirRapprochement,
    importerTransactionsBancaires,
    emettreCheque,
    afficherNotification,
  } = utiliserMagasinApplication();

  const company = obtenirEntrepriseActive();
  const tab = activeSubTab || 'flux';

  const [selectedBankId, setSelectedBankId] = useState(company.bankAccounts[0]?.id || '');
  const [txStatusFilter, setTxStatusFilter] = useState<'à_catégoriser' | 'catégorisée' | 'rapprochée' | 'toutes'>('à_catégoriser');
  const [matchTx, setMatchTx] = useState<TransactionBancaire | null>(null);
  const [splitTx, setSplitTx] = useState<TransactionBancaire | null>(null);
  const [splitLines, setSplitLines] = useState<
    { id: string; accountId: string; description: string; amount: string; taxRateId: string }[]
  >([]);
  const [newRecOpen, setNewRecOpen] = useState(false);
  const [newRecDate, setNewRecDate] = useState('2026-11-30');
  const [newRecEnding, setNewRecEnding] = useState('0');
  const [activeRecId, setActiveRecId] = useState(
    company.bankReconciliations.find((r) => r.status === 'en_cours')?.id ||
      company.bankReconciliations[0]?.id ||
      ''
  );

  // États formulaire règle bancaire
  const [ruleName, setRuleName] = useState('');
  const [ruleContains, setRuleContains] = useState('');
  const [ruleAccId, setRuleAccId] = useState('acc_6130');

  // États import CSV/Excel
  const [importHeaders, setImportHeaders] = useState<string[]>([]);
  const [importRows, setImportRows] = useState<Record<string, string>[]>([]);
  const [colDate, setColDate] = useState('');
  const [colDesc, setColDesc] = useState('');
  const [colAmount, setColAmount] = useState('');

  // États chèque
  const [checkNum, setCheckNum] = useState(`004${15 + company.checks.length}`);
  const [checkPayee, setCheckPayee] = useState('');
  const [checkAmount, setCheckAmount] = useState('');
  const [checkMemo, setCheckMemo] = useState('');

  const selectedBank = company.bankAccounts.find((b) => b.id === selectedBankId) || company.bankAccounts[0];

  const filteredTxs = useMemo(() => {
    return company.bankTransactions
      .filter((t) => t.bankAccountId === selectedBank?.id)
      .filter((t) => (txStatusFilter === 'toutes' ? true : t.status === txStatusFilter))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [company.bankTransactions, selectedBank, txStatusFilter]);

  const activeRec =
    company.bankReconciliations.find((r) => r.id === activeRecId) || company.bankReconciliations[0];

  const recCalc = useMemo(() => {
    if (!activeRec) return null;
    return calculerEcartRapprochement({
      reconciliation: activeRec,
      transactions: company.bankTransactions,
    });
  }, [activeRec, company.bankTransactions]);

  const recStatement = useMemo(() => {
    if (!activeRec) return null;
    const bank = company.bankAccounts.find((b) => b.id === activeRec.bankAccountId) || selectedBank;
    if (!bank) return null;
    return calculerEtatRapprochementDetaille({
      reconciliation: activeRec,
      bankAccount: bank,
      transactions: company.bankTransactions,
      entries: company.journalEntries,
    });
  }, [activeRec, company.bankAccounts, company.bankTransactions, company.journalEntries, selectedBank]);

  const recTransactions = useMemo(() => {
    if (!activeRec) return [];
    return company.bankTransactions
      .filter((t) => t.bankAccountId === activeRec.bankAccountId && t.status !== 'exclue')
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 60);
  }, [activeRec, company.bankTransactions]);

  const pendingCount = company.bankTransactions.filter((t) => t.status === 'à_catégoriser').length;

  const handleSimulatedBankSync = () => {
    importerTransactionsBancaires(selectedBank.id, [
      {
        date: '2026-11-22',
        description: 'DIGICEL BUSINESS FIBRE OPTIQUE NOV',
        payeeName: 'Digicel Business Haïti',
        amountCents: -18_500_00,
        currency: selectedBank.currency,
        suggestedAccountId: 'acc_6130',
        suggestedTaxRateId: 'tax_tca10',
      },
      {
        date: '2026-11-22',
        description: 'VIREMENT CLIENT HOTEL KINAM',
        payeeName: 'Hôtel Kinam Pétion-Ville',
        amountCents: 45_000_00,
        currency: selectedBank.currency,
        suggestedAccountId: 'acc_4120',
        suggestedTaxRateId: 'tax_tca10',
      },
    ]);
  };

  const handleFileImport = async (file: File) => {
    try {
      const { headers, rows } = await analyserTableurImporte(file);
      setImportHeaders(headers);
      setImportRows(rows);
      setColDate(headers.find((h) => h.toLowerCase().includes('date')) || headers[0] || '');
      setColDesc(headers.find((h) => h.toLowerCase().includes('lib') || h.toLowerCase().includes('desc')) || headers[1] || '');
      setColAmount(headers.find((h) => h.toLowerCase().includes('mont') || h.toLowerCase().includes('amount')) || headers[2] || '');
    } catch (err) {
      afficherNotification({ title: 'Erreur de lecture fichier', description: err instanceof Error ? err.message : 'Format invalide', variant: 'erreur' });
    }
  };

  const handleConfirmImport = () => {
    if (!colDate || !colDesc || !colAmount || importRows.length === 0) return;
    const mapped = importRows
      .map((r) => {
        const rawAmt = parseFloat(String(r[colAmount]).replace(/\s/g, '').replace(',', '.'));
        if (Number.isNaN(rawAmt) || rawAmt === 0) return null;
        return {
          date: r[colDate].slice(0, 10) || '2026-11-22',
          description: r[colDesc] || 'Ligne importée',
          payeeName: r[colDesc]?.split(' ')[0] || 'Tiers importé',
          amountCents: versCentimes(rawAmt),
          currency: selectedBank.currency,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    importerTransactionsBancaires(selectedBank.id, mapped);
    setImportRows([]);
    definirSousOnglet('flux');
  };

  return (
    <div className="space-y-6">
      <EntetePage
        title="Banque, caisses & rapprochement"
        subtitle="Connexion bancaire simulée · Catégorisation rapide, règles automatiques et rapprochement comptable"
        actions={
          <>
            <BoutonSecondaire onClick={handleSimulatedBankSync}>
              <RefreshCw className="w-4 h-4" />
              Synchroniser le relevé (simulé)
            </BoutonSecondaire>
            <BoutonSecondaire onClick={() => definirModaleRapide('bank_deposit')}>
              <Plus className="w-4 h-4" />
              Dépôt groupé
            </BoutonSecondaire>
            <BoutonPrincipal onClick={() => definirModaleRapide('transfer')}>
              <ArrowLeftRight className="w-4 h-4" />
              Virement interne
            </BoutonPrincipal>
          </>
        }
      />

      {/* Cartes des comptes bancaires & caisses */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {company.bankAccounts.map((bank) => {
          const glBal = calculerSoldeBancaireGrandLivreCentimes(bank, company.journalEntries);
          const pendingForBank = company.bankTransactions.filter(
            (t) => t.bankAccountId === bank.id && t.status === 'à_catégoriser'
          ).length;
          const active = bank.id === selectedBank?.id;
          return (
            <button
              key={bank.id}
              type="button"
              onClick={() => setSelectedBankId(bank.id)}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer ${
                active
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-500'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 dark:text-slate-100">{bank.name}</span>
                <span className="font-mono text-slate-400">{bank.accountNumberMasked}</span>
              </div>
              <div className="mt-2 text-xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formaterMontant(glBal, 'HTG')}
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                <span>{bank.isSimulatedConnected ? 'Flux simulé actif' : 'Caisse interne'}</span>
                <span className={pendingForBank > 0 ? 'text-amber-700 dark:text-amber-400 font-semibold' : ''}>
                  {pendingForBank} à catégoriser
                </span>
              </div>
            </button>
          );
        })}
      </div>

      <OngletsSegmentes
        activeTab={tab}
        onChange={(id) => definirSousOnglet(id)}
        tabs={[
          { id: 'flux', label: 'Flux à catégoriser', count: pendingCount },
          { id: 'rapprochement', label: 'Rapprochement bancaire' },
          { id: 'regles', label: 'Règles bancaires', count: company.bankRules.length },
          { id: 'cheques', label: 'Chèques', count: company.checks.length },
          { id: 'import', label: 'Import CSV / Excel' },
        ]}
      />

      {/* ONGLET 1 : FLUX BANCAIRE */}
      {tab === 'flux' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              {(
                [
                  ['à_catégoriser', 'À catégoriser'],
                  ['catégorisée', 'Catégorisées'],
                  ['rapprochée', 'Rapprochées'],
                  ['toutes', 'Toutes'],
                ] as const
              ).map(([st, label]) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setTxStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                    txStatusFilter === st
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <TableauDonnees
            data={filteredTxs}
            searchPlaceholder="Rechercher libellé, tiers ou référence…"
            searchFilter={(r, q) =>
              r.description.toLowerCase().includes(q) || r.payeeName.toLowerCase().includes(q)
            }
            columns={[
              {
                key: 'date',
                header: 'Date',
                sortValue: (r) => r.date,
                render: (r) => <span className="font-mono text-xs">{formaterDateFr(r.date)}</span>,
              },
              {
                key: 'desc',
                header: 'Libellé bancaire & tiers',
                sortValue: (r) => r.description,
                render: (r) => (
                  <div>
                    <div className="font-medium text-xs text-slate-900 dark:text-slate-100">{r.description}</div>
                    <div className="text-[11px] text-slate-500">{r.payeeName}</div>
                  </div>
                ),
              },
              {
                key: 'amount',
                header: 'Montant',
                align: 'right',
                sortValue: (r) => r.amountCents,
                render: (r) => (
                  <span
                    className={`font-semibold text-xs ${
                      r.amountCents >= 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    {r.amountCents >= 0 ? '+' : ''}
                    {formaterMontant(r.amountCents, r.currency)}
                  </span>
                ),
              },
              {
                key: 'cat',
                header: 'Catégorie / Suggestion',
                render: (r) => {
                  const acc = company.accounts.find((a) => a.id === (r.categoryAccountId || r.suggestedAccountId));
                  return (
                    <span className="text-xs text-slate-600 dark:text-slate-300">
                      {acc ? `${acc.code} · ${acc.name}` : 'À affecter'}
                    </span>
                  );
                },
              },
              {
                key: 'status',
                header: 'Statut',
                render: (r) => <BadgeStatut status={r.status} />,
              },
              {
                key: 'actions',
                header: 'Actions',
                align: 'right',
                render: (r) =>
                  r.status === 'à_catégoriser' ? (
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          categoriserTransactionBancaire(
                            r.id,
                            r.suggestedAccountId || (r.amountCents > 0 ? 'acc_4100' : 'acc_6140'),
                            r.suggestedTaxRateId || 'tax_tca10'
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Check className="w-3 h-3" /> Valider
                      </button>
                      <button
                        type="button"
                        onClick={() => setMatchTx(r)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs cursor-pointer"
                      >
                        <Link2 className="w-3 h-3" /> Rapprocher
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const half = Math.floor(Math.abs(r.amountCents) / 2);
                          const rest = Math.abs(r.amountCents) - half;
                          setSplitLines([
                            {
                              id: identifiantSuivantMoteur('sp'),
                              accountId: r.suggestedAccountId || (r.amountCents > 0 ? 'acc_4100' : 'acc_6140'),
                              description: `${r.description} (Part 1)`,
                              amount: String(depuisCentimes(half)),
                              taxRateId: r.suggestedTaxRateId || 'tax_tca10',
                            },
                            {
                              id: identifiantSuivantMoteur('sp'),
                              accountId: r.amountCents > 0 ? 'acc_4120' : 'acc_6130',
                              description: `${r.description} (Part 2)`,
                              amount: String(depuisCentimes(rest)),
                              taxRateId: 'tax_exonere',
                            },
                          ]);
                          setSplitTx(r);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs cursor-pointer"
                      >
                        <Split className="w-3 h-3" /> Ventiler
                      </button>
                      <button
                        type="button"
                        onClick={() => exclureTransactionBancaire(r.id)}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        title="Exclure"
                      >
                        <XCircle className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <span className="text-[11px] text-slate-400">Comptabilisée</span>
                  ),
              },
            ]}
          />
        </div>
      )}

      {/* ONGLET 2 : RAPPROCHEMENT BANCAIRE COMPLET */}
      {tab === 'rapprochement' && activeRec && recCalc && (
        <div className="space-y-4">
          <Carte>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={activeRec.id}
                  onChange={(e) => setActiveRecId(e.target.value)}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {company.bankReconciliations.map((r) => (
                    <option key={r.id} value={r.id}>
                      Relevé du {formaterDateFr(r.statementDate)} ({r.status === 'clôturé' ? 'Clôturé' : 'En cours'})
                    </option>
                  ))}
                </select>
                <BadgeStatut status={activeRec.status} />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <BoutonSecondaire
                  onClick={() => {
                    setNewRecEnding(String(depuisCentimes(calculerSoldeBancaireGrandLivreCentimes(selectedBank, company.journalEntries))));
                    setNewRecOpen(true);
                  }}
                >
                  <Plus className="w-3.5 h-3.5" /> Nouveau rapprochement
                </BoutonSecondaire>
                {activeRec.status === 'en_cours' ? (
                  <BoutonPrincipal
                    disabled={!recCalc.isReadyToClose}
                    onClick={() => finaliserRapprochement(activeRec.id)}
                  >
                    <CheckCircle2 className="w-4 h-4" /> Finaliser le rapprochement
                  </BoutonPrincipal>
                ) : (
                  <BoutonSecondaire onClick={() => rouvrirRapprochement(activeRec.id)}>
                    <RotateCcw className="w-4 h-4" /> Annuler / Réouvrir
                  </BoutonSecondaire>
                )}
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3 pt-4 border-t border-slate-200 dark:border-slate-800 text-xs">
              <div>
                <div className="text-slate-500">Solde d'ouverture</div>
                <div className="mt-1 font-mono font-bold text-sm tabular-nums">
                  {formaterMontant(activeRec.openingBalanceCents, 'HTG')}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Solde final du relevé bancaire</div>
                {activeRec.status === 'en_cours' ? (
                  <input
                    type="number"
                    step="0.01"
                    value={depuisCentimes(activeRec.statementEndingBalanceCents)}
                    onChange={(e) =>
                      mettreAJourSoldeReleveRapprochement(activeRec.id, versCentimes(parseFloat(e.target.value) || 0))
                    }
                    className="mt-1 w-44 px-2 py-1 font-mono font-bold text-sm rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                ) : (
                  <div className="mt-1 font-mono font-bold text-sm tabular-nums">
                    {formaterMontant(activeRec.statementEndingBalanceCents, 'HTG')}
                  </div>
                )}
              </div>
              <div>
                <div className="text-slate-500">Solde pointé ({activeRec.clearedTransactionIds.length} lignes)</div>
                <div className="mt-1 font-mono font-bold text-sm tabular-nums">
                  {formaterMontant(recCalc.computedClearedBalanceCents, 'HTG')}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Écart en temps réel</div>
                <div
                  className={`mt-1 font-mono font-bold text-sm tabular-nums ${
                    recCalc.differenceCents === 0 ? 'text-emerald-600' : 'text-red-600'
                  }`}
                >
                  {formaterMontant(recCalc.differenceCents, 'HTG')}
                </div>
              </div>
            </div>
          </Carte>

          <TableauDonnees
            data={recTransactions}
            pageSize={15}
            columns={[
              {
                key: 'check',
                header: 'Pointé',
                align: 'center',
                render: (t) => (
                  <input
                    type="checkbox"
                    disabled={activeRec.status === 'clôturé'}
                    checked={activeRec.clearedTransactionIds.includes(t.id)}
                    onChange={() => basculerPointageTransactionRapprochement(activeRec.id, t.id)}
                    className="rounded border-slate-300 text-emerald-600"
                  />
                ),
              },
              {
                key: 'date',
                header: 'Date',
                render: (t) => <span className="font-mono text-xs">{formaterDateFr(t.date)}</span>,
              },
              {
                key: 'desc',
                header: 'Opération',
                render: (t) => (
                  <div>
                    <div className="text-xs font-medium">{t.description}</div>
                    <div className="text-[11px] text-slate-400">{t.payeeName}</div>
                  </div>
                ),
              },
              {
                key: 'amt',
                header: 'Montant',
                align: 'right',
                render: (t) => (
                  <span className={t.amountCents >= 0 ? 'text-emerald-600 font-semibold' : ''}>
                    {formaterMontant(t.amountCents, t.currency)}
                  </span>
                ),
              },
            ]}
          />

          {recStatement && (
            <Carte
              title="État de rapprochement bancaire détaillé"
              subtitle={`Réconciliation relevé du ${formaterDateFr(activeRec.statementDate)} ↔ Grand livre comptable`}
              action={
                <BoutonSecondaire
                  onClick={() =>
                    genererPdfRapportSimple({
                      title: `État de rapprochement bancaire — ${formaterDateFr(activeRec.statementDate)}`,
                      subtitle: selectedBank.name,
                      companyName: company.settings.name,
                      columns: ['Rubrique', 'Montant (HTG)'],
                      rows: [
                        ['Solde relevé bancaire final', formaterMontant(activeRec.statementEndingBalanceCents, 'HTG')],
                        ['+ Dépôts en transit non pointés', formaterMontant(recStatement.depositsInTransitCents, 'HTG')],
                        ['- Chèques & retraits en circulation', formaterMontant(-recStatement.outstandingWithdrawalsCents, 'HTG')],
                        ['= Solde bancaire rapproché ajusté', formaterMontant(recStatement.adjustedBankBalanceCents, 'HTG')],
                        ['Solde comptable Grand Livre', formaterMontant(recStatement.glBalanceCents, 'HTG')],
                        ['Écart résiduel', formaterMontant(recStatement.bookVarianceCents, 'HTG')],
                      ],
                    })
                  }
                >
                  <Printer className="w-3.5 h-3.5" /> Imprimer état
                </BoutonSecondaire>
              }
            >
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                <div className="space-y-1.5">
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">Solde final relevé bancaire</span>
                    <span className="font-mono font-semibold">{formaterMontant(activeRec.statementEndingBalanceCents, 'HTG')}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">+ Dépôts en transit ({recStatement.depositsInTransit.length})</span>
                    <span className="font-mono text-emerald-600">+{formaterMontant(recStatement.depositsInTransitCents, 'HTG')}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">− Retraits / chèques en circulation ({recStatement.outstandingWithdrawals.length})</span>
                    <span className="font-mono text-red-600">−{formaterMontant(recStatement.outstandingWithdrawalsCents, 'HTG')}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-t border-slate-200 dark:border-slate-800 font-bold">
                    <span>= Solde bancaire ajusté</span>
                    <span className="font-mono">{formaterMontant(recStatement.adjustedBankBalanceCents, 'HTG')}</span>
                  </div>
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">Total encaissements pointés</span>
                    <span className="font-mono">{formaterMontant(recStatement.clearedDepositsCents, 'HTG')}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">Total décaissements pointés</span>
                    <span className="font-mono">{formaterMontant(recStatement.clearedWithdrawalsCents, 'HTG')}</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">Solde comptable Grand Livre</span>
                    <span className="font-mono font-semibold">{formaterMontant(recStatement.glBalanceCents, 'HTG')}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-t border-slate-200 dark:border-slate-800 font-bold">
                    <span>Écart relevé ajusté vs Grand Livre</span>
                    <span className={`font-mono ${recStatement.bookVarianceCents === 0 ? 'text-emerald-600' : 'text-amber-600'}`}>
                      {formaterMontant(recStatement.bookVarianceCents, 'HTG')}
                    </span>
                  </div>
                </div>
              </div>
            </Carte>
          )}
        </div>
      )}

      {/* ONGLET 3 : RÈGLES BANCAIRES */}
      {tab === 'regles' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Carte className="lg:col-span-4" title="Nouvelle règle automatique">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!ruleName || !ruleContains) return;
                ajouterRegleBancaire({
                  id: identifiantSuivantMoteur('br'),
                  name: ruleName,
                  priority: company.bankRules.length + 1,
                  direction: 'les_deux',
                  matchField: 'description',
                  matchOperator: 'contient',
                  matchValue: ruleContains,
                  assignAccountId: ruleAccId,
                  assignTaxRateId: 'tax_tca10',
                  autoApply: false,
                  isActive: true,
                });
                setRuleName('');
                setRuleContains('');
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-semibold mb-1">Nom de la règle</label>
                <input required value={ruleName} onChange={(e) => setRuleName(e.target.value)} placeholder="Ex : Carburant Total" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Si le libellé contient</label>
                <input required value={ruleContains} onChange={(e) => setRuleContains(e.target.value)} placeholder="Ex : TOTALENERGIES" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Affecter au compte</label>
                <select value={ruleAccId} onChange={(e) => setRuleAccId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {company.accounts.filter((a) => a.nature === 'charges' || a.nature === 'produits').map((a) => (
                    <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                  ))}
                </select>
              </div>
              <BoutonPrincipal type="submit" className="w-full">Créer la règle</BoutonPrincipal>
            </form>
          </Carte>

          <div className="lg:col-span-8">
            <TableauDonnees
              data={company.bankRules}
              columns={[
                { key: 'name', header: 'Règle', render: (r) => <span className="font-semibold text-xs">{r.name}</span> },
                { key: 'cond', header: 'Condition', render: (r) => <span className="font-mono text-xs">Libellé contient « {r.matchValue} »</span> },
                {
                  key: 'acc',
                  header: 'Compte cible',
                  render: (r) => {
                    const a = company.accounts.find((x) => x.id === r.assignAccountId);
                    return <span className="text-xs">{a ? `${a.code} ${a.name}` : '—'}</span>;
                  },
                },
                { key: 'st', header: 'Statut', render: (r) => <BadgeStatut status={r.isActive ? 'actif' : 'brouillon'} /> },
              ]}
            />
          </div>
        </div>
      )}

      {/* ONGLET 4 : CHÈQUES */}
      {tab === 'cheques' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Carte className="lg:col-span-4" title="Émettre un chèque">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = emettreCheque({
                  checkNumber: checkNum,
                  bankAccountId: selectedBank.id,
                  date: '2026-11-22',
                  payeeName: checkPayee,
                  amountCents: versCentimes(parseFloat(checkAmount) || 0),
                  memo: checkMemo || 'Règlement par chèque',
                });
                if (res.ok) {
                  setCheckPayee('');
                  setCheckAmount('');
                  setCheckMemo('');
                }
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-semibold mb-1">Numéro de chèque</label>
                <input required value={checkNum} onChange={(e) => setCheckNum(e.target.value)} className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Bénéficiaire</label>
                <input required value={checkPayee} onChange={(e) => setCheckPayee(e.target.value)} placeholder="Nom du bénéficiaire" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Montant ({selectedBank.currency})</label>
                <input required type="number" step="0.01" value={checkAmount} onChange={(e) => setCheckAmount(e.target.value)} className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Motif</label>
                <input value={checkMemo} onChange={(e) => setCheckMemo(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <BoutonPrincipal type="submit" className="w-full">Émettre & comptabiliser</BoutonPrincipal>
            </form>
          </Carte>
          <div className="lg:col-span-8">
            <TableauDonnees
              data={company.checks}
              columns={[
                { key: 'num', header: 'N° Chèque', render: (c) => <span className="font-mono font-semibold text-xs">{c.checkNumber}</span> },
                { key: 'date', header: 'Date', render: (c) => <span className="font-mono text-xs">{formaterDateFr(c.date)}</span> },
                { key: 'payee', header: 'Bénéficiaire', render: (c) => <span className="text-xs font-medium">{c.payeeName}</span> },
                { key: 'amt', header: 'Montant', align: 'right', render: (c) => <span className="text-xs">{formaterMontant(c.amountCents, 'HTG')}</span> },
                { key: 'st', header: 'Statut', render: (c) => <BadgeStatut status={c.status} /> },
              ]}
            />
          </div>
        </div>
      )}

      {/* ONGLET 5 : IMPORT CSV / EXCEL AVEC MAPPAGE DES COLONNES */}
      {tab === 'import' && (
        <Carte
          title="Import de relevé bancaire (CSV / Excel)"
          subtitle="Importez un relevé exporté depuis votre banque et faites correspondre les colonnes."
        >
          <div className="space-y-4">
            <label className="block border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 rounded-xl p-6 text-center cursor-pointer">
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleFileImport(f);
                }}
              />
              <FileSpreadsheet className="w-7 h-7 mx-auto text-emerald-600 mb-2" />
              <div className="text-sm font-semibold">Sélectionner un fichier CSV ou Excel (.xlsx)</div>
              <div className="text-xs text-slate-500 mt-1">
                Colonnes attendues : Date, Libellé / Description, Montant (positif = crédit, négatif = débit)
              </div>
            </label>

            {importRows.length > 0 && (
              <div className="space-y-3 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                <div className="text-xs font-bold">{importRows.length} lignes détectées — Correspondance des colonnes</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block font-semibold mb-1">Colonne Date</label>
                    <select value={colDate} onChange={(e) => setColDate(e.target.value)} className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                      {importHeaders.map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Colonne Libellé</label>
                    <select value={colDesc} onChange={(e) => setColDesc(e.target.value)} className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                      {importHeaders.map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block font-semibold mb-1">Colonne Montant</label>
                    <select value={colAmount} onChange={(e) => setColAmount(e.target.value)} className="w-full px-2.5 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900">
                      {importHeaders.map((h) => <option key={h} value={h}>{h}</option>)}
                    </select>
                  </div>
                </div>
                <div className="flex justify-end">
                  <BoutonPrincipal onClick={handleConfirmImport}>
                    <Plus className="w-4 h-4" /> Importer dans {selectedBank.name}
                  </BoutonPrincipal>
                </div>
              </div>
            )}
          </div>
        </Carte>
      )}

      {/* Modale de rapprochement avec facture client ou fournisseur */}
      {matchTx && (
        <Modale
          open={true}
          onClose={() => setMatchTx(null)}
          title="Rapprocher avec un document existant"
          subtitle={`${matchTx.description} · ${formaterMontant(matchTx.amountCents, matchTx.currency)}`}
          maxWidthClass="max-w-xl"
        >
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {matchTx.amountCents > 0
              ? company.salesDocuments
                  .filter((d) => d.type === 'facture' && d.status !== 'payée' && d.status !== 'annulée' && d.status !== 'brouillon')
                  .map((inv) => {
                    const cust = company.customers.find((c) => c.id === inv.customerId);
                    const open = Math.max(0, inv.totalCents - (inv.withholdingCents || 0) - inv.paidCents);
                    return (
                      <div key={inv.id} className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
                        <div>
                          <div className="font-mono font-bold">{inv.number} — {cust?.name}</div>
                          <div className="text-slate-500">Reste dû : {formaterMontant(open, inv.currency)}</div>
                        </div>
                        <BoutonPrincipal
                          onClick={() => {
                            rapprocherTransactionAvecDocument(matchTx.id, 'facture', inv.id);
                            setMatchTx(null);
                          }}
                        >
                          Rapprocher
                        </BoutonPrincipal>
                      </div>
                    );
                  })
              : company.purchaseDocuments
                  .filter(
                    (b) =>
                      b.type === 'facture_fournisseur' &&
                      b.status !== 'payée' &&
                      b.status !== 'annulée' &&
                      b.status !== 'à_approuver' &&
                      b.status !== 'brouillon'
                  )
                  .map((bill) => {
                    const vend = company.vendors.find((v) => v.id === bill.vendorId);
                    const open = Math.max(0, bill.totalCents - (bill.withholdingCents || 0) - bill.paidCents);
                    return (
                      <div key={bill.id} className="flex items-center justify-between p-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs">
                        <div>
                          <div className="font-mono font-bold">{bill.number} — {vend?.name}</div>
                          <div className="text-slate-500">Reste à payer : {formaterMontant(open, bill.currency)}</div>
                        </div>
                        <BoutonPrincipal
                          onClick={() => {
                            rapprocherTransactionAvecDocument(matchTx.id, 'facture_fournisseur', bill.id);
                            setMatchTx(null);
                          }}
                        >
                          Rapprocher
                        </BoutonPrincipal>
                      </div>
                    );
                  })}
          </div>
        </Modale>
      )}

      {/* Modale de ventilation multi-lignes (Split bancaire) */}
      {splitTx && (() => {
        const targetAbsCents = Math.abs(splitTx.amountCents);
        const allocatedCents = splitLines.reduce((s, l) => s + versCentimes(parseFloat(l.amount) || 0), 0);
        const remainingCents = targetAbsCents - allocatedCents;

        return (
          <Modale
            open={true}
            onClose={() => setSplitTx(null)}
            title="Ventiler la transaction bancaire (Split)"
            subtitle={`${splitTx.description} · Montant total à répartir : ${formaterMontant(targetAbsCents, splitTx.currency)}`}
            maxWidthClass="max-w-3xl"
          >
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const res = ventilerTransactionBancaire({
                  txId: splitTx.id,
                  splits: splitLines.map((l) => ({
                    accountId: l.accountId,
                    description: l.description,
                    amountCents: versCentimes(parseFloat(l.amount) || 0),
                    taxRateId: l.taxRateId,
                  })),
                });
                if (res.ok) setSplitTx(null);
              }}
              className="space-y-3 text-xs"
            >
              <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
                <table className="w-full">
                  <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <tr>
                      <th className="px-2 py-2 text-left">Compte</th>
                      <th className="px-2 py-2 text-left">Libellé</th>
                      <th className="px-2 py-2 text-left">Taxe</th>
                      <th className="px-2 py-2 text-right">Montant</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {splitLines.map((sp) => (
                      <tr key={sp.id}>
                        <td className="p-1.5">
                          <select
                            value={sp.accountId}
                            onChange={(e) =>
                              setSplitLines((prev) => prev.map((x) => (x.id === sp.id ? { ...x, accountId: e.target.value } : x)))
                            }
                            className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            {company.accounts
                              .filter((a) => a.nature === 'charges' || a.nature === 'produits' || a.nature === 'actif')
                              .map((a) => (
                                <option key={a.id} value={a.id}>{a.code} {a.name}</option>
                              ))}
                          </select>
                        </td>
                        <td className="p-1.5">
                          <input
                            value={sp.description}
                            onChange={(e) =>
                              setSplitLines((prev) => prev.map((x) => (x.id === sp.id ? { ...x, description: e.target.value } : x)))
                            }
                            className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                        </td>
                        <td className="p-1.5">
                          <select
                            value={sp.taxRateId}
                            onChange={(e) =>
                              setSplitLines((prev) => prev.map((x) => (x.id === sp.id ? { ...x, taxRateId: e.target.value } : x)))
                            }
                            className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            {company.taxRates.map((t) => (
                              <option key={t.id} value={t.id}>{t.code}</option>
                            ))}
                          </select>
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="0.01"
                            value={sp.amount}
                            onChange={(e) =>
                              setSplitLines((prev) => prev.map((x) => (x.id === sp.id ? { ...x, amount: e.target.value } : x)))
                            }
                            className="w-28 px-2 py-1 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <BoutonSecondaire
                  onClick={() =>
                    setSplitLines((prev) => [
                      ...prev,
                      {
                        id: identifiantSuivantMoteur('sp'),
                        accountId: 'acc_6140',
                        description: splitTx.description,
                        amount: String(depuisCentimes(Math.max(0, remainingCents))),
                        taxRateId: 'tax_exonere',
                      },
                    ])
                  }
                >
                  <Plus className="w-3.5 h-3.5" /> Ajouter ligne
                </BoutonSecondaire>

                <div className={`font-mono font-bold ${remainingCents === 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                  Reste à répartir : {formaterMontant(remainingCents, splitTx.currency)}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <BoutonSecondaire onClick={() => setSplitTx(null)}>Annuler</BoutonSecondaire>
                <BoutonPrincipal type="submit" disabled={remainingCents !== 0}>
                  Comptabiliser la ventilation
                </BoutonPrincipal>
              </div>
            </form>
          </Modale>
        );
      })()}

      {/* Modale nouveau rapprochement bancaire */}
      {newRecOpen && (
        <Modale open={true} onClose={() => setNewRecOpen(false)} title={`Nouveau rapprochement — ${selectedBank.name}`} maxWidthClass="max-w-md">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              creerRapprochementBancaire({
                bankAccountId: selectedBank.id,
                statementDate: newRecDate,
                endingBalanceCents: versCentimes(parseFloat(newRecEnding) || 0),
              });
              setNewRecOpen(false);
            }}
            className="space-y-3 text-xs"
          >
            <div>
              <label className="block font-semibold mb-1">Date de clôture du relevé</label>
              <input type="date" required value={newRecDate} onChange={(e) => setNewRecDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Solde final du relevé ({selectedBank.currency})</label>
              <input type="number" step="0.01" required value={newRecEnding} onChange={(e) => setNewRecEnding(e.target.value)} className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <BoutonSecondaire onClick={() => setNewRecOpen(false)}>Annuler</BoutonSecondaire>
              <BoutonPrincipal type="submit">Ouvrir la session</BoutonPrincipal>
            </div>
          </form>
        </Modale>
      )}
    </div>
  );
}
