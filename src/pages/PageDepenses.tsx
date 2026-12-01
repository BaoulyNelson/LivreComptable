// ============================================================================
// MODULE 3.4 — DÉPENSES, ACHATS, FOURNISSEURS & CAPTURE DE REÇUS
// ============================================================================

import React, { useMemo, useState } from 'react';
import { Check, CreditCard, Download, PackageCheck, Plus } from 'lucide-react';
import {
  BadgeStatut,
  BoutonPrincipal,
  BoutonSecondaire,
  Carte,
  CarteStatistique,
  EntetePage,
  Modale,
  OngletsSegmentes,
  TableauDonnees,
} from '../composants/interface/ComposantsCommuns';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import { calculerBalanceAgee, identifiantSuivantMoteur } from '../moteur/moteurComptable';
import type { BonCommandeAchat, DocumentAchat } from '../types/comptabilite';
import { exporterVersCsv, exporterVersExcel } from '../utilitaires/exportations';
import { convertirCentimesVersBase, formaterDateFr, formaterMontant } from '../utilitaires/monnaie';

export function PageDepenses() {
  const {
    obtenirEntrepriseActive,
    activeSubTab,
    definirSousOnglet,
    definirModaleRapide,
    approuverDocumentAchat,
    enregistrerPaiementFournisseur,
    encaisserRemboursementFournisseur,
    receptionnerBonCommande,
    convertirBonCommandeEnFacture,
  } = utiliserMagasinApplication();

  const company = obtenirEntrepriseActive();
  const tab = activeSubTab || 'depenses';
  const [payingBill, setPayingBill] = useState<DocumentAchat | null>(null);
  const [refundingCredit, setRefundingCredit] = useState<DocumentAchat | null>(null);
  const [payBankId, setPayBankId] = useState(company.bankAccounts[0]?.id || '');
  const [receivingPo, setReceivingPo] = useState<BonCommandeAchat | null>(null);
  const [receiveDate, setReceiveDate] = useState('2026-11-22');
  const [receiveWarehouseId, setReceiveWarehouseId] = useState(company.warehouses?.[0]?.id || '');
  const [receivedQtyMap, setReceivedQtyMap] = useState<Record<string, string>>({});

  const expenses = useMemo(
    () =>
      company.purchaseDocuments
        .filter((d) => d.type === 'depense')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [company.purchaseDocuments]
  );

  const bills = useMemo(
    () =>
      company.purchaseDocuments
        .filter((d) => d.type === 'facture_fournisseur' || d.type === 'bon_commande' || d.type === 'avoir_fournisseur')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [company.purchaseDocuments]
  );

  const aging = useMemo(() => {
    const open = company.purchaseDocuments
      .filter(
        (d) =>
          d.type === 'facture_fournisseur' &&
          d.status !== 'payée' &&
          d.status !== 'annulée' &&
          d.status !== 'à_approuver' &&
          d.status !== 'brouillon'
      )
      .map((d) => ({
        contactId: d.vendorId,
        contactName: company.vendors.find((v) => v.id === d.vendorId)?.name || 'Fournisseur',
        dueDate: d.dueDate,
        openAmountBaseCents: convertirCentimesVersBase(
          Math.max(0, d.totalCents - (d.withholdingCents || 0) - d.paidCents),
          d.exchangeRate || 1
        ),
      }));
    return calculerBalanceAgee(open, '2026-11-22');
  }, [company.purchaseDocuments, company.vendors]);

  const getVendorName = (id: string) => company.vendors.find((v) => v.id === id)?.name || '—';

  const handleBatchPayBills = (ids: string[], clear: () => void) => {
    const bank = company.bankAccounts[0];
    if (!bank) return;
    const batchTag = Date.now().toString().slice(-4);
    ids.forEach((id, idx) => {
      const bill = bills.find((b) => b.id === id);
      if (!bill || bill.status === 'à_approuver' || bill.status === 'annulée' || bill.status === 'brouillon') return;
      const due = Math.max(0, bill.totalCents - (bill.withholdingCents || 0) - bill.paidCents);
      if (due <= 0) return;
      enregistrerPaiementFournisseur({
        id: identifiantSuivantMoteur('vpay'),
        number: `PFR-LOT-${batchTag}-${idx + 1}`,
        vendorId: bill.vendorId,
        date: '2026-11-22',
        bankAccountId: bank.id,
        method: 'virement',
        currency: bill.currency,
        exchangeRate: bill.exchangeRate,
        amountCents: due,
        allocations: [{ documentId: bill.id, documentNumber: bill.number, amountCents: due }],
        reference: `LOT-${bill.number}`,
        createdAt: new Date().toISOString(),
      });
    });
    clear();
  };

  return (
    <div className="space-y-6">
      <EntetePage
        title="Dépenses, achats & fournisseurs"
        subtitle="Notes de frais, capture de reçus, factures fournisseurs à payer et paiements par lot"
        actions={
          <>
            <BoutonSecondaire onClick={() => definirModaleRapide('purchase_order')}>
              <Plus className="w-4 h-4" /> Bon de commande
            </BoutonSecondaire>
            <BoutonSecondaire onClick={() => definirModaleRapide('bill')}>
              <Plus className="w-4 h-4" /> Facture fournisseur
            </BoutonSecondaire>
            <BoutonPrincipal onClick={() => definirModaleRapide('expense')}>
              <Plus className="w-4 h-4" /> Saisir une dépense
            </BoutonPrincipal>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <CarteStatistique
          label="Dettes fournisseurs ouvertes"
          value={formaterMontant(aging.totals.totalCents, 'HTG')}
          meta={`${aging.rows.length} fournisseur(s) à régler`}
        />
        <CarteStatistique
          label="Factures en retard"
          value={String(bills.filter((b) => b.status === 'en_retard').length)}
          tone="danger"
          meta="Échéance dépassée"
        />
        <CarteStatistique
          label="À approuver"
          value={String(bills.filter((b) => b.status === 'à_approuver').length)}
          tone="warning"
          meta="En attente de validation"
        />
        <CarteStatistique
          label="Dépenses refacturables"
          value={String(expenses.filter((e) => e.isBillableToCustomer).length)}
          meta="Imputables aux clients"
        />
      </div>

      <OngletsSegmentes
        activeTab={tab}
        onChange={(id) => definirSousOnglet(id)}
        tabs={[
          { id: 'depenses', label: 'Dépenses directes', count: expenses.length },
          { id: 'factures', label: 'Factures fournisseurs', count: bills.length },
          { id: 'commandes', label: 'Bons de commande & réceptions', count: (company.purchaseOrders || []).length },
          { id: 'fournisseurs', label: 'Fournisseurs', count: company.vendors.length },
          { id: 'paiements', label: 'Paiements émis', count: company.vendorPayments.length },
          { id: 'agee', label: 'Balance âgée fournisseurs' },
        ]}
      />

      {/* ONGLET 1 : DÉPENSES */}
      {tab === 'depenses' && (
        <div className="space-y-3">
          <div className="flex justify-end gap-2">
            <BoutonSecondaire
              onClick={() =>
                exporterVersCsv(
                  'depenses.csv',
                  expenses.map((e) => ({
                    Numero: e.number,
                    Date: formaterDateFr(e.date),
                    Fournisseur: getVendorName(e.vendorId),
                    Devise: e.currency,
                    TotalTTC: (e.totalCents / 100).toFixed(2),
                  }))
                )
              }
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </BoutonSecondaire>
            <BoutonSecondaire
              onClick={() =>
                exporterVersExcel(
                  'depenses.xlsx',
                  'Dépenses',
                  expenses.map((e) => ({
                    Numero: e.number,
                    Date: formaterDateFr(e.date),
                    Fournisseur: getVendorName(e.vendorId),
                    Devise: e.currency,
                    TotalTTC: (e.totalCents / 100).toFixed(2),
                  }))
                )
              }
            >
              <Download className="w-3.5 h-3.5" /> Excel
            </BoutonSecondaire>
          </div>
          <TableauDonnees
            data={expenses}
            searchPlaceholder="Rechercher dépense ou fournisseur…"
            searchFilter={(r, q) =>
              r.number.toLowerCase().includes(q) ||
              getVendorName(r.vendorId).toLowerCase().includes(q) ||
              (r.lines[0]?.description || '').toLowerCase().includes(q)
            }
            columns={[
              { key: 'num', header: 'N°', render: (e) => <span className="font-mono text-xs font-semibold">{e.number}</span> },
              { key: 'date', header: 'Date', sortValue: (e) => e.date, render: (e) => <span className="font-mono text-xs">{formaterDateFr(e.date)}</span> },
              {
                key: 'vend',
                header: 'Fournisseur & libellé',
                render: (e) => (
                  <div>
                    <div className="text-xs font-semibold">{getVendorName(e.vendorId)}</div>
                    <div className="text-[11px] text-slate-400">
                      {e.lines[0]?.description}
                      {e.isBillableToCustomer && ' · Refacturable'}
                      {e.isRecurring && ' · Récurrente'}
                    </div>
                  </div>
                ),
              },
              { key: 'tot', header: 'Total TTC', align: 'right', sortValue: (e) => e.totalCents, render: (e) => <span className="text-xs font-semibold">{formaterMontant(e.totalCents, e.currency)}</span> },
              { key: 'st', header: 'Statut', render: (e) => <BadgeStatut status={e.status} /> },
            ]}
          />
        </div>
      )}

      {/* ONGLET 2 : FACTURES FOURNISSEURS */}
      {tab === 'factures' && (
        <TableauDonnees
          data={bills}
          selectable
          bulkActions={(ids, clear) => (
            <BoutonPrincipal onClick={() => handleBatchPayBills(ids, clear)}>
              <CreditCard className="w-3.5 h-3.5" /> Payer la sélection par lot
            </BoutonPrincipal>
          )}
          searchPlaceholder="Rechercher facture fournisseur…"
          searchFilter={(r, q) => r.number.toLowerCase().includes(q) || getVendorName(r.vendorId).toLowerCase().includes(q)}
          columns={[
            { key: 'num', header: 'N° Facture', render: (b) => <span className="font-mono text-xs font-semibold">{b.number}</span> },
            { key: 'date', header: 'Date / Éch.', sortValue: (b) => b.date, render: (b) => <div className="font-mono text-xs">{formaterDateFr(b.date)} <span className="text-slate-400">· {formaterDateFr(b.dueDate)}</span></div> },
            { key: 'vend', header: 'Fournisseur', sortValue: (b) => getVendorName(b.vendorId), render: (b) => <span className="text-xs font-medium">{getVendorName(b.vendorId)}</span> },
            { key: 'tot', header: 'Net à payer', align: 'right', sortValue: (b) => b.totalCents, render: (b) => <span className="text-xs font-semibold">{formaterMontant(b.totalCents - b.withholdingCents, b.currency)}</span> },
            { key: 'st', header: 'Statut', render: (b) => <BadgeStatut status={b.status} /> },
            {
              key: 'act',
              header: 'Action',
              align: 'right',
              render: (b) => {
                const open = Math.max(0, b.totalCents - b.withholdingCents - b.paidCents);
                if (b.status === 'à_approuver') {
                  return (
                    <BoutonSecondaire onClick={() => approuverDocumentAchat(b.id)}>
                      <Check className="w-3.5 h-3.5" /> Approuver
                    </BoutonSecondaire>
                  );
                }
                if (open > 0 && b.status !== 'annulée') {
                  if (b.type === 'avoir_fournisseur') {
                    return (
                      <BoutonSecondaire onClick={() => setRefundingCredit(b)}>
                        Encaisser remboursement
                      </BoutonSecondaire>
                    );
                  }
                  return (
                    <BoutonPrincipal onClick={() => setPayingBill(b)}>Payer</BoutonPrincipal>
                  );
                }
                return <span className="text-xs text-slate-400">Soldée</span>;
              },
            },
          ]}
        />
      )}

      {/* ONGLET 2B : BONS DE COMMANDE & RÉCEPTIONS (CYCLE 3-WAY MATCH) */}
      {tab === 'commandes' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <BoutonPrincipal onClick={() => definirModaleRapide('purchase_order')}>
              <Plus className="w-4 h-4" /> Nouveau bon de commande
            </BoutonPrincipal>
          </div>
          <TableauDonnees
            data={company.purchaseOrders || []}
            searchPlaceholder="Rechercher bon de commande ou fournisseur…"
            searchFilter={(po, q) => po.number.toLowerCase().includes(q) || getVendorName(po.vendorId).toLowerCase().includes(q)}
            columns={[
              { key: 'num', header: 'N° BC', render: (po) => <span className="font-mono text-xs font-semibold">{po.number}</span> },
              { key: 'date', header: 'Date / Livraison', render: (po) => <div className="font-mono text-xs">{formaterDateFr(po.date)} <span className="text-slate-400">· {formaterDateFr(po.expectedDate)}</span></div> },
              { key: 'vend', header: 'Fournisseur', render: (po) => <span className="text-xs font-medium">{getVendorName(po.vendorId)}</span> },
              { key: 'tot', header: 'Total TTC', align: 'right', render: (po) => <span className="text-xs font-semibold">{formaterMontant(po.totalCents, po.currency)}</span> },
              { key: 'st', header: 'Statut', render: (po) => <BadgeStatut status={po.status} /> },
              {
                key: 'act',
                header: 'Cycle 3-Way',
                align: 'right',
                render: (po) => (
                  <div className="flex items-center justify-end gap-1.5">
                    {(po.status === 'envoyé' || po.status === 'brouillon' || po.status === 'partiellement_reçu') && (
                      <BoutonSecondaire
                        onClick={() => {
                          const initMap: Record<string, string> = {};
                          po.lines.forEach((l) => {
                            initMap[l.id] = String(Math.max(0, l.qtyOrdered - l.qtyReceived));
                          });
                          setReceivedQtyMap(initMap);
                          setReceivingPo(po);
                        }}
                      >
                        <PackageCheck className="w-3.5 h-3.5" /> Réceptionner
                      </BoutonSecondaire>
                    )}
                    {po.status !== 'facturé' && po.status !== 'annulé' && (
                      <BoutonPrincipal onClick={() => convertirBonCommandeEnFacture(po.id, '2026-11-22')}>
                        Convertir en facture
                      </BoutonPrincipal>
                    )}
                  </div>
                ),
              },
            ]}
          />

          {(company.goodsReceipts || []).length > 0 && (
            <Carte title="Bons de réception comptabilisés (Dr 1300 Stocks / Cr 2180 FNP)">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                      <th className="py-1.5 text-left">N° Réception</th>
                      <th className="py-1.5 text-left">Bon de commande</th>
                      <th className="py-1.5 text-left">Date</th>
                      <th className="py-1.5 text-right">Valeur entrée (HTG)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(company.goodsReceipts || []).map((gr) => (
                      <tr key={gr.id}>
                        <td className="py-2 font-mono font-semibold">{gr.number}</td>
                        <td className="py-2 font-mono">{gr.purchaseOrderNumber}</td>
                        <td className="py-2 font-mono">{formaterDateFr(gr.date)}</td>
                        <td className="py-2 text-right font-mono font-semibold">{formaterMontant(gr.totalValueBaseCents, 'HTG')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Carte>
          )}
        </div>
      )}

      {/* ONGLET 3 : FOURNISSEURS */}
      {tab === 'fournisseurs' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <BoutonSecondaire onClick={() => definirModaleRapide('vendor')}>
              <Plus className="w-4 h-4" /> Nouveau fournisseur
            </BoutonSecondaire>
          </div>
          <TableauDonnees
            data={company.vendors}
            searchPlaceholder="Rechercher un fournisseur…"
            searchFilter={(r, q) => r.name.toLowerCase().includes(q) || r.city.toLowerCase().includes(q)}
            columns={[
              { key: 'code', header: 'Code', render: (v) => <span className="font-mono text-xs">{v.code}</span> },
              {
                key: 'name',
                header: 'Fournisseur',
                render: (v) => (
                  <div>
                    <div className="text-xs font-semibold">{v.name}</div>
                    <div className="text-[11px] text-slate-400">{v.email} · {v.phone}</div>
                  </div>
                ),
              },
              { key: 'city', header: 'Ville', render: (v) => <span className="text-xs">{v.city}</span> },
              { key: 'curr', header: 'Devise', render: (v) => <span className="font-mono text-xs">{v.currency}</span> },
              { key: 'wh', header: 'Retenue 2 %', render: (v) => <span className="text-xs">{v.subjectToWithholding ? 'Oui' : 'Non'}</span> },
            ]}
          />
        </div>
      )}

      {/* ONGLET 4 : PAIEMENTS FOURNISSEURS */}
      {tab === 'paiements' && (
        <TableauDonnees
          data={company.vendorPayments}
          columns={[
            { key: 'num', header: 'N° Paiement', render: (p) => <span className="font-mono text-xs font-semibold">{p.number}</span> },
            { key: 'date', header: 'Date', render: (p) => <span className="font-mono text-xs">{formaterDateFr(p.date)}</span> },
            { key: 'vend', header: 'Fournisseur', render: (p) => <span className="text-xs font-medium">{getVendorName(p.vendorId)}</span> },
            { key: 'amt', header: 'Montant', align: 'right', render: (p) => <span className="text-xs font-semibold">{formaterMontant(p.amountCents, p.currency)}</span> },
          ]}
        />
      )}

      {/* ONGLET 5 : BALANCE ÂGÉE FOURNISSEURS */}
      {tab === 'agee' && (
        <Carte title="Balance âgée des dettes fournisseurs (en HTG)" subtitle="Uniquement les factures approuvées et ouvertes (cohérent avec le compte 2100)">
          {aging.rows.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              Aucune dette fournisseur ouverte à régler.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 text-left">Fournisseur</th>
                    <th className="py-2 text-right">0–30 jours</th>
                    <th className="py-2 text-right">31–60 jours</th>
                    <th className="py-2 text-right">61–90 jours</th>
                    <th className="py-2 text-right">+90 jours</th>
                    <th className="py-2 text-right">Total à payer</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {aging.rows.map((r) => (
                    <tr key={r.contactId}>
                      <td className="py-2 font-medium">{r.contactName}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(r.currentCents, 'HTG', false)}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(r.days31_60Cents, 'HTG', false)}</td>
                      <td className="py-2 text-right font-mono tabular-nums">{formaterMontant(r.days61_90Cents, 'HTG', false)}</td>
                      <td className="py-2 text-right font-mono tabular-nums text-red-600">{formaterMontant(r.days90PlusCents, 'HTG', false)}</td>
                      <td className="py-2 text-right font-mono tabular-nums font-bold">{formaterMontant(r.totalCents, 'HTG')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Carte>
      )}

      {payingBill && (
        <Modale open={true} onClose={() => setPayingBill(null)} title={`Payer la facture ${payingBill.number}`} maxWidthClass="max-w-md">
          <div className="space-y-4 text-xs">
            <div>
              <strong>Fournisseur :</strong> {getVendorName(payingBill.vendorId)}
            </div>
            <div>
              <strong>Net à payer :</strong>{' '}
              <span className="font-mono font-bold">
                {formaterMontant(payingBill.totalCents - payingBill.withholdingCents - payingBill.paidCents, payingBill.currency)}
              </span>
            </div>
            <div>
              <label className="block font-semibold mb-1">Compte de règlement</label>
              <select value={payBankId} onChange={(e) => setPayBankId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                {company.bankAccounts.map((b) => (
                  <option key={b.id} value={b.id}>{b.name} ({b.currency})</option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <BoutonSecondaire onClick={() => setPayingBill(null)}>Annuler</BoutonSecondaire>
              <BoutonPrincipal
                onClick={() => {
                  const due = payingBill.totalCents - payingBill.withholdingCents - payingBill.paidCents;
                  enregistrerPaiementFournisseur({
                    id: identifiantSuivantMoteur('vpay'),
                    number: `PFR-2026-${String(company.vendorPayments.length + 1).padStart(4, '0')}`,
                    vendorId: payingBill.vendorId,
                    date: '2026-11-22',
                    bankAccountId: payBankId,
                    method: 'virement',
                    currency: payingBill.currency,
                    exchangeRate: payingBill.exchangeRate,
                    amountCents: due,
                    allocations: [{ documentId: payingBill.id, documentNumber: payingBill.number, amountCents: due }],
                    reference: `REG-${payingBill.number}`,
                    createdAt: new Date().toISOString(),
                  });
                  setPayingBill(null);
                }}
              >
                Confirmer le paiement
              </BoutonPrincipal>
            </div>
          </div>
        </Modale>
      )}
      {receivingPo && (
        <Modale
          open={true}
          onClose={() => setReceivingPo(null)}
          title={`Réception marchandise — ${receivingPo.number}`}
          subtitle="Débite le compte 1300 Stocks et crédite le compte 2180 Factures non parvenues."
          maxWidthClass="max-w-xl"
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const receivedByLine: Record<string, number> = {};
              receivingPo.lines.forEach((l) => {
                receivedByLine[l.id] = parseFloat(receivedQtyMap[l.id] || '0') || 0;
              });
              const res = receptionnerBonCommande({
                poId: receivingPo.id,
                date: receiveDate,
                warehouseId: receiveWarehouseId || undefined,
                receivedByLine,
              });
              if (res.ok) setReceivingPo(null);
            }}
            className="space-y-3 text-xs"
          >
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1">Date de réception</label>
                <input type="date" value={receiveDate} onChange={(e) => setReceiveDate(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Entrepôt</label>
                <select value={receiveWarehouseId} onChange={(e) => setReceiveWarehouseId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950">
                  {(company.warehouses || []).map((w) => (
                    <option key={w.id} value={w.id}>{w.name}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
              <table className="w-full">
                <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <tr>
                    <th className="px-2 py-2 text-left">Article</th>
                    <th className="px-2 py-2 text-right">Commandé</th>
                    <th className="px-2 py-2 text-right">Déjà reçu</th>
                    <th className="px-2 py-2 text-right">À réceptionner</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {receivingPo.lines.map((l) => (
                    <tr key={l.id}>
                      <td className="px-2 py-2 font-medium">{l.description}</td>
                      <td className="px-2 py-2 text-right font-mono">{l.qtyOrdered}</td>
                      <td className="px-2 py-2 text-right font-mono text-slate-500">{l.qtyReceived}</td>
                      <td className="px-2 py-2 text-right">
                        <input
                          type="number"
                          min="0"
                          max={Math.max(0, l.qtyOrdered - l.qtyReceived)}
                          value={receivedQtyMap[l.id] || '0'}
                          onChange={(e) => setReceivedQtyMap((prev) => ({ ...prev, [l.id]: e.target.value }))}
                          className="w-20 px-2 py-1 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <BoutonSecondaire onClick={() => setReceivingPo(null)}>Annuler</BoutonSecondaire>
              <BoutonPrincipal type="submit">Comptabiliser la réception</BoutonPrincipal>
            </div>
          </form>
        </Modale>
      )}
      {refundingCredit && (
        <Modale
          open={true}
          onClose={() => setRefundingCredit(null)}
          title={`Encaisser crédit / remboursement — ${refundingCredit.number}`}
          maxWidthClass="max-w-md"
        >
          <div className="space-y-4 text-xs">
            <div>
              <strong>Fournisseur :</strong> {getVendorName(refundingCredit.vendorId)}
            </div>
            <div>
              <strong>Montant disponible :</strong>{' '}
              <span className="font-mono font-bold text-emerald-700 dark:text-emerald-400">
                {formaterMontant(
                  refundingCredit.totalCents - refundingCredit.withholdingCents - refundingCredit.paidCents,
                  refundingCredit.currency
                )}
              </span>
            </div>
            <div>
              <label className="block font-semibold mb-1">Compte destinataire (Banque / Carte / Caisse)</label>
              <select
                value={payBankId}
                onChange={(e) => setPayBankId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              >
                {company.bankAccounts.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.currency})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex justify-end gap-2">
              <BoutonSecondaire onClick={() => setRefundingCredit(null)}>Annuler</BoutonSecondaire>
              <BoutonPrincipal
                onClick={() => {
                  const due =
                    refundingCredit.totalCents -
                    refundingCredit.withholdingCents -
                    refundingCredit.paidCents;
                  encaisserRemboursementFournisseur({
                    vendorCreditId: refundingCredit.id,
                    bankAccountId: payBankId,
                    date: '2026-11-22',
                    amountCents: due,
                    reference: `RMB-${refundingCredit.number}`,
                  });
                  setRefundingCredit(null);
                }}
              >
                Confirmer l'encaissement
              </BoutonPrincipal>
            </div>
          </div>
        </Modale>
      )}
    </div>
  );
}
