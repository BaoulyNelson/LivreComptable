// ============================================================================
// MODULE 3.3 — VENTES, CLIENTS, PRODUITS, DEVIS, FACTURES & ENCAISSEMENTS
// ============================================================================

import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Download,
  ExternalLink,
  Mail,
  Plus,
  Printer,
  Trash2,
} from 'lucide-react';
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
import {
  ModaleEditeurVente,
  ModaleEncaissementClient,
} from '../composants/transactions/ModalesTransactions';
import { SectionCrmClients } from '../composants/ventes/SectionCrmClients';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import { calculerBalanceAgee } from '../moteur/moteurComptable';
import type { DocumentVente } from '../types/comptabilite';
import {
  exporterVersCsv,
  exporterVersExcel,
  genererPdfDocumentVente,
  genererPdfReleveClient,
} from '../utilitaires/exportations';
import {
  convertirCentimesVersBase,
  formaterDateFr,
  formaterMontant,
} from '../utilitaires/monnaie';

export function PageVentes() {
  const {
    obtenirEntrepriseActive,
    activeSubTab,
    definirSousOnglet,
    definirModaleRapide,
    mettreAJourStatutDocumentVente,
    convertirDevisEnFacture,
    imputerAvoirSurFacture,
    imputerAcompteSurFacture,
    radierCreanceIrrecouvrable,
    definirJetonFacturePublique,
    afficherNotification,
  } = utiliserMagasinApplication();

  const company = obtenirEntrepriseActive();
  const tab = activeSubTab || 'factures';

  const [statusFilter, setStatusFilter] = useState<string>('tous');
  const [editingDoc, setEditingDoc] = useState<DocumentVente | null>(null);
  const [payTarget, setPayTarget] = useState<{ customerId: string; invoiceId: string } | null>(null);
  const [emailPreviewDoc, setEmailPreviewDoc] = useState<DocumentVente | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [applyTargetInvoiceBySource, setApplyTargetInvoiceBySource] = useState<Record<string, string>>({});

  const invoices = useMemo(
    () =>
      company.salesDocuments
        .filter((d) => d.type === 'facture' || d.type === 'note_credit' || d.type === 'recu_vente')
        .filter((d) => (statusFilter === 'tous' ? true : d.status === statusFilter))
        .sort((a, b) => b.date.localeCompare(a.date)),
    [company.salesDocuments, statusFilter]
  );

  const quotes = useMemo(
    () =>
      company.salesDocuments
        .filter((d) => d.type === 'devis' || d.type === 'prefacture' || d.type === 'commande')
        .sort((a, b) => b.date.localeCompare(a.date)),
    [company.salesDocuments]
  );

  const aging = useMemo(() => {
    const open = company.salesDocuments
      .filter((d) => d.type === 'facture' && d.status !== 'payée' && d.status !== 'annulée' && d.status !== 'brouillon')
      .map((d) => ({
        contactId: d.customerId,
        contactName: company.customers.find((c) => c.id === d.customerId)?.name || 'Client',
        dueDate: d.dueDate,
        openAmountBaseCents: convertirCentimesVersBase(
          Math.max(0, d.totalCents - (d.withholdingCents || 0) - d.paidCents),
          d.exchangeRate || 1
        ),
      }));
    return calculerBalanceAgee(open, '2026-11-22');
  }, [company.salesDocuments, company.customers]);

  const unappliedCreditsCents = useMemo(
    () =>
      company.salesDocuments
        .filter((d) => d.type === 'note_credit' && d.status !== 'annulée' && d.status !== 'brouillon')
        .reduce(
          (s, d) =>
            s +
            convertirCentimesVersBase(
              Math.max(0, d.totalCents - (d.withholdingCents || 0) - d.paidCents),
              d.exchangeRate || 1
            ),
          0
        ),
    [company.salesDocuments]
  );

  const totalOpenCents = aging.totals.totalCents;
  const overdueCents = company.salesDocuments
    .filter((d) => d.type === 'facture' && d.status === 'en_retard')
    .reduce(
      (s, d) =>
        s +
        convertirCentimesVersBase(
          Math.max(0, d.totalCents - (d.withholdingCents || 0) - d.paidCents),
          d.exchangeRate || 1
        ),
      0
    );

  const getCustomerName = (id: string) => company.customers.find((c) => c.id === id)?.name || '—';

  const handleExportInvoices = (format: 'excel' | 'csv') => {
    const rows = invoices.map((d) => ({
      Numero: d.number,
      Type: d.type,
      Date: formaterDateFr(d.date),
      Echeance: formaterDateFr(d.dueDate),
      Client: getCustomerName(d.customerId),
      Devise: d.currency,
      TotalTTC: (d.totalCents / 100).toFixed(2),
      Paye: (d.paidCents / 100).toFixed(2),
      Statut: d.status,
    }));
    if (format === 'excel') exporterVersExcel('factures_ventes.xlsx', 'Factures', rows);
    else exporterVersCsv('factures_ventes.csv', rows);
  };

  return (
    <div className="space-y-6">
      <EntetePage
        title="Ventes, facturation & clients"
        subtitle="Devis, factures, encaissements, liens clients partagés et balance âgée"
        actions={
          <>
            <BoutonSecondaire onClick={() => definirModaleRapide('sales_receipt')}>
              <Plus className="w-4 h-4" /> Reçu comptoir
            </BoutonSecondaire>
            <BoutonSecondaire onClick={() => definirModaleRapide('batch_entry')}>
              Saisie par lots
            </BoutonSecondaire>
            <BoutonSecondaire onClick={() => definirModaleRapide('quote')}>
              <Plus className="w-4 h-4" /> Nouveau devis
            </BoutonSecondaire>
            <BoutonSecondaire onClick={() => definirModaleRapide('payment_in')}>
              Encaissement
            </BoutonSecondaire>
            <BoutonPrincipal onClick={() => definirModaleRapide('invoice')}>
              <Plus className="w-4 h-4" /> Nouvelle facture
            </BoutonPrincipal>
          </>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <CarteStatistique
          label="Créances clients ouvertes"
          value={formaterMontant(totalOpenCents, 'HTG')}
          meta={`${aging.rows.length} client(s) avec solde`}
        />
        <CarteStatistique
          label="Factures en retard"
          value={formaterMontant(overdueCents, 'HTG')}
          tone={overdueCents > 0 ? 'danger' : 'positive'}
          meta="Relances recommandées"
        />
        <CarteStatistique
          label="Devis en cours"
          value={String(quotes.filter((q) => q.status !== 'converti').length)}
          meta="Convertibles en facture en 1 clic"
        />
        <CarteStatistique
          label="Catalogue actif"
          value={`${company.products.length} articles`}
          meta={`${company.products.filter((p) => p.trackInventory && p.stockQty <= p.reorderPoint).length} sous le seuil d'alerte`}
        />
      </div>

      <OngletsSegmentes
        activeTab={tab}
        onChange={(id) => definirSousOnglet(id)}
        tabs={[
          { id: 'factures', label: 'Factures & avoirs', count: invoices.length },
          { id: 'devis', label: 'Devis, préfactures & BC', count: quotes.length },
          { id: 'avoirs', label: 'Avoirs & acomptes' },
          { id: 'clients', label: 'Clients', count: company.customers.length },
          { id: 'crm', label: 'CRM, offres & contrats' },
          { id: 'produits', label: 'Produits & services', count: company.products.length },
          { id: 'encaissements', label: 'Encaissements', count: company.customerPayments.length },
          { id: 'agee', label: 'Balance âgée clients' },
        ]}
      />

      {/* ONGLET 1 : FACTURES */}
      {tab === 'factures' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['tous', 'brouillon', 'envoyée', 'vue', 'partiellement_payée', 'en_retard', 'payée', 'annulée'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer ${
                      statusFilter === st
                        ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 border-transparent'
                        : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {st === 'tous' ? 'Toutes' : st.replace(/_/g, ' ')}
                  </button>
                )
              )}
            </div>
            <div className="flex items-center gap-2">
              <BoutonSecondaire onClick={() => handleExportInvoices('csv')}>
                <Download className="w-3.5 h-3.5" /> CSV
              </BoutonSecondaire>
              <BoutonSecondaire onClick={() => handleExportInvoices('excel')}>
                <Download className="w-3.5 h-3.5" /> Excel
              </BoutonSecondaire>
            </div>
          </div>

          <TableauDonnees
            data={invoices}
            selectable
            bulkActions={(ids, clear) => (
              <div className="flex items-center gap-2">
                <BoutonSecondaire
                  onClick={() => {
                    ids.forEach((id) => mettreAJourStatutDocumentVente(id, 'envoyée'));
                    clear();
                  }}
                >
                  <Mail className="w-3.5 h-3.5" /> Envoyer la sélection
                </BoutonSecondaire>
              </div>
            )}
            searchPlaceholder="Rechercher par numéro ou client…"
            searchFilter={(r, q) =>
              r.number.toLowerCase().includes(q) || getCustomerName(r.customerId).toLowerCase().includes(q)
            }
            columns={[
              {
                key: 'num',
                header: 'N° Document',
                sortValue: (r) => r.number,
                render: (r) => (
                  <div>
                    <button
                      type="button"
                      onClick={() => setEditingDoc(r)}
                      className="font-mono font-semibold text-xs text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      {r.number}
                    </button>
                    {r.isRecurring && <span className="ml-1.5 text-[10px] text-slate-400">Récurrente</span>}
                  </div>
                ),
              },
              {
                key: 'date',
                header: 'Date / Échéance',
                sortValue: (r) => r.date,
                render: (r) => (
                  <div className="text-xs">
                    <div className="font-mono">{formaterDateFr(r.date)}</div>
                    <div className="text-[11px] text-slate-400 font-mono">Éch. {formaterDateFr(r.dueDate)}</div>
                  </div>
                ),
              },
              {
                key: 'client',
                header: 'Client',
                sortValue: (r) => getCustomerName(r.customerId),
                render: (r) => <span className="text-xs font-medium">{getCustomerName(r.customerId)}</span>,
              },
              {
                key: 'total',
                header: 'Total TTC',
                align: 'right',
                sortValue: (r) => r.totalCents,
                render: (r) => <span className="text-xs font-semibold">{formaterMontant(r.totalCents, r.currency)}</span>,
                footerSum: () =>
                  formaterMontant(
                    invoices.reduce((s, d) => s + convertirCentimesVersBase(d.totalCents, d.exchangeRate || 1), 0),
                    'HTG'
                  ),
              },
              {
                key: 'open',
                header: 'Reste dû',
                align: 'right',
                sortValue: (r) => Math.max(0, r.totalCents - (r.withholdingCents || 0) - r.paidCents),
                render: (r) => {
                  const open = Math.max(0, r.totalCents - (r.withholdingCents || 0) - r.paidCents);
                  return (
                    <span className={`text-xs ${open > 0 ? 'font-semibold text-amber-700 dark:text-amber-400' : 'text-slate-400'}`}>
                      {formaterMontant(open, r.currency)}
                    </span>
                  );
                },
              },
              {
                key: 'status',
                header: 'Statut',
                sortValue: (r) => r.status,
                render: (r) => <BadgeStatut status={r.status} />,
              },
              {
                key: 'actions',
                header: 'Actions',
                align: 'right',
                render: (r) => {
                  const cust = company.customers.find((c) => c.id === r.customerId);
                  const open = Math.max(0, r.totalCents - (r.withholdingCents || 0) - r.paidCents);
                  return (
                    <div className="flex items-center justify-end gap-1">
                      {open > 0 && r.type === 'facture' && r.status !== 'annulée' && r.status !== 'brouillon' && (
                        <button
                          type="button"
                          onClick={() => setPayTarget({ customerId: r.customerId, invoiceId: r.id })}
                          className="px-2 py-1 text-[11px] font-semibold rounded bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                        >
                          Encaisser
                        </button>
                      )}
                      {r.status === 'brouillon' && (
                        <button
                          type="button"
                          onClick={() => setEmailPreviewDoc(r)}
                          className="px-2 py-1 text-[11px] font-semibold rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Envoyer
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => definirJetonFacturePublique(r.shareToken)}
                        className="p-1.5 text-slate-400 hover:text-emerald-600 cursor-pointer"
                        title="Lien public client"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => cust && genererPdfDocumentVente({ doc: r, customer: cust, company: company.settings })}
                        className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        title="Télécharger PDF A4"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      {r.status !== 'annulée' && (
                        <button
                          type="button"
                          onClick={() => mettreAJourStatutDocumentVente(r.id, 'annulée')}
                          className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                          title="Annuler par extourne"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                },
              },
            ]}
          />
        </div>
      )}

      {/* ONGLET 2 : DEVIS, PRÉFACTURES & COMMANDES */}
      {tab === 'devis' && (
        <div className="space-y-3">
          <div className="flex flex-wrap justify-end gap-2">
            <BoutonSecondaire onClick={() => definirModaleRapide('prefacture')}>
              <Plus className="w-3.5 h-3.5" /> Nouvelle préfacture
            </BoutonSecondaire>
            <BoutonSecondaire onClick={() => definirModaleRapide('customer_order')}>
              <Plus className="w-3.5 h-3.5" /> Bon de commande client
            </BoutonSecondaire>
          </div>
          <TableauDonnees
            data={quotes}
            searchPlaceholder="Rechercher devis, préfacture ou commande…"
            searchFilter={(r, q) => r.number.toLowerCase().includes(q) || getCustomerName(r.customerId).toLowerCase().includes(q)}
            columns={[
              {
                key: 'num',
                header: 'N° Document',
                render: (r) => (
                  <div>
                    <span className="font-mono font-semibold text-xs">{r.number}</span>
                    <div className="text-[10px] text-slate-400">
                      {r.type === 'prefacture' ? 'Préfacture' : r.type === 'commande' ? 'Commande' : 'Devis'}
                    </div>
                  </div>
                ),
              },
              { key: 'date', header: 'Date', render: (r) => <span className="font-mono text-xs">{formaterDateFr(r.date)}</span> },
              { key: 'client', header: 'Client', render: (r) => <span className="text-xs font-medium">{getCustomerName(r.customerId)}</span> },
              { key: 'tot', header: 'Total TTC', align: 'right', render: (r) => <span className="text-xs font-semibold">{formaterMontant(r.totalCents, r.currency)}</span> },
              { key: 'st', header: 'Statut', render: (r) => <BadgeStatut status={r.status} /> },
              {
                key: 'act',
                header: 'Actions',
                align: 'right',
                render: (r) => {
                  const cust = company.customers.find((c) => c.id === r.customerId);
                  return (
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => cust && genererPdfDocumentVente({ doc: r, customer: cust, company: company.settings })}
                        className="p-1.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                        title="Télécharger PDF A4"
                      >
                        <Printer className="w-3.5 h-3.5" />
                      </button>
                      {r.status !== 'converti' ? (
                        <BoutonPrincipal
                          onClick={() => {
                            const inv = convertirDevisEnFacture(r.id);
                            if (inv) definirSousOnglet('factures');
                          }}
                        >
                          <ArrowRight className="w-3.5 h-3.5" /> Convertir en facture
                        </BoutonPrincipal>
                      ) : (
                        <span className="text-xs text-slate-400">Facturé</span>
                      )}
                    </div>
                  );
                },
              },
            ]}
          />
        </div>
      )}

      {/* ONGLET 2B : AVOIRS & ACOMPTES À IMPUTER */}
      {tab === 'avoirs' && (() => {
        const openCredits = company.salesDocuments.filter(
          (d) =>
            d.type === 'note_credit' &&
            d.status !== 'annulée' &&
            d.status !== 'brouillon' &&
            d.totalCents - (d.withholdingCents || 0) - d.paidCents > 0
        );
        const openDeposits = company.customerPayments.filter((p) => {
          const allocated = p.allocations.reduce((s, a) => s + a.amountCents, 0);
          return p.amountCents - allocated > 0;
        });

        return (
          <div className="space-y-3">
            <div className="flex justify-end">
              <BoutonSecondaire onClick={() => definirModaleRapide('customer_refund')}>
                <Plus className="w-3.5 h-3.5" /> Émettre un reçu de remboursement
              </BoutonSecondaire>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Carte title="Avoirs clients disponibles" subtitle="Imputez une note de crédit sur une facture ouverte ou remboursez le client">
              {openCredits.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">Aucun avoir client non imputé.</div>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {openCredits.map((cn) => {
                    const available = Math.max(0, cn.totalCents - (cn.withholdingCents || 0) - cn.paidCents);
                    const custInvs = company.salesDocuments.filter(
                      (i) =>
                        i.customerId === cn.customerId &&
                        i.type === 'facture' &&
                        i.status !== 'payée' &&
                        i.status !== 'annulée' &&
                        i.status !== 'brouillon' &&
                        i.totalCents - (i.withholdingCents || 0) - i.paidCents > 0
                    );
                    const targetId = applyTargetInvoiceBySource[cn.id] || custInvs[0]?.id || '';
                    return (
                      <div key={cn.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="flex justify-between">
                          <span className="font-mono font-bold">{cn.number} · {getCustomerName(cn.customerId)}</span>
                          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            {formaterMontant(available, cn.currency)}
                          </span>
                        </div>
                        {custInvs.length === 0 ? (
                          <div className="text-[11px] text-slate-400">Aucune facture ouverte pour ce client.</div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <select
                              value={targetId}
                              onChange={(e) => setApplyTargetInvoiceBySource((prev) => ({ ...prev, [cn.id]: e.target.value }))}
                              className="flex-1 px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                            >
                              {custInvs.map((inv) => (
                                <option key={inv.id} value={inv.id}>
                                  {inv.number} (Reste {formaterMontant(inv.totalCents - (inv.withholdingCents || 0) - inv.paidCents, inv.currency)})
                                </option>
                              ))}
                            </select>
                            <BoutonPrincipal
                              onClick={() =>
                                imputerAvoirSurFacture({
                                  creditNoteId: cn.id,
                                  invoiceId: targetId,
                                  amountForeignCents: available,
                                })
                              }
                            >
                              Imputer
                            </BoutonPrincipal>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Carte>

            <Carte title="Acomptes clients reçus (2190)" subtitle="Solde les avances clients sur factures émises via écriture OD (2190 → 1200)">
              {openDeposits.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-500">Aucun acompte client en attente d’imputation.</div>
              ) : (
                <div className="space-y-2.5 text-xs">
                  {openDeposits.map((dep) => {
                    const allocated = dep.allocations.reduce((s, a) => s + a.amountCents, 0);
                    const available = dep.amountCents - allocated;
                    const custInvs = company.salesDocuments.filter(
                      (i) =>
                        i.customerId === dep.customerId &&
                        i.type === 'facture' &&
                        i.status !== 'payée' &&
                        i.status !== 'annulée' &&
                        i.status !== 'brouillon' &&
                        i.totalCents - (i.withholdingCents || 0) - i.paidCents > 0
                    );
                    const targetId = applyTargetInvoiceBySource[dep.id] || custInvs[0]?.id || '';
                    return (
                      <div key={dep.id} className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="flex justify-between">
                          <span className="font-mono font-bold">{dep.number} · {getCustomerName(dep.customerId)}</span>
                          <span className="font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                            {formaterMontant(available, dep.currency)}
                          </span>
                        </div>
                        {custInvs.length === 0 ? (
                          <div className="text-[11px] text-slate-400">Aucune facture ouverte pour ce client.</div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <select
                              value={targetId}
                              onChange={(e) => setApplyTargetInvoiceBySource((prev) => ({ ...prev, [dep.id]: e.target.value }))}
                              className="flex-1 px-2 py-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                            >
                              {custInvs.map((inv) => (
                                <option key={inv.id} value={inv.id}>
                                  {inv.number} (Reste {formaterMontant(inv.totalCents - (inv.withholdingCents || 0) - inv.paidCents, inv.currency)})
                                </option>
                              ))}
                            </select>
                            <BoutonPrincipal
                              onClick={() =>
                                imputerAcompteSurFacture({
                                  depositPaymentId: dep.id,
                                  invoiceId: targetId,
                                  amountForeignCents: available,
                                  date: '2026-11-22',
                                })
                              }
                            >
                              Imputer
                            </BoutonPrincipal>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Carte>
            </div>
          </div>
        );
      })()}

      {/* ONGLET 3 : CLIENTS */}
      {tab === 'clients' && (
        <div className="space-y-4">
          <div className="flex justify-end gap-2">
            <BoutonSecondaire onClick={() => definirModaleRapide('customer')}>
              <Plus className="w-4 h-4" /> Nouveau client
            </BoutonSecondaire>
          </div>
          <TableauDonnees
            data={company.customers}
            onRowClick={(c) => setSelectedCustomerId(c.id)}
            searchPlaceholder="Rechercher un client par nom, code, ville…"
            searchFilter={(r, q) =>
              r.name.toLowerCase().includes(q) || r.code.toLowerCase().includes(q) || r.city.toLowerCase().includes(q)
            }
            columns={[
              { key: 'code', header: 'Code', render: (c) => <span className="font-mono text-xs">{c.code}</span> },
              {
                key: 'name',
                header: 'Raison sociale',
                sortValue: (c) => c.name,
                render: (c) => (
                  <div>
                    <div className="font-semibold text-xs">{c.name}</div>
                    <div className="text-[11px] text-slate-400">{c.email} · {c.phone}</div>
                  </div>
                ),
              },
              { key: 'city', header: 'Ville', render: (c) => <span className="text-xs">{c.city}</span> },
              { key: 'curr', header: 'Devise', render: (c) => <span className="font-mono text-xs">{c.currency}</span> },
              {
                key: 'bal',
                header: 'Solde à encaisser',
                align: 'right',
                render: (c) => {
                  const bal = company.salesDocuments
                    .filter((d) => d.customerId === c.id && d.type === 'facture' && d.status !== 'annulée' && d.status !== 'brouillon')
                    .reduce((s, d) => s + Math.max(0, d.totalCents - (d.withholdingCents || 0) - d.paidCents), 0);
                  return <span className="font-semibold text-xs">{formaterMontant(bal, c.currency)}</span>;
                },
              },
              {
                key: 'stmt',
                header: 'Relevé',
                align: 'right',
                render: (c) => (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      genererPdfReleveClient({
                        customer: c,
                        company: company.settings,
                        documents: company.salesDocuments,
                        payments: company.customerPayments,
                      });
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Printer className="w-3 h-3" /> Relevé PDF
                  </button>
                ),
              },
            ]}
          />
        </div>
      )}

      {/* ONGLET 3B : CRM, OFFRES, CONTRATS & AVIS */}
      {tab === 'crm' && <SectionCrmClients />}

      {/* ONGLET 4 : PRODUITS & SERVICES */}
      {tab === 'produits' && (
        <div className="space-y-3">
          <div className="flex justify-end">
            <BoutonPrincipal onClick={() => definirModaleRapide('product')}>
              <Plus className="w-4 h-4" /> Nouveau produit / service
            </BoutonPrincipal>
          </div>
          <TableauDonnees
            data={company.products}
            searchPlaceholder="Rechercher SKU, nom ou catégorie…"
            searchFilter={(r, q) =>
              r.name.toLowerCase().includes(q) || r.sku.toLowerCase().includes(q) || r.category.toLowerCase().includes(q)
            }
            columns={[
              { key: 'sku', header: 'Réf.', render: (p) => <span className="font-mono text-xs">{p.sku}</span> },
              {
                key: 'name',
                header: 'Produit / Service',
                sortValue: (p) => p.name,
                render: (p) => (
                  <div>
                    <div className="font-semibold text-xs">{p.name}</div>
                    <div className="text-[11px] text-slate-400">{p.category} · {p.type}</div>
                  </div>
                ),
              },
              { key: 'price', header: 'Prix vente HT', align: 'right', sortValue: (p) => p.salePriceCents, render: (p) => <span className="text-xs">{formaterMontant(p.salePriceCents, 'HTG')}</span> },
              { key: 'cost', header: 'Coût CMUP', align: 'right', render: (p) => <span className="text-xs text-slate-500">{p.trackInventory ? formaterMontant(p.purchaseCostCents, 'HTG') : '—'}</span> },
              {
                key: 'stock',
                header: 'Stock',
                align: 'right',
                sortValue: (p) => p.stockQty,
                render: (p) =>
                  p.trackInventory ? (
                    <span className={`font-mono text-xs font-semibold ${p.stockQty <= p.reorderPoint ? 'text-amber-600' : ''}`}>
                      {p.stockQty} {p.unit}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">Service</span>
                  ),
              },
            ]}
          />
        </div>
      )}

      {/* ONGLET 5 : ENCAISSEMENTS */}
      {tab === 'encaissements' && (
        <TableauDonnees
          data={company.customerPayments}
          searchPlaceholder="Rechercher par numéro ou client…"
          searchFilter={(r, q) => r.number.toLowerCase().includes(q) || getCustomerName(r.customerId).toLowerCase().includes(q)}
          columns={[
            { key: 'num', header: 'N° Reçu', render: (p) => <span className="font-mono font-semibold text-xs">{p.number}</span> },
            { key: 'date', header: 'Date', sortValue: (p) => p.date, render: (p) => <span className="font-mono text-xs">{formaterDateFr(p.date)}</span> },
            { key: 'cust', header: 'Client', render: (p) => <span className="text-xs font-medium">{getCustomerName(p.customerId)}</span> },
            { key: 'mode', header: 'Mode', render: (p) => <span className="text-xs capitalize">{p.method.replace('_', ' ')}</span> },
            { key: 'amt', header: 'Montant', align: 'right', sortValue: (p) => p.amountCents, render: (p) => <span className="text-xs font-semibold text-emerald-600">{formaterMontant(p.amountCents, p.currency)}</span> },
          ]}
        />
      )}

      {/* ONGLET 6 : BALANCE ÂGÉE CLIENTS */}
      {tab === 'agee' && (
        <Carte
          title="Balance âgée des créances clients (en HTG)"
          subtitle={`Au 22/11/2026${
            unappliedCreditsCents > 0
              ? ` · Avoirs clients non imputés : -${formaterMontant(unappliedCreditsCents, 'HTG')} (solde net GL 1200 : ${formaterMontant(totalOpenCents - unappliedCreditsCents, 'HTG')})`
              : ''
          }`}
        >
          {aging.rows.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
              Aucune créance client ouverte à cette date.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2.5 text-left">Client</th>
                    <th className="py-2.5 text-right">0–30 jours</th>
                    <th className="py-2.5 text-right">31–60 jours</th>
                    <th className="py-2.5 text-right">61–90 jours</th>
                    <th className="py-2.5 text-right">+90 jours</th>
                    <th className="py-2.5 text-right">Total dû</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {aging.rows.map((r) => (
                    <tr key={r.contactId}>
                      <td className="py-2.5 font-medium">{r.contactName}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(r.currentCents, 'HTG', false)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(r.days31_60Cents, 'HTG', false)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-amber-600">{formaterMontant(r.days61_90Cents, 'HTG', false)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums text-red-600 font-semibold">{formaterMontant(r.days90PlusCents, 'HTG', false)}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums font-bold">{formaterMontant(r.totalCents, 'HTG')}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-300 dark:border-slate-700 font-bold">
                    <td className="py-2.5">TOTAL CRÉANCES</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(aging.totals.currentCents, 'HTG', false)}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(aging.totals.days31_60Cents, 'HTG', false)}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(aging.totals.days61_90Cents, 'HTG', false)}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-red-600">{formaterMontant(aging.totals.days90PlusCents, 'HTG', false)}</td>
                    <td className="py-2.5 text-right font-mono tabular-nums">{formaterMontant(aging.totals.totalCents, 'HTG')}</td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </Carte>
      )}

      {/* Modales contextuelles */}
      {editingDoc && (
        <ModaleEditeurVente
          docType={editingDoc.type}
          initialDoc={editingDoc}
          onClose={() => setEditingDoc(null)}
        />
      )}

      {payTarget && (
        <ModaleEncaissementClient
          initialCustomerId={payTarget.customerId}
          initialInvoiceId={payTarget.invoiceId}
          onClose={() => setPayTarget(null)}
        />
      )}

      {emailPreviewDoc && (
        <Modale
          open={true}
          onClose={() => setEmailPreviewDoc(null)}
          title={`Envoi simulé par courriel — ${emailPreviewDoc.number}`}
          maxWidthClass="max-w-lg"
        >
          <div className="space-y-3 text-xs">
            <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 space-y-1">
              <div><strong>Destinataire :</strong> {company.customers.find((c) => c.id === emailPreviewDoc.customerId)?.email}</div>
              <div><strong>Objet :</strong> Facture {emailPreviewDoc.number} — {company.settings.name}</div>
              <div><strong>Montant :</strong> {formaterMontant(emailPreviewDoc.totalCents, emailPreviewDoc.currency)}</div>
            </div>
            <p className="text-slate-600 dark:text-slate-400">
              Bonjour, veuillez trouver ci-joint votre facture {emailPreviewDoc.number} payable avant le {formaterDateFr(emailPreviewDoc.dueDate)}, ainsi que votre lien sécurisé de consultation et de paiement.
            </p>
            <div className="flex justify-end gap-2">
              <BoutonSecondaire onClick={() => setEmailPreviewDoc(null)}>Fermer</BoutonSecondaire>
              <BoutonPrincipal
                onClick={() => {
                  mettreAJourStatutDocumentVente(emailPreviewDoc.id, 'envoyée');
                  afficherNotification({ title: 'Courriel simulé envoyé et facture comptabilisée', variant: 'succes' });
                  setEmailPreviewDoc(null);
                }}
              >
                <Mail className="w-3.5 h-3.5" /> Envoyer & comptabiliser
              </BoutonPrincipal>
            </div>
          </div>
        </Modale>
      )}

      {selectedCustomerId && (() => {
        const custObj = company.customers.find((c) => c.id === selectedCustomerId);
        return (
          <Modale
            open={true}
            onClose={() => setSelectedCustomerId(null)}
            title={`Fiche & relevé client — ${getCustomerName(selectedCustomerId)}`}
            maxWidthClass="max-w-2xl"
          >
            <div className="space-y-3">
              {custObj && (
                <div className="flex justify-end">
                  <BoutonSecondaire
                    onClick={() =>
                      genererPdfReleveClient({
                        customer: custObj,
                        company: company.settings,
                        documents: company.salesDocuments,
                        payments: company.customerPayments,
                      })
                    }
                  >
                    <Printer className="w-3.5 h-3.5" /> Télécharger le relevé PDF A4
                  </BoutonSecondaire>
                </div>
              )}
              {company.salesDocuments
                .filter((d) => d.customerId === selectedCustomerId)
                .slice(0, 12)
                .map((inv) => (
                  <div key={inv.id} className="flex items-center justify-between p-2.5 rounded border border-slate-200 dark:border-slate-800 text-xs">
                    <div>
                      <span className="font-mono font-bold">{inv.number}</span> · {formaterDateFr(inv.date)}
                    </div>
                    <div className="flex items-center gap-3">
                      <BadgeStatut status={inv.status} />
                      <span className="font-mono font-semibold">{formaterMontant(inv.totalCents, inv.currency)}</span>
                      {inv.status === 'en_retard' && (
                        <button
                          type="button"
                          onClick={() => radierCreanceIrrecouvrable(inv.id)}
                          className="text-[11px] text-red-600 hover:underline cursor-pointer"
                        >
                          Radier
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>
          </Modale>
        );
      })()}
    </div>
  );
}
