// ============================================================================
// MODALES RAPIDES AVANCÉES — REÇU COMPTOIR, BON DE COMMANDE (BC),
// SAISIE PAR LOTS (GRILLE) & MODÈLE RÉCURRENT
// ============================================================================

import React, { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { utiliserMagasinApplication } from '../../etat/magasinApplication';
import { identifiantSuivantMoteur } from '../../moteur/moteurComptable';
import type {
  BonCommandeAchat,
  CodeDevise,
  DocumentVente,
  EncaissementClient,
  LigneBonCommande,
  ModeleRecurrent,
} from '../../types/comptabilite';
import {
  calculerLigneDocument,
  depuisCentimes,
  formaterMontant,
  pourcentageDeCentimes,
  versCentimes,
} from '../../utilitaires/monnaie';
import { BoutonPrincipal, BoutonSecondaire, Modale } from '../interface/ComposantsCommuns';

// ----------------------------------------------------------------------------
// 1. REÇU DE VENTE COMPTOIR IMMÉDIAT (VENTE + ENCAISSEMENT EN 1 ÉTAPE)
// ----------------------------------------------------------------------------
export function ModaleRecuVenteComptoir({ onClose }: { onClose: () => void }) {
  const { obtenirEntrepriseActive, enregistrerRecuVenteImmediat } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  const [clientId, setClientId] = useState(entreprise.customers[0]?.id || '');
  const [date, setDate] = useState('2026-11-22');
  const [produitId, setProduitId] = useState(entreprise.products[0]?.id || '');
  const [description, setDescription] = useState(entreprise.products[0]?.name || 'Vente au comptoir');
  const [qte, setQte] = useState('1');
  const [prixUnitaire, setPrixUnitaire] = useState(
    entreprise.products[0] ? String(depuisCentimes(entreprise.products[0].salePriceCents)) : '5000'
  );
  const [tauxTaxeId, setTauxTaxeId] = useState(entreprise.products[0]?.taxRateId || 'tax_tca10');
  const [compteBancaireId, setCompteBancaireId] = useState(
    entreprise.bankAccounts.find((b) => b.type === 'caisse')?.id || entreprise.bankAccounts[0]?.id || ''
  );
  const [methode, setMethode] = useState<EncaissementClient['method']>('especes');
  const [etablissementId, setEtablissementId] = useState(entreprise.locations?.[0]?.id || '');

  const prod = entreprise.products.find((p) => p.id === produitId);
  const tr = entreprise.taxRates.find((t) => t.id === tauxTaxeId);
  const calc = calculerLigneDocument({
    quantity: parseFloat(qte) || 1,
    unitPriceCents: versCentimes(parseFloat(prixUnitaire) || 0),
    discountPercent: 0,
    taxRatePercent: tr?.ratePercent || 0,
  });

  const gererSoumission = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId || calc.totalCents <= 0) return;

    const num = `REC-${date.slice(0, 4)}-${String(entreprise.salesDocuments.length + 1).padStart(4, '0')}`;
    const doc: DocumentVente = {
      id: identifiantSuivantMoteur('rec'),
      type: 'recu_vente',
      number: num,
      customerId: clientId,
      locationId: etablissementId || undefined,
      date,
      dueDate: date,
      currency: 'HTG',
      exchangeRate: 1,
      lines: [
        {
          id: identifiantSuivantMoteur('sl'),
          productId: produitId || undefined,
          description: description || 'Vente au comptoir',
          quantity: parseFloat(qte) || 1,
          unitPriceCents: versCentimes(parseFloat(prixUnitaire) || 0),
          discountPercent: 0,
          taxRateId: tauxTaxeId,
          accountId: prod?.salesAccountId || 'acc_4100',
          subtotalCents: calc.subtotalCents,
          taxCents: calc.taxCents,
          totalCents: calc.totalCents,
        },
      ],
      shippingCents: 0,
      depositAppliedCents: 0,
      subtotalCents: calc.subtotalCents,
      discountTotalCents: 0,
      taxTotalCents: calc.taxCents,
      withholdingCents: 0,
      totalCents: calc.totalCents,
      paidCents: 0,
      status: 'envoyée',
      templateStyle: 'moderne',
      shareToken: `pub_${Date.now().toString(36)}`,
      createdAt: new Date().toISOString(),
    };

    const res = enregistrerRecuVenteImmediat(doc, compteBancaireId, methode);
    if (res.ok) onClose();
  };

  return (
    <Modale
      open={true}
      onClose={onClose}
      title="Reçu de vente comptoir (encaissement immédiat)"
      subtitle="Comptabilise simultanément la vente (70xx / TCA) et l’encaissement sur la caisse ou banque."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={gererSoumission} className="space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold mb-1">Client</label>
            <select
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {entreprise.customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold mb-1">Article / Service</label>
          <select
            value={produitId}
            onChange={(e) => {
              const id = e.target.value;
              setProduitId(id);
              const p = entreprise.products.find((x) => x.id === id);
              if (p) {
                setDescription(p.name);
                setPrixUnitaire(String(depuisCentimes(p.salePriceCents)));
                setTauxTaxeId(p.taxRateId);
              }
            }}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          >
            <option value="">— Saisie libre —</option>
            {entreprise.products.map((p) => (
              <option key={p.id} value={p.id}>{p.sku} · {p.name}</option>
            ))}
          </select>
        </div>

        <div>
          <label className="block font-semibold mb-1">Description</label>
          <input
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block font-semibold mb-1">Quantité</label>
            <input
              type="number"
              min="0.01"
              step="any"
              value={qte}
              onChange={(e) => setQte(e.target.value)}
              className="w-full px-2.5 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Prix unitaire HT</label>
            <input
              type="number"
              step="0.01"
              value={prixUnitaire}
              onChange={(e) => setPrixUnitaire(e.target.value)}
              className="w-full px-2.5 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Taxe</label>
            <select
              value={tauxTaxeId}
              onChange={(e) => setTauxTaxeId(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {entreprise.taxRates.filter((t) => !t.isWithholding).map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <div>
            <label className="block font-semibold mb-1">Compte d’encaissement</label>
            <select
              value={compteBancaireId}
              onChange={(e) => setCompteBancaireId(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {entreprise.bankAccounts.map((b) => (
                <option key={b.id} value={b.id}>{b.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Mode</label>
            <select
              value={methode}
              onChange={(e) => setMethode(e.target.value as EncaissementClient['method'])}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="especes">Espèces</option>
              <option value="carte">Carte bancaire</option>
              <option value="mobile_money">MonCash / Natcash</option>
              <option value="virement">Virement</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Succursale</label>
            <select
              value={etablissementId}
              onChange={(e) => setEtablissementId(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">Siège / Défaut</option>
              {(entreprise.locations || []).map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 flex items-center justify-between font-bold">
          <span>Total encaissé TTC</span>
          <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400 text-sm">
            {formaterMontant(calc.totalCents, 'HTG')}
          </span>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <BoutonSecondaire onClick={onClose}>Annuler</BoutonSecondaire>
          <BoutonPrincipal type="submit">Encaisser & comptabiliser</BoutonPrincipal>
        </div>
      </form>
    </Modale>
  );
}

// ----------------------------------------------------------------------------
// 2. BON DE COMMANDE FOURNISSEUR (BC)
// ----------------------------------------------------------------------------
export function ModaleBonCommande({ onClose }: { onClose: () => void }) {
  const { obtenirEntrepriseActive, enregistrerBonCommande } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  const [fournisseurId, setFournisseurId] = useState(entreprise.vendors[0]?.id || '');
  const [entrepotId, setEntrepotId] = useState(entreprise.warehouses?.[0]?.id || '');
  const [etablissementId, setEtablissementId] = useState(entreprise.locations?.[0]?.id || '');
  const [date, setDate] = useState('2026-11-22');
  const [dateAttendue, setDateAttendue] = useState('2026-12-05');
  const [devise, setDevise] = useState<CodeDevise>('HTG');
  const [notes, setNotes] = useState('');

  const prodDefaut = entreprise.products.find((p) => p.trackInventory) || entreprise.products[0];
  const [lignes, setLignes] = useState<
    { id: string; productId: string; description: string; qtyOrdered: number; unitCost: string; taxRateId: string }[]
  >([
    {
      id: identifiantSuivantMoteur('pol'),
      productId: prodDefaut?.id || '',
      description: prodDefaut?.name || 'Approvisionnement',
      qtyOrdered: 5,
      unitCost: prodDefaut ? String(depuisCentimes(prodDefaut.purchaseCostCents)) : '2000',
      taxRateId: prodDefaut?.taxRateId || 'tax_tca10',
    },
  ]);

  const taux = entreprise.exchangeRates.find((r) => r.currency === devise)?.rateToBase || 1;

  const lignesCalculees: LigneBonCommande[] = lignes.map((l) => {
    const p = entreprise.products.find((x) => x.id === l.productId);
    return {
      id: l.id,
      productId: l.productId || undefined,
      description: l.description || 'Article commandé',
      qtyOrdered: Number(l.qtyOrdered) || 1,
      qtyReceived: 0,
      unitCostCents: versCentimes(parseFloat(l.unitCost) || 0),
      taxRateId: l.taxRateId,
      accountId: p?.inventoryAccountId || 'acc_1300',
    };
  });

  const sousTotalCentimes = lignesCalculees.reduce((s, l) => s + Math.round(l.qtyOrdered * l.unitCostCents), 0);
  const totalTaxeCentimes = lignesCalculees.reduce((s, l) => {
    const tr = entreprise.taxRates.find((t) => t.id === l.taxRateId);
    return s + pourcentageDeCentimes(Math.round(l.qtyOrdered * l.unitCostCents), tr?.ratePercent || 0);
  }, 0);
  const totalCentimes = sousTotalCentimes + totalTaxeCentimes;

  const soumettreBc = (status: BonCommandeAchat['status']) => {
    if (!fournisseurId || totalCentimes <= 0) return;
    const bc: BonCommandeAchat = {
      id: identifiantSuivantMoteur('po'),
      number: `BC-2026-${String((entreprise.purchaseOrders || []).length + 19).padStart(4, '0')}`,
      vendorId: fournisseurId,
      warehouseId: entrepotId || undefined,
      locationId: etablissementId || undefined,
      date,
      expectedDate: dateAttendue,
      currency: devise,
      exchangeRate: taux,
      lines: lignesCalculees,
      subtotalCents: sousTotalCentimes,
      taxTotalCents: totalTaxeCentimes,
      totalCents: totalCentimes,
      status,
      notes: notes || undefined,
      createdAt: new Date().toISOString(),
    };
    enregistrerBonCommande(bc);
    onClose();
  };

  return (
    <Modale
      open={true}
      onClose={onClose}
      title="Nouveau bon de commande fournisseur (PO)"
      subtitle="Non comptabilisé jusqu’à la réception de marchandise (rapprochement à 3 voies : BC → Réception → Facture)."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4 text-xs">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="sm:col-span-2">
            <label className="block font-semibold mb-1">Fournisseur *</label>
            <select
              value={fournisseurId}
              onChange={(e) => setFournisseurId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {entreprise.vendors.map((v) => (
                <option key={v.id} value={v.id}>{v.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Entrepôt cible</label>
            <select
              value={entrepotId}
              onChange={(e) => setEntrepotId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {(entreprise.warehouses || []).map((w) => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Devise</label>
            <select
              value={devise}
              onChange={(e) => setDevise(e.target.value as CodeDevise)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="HTG">HTG</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold mb-1">Date commande</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Livraison souhaitée</label>
            <input type="date" value={dateAttendue} onChange={(e) => setDateAttendue(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
          </div>
          <div>
            <label className="block font-semibold mb-1">Succursale</label>
            <select value={etablissementId} onChange={(e) => setEtablissementId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
              {(entreprise.locations || []).map((l) => (
                <option key={l.id} value={l.id}>{l.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <table className="w-full text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950 text-slate-500 border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="px-2 py-2 text-left">Article</th>
                <th className="px-2 py-2 text-right w-20">Qté</th>
                <th className="px-2 py-2 text-right w-28">Coût unit.</th>
                <th className="px-2 py-2 text-left w-28">Taxe</th>
                <th className="px-2 py-2 w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {lignes.map((l) => (
                <tr key={l.id}>
                  <td className="p-1.5 space-y-1">
                    <select
                      value={l.productId}
                      onChange={(e) => {
                        const pid = e.target.value;
                        const p = entreprise.products.find((x) => x.id === pid);
                        setLignes((prev) =>
                          prev.map((x) =>
                            x.id === l.id
                              ? {
                                  ...x,
                                  productId: pid,
                                  description: p ? p.name : x.description,
                                  unitCost: p ? String(depuisCentimes(p.purchaseCostCents)) : x.unitCost,
                                }
                              : x
                          )
                        );
                      }}
                      className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      <option value="">— Article libre —</option>
                      {entreprise.products.map((p) => (
                        <option key={p.id} value={p.id}>{p.sku} · {p.name}</option>
                      ))}
                    </select>
                    <input
                      value={l.description}
                      onChange={(e) =>
                        setLignes((prev) => prev.map((x) => (x.id === l.id ? { ...x, description: e.target.value } : x)))
                      }
                      className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </td>
                  <td className="p-1.5 align-top">
                    <input
                      type="number"
                      min="1"
                      value={l.qtyOrdered}
                      onChange={(e) =>
                        setLignes((prev) =>
                          prev.map((x) => (x.id === l.id ? { ...x, qtyOrdered: parseFloat(e.target.value) || 1 } : x))
                        )
                      }
                      className="w-full px-2 py-1 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </td>
                  <td className="p-1.5 align-top">
                    <input
                      type="number"
                      step="0.01"
                      value={l.unitCost}
                      onChange={(e) =>
                        setLignes((prev) => prev.map((x) => (x.id === l.id ? { ...x, unitCost: e.target.value } : x)))
                      }
                      className="w-full px-2 py-1 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </td>
                  <td className="p-1.5 align-top">
                    <select
                      value={l.taxRateId}
                      onChange={(e) =>
                        setLignes((prev) => prev.map((x) => (x.id === l.id ? { ...x, taxRateId: e.target.value } : x)))
                      }
                      className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {entreprise.taxRates.filter((t) => !t.isWithholding).map((t) => (
                        <option key={t.id} value={t.id}>{t.name}</option>
                      ))}
                    </select>
                  </td>
                  <td className="p-1.5 align-top text-center">
                    {lignes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setLignes((prev) => prev.filter((x) => x.id !== l.id))}
                        className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-3 py-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-950">
            <BoutonSecondaire
              onClick={() =>
                setLignes((prev) => [
                  ...prev,
                  {
                    id: identifiantSuivantMoteur('pol'),
                    productId: '',
                    description: 'Nouvelle ligne',
                    qtyOrdered: 1,
                    unitCost: '1000',
                    taxRateId: 'tax_tca10',
                  },
                ])
              }
            >
              <Plus className="w-3.5 h-3.5" /> Ajouter ligne
            </BoutonSecondaire>
            <div className="font-mono font-bold">
              Total commande : {formaterMontant(totalCentimes, devise)}
            </div>
          </div>
        </div>

        <input
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Instructions de livraison / notes internes…"
          className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
        />

        <div className="flex justify-end gap-2">
          <BoutonSecondaire onClick={onClose}>Annuler</BoutonSecondaire>
          <BoutonSecondaire onClick={() => soumettreBc('brouillon')}>Enregistrer brouillon</BoutonSecondaire>
          <BoutonPrincipal onClick={() => soumettreBc('envoyé')}>Émettre le bon de commande</BoutonPrincipal>
        </div>
      </div>
    </Modale>
  );
}

// ----------------------------------------------------------------------------
// 3. SAISIE PAR LOTS (GRILLE RAPIDE FACTURES OU DÉPENSES EN MASSE)
// ----------------------------------------------------------------------------
export function ModaleSaisieParLots({ onClose }: { onClose: () => void }) {
  const { obtenirEntrepriseActive, comptabiliserLotFacturesVente, comptabiliserLotDepenses } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  const [mode, setMode] = useState<'factures' | 'depenses'>('factures');
  const [lignesVentes, setLignesVentes] = useState([
    {
      id: identifiantSuivantMoteur('bs'),
      customerId: entreprise.customers[0]?.id || '',
      description: 'Prestation mensuelle',
      amount: '15000',
      taxRateId: 'tax_tca10',
      date: '2026-11-22',
    },
    {
      id: identifiantSuivantMoteur('bs'),
      customerId: entreprise.customers[1]?.id || entreprise.customers[0]?.id || '',
      description: 'Support technique',
      amount: '10000',
      taxRateId: 'tax_tca10',
      date: '2026-11-22',
    },
  ]);

  const [lignesDepenses, setLignesDepenses] = useState([
    {
      id: identifiantSuivantMoteur('be'),
      vendorId: entreprise.vendors[0]?.id || '',
      accountId: 'acc_6140',
      bankAccountId: entreprise.bankAccounts[0]?.id || '',
      description: 'Fournitures de bureau',
      amount: '4500',
      taxRateId: 'tax_tca10',
      date: '2026-11-22',
    },
  ]);

  const gererSoumission = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'factures') {
      const res = comptabiliserLotFacturesVente(
        lignesVentes.map((r) => ({
          customerId: r.customerId,
          description: r.description,
          amountCents: versCentimes(parseFloat(r.amount) || 0),
          taxRateId: r.taxRateId,
          date: r.date,
        }))
      );
      if (res.ok) onClose();
    } else {
      const res = comptabiliserLotDepenses(
        lignesDepenses.map((r) => ({
          vendorId: r.vendorId,
          accountId: r.accountId,
          bankAccountId: r.bankAccountId,
          description: r.description,
          amountCents: versCentimes(parseFloat(r.amount) || 0),
          taxRateId: r.taxRateId,
          date: r.date,
        }))
      );
      if (res.ok) onClose();
    }
  };

  return (
    <Modale
      open={true}
      onClose={onClose}
      title="Saisie par lots (Édition en masse)"
      subtitle="Créez et comptabilisez plusieurs factures clients ou dépenses en une seule validation."
      maxWidthClass="max-w-4xl"
    >
      <form onSubmit={gererSoumission} className="space-y-4 text-xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('factures')}
            className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
              mode === 'factures'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            Factures clients par lot ({lignesVentes.length})
          </button>
          <button
            type="button"
            onClick={() => setMode('depenses')}
            className={`px-3 py-1.5 rounded-lg font-semibold border cursor-pointer ${
              mode === 'depenses'
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'border-slate-200 dark:border-slate-700'
            }`}
          >
            Dépenses par lot ({lignesDepenses.length})
          </button>
        </div>

        <div className="overflow-x-auto border border-slate-200 dark:border-slate-800 rounded-lg">
          {mode === 'factures' ? (
            <table className="w-full">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-2 py-2 text-left">Client</th>
                  <th className="px-2 py-2 text-left">Date</th>
                  <th className="px-2 py-2 text-left">Description</th>
                  <th className="px-2 py-2 text-right">Montant HT</th>
                  <th className="px-2 py-2 text-left">Taxe</th>
                  <th className="px-2 py-2 w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {lignesVentes.map((r) => (
                  <tr key={r.id}>
                    <td className="p-1.5">
                      <select
                        value={r.customerId}
                        onChange={(e) =>
                          setLignesVentes((prev) => prev.map((x) => (x.id === r.id ? { ...x, customerId: e.target.value } : x)))
                        }
                        className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {entreprise.customers.map((c) => (
                          <option key={c.id} value={c.id}>{c.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-1.5">
                      <input
                        type="date"
                        value={r.date}
                        onChange={(e) =>
                          setLignesVentes((prev) => prev.map((x) => (x.id === r.id ? { ...x, date: e.target.value } : x)))
                        }
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        value={r.description}
                        onChange={(e) =>
                          setLignesVentes((prev) => prev.map((x) => (x.id === r.id ? { ...x, description: e.target.value } : x)))
                        }
                        className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        step="0.01"
                        value={r.amount}
                        onChange={(e) =>
                          setLignesVentes((prev) => prev.map((x) => (x.id === r.id ? { ...x, amount: e.target.value } : x)))
                        }
                        className="w-28 px-2 py-1 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </td>
                    <td className="p-1.5">
                      <select
                        value={r.taxRateId}
                        onChange={(e) =>
                          setLignesVentes((prev) => prev.map((x) => (x.id === r.id ? { ...x, taxRateId: e.target.value } : x)))
                        }
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {entreprise.taxRates.filter((t) => !t.isWithholding).map((t) => (
                          <option key={t.id} value={t.id}>{t.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-1.5 text-center">
                      {lignesVentes.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setLignesVentes((prev) => prev.filter((x) => x.id !== r.id))}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full">
              <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="px-2 py-2 text-left">Fournisseur</th>
                  <th className="px-2 py-2 text-left">Compte charge</th>
                  <th className="px-2 py-2 text-left">Libellé</th>
                  <th className="px-2 py-2 text-right">Montant HT</th>
                  <th className="px-2 py-2 text-left">Payé par</th>
                  <th className="px-2 py-2 w-8" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {lignesDepenses.map((r) => (
                  <tr key={r.id}>
                    <td className="p-1.5">
                      <select
                        value={r.vendorId}
                        onChange={(e) =>
                          setLignesDepenses((prev) => prev.map((x) => (x.id === r.id ? { ...x, vendorId: e.target.value } : x)))
                        }
                        className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {entreprise.vendors.map((v) => (
                          <option key={v.id} value={v.id}>{v.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-1.5">
                      <select
                        value={r.accountId}
                        onChange={(e) =>
                          setLignesDepenses((prev) => prev.map((x) => (x.id === r.id ? { ...x, accountId: e.target.value } : x)))
                        }
                        className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {entreprise.accounts.filter((a) => a.nature === 'charges').map((a) => (
                          <option key={a.id} value={a.id}>{a.code} {a.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-1.5">
                      <input
                        value={r.description}
                        onChange={(e) =>
                          setLignesDepenses((prev) => prev.map((x) => (x.id === r.id ? { ...x, description: e.target.value } : x)))
                        }
                        className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </td>
                    <td className="p-1.5">
                      <input
                        type="number"
                        step="0.01"
                        value={r.amount}
                        onChange={(e) =>
                          setLignesDepenses((prev) => prev.map((x) => (x.id === r.id ? { ...x, amount: e.target.value } : x)))
                        }
                        className="w-24 px-2 py-1 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </td>
                    <td className="p-1.5">
                      <select
                        value={r.bankAccountId}
                        onChange={(e) =>
                          setLignesDepenses((prev) => prev.map((x) => (x.id === r.id ? { ...x, bankAccountId: e.target.value } : x)))
                        }
                        className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      >
                        {entreprise.bankAccounts.map((b) => (
                          <option key={b.id} value={b.id}>{b.name}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-1.5 text-center">
                      {lignesDepenses.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setLignesDepenses((prev) => prev.filter((x) => x.id !== r.id))}
                          className="text-slate-400 hover:text-red-600 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="flex items-center justify-between">
          <BoutonSecondaire
            onClick={() => {
              if (mode === 'factures') {
                setLignesVentes((prev) => [
                  ...prev,
                  {
                    id: identifiantSuivantMoteur('bs'),
                    customerId: entreprise.customers[0]?.id || '',
                    description: 'Prestation complémentaire',
                    amount: '5000',
                    taxRateId: 'tax_tca10',
                    date: '2026-11-22',
                  },
                ]);
              } else {
                setLignesDepenses((prev) => [
                  ...prev,
                  {
                    id: identifiantSuivantMoteur('be'),
                    vendorId: entreprise.vendors[0]?.id || '',
                    accountId: 'acc_6140',
                    bankAccountId: entreprise.bankAccounts[0]?.id || '',
                    description: 'Dépense courante',
                    amount: '2500',
                    taxRateId: 'tax_tca10',
                    date: '2026-11-22',
                  },
                ]);
              }
            }}
          >
            <Plus className="w-3.5 h-3.5" /> Ajouter une ligne
          </BoutonSecondaire>

          <div className="flex items-center gap-2">
            <BoutonSecondaire onClick={onClose}>Annuler</BoutonSecondaire>
            <BoutonPrincipal type="submit">
              Comptabiliser le lot ({mode === 'factures' ? lignesVentes.length : lignesDepenses.length})
            </BoutonPrincipal>
          </div>
        </div>
      </form>
    </Modale>
  );
}

// ----------------------------------------------------------------------------
// 4. CRÉATION DE MODÈLE DE TRANSACTION RÉCURRENTE
// ----------------------------------------------------------------------------
export function ModaleModeleRecurrent({ onClose }: { onClose: () => void }) {
  const { obtenirEntrepriseActive, enregistrerModeleRecurrent } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  const [nom, setNom] = useState('');
  const [categorieDoc, setCategorieDoc] = useState<ModeleRecurrent['docCategory']>('facture');
  const [frequence, setFrequence] = useState<ModeleRecurrent['frequency']>('mensuel');
  const [prochaineDate, setProchaineDate] = useState('2026-11-22');
  const [contactId, setContactId] = useState(entreprise.customers[0]?.id || '');
  const [description, setDescription] = useState('Abonnement mensuel');
  const [montant, setMontant] = useState('25000');
  const [tauxTaxeId, setTauxTaxeId] = useState('tax_tca10');
  const [compteId, setCompteId] = useState('acc_4120');

  const estVente = categorieDoc === 'facture';
  const contacts = estVente ? entreprise.customers : entreprise.vendors;

  const gererSoumission = (e: React.FormEvent) => {
    e.preventDefault();
    const sousTotalCentimes = versCentimes(parseFloat(montant) || 0);
    if (!nom.trim() || sousTotalCentimes <= 0) return;

    const tr = entreprise.taxRates.find((t) => t.id === tauxTaxeId);
    const taxeCentimes = categorieDoc === 'ecriture' ? 0 : pourcentageDeCentimes(sousTotalCentimes, tr?.ratePercent || 0);
    const contact = contacts.find((c) => c.id === contactId) || contacts[0];

    const modele: ModeleRecurrent = {
      id: identifiantSuivantMoteur('rec_tpl'),
      name: nom.trim(),
      docCategory: categorieDoc,
      frequency: frequence,
      nextRunDate: prochaineDate,
      autoPost: true,
      status: 'actif',
      contactId: categorieDoc === 'ecriture' ? undefined : contact?.id,
      contactName: categorieDoc === 'ecriture' ? 'Écriture récurrente' : contact?.name,
      currency: 'HTG',
      exchangeRate: 1,
      bankAccountId: categorieDoc === 'depense' ? entreprise.bankAccounts[0]?.id : undefined,
      lines:
        categorieDoc === 'ecriture'
          ? []
          : [
              {
                id: identifiantSuivantMoteur('rl'),
                description: description || nom.trim(),
                quantity: 1,
                unitPriceCents: sousTotalCentimes,
                discountPercent: 0,
                taxRateId: tauxTaxeId,
                accountId: compteId,
                subtotalCents: sousTotalCentimes,
                taxCents: taxeCentimes,
                totalCents: sousTotalCentimes + taxeCentimes,
              },
            ],
      journalLines:
        categorieDoc === 'ecriture'
          ? [
              { accountId: 'acc_6110', description: description || nom.trim(), debitCents: sousTotalCentimes, creditCents: 0 },
              { accountId: 'acc_4860', description: description || nom.trim(), debitCents: 0, creditCents: sousTotalCentimes },
            ]
          : undefined,
      memo: description || nom.trim(),
      occurrencesGenerated: 0,
    };

    enregistrerModeleRecurrent(modele);
    onClose();
  };

  return (
    <Modale
      open={true}
      onClose={onClose}
      title="Nouveau modèle de transaction récurrente"
      subtitle="Automatisez la génération périodique de factures, dépenses ou dotations comptables."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={gererSoumission} className="space-y-3 text-xs">
        <div>
          <label className="block font-semibold mb-1">Nom du modèle *</label>
          <input
            required
            value={nom}
            onChange={(e) => setNom(e.target.value)}
            placeholder="Ex : Contrat support mensuel Pétion-Ville"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block font-semibold mb-1">Type</label>
            <select
              value={categorieDoc}
              onChange={(e) => {
                const suivant = e.target.value as ModeleRecurrent['docCategory'];
                setCategorieDoc(suivant);
                if (suivant === 'facture') {
                  setContactId(entreprise.customers[0]?.id || '');
                  setCompteId('acc_4120');
                } else {
                  setContactId(entreprise.vendors[0]?.id || '');
                  setCompteId('acc_6110');
                }
              }}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="facture">Facture client</option>
              <option value="depense">Dépense directe</option>
              <option value="facture_fournisseur">Facture fournisseur</option>
              <option value="ecriture">Écriture OD</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Fréquence</label>
            <select
              value={frequence}
              onChange={(e) => setFrequence(e.target.value as ModeleRecurrent['frequency'])}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="hebdomadaire">Hebdomadaire</option>
              <option value="mensuel">Mensuel</option>
              <option value="trimestriel">Trimestriel</option>
              <option value="annuel">Annuel</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Prochaine date</label>
            <input
              type="date"
              value={prochaineDate}
              onChange={(e) => setProchaineDate(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        {categorieDoc !== 'ecriture' && (
          <div>
            <label className="block font-semibold mb-1">{estVente ? 'Client' : 'Fournisseur'}</label>
            <select
              value={contactId}
              onChange={(e) => setContactId(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>
        )}

        <div>
          <label className="block font-semibold mb-1">Libellé de ligne</label>
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div>
            <label className="block font-semibold mb-1">Montant HT (HTG)</label>
            <input
              type="number"
              step="0.01"
              required
              value={montant}
              onChange={(e) => setMontant(e.target.value)}
              className="w-full px-2.5 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Compte</label>
            <select
              value={compteId}
              onChange={(e) => setCompteId(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {entreprise.accounts
                .filter((a) => (estVente ? a.nature === 'produits' : a.nature === 'charges'))
                .map((a) => (
                  <option key={a.id} value={a.id}>{a.code} {a.name}</option>
                ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Taxe</label>
            <select
              value={tauxTaxeId}
              onChange={(e) => setTauxTaxeId(e.target.value)}
              className="w-full px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {entreprise.taxRates.filter((t) => !t.isWithholding).map((t) => (
                <option key={t.id} value={t.id}>{t.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <BoutonSecondaire onClick={onClose}>Annuler</BoutonSecondaire>
          <BoutonPrincipal type="submit">Créer le modèle récurrent</BoutonPrincipal>
        </div>
      </form>
    </Modale>
  );
}
