// ============================================================================
// UTILITAIRES D'EXPORTATION & IMPORTATION RÉELS (PDF A4, EXCEL .XLSX, CSV)
// ============================================================================

import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import type {
  BulletinPaie,
  Client,
  DocumentVente,
  ParametresEntreprise,
} from '../types/comptabilite';
import { formaterDateFr, formaterMontant } from './monnaie';

function normaliserTexteExport(texte: unknown): string {
  if (texte === null || texte === undefined) return '';
  return String(texte)
    .replace(/[\u202F\u00A0\u2009\u2007]/g, ' ')
    .replace(/\u2212/g, '-');
}

function normaliserTextePdf(texte: unknown): string {
  return normaliserTexteExport(texte)
    .replace(/\u2026/g, '...')
    .replace(/\u2192/g, '->');
}

function ecrireTextePdf(
  pdf: jsPDF,
  texte: unknown,
  x: number,
  y: number,
  options?: Parameters<jsPDF['text']>[3]
): void {
  pdf.text(normaliserTextePdf(texte), x, y, options);
}

/** Exporte un tableau d'objets vers un fichier Excel (.xlsx). */
export function exporterVersExcel(
  nomFichier: string,
  nomFeuille: string,
  lignes: Record<string, unknown>[]
): void {
  const lignesPropres = lignes.map((ligne) => {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(ligne)) {
      out[k] = typeof v === 'string' ? normaliserTexteExport(v) : v;
    }
    return out;
  });
  const feuille = XLSX.utils.json_to_sheet(lignesPropres);
  const classeur = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(classeur, feuille, nomFeuille.slice(0, 31));
  XLSX.writeFile(classeur, nomFichier.endsWith('.xlsx') ? nomFichier : `${nomFichier}.xlsx`);
}

/** Exporte un tableau d'objets vers un fichier CSV UTF-8 avec séparateur point-virgule (standard Excel FR). */
export function exporterVersCsv(nomFichier: string, lignes: Record<string, unknown>[]): void {
  if (lignes.length === 0) return;
  const entetes = Object.keys(lignes[0]);
  const echapperCellule = (val: unknown) => {
    const texte = normaliserTexteExport(val);
    return `"${texte.replace(/"/g, '""')}"`;
  };
  const lignesCsv = [
    entetes.map(echapperCellule).join(';'),
    ...lignes.map((ligne) => entetes.map((h) => echapperCellule(ligne[h])).join(';')),
  ];
  const blob = new Blob(['\uFEFF' + lignesCsv.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  telechargerBlob(blob, nomFichier.endsWith('.csv') ? nomFichier : `${nomFichier}.csv`);
}

/** Lit un fichier Excel ou CSV importé par l'utilisateur et retourne ses colonnes et lignes. */
export async function analyserTableurImporte(fichier: File): Promise<{
  headers: string[];
  rows: Record<string, string>[];
}> {
  const tampon = await fichier.arrayBuffer();
  const classeur = XLSX.read(tampon, { type: 'array' });
  const premiereFeuille = classeur.SheetNames[0];
  if (!premiereFeuille) throw new Error('Le fichier ne contient aucune feuille lisible.');
  const feuille = classeur.Sheets[premiereFeuille];
  const lignesBrutes = XLSX.utils.sheet_to_json<Record<string, unknown>>(feuille, { defval: '' });
  const headers = lignesBrutes.length > 0 ? Object.keys(lignesBrutes[0]) : [];
  const rows = lignesBrutes.map((r) => {
    const propre: Record<string, string> = {};
    for (const h of headers) {
      propre[h] = String(r[h] ?? '').trim();
    }
    return propre;
  });
  return { headers, rows };
}

export function telechargerBlob(blob: Blob, nomFichier: string): void {
  const url = URL.createObjectURL(blob);
  const lien = document.createElement('a');
  lien.href = url;
  lien.download = nomFichier;
  document.body.appendChild(lien);
  lien.click();
  document.body.removeChild(lien);
  URL.revokeObjectURL(url);
}

/** Génère un PDF A4 professionnel pour une facture, un devis ou un avoir. */
export function genererPdfDocumentVente(parametres: {
  doc: DocumentVente;
  customer: Client;
  company: ParametresEntreprise;
}): void {
  const { doc, customer, company } = parametres;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  const largeurPage = 210;

  // En-tête couleur marque
  pdf.setFillColor(5, 150, 105);
  pdf.rect(0, 0, largeurPage, 6, 'F');

  let decalageLogoX = 16;
  if (company.logoDataUrl) {
    try {
      const format = company.logoDataUrl.startsWith('data:image/jpeg') ? 'JPEG' : 'PNG';
      pdf.addImage(company.logoDataUrl, format, 16, 13, 18, 18);
      decalageLogoX = 38;
    } catch {
      decalageLogoX = 16;
    }
  }

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(18);
  pdf.setTextColor(15, 23, 42);
  ecrireTextePdf(pdf, company.name, decalageLogoX, 22);

  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(71, 85, 105);
  ecrireTextePdf(pdf, `${company.address} · ${company.city}, ${company.country}`, decalageLogoX, 28);
  ecrireTextePdf(pdf, `Tél : ${company.phone} · ${company.email} · NIF : ${company.nif}`, decalageLogoX, 33);

  const libellesType: Record<DocumentVente['type'], string> = {
    facture: 'FACTURE',
    devis: 'DEVIS / ESTIMATION',
    commande: 'BON DE COMMANDE',
    note_credit: 'NOTE DE CRÉDIT',
    recu_vente: 'REÇU DE VENTE',
    bon_livraison: 'BON DE LIVRAISON',
  };

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(16);
  pdf.setTextColor(5, 150, 105);
  ecrireTextePdf(pdf, libellesType[doc.type] || 'DOCUMENT', 194, 22, { align: 'right' });

  pdf.setFontSize(10);
  pdf.setTextColor(15, 23, 42);
  ecrireTextePdf(pdf, `N° ${doc.number}`, 194, 28, { align: 'right' });
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(71, 85, 105);
  ecrireTextePdf(pdf, `Date : ${formaterDateFr(doc.date)}`, 194, 33, { align: 'right' });
  ecrireTextePdf(pdf, `Échéance : ${formaterDateFr(doc.dueDate)}`, 194, 38, { align: 'right' });

  // Bloc Client
  pdf.setDrawColor(226, 232, 240);
  pdf.setFillColor(248, 250, 252);
  pdf.roundedRect(16, 46, 178, 24, 2, 2, 'FD');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9);
  pdf.setTextColor(100, 116, 139);
  ecrireTextePdf(pdf, 'DESTINATAIRE / CLIENT', 20, 52);
  pdf.setFontSize(11);
  pdf.setTextColor(15, 23, 42);
  ecrireTextePdf(pdf, customer.name, 20, 58);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(71, 85, 105);
  ecrireTextePdf(pdf, `${customer.address}, ${customer.city} · NIF : ${customer.nif || '—'}`, 20, 64);

  // Tableau des lignes
  let y = 80;
  pdf.setFillColor(241, 245, 249);
  pdf.rect(16, y, 178, 8, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.setTextColor(51, 65, 85);
  ecrireTextePdf(pdf, 'Description', 19, y + 5.5);
  ecrireTextePdf(pdf, 'Qté', 112, y + 5.5, { align: 'right' });
  ecrireTextePdf(pdf, 'P.U. HT', 142, y + 5.5, { align: 'right' });
  ecrireTextePdf(pdf, 'TCA', 164, y + 5.5, { align: 'right' });
  ecrireTextePdf(pdf, 'Total TTC', 191, y + 5.5, { align: 'right' });

  y += 11;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);

  for (const ligne of doc.lines) {
    if (y > 245) {
      pdf.addPage();
      y = 20;
    }
    pdf.setTextColor(15, 23, 42);
    ecrireTextePdf(pdf, ligne.description.slice(0, 55), 19, y);
    ecrireTextePdf(pdf, String(ligne.quantity), 112, y, { align: 'right' });
    ecrireTextePdf(pdf, formaterMontant(ligne.unitPriceCents, doc.currency, false), 142, y, { align: 'right' });
    ecrireTextePdf(pdf, formaterMontant(ligne.taxCents, doc.currency, false), 164, y, { align: 'right' });
    ecrireTextePdf(pdf, formaterMontant(ligne.totalCents, doc.currency, false), 191, y, { align: 'right' });
    y += 7;
    pdf.setDrawColor(241, 245, 249);
    pdf.line(16, y - 3, 194, y - 3);
  }

  // Totaux
  y += 6;
  const xLibelle = 148;
  const xVal = 191;
  pdf.setFontSize(9.5);
  pdf.setTextColor(71, 85, 105);
  ecrireTextePdf(pdf, 'Sous-total HT :', xLibelle, y, { align: 'right' });
  ecrireTextePdf(pdf, formaterMontant(doc.subtotalCents, doc.currency), xVal, y, { align: 'right' });
  y += 6;
  ecrireTextePdf(pdf, 'Taxes (TCA) :', xLibelle, y, { align: 'right' });
  ecrireTextePdf(pdf, formaterMontant(doc.taxTotalCents, doc.currency), xVal, y, { align: 'right' });
  y += 7;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(11);
  pdf.setTextColor(5, 150, 105);
  ecrireTextePdf(pdf, 'Total TTC :', xLibelle, y, { align: 'right' });
  ecrireTextePdf(pdf, formaterMontant(doc.totalCents, doc.currency), xVal, y, { align: 'right' });
  y += 6;
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(71, 85, 105);
  ecrireTextePdf(pdf, 'Déjà réglé :', xLibelle, y, { align: 'right' });
  ecrireTextePdf(pdf, formaterMontant(doc.paidCents, doc.currency), xVal, y, { align: 'right' });
  y += 6;
  pdf.setFont('helvetica', 'bold');
  pdf.setTextColor(15, 23, 42);
  ecrireTextePdf(pdf, 'Net à payer :', xLibelle, y, { align: 'right' });
  ecrireTextePdf(
    pdf,
    formaterMontant(Math.max(0, doc.totalCents - (doc.withholdingCents || 0) - doc.paidCents), doc.currency),
    xVal,
    y,
    { align: 'right' }
  );

  // Pied de page légal
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.setTextColor(100, 116, 139);
  ecrireTextePdf(pdf, doc.notes || company.defaultInvoiceTerms, 16, 272, { maxWidth: 178 });
  ecrireTextePdf(pdf, doc.legalMentions || company.defaultLegalMentions, 16, 282, { maxWidth: 178 });

  pdf.save(`${doc.number}.pdf`);
}

/** Génère un bulletin de paie individuel PDF A4. */
export function genererPdfBulletinPaie(parametres: {
  payslip: BulletinPaie;
  company: ParametresEntreprise;
  employeeRole: string;
  employeeCode: string;
}): void {
  const { payslip, company, employeeRole, employeeCode } = parametres;
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  pdf.setFillColor(5, 150, 105);
  pdf.rect(0, 0, 210, 6, 'F');

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(16);
  ecrireTextePdf(pdf, 'BULLETIN DE PAIE', 16, 20);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(10);
  ecrireTextePdf(pdf, `Période : ${payslip.periodLabel}`, 194, 20, { align: 'right' });

  pdf.setFontSize(9.5);
  ecrireTextePdf(pdf, `${company.name} · NIF : ${company.nif}`, 16, 28);
  ecrireTextePdf(pdf, `${company.address}, ${company.city}`, 16, 33);

  pdf.setDrawColor(226, 232, 240);
  pdf.setFillColor(248, 250, 252);
  pdf.roundedRect(16, 40, 178, 22, 2, 2, 'FD');
  pdf.setFont('helvetica', 'bold');
  ecrireTextePdf(pdf, `Employé : ${payslip.employeeName} (${employeeCode})`, 20, 48);
  pdf.setFont('helvetica', 'normal');
  ecrireTextePdf(pdf, `Poste : ${employeeRole}`, 20, 55);

  const lignes: [string, string][] = [
    ['Salaire de base mensuel', formaterMontant(payslip.baseSalaryCents, 'HTG')],
    ['Indemnité de transport', formaterMontant(payslip.allowanceCents, 'HTG')],
    ['Heures supplémentaires', formaterMontant(payslip.overtimeCents, 'HTG')],
    ['Primes & gratifications', formaterMontant(payslip.bonusCents, 'HTG')],
    ['SALAIRE BRUT TOTAL', formaterMontant(payslip.grossSalaryCents, 'HTG')],
    ['Retenue ONA Salarié (6 %)', `- ${formaterMontant(payslip.onaEmployeeCents, 'HTG')}`],
    ['Impôt sur le revenu (IRI)', `- ${formaterMontant(payslip.iriTaxCents, 'HTG')}`],
    ['Autres retenues', `- ${formaterMontant(payslip.otherDeductionsCents, 'HTG')}`],
    ['NET À PAYER', formaterMontant(payslip.netPayableCents, 'HTG')],
    ['Cotisation patronale ONA (6 %)', formaterMontant(payslip.onaEmployerCents, 'HTG')],
    ['Cotisation patronale OFATMA (2 %)', formaterMontant(payslip.ofatmaEmployerCents, 'HTG')],
    ['Coût total employeur', formaterMontant(payslip.totalEmployerCostCents, 'HTG')],
  ];

  let y = 74;
  for (const [libelle, val] of lignes) {
    const estTotal = libelle === 'SALAIRE BRUT TOTAL' || libelle === 'NET À PAYER';
    pdf.setFont('helvetica', estTotal ? 'bold' : 'normal');
    pdf.setFontSize(estTotal ? 10.5 : 9.5);
    ecrireTextePdf(pdf, libelle, 20, y);
    ecrireTextePdf(pdf, val, 190, y, { align: 'right' });
    y += estTotal ? 10 : 7;
  }

  pdf.save(
    `Bulletin_${payslip.employeeName.replace(/\s+/g, '_')}_${payslip.periodLabel.replace(/\s+/g, '_')}.pdf`
  );
}

/** Exporte un rapport financier structuré en PDF A4. */
export function genererPdfRapportSimple(parametres: {
  title: string;
  subtitle: string;
  companyName: string;
  columns: string[];
  rows: string[][];
}): void {
  const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
  pdf.setFillColor(5, 150, 105);
  pdf.rect(0, 0, 210, 5, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  ecrireTextePdf(pdf, parametres.title, 15, 18);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(9);
  pdf.setTextColor(100, 116, 139);
  ecrireTextePdf(pdf, `${parametres.companyName} · ${parametres.subtitle}`, 15, 24);

  let y = 34;
  const largeurCol = 180 / Math.max(1, parametres.columns.length);
  pdf.setFillColor(241, 245, 249);
  pdf.rect(15, y - 5, 180, 7, 'F');
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8);
  pdf.setTextColor(15, 23, 42);
  parametres.columns.forEach((c, idx) => {
    ecrireTextePdf(pdf, c.slice(0, 24), 16 + idx * largeurCol, y);
  });

  y += 6;
  pdf.setFont('helvetica', 'normal');
  for (const ligne of parametres.rows) {
    if (y > 280) {
      pdf.addPage();
      y = 20;
    }
    ligne.forEach((cellule, idx) => {
      ecrireTextePdf(pdf, String(cellule).slice(0, 28), 16 + idx * largeurCol, y);
    });
    y += 5.5;
  }

  pdf.save(`${parametres.title.toLowerCase().replace(/[^a-z0-9]+/g, '_')}.pdf`);
}
