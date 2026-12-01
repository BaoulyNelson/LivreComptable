// ============================================================================
// ÉDITEURS DE TRANSACTIONS RAPIDES & APERÇU A4 EN DIRECT — CLAIRLIVRE
// Raccourcis : Entrée = nouvelle ligne, Ctrl+S = enregistrer, Échap = fermer
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  FileUp,
  Plus,
  Printer,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { utiliserMagasinApplication } from '../../etat/magasinApplication';
import { identifiantSuivantMoteur, verifierEquilibreEcriture } from '../../moteur/moteurComptable';
import { FR } from '../../traductions/fr';
import type {
  CodeDevise,
  CodeJournal,
  DocumentAchat,
  DocumentVente,
  LigneDocument,
  LigneEcriture,
  TypeDocumentAchat,
  TypeDocumentVente,
} from '../../types/comptabilite';
import { genererPdfDocumentVente } from '../../utilitaires/exportations';
import {
  calculerLigneDocument,
  depuisCentimes,
  formaterDateFr,
  formaterMontant,
  versCentimes,
} from '../../utilitaires/monnaie';
import { BoutonPrincipal, BoutonSecondaire, Modale } from '../interface/ComposantsCommuns';
import {
  ModaleBonCommande,
  ModaleModeleRecurrent,
  ModaleRecuVenteComptoir,
  ModaleSaisieParLots,
} from './ModalesLotsEtRecurrence';
import {
  ModaleDepotBancaire,
  ModaleRemboursementClient,
  ModaleTacheInterne,
} from './ModalesComplementaires';

export function ModalesCreationRapide() {
  const { quickModal, definirModaleRapide } = utiliserMagasinApplication();

  if (!quickModal) return null;

  return (
    <>
      {(quickModal === 'invoice' ||
        quickModal === 'quote' ||
        quickModal === 'prefacture' ||
        quickModal === 'customer_order') && (
        <ModaleEditeurVente
          docType={
            quickModal === 'quote'
              ? 'devis'
              : quickModal === 'prefacture'
                ? 'prefacture'
                : quickModal === 'customer_order'
                  ? 'commande'
                  : 'facture'
          }
          onClose={() => definirModaleRapide(null)}
        />
      )}
      {quickModal === 'payment_in' && (
        <ModaleEncaissementClient onClose={() => definirModaleRapide(null)} />
      )}
      {quickModal === 'customer_refund' && (
        <ModaleRemboursementClient onClose={() => definirModaleRapide(null)} />
      )}
      {(quickModal === 'expense' || quickModal === 'bill') && (
        <ModaleEditeurAchat
          docType={quickModal === 'expense' ? 'depense' : 'facture_fournisseur'}
          onClose={() => definirModaleRapide(null)}
        />
      )}
      {quickModal === 'customer' && <ModaleNouveauClient onClose={() => definirModaleRapide(null)} />}
      {quickModal === 'vendor' && <ModaleNouveauFournisseur onClose={() => definirModaleRapide(null)} />}
      {quickModal === 'product' && <ModaleNouveauProduit onClose={() => definirModaleRapide(null)} />}
      {quickModal === 'journal' && <ModaleEcritureManuelle onClose={() => definirModaleRapide(null)} />}
      {quickModal === 'transfer' && <ModaleVirementBancaire onClose={() => definirModaleRapide(null)} />}
      {quickModal === 'bank_deposit' && <ModaleDepotBancaire onClose={() => definirModaleRapide(null)} />}
      {quickModal === 'sales_receipt' && <ModaleRecuVenteComptoir onClose={() => definirModaleRapide(null)} />}
      {quickModal === 'purchase_order' && <ModaleBonCommande onClose={() => definirModaleRapide(null)} />}
      {quickModal === 'batch_entry' && <ModaleSaisieParLots onClose={() => definirModaleRapide(null)} />}
      {quickModal === 'recurring_tpl' && <ModaleModeleRecurrent onClose={() => definirModaleRapide(null)} />}
      {quickModal === 'internal_task' && <ModaleTacheInterne onClose={() => definirModaleRapide(null)} />}
    </>
  );
}

// ----------------------------------------------------------------------------
// 1. ÉDITEUR FACTURE / DEVIS AVEC APERÇU A4 EN DIRECT + RACCOURCIS CLAVIER
// ----------------------------------------------------------------------------
export function ModaleEditeurVente({
  docType: typeInitial,
  initialDoc,
  onClose,
}: {
  docType: TypeDocumentVente;
  initialDoc?: DocumentVente;
  onClose: () => void;
}) {
  const { obtenirEntrepriseActive, enregistrerDocumentVente, afficherNotification } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  const [typeDoc, setTypeDoc] = useState<TypeDocumentVente>(initialDoc?.type || typeInitial);
  const [clientId, setClientId] = useState<string>(
    initialDoc?.customerId || entreprise.customers[0]?.id || ''
  );
  const [date, setDate] = useState(initialDoc?.date || '2026-11-22');
  const [echeance, setEcheance] = useState(initialDoc?.dueDate || '2026-12-22');
  const [devise, setDevise] = useState<CodeDevise>(
    initialDoc?.currency || entreprise.settings.primaryCurrency
  );
  const [tauxChange, setTauxChange] = useState<number>(initialDoc?.exchangeRate || 1);
  const [styleModele, setStyleModele] = useState<DocumentVente['templateStyle']>(
    initialDoc?.templateStyle || 'moderne'
  );
  const [fraisLivraison, setFraisLivraison] = useState<string>(
    initialDoc ? String(depuisCentimes(initialDoc.shippingCents)) : '0'
  );
  const [notes, setNotes] = useState(initialDoc?.notes || entreprise.settings.defaultInvoiceTerms);
  const [estRecurrente, setEstRecurrente] = useState(Boolean(initialDoc?.isRecurring));
  const [etablissementId, setEtablissementId] = useState(initialDoc?.locationId || entreprise.locations?.[0]?.id || '');
  const [champsPersonnalises, setChampsPersonnalises] = useState<Record<string, string>>(initialDoc?.customFields || {});

  const [lignes, setLignes] = useState<
    {
      id: string;
      productId: string;
      description: string;
      quantity: number;
      unitPrice: string;
      discountPercent: number;
      taxRateId: string;
      accountId: string;
      costCenterId: string;
    }[]
  >(() => {
    if (initialDoc && initialDoc.lines.length > 0) {
      return initialDoc.lines.map((l) => ({
        id: l.id,
        productId: l.productId || '',
        description: l.description,
        quantity: l.quantity,
        unitPrice: String(depuisCentimes(l.unitPriceCents)),
        discountPercent: l.discountPercent,
        taxRateId: l.taxRateId,
        accountId: l.accountId,
        costCenterId: l.costCenterId || '',
      }));
    }
    const premierProd = entreprise.products[0];
    return [
      {
        id: identifiantSuivantMoteur('sl'),
        productId: premierProd?.id || '',
        description: premierProd?.name || 'Prestation standard',
        quantity: 1,
        unitPrice: premierProd ? String(depuisCentimes(premierProd.salePriceCents)) : '10000',
        discountPercent: 0,
        taxRateId: premierProd?.taxRateId || 'tax_tca10',
        accountId: premierProd?.salesAccountId || 'acc_4100',
        costCenterId: entreprise.costCenters[0]?.id || '',
      },
    ];
  });

  const client = entreprise.customers.find((c) => c.id === clientId) || entreprise.customers[0];

  const gererChangementDevise = (deviseSuivante: CodeDevise) => {
    setDevise(deviseSuivante);
    const taux = entreprise.exchangeRates.find((r) => r.currency === deviseSuivante)?.rateToBase || 1;
    setTauxChange(taux);
  };

  const ajouterLigneVide = () => {
    const cptProduit = entreprise.accounts.find((a) => a.code === '4100') || entreprise.accounts[0];
    setLignes((prev) => [
      ...prev,
      {
        id: identifiantSuivantMoteur('sl'),
        productId: '',
        description: '',
        quantity: 1,
        unitPrice: '0',
        discountPercent: 0,
        taxRateId: client?.defaultTaxId || 'tax_tca10',
        accountId: cptProduit.id,
        costCenterId: entreprise.costCenters[0]?.id || '',
      },
    ]);
  };

  const gererSelectionProduit = (ligneId: string, prodId: string) => {
    const prod = entreprise.products.find((p) => p.id === prodId);
    if (!prod) return;
    const prixDansDeviseDoc = devise === 'HTG' ? prod.salePriceCents : Math.round(prod.salePriceCents / (tauxChange || 1));
    setLignes((prev) =>
      prev.map((l) =>
        l.id === ligneId
          ? {
              ...l,
              productId: prod.id,
              description: prod.name,
              unitPrice: String(depuisCentimes(prixDansDeviseDoc)),
              taxRateId: prod.taxRateId,
              accountId: prod.salesAccountId,
            }
          : l
      )
    );
  };

  const lignesCalculees: (LigneDocument & { withholdingCents: number })[] = useMemo(() => {
    return lignes.map((l) => {
      const tr = entreprise.taxRates.find((t) => t.id === l.taxRateId);
      const calc = calculerLigneDocument({
        quantity: Number(l.quantity) || 0,
        unitPriceCents: versCentimes(parseFloat(l.unitPrice) || 0),
        discountPercent: Number(l.discountPercent) || 0,
        taxRatePercent: tr?.ratePercent || 0,
        isWithholding: tr?.isWithholding,
      });
      return {
        id: l.id,
        productId: l.productId || undefined,
        description: l.description || 'Article / Service',
        quantity: Number(l.quantity) || 0,
        unitPriceCents: versCentimes(parseFloat(l.unitPrice) || 0),
        discountPercent: Number(l.discountPercent) || 0,
        taxRateId: l.taxRateId,
        accountId: l.accountId,
        costCenterId: l.costCenterId || undefined,
        subtotalCents: calc.subtotalCents,
        taxCents: calc.taxCents,
        withholdingCents: calc.withholdingCents,
        totalCents: calc.totalCents,
      };
    });
  }, [lignes, entreprise.taxRates]);

  const sousTotalCentimes = lignesCalculees.reduce((s, l) => s + l.subtotalCents, 0);
  const totalTaxesCentimes = lignesCalculees.reduce((s, l) => s + l.taxCents, 0);
  const totalRetenueCentimes = lignesCalculees.reduce((s, l) => s + l.withholdingCents, 0);
  const livraisonCentimes = versCentimes(parseFloat(fraisLivraison) || 0);
  const totalCentimes = sousTotalCentimes + totalTaxesCentimes + livraisonCentimes;
  const netARecevoirCentimes = Math.max(0, totalCentimes - totalRetenueCentimes);

  const prefixes: Record<TypeDocumentVente, string> = {
    facture: entreprise.settings.invoicePrefix,
    prefacture: 'PRF',
    devis: entreprise.settings.quotePrefix,
    commande: 'CMD',
    note_credit: 'NCR',
    recu_vente: 'REC',
    bon_livraison: 'BL',
  };

  const numeroDoc =
    initialDoc?.number ||
    `${prefixes[typeDoc]}-${date.slice(0, 4)}-${String(entreprise.salesDocuments.length + 1).padStart(4, '0')}`;

  const gererSauvegarde = (validerEtComptabiliser: boolean) => {
    if (!client) {
      afficherNotification({ title: FR.erreurs.champObligatoire, variant: 'erreur' });
      return;
    }
    if (totalCentimes <= 0) {
      afficherNotification({ title: FR.erreurs.montantInvalide, variant: 'erreur' });
      return;
    }

    const lignesPropres: LigneDocument[] = lignesCalculees.map(({ withholdingCents: _w, ...reste }) => reste);

    const doc: DocumentVente = {
      id: initialDoc?.id || identifiantSuivantMoteur('inv'),
      type: typeDoc,
      number: numeroDoc,
      customerId: client.id,
      date,
      dueDate: echeance,
      currency: devise,
      exchangeRate: tauxChange,
      lines: lignesPropres,
      shippingCents: livraisonCentimes,
      depositAppliedCents: 0,
      subtotalCents: sousTotalCentimes,
      discountTotalCents: 0,
      taxTotalCents: totalTaxesCentimes,
      withholdingCents: totalRetenueCentimes,
      totalCents: totalCentimes,
      paidCents: typeDoc === 'recu_vente' && validerEtComptabiliser ? netARecevoirCentimes : initialDoc?.paidCents || 0,
      status: !validerEtComptabiliser ? 'brouillon' : typeDoc === 'recu_vente' ? 'payée' : 'envoyée',
      notes,
      locationId: etablissementId || undefined,
      customFields: Object.keys(champsPersonnalises).length > 0 ? champsPersonnalises : undefined,
      legalMentions: entreprise.settings.defaultLegalMentions,
      templateStyle: styleModele,
      isRecurring: estRecurrente,
      recurringInterval: estRecurrente ? 'mensuel' : undefined,
      shareToken: initialDoc?.shareToken || `pub_${Date.now().toString(36)}`,
      createdAt: initialDoc?.createdAt || new Date().toISOString(),
    };

    const res = enregistrerDocumentVente(doc, validerEtComptabiliser);
    if (res.ok) onClose();
  };

  // Raccourci Ctrl+S pour enregistrer
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        gererSauvegarde(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const docApercu: DocumentVente = {
    id: 'preview',
    type: typeDoc,
    number: numeroDoc,
    customerId: client?.id || '',
    date,
    dueDate: echeance,
    currency: devise,
    exchangeRate: tauxChange,
    lines: lignesCalculees,
    shippingCents: livraisonCentimes,
    depositAppliedCents: 0,
    subtotalCents: sousTotalCentimes,
    discountTotalCents: 0,
    taxTotalCents: totalTaxesCentimes,
    withholdingCents: totalRetenueCentimes,
    totalCents: totalCentimes,
    paidCents: 0,
    status: 'brouillon',
    notes,
    templateStyle: styleModele,
    shareToken: 'preview',
    createdAt: '',
  };

  return (
    <Modale
      open={true}
      onClose={onClose}
      title={`${initialDoc ? 'Modifier' : 'Nouveau'} document de vente — ${numeroDoc}`}
      subtitle="Saisie rapide · Entrée sur une ligne ajoute une ligne · Ctrl+S valide et comptabilise"
      maxWidthClass="max-w-7xl"
    >
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Colonne Gauche : Formulaire rapide */}
        <div className="xl:col-span-7 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Type</label>
              <select
                value={typeDoc}
                onChange={(e) => setTypeDoc(e.target.value as TypeDocumentVente)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="facture">Facture</option>
                <option value="prefacture">Préfacture / Proforma</option>
                <option value="devis">Devis / Estimation</option>
                <option value="commande">Bon de commande</option>
                <option value="note_credit">Note de crédit</option>
                <option value="recu_vente">Reçu de vente</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Client *</label>
              <select
                value={clientId}
                onChange={(e) => {
                  const cid = e.target.value;
                  setClientId(cid);
                  const c = entreprise.customers.find((x) => x.id === cid);
                  if (c) gererChangementDevise(c.currency);
                }}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {entreprise.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.currency})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Devise</label>
              <select
                value={devise}
                onChange={(e) => gererChangementDevise(e.target.value as CodeDevise)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="HTG">HTG</option>
                <option value="USD">USD</option>
                <option value="EUR">EUR</option>
                <option value="CAD">CAD</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Date</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Échéance</label>
              <input
                type="date"
                value={echeance}
                onChange={(e) => setEcheance(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Taux ({devise}/HTG)</label>
              <input
                type="number"
                step="0.01"
                value={tauxChange}
                disabled={devise === 'HTG'}
                onChange={(e) => setTauxChange(parseFloat(e.target.value) || 1)}
                className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Modèle A4</label>
              <select
                value={styleModele}
                onChange={(e) => setStyleModele(e.target.value as DocumentVente['templateStyle'])}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                <option value="moderne">Moderne Émeraude</option>
                <option value="classique">Classique Structuré</option>
                <option value="minimal">Minimal Épuré</option>
              </select>
            </div>
          </div>

          {((entreprise.locations || []).length > 0 ||
            (entreprise.customFieldDefs || []).some(
              (f) => f.isActive && (f.entityScope === 'facture' || f.entityScope === 'tous')
            )) && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(entreprise.locations || []).length > 0 && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">Succursale</label>
                  <select
                    value={etablissementId}
                    onChange={(e) => setEtablissementId(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="">Siège / Non affecté</option>
                    {(entreprise.locations || []).map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              {(entreprise.customFieldDefs || [])
                .filter((f) => f.isActive && (f.entityScope === 'facture' || f.entityScope === 'tous'))
                .map((cf) => (
                  <div key={cf.id}>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">{cf.label}</label>
                    {cf.fieldType === 'liste' && cf.options ? (
                      <select
                        value={champsPersonnalises[cf.key] || ''}
                        onChange={(e) => setChampsPersonnalises((prev) => ({ ...prev, [cf.key]: e.target.value }))}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        <option value="">—</option>
                        {cf.options.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={cf.fieldType === 'date' ? 'date' : cf.fieldType === 'nombre' ? 'number' : 'text'}
                        value={champsPersonnalises[cf.key] || ''}
                        onChange={(e) => setChampsPersonnalises((prev) => ({ ...prev, [cf.key]: e.target.value }))}
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    )}
                  </div>
                ))}
            </div>
          )}

          {/* Tableau dynamique des lignes */}
          <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="px-2 py-2 text-left">Produit / Description</th>
                    <th className="px-2 py-2 text-right w-16">Qté</th>
                    <th className="px-2 py-2 text-right w-24">P.U. HT</th>
                    <th className="px-2 py-2 text-right w-16">Rem.%</th>
                    <th className="px-2 py-2 text-left w-28">Taxe</th>
                    <th className="px-2 py-2 text-right w-24">Total</th>
                    <th className="px-2 py-2 w-8" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {lignes.map((l, idx) => {
                    const compLine = lignesCalculees[idx];
                    return (
                      <tr key={l.id}>
                        <td className="p-1.5 space-y-1">
                          <select
                            value={l.productId}
                            onChange={(e) => gererSelectionProduit(l.id, e.target.value)}
                            className="w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            <option value="">— Article libre —</option>
                            {entreprise.products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.sku} · {p.name}
                              </option>
                            ))}
                          </select>
                          <input
                            type="text"
                            value={l.description}
                            onChange={(e) =>
                              setLignes((prev) =>
                                prev.map((x) => (x.id === l.id ? { ...x, description: e.target.value } : x))
                              )
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                ajouterLigneVide();
                              }
                            }}
                            placeholder="Description détaillée…"
                            className="w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                        </td>
                        <td className="p-1.5 align-top">
                          <input
                            type="number"
                            min="0.01"
                            step="any"
                            value={l.quantity}
                            onChange={(e) =>
                              setLignes((prev) =>
                                prev.map((x) =>
                                  x.id === l.id ? { ...x, quantity: parseFloat(e.target.value) || 0 } : x
                                )
                              )
                            }
                            className="w-full px-1.5 py-1 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                        </td>
                        <td className="p-1.5 align-top">
                          <input
                            type="number"
                            step="0.01"
                            value={l.unitPrice}
                            onChange={(e) =>
                              setLignes((prev) =>
                                prev.map((x) => (x.id === l.id ? { ...x, unitPrice: e.target.value } : x))
                              )
                            }
                            className="w-full px-1.5 py-1 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                        </td>
                        <td className="p-1.5 align-top">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={l.discountPercent}
                            onChange={(e) =>
                              setLignes((prev) =>
                                prev.map((x) =>
                                  x.id === l.id ? { ...x, discountPercent: parseFloat(e.target.value) || 0 } : x
                                )
                              )
                            }
                            className="w-full px-1.5 py-1 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          />
                        </td>
                        <td className="p-1.5 align-top">
                          <select
                            value={l.taxRateId}
                            onChange={(e) =>
                              setLignes((prev) =>
                                prev.map((x) => (x.id === l.id ? { ...x, taxRateId: e.target.value } : x))
                              )
                            }
                            className="w-full px-1.5 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                          >
                            {entreprise.taxRates.map((t) => (
                              <option key={t.id} value={t.id}>
                                {t.code} ({t.ratePercent}%)
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="p-1.5 align-top text-right font-mono tabular-nums font-semibold pt-2.5">
                          {formaterMontant(compLine?.totalCents || 0, devise, false)}
                        </td>
                        <td className="p-1.5 align-top pt-2">
                          {lignes.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setLignes((prev) => prev.filter((x) => x.id !== l.id))}
                              className="text-slate-400 hover:text-red-600 cursor-pointer"
                              aria-label="Supprimer ligne"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <button
                type="button"
                onClick={ajouterLigneVide}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Ajouter une ligne (Entrée)
              </button>
              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 cursor-pointer">
                <input
                  type="checkbox"
                  checked={estRecurrente}
                  onChange={(e) => setEstRecurrente(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600"
                />
                Facture récurrente (mensuelle)
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 mb-1">Notes / Conditions</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1.5 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Sous-total HT</span>
                <span className="font-mono tabular-nums">{formaterMontant(sousTotalCentimes, devise)}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500">Frais de livraison</span>
                <input
                  type="number"
                  step="0.01"
                  value={fraisLivraison}
                  onChange={(e) => setFraisLivraison(e.target.value)}
                  className="w-24 px-1.5 py-0.5 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Taxes (TCA)</span>
                <span className="font-mono tabular-nums">{formaterMontant(totalTaxesCentimes, devise)}</span>
              </div>
              {totalRetenueCentimes > 0 && (
                <div className="flex justify-between text-amber-700 dark:text-amber-400">
                  <span>Retenue à la source</span>
                  <span className="font-mono tabular-nums">-{formaterMontant(totalRetenueCentimes, devise)}</span>
                </div>
              )}
              <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800 flex justify-between font-bold text-sm text-emerald-700 dark:text-emerald-400">
                <span>{totalRetenueCentimes > 0 ? 'Net à recevoir' : 'Total TTC'}</span>
                <span className="font-mono tabular-nums">{formaterMontant(netARecevoirCentimes, devise)}</span>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <BoutonSecondaire
              onClick={() => {
                if (client) genererPdfDocumentVente({ doc: docApercu, customer: client, company: entreprise.settings });
              }}
            >
              <Printer className="w-3.5 h-3.5" /> Exporter PDF A4
            </BoutonSecondaire>
            <div className="flex items-center gap-2">
              <BoutonSecondaire onClick={() => gererSauvegarde(false)}>
                {FR.actions.enregistrerBrouillon}
              </BoutonSecondaire>
              <BoutonPrincipal onClick={() => gererSauvegarde(true)}>
                <CheckCircle2 className="w-3.5 h-3.5" /> {FR.actions.valider}
              </BoutonPrincipal>
            </div>
          </div>
        </div>

        {/* Colonne Droite : Aperçu du document A4 en direct */}
        <div className="xl:col-span-5 bg-slate-100 dark:bg-slate-950 p-4 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col">
          <div className="flex items-center justify-between mb-2 text-[11px] font-semibold text-slate-500">
            <span>Aperçu du document en direct (Format A4)</span>
            <span>Modèle : {styleModele}</span>
          </div>
          <div className="flex-1 bg-white text-slate-900 rounded-lg shadow-sm border border-slate-200 p-5 text-[11px] flex flex-col justify-between min-h-[420px]">
            <div>
              <div
                className={`pb-3 mb-3 flex justify-between items-start ${
                  styleModele === 'moderne'
                    ? 'border-b-2 border-emerald-600'
                    : styleModele === 'classique'
                      ? 'border-b border-slate-800'
                      : 'border-b border-slate-200'
                }`}
              >
                <div>
                  <div className="font-display font-bold text-sm text-slate-900">{entreprise.settings.name}</div>
                  <div className="text-[10px] text-slate-500">{entreprise.settings.address}</div>
                  <div className="text-[10px] text-slate-500">NIF : {entreprise.settings.nif}</div>
                </div>
                <div className="text-right">
                  <div className="font-display font-bold text-sm text-emerald-700 uppercase">
                    {typeDoc === 'devis'
                      ? 'Devis'
                      : typeDoc === 'prefacture'
                        ? 'Préfacture'
                        : typeDoc === 'commande'
                          ? 'Bon de commande'
                          : typeDoc === 'note_credit'
                            ? 'Note de crédit'
                            : typeDoc === 'recu_vente'
                              ? 'Reçu de vente'
                              : 'Facture'}
                  </div>
                  <div className="font-mono font-semibold text-xs">{numeroDoc}</div>
                  <div className="text-[10px] text-slate-500">Date : {formaterDateFr(date)}</div>
                </div>
              </div>

              <div className="mb-4 p-2.5 rounded bg-slate-50 border border-slate-100">
                <div className="text-[10px] text-slate-400 font-semibold">FACTURÉ À</div>
                <div className="font-bold text-xs">{client?.name || '—'}</div>
                <div className="text-[10px] text-slate-500">
                  {client?.address}, {client?.city} · Échéance : {formaterDateFr(echeance)}
                </div>
              </div>

              <table className="w-full text-[10px] mb-4">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-1 text-left">Description</th>
                    <th className="py-1 text-right">Qté</th>
                    <th className="py-1 text-right">P.U.</th>
                    <th className="py-1 text-right">Total TTC</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lignesCalculees.map((cl) => (
                    <tr key={cl.id}>
                      <td className="py-1.5 pr-2">{cl.description}</td>
                      <td className="py-1.5 text-right font-mono">{cl.quantity}</td>
                      <td className="py-1.5 text-right font-mono">{formaterMontant(cl.unitPriceCents, devise, false)}</td>
                      <td className="py-1.5 text-right font-mono font-semibold">{formaterMontant(cl.totalCents, devise, false)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div>
              <div className="flex justify-end mb-3">
                <div className="w-48 space-y-1 text-[10px]">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Sous-total HT</span>
                    <span className="font-mono">{formaterMontant(sousTotalCentimes, devise)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">TCA</span>
                    <span className="font-mono">{formaterMontant(totalTaxesCentimes, devise)}</span>
                  </div>
                  <div className="flex justify-between font-bold text-xs text-emerald-700 pt-1 border-t border-slate-200">
                    <span>Total TTC</span>
                    <span className="font-mono">{formaterMontant(totalCentimes, devise)}</span>
                  </div>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-200 text-[9px] text-slate-400">
                {notes}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Modale>
  );
}

// ----------------------------------------------------------------------------
// 2. ENCAISSEMENT CLIENT (AFFECTATION SUR FACTURES)
// ----------------------------------------------------------------------------
export function ModaleEncaissementClient({
  initialCustomerId,
  initialInvoiceId,
  onClose,
}: {
  initialCustomerId?: string;
  initialInvoiceId?: string;
  onClose: () => void;
}) {
  const { obtenirEntrepriseActive, enregistrerEncaissementClient } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  const [clientId, setClientId] = useState(initialCustomerId || entreprise.customers[0]?.id || '');
  const [compteBancaireId, setCompteBancaireId] = useState(entreprise.bankAccounts[0]?.id || '');
  const [date, setDate] = useState('2026-11-22');
  const [methode, setMethode] = useState<'virement' | 'especes' | 'cheque' | 'carte' | 'mobile_money'>('virement');
  const [reference, setReference] = useState('VIR-CLIENT');
  const [saisieMontant, setSaisieMontant] = useState('');
  const [facturesSelectionnees, setFacturesSelectionnees] = useState<string[]>(initialInvoiceId ? [initialInvoiceId] : []);

  const facturesOuvertes = entreprise.salesDocuments.filter(
    (d) =>
      d.customerId === clientId &&
      d.type === 'facture' &&
      d.status !== 'payée' &&
      d.status !== 'annulée' &&
      d.status !== 'brouillon' &&
      d.totalCents - (d.withholdingCents || 0) - d.paidCents > 0
  );

  const client = entreprise.customers.find((c) => c.id === clientId);
  const devise = client?.currency || 'HTG';
  const taux = entreprise.exchangeRates.find((r) => r.currency === devise)?.rateToBase || 1;

  const totalSuggere = facturesOuvertes
    .filter((i) => facturesSelectionnees.includes(i.id))
    .reduce((s, i) => s + Math.max(0, i.totalCents - (i.withholdingCents || 0) - i.paidCents), 0);

  const montantEffectifCentimes = saisieMontant ? versCentimes(parseFloat(saisieMontant) || 0) : totalSuggere;

  const gererSoumission = (e: React.FormEvent) => {
    e.preventDefault();
    if (montantEffectifCentimes <= 0) return;

    let restant = montantEffectifCentimes;
    const affectations = [];
    for (const inv of facturesOuvertes) {
      if (!facturesSelectionnees.includes(inv.id) || restant <= 0) continue;
      const du = Math.max(0, inv.totalCents - (inv.withholdingCents || 0) - inv.paidCents);
      const affecte = Math.min(du, restant);
      affectations.push({ documentId: inv.id, documentNumber: inv.number, amountCents: affecte });
      restant -= affecte;
    }

    const res = enregistrerEncaissementClient({
      id: identifiantSuivantMoteur('cpay'),
      number: `ENC-2026-${String(entreprise.customerPayments.length + 1).padStart(4, '0')}`,
      customerId: clientId,
      date,
      bankAccountId: compteBancaireId,
      method: methode,
      currency: devise,
      exchangeRate: taux,
      amountCents: montantEffectifCentimes,
      isDeposit: affectations.length === 0,
      allocations: affectations,
      reference,
      createdAt: new Date().toISOString(),
    });
    if (res.ok) onClose();
  };

  return (
    <Modale open={true} onClose={onClose} title="Enregistrer un encaissement client" maxWidthClass="max-w-2xl">
      <form onSubmit={gererSoumission} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Client</label>
            <select
              value={clientId}
              onChange={(e) => {
                setClientId(e.target.value);
                setFacturesSelectionnees([]);
                setSaisieMontant('');
              }}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {entreprise.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.currency})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Compte d'encaissement</label>
            <select
              value={compteBancaireId}
              onChange={(e) => setCompteBancaireId(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {entreprise.bankAccounts.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.currency})
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Mode</label>
            <select
              value={methode}
              onChange={(e) => setMethode(e.target.value as typeof methode)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="virement">Virement bancaire</option>
              <option value="especes">Espèces</option>
              <option value="cheque">Chèque</option>
              <option value="mobile_money">MonCash / NatCash</option>
              <option value="carte">Carte bancaire</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Montant ({devise})</label>
            <input
              type="number"
              step="0.01"
              value={saisieMontant || (totalSuggere ? String(depuisCentimes(totalSuggere)) : '')}
              onChange={(e) => setSaisieMontant(e.target.value)}
              placeholder="0.00"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1.5">
            Factures ouvertes à solder ({facturesOuvertes.length})
          </label>
          {facturesOuvertes.length === 0 ? (
            <p className="text-xs text-slate-500 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
              Aucune facture ouverte : le montant saisi sera comptabilisé en acompte client (compte 2190).
            </p>
          ) : (
            <div className="border border-slate-200 dark:border-slate-800 rounded-lg divide-y divide-slate-100 dark:divide-slate-800 max-h-48 overflow-y-auto">
              {facturesOuvertes.map((inv) => {
                const du = Math.max(0, inv.totalCents - (inv.withholdingCents || 0) - inv.paidCents);
                const coche = facturesSelectionnees.includes(inv.id);
                return (
                  <label
                    key={inv.id}
                    className="flex items-center justify-between px-3 py-2 text-xs hover:bg-slate-50 dark:hover:bg-slate-800/50 cursor-pointer"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={coche}
                        onChange={() =>
                          setFacturesSelectionnees((prev) =>
                            coche ? prev.filter((x) => x !== inv.id) : [...prev, inv.id]
                          )
                        }
                      />
                      <span className="font-mono font-semibold">{inv.number}</span>
                      <span className="text-slate-400">Éch. {formaterDateFr(inv.dueDate)}</span>
                    </span>
                    <span className="font-mono font-semibold">{formaterMontant(du, inv.currency)}</span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Référence bancaire</label>
          <input
            type="text"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <BoutonSecondaire onClick={onClose}>Annuler</BoutonSecondaire>
          <BoutonPrincipal type="submit">Comptabiliser l'encaissement</BoutonPrincipal>
        </div>
      </form>
    </Modale>
  );
}

// ----------------------------------------------------------------------------
// 3. ÉDITEUR DÉPENSE / FACTURE FOURNISSEUR + CAPTURE DE REÇU OCR SIMULÉE
// ----------------------------------------------------------------------------
export function ModaleEditeurAchat({
  docType,
  onClose,
}: {
  docType: TypeDocumentAchat;
  onClose: () => void;
}) {
  const { obtenirEntrepriseActive, enregistrerDocumentAchat, ajouterPieceJointe, afficherNotification } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  const [typeDoc, setTypeDoc] = useState<TypeDocumentAchat>(docType);
  const [fournisseurId, setFournisseurId] = useState(entreprise.vendors[0]?.id || '');
  const [date, setDate] = useState('2026-11-22');
  const [echeance, setEcheance] = useState('2026-12-22');
  const [compteBancaireId, setCompteBancaireId] = useState(entreprise.bankAccounts[0]?.id || '');
  const [compteId, setCompteId] = useState(entreprise.vendors[0]?.defaultExpenseAccountId || 'acc_6140');
  const [description, setDescription] = useState('Achat fournitures / prestation');
  const [saisieMontant, setSaisieMontant] = useState('8500');
  const [tauxTaxeId, setTauxTaxeId] = useState('tax_tca10');
  const [estRefacturable, setEstRefacturable] = useState(false);
  const [clientRefacturableId, setClientRefacturableId] = useState(entreprise.customers[0]?.id || '');
  const [statutOcr, setStatutOcr] = useState<string | null>(null);

  const fournisseur = entreprise.vendors.find((v) => v.id === fournisseurId);
  const devise = fournisseur?.currency || 'HTG';
  const taux = entreprise.exchangeRates.find((r) => r.currency === devise)?.rateToBase || 1;
  const taxe = entreprise.taxRates.find((t) => t.id === tauxTaxeId);

  const calc = calculerLigneDocument({
    quantity: 1,
    unitPriceCents: versCentimes(parseFloat(saisieMontant) || 0),
    discountPercent: 0,
    taxRatePercent: taxe?.ratePercent || 0,
    isWithholding: taxe?.isWithholding,
  });

  // Simulation d'extraction OCR lors du dépôt d'une photo ou d'un PDF de reçu
  const gererDepotRecu = (fichier: File) => {
    const fournisseurSimule = entreprise.vendors[Math.floor(fichier.name.length) % entreprise.vendors.length];
    const montantSimule = 14_250;
    setFournisseurId(fournisseurSimule.id);
    setCompteId(fournisseurSimule.defaultExpenseAccountId);
    setDescription(`Reçu extrait : ${fichier.name.replace(/\.[^.]+$/, '')}`);
    setSaisieMontant(String(montantSimule));
    setStatutOcr(`Extraction simulée réussie : ${fournisseurSimule.name} · ${formaterMontant(versCentimes(montantSimule), fournisseurSimule.currency)}`);

    ajouterPieceJointe({
      id: identifiantSuivantMoteur('att'),
      fileName: fichier.name,
      fileType: fichier.type || 'application/pdf',
      sizeBytes: fichier.size,
      fiscalYear: '2026-2027',
      uploadedAt: new Date().toISOString(),
      uploadedBy: 'Utilisateur actuel',
      extractedVendor: fournisseurSimule.name,
      extractedDate: date,
      extractedAmountCents: versCentimes(montantSimule),
    });
  };

  const gererSoumission = (e: React.FormEvent) => {
    e.preventDefault();
    if (calc.totalCents <= 0) {
      afficherNotification({ title: FR.erreurs.montantInvalide, variant: 'erreur' });
      return;
    }

    const doc: DocumentAchat = {
      id: identifiantSuivantMoteur('pur'),
      type: typeDoc,
      number: `${typeDoc === 'depense' ? 'DEP' : typeDoc === 'avoir_fournisseur' ? 'AVF' : 'FFR'}-2026-${String(entreprise.purchaseDocuments.length + 1).padStart(4, '0')}`,
      vendorId: fournisseurId,
      date,
      dueDate: echeance,
      currency: devise,
      exchangeRate: taux,
      bankAccountId: typeDoc === 'depense' ? compteBancaireId : undefined,
      lines: [
        {
          id: identifiantSuivantMoteur('pl'),
          description,
          quantity: 1,
          unitPriceCents: versCentimes(parseFloat(saisieMontant) || 0),
          discountPercent: 0,
          taxRateId: tauxTaxeId,
          accountId: compteId,
          subtotalCents: calc.subtotalCents,
          taxCents: calc.taxCents,
          totalCents: calc.totalCents,
        },
      ],
      subtotalCents: calc.subtotalCents,
      taxTotalCents: calc.taxCents,
      withholdingCents: calc.withholdingCents,
      totalCents: calc.totalCents,
      paidCents: typeDoc === 'depense' ? calc.totalCents : 0,
      status: typeDoc === 'depense' ? 'payée' : 'approuvée',
      isBillableToCustomer: estRefacturable,
      billableCustomerId: estRefacturable ? clientRefacturableId : undefined,
      createdAt: new Date().toISOString(),
    };

    const res = enregistrerDocumentAchat(doc, true);
    if (res.ok) onClose();
  };

  const comptesCharges = entreprise.accounts.filter((a) => a.nature === 'charges' || a.type === 'stocks');

  return (
    <Modale
      open={true}
      onClose={onClose}
      title={
        typeDoc === 'depense'
          ? 'Nouvelle dépense rapide'
          : typeDoc === 'avoir_fournisseur'
            ? 'Nouvel avoir fournisseur / crédit carte'
            : 'Nouvelle facture fournisseur'
      }
      subtitle="Capture de reçu avec pré-remplissage simulé et comptabilisation immédiate."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={gererSoumission} className="space-y-4">
        {docType !== 'depense' && (
          <div className="flex items-center gap-2 text-xs">
            <span className="font-semibold text-slate-500">Type de pièce :</span>
            <select
              value={typeDoc}
              onChange={(e) => setTypeDoc(e.target.value as TypeDocumentAchat)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 font-semibold"
            >
              <option value="facture_fournisseur">Facture fournisseur</option>
              <option value="avoir_fournisseur">Avoir fournisseur / Crédit sur carte</option>
            </select>
          </div>
        )}
        {/* Zone capture de reçu */}
        <label className="block border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-emerald-500 rounded-xl p-4 text-center cursor-pointer transition-colors bg-slate-50/70 dark:bg-slate-950/60">
          <input
            type="file"
            accept="image/*,.pdf"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) gererDepotRecu(f);
            }}
          />
          <FileUp className="w-5 h-5 mx-auto text-emerald-600 mb-1" />
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            Déposer un reçu (Photo ou PDF) pour extraction automatique simulée
          </div>
          {statutOcr && (
            <div className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-emerald-700 dark:text-emerald-400 font-medium">
              <Sparkles className="w-3.5 h-3.5" /> {statutOcr}
            </div>
          )}
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Fournisseur</label>
            <select
              value={fournisseurId}
              onChange={(e) => {
                setFournisseurId(e.target.value);
                const v = entreprise.vendors.find((x) => x.id === e.target.value);
                if (v) setCompteId(v.defaultExpenseAccountId);
              }}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {entreprise.vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.currency})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Catégorie comptable</label>
            <select
              value={compteId}
              onChange={(e) => setCompteId(e.target.value)}
              className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {comptesCharges.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.code} — {a.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          {typeDoc === 'depense' ? (
            <div>
              <label className="block text-xs font-semibold mb-1">Payé par</label>
              <select
                value={compteBancaireId}
                onChange={(e) => setCompteBancaireId(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {entreprise.bankAccounts.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label className="block text-xs font-semibold mb-1">Échéance</label>
              <input
                type="date"
                value={echeance}
                onChange={(e) => setEcheance(e.target.value)}
                className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold mb-1">Montant HT ({devise})</label>
            <input
              type="number"
              step="0.01"
              value={saisieMontant}
              onChange={(e) => setSaisieMontant(e.target.value)}
              className="w-full px-2.5 py-2 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Taxe</label>
            <select
              value={tauxTaxeId}
              onChange={(e) => setTauxTaxeId(e.target.value)}
              className="w-full px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {entreprise.taxRates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.code} ({t.ratePercent}%)
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold mb-1">Description</label>
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={estRefacturable} onChange={(e) => setEstRefacturable(e.target.checked)} />
            <span>Dépense refacturable au client :</span>
            {estRefacturable && (
              <select
                value={clientRefacturableId}
                onChange={(e) => setClientRefacturableId(e.target.value)}
                className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {entreprise.customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            )}
          </label>
          <div className="font-bold font-mono tabular-nums text-sm">
            Total TTC : {formaterMontant(calc.totalCents, devise)}
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <BoutonSecondaire onClick={onClose}>Annuler</BoutonSecondaire>
          <BoutonPrincipal type="submit">Enregistrer & comptabiliser</BoutonPrincipal>
        </div>
      </form>
    </Modale>
  );
}

// ----------------------------------------------------------------------------
// 4. FORMULAIRES RAPIDES : CLIENT, FOURNISSEUR, PRODUIT, ÉCRITURE, VIREMENT
// ----------------------------------------------------------------------------
function ModaleNouveauClient({ onClose }: { onClose: () => void }) {
  const { obtenirEntrepriseActive, enregistrerClient } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();
  const [nom, setNom] = useState('');
  const [courriel, setCourriel] = useState('');
  const [telephone, setTelephone] = useState('+509 ');
  const [ville, setVille] = useState('Port-au-Prince');
  const [devise, setDevise] = useState<CodeDevise>('HTG');
  const [nif, setNif] = useState('');

  const gererSoumission = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nom.trim()) return;
    enregistrerClient({
      id: identifiantSuivantMoteur('cust'),
      code: `CLI-${String(entreprise.customers.length + 1).padStart(3, '0')}`,
      name: nom.trim(),
      email: courriel || 'client@entreprise.ht',
      phone: telephone,
      address: ville,
      city: ville,
      nif,
      paymentTermsDays: 30,
      currency: devise,
      defaultTaxId: 'tax_tca10',
      category: 'services',
      isActive: true,
      createdAt: '2026-11-22',
    });
    onClose();
  };

  return (
    <Modale open={true} onClose={onClose} title="Nouveau client" maxWidthClass="max-w-lg">
      <form onSubmit={gererSoumission} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold mb-1">Nom / Raison sociale *</label>
          <input required type="text" value={nom} onChange={(e) => setNom(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Courriel</label>
            <input type="email" value={courriel} onChange={(e) => setCourriel(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Téléphone</label>
            <input type="text" value={telephone} onChange={(e) => setTelephone(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Ville</label>
            <input type="text" value={ville} onChange={(e) => setVille(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Devise</label>
            <select value={devise} onChange={(e) => setDevise(e.target.value as CodeDevise)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="HTG">HTG</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">NIF</label>
            <input type="text" value={nif} onChange={(e) => setNif(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <BoutonSecondaire onClick={onClose}>Annuler</BoutonSecondaire>
          <BoutonPrincipal type="submit">Créer le client</BoutonPrincipal>
        </div>
      </form>
    </Modale>
  );
}

function ModaleNouveauFournisseur({ onClose }: { onClose: () => void }) {
  const { obtenirEntrepriseActive, enregistrerFournisseur } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();
  const [nom, setNom] = useState('');
  const [ville, setVille] = useState('Port-au-Prince');
  const [devise, setDevise] = useState<CodeDevise>('HTG');
  const [cptCharge, setCptCharge] = useState('acc_6140');

  const gererSoumission = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nom.trim()) return;
    enregistrerFournisseur({
      id: identifiantSuivantMoteur('vend'),
      code: `FRN-${String(entreprise.vendors.length + 1).padStart(3, '0')}`,
      name: nom.trim(),
      email: 'comptes@fournisseur.ht',
      phone: '+509 2810-0000',
      address: ville,
      city: ville,
      paymentTermsDays: 30,
      currency: devise,
      defaultExpenseAccountId: cptCharge,
      defaultTaxId: 'tax_tca10',
      subjectToWithholding: false,
      isActive: true,
      createdAt: '2026-11-22',
    });
    onClose();
  };

  return (
    <Modale open={true} onClose={onClose} title="Nouveau fournisseur" maxWidthClass="max-w-lg">
      <form onSubmit={gererSoumission} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold mb-1">Nom du fournisseur *</label>
          <input required type="text" value={nom} onChange={(e) => setNom(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Ville</label>
            <input type="text" value={ville} onChange={(e) => setVille(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Devise</label>
            <select value={devise} onChange={(e) => setDevise(e.target.value as CodeDevise)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="HTG">HTG</option>
              <option value="USD">USD</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Compte de charge par défaut</label>
          <select value={cptCharge} onChange={(e) => setCptCharge(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
            {entreprise.accounts.filter((a) => a.nature === 'charges').map((a) => (
              <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
            ))}
          </select>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <BoutonSecondaire onClick={onClose}>Annuler</BoutonSecondaire>
          <BoutonPrincipal type="submit">Créer le fournisseur</BoutonPrincipal>
        </div>
      </form>
    </Modale>
  );
}

function ModaleNouveauProduit({ onClose }: { onClose: () => void }) {
  const { obtenirEntrepriseActive, enregistrerProduit } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();
  const [nom, setNom] = useState('');
  const [type, setType] = useState<'produit' | 'service' | 'lot'>('produit');
  const [prixVente, setPrixVente] = useState('15000');
  const [prixAchat, setPrixAchat] = useState('9000');
  const [qteStock, setQteStock] = useState('10');

  const gererSoumission = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nom.trim()) return;
    enregistrerProduit({
      id: identifiantSuivantMoteur('prod'),
      sku: `ART-${100 + entreprise.products.length + 1}`,
      name: nom.trim(),
      description: 'Catalogue entreprise',
      type,
      category: type === 'service' ? 'Services de conseil & maintenance' : 'Équipements informatiques',
      unit: type === 'service' ? 'prestation' : 'unité',
      salePriceCents: versCentimes(parseFloat(prixVente) || 0),
      purchaseCostCents: type === 'service' ? 0 : versCentimes(parseFloat(prixAchat) || 0),
      taxRateId: 'tax_tca10',
      salesAccountId: type === 'service' ? 'acc_4120' : 'acc_4100',
      cogsAccountId: 'acc_5100',
      inventoryAccountId: 'acc_1300',
      trackInventory: type !== 'service',
      stockQty: type === 'service' ? 0 : parseInt(qteStock, 10) || 0,
      reorderPoint: 5,
      isActive: true,
    });
    onClose();
  };

  return (
    <Modale open={true} onClose={onClose} title="Nouveau produit ou service" maxWidthClass="max-w-lg">
      <form onSubmit={gererSoumission} className="space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="sm:col-span-2">
            <label className="block text-xs font-semibold mb-1">Désignation *</label>
            <input required type="text" value={nom} onChange={(e) => setNom(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Type</label>
            <select value={type} onChange={(e) => setType(e.target.value as typeof type)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="produit">Produit stocké</option>
              <option value="service">Service</option>
              <option value="lot">Kit / Lot</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Prix de vente HT</label>
            <input type="number" step="0.01" value={prixVente} onChange={(e) => setPrixVente(e.target.value)} className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Coût d'achat</label>
            <input type="number" step="0.01" disabled={type === 'service'} value={prixAchat} onChange={(e) => setPrixAchat(e.target.value)} className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Stock initial</label>
            <input type="number" disabled={type === 'service'} value={qteStock} onChange={(e) => setQteStock(e.target.value)} className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-50" />
          </div>
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <BoutonSecondaire onClick={onClose}>Annuler</BoutonSecondaire>
          <BoutonPrincipal type="submit">Ajouter au catalogue</BoutonPrincipal>
        </div>
      </form>
    </Modale>
  );
}

function ModaleEcritureManuelle({ onClose }: { onClose: () => void }) {
  const { obtenirEntrepriseActive, comptabiliserEcritureManuelle } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  const [date, setDate] = useState('2026-11-22');
  const [journal, setJournal] = useState<CodeJournal>('OD');
  const [reference, setReference] = useState(`OD-${Date.now().toString().slice(-4)}`);
  const [memo, setMemo] = useState('Écriture de régularisation');
  const [lignes, setLignes] = useState<
    { id: string; accountId: string; description: string; debit: string; credit: string }[]
  >([
    { id: identifiantSuivantMoteur('jl'), accountId: entreprise.accounts[0].id, description: '', debit: '0', credit: '0' },
    { id: identifiantSuivantMoteur('jl'), accountId: entreprise.accounts[1]?.id || entreprise.accounts[0].id, description: '', debit: '0', credit: '0' },
  ]);

  const lignesConstruites: LigneEcriture[] = lignes.map((l) => {
    const acc = entreprise.accounts.find((a) => a.id === l.accountId) || entreprise.accounts[0];
    return {
      id: l.id,
      accountId: acc.id,
      accountCode: acc.code,
      accountName: acc.name,
      description: l.description || memo,
      debitCents: versCentimes(parseFloat(l.debit) || 0),
      creditCents: versCentimes(parseFloat(l.credit) || 0),
      currency: 'HTG',
    };
  });

  const verificationEquilibre = verifierEquilibreEcriture(lignesConstruites);

  const gererSoumission = (e: React.FormEvent) => {
    e.preventDefault();
    const res = comptabiliserEcritureManuelle({ date, journal, reference, memo, lines: lignesConstruites });
    if (res.ok) onClose();
  };

  return (
    <Modale
      open={true}
      onClose={onClose}
      title="Saisie d'une écriture manuelle (Partie double)"
      subtitle="Seules les écritures strictement équilibrées (Débit = Crédit) sur une période ouverte sont acceptées."
      maxWidthClass="max-w-3xl"
    >
      <form onSubmit={gererSoumission} className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Journal</label>
            <select value={journal} onChange={(e) => setJournal(e.target.value as CodeJournal)} className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
              <option value="OD">OD — Opérations diverses</option>
              <option value="AN">AN — À nouveau</option>
              <option value="BQ">BQ — Banque</option>
              <option value="VE">VE — Ventes</option>
              <option value="AC">AC — Achats</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Référence</label>
            <input type="text" value={reference} onChange={(e) => setReference(e.target.value)} className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Libellé général</label>
            <input type="text" value={memo} onChange={(e) => setMemo(e.target.value)} className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="px-2 py-2 text-left">Compte</th>
                <th className="px-2 py-2 text-left">Libellé ligne</th>
                <th className="px-2 py-2 text-right w-28">Débit (HTG)</th>
                <th className="px-2 py-2 text-right w-28">Crédit (HTG)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {lignes.map((l) => (
                <tr key={l.id}>
                  <td className="p-1.5">
                    <select
                      value={l.accountId}
                      onChange={(e) => setLignes((prev) => prev.map((x) => (x.id === l.id ? { ...x, accountId: e.target.value } : x)))}
                      className="w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {entreprise.accounts.map((a) => (
                        <option key={a.id} value={a.id}>{a.code} — {a.name}</option>
                      ))}
                    </select>
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      value={l.description}
                      onChange={(e) => setLignes((prev) => prev.map((x) => (x.id === l.id ? { ...x, description: e.target.value } : x)))}
                      placeholder="Détail…"
                      className="w-full px-2 py-1 text-xs rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      step="0.01"
                      value={l.debit}
                      onChange={(e) => setLignes((prev) => prev.map((x) => (x.id === l.id ? { ...x, debit: e.target.value } : x)))}
                      className="w-full px-2 py-1 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </td>
                  <td className="p-1.5">
                    <input
                      type="number"
                      step="0.01"
                      value={l.credit}
                      onChange={(e) => setLignes((prev) => prev.map((x) => (x.id === l.id ? { ...x, credit: e.target.value } : x)))}
                      className="w-full px-2 py-1 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() =>
                setLignes((prev) => [...prev, { id: identifiantSuivantMoteur('jl'), accountId: entreprise.accounts[0].id, description: '', debit: '0', credit: '0' }])
              }
              className="text-emerald-700 dark:text-emerald-400 font-semibold hover:underline cursor-pointer"
            >
              + Ajouter une ligne
            </button>
            <div className="flex items-center gap-4 font-mono tabular-nums">
              <span>Débit : {formaterMontant(verificationEquilibre.totalDebitCents, 'HTG')}</span>
              <span>Crédit : {formaterMontant(verificationEquilibre.totalCreditCents, 'HTG')}</span>
              <span className={verificationEquilibre.balanced ? 'text-emerald-600 font-bold' : 'text-red-600 font-bold'}>
                {verificationEquilibre.balanced ? 'Équilibrée' : `Écart : ${formaterMontant(verificationEquilibre.diffCents, 'HTG')}`}
              </span>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <BoutonSecondaire onClick={onClose}>Annuler</BoutonSecondaire>
          <BoutonPrincipal type="submit">Valider l'écriture</BoutonPrincipal>
        </div>
      </form>
    </Modale>
  );
}

function ModaleVirementBancaire({ onClose }: { onClose: () => void }) {
  const { obtenirEntrepriseActive, creerVirementBancaire } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();
  const [sourceId, setSourceId] = useState(entreprise.bankAccounts[0]?.id || '');
  const [destId, setDestId] = useState(entreprise.bankAccounts[2]?.id || entreprise.bankAccounts[1]?.id || '');
  const [montant, setMontant] = useState('50000');
  const [date, setDate] = useState('2026-11-22');
  const [memo, setMemo] = useState('Approvisionnement caisse');

  const gererSoumission = (e: React.FormEvent) => {
    e.preventDefault();
    const res = creerVirementBancaire({
      fromId: sourceId,
      toId: destId,
      amountBaseCents: versCentimes(parseFloat(montant) || 0),
      date,
      memo,
    });
    if (res.ok) onClose();
  };

  return (
    <Modale open={true} onClose={onClose} title="Virement interne entre comptes" maxWidthClass="max-w-lg">
      <form onSubmit={gererSoumission} className="space-y-3">
        <div>
          <label className="block text-xs font-semibold mb-1">Compte source</label>
          <select value={sourceId} onChange={(e) => setSourceId(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
            {entreprise.bankAccounts.map((b) => (
              <option key={b.id} value={b.id}>{b.name} ({b.currency})</option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Compte destinataire</label>
          <select value={destId} onChange={(e) => setDestId(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
            {entreprise.bankAccounts.map((b) => (
              <option key={b.id} value={b.id}>{b.name} ({b.currency})</option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold mb-1">Montant (équivalent HTG)</label>
            <input type="number" step="0.01" value={montant} onChange={(e) => setMontant(e.target.value)} className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1">Motif</label>
          <input type="text" value={memo} onChange={(e) => setMemo(e.target.value)} className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <BoutonSecondaire onClick={onClose}>Annuler</BoutonSecondaire>
          <BoutonPrincipal type="submit">Exécuter le virement</BoutonPrincipal>
        </div>
      </form>
    </Modale>
  );
}
