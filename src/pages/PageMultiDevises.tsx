// ============================================================================
// MODULE 3.6 — MULTI-DEVISES, TAUX DE CHANGE & RÉÉVALUATION LATENTE
// ============================================================================

import React, { useMemo, useState } from 'react';
import { Coins, RefreshCw } from 'lucide-react';
import {
  BoutonPrincipal,
  BoutonSecondaire,
  Carte,
  CarteStatistique,
  EntetePage,
} from '../composants/interface/ComposantsCommuns';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import {
  calculerEcartChangeLatent,
  identifiantSuivantMoteur,
} from '../moteur/moteurComptable';
import type { CodeDevise } from '../types/comptabilite';
import { formaterDateFr, formaterMontant } from '../utilitaires/monnaie';

export function PageMultiDevises() {
  const { obtenirEntrepriseActive, mettreAJourTauxChange, comptabiliserEcritureManuelle } =
    utiliserMagasinApplication();
  const company = obtenirEntrepriseActive();

  const currentRatesMap = useMemo(() => {
    const map: Record<CodeDevise, number> = { HTG: 1, USD: 131.5, EUR: 141.2, CAD: 94.8 };
    company.exchangeRates.forEach((r) => {
      map[r.currency] = r.rateToBase;
    });
    return map;
  }, [company.exchangeRates]);

  const unrealized = useMemo(
    () =>
      calculerEcartChangeLatent({
        salesDocuments: company.salesDocuments,
        purchaseDocuments: company.purchaseDocuments,
        currentRates: currentRatesMap,
      }),
    [company.salesDocuments, company.purchaseDocuments, currentRatesMap]
  );

  const [rateDrafts, setRateDrafts] = useState<Record<string, string>>({});

  const handlePostRevaluation = () => {
    const diff = unrealized.totalUnrealizedCents;
    if (diff === 0) return;
    const arAcc = company.accounts.find((a) => a.code === '1200')!;
    const gainAcc = company.accounts.find((a) => a.code === '4810')!;
    const lossAcc = company.accounts.find((a) => a.code === '6810')!;
    const abs = Math.abs(diff);

    comptabiliserEcritureManuelle({
      date: '2026-11-22',
      journal: 'OD',
      reference: 'REEV-FX-NOV',
      memo: 'Réévaluation des créances et dettes en devises étrangères',
      lines:
        diff > 0
          ? [
              { id: identifiantSuivantMoteur('jl'), accountId: arAcc.id, accountCode: arAcc.code, accountName: arAcc.name, description: 'Écart de conversion actif', debitCents: abs, creditCents: 0, currency: 'HTG' },
              { id: identifiantSuivantMoteur('jl'), accountId: gainAcc.id, accountCode: gainAcc.code, accountName: gainAcc.name, description: 'Gain de change latent', debitCents: 0, creditCents: abs, currency: 'HTG' },
            ]
          : [
              { id: identifiantSuivantMoteur('jl'), accountId: lossAcc.id, accountCode: lossAcc.code, accountName: lossAcc.name, description: 'Perte de change latente', debitCents: abs, creditCents: 0, currency: 'HTG' },
              { id: identifiantSuivantMoteur('jl'), accountId: arAcc.id, accountCode: arAcc.code, accountName: arAcc.name, description: 'Ajustement créances devises', debitCents: 0, creditCents: abs, currency: 'HTG' },
            ],
    });
  };

  return (
    <div className="space-y-6">
      <EntetePage
        title="Gestion multi-devises & taux de change"
        subtitle={`Devise principale : ${company.settings.primaryCurrency} · Devises secondaires : ${company.settings.secondaryCurrencies.join(', ')}`}
        actions={
          <BoutonPrincipal onClick={handlePostRevaluation} disabled={unrealized.totalUnrealizedCents === 0}>
            <RefreshCw className="w-4 h-4" /> Comptabiliser réévaluation latente
          </BoutonPrincipal>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <CarteStatistique
          label="Écart latent créances clients"
          value={formaterMontant(unrealized.receivablesUnrealizedCents, 'HTG')}
          tone={unrealized.receivablesUnrealizedCents >= 0 ? 'positive' : 'danger'}
          meta="Sur factures USD ouvertes"
        />
        <CarteStatistique
          label="Écart latent dettes fournisseurs"
          value={formaterMontant(unrealized.payablesUnrealizedCents, 'HTG')}
          tone={unrealized.payablesUnrealizedCents >= 0 ? 'positive' : 'danger'}
          meta="Sur factures fournisseurs USD ouvertes"
        />
        <CarteStatistique
          label="Gain / Perte de change latent net"
          value={formaterMontant(unrealized.totalUnrealizedCents, 'HTG')}
          tone={unrealized.totalUnrealizedCents >= 0 ? 'positive' : 'danger'}
          meta="Au cours de clôture du 22/11/2026"
        />
      </div>

      <Carte title="Table des taux de change (1 unité de devise → HTG)">
        {company.exchangeRates.length === 0 ? (
          <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
            Aucun taux de change configuré.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 text-left">Devise</th>
                  <th className="py-2 text-left">Dernière mise à jour</th>
                  <th className="py-2 text-right">Cours actuel (HTG)</th>
                  <th className="py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {company.exchangeRates.map((er) => (
                  <tr key={er.currency}>
                    <td className="py-3 font-mono font-bold flex items-center gap-2">
                      <Coins className="w-4 h-4 text-emerald-600" /> {er.currency}
                    </td>
                    <td className="py-3 font-mono text-slate-500">{formaterDateFr(er.updatedAt)}</td>
                    <td className="py-3 text-right">
                      <input
                        type="number"
                        step="0.01"
                        disabled={er.currency === 'HTG'}
                        value={rateDrafts[er.currency] ?? String(er.rateToBase)}
                        onChange={(e) => setRateDrafts((d) => ({ ...d, [er.currency]: e.target.value }))}
                        className="w-28 px-2 py-1 text-right font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
                      />
                    </td>
                    <td className="py-3 text-right">
                      {er.currency !== 'HTG' && (
                        <BoutonSecondaire
                          onClick={() =>
                            mettreAJourTauxChange(
                              er.currency,
                              parseFloat(rateDrafts[er.currency] ?? String(er.rateToBase)) || er.rateToBase
                            )
                          }
                        >
                          Appliquer le taux
                        </BoutonSecondaire>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Carte>
    </div>
  );
}
