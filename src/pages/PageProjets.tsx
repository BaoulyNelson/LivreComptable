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
import { formaterDateFr, formaterMontant, versCentimes } from '../utilitaires/monnaie';

export function PageProjets() {
  const {
    obtenirEntrepriseActive,
    enregistrerTempsPasse,
    basculerStatutTacheInterne,
    supprimerTacheInterne,
    definirModaleRapide,
  } = utiliserMagasinApplication();
  const company = obtenirEntrepriseActive();

  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [timerProjectId, setTimerProjectId] = useState(company.projects[0]?.id || '');
  const [timerDesc, setTimerDesc] = useState('Intervention technique client');
  const [manualHours, setManualHours] = useState('2.5');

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
      date: '2026-11-22',
      hours: hrs,
      hourlyRateCents: proj?.hourlyRateCents || versCentimes(3000),
      description: timerDesc || 'Temps chronométré',
      isBillable: true,
      isBilled: false,
    });
    setElapsedSec(0);
  };

  return (
    <div className="space-y-6">
      <EntetePage
        title="Temps, projets & rentabilité"
        subtitle="Suivi des budgets projets, chronomètre en direct, feuilles de temps et facturation en 1 clic"
      />

      {/* Chronomètre en direct + saisie rapide */}
      <Carte title="Chronomètre & saisie de temps">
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
              placeholder="Tâche effectuée…"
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
                <Play className="w-3.5 h-3.5" /> Démarrer
              </BoutonPrincipal>
            ) : (
              <BoutonSecondaire onClick={stopAndLogTimer}>
                <Pause className="w-3.5 h-3.5" /> Arrêter & enregistrer
              </BoutonSecondaire>
            )}
            <div className="flex items-center gap-1.5 sm:border-l sm:border-slate-200 sm:dark:border-slate-700 sm:pl-3">
              <input
                type="number"
                step="0.25"
                value={manualHours}
                onChange={(e) => setManualHours(e.target.value)}
                className="w-16 px-2 py-1.5 font-mono tabular-nums rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <BoutonSecondaire
                onClick={() => {
                  const proj = company.projects.find((p) => p.id === timerProjectId);
                  enregistrerTempsPasse({
                    projectId: timerProjectId,
                    employeeId: company.employees[0]?.id || 'emp_1',
                    date: '2026-11-22',
                    hours: parseFloat(manualHours) || 1,
                    hourlyRateCents: proj?.hourlyRateCents || versCentimes(3000),
                    description: timerDesc,
                    isBillable: true,
                    isBilled: false,
                  });
                }}
              >
                + Ajouter h
              </BoutonSecondaire>
            </div>
          </div>
        </div>
      </Carte>

      {/* Feuille de temps hebdomadaire (Lundi -> Dimanche) */}
      <CarteFeuilleTempsHebdo />

      {/* Rentabilité réelle Job Costing & gestion des tâches */}
      <SectionRentabiliteProjets />

      {/* Feuille de temps */}
      <TableauDonnees
        data={company.timeEntries}
        columns={[
          { key: 'date', header: 'Date', render: (t) => <span className="font-mono text-xs">{formaterDateFr(t.date)}</span> },
          {
            key: 'proj',
            header: 'Projet',
            render: (t) => <span className="text-xs font-semibold">{company.projects.find((p) => p.id === t.projectId)?.name || '—'}</span>,
          },
          { key: 'desc', header: 'Description', render: (t) => <span className="text-xs">{t.description}</span> },
          { key: 'hrs', header: 'Heures', align: 'right', render: (t) => <span className="font-mono text-xs font-bold">{t.hours} h</span> },
          { key: 'val', header: 'Valeur facturable', align: 'right', render: (t) => <span className="text-xs">{formaterMontant(Math.round(t.hours * t.hourlyRateCents), 'HTG')}</span> },
          { key: 'st', header: 'Statut', render: (t) => <BadgeStatut status={t.isBilled ? 'payée' : 'à_catégoriser'} /> },
        ]}
      />

      {/* Tâches internes d'équipe */}
      <Carte
        title="Tâches internes d'équipe"
        subtitle="Suivi des échéances comptables, fiscales et relances commerciales"
        action={
          <BoutonPrincipal onClick={() => definirModaleRapide('internal_task')}>
            <Plus className="w-3.5 h-3.5" /> Nouvelle tâche
          </BoutonPrincipal>
        }
      >
        {(company.internalTasks || []).length === 0 ? (
          <div className="py-6 text-center text-xs text-slate-500">
            Aucune tâche interne planifiée.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {(company.internalTasks || []).map((t) => (
              <div key={t.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className={`font-semibold ${t.status === 'terminée' ? 'line-through text-slate-400' : ''}`}>
                    {t.title}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Responsable : {t.assigneeName} · Échéance : {formaterDateFr(t.dueDate)}
                    {t.description ? ` · ${t.description}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <BadgeStatut status={t.priority} />
                  <button
                    type="button"
                    onClick={() => basculerStatutTacheInterne(t.id)}
                    className="cursor-pointer"
                    title="Cliquer pour changer le statut"
                  >
                    <BadgeStatut status={t.status} />
                  </button>
                  <button
                    type="button"
                    onClick={() => supprimerTacheInterne(t.id)}
                    className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                    aria-label="Supprimer la tâche"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Carte>
    </div>
  );
}
