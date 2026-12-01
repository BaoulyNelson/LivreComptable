// ============================================================================
// EXTENSIONS PROJETS : FEUILLE DE TEMPS HEBDOMADAIRE (LUN–DIM), TÂCHES &
// RENTABILITÉ RÉELLE PAR PROJET (ANALYTIQUE)
// ============================================================================

import React, { useMemo, useState } from 'react';
import { Calendar, CheckCircle2, FileText, Plus } from 'lucide-react';
import { utiliserMagasinApplication } from '../../etat/magasinApplication';
import { calculerRentabiliteProjet } from '../../moteur/moteurAvance';
import type { Projet } from '../../types/comptabilite';
import { formaterDateFr, formaterMontant } from '../../utilitaires/monnaie';
import {
  BadgeStatut,
  BoutonPrincipal,
  BoutonSecondaire,
  Carte,
  Modale,
} from '../interface/ComposantsCommuns';

const JOURS_SEMAINE = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];

function ajouterJoursIso(dateIso: string, jours: number): string {
  const [a, m, j] = dateIso.slice(0, 10).split('-').map(Number);
  const dt = new Date(Date.UTC(a, (m || 1) - 1, (j || 1) + jours));
  return dt.toISOString().slice(0, 10);
}

// ----------------------------------------------------------------------------
// 1. FEUILLE DE TEMPS HEBDOMADAIRE (GRILLE LUNDI → DIMANCHE)
// ----------------------------------------------------------------------------
export function CarteFeuilleTempsHebdo() {
  const { obtenirEntrepriseActive, enregistrerFeuilleTempsHebdo } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  const [employeId, setEmployeId] = useState(entreprise.employees[0]?.id || '');
  const [debutSemaine, setDebutSemaine] = useState('2026-11-16');
  const [lignes, setLignes] = useState([
    {
      projectId: entreprise.projects[0]?.id || '',
      description: 'Développement & coordination chantier',
      isBillable: true,
      hours: ['4', '4', '4', '4', '2', '0', '0'],
    },
  ]);

  const datesSemaine = useMemo(
    () => JOURS_SEMAINE.map((label, idx) => ({ label, iso: ajouterJoursIso(debutSemaine, idx) })),
    [debutSemaine]
  );

  const gererEnregistrement = (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeId) return;
    lignes.forEach((ligne) => {
      if (!ligne.projectId) return;
      const entries = datesSemaine.map((d, idx) => ({
        date: d.iso,
        hours: parseFloat(ligne.hours[idx]) || 0,
        description: ligne.description || 'Feuille hebdomadaire',
        isBillable: ligne.isBillable,
      }));
      enregistrerFeuilleTempsHebdo({ projectId: ligne.projectId, employeeId: employeId, entries });
    });
  };

  return (
    <Carte
      title="Feuille de temps hebdomadaire (Lundi → Dimanche)"
      subtitle="Saisissez les heures par collaborateur et projet pour alimenter le coût réel et la facturation"
    >
      <form onSubmit={gererEnregistrement} className="space-y-3 text-xs">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block font-semibold mb-1">Collaborateur</label>
            <select
              value={employeId}
              onChange={(e) => setEmployeId(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {entreprise.employees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.firstName} {e.lastName}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Semaine du (Lundi)</label>
            <input
              type="date"
              value={debutSemaine}
              onChange={(e) => setDebutSemaine(e.target.value)}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
          <table className="w-full">
            <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="px-2 py-2 text-left min-w-[160px]">Projet</th>
                <th className="px-2 py-2 text-left min-w-[150px]">Tâche / Motif</th>
                {datesSemaine.map((d) => (
                  <th key={d.iso} className="px-1.5 py-2 text-center w-14">
                    <div>{d.label}</div>
                    <div className="text-[10px] font-mono font-normal">{d.iso.slice(8)}/{d.iso.slice(5, 7)}</div>
                  </th>
                ))}
                <th className="px-2 py-2 text-center">Fact.</th>
                <th className="px-2 py-2 text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {lignes.map((r, rIdx) => {
                const sommeLigne = r.hours.reduce((s, v) => s + (parseFloat(v) || 0), 0);
                return (
                  <tr key={rIdx}>
                    <td className="p-1.5">
                      <select
                        value={r.projectId}
                        onChange={(e) =>
                          setLignes((prev) => prev.map((x, i) => (i === rIdx ? { ...x, projectId: e.target.value } : x)))
                        }
                        className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {entreprise.projects.map((p) => (
                          <option key={p.id} value={p.id}>{p.code} · {p.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-1.5">
                      <input
                        value={r.description}
                        onChange={(e) =>
                          setLignes((prev) => prev.map((x, i) => (i === rIdx ? { ...x, description: e.target.value } : x)))
                        }
                        className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </td>
                    {r.hours.map((val, dIdx) => (
                      <td key={dIdx} className="p-1">
                        <input
                          type="number"
                          min="0"
                          max="24"
                          step="0.5"
                          value={val}
                          onChange={(e) =>
                            setLignes((prev) =>
                              prev.map((x, i) =>
                                i === rIdx
                                  ? { ...x, hours: x.hours.map((h, j) => (j === dIdx ? e.target.value : h)) }
                                  : x
                              )
                            )
                          }
                          className="w-12 px-1 py-1 text-center font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </td>
                    ))}
                    <td className="p-1.5 text-center">
                      <input
                        type="checkbox"
                        checked={r.isBillable}
                        onChange={(e) =>
                          setLignes((prev) => prev.map((x, i) => (i === rIdx ? { ...x, isBillable: e.target.checked } : x)))
                        }
                      />
                    </td>
                    <td className="px-2 py-1.5 text-right font-mono font-bold">{sommeLigne.toFixed(1)} h</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <BoutonSecondaire
            onClick={() =>
              setLignes((prev) => [
                ...prev,
                {
                  projectId: entreprise.projects[0]?.id || '',
                  description: 'Suivi opérationnel',
                  isBillable: true,
                  hours: ['0', '0', '0', '0', '0', '0', '0'],
                },
              ])
            }
          >
            <Plus className="w-3.5 h-3.5" /> Ajouter ligne projet
          </BoutonSecondaire>
          <BoutonPrincipal type="submit">
            <Calendar className="w-3.5 h-3.5" /> Enregistrer la semaine
          </BoutonPrincipal>
        </div>
      </form>
    </Carte>
  );
}

// ----------------------------------------------------------------------------
// 2. RENTABILITÉ RÉELLE PAR PROJET + GESTION DES TÂCHES
// ----------------------------------------------------------------------------
export function SectionRentabiliteProjets() {
  const { obtenirEntrepriseActive, facturerTempsEnFacture, ajouterTacheProjet, definirRoute } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  const [modaleTacheProj, setModaleTacheProj] = useState<Projet | null>(null);
  const [titreTache, setTitreTache] = useState('');
  const [responsableTache, setResponsableTache] = useState(entreprise.employees[0]?.firstName || 'Équipe');
  const [heuresTache, setHeuresTache] = useState('16');

  const gererAjoutTache = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modaleTacheProj || !titreTache.trim()) return;
    ajouterTacheProjet(modaleTacheProj.id, {
      title: titreTache.trim(),
      assigneeName: responsableTache.trim() || 'Collaborateur',
      estimatedHours: parseFloat(heuresTache) || 8,
      loggedHours: 0,
      status: 'à_faire',
    });
    setTitreTache('');
    setModaleTacheProj(null);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {entreprise.projects.map((proj) => {
        const client = entreprise.customers.find((c) => c.id === proj.customerId);
        const saisiesNonFacturees = entreprise.timeEntries.filter(
          (t) => t.projectId === proj.id && t.isBillable && !t.isBilled
        );
        const rentabilite = calculerRentabiliteProjet(
          proj,
          entreprise.salesDocuments,
          entreprise.purchaseDocuments,
          entreprise.timeEntries,
          entreprise.employees,
          entreprise.expenseClaims || []
        );

        return (
          <Carte key={proj.id}>
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                  {proj.code} · {formaterDateFr(proj.startDate)} → {formaterDateFr(proj.endDate)}
                </div>
                <h3 className="text-sm font-bold">{proj.name}</h3>
                <div className="text-xs text-slate-500">{client?.name}</div>
              </div>
              <BadgeStatut status={proj.status} />
            </div>

            <div className="mt-3">
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-500">Avancement ({rentabilite.totalLoggedHours.toFixed(1)} h pointées)</span>
                <span className="font-mono font-semibold">{proj.progressPercent} %</span>
              </div>
              <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-600" style={{ width: `${proj.progressPercent}%` }} />
              </div>
            </div>

            {/* Rentabilité réelle */}
            <div className="mt-4 grid grid-cols-2 sm:grid-cols-4 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
              <div>
                <div className="text-slate-500">Facturé (CA)</div>
                <div className="font-mono tabular-nums font-semibold">
                  {formaterMontant(rentabilite.billedRevenueCents, 'HTG')}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Main-d’œuvre</div>
                <div className="font-mono tabular-nums">
                  {formaterMontant(rentabilite.laborCostCents, 'HTG')}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Achats & frais</div>
                <div className="font-mono tabular-nums">
                  {formaterMontant(rentabilite.directPurchaseCostCents, 'HTG')}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Marge nette réelle</div>
                <div
                  className={`font-mono tabular-nums font-bold ${
                    rentabilite.actualMarginCents >= 0 ? 'text-emerald-600' : 'text-red-600'
                  }`}
                >
                  {formaterMontant(rentabilite.actualMarginCents, 'HTG')} ({rentabilite.marginPercent} %)
                </div>
              </div>
            </div>

            {/* Tâches projet */}
            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Tâches ({proj.tasks.length})
                </span>
                <button
                  type="button"
                  onClick={() => setModaleTacheProj(proj)}
                  className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
                >
                  + Ajouter tâche
                </button>
              </div>
              {proj.tasks.slice(0, 4).map((t) => (
                <div key={t.id} className="flex items-center justify-between text-[11px] text-slate-500">
                  <span className="flex items-center gap-1.5 truncate">
                    <CheckCircle2 className={`w-3 h-3 shrink-0 ${t.status === 'terminée' ? 'text-emerald-600' : 'text-slate-400'}`} />
                    <span className="truncate">{t.title}</span>
                  </span>
                  <span className="font-mono shrink-0 ml-2">{t.loggedHours}/{t.estimatedHours} h</span>
                </div>
              ))}
            </div>

            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="text-amber-700 dark:text-amber-400 font-mono">
                Non facturé : {formaterMontant(rentabilite.unbilledBillableValueCents, 'HTG')}
              </div>
              {saisiesNonFacturees.length > 0 && (
                <BoutonPrincipal
                  onClick={() => {
                    const res = facturerTempsEnFacture(
                      proj.id,
                      saisiesNonFacturees.map((u) => u.id)
                    );
                    if (res.ok) definirRoute('ventes', 'factures');
                  }}
                >
                  <FileText className="w-3.5 h-3.5" /> Facturer {saisiesNonFacturees.length} saisie(s)
                </BoutonPrincipal>
              )}
            </div>
          </Carte>
        );
      })}

      {modaleTacheProj && (
        <Modale
          open={true}
          onClose={() => setModaleTacheProj(null)}
          title={`Nouvelle tâche — ${modaleTacheProj.name}`}
          maxWidthClass="max-w-md"
        >
          <form onSubmit={gererAjoutTache} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold mb-1">Titre de la tâche *</label>
              <input
                required
                value={titreTache}
                onChange={(e) => setTitreTache(e.target.value)}
                placeholder="Ex : Recette finale & formation"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold mb-1">Responsable</label>
                <input
                  value={responsableTache}
                  onChange={(e) => setResponsableTache(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Heures estimées</label>
                <input
                  type="number"
                  min="1"
                  value={heuresTache}
                  onChange={(e) => setHeuresTache(e.target.value)}
                  className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <BoutonSecondaire onClick={() => setModaleTacheProj(null)}>Annuler</BoutonSecondaire>
              <BoutonPrincipal type="submit">Ajouter au projet</BoutonPrincipal>
            </div>
          </form>
        </Modale>
      )}
    </div>
  );
}
