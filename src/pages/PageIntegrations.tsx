// ============================================================================
// MODULE 3.11 — APPLICATIONS ET INTÉGRATIONS (SIMULÉES)
// ============================================================================

import React from 'react';
import {
  BadgeStatut,
  BoutonSecondaire,
  Carte,
  EntetePage,
} from '../composants/interface/ComposantsCommuns';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import { formaterDateFr } from '../utilitaires/monnaie';

export function PageIntegrations() {
  const { obtenirEntrepriseActive, basculerIntegration } = utiliserMagasinApplication();
  const company = obtenirEntrepriseActive();

  return (
    <div className="space-y-6">
      <EntetePage
        title="Applications & intégrations"
        subtitle="Toutes les connexions ci-dessous sont simulées localement à des fins de démonstration (aucun flux bancaire ou paiement réel)."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {company.integrations.map((intg) => (
          <Carte key={intg.id}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
                  {intg.category.replace('_', ' ')}
                </div>
                <h3 className="text-sm font-bold mt-0.5">{intg.name}</h3>
              </div>
              <BadgeStatut status={intg.status} />
            </div>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{intg.description}</p>
            {intg.lastSyncAt && (
              <div className="mt-2 text-[11px] text-slate-400 font-mono">
                Dernière synchro : {formaterDateFr(intg.lastSyncAt)}
              </div>
            )}
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">
                {intg.syncLogs[0]?.message || 'Aucun journal'}
              </span>
              <BoutonSecondaire onClick={() => basculerIntegration(intg.id)}>
                {intg.status === 'connectée' ? 'Déconnecter' : 'Connecter'}
              </BoutonSecondaire>
            </div>
          </Carte>
        ))}
      </div>
    </div>
  );
}
