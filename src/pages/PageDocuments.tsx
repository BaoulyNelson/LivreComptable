// ============================================================================
// MODULE 3.10 — PIÈCES JOINTES & BIBLIOTHÈQUE DOCUMENTAIRE
// ============================================================================

import React, { useState } from 'react';
import { FileUp } from 'lucide-react';
import { EntetePage, TableauDonnees } from '../composants/interface/ComposantsCommuns';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import { identifiantSuivantMoteur } from '../moteur/moteurComptable';
import { formaterDateFr, formaterMontant, versCentimes } from '../utilitaires/monnaie';

export function PageDocuments() {
  const { obtenirEntrepriseActive, ajouterPieceJointe } = utiliserMagasinApplication();
  const company = obtenirEntrepriseActive();
  const [yearFilter, setYearFilter] = useState('tous');

  const docs = company.attachments.filter((a) =>
    yearFilter === 'tous' ? true : a.fiscalYear === yearFilter
  );

  const handleUpload = (file: File) => {
    ajouterPieceJointe({
      id: identifiantSuivantMoteur('att'),
      fileName: file.name,
      fileType: file.type || 'application/pdf',
      sizeBytes: file.size,
      fiscalYear: '2026-2027',
      uploadedAt: new Date().toISOString(),
      uploadedBy: 'Utilisateur actuel',
      extractedVendor: 'Extraction simulée',
      extractedDate: '2026-11-22',
      extractedAmountCents: versCentimes(12_500),
    });
  };

  return (
    <div className="space-y-6">
      <EntetePage
        title="Pièces jointes & bibliothèque documentaire"
        subtitle="Reçus numérisés, factures fournisseurs, contrats et justificatifs classés par exercice"
        actions={
          <label className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-lg bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer">
            <input
              type="file"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUpload(f);
              }}
            />
            <FileUp className="w-4 h-4" /> Importer un justificatif
          </label>
        }
      />

      <div className="flex gap-2">
        {['tous', '2026-2027', '2025-2026'].map((yr) => (
          <button
            key={yr}
            type="button"
            onClick={() => setYearFilter(yr)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
              yearFilter === yr
                ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent'
                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
            }`}
          >
            {yr === 'tous' ? 'Tous les exercices' : `Exercice ${yr}`}
          </button>
        ))}
      </div>

      <TableauDonnees
        data={docs}
        searchPlaceholder="Rechercher un fichier ou fournisseur extrait…"
        searchFilter={(d, q) =>
          d.fileName.toLowerCase().includes(q) || (d.extractedVendor || '').toLowerCase().includes(q)
        }
        columns={[
          { key: 'name', header: 'Fichier', render: (d) => <span className="font-semibold text-xs">{d.fileName}</span> },
          { key: 'yr', header: 'Exercice', render: (d) => <span className="font-mono text-xs">{d.fiscalYear}</span> },
          { key: 'date', header: 'Ajouté le', render: (d) => <span className="font-mono text-xs">{formaterDateFr(d.uploadedAt)}</span> },
          {
            key: 'link',
            header: 'Transaction liée',
            render: (d) => <span className="font-mono text-xs">{d.linkedLabel || 'Non rattaché'}</span>,
          },
          {
            key: 'ocr',
            header: 'Données extraites (simulées)',
            render: (d) =>
              d.extractedAmountCents ? (
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  {d.extractedVendor} · {formaterMontant(d.extractedAmountCents, 'HTG')}
                </span>
              ) : (
                <span className="text-xs text-slate-400">—</span>
              ),
          },
        ]}
      />
    </div>
  );
}
