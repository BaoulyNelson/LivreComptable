// ============================================================================
// MODULE 3.5 — COMPTABILITÉ, PLAN COMPTABLE, JOURNAL, CLÔTURE, IMMOS, BUDGETS & STOCKS
// ============================================================================

import React, { useMemo, useState } from 'react';
import {
  Lock,
  Plus,
  RotateCcw,
  Unlock,
} from 'lucide-react';
import {
  PanneauBudgetsEtPrevisionnel,
  PanneauStocksAvances,
} from '../composants/comptabilite/SectionStocksEtBudgets';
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
import {
  calculerBalanceGenerale,
  calculerCompteResultat,
  identifiantSuivantMoteur,
} from '../moteur/moteurComptable';
import type { CompteComptable, NatureCompte, TypeCompte } from '../types/comptabilite';
import { formaterDateFr, formaterMontant, versCentimes } from '../utilitaires/monnaie';

export function PageComptabilite() {
  const {
    obtenirEntrepriseActive,
    activeSubTab,
    definirSousOnglet,
    definirModaleRapide,
    definirCompteDetailId,
    extournerEcriture,
    basculerVerrouillagePeriode,
    enregistrerCompte,
    executerAmortissementImmobilisation,
    cederImmobilisation,
    ajusterStockProduit,
  } = utiliserMagasinApplication();

  const company = obtenirEntrepriseActive();
  const tab = activeSubTab || 'plan';

  const [journalFilter, setJournalFilter] = useState<string>('tous');
  const [newAccModal, setNewAccModal] = useState(false);
  const [accCode, setAccCode] = useState('');
  const [accName, setAccName] = useState('');
  const [accNature, setAccNature] = useState<NatureCompte>('charges');

  const [stockAdjustTarget, setStockAdjustTarget] = useState<string | null>(null);
  const [stockDelta, setStockDelta] = useState('5');
  const [stockReason, setStockReason] = useState('Inventaire physique');

  const [disposeTargetId, setDisposeTargetId] = useState<string | null>(null);
  const [disposalDate, setDisposalDate] = useState('2026-11-22');
  const [disposalAmount, setDisposalAmount] = useState('0');
  const [disposalBankId, setDisposalBankId] = useState(company.bankAccounts[0]?.id || '');

  const trialBalance = useMemo(
    () => calculerBalanceGenerale(company.accounts, company.journalEntries),
    [company.accounts, company.journalEntries]
  );

  const balanceMap = useMemo(() => {
    const m = new Map<string, number>();
    trialBalance.rows.forEach((r) => m.set(r.accountId, r.netBalanceCents));
    return m;
  }, [trialBalance]);

  const filteredEntries = useMemo(() => {
    return company.journalEntries
      .filter((e) => (journalFilter === 'tous' ? true : e.journal === journalFilter))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [company.journalEntries, journalFilter]);

  const ytdPnl = useMemo(
    () => calculerCompteResultat(company.accounts, company.journalEntries, '2026-10-01', '2026-11-30'),
    [company.accounts, company.journalEntries]
  );

  const ytdActualByAccount = useMemo(() => {
    const m = new Map<string, number>();
    [...ytdPnl.revenueRows, ...ytdPnl.cogsRows, ...ytdPnl.expenseRows].forEach((r) => {
      m.set(r.accountId, r.netBalanceCents);
    });
    return m;
  }, [ytdPnl]);

  const handleCreateAccount = (e: React.FormEvent) => {
    e.preventDefault();
    if (!accCode.trim() || !accName.trim()) return;
    const typeMap: Record<NatureCompte, TypeCompte> = {
      actif: 'actif_courant',
      passif: 'passif_courant',
      capitaux: 'capitaux_propres',
      produits: 'produits',
      charges: 'charges_exploitation',
    };
    const newAcc: CompteComptable = {
      id: identifiantSuivantMoteur('acc'),
      code: accCode.trim(),
      name: accName.trim(),
      type: typeMap[accNature],
      nature: accNature,
      normalBalance: accNature === 'actif' || accNature === 'charges' ? 'debit' : 'credit',
      currency: 'HTG',
      isActive: true,
    };
    enregistrerCompte(newAcc);
    setAccCode('');
    setAccName('');
    setNewAccModal(false);
  };

  return (
    <div className="space-y-6">
      <EntetePage
        title="Comptabilité générale"
        subtitle="Plan comptable haïtien (PCGH), journal en partie double, clôture, immobilisations, budgets et stocks"
        actions={
          <>
            <BoutonSecondaire onClick={() => setNewAccModal(true)}>
              <Plus className="w-4 h-4" /> Nouveau compte
            </BoutonSecondaire>
            <BoutonPrincipal onClick={() => definirModaleRapide('journal')}>
              <Plus className="w-4 h-4" /> Écriture manuelle
            </BoutonPrincipal>
          </>
        }
      />

      <OngletsSegmentes
        activeTab={tab}
        onChange={(id) => definirSousOnglet(id)}
        tabs={[
          { id: 'plan', label: 'Plan comptable', count: company.accounts.length },
          { id: 'journal', label: 'Journal & Grand livre', count: company.journalEntries.length },
          { id: 'balance', label: 'Balance générale' },
          { id: 'periodes', label: 'Clôture & périodes', count: company.fiscalPeriods.length },
          { id: 'immo', label: 'Immobilisations', count: company.fixedAssets.length },
          { id: 'budgets', label: 'Budgets & prévisionnel' },
          { id: 'stocks', label: 'Stocks, kits & entrepôts' },
          {
            id: 'centres',
            label: 'Classes & succursales',
            count: company.costCenters.length + (company.locations?.length || 0),
          },
        ]}
      />

      {/* 1. PLAN COMPTABLE */}
      {tab === 'plan' && (
        <TableauDonnees
          data={company.accounts}
          onRowClick={(a) => definirCompteDetailId(a.id)}
          searchPlaceholder="Rechercher par numéro de compte (ex: 4100) ou intitulé…"
          searchFilter={(a, q) => a.code.includes(q) || a.name.toLowerCase().includes(q)}
          pageSize={20}
          columns={[
            { key: 'code', header: 'Code', sortValue: (a) => a.code, render: (a) => <span className="font-mono font-bold text-xs text-emerald-700 dark:text-emerald-400">{a.code}</span> },
            { key: 'name', header: 'Intitulé du compte', sortValue: (a) => a.name, render: (a) => <span className="text-xs font-medium">{a.name}</span> },
            { key: 'nature', header: 'Classe / Nature', render: (a) => <span className="text-xs capitalize text-slate-500">{a.nature}</span> },
            { key: 'curr', header: 'Devise', render: (a) => <span className="font-mono text-xs">{a.currency}</span> },
            {
              key: 'bal',
              header: 'Solde comptable (HTG)',
              align: 'right',
              sortValue: (a) => balanceMap.get(a.id) || 0,
              render: (a) => (
                <span className="text-xs font-semibold">
                  {formaterMontant(balanceMap.get(a.id) || 0, 'HTG')}
                </span>
              ),
            },
            {
              key: 'act',
              header: 'Registre',
              align: 'right',
              render: (a) => (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    definirCompteDetailId(a.id);
                  }}
                  className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  Ouvrir
                </button>
              ),
            },
          ]}
        />
      )}

      {/* 2. JOURNAL DES OPÉRATIONS */}
      {tab === 'journal' && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5">
            {(['tous', 'VE', 'AC', 'BQ', 'PA', 'IM', 'OD', 'AN'] as const).map((j) => (
              <button
                key={j}
                type="button"
                onClick={() => setJournalFilter(j)}
                className={`px-3 py-1 rounded-md text-xs font-semibold border cursor-pointer ${
                  journalFilter === j
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                }`}
              >
                {j === 'tous' ? 'Tous journaux' : j}
              </button>
            ))}
          </div>

          <TableauDonnees
            data={filteredEntries}
            searchPlaceholder="Rechercher n° écriture, référence ou libellé…"
            searchFilter={(e, q) =>
              e.entryNumber.toLowerCase().includes(q) ||
              e.reference.toLowerCase().includes(q) ||
              e.memo.toLowerCase().includes(q)
            }
            columns={[
              { key: 'num', header: 'N° Écriture', render: (e) => <span className="font-mono font-semibold text-xs">{e.entryNumber}</span> },
              { key: 'date', header: 'Date', sortValue: (e) => e.date, render: (e) => <span className="font-mono text-xs">{formaterDateFr(e.date)}</span> },
              { key: 'j', header: 'Jnl', render: (e) => <span className="font-mono text-xs font-bold">{e.journal}</span> },
              {
                key: 'memo',
                header: 'Libellé & ventilation',
                render: (e) => (
                  <div className="text-xs">
                    <div className="font-medium">{e.memo}</div>
                    <div className="text-[11px] text-slate-400">
                      {e.lines.slice(0, 3).map((l) => `${l.accountCode} (${l.debitCents > 0 ? 'D' : 'C'})`).join(' · ')}
                    </div>
                  </div>
                ),
              },
              {
                key: 'amt',
                header: 'Total Débit = Crédit',
                align: 'right',
                render: (e) => (
                  <span className="text-xs font-semibold">
                    {formaterMontant(e.lines.reduce((s, l) => s + l.debitCents, 0), 'HTG')}
                  </span>
                ),
              },
              { key: 'st', header: 'Statut', render: (e) => <BadgeStatut status={e.status} /> },
              {
                key: 'act',
                header: 'Action',
                align: 'right',
                render: (e) =>
                  e.status === 'validée' ? (
                    <button
                      type="button"
                      onClick={() => extournerEcriture(e.id, 'Contre-passation demandée par le comptable')}
                      className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-red-600 cursor-pointer"
                      title="Annuler par écriture inverse"
                    >
                      <RotateCcw className="w-3.5 h-3.5" /> Extourner
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400">Extournée</span>
                  ),
              },
            ]}
          />
        </div>
      )}

      {/* 3. BALANCE GÉNÉRALE */}
      {tab === 'balance' && (
        <Carte
          title="Balance générale des comptes"
          subtitle={
            trialBalance.isBalanced
              ? 'Équilibre vérifié : Total Débits = Total Crédits'
              : 'Déséquilibre détecté'
          }
        >
          {trialBalance.rows.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              Aucun mouvement comptable enregistré pour cette entreprise.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 text-left">Compte</th>
                    <th className="py-2 text-right">Total Débits</th>
                    <th className="py-2 text-right">Total Crédits</th>
                    <th className="py-2 text-right">Solde Débiteur</th>
                    <th className="py-2 text-right">Solde Créditeur</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {trialBalance.rows.map((r) => (
                    <tr
                      key={r.accountId}
                      onClick={() => definirCompteDetailId(r.accountId)}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                    >
                      <td className="py-2">
                        <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400 mr-2">{r.code}</span>
                        <span>{r.name}</span>
                      </td>
                      <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(r.totalDebitCents, 'HTG', false)}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(r.totalCreditCents, 'HTG', false)}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{r.debitBalanceCents > 0 ? formaterMontant(r.debitBalanceCents, 'HTG', false) : '—'}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{r.creditBalanceCents > 0 ? formaterMontant(r.creditBalanceCents, 'HTG', false) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-300 dark:border-slate-700 font-bold">
                    <td className="py-2.5">TOTAUX GÉNÉRAUX</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(trialBalance.totalDebitCents, 'HTG')}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(trialBalance.totalCreditCents, 'HTG')}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(trialBalance.totalDebitBalanceCents, 'HTG')}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(trialBalance.totalCreditBalanceCents, 'HTG')}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Carte>
      )}

      {/* 4. CLÔTURE ET VERROUILLAGE DES PÉRIODES */}
      {tab === 'periodes' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {company.fiscalPeriods.map((fp) => (
            <Carte key={fp.id}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="font-bold text-sm">{fp.name}</div>
                  <div className="text-xs text-slate-500 font-mono mt-0.5">
                    {formaterDateFr(fp.startDate)} → {formaterDateFr(fp.endDate)}
                  </div>
                </div>
                {fp.isLocked ? (
                  <Lock className="w-5 h-5 text-red-600 shrink-0" />
                ) : (
                  <Unlock className="w-5 h-5 text-emerald-600 shrink-0" />
                )}
              </div>
              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className={fp.isLocked ? 'text-red-600 font-semibold' : 'text-emerald-600 font-semibold'}>
                  {fp.isLocked ? 'Verrouillée (toute saisie bloquée)' : 'Période ouverte'}
                </span>
                <BoutonSecondaire onClick={() => basculerVerrouillagePeriode(fp.id)}>
                  {fp.isLocked ? 'Déverrouiller' : 'Verrouiller'}
                </BoutonSecondaire>
              </div>
            </Carte>
          ))}
        </div>
      )}

      {/* 5. IMMOBILISATIONS & AMORTISSEMENTS */}
      {tab === 'immo' && (
        <TableauDonnees
          data={company.fixedAssets}
          emptyTitle="Aucune immobilisation enregistrée"
          emptyDescription="Les actifs immobilisés et plans d'amortissement apparaîtront ici."
          columns={[
            { key: 'code', header: 'Code', render: (a) => <span className="font-mono text-xs font-bold">{a.code}</span> },
            {
              key: 'name',
              header: 'Immobilisation',
              render: (a) => (
                <div>
                  <div className="text-xs font-semibold">{a.name}</div>
                  <div className="text-[11px] text-slate-400">
                    {a.category} · Méthode {a.method} ({a.usefulLifeYears} ans)
                  </div>
                </div>
              ),
            },
            { key: 'acq', header: 'Valeur brute', align: 'right', render: (a) => <span className="text-xs tabular-nums">{formaterMontant(a.acquisitionCostCents, 'HTG')}</span> },
            { key: 'acc', header: 'Amort. cumulés', align: 'right', render: (a) => <span className="text-xs text-slate-500 tabular-nums">{formaterMontant(a.accumulatedDepCents, 'HTG')}</span> },
            { key: 'vnc', header: 'VNC', align: 'right', render: (a) => <span className="text-xs font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">{formaterMontant(a.acquisitionCostCents - a.accumulatedDepCents, 'HTG')}</span> },
            { key: 'st', header: 'Statut', render: (a) => <BadgeStatut status={a.status === 'cédée' ? 'annulée' : 'actif'} /> },
            {
              key: 'act',
              header: 'Opérations',
              align: 'right',
              render: (a) =>
                a.status === 'en_service' ? (
                  <div className="flex items-center justify-end gap-1.5">
                    <BoutonSecondaire onClick={() => executerAmortissementImmobilisation(a.id, '2026-11-22')}>
                      Amortir mois
                    </BoutonSecondaire>
                    <BoutonSecondaire
                      onClick={() => {
                        setDisposeTargetId(a.id);
                        setDisposalAmount(String(Math.round((a.acquisitionCostCents - a.accumulatedDepCents) / 100)));
                        setDisposalBankId(company.bankAccounts[0]?.id || '');
                      }}
                    >
                      Céder
                    </BoutonSecondaire>
                  </div>
                ) : (
                  <span className="text-[11px] text-slate-400">Cédée le {formaterDateFr(a.disposalDate || '')}</span>
                ),
            },
          ]}
        />
      )}

      {/* 6. BUDGETS VS RÉEL & PRÉVISIONNEL 90 JOURS */}
      {tab === 'budgets' && <PanneauBudgetsEtPrevisionnel ytdActualByAccount={ytdActualByAccount} />}

      {/* 7. STOCKS, KITS & ENTREPÔTS */}
      {tab === 'stocks' && (
        <PanneauStocksAvances onSingleAdjust={(productId) => setStockAdjustTarget(productId)} />
      )}

      {/* 8. CENTRES DE COÛTS & SUCCURSALES */}
      {tab === 'centres' && (
        <div className="space-y-4">
          <Carte title="Classes & centres de coûts analytiques">
            <TableauDonnees
              data={company.costCenters}
              columns={[
                { key: 'code', header: 'Code', render: (c) => <span className="font-mono text-xs font-bold">{c.code}</span> },
                { key: 'name', header: 'Nom du centre / département', render: (c) => <span className="text-xs font-semibold">{c.name}</span> },
                { key: 'type', header: 'Type', render: (c) => <span className="text-xs capitalize">{c.type}</span> },
                { key: 'st', header: 'Statut', render: (c) => <BadgeStatut status={c.isActive ? 'actif' : 'brouillon'} /> },
              ]}
            />
          </Carte>

          <Carte title="Succursales & établissements (Multi-sites)">
            {(company.locations || []).length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500">
                Aucune succursale enregistrée. Gérez les sites depuis Automatisation & Pro.
              </div>
            ) : (
              <TableauDonnees
                data={company.locations || []}
                columns={[
                  { key: 'code', header: 'Code', render: (l) => <span className="font-mono text-xs font-bold">{l.code}</span> },
                  { key: 'name', header: 'Succursale', render: (l) => <span className="text-xs font-semibold">{l.name}</span> },
                  { key: 'city', header: 'Ville', render: (l) => <span className="text-xs">{l.city}</span> },
                  { key: 'st', header: 'Statut', render: (l) => <BadgeStatut status={l.isActive ? 'actif' : 'brouillon'} /> },
                ]}
              />
            )}
          </Carte>
        </div>
      )}

      {/* Modale nouveau compte comptable */}
      <Modale open={newAccModal} onClose={() => setNewAccModal(false)} title="Créer un compte au plan comptable" maxWidthClass="max-w-md">
        <form onSubmit={handleCreateAccount} className="space-y-3 text-xs">
          <div>
            <label className="block font-semibold mb-1">Numéro de compte *</label>
            <input required value={accCode} onChange={(e) => setAccCode(e.target.value)} placeholder="Ex : 6195" className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Intitulé *</label>
            <input required value={accName} onChange={(e) => setAccName(e.target.value)} placeholder="Ex : Frais de formation du personnel" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Nature comptable</label>
            <select value={accNature} onChange={(e) => setAccNature(e.target.value as NatureCompte)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="actif">Actif (Classe 1-3)</option>
              <option value="passif">Passif (Classe 4)</option>
              <option value="capitaux">Capitaux propres</option>
              <option value="produits">Produits (Classe 7)</option>
              <option value="charges">Charges (Classe 6)</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <BoutonSecondaire onClick={() => setNewAccModal(false)}>Annuler</BoutonSecondaire>
            <BoutonPrincipal type="submit">Créer le compte</BoutonPrincipal>
          </div>
        </form>
      </Modale>

      {/* Modale ajustement de stock */}
      {stockAdjustTarget && (
        <Modale open={true} onClose={() => setStockAdjustTarget(null)} title="Ajustement d'inventaire (avec écriture comptable)" maxWidthClass="max-w-md">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ajusterStockProduit(stockAdjustTarget, parseInt(stockDelta, 10) || 0, stockReason);
              setStockAdjustTarget(null);
            }}
            className="space-y-3 text-xs"
          >
            <div>
              <label className="block font-semibold mb-1">Variation de quantité (+ entrée / - sortie)</label>
              <input type="number" value={stockDelta} onChange={(e) => setStockDelta(e.target.value)} className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Motif</label>
              <input value={stockReason} onChange={(e) => setStockReason(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div className="flex justify-end gap-2">
              <BoutonSecondaire onClick={() => setStockAdjustTarget(null)}>Annuler</BoutonSecondaire>
              <BoutonPrincipal type="submit">Valider l'ajustement</BoutonPrincipal>
            </div>
          </form>
        </Modale>
      )}

      {/* Modale cession d'immobilisation */}
      {disposeTargetId && (
        <Modale
          open={true}
          onClose={() => setDisposeTargetId(null)}
          title="Cession / mise au rebut d'immobilisation"
          subtitle="Sort le bien du bilan, solde les amortissements cumulés et constate la plus ou moins-value (4820 / 6820)."
          maxWidthClass="max-w-md"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = cederImmobilisation({
                assetId: disposeTargetId,
                disposalDate,
                disposalAmountCents: versCentimes(parseFloat(disposalAmount) || 0),
                bankAccountId: disposalBankId,
              });
              if (res.ok) setDisposeTargetId(null);
            }}
            className="space-y-3 text-xs"
          >
            <div>
              <label className="block font-semibold mb-1">Date de cession</label>
              <input
                type="date"
                required
                value={disposalDate}
                onChange={(e) => setDisposalDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Prix de cession (HTG — 0 si mise au rebut)</label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={disposalAmount}
                onChange={(e) => setDisposalAmount(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1">Compte d'encaissement</label>
              <select
                value={disposalBankId}
                onChange={(e) => setDisposalBankId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {company.bankAccounts.map((b) => (
                  <option key={b.id} value={b.id}>{b.name} ({b.currency})</option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <BoutonSecondaire onClick={() => setDisposeTargetId(null)}>Annuler</BoutonSecondaire>
              <BoutonPrincipal type="submit">Comptabiliser la cession</BoutonPrincipal>
            </div>
          </form>
        </Modale>
      )}
    </div>
  );
}
