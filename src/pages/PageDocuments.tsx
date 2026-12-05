// ============================================================================
// MODULE 3.10 — PIÈCES JOINTES & BIBLIOTHÈQUE DOCUMENTAIRE
// ============================================================================

import React, { useEffect, useState } from 'react';
import { Download, Eye, FileUp, Trash2 } from 'lucide-react';
import {
  BoutonPrincipal,
  BoutonSecondaire,
  EntetePage,
  Modale,
  TableauDonnees,
} from '../composants/interface/ComposantsCommuns';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import { clientApi } from '../services/clientApi';
import { utiliserTraduction } from '../traductions';
import type { PieceJointe } from '../types/comptabilite';
import { dateDuJourDansFuseau, formaterDateFr, formaterMontant, versCentimes } from '../utilitaires/monnaie';
import { obtenirPermissionsDepuisEtat } from '../utilitaires/permissionsActions';

const MIME_AUTORISES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'text/csv',
  'text/plain',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-excel',
]);

const EXT_MIME_MAP: Record<string, string> = {
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  csv: 'text/csv',
  txt: 'text/plain',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
};

const MAX_FICHIER_OCTETS = 5 * 1024 * 1024;

function lireFichierDataUrl(fichier: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const lecteur = new FileReader();
    lecteur.onload = () => resolve(String(lecteur.result || ''));
    lecteur.onerror = () => reject(new Error('Impossible de lire le fichier sélectionné.'));
    lecteur.readAsDataURL(fichier);
  });
}

export function PageDocuments() {
  const {
    obtenirEntrepriseActive,
    currentUserRole,
    isSuperuser,
    permissions,
    ajouterPieceJointe,
    supprimerPieceJointeLocal,
    afficherNotification,
  } = utiliserMagasinApplication();
  const { dict, t } = utiliserTraduction();
  const dp = dict.documentsPage;
  const company = obtenirEntrepriseActive();
  const baseCurrency = company.settings.primaryCurrency || 'USD';
  const todayIso = dateDuJourDansFuseau(company.settings.timezone);
  const perms = obtenirPermissionsDepuisEtat({
    currentUserRole,
    isSuperuser,
    permissions,
  });

  const [yearFilter, setYearFilter] = useState('tous');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [supplierName, setSupplierName] = useState('');
  const [documentDate, setDocumentDate] = useState(todayIso);
  const [amountInput, setAmountInput] = useState('');
  const [fiscalYearInput, setFiscalYearInput] = useState(
    company.settings.fiscalYearLabel || todayIso.slice(0, 4)
  );
  const [notesInput, setNotesInput] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const [previewDoc, setPreviewDoc] = useState<{
    doc: PieceJointe;
    url: string;
    mime: string;
    textContent?: string;
  } | null>(null);

  useEffect(() => {
    return () => {
      if (previewDoc?.url) {
        URL.revokeObjectURL(previewDoc.url);
      }
    };
  }, [previewDoc]);

  const fiscalYears = Array.from(
    new Set([
      'tous',
      company.settings.fiscalYearLabel,
      ...company.attachments.map((a) => a.fiscalYear).filter(Boolean),
    ])
  );

  const docs = company.attachments.filter((a) =>
    yearFilter === 'tous' ? true : a.fiscalYear === yearFilter
  );

  const resoudreMimeType = (fichier: File): string => {
    const typeDirect = (fichier.type || '').trim().toLowerCase();
    if (MIME_AUTORISES.has(typeDirect)) return typeDirect;
    const ext = fichier.name.split('.').pop()?.toLowerCase() || '';
    return EXT_MIME_MAP[ext] || typeDirect;
  };

  const reinitialiserModaleUpload = () => {
    setSelectedFile(null);
    setSupplierName('');
    setDocumentDate(todayIso);
    setAmountInput('');
    setFiscalYearInput(company.settings.fiscalYearLabel || todayIso.slice(0, 4));
    setNotesInput('');
    setUploadError(null);
  };

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);
    if (!selectedFile) {
      setUploadError('Veuillez sélectionner un fichier à téléverser.');
      return;
    }
    const mimeType = resoudreMimeType(selectedFile);
    if (!MIME_AUTORISES.has(mimeType)) {
      setUploadError(
        'Format non autorisé. Formats acceptés : PDF, PNG, JPEG, WEBP, GIF, CSV, TXT ou Excel.'
      );
      return;
    }
    if (selectedFile.size === 0 || selectedFile.size > MAX_FICHIER_OCTETS) {
      setUploadError('Le fichier doit faire entre 1 octet et 5 Mo.');
      return;
    }

    const amountNumber = amountInput.trim() ? Number(amountInput) : undefined;
    if (amountNumber !== undefined && (!Number.isFinite(amountNumber) || amountNumber < 0)) {
      setUploadError('Le montant saisi doit être un nombre positif ou vide.');
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await lireFichierDataUrl(selectedFile);
      const res = await clientApi.televerserPieceJointe({
        fileName: selectedFile.name,
        mimeType,
        contentBase64: dataUrl,
        supplierName: supplierName.trim() || undefined,
        documentDate: documentDate || undefined,
        amountCents:
          amountNumber !== undefined ? versCentimes(amountNumber, baseCurrency) : undefined,
        fiscalYear: fiscalYearInput.trim() || company.settings.fiscalYearLabel || todayIso.slice(0, 4),
        notes: notesInput.trim() || undefined,
      });
      if (!res.ok || !res.attachment) {
        setUploadError(res.error || 'Échec du téléversement du justificatif.');
        return;
      }
      ajouterPieceJointe(res.attachment);
      afficherNotification({
        title: 'Justificatif enregistré',
        description: `${res.attachment.fileName} a été stocké de manière sécurisée.`,
        variant: 'succes',
      });
      reinitialiserModaleUpload();
      setUploadOpen(false);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Erreur lors de la lecture du fichier.');
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc: PieceJointe) => {
    const res = await clientApi.telechargerPieceJointeBlob(doc.id, false);
    if (!res.ok || !res.blob) {
      afficherNotification({
        title: 'Téléchargement impossible',
        description: res.error || 'Fichier binaire absent pour ce justificatif.',
        variant: 'erreur',
      });
      return;
    }
    const url = URL.createObjectURL(res.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = doc.fileName || 'justificatif';
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  const handlePreview = async (doc: PieceJointe) => {
    const res = await clientApi.telechargerPieceJointeBlob(doc.id, true);
    if (!res.ok || !res.blob) {
      afficherNotification({
        title: 'Aperçu indisponible',
        description: res.error || 'Fichier binaire absent pour ce justificatif.',
        variant: 'erreur',
      });
      return;
    }
    const mime = (res.contentType || doc.mimeType || doc.fileType || '').toLowerCase();
    let textContent: string | undefined;
    if (mime.startsWith('text/')) {
      textContent = await res.blob.text();
    }
    const url = URL.createObjectURL(res.blob);
    setPreviewDoc({ doc, url, mime, textContent });
  };

  const handleDelete = async (doc: PieceJointe) => {
    const res = await clientApi.supprimerPieceJointe(doc.id);
    if (!res.ok) {
      afficherNotification({
        title: 'Suppression refusée',
        description: res.error || 'Impossible de supprimer cette pièce jointe.',
        variant: 'erreur',
      });
      return;
    }
    supprimerPieceJointeLocal(doc.id);
    afficherNotification({
      title: 'Document supprimé',
      description: `${doc.fileName} a été retiré de la bibliothèque.`,
      variant: 'info',
    });
  };

  return (
    <div className="space-y-6">
      <EntetePage
        title={dp.titre}
        subtitle={dp.sousTitre}
        actions={
          perms.peutGererDocuments ? (
            <BoutonPrincipal
              onClick={() => {
                reinitialiserModaleUpload();
                setUploadOpen(true);
              }}
            >
              <FileUp className="w-4 h-4" /> {dp.importerJustificatif}
            </BoutonPrincipal>
          ) : undefined
        }
      />

      <div className="flex flex-wrap gap-2">
        {fiscalYears.map((yr) => (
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
            {yr === 'tous' ? dp.tousExercices : t('documentsPage.exercicePrefix', { yr })}
          </button>
        ))}
      </div>

      <TableauDonnees
        data={docs}
        searchPlaceholder={dp.rechercherPlaceholder}
        searchFilter={(d, q) =>
          d.fileName.toLowerCase().includes(q) ||
          (d.supplierName || d.extractedVendor || '').toLowerCase().includes(q)
        }
        columns={[
          {
            key: 'name',
            header: dp.colFichier,
            render: (d) => (
              <div>
                <span className="font-semibold text-xs block">{d.fileName}</span>
                {d.sizeBytes > 0 && (
                  <span className="text-[11px] font-mono text-slate-400">
                    {Math.max(1, Math.round(d.sizeBytes / 1024))} Ko
                  </span>
                )}
              </div>
            ),
          },
          { key: 'yr', header: dp.colExercice, render: (d) => <span className="font-mono text-xs">{d.fiscalYear}</span> },
          { key: 'date', header: dp.colAjouteLe, render: (d) => <span className="font-mono text-xs">{formaterDateFr(d.uploadedAt)}</span> },
          {
            key: 'link',
            header: dp.colTransactionLiee,
            render: (d) => <span className="font-mono text-xs">{d.linkedLabel || dp.nonRattache}</span>,
          },
          {
            key: 'meta',
            header: dp.colDonneesExtraites,
            render: (d) => {
              const tiers = d.supplierName || d.extractedVendor;
              const montant = d.amountCents ?? d.extractedAmountCents;
              if (!tiers && !montant) {
                return <span className="text-xs text-slate-400">—</span>;
              }
              return (
                <span className="text-xs text-slate-600 dark:text-slate-300">
                  {tiers || 'Justificatif'}
                  {montant ? ` · ${formaterMontant(montant, baseCurrency)}` : ''}
                </span>
              );
            },
          },
          {
            key: 'actions',
            header: 'Actions',
            align: 'right',
            render: (d) => (
              <div className="inline-flex items-center justify-end gap-1.5">
                <button
                  type="button"
                  onClick={() => void handlePreview(d)}
                  title="Aperçu"
                  className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Eye className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownload(d)}
                  title="Télécharger"
                  className="p-1.5 rounded border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                </button>
                {perms.peutGererDocuments && (
                  <button
                    type="button"
                    onClick={() => void handleDelete(d)}
                    title="Supprimer"
                    className="p-1.5 rounded border border-red-200 dark:border-red-900 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ),
          },
        ]}
      />

      <Modale
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        title={dp.importerJustificatif}
        subtitle="Formats acceptés : PDF, PNG, JPEG, WEBP, GIF, CSV, TXT, XLSX (max. 5 Mo)"
        maxWidthClass="max-w-lg"
      >
        <form noValidate onSubmit={handleUploadSubmit} className="space-y-3.5 text-xs">
          {uploadError && (
            <p
              role="alert"
              className="p-2.5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300"
            >
              {uploadError}
            </p>
          )}
          <div>
            <label htmlFor="doc-fichier" className="block font-semibold mb-1">
              Fichier justificatif *
            </label>
            <input
              id="doc-fichier"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.gif,.csv,.txt,.xlsx,.xls"
              onChange={(e) => {
                setSelectedFile(e.target.files?.[0] || null);
                if (uploadError) setUploadError(null);
              }}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="doc-fournisseur" className="block font-semibold mb-1">
                Tiers / Fournisseur (optionnel)
              </label>
              <input
                id="doc-fournisseur"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="Ex. : EDH, Natcom…"
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="doc-date" className="block font-semibold mb-1">
                Date de la pièce
              </label>
              <input
                id="doc-date"
                type="date"
                value={documentDate}
                onChange={(e) => setDocumentDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="doc-montant" className="block font-semibold mb-1">
                Montant ({baseCurrency})
              </label>
              <input
                id="doc-montant"
                type="number"
                min="0"
                step="0.01"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0.00"
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label htmlFor="doc-exercice" className="block font-semibold mb-1">
                Exercice fiscal
              </label>
              <input
                id="doc-exercice"
                value={fiscalYearInput}
                onChange={(e) => setFiscalYearInput(e.target.value)}
                className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          </div>
          <div>
            <label htmlFor="doc-notes" className="block font-semibold mb-1">
              Notes internes
            </label>
            <textarea
              id="doc-notes"
              rows={2}
              value={notesInput}
              onChange={(e) => setNotesInput(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <BoutonSecondaire type="button" onClick={() => setUploadOpen(false)}>
              Annuler
            </BoutonSecondaire>
            <BoutonPrincipal type="submit" disabled={uploading}>
              <FileUp className="w-3.5 h-3.5" />
              {uploading ? 'Téléversement…' : 'Enregistrer le justificatif'}
            </BoutonPrincipal>
          </div>
        </form>
      </Modale>

      <Modale
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.doc.fileName || 'Aperçu du document'}
        maxWidthClass="max-w-3xl"
      >
        {previewDoc && (
          <div className="space-y-3 text-xs">
            {previewDoc.mime.startsWith('image/') ? (
              <img
                src={previewDoc.url}
                alt={previewDoc.doc.fileName}
                className="max-h-[65vh] mx-auto rounded-lg border border-slate-200 dark:border-slate-800 object-contain"
              />
            ) : previewDoc.mime === 'application/pdf' ? (
              <iframe
                src={previewDoc.url}
                title={previewDoc.doc.fileName}
                className="w-full h-[65vh] rounded-lg border border-slate-200 dark:border-slate-800"
              />
            ) : previewDoc.textContent !== undefined ? (
              <pre className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 max-h-[60vh] overflow-auto font-mono text-[11px]">
                {previewDoc.textContent}
              </pre>
            ) : (
              <div className="py-8 text-center text-slate-500">
                L’aperçu intégré n’est pas disponible pour ce format ({previewDoc.mime}). Utilisez le téléchargement ci-dessous.
              </div>
            )}
            <div className="flex justify-end">
              <BoutonPrincipal onClick={() => void handleDownload(previewDoc.doc)}>
                <Download className="w-3.5 h-3.5" /> Télécharger le fichier
              </BoutonPrincipal>
            </div>
          </div>
        )}
      </Modale>
    </div>
  );
}

