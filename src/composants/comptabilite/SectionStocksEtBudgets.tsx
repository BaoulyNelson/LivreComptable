// ============================================================================
// SECTIONS AVANCÉES COMPTABILITÉ : BUDGETS 12 MOIS, PRÉVISIONNEL 90 JOURS,
// STOCKS MULTI-LIGNES, ASSEMBLAGE DE KITS, ENTREPÔTS & RÉAPPROVISIONNEMENT
// ============================================================================

import React, { useMemo, useState } from 'react';
import {
  Boxes,
  Layers,
  Plus,
  ShoppingCart,
  Warehouse as IconeEntrepot,
  Wrench,
} from 'lucide-react';
import { utiliserMagasinApplication } from '../../etat/magasinApplication';
import { calculerPrevisionTresorerie90Jours } from '../../moteur/moteurAvance';
import { identifiantSuivantMoteur } from '../../moteur/moteurComptable';
import type { Entrepot, LigneBudget, Produit } from '../../types/comptabilite';
import {
  depuisCentimes,
  formaterDateFr,
  formaterMontant,
  versCentimes,
} from '../../utilitaires/monnaie';
import {
  BadgeStatut,
  BoutonPrincipal,
  BoutonSecondaire,
  Carte,
  Modale,
  TableauDonnees,
} from '../interface/ComposantsCommuns';

const LIBELLES_MOIS_FISCAUX = ['Oct', 'Nov', 'Déc', 'Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep'];

// ----------------------------------------------------------------------------
// 1. BUDGETS MENSUELS ÉDITABLES + PRÉVISIONNEL DE TRÉSORERIE 30/60/90 JOURS
// ----------------------------------------------------------------------------
export function PanneauBudgetsEtPrevisionnel({
  ytdActualByAccount,
}: {
  ytdActualByAccount: Map<string, number>;
}) {
  const { obtenirEntrepriseActive, enregistrerLigneBudget } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  const [nouveauCompteId, setNouveauCompteId] = useState(
    entreprise.accounts.find((a) => a.nature === 'charges' || a.nature === 'produits')?.id || ''
  );
  const [saisieBudgetAnnuel, setSaisieBudgetAnnuel] = useState('600000');
  const [budgetEnEdition, setBudgetEnEdition] = useState<LigneBudget | null>(null);
  const [valeursMensuelles, setValeursMensuelles] = useState<string[]>([]);
  const [scenario, setScenario] = useState<'optimiste' | 'realiste' | 'prudent' | 'personnalise'>('realiste');
  const [deltaRevenusPct, setDeltaRevenusPct] = useState<number>(10);
  const [deltaChargesPct, setDeltaChargesPct] = useState<number>(4);
  const [tauxEncaissementPct, setTauxEncaissementPct] = useState<number>(92);

  const prevision = useMemo(() => calculerPrevisionTresorerie90Jours(entreprise, '2026-11-22'), [entreprise]);

  const simulation12Mois = useMemo(() => {
    let revenusBaseCentimes = 0;
    let chargesBaseCentimes = 0;
    entreprise.accounts.forEach((acc) => {
      const val = ytdActualByAccount.get(acc.id) || 0;
      if (acc.nature === 'produits') revenusBaseCentimes += val;
      if (acc.nature === 'charges') chargesBaseCentimes += val;
    });
    // Annualisation sur 12 mois si la base YTD est issue de la période en cours (~2 mois) ou plancher démo
    const revenusAnnuelsBase = Math.max(revenusBaseCentimes * 3, versCentimes(2_400_000));
    const chargesAnnuellesBase = Math.max(chargesBaseCentimes * 3, versCentimes(1_650_000));

    const revenusProjetes = Math.round(revenusAnnuelsBase * (1 + deltaRevenusPct / 100));
    const chargesProjetees = Math.round(chargesAnnuellesBase * (1 + deltaChargesPct / 100));
    const resultatNetProjete = revenusProjetes - chargesProjetees;
    const encaissementsProjetes = Math.round(revenusProjetes * (tauxEncaissementPct / 100));
    const tresorerieFin12M = prevision.currentCashCents + encaissementsProjetes - chargesProjetees;

    return {
      revenusProjetes,
      chargesProjetees,
      resultatNetProjete,
      tresorerieFin12M,
    };
  }, [entreprise.accounts, ytdActualByAccount, deltaRevenusPct, deltaChargesPct, tauxEncaissementPct, prevision.currentCashCents]);

  const appliquerPresetScenario = (preset: 'optimiste' | 'realiste' | 'prudent') => {
    setScenario(preset);
    if (preset === 'optimiste') {
      setDeltaRevenusPct(25);
      setDeltaChargesPct(5);
      setTauxEncaissementPct(96);
    } else if (preset === 'realiste') {
      setDeltaRevenusPct(10);
      setDeltaChargesPct(4);
      setTauxEncaissementPct(92);
    } else {
      setDeltaRevenusPct(-8);
      setDeltaChargesPct(8);
      setTauxEncaissementPct(82);
    }
  };

  const gererAjoutLigneBudget = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nouveauCompteId) return;
    const totalCentimes = versCentimes(parseFloat(saisieBudgetAnnuel) || 0);
    if (totalCentimes <= 0) return;
    const tranche = Math.floor(totalCentimes / 12);
    const mois = Array.from({ length: 12 }, (_, idx) =>
      idx === 11 ? totalCentimes - tranche * 11 : tranche
    );
    enregistrerLigneBudget({
      id: identifiantSuivantMoteur('bdg'),
      fiscalYear: entreprise.settings.fiscalYearLabel,
      accountId: nouveauCompteId,
      monthlyAmountsCents: mois,
    });
  };

  const ouvrirEditeurMensuel = (b: LigneBudget) => {
    setBudgetEnEdition(b);
    setValeursMensuelles(b.monthlyAmountsCents.map((c) => String(depuisCentimes(c))));
  };

  const gererSauvegardeMois = (e: React.FormEvent) => {
    e.preventDefault();
    if (!budgetEnEdition) return;
    enregistrerLigneBudget({
      ...budgetEnEdition,
      monthlyAmountsCents: valeursMensuelles.map((v) => versCentimes(parseFloat(v) || 0)),
    });
    setBudgetEnEdition(null);
  };

  return (
    <div className="space-y-4">
      {/* Prévisionnel de trésorerie 30 / 60 / 90 jours */}
      <Carte
        title="Prévisionnel de trésorerie à 30 / 60 / 90 jours"
        subtitle={`Solde actuel des banques et caisses : ${formaterMontant(prevision.currentCashCents, 'HTG')} · Basé sur créances, dettes, récurrence et paie`}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 text-left">Horizon</th>
                <th className="py-2 text-right">Encaissements attendus</th>
                <th className="py-2 text-right">Décaissements prévus</th>
                <th className="py-2 text-right">Variation nette</th>
                <th className="py-2 text-right">Trésorerie projetée</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {prevision.buckets.map((bk) => (
                <tr key={bk.days}>
                  <td className="py-2.5 font-semibold">Sous {bk.label}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
                    +{formaterMontant(bk.expectedInflowsCents, 'HTG')}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-red-600 dark:text-red-400">
                    -{formaterMontant(bk.expectedOutflowsCents, 'HTG')}
                  </td>
                  <td className={`py-2.5 text-right font-mono tabular-nums font-semibold ${bk.netChangeCents >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    {bk.netChangeCents >= 0 ? '+' : ''}
                    {formaterMontant(bk.netChangeCents, 'HTG')}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-bold">
                    {formaterMontant(bk.projectedClosingCashCents, 'HTG')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Carte>

      {/* Simulateur de prévisions « What-If » (12 mois) */}
      <Carte
        title="Simulateur de prévisions « What-If » (12 mois)"
        subtitle="Testez des hypothèses de croissance, d'inflation des charges et de vitesse d'encaissement client"
        action={
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['optimiste', 'Optimiste'],
                ['realiste', 'Réaliste'],
                ['prudent', 'Prudent'],
              ] as const
            ).map(([cle, libelle]) => (
              <button
                key={cle}
                type="button"
                onClick={() => appliquerPresetScenario(cle)}
                className={`px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer ${
                  scenario === cle
                    ? 'bg-emerald-600 text-white border-transparent'
                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                {libelle}
              </button>
            ))}
          </div>
        }
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs">
          <div className="lg:col-span-5 space-y-3">
            <div>
              <div className="flex justify-between font-semibold mb-1">
                <span>Variation du chiffre d'affaires</span>
                <span className="font-mono text-emerald-700 dark:text-emerald-400">
                  {deltaRevenusPct >= 0 ? '+' : ''}{deltaRevenusPct} %
                </span>
              </div>
              <input
                type="range"
                min={-30}
                max={60}
                value={deltaRevenusPct}
                onChange={(e) => {
                  setScenario('personnalise');
                  setDeltaRevenusPct(Number(e.target.value));
                }}
                className="w-full accent-emerald-600"
              />
            </div>
            <div>
              <div className="flex justify-between font-semibold mb-1">
                <span>Évolution des charges d'exploitation</span>
                <span className="font-mono text-amber-700 dark:text-amber-400">
                  {deltaChargesPct >= 0 ? '+' : ''}{deltaChargesPct} %
                </span>
              </div>
              <input
                type="range"
                min={-25}
                max={40}
                value={deltaChargesPct}
                onChange={(e) => {
                  setScenario('personnalise');
                  setDeltaChargesPct(Number(e.target.value));
                }}
                className="w-full accent-emerald-600"
              />
            </div>
            <div>
              <div className="flex justify-between font-semibold mb-1">
                <span>Taux d'encaissement sur ventes</span>
                <span className="font-mono">{tauxEncaissementPct} %</span>
              </div>
              <input
                type="range"
                min={70}
                max={100}
                value={tauxEncaissementPct}
                onChange={(e) => {
                  setScenario('personnalise');
                  setTauxEncaissementPct(Number(e.target.value));
                }}
                className="w-full accent-emerald-600"
              />
            </div>
          </div>

          <div className="lg:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">CA projeté (12m)</div>
              <div className="mt-1 font-mono font-bold text-sm text-slate-900 dark:text-slate-100">
                {formaterMontant(simulation12Mois.revenusProjetes, 'HTG')}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">Charges projetées</div>
              <div className="mt-1 font-mono font-bold text-sm text-red-600 dark:text-red-400">
                {formaterMontant(simulation12Mois.chargesProjetees, 'HTG')}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              <div className="text-[11px] text-slate-500">Résultat net simulé</div>
              <div
                className={`mt-1 font-mono font-bold text-sm ${
                  simulation12Mois.resultatNetProjete >= 0
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-600'
                }`}
              >
                {formaterMontant(simulation12Mois.resultatNetProjete, 'HTG')}
              </div>
            </div>
            <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800">
              <div className="text-[11px] text-emerald-700 dark:text-emerald-300">Trésorerie fin 12m</div>
              <div className="mt-1 font-mono font-bold text-sm text-emerald-700 dark:text-emerald-400">
                {formaterMontant(simulation12Mois.tresorerieFin12M, 'HTG')}
              </div>
            </div>
          </div>
        </div>
      </Carte>

      {/* Budgets annuels & mensuels éditables */}
      <Carte
        title={`Matrice budgétaire annuelle (${entreprise.settings.fiscalYearLabel})`}
        subtitle="Créez ou ajustez les budgets mensuels (Oct → Sep) et comparez au réel du grand livre"
      >
        <form onSubmit={gererAjoutLigneBudget} className="flex flex-wrap items-end gap-2 mb-4 pb-4 border-b border-slate-200 dark:border-slate-800 text-xs">
          <div className="min-w-[220px] flex-1">
            <label className="block font-semibold mb-1">Compte de produit ou charge</label>
            <select
              value={nouveauCompteId}
              onChange={(e) => setNouveauCompteId(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {entreprise.accounts
                .filter((a) => a.nature === 'produits' || a.nature === 'charges')
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.code} — {a.name}
                  </option>
                ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Budget annuel (HTG, réparti /12)</label>
            <input
              type="number"
              step="0.01"
              value={saisieBudgetAnnuel}
              onChange={(e) => setSaisieBudgetAnnuel(e.target.value)}
              className="w-44 px-2.5 py-1.5 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <BoutonPrincipal type="submit">
            <Plus className="w-3.5 h-3.5" /> Ajouter ligne budgétaire
          </BoutonPrincipal>
        </form>

        {entreprise.budgets.length === 0 ? (
          <div className="py-8 text-center text-xs text-slate-500">
            Aucun budget défini. Ajoutez un compte ci-dessus pour démarrer.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 text-left">Compte</th>
                  <th className="py-2 text-right">Budget (Oct–Nov)</th>
                  <th className="py-2 text-right">Budget annuel</th>
                  <th className="py-2 text-right">Réel YTD (GL)</th>
                  <th className="py-2 text-right">Écart période</th>
                  <th className="py-2 text-right">Réalisation</th>
                  <th className="py-2 text-right">Mensualisation</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {entreprise.budgets.map((b) => {
                  const cpt = entreprise.accounts.find((a) => a.id === b.accountId);
                  const budget2m = (b.monthlyAmountsCents[0] || 0) + (b.monthlyAmountsCents[1] || 0);
                  const budgetAnnuel = b.monthlyAmountsCents.reduce((s, c) => s + c, 0);
                  const reelCentimes = ytdActualByAccount.get(b.accountId) || 0;
                  const pct = budget2m > 0 ? Math.round((reelCentimes / budget2m) * 100) : 0;
                  return (
                    <tr key={b.id}>
                      <td className="py-2.5 font-medium">
                        {cpt ? (
                          <>
                            <span className="font-mono text-emerald-700 dark:text-emerald-400 mr-1.5">{cpt.code}</span>
                            {cpt.name}
                          </>
                        ) : (
                          b.accountId
                        )}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(budget2m, 'HTG')}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-slate-500">{formaterMontant(budgetAnnuel, 'HTG')}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums font-semibold">{formaterMontant(reelCentimes, 'HTG')}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(reelCentimes - budget2m, 'HTG')}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums font-bold">{pct} %</td>
                      <td className="py-2.5 text-right">
                        <BoutonSecondaire onClick={() => ouvrirEditeurMensuel(b)}>Éditer 12 mois</BoutonSecondaire>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Carte>

      {budgetEnEdition && (
        <Modale
          open={true}
          onClose={() => setBudgetEnEdition(null)}
          title="Répartition mensuelle du budget (Octobre → Septembre)"
          maxWidthClass="max-w-2xl"
        >
          <form onSubmit={gererSauvegardeMois} className="space-y-4 text-xs">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {LIBELLES_MOIS_FISCAUX.map((libelleMois, idx) => (
                <div key={libelleMois}>
                  <label className="block font-semibold mb-1">{libelleMois}</label>
                  <input
                    type="number"
                    step="0.01"
                    value={valeursMensuelles[idx] || '0'}
                    onChange={(e) =>
                      setValeursMensuelles((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                    }
                    className="w-full px-2.5 py-1.5 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-slate-800">
              <BoutonSecondaire
                onClick={() => {
                  const premier = valeursMensuelles[0] || '0';
                  setValeursMensuelles(Array.from({ length: 12 }, () => premier));
                }}
              >
                Copier Octobre sur 12 mois
              </BoutonSecondaire>
              <div className="flex gap-2">
                <BoutonSecondaire onClick={() => setBudgetEnEdition(null)}>Annuler</BoutonSecondaire>
                <BoutonPrincipal type="submit">Enregistrer les 12 mois</BoutonPrincipal>
              </div>
            </div>
          </form>
        </Modale>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------------
// 2. STOCKS AVANCÉS : AJUSTEMENT MULTI-LIGNES, ASSEMBLAGE KITS, ENTREPÔTS
// ----------------------------------------------------------------------------
export function PanneauStocksAvances({
  onSingleAdjust,
}: {
  onSingleAdjust: (productId: string) => void;
}) {
  const {
    obtenirEntrepriseActive,
    comptabiliserAjustementStockMulti,
    assemblerKitProduit,
    creerBonsCommandeReapprovisionnement,
    enregistrerEntrepot,
    definirRoute,
  } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  const produitsSuivis = entreprise.products.filter((p) => p.trackInventory);
  const produitsKit = entreprise.products.filter((p) => p.type === 'lot' && (p.kitItems?.length || 0) > 0);

  // Modale ajustement multi-lignes
  const [multiOuvert, setMultiOuvert] = useState(false);
  const [dateAdj, setDateAdj] = useState('2026-11-22');
  const [motifAdj, setMotifAdj] = useState('Inventaire physique trimestriel');
  const [deltasAdj, setDeltasAdj] = useState<Record<string, string>>({});

  // Modale assemblage kit
  const [kitCible, setKitCible] = useState<Produit | null>(null);
  const [qteKit, setQteKit] = useState('2');
  const [dateKit, setDateKit] = useState('2026-11-22');

  // Formulaire entrepôt
  const [codeEntrepot, setCodeEntrepot] = useState('');
  const [nomEntrepot, setNomEntrepot] = useState('');
  const [villeEntrepot] = useState('Port-au-Prince');

  const gererSoumissionMulti = (e: React.FormEvent) => {
    e.preventDefault();
    const elements = Object.entries(deltasAdj)
      .map(([productId, val]) => ({ productId, qtyDelta: parseInt(val, 10) || 0 }))
      .filter((x) => x.qtyDelta !== 0);
    const res = comptabiliserAjustementStockMulti({ date: dateAdj, reason: motifAdj, items: elements });
    if (res.ok) {
      setDeltasAdj({});
      setMultiOuvert(false);
    }
  };

  const gererAjoutEntrepot = (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeEntrepot.trim() || !nomEntrepot.trim()) return;
    const wh: Entrepot = {
      id: identifiantSuivantMoteur('wh'),
      code: codeEntrepot.trim().toUpperCase(),
      name: nomEntrepot.trim(),
      city: villeEntrepot.trim() || 'Port-au-Prince',
      isActive: true,
    };
    enregistrerEntrepot(wh);
    setCodeEntrepot('');
    setNomEntrepot('');
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-slate-500">
          Valorisation {entreprise.settings.costingMethod} réconciliée avec le compte 1300 du grand livre.
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BoutonSecondaire
            onClick={() => {
              const res = creerBonsCommandeReapprovisionnement();
              if (res.ok) definirRoute('depenses', 'commandes');
            }}
          >
            <ShoppingCart className="w-3.5 h-3.5" /> Commander articles sous seuil
          </BoutonSecondaire>
          {produitsKit.length > 0 && (
            <BoutonSecondaire onClick={() => setKitCible(produitsKit[0])}>
              <Boxes className="w-3.5 h-3.5" /> Assembler un kit
            </BoutonSecondaire>
          )}
          <BoutonPrincipal onClick={() => setMultiOuvert(true)}>
            <Layers className="w-3.5 h-3.5" /> Ajustement multi-lignes
          </BoutonPrincipal>
        </div>
      </div>

      <TableauDonnees
        data={produitsSuivis}
        searchPlaceholder="Rechercher un article stocké ou un kit…"
        searchFilter={(p, q) => p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)}
        columns={[
          { key: 'sku', header: 'SKU', render: (p) => <span className="font-mono text-xs">{p.sku}</span> },
          {
            key: 'name',
            header: 'Article / Kit',
            render: (p) => (
              <div>
                <div className="text-xs font-semibold">{p.name}</div>
                <div className="text-[11px] text-slate-400">
                  {p.category} · {p.type === 'lot' ? 'Kit / Nomenclature' : 'Stock standard'}
                </div>
              </div>
            ),
          },
          {
            key: 'qty',
            header: 'En stock',
            align: 'right',
            render: (p) => (
              <span className={`font-mono font-bold text-xs ${p.stockQty <= p.reorderPoint ? 'text-red-600' : ''}`}>
                {p.stockQty} {p.unit}
              </span>
            ),
          },
          {
            key: 'cmup',
            header: `Coût (${entreprise.settings.costingMethod})`,
            align: 'right',
            render: (p) => <span className="text-xs">{formaterMontant(p.purchaseCostCents, 'HTG')}</span>,
          },
          {
            key: 'val',
            header: 'Valorisation',
            align: 'right',
            render: (p) => <span className="text-xs font-semibold">{formaterMontant(p.purchaseCostCents * p.stockQty, 'HTG')}</span>,
            footerSum: () =>
              formaterMontant(
                produitsSuivis.reduce((s, p) => s + p.purchaseCostCents * p.stockQty, 0),
                'HTG'
              ),
          },
          {
            key: 'act',
            header: 'Actions',
            align: 'right',
            render: (p) => (
              <div className="flex items-center justify-end gap-1.5">
                {p.type === 'lot' && (p.kitItems?.length || 0) > 0 && (
                  <BoutonPrincipal onClick={() => setKitCible(p)}>
                    <Wrench className="w-3 h-3" /> Assembler
                  </BoutonPrincipal>
                )}
                <BoutonSecondaire onClick={() => onSingleAdjust(p.id)}>Ajuster</BoutonSecondaire>
              </div>
            ),
          },
        ]}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Carte className="lg:col-span-5" title="Entrepôts & dépôts">
          <form onSubmit={gererAjoutEntrepot} className="grid grid-cols-3 gap-2 mb-3 text-xs">
            <input
              required
              value={codeEntrepot}
              onChange={(e) => setCodeEntrepot(e.target.value)}
              placeholder="Code (DEP-03)"
              className="px-2 py-1.5 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <input
              required
              value={nomEntrepot}
              onChange={(e) => setNomEntrepot(e.target.value)}
              placeholder="Nom entrepôt *"
              className="px-2 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
            <BoutonPrincipal type="submit">
              <IconeEntrepot className="w-3.5 h-3.5" /> Ajouter
            </BoutonPrincipal>
          </form>
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {(entreprise.warehouses || []).map((w) => (
              <div key={w.id} className="py-2 flex items-center justify-between">
                <div>
                  <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400 mr-2">{w.code}</span>
                  <span className="font-semibold">{w.name}</span>
                  <span className="text-slate-400 ml-1.5">· {w.city}</span>
                </div>
                <BadgeStatut status={w.isActive ? 'actif' : 'brouillon'} />
              </div>
            ))}
          </div>
        </Carte>

        <Carte className="lg:col-span-7" title="Derniers mouvements de stock">
          {entreprise.inventoryMovements.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-500">Aucun mouvement enregistré.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-1.5 text-left">Date</th>
                    <th className="py-1.5 text-left">Article</th>
                    <th className="py-1.5 text-left">Type</th>
                    <th className="py-1.5 text-right">Qté</th>
                    <th className="py-1.5 text-right">Valeur</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {entreprise.inventoryMovements.slice(0, 8).map((m) => {
                    const pr = entreprise.products.find((p) => p.id === m.productId);
                    return (
                      <tr key={m.id}>
                        <td className="py-1.5 font-mono">{formaterDateFr(m.date)}</td>
                        <td className="py-1.5 font-medium">{pr?.name || m.productId}</td>
                        <td className="py-1.5 capitalize text-slate-500">{m.type}</td>
                        <td className={`py-1.5 text-right font-mono font-bold ${m.qty >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                          {m.qty > 0 ? `+${m.qty}` : m.qty}
                        </td>
                        <td className="py-1.5 text-right font-mono tabular-nums">{formaterMontant(m.totalCostCents, 'HTG')}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Carte>
      </div>

      {/* Modale ajustement multi-lignes */}
      {multiOuvert && (
        <Modale
          open={true}
          onClose={() => setMultiOuvert(false)}
          title="Ajustement d’inventaire multi-lignes"
          subtitle="Comptabilise en une seule écriture équilibrée (1300 ↔ 6185 / 7180) les écarts d’inventaire physique."
          maxWidthClass="max-w-2xl"
        >
          <form onSubmit={gererSoumissionMulti} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Date</label>
                <input type="date" value={dateAdj} onChange={(e) => setDateAdj(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Motif</label>
                <input value={motifAdj} onChange={(e) => setMotifAdj(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
            </div>
            <div className="max-h-72 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
              <table className="w-full">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="px-2 py-2 text-left">Article</th>
                    <th className="px-2 py-2 text-right">Stock actuel</th>
                    <th className="px-2 py-2 text-right">Variation (+/-)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {produitsSuivis.map((p) => (
                    <tr key={p.id}>
                      <td className="px-2 py-1.5 font-medium">{p.sku} · {p.name}</td>
                      <td className="px-2 py-1.5 text-right font-mono">{p.stockQty}</td>
                      <td className="px-2 py-1.5 text-right">
                        <input
                          type="number"
                          placeholder="0"
                          value={deltasAdj[p.id] || ''}
                          onChange={(e) => setDeltasAdj((prev) => ({ ...prev, [p.id]: e.target.value }))}
                          className="w-24 px-2 py-1 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <BoutonSecondaire onClick={() => setMultiOuvert(false)}>Annuler</BoutonSecondaire>
              <BoutonPrincipal type="submit">Valider l’ajustement groupé</BoutonPrincipal>
            </div>
          </form>
        </Modale>
      )}

      {/* Modale assemblage de kit */}
      {kitCible && (
        <Modale
          open={true}
          onClose={() => setKitCible(null)}
          title={`Assemblage de kit — ${kitCible.name}`}
          subtitle="Consomme les composants en stock et incrémente le stock du kit à son coût réel."
          maxWidthClass="max-w-lg"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const res = assemblerKitProduit({
                kitId: kitCible.id,
                qty: parseInt(qteKit, 10) || 1,
                date: dateKit,
              });
              if (res.ok) setKitCible(null);
            }}
            className="space-y-3 text-xs"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Quantité à assembler</label>
                <input
                  type="number"
                  min="1"
                  value={qteKit}
                  onChange={(e) => setQteKit(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Date d’assemblage</label>
                <input
                  type="date"
                  value={dateKit}
                  onChange={(e) => setDateKit(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-3 space-y-1.5">
              <div className="font-semibold text-slate-700 dark:text-slate-200">Nomenclature requise</div>
              {(kitCible.kitItems || []).map((ki) => {
                const comp = entreprise.products.find((p) => p.id === ki.productId);
                const requis = ki.qty * (parseInt(qteKit, 10) || 1);
                const ok = !comp?.trackInventory || (comp.stockQty || 0) >= requis;
                return (
                  <div key={ki.productId} className="flex items-center justify-between">
                    <span>{comp?.name || ki.productId}</span>
                    <span className={`font-mono ${ok ? 'text-emerald-600' : 'text-red-600 font-bold'}`}>
                      Requis : {requis} / Dispo : {comp?.stockQty ?? 0}
                    </span>
                  </div>
                );
              })}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <BoutonSecondaire onClick={() => setKitCible(null)}>Annuler</BoutonSecondaire>
              <BoutonPrincipal type="submit">Lancer l’assemblage</BoutonPrincipal>
            </div>
          </form>
        </Modale>
      )}
    </div>
  );
}
