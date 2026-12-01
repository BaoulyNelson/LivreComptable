// ============================================================================
// EXTENSIONS PAIE : NOTES DE FRAIS EMPLOYÉS (4280 -> 11xx) & PRESTATAIRES
// ============================================================================

import React, { useMemo, useState } from 'react';
import { Check, Download, Plus, Receipt, X } from 'lucide-react';
import { utiliserMagasinApplication } from '../../etat/magasinApplication';
import { calculerSynthesePrestataires } from '../../moteur/moteurAvance';
import type { NoteFraisEmploye } from '../../types/comptabilite';
import { exporterVersCsv, exporterVersExcel } from '../../utilitaires/exportations';
import {
  formaterDateFr,
  formaterMontant,
  pourcentageDeCentimes,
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

// ----------------------------------------------------------------------------
// 1. NOTES DE FRAIS EMPLOYÉS (SOUMISSION -> APPROBATION 4280 -> REMBOURSEMENT)
// ----------------------------------------------------------------------------
export function OngletNotesFrais() {
  const {
    obtenirEntrepriseActive,
    soumettreNoteFrais,
    approuverNoteFrais,
    rembourserNoteFrais,
    refuserNoteFrais,
  } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  const [nouveauOuvert, setNouveauOuvert] = useState(false);
  const [employeId, setEmployeId] = useState(entreprise.employees[0]?.id || '');
  const [date, setDate] = useState('2026-11-22');
  const [compteId, setCompteId] = useState(
    entreprise.accounts.find((a) => a.code === '6150')?.id || entreprise.accounts[0]?.id || ''
  );
  const [tauxTaxeId, setTauxTaxeId] = useState('tax_tca10');
  const [projetId, setProjetId] = useState('');
  const [description, setDescription] = useState('');
  const [montantHt, setMontantHt] = useState('3500');

  const [cibleRemboursement, setCibleRemboursement] = useState<NoteFraisEmploye | null>(null);
  const [banqueRemboursementId, setBanqueRemboursementId] = useState(entreprise.bankAccounts[0]?.id || '');
  const [dateRemboursement, setDateRemboursement] = useState('2026-11-22');

  const notes = entreprise.expenseClaims || [];

  const gererSoumission = (e: React.FormEvent) => {
    e.preventDefault();
    const emp = entreprise.employees.find((x) => x.id === employeId);
    const sousTotalCentimes = versCentimes(parseFloat(montantHt) || 0);
    if (!emp || sousTotalCentimes <= 0 || !description.trim()) return;
    const tr = entreprise.taxRates.find((t) => t.id === tauxTaxeId);
    const taxeCentimes = pourcentageDeCentimes(sousTotalCentimes, tr?.ratePercent || 0);

    soumettreNoteFrais({
      employeeId: emp.id,
      employeeName: `${emp.firstName} ${emp.lastName}`,
      date,
      categoryAccountId: compteId,
      taxRateId: tauxTaxeId,
      projectId: projetId || undefined,
      description: description.trim(),
      subtotalCents: sousTotalCentimes,
      taxCents: taxeCentimes,
      totalCents: sousTotalCentimes + taxeCentimes,
    });
    setDescription('');
    setNouveauOuvert(false);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs text-slate-500">
          Circuit complet : soumission employé → approbation (débit charge / crédit 4280 Personnel dû) → remboursement bancaire.
        </div>
        <BoutonPrincipal onClick={() => setNouveauOuvert(true)}>
          <Plus className="w-3.5 h-3.5" /> Nouvelle note de frais
        </BoutonPrincipal>
      </div>

      <TableauDonnees
        data={notes}
        searchPlaceholder="Rechercher employé, N° ou motif…"
        searchFilter={(c, q) =>
          c.number.toLowerCase().includes(q) ||
          c.employeeName.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q)
        }
        emptyTitle="Aucune note de frais employé"
        emptyDescription="Soumettez une note de frais pour démarrer le circuit d’approbation comptable."
        columns={[
          { key: 'num', header: 'N°', render: (c) => <span className="font-mono text-xs font-semibold">{c.number}</span> },
          { key: 'date', header: 'Date', render: (c) => <span className="font-mono text-xs">{formaterDateFr(c.date)}</span> },
          {
            key: 'emp',
            header: 'Employé & motif',
            render: (c) => (
              <div>
                <div className="text-xs font-semibold">{c.employeeName}</div>
                <div className="text-[11px] text-slate-400">
                  {c.description}
                  {c.projectId && ` · ${entreprise.projects.find((p) => p.id === c.projectId)?.code || 'Projet'}`}
                </div>
              </div>
            ),
          },
          { key: 'tot', header: 'Total TTC', align: 'right', render: (c) => <span className="text-xs font-semibold">{formaterMontant(c.totalCents, 'HTG')}</span> },
          { key: 'st', header: 'Statut', render: (c) => <BadgeStatut status={c.status} /> },
          {
            key: 'act',
            header: 'Actions',
            align: 'right',
            render: (c) => (
              <div className="flex items-center justify-end gap-1.5">
                {c.status === 'soumise' && (
                  <>
                    <BoutonPrincipal onClick={() => approuverNoteFrais(c.id)}>
                      <Check className="w-3 h-3" /> Approuver
                    </BoutonPrincipal>
                    <BoutonSecondaire onClick={() => refuserNoteFrais(c.id)}>
                      <X className="w-3 h-3" /> Refuser
                    </BoutonSecondaire>
                  </>
                )}
                {c.status === 'approuvée' && (
                  <BoutonPrincipal onClick={() => setCibleRemboursement(c)}>
                    <Receipt className="w-3 h-3" /> Rembourser
                  </BoutonPrincipal>
                )}
                {(c.status === 'remboursée' || c.status === 'refusée') && (
                  <span className="text-[11px] text-slate-400">
                    {c.status === 'remboursée' && c.reimbursedAt ? `Payée le ${formaterDateFr(c.reimbursedAt)}` : 'Clôturée'}
                  </span>
                )}
              </div>
            ),
          },
        ]}
      />

      {nouveauOuvert && (
        <Modale open={true} onClose={() => setNouveauOuvert(false)} title="Soumettre une note de frais employé" maxWidthClass="max-w-md">
          <form onSubmit={gererSoumission} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold mb-1">Employé *</label>
                <select value={employeId} onChange={(e) => setEmployeId(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {entreprise.employees.map((e) => (
                    <option key={e.id} value={e.id}>{e.firstName} {e.lastName}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Date</label>
                <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1">Description *</label>
              <input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Ex : Déplacement client Jacmel" className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold mb-1">Compte de charge</label>
                <select value={compteId} onChange={(e) => setCompteId(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {entreprise.accounts.filter((a) => a.nature === 'charges').map((a) => (
                    <option key={a.id} value={a.id}>{a.code} {a.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Projet (optionnel)</label>
                <select value={projetId} onChange={(e) => setProjetId(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  <option value="">Aucun projet</option>
                  {entreprise.projects.map((p) => (
                    <option key={p.id} value={p.id}>{p.code} — {p.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block font-semibold mb-1">Montant HT (HTG)</label>
                <input type="number" step="0.01" required value={montantHt} onChange={(e) => setMontantHt(e.target.value)} className="w-full px-2.5 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Taxe</label>
                <select value={tauxTaxeId} onChange={(e) => setTauxTaxeId(e.target.value)} className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {entreprise.taxRates.filter((t) => !t.isWithholding).map((t) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <BoutonSecondaire onClick={() => setNouveauOuvert(false)}>Annuler</BoutonSecondaire>
              <BoutonPrincipal type="submit">Soumettre la note</BoutonPrincipal>
            </div>
          </form>
        </Modale>
      )}

      {cibleRemboursement && (
        <Modale
          open={true}
          onClose={() => setCibleRemboursement(null)}
          title={`Rembourser ${cibleRemboursement.number} — ${cibleRemboursement.employeeName}`}
          maxWidthClass="max-w-md"
        >
          <div className="space-y-3 text-xs">
            <div>
              <strong>Montant à rembourser :</strong>{' '}
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                {formaterMontant(cibleRemboursement.totalCents, 'HTG')}
              </span>
            </div>
            <div>
              <label className="block font-semibold mb-1">Compte bancaire / Caisse</label>
              <select value={banqueRemboursementId} onChange={(e) => setBanqueRemboursementId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                {entreprise.bankAccounts.map((b) => (
                  <option key={b.id} value={b.id}>{b.name} ({b.currency})</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Date de remboursement</label>
              <input type="date" value={dateRemboursement} onChange={(e) => setDateRemboursement(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <BoutonSecondaire onClick={() => setCibleRemboursement(null)}>Annuler</BoutonSecondaire>
              <BoutonPrincipal
                onClick={() => {
                  const res = rembourserNoteFrais(cibleRemboursement.id, banqueRemboursementId, dateRemboursement);
                  if (res.ok) setCibleRemboursement(null);
                }}
              >
                Confirmer le décaissement
              </BoutonPrincipal>
            </div>
          </div>
        </Modale>
      )}
    </div>
  );
}

// ----------------------------------------------------------------------------
// 2. PRESTATAIRES INDÉPENDANTS & RÉCAPITULATIF ANNUEL DES RETENUES
// ----------------------------------------------------------------------------
export function OngletPrestataires() {
  const { obtenirEntrepriseActive } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  const syntheses = useMemo(
    () =>
      calculerSynthesePrestataires(
        entreprise.vendors,
        entreprise.purchaseDocuments,
        entreprise.vendorPayments
      ),
    [entreprise.vendors, entreprise.purchaseDocuments, entreprise.vendorPayments]
  );

  const gererExport = (fmt: 'csv' | 'excel') => {
    const lignes = syntheses.map((s) => ({
      Code: s.vendor.code,
      Prestataire: s.vendor.name,
      NIF: s.vendor.nif || '—',
      NbFactures: s.documentsCount,
      TotalFactureHTG: (s.totalBilledBaseCents / 100).toFixed(2),
      RetenuesSourceHTG: (s.totalWithholdingBaseCents / 100).toFixed(2),
      TotalPayeHTG: (s.paidBaseCents / 100).toFixed(2),
    }));
    if (fmt === 'excel') exporterVersExcel('etat_prestataires_annuel.xlsx', 'Prestataires', lignes);
    else exporterVersCsv('etat_prestataires_annuel.csv', lignes);
  };

  return (
    <Carte
      title="Suivi des prestataires indépendants & retenues à la source"
      subtitle="Cumul annuel des honoraires facturés, retenues fiscales et décaissements (équivalent déclaration DGI / 1099)"
      action={
        <div className="flex gap-2">
          <BoutonSecondaire onClick={() => gererExport('csv')}>
            <Download className="w-3.5 h-3.5" /> CSV
          </BoutonSecondaire>
          <BoutonSecondaire onClick={() => gererExport('excel')}>
            <Download className="w-3.5 h-3.5" /> Excel
          </BoutonSecondaire>
        </div>
      }
    >
      {syntheses.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-500">
          Aucun fournisseur marqué comme prestataire indépendant (`isContractor`).
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 text-left">Prestataire</th>
                <th className="py-2 text-left">NIF / Matricule</th>
                <th className="py-2 text-right">Factures</th>
                <th className="py-2 text-right">Total facturé</th>
                <th className="py-2 text-right">Retenue source</th>
                <th className="py-2 text-right">Net payé</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {syntheses.map((s) => (
                <tr key={s.vendor.id}>
                  <td className="py-2.5">
                    <div className="font-semibold">{s.vendor.name}</div>
                    <div className="text-[11px] text-slate-400">{s.vendor.email}</div>
                  </td>
                  <td className="py-2.5 font-mono text-slate-500">{s.vendor.nif || '—'}</td>
                  <td className="py-2.5 text-right font-mono">{s.documentsCount}</td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-semibold">
                    {formaterMontant(s.totalBilledBaseCents, 'HTG')}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-amber-700 dark:text-amber-400">
                    {formaterMontant(s.totalWithholdingBaseCents, 'HTG')}
                  </td>
                  <td className="py-2.5 text-right font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                    {formaterMontant(s.paidBaseCents, 'HTG')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Carte>
  );
}
