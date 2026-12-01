// ============================================================================
// MODULE 3.12 — ESPACE EXPERT-COMPTABLE EXTERNE
// ============================================================================

import React, { useState } from 'react';
import { Lock, Mail, Plus, Unlock } from 'lucide-react';
import {
  BadgeStatut,
  BoutonPrincipal,
  BoutonSecondaire,
  Carte,
  EntetePage,
} from '../composants/interface/ComposantsCommuns';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import { formaterDateFr } from '../utilitaires/monnaie';

export function PageEspaceComptable() {
  const {
    obtenirEntrepriseActive,
    basculerChecklistComptable,
    ajouterCommentaireComptable,
    resoudreCommentaireComptable,
    basculerVerrouillagePeriode,
    definirModaleRapide,
    definirRoute,
    afficherNotification,
  } = utiliserMagasinApplication();
  const company = obtenirEntrepriseActive();

  const [inviteEmail, setInviteEmail] = useState('expert.cpa@cabinet-haiti.ht');
  const [commentTarget, setCommentTarget] = useState('FFR-2026-0095');
  const [commentMsg, setCommentMsg] = useState('');

  const completed = company.accountantChecklist.filter((c) => c.isCompleted).length;

  return (
    <div className="space-y-6">
      <EntetePage
        title="Espace Expert-Comptable Externe"
        subtitle="Portail de révision et de clôture · Sans accès à la gestion des utilisateurs ni à la facturation de l'abonnement"
        actions={
          <>
            <BoutonSecondaire onClick={() => definirRoute('rapports')}>
              Ouvrir Bilan &amp; Résultat
            </BoutonSecondaire>
            <BoutonPrincipal onClick={() => definirModaleRapide('journal')}>
              <Plus className="w-4 h-4" /> Écriture de régularisation
            </BoutonPrincipal>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Carte
          className="lg:col-span-7"
          title={`Liste de contrôles de clôture (${completed}/${company.accountantChecklist.length})`}
        >
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {company.accountantChecklist.map((item) => (
              <label key={item.id} className="flex items-start justify-between gap-3 py-3 cursor-pointer">
                <span className="flex items-start gap-2.5 text-xs">
                  <input
                    type="checkbox"
                    checked={item.isCompleted}
                    onChange={() => basculerChecklistComptable(item.id)}
                    className="mt-0.5 rounded border-slate-300 text-emerald-600"
                  />
                  <span>
                    <span className={`font-semibold block ${item.isCompleted ? 'line-through text-slate-400' : ''}`}>
                      {item.title}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {item.category} · Assigné à : {item.assignedTo} · Échéance {formaterDateFr(item.dueDate)}
                    </span>
                  </span>
                </span>
                <BadgeStatut status={item.isCompleted ? 'validée' : 'en_cours'} />
              </label>
            ))}
          </div>
        </Carte>

        <div className="lg:col-span-5 space-y-4">
          <Carte title="Inviter un cabinet comptable (simulé)">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                afficherNotification({
                  title: 'Invitation comptable simulée envoyée',
                  description: `Accès révision envoyé à ${inviteEmail} (sans droits utilisateurs/facturation).`,
                  variant: 'succes',
                });
              }}
              className="flex gap-2"
            >
              <input
                type="email"
                required
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <BoutonPrincipal type="submit">
                <Mail className="w-3.5 h-3.5" /> Inviter
              </BoutonPrincipal>
            </form>
          </Carte>

          <Carte title="Verrouillage rapide des périodes">
            <div className="space-y-2 text-xs">
              {company.fiscalPeriods.map((fp) => (
                <div key={fp.id} className="flex items-center justify-between py-1.5">
                  <div>
                    <div className="font-semibold">{fp.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {formaterDateFr(fp.startDate)} → {formaterDateFr(fp.endDate)}
                    </div>
                  </div>
                  <BoutonSecondaire onClick={() => basculerVerrouillagePeriode(fp.id)}>
                    {fp.isLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                    {fp.isLocked ? 'Déverrouiller' : 'Verrouiller'}
                  </BoutonSecondaire>
                </div>
              ))}
            </div>
          </Carte>
        </div>
      </div>

      <Carte title="Commentaires & demandes de pièces sur les transactions">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!commentMsg.trim()) return;
            ajouterCommentaireComptable({
              targetType: 'Transaction',
              targetId: commentTarget,
              targetLabel: commentTarget,
              authorName: 'Me Réginald Saint-Cyr (CPA)',
              message: commentMsg.trim(),
            });
            setCommentMsg('');
          }}
          className="flex flex-wrap gap-2 mb-4"
        >
          <input
            value={commentTarget}
            onChange={(e) => setCommentTarget(e.target.value)}
            placeholder="Réf. pièce (ex: FAC-2026-0140)"
            className="w-48 px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <input
            value={commentMsg}
            onChange={(e) => setCommentMsg(e.target.value)}
            placeholder="Ajouter une note de révision…"
            className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <BoutonPrincipal type="submit">Publier</BoutonPrincipal>
        </form>

        <div className="space-y-2 text-xs">
          {company.accountantComments.map((cm) => (
            <div
              key={cm.id}
              className="p-3 rounded-lg border border-slate-200 dark:border-slate-800 flex items-start justify-between gap-3"
            >
              <div>
                <div className="font-semibold">
                  <span className="font-mono text-emerald-700 dark:text-emerald-400">{cm.targetLabel}</span> ·{' '}
                  {cm.authorName}
                </div>
                <p className="mt-1 text-slate-600 dark:text-slate-300">{cm.message}</p>
              </div>
              <BoutonSecondaire onClick={() => resoudreCommentaireComptable(cm.id)}>
                {cm.isResolved ? 'Résolu' : 'Marquer résolu'}
              </BoutonSecondaire>
            </div>
          ))}
        </div>
      </Carte>
    </div>
  );
}
