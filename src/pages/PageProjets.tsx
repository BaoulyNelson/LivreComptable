// ============================================================================
// MODULE 3.8 — TEMPS, PROJETS & RENTABILITÉ
// ============================================================================

import React, { useEffect, useState } from 'react';
import { Clock, Pause, Play, Plus, Trash2 } from 'lucide-react';
import {
  BadgeStatut,
  BoutonPrincipal,
  BoutonSecondaire,
  Carte,
  EntetePage,
  TableauDonnees,
} from '../composants/interface/ComposantsCommuns';
import {
  CarteFeuilleTempsHebdo,
  SectionRentabiliteProjets,
} from '../composants/projets/SectionFeuillesTempsEtRentabilite';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import { utiliserTraduction } from '../traductions';
import { dateDuJourDansFuseau, formaterDateFr, formaterMontant, versCentimes } from '../utilitaires/monnaie';
import { obtenirPermissionsDepuisEtat } from '../utilitaires/permissionsActions';

export function PageProjets() {
  const { dict, t } = utiliserTraduction();
  const prjDict = dict.projetsPage;
  const {
    obtenirEntrepriseActive,
    enregistrerTempsPasse,
    basculerStatutTacheInterne,
    supprimerTacheInterne,
    definirModaleRapide,
    afficherNotification,
    currentUserRole,
    isSuperuser,
    permissions,
  } = utiliserMagasinApplication();
  const perms = obtenirPermissionsDepuisEtat({ currentUserRole, isSuperuser, permissions });
  const company = obtenirEntrepriseActive();
  const baseCurrency = company.settings.primaryCurrency || 'USD';
  const todayIso = dateDuJourDansFuseau(company.settings.timezone);

  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerProjectId, setTimerProjectId] = useState(company.projects[0]?.id || '');
  const [timerDesc, setTimerDesc] = useState(prjDict.descriptionTimerDefaut);
  const [manualHours, setManualHours] = useState('2.5');
  const [erreurHeures, setErreurHeures] = useState('');

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const stopAndLogTimer = () => {
    setTimerRunning(false);
    const hrs = Math.max(0.25, Number((elapsedSec / 3600).toFixed(2)));
    const proj = company.projects.find((p) => p.id === timerProjectId);
    enregistrerTempsPasse({
      projectId: timerProjectId,
      employeeId: company.employees[0]?.id || 'emp_1',
      date: todayIso,
      hours: hrs,
      hourlyRateCents: proj?.hourlyRateCents || versCentimes(3000, baseCurrency),
      description: timerDesc || prjDict.tempsChronometre,
      isBillable: true,
      isBilled: false,
    });
    setElapsedSec(0);
  };

  return (
    <div className="space-y-6">
      <EntetePage
        title={prjDict.titre}
        subtitle={prjDict.sousTitre}
      />

      {/* Chronomètre en direct + saisie rapide */}
      {perms.peutSoumettreNotesFraisOuTemps && (
        <Carte title={prjDict.carteChronoTitre}>
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              <select
                value={timerProjectId}
                onChange={(e) => setTimerProjectId(e.target.value)}
                className="w-full sm:w-auto max-w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {company.projects.map((p) => (
                  <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                ))}
              </select>
              <input
                type="text"
                value={timerDesc}
                onChange={(e) => setTimerDesc(e.target.value)}
                placeholder={prjDict.placeholderTache}
                className="flex-1 min-w-[160px] w-full sm:w-auto px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <div className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono font-bold text-sm tabular-nums flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-emerald-600" />
                {String(Math.floor(elapsedSec / 3600)).padStart(2, '0')}:
                {String(Math.floor((elapsedSec % 3600) / 60)).padStart(2, '0')}:
                {String(elapsedSec % 60).padStart(2, '0')}
              </div>
              {!timerRunning ? (
                <BoutonPrincipal onClick={() => setTimerRunning(true)}>
                  <Play className="w-3.5 h-3.5" /> {prjDict.demarrer}
                </BoutonPrincipal>
              ) : (
                <BoutonSecondaire onClick={stopAndLogTimer}>
                  <Pause className="w-3.5 h-3.5" /> {prjDict.arreterEnregistrer}
                </BoutonSecondaire>
              )}
              <div className="flex items-center gap-1.5 sm:border-l sm:border-slate-200 sm:dark:border-slate-700 sm:pl-3">
                <input
                  type="number"
                  min="0.25"
                  step="0.25"
                  value={manualHours}
                  onChange={(e) => {
                    setManualHours(e.target.value);
                    if (erreurHeures) setErreurHeures('');
                  }}
                  className="w-16 px-2 py-1.5 font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <BoutonSecondaire
                  onClick={() => {
                    const parsed = parseFloat(manualHours);
                    if (!Number.isFinite(parsed) || parsed <= 0) {
                      const msg = t('projetsPage.erreurHeuresInvalides', 'Veuillez saisir un nombre d’heures supérieur à 0.');
                      setErreurHeures(msg);
                      afficherNotification({ title: msg, variant: 'erreur' });
                      return;
                    }
                    setErreurHeures('');
                    const proj = company.projects.find((p) => p.id === timerProjectId);
                    enregistrerTempsPasse({
                      projectId: timerProjectId,
                      employeeId: company.employees[0]?.id || 'emp_1',
                      date: todayIso,
                      hours: parsed,
                      hourlyRateCents: proj?.hourlyRateCents || versCentimes(3000, baseCurrency),
                      description: timerDesc || prjDict.tempsChronometre,
                      isBillable: true,
                      isBilled: false,
                    });
                  }}
                >
                  {prjDict.ajouterHeures}
                </BoutonSecondaire>
              </div>
            </div>
          </div>
          {erreurHeures && (
            <div role="alert" className="mt-2 text-xs text-red-600 dark:text-red-400 font-medium">
              {erreurHeures}
            </div>
          )}
        </Carte>
      )}

      {/* Feuille de temps hebdomadaire (Lundi -> Dimanche) */}
      <CarteFeuilleTempsHebdo />

      {/* Rentabilité réelle Job Costing & gestion des tâches */}
      <SectionRentabiliteProjets />

      {/* Feuille de temps */}
      <TableauDonnees
        data={company.timeEntries}
        columns={[
          { key: 'date', header: prjDict.colDate, render: (te) => <span className="font-mono text-xs">{formaterDateFr(te.date)}</span> },
          {
            key: 'proj',
            header: prjDict.colProjet,
            render: (te) => <span className="text-xs font-semibold">{company.projects.find((p) => p.id === te.projectId)?.name || '—'}</span>,
          },
          { key: 'desc', header: prjDict.colDescription, render: (te) => <span className="text-xs">{te.description}</span> },
          { key: 'hrs', header: prjDict.colHeures, align: 'right', render: (te) => <span className="font-mono text-xs font-bold">{t('projetsPage.heuresSuffixe', '', { h: te.hours })}</span> },
          { key: 'val', header: prjDict.colValeurFacturable, align: 'right', render: (te) => <span className="text-xs">{formaterMontant(Math.round(te.hours * te.hourlyRateCents), baseCurrency)}</span> },
          { key: 'st', header: prjDict.colStatut, render: (te) => <BadgeStatut status={te.isBilled ? 'payée' : 'à_catégoriser'} /> },
        ]}
      />

      {/* Tâches internes d'équipe */}
      <Carte
        title={prjDict.tachesTitre}
        subtitle={prjDict.tachesSousTitre}
        action={
          perms.peutSoumettreNotesFraisOuTemps ? (
            <BoutonPrincipal onClick={() => definirModaleRapide('internal_task')}>
              <Plus className="w-3.5 h-3.5" /> {prjDict.nouvelleTacheBtn}
            </BoutonPrincipal>
          ) : undefined
        }
      >
        {(company.internalTasks || []).length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">
            {prjDict.aucuneTache}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {(company.internalTasks || []).map((tk) => (
              <div key={tk.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className={`font-semibold ${tk.status === 'terminée' ? 'line-through text-slate-400' : ''}`}>
                    {tk.title}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {t('projetsPage.responsableEcheance', '', {
                      nom: tk.assigneeName,
                      date: formaterDateFr(tk.dueDate),
                    })}
                    {tk.description ? ` · ${tk.description}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <BadgeStatut status={tk.priority} />
                  {perms.peutSoumettreNotesFraisOuTemps ? (
                    <>
                      <button
                        type="button"
                        onClick={() => basculerStatutTacheInterne(tk.id)}
                        className="cursor-pointer"
                        title={prjDict.cliquerStatutTitre}
                      >
                        <BadgeStatut status={tk.status} />
                      </button>
                      <button
                        type="button"
                        onClick={() => supprimerTacheInterne(tk.id)}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label={prjDict.supprimerTacheAria}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  ) : (
                    <BadgeStatut status={tk.status} />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Carte>
    </div>
  );
}
