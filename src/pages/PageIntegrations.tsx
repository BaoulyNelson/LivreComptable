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
import { utiliserTraduction } from '../traductions';
import { obtenirPermissionsDepuisEtat } from '../utilitaires/permissionsActions';
import { formaterDateFr } from '../utilitaires/monnaie';

export function PageIntegrations() {
  const {
    obtenirEntrepriseActive,
    basculerIntegration,
    currentUserRole,
    isSuperuser,
    permissions,
  } = utiliserMagasinApplication();
  const perms = obtenirPermissionsDepuisEtat({ currentUserRole, isSuperuser, permissions });
  const { dict, t } = utiliserTraduction();
  const ip = dict.integrationsPage;
  const company = obtenirEntrepriseActive();

  return (
    <div className="space-y-6">
      <EntetePage
        title={ip.titre}
        subtitle={ip.sousTitre}
      />

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {company.integrations.map((intg) => (
          <Carte key={intg.id}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] uppercase tracking-wider font-semibold text-slate-400">
                  {(ip.categories as Record<string, string>)[intg.category] || intg.category.replace('_', ' ')}
                </div>
                <h3 className="text-sm font-bold mt-0.5">{intg.name}</h3>
              </div>
              <BadgeStatut status={intg.status} />
            </div>
            <p className="mt-2 text-xs text-slate-600 dark:text-slate-400">{intg.description}</p>
            {intg.lastSyncAt && (
              <div className="mt-2 text-[11px] text-slate-400 font-mono">
                {t('integrationsPage.derniereSynchro', { date: formaterDateFr(intg.lastSyncAt) })}
              </div>
            )}
            <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-[11px] text-slate-500">
                {intg.syncLogs[0]?.message || ip.aucunJournal}
              </span>
              {perms.peutGererParametres && (
                <BoutonSecondaire onClick={() => basculerIntegration(intg.id)}>
                  {intg.status === 'connectée' ? ip.deconnecter : ip.connecter}
                </BoutonSecondaire>
              )}
            </div>
          </Carte>
        ))}
      </div>
    </div>
  );
}
