// ============================================================================
// MODALES COMPLÉMENTAIRES QBO ADVANCED — REMBOURSEMENT CLIENT, DÉPÔT GROUPÉ & TÂCHE
// ============================================================================

import React, { useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { utiliserMagasinApplication } from '../../etat/magasinApplication';
import { identifiantSuivantMoteur } from '../../moteur/moteurComptable';
import type { EncaissementClient, TacheInterne } from '../../types/comptabilite';
import { depuisCentimes, formaterMontant, versCentimes } from '../../utilitaires/monnaie';
import { BoutonPrincipal, BoutonSecondaire, Modale } from '../interface/ComposantsCommuns';

// ----------------------------------------------------------------------------
// 1. REÇU DE REMBOURSEMENT CLIENT
// ----------------------------------------------------------------------------
export function ModaleRemboursementClient({
  initialCustomerId,
  initialCreditNoteId,
  onClose,
}: {
  initialCustomerId?: string;
  initialCreditNoteId?: string;
  onClose: () => void;
}) {
  const { obtenirEntrepriseActive, enregistrerRemboursementClient } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  const [customerId, setCustomerId] = useState(
    initialCustomerId || entreprise.customers[0]?.id || ''
  );
  const [creditNoteId, setCreditNoteId] = useState(initialCreditNoteId || '');
  const [bankAccountId, setBankAccountId] = useState(entreprise.bankAccounts[0]?.id || '');
  const [date, setDate] = useState('2026-11-22');
  const [method, setMethod] = useState<EncaissementClient['method']>('virement');
  const [reference, setReference] = useState('RMB-CLIENT');
  const [notes, setNotes] = useState('Remboursement de trop-perçu / note de crédit');

  const avoirsDisponibles = useMemo(
    () =>
      entreprise.salesDocuments.filter(
        (d) =>
          d.customerId === customerId &&
          d.type === 'note_credit' &&
          d.status !== 'annulée' &&
          d.status !== 'brouillon' &&
          d.totalCents - (d.withholdingCents || 0) - d.paidCents > 0
      ),
    [entreprise.salesDocuments, customerId]
  );

  const avoirSelectionne = avoirsDisponibles.find((a) => a.id === creditNoteId);
  const defautMontant = avoirSelectionne
    ? String(
        depuisCentimes(
          Math.max(
            0,
            avoirSelectionne.totalCents -
              (avoirSelectionne.withholdingCents || 0) -
              avoirSelectionne.paidCents
          )
        )
      )
    : '2500';
  const [amount, setAmount] = useState(defautMontant);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = enregistrerRemboursementClient({
      customerId,
      creditNoteId: creditNoteId || undefined,
      bankAccountId,
      date,
      amountCents: versCentimes(parseFloat(amount) || 0),
      method,
      reference,
      notes,
    });
    if (res.ok) onClose();
  };

  return (
    <Modale
      open={true}
      onClose={onClose}
      title="Reçu de remboursement client"
      subtitle="Débite le compte client (1200) et crédite le compte bancaire ou la caisse."
      maxWidthClass="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold mb-1">Client *</label>
            <select
              value={customerId}
              onChange={(e) => {
                setCustomerId(e.target.value);
                setCreditNoteId('');
              }}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {entreprise.customers.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Avoir lié (optionnel)</label>
            <select
              value={creditNoteId}
              onChange={(e) => {
                const cid = e.target.value;
                setCreditNoteId(cid);
                const av = avoirsDisponibles.find((x) => x.id === cid);
                if (av) {
                  setAmount(
                    String(
                      depuisCentimes(
                        Math.max(0, av.totalCents - (av.withholdingCents || 0) - av.paidCents)
                      )
                    )
                  );
                }
              }}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="">Remboursement direct sans avoir lié</option>
              {avoirsDisponibles.map((av) => (
                <option key={av.id} value={av.id}>
                  {av.number} (Dispo{' '}
                  {formaterMontant(
                    av.totalCents - (av.withholdingCents || 0) - av.paidCents,
                    av.currency
                  )}
                  )
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold mb-1">Date</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Compte payeur</label>
            <select
              value={bankAccountId}
              onChange={(e) => setBankAccountId(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {entreprise.bankAccounts.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.currency})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Montant remboursé</label>
            <input
              type="number"
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-2.5 py-1.5 text-right font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold mb-1">Mode</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value as EncaissementClient['method'])}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="virement">Virement bancaire</option>
              <option value="cheque">Chèque</option>
              <option value="especes">Espèces</option>
              <option value="moncash">MonCash</option>
              <option value="natcash">NatCash</option>
              <option value="carte">Carte bancaire</option>
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Référence</label>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div>
          <label className="block font-semibold mb-1">Motif / notes</label>
          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <BoutonSecondaire onClick={onClose}>Annuler</BoutonSecondaire>
          <BoutonPrincipal type="submit">Comptabiliser le remboursement</BoutonPrincipal>
        </div>
      </form>
    </Modale>
  );
}

// ----------------------------------------------------------------------------
// 2. DÉPÔT BANCAIRE GROUPÉ (REMISES MULTI-EFFETS)
// ----------------------------------------------------------------------------
export function ModaleDepotBancaire({ onClose }: { onClose: () => void }) {
  const { obtenirEntrepriseActive, comptabiliserDepotBancaire } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  const banqueDefaut =
    entreprise.bankAccounts.find((b) => b.type !== 'caisse')?.id ||
    entreprise.bankAccounts[0]?.id ||
    '';
  const compteCaisseParDefaut =
    entreprise.accounts.find((a) => a.code === '1130' || a.code === '1190')?.id ||
    entreprise.accounts.find((a) => a.nature === 'actif')?.id ||
    '';

  const [targetBankAccountId, setTargetBankAccountId] = useState(banqueDefaut);
  const [date, setDate] = useState('2026-11-22');
  const [memo, setMemo] = useState('Bordereau de remise espèces et chèques');
  const [rows, setRows] = useState<
    { id: string; sourceAccountId: string; description: string; amount: string }[]
  >([
    {
      id: identifiantSuivantMoteur('dep_l'),
      sourceAccountId: compteCaisseParDefaut,
      description: 'Remise recettes caisse du jour',
      amount: '15000',
    },
    {
      id: identifiantSuivantMoteur('dep_l'),
      sourceAccountId: compteCaisseParDefaut,
      description: 'Remise chèque client #4021',
      amount: '10000',
    },
  ]);

  const targetBank = entreprise.bankAccounts.find((b) => b.id === targetBankAccountId);
  const totalCents = rows.reduce((s, r) => s + versCentimes(parseFloat(r.amount) || 0), 0);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = comptabiliserDepotBancaire({
      targetBankAccountId,
      date,
      memo,
      items: rows.map((r) => ({
        sourceAccountId: r.sourceAccountId,
        description: r.description,
        amountCents: versCentimes(parseFloat(r.amount) || 0),
      })),
    });
    if (res.ok) onClose();
  };

  return (
    <Modale
      open={true}
      onClose={onClose}
      title="Dépôt bancaire groupé (bordereau de remise)"
      subtitle="Regroupe plusieurs encaissements caisse, chèques ou produits vers un compte bancaire."
      maxWidthClass="max-w-2xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4 text-xs">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block font-semibold mb-1">Compte bancaire crédité *</label>
            <select
              value={targetBankAccountId}
              onChange={(e) => setTargetBankAccountId(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {entreprise.bankAccounts.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.currency})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Date de remise</label>
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
          <div>
            <label className="block font-semibold mb-1">Libellé du bordereau</label>
            <input
              type="text"
              value={memo}
              onChange={(e) => setMemo(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            />
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden">
          <table className="w-full">
            <thead className="bg-slate-50 dark:bg-slate-950 border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="px-2 py-2 text-left">Compte d'origine (Crédit)</th>
                <th className="px-2 py-2 text-left">Détail de l'effet / remise</th>
                <th className="px-2 py-2 text-right w-32">Montant</th>
                <th className="px-2 py-2 w-8" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="p-1.5">
                    <select
                      value={r.sourceAccountId}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((x) =>
                            x.id === r.id ? { ...x, sourceAccountId: e.target.value } : x
                          )
                        )
                      }
                      className="w-full px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    >
                      {entreprise.accounts
                        .filter((a) => a.id !== targetBank?.glAccountId)
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.code} — {a.name}
                          </option>
                        ))}
                    </select>
                  </td>
                  <td className="p-1.5">
                    <input
                      type="text"
                      value={r.description}
                      onChange={(e) =>
                        setRows((prev) =>
                          prev.map((x) =>
                            x.id === r.id ? { ...x, description: e.target.value } : x
                          )
                        )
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
                        setRows((prev) =>
                          prev.map((x) => (x.id === r.id ? { ...x, amount: e.target.value } : x))
                        )
                      }
                      className="w-full px-2 py-1 text-right font-mono rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </td>
                  <td className="p-1.5 text-center">
                    {rows.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setRows((prev) => prev.filter((x) => x.id !== r.id))}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                        aria-label="Supprimer ligne"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="px-3 py-2 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <button
              type="button"
              onClick={() =>
                setRows((prev) => [
                  ...prev,
                  {
                    id: identifiantSuivantMoteur('dep_l'),
                    sourceAccountId: compteCaisseParDefaut,
                    description: 'Effet supplémentaire',
                    amount: '0',
                  },
                ])
              }
              className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> Ajouter une remise
            </button>
            <div className="font-semibold">
              Total bordereau :{' '}
              <span className="font-mono text-emerald-700 dark:text-emerald-400">
                {formaterMontant(totalCents, targetBank?.currency || 'HTG')}
              </span>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <BoutonSecondaire onClick={onClose}>Annuler</BoutonSecondaire>
          <BoutonPrincipal type="submit">Comptabiliser le dépôt</BoutonPrincipal>
        </div>
      </form>
    </Modale>
  );
}

// ----------------------------------------------------------------------------
// 3. TÂCHE INTERNE D'ÉQUIPE
// ----------------------------------------------------------------------------
export function ModaleTacheInterne({ onClose }: { onClose: () => void }) {
  const { obtenirEntrepriseActive, enregistrerTacheInterne } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  const [title, setTitle] = useState('');
  const [assigneeName, setAssigneeName] = useState(entreprise.users[0]?.name || 'Équipe');
  const [dueDate, setDueDate] = useState('2026-11-30');
  const [priority, setPriority] = useState<TacheInterne['priority']>('normale');
  const [notes, setNotes] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    enregistrerTacheInterne({
      id: identifiantSuivantMoteur('tsk'),
      title: title.trim(),
      assigneeName,
      dueDate,
      priority,
      status: 'à_faire',
      description: notes.trim() || undefined,
      createdAt: new Date().toISOString(),
    });
    onClose();
  };

  return (
    <Modale
      open={true}
      onClose={onClose}
      title="Nouvelle tâche interne"
      subtitle="Assigne une action comptable, fiscale ou commerciale à votre équipe."
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-3 text-xs">
        <div>
          <label className="block font-semibold mb-1">Titre de la tâche *</label>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Ex. : Relancer créance > 30 jours ou préparer TCA"
            className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block font-semibold mb-1">Responsable</label>
            <select
              value={assigneeName}
              onChange={(e) => setAssigneeName(e.target.value)}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              {entreprise.users.map((u) => (
                <option key={u.id} value={u.name}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block font-semibold mb-1">Priorité</label>
            <select
              value={priority}
              onChange={(e) => setPriority(e.target.value as TacheInterne['priority'])}
              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
            >
              <option value="basse">Basse</option>
              <option value="normale">Normale</option>
              <option value="haute">Haute</option>
            </select>
          </div>
        </div>
        <div>
          <label className="block font-semibold mb-1">Échéance</label>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div>
          <label className="block font-semibold mb-1">Notes</label>
          <textarea
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <BoutonSecondaire onClick={onClose}>Annuler</BoutonSecondaire>
          <BoutonPrincipal type="submit">Créer la tâche</BoutonPrincipal>
        </div>
      </form>
    </Modale>
  );
}
