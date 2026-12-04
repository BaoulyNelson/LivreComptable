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
import { utiliserTraduction } from '../traductions';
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
  const { dict, t } = utiliserTraduction();
  const ec = dict.espaceComptablePage;
  const company = obtenirEntrepriseActive();

  const [inviteEmail, setInviteEmail] = useState('');
  const [commentTarget, setCommentTarget] = useState('');
  const [commentMsg, setCommentMsg] = useState('');

  const completed = company.accountantChecklist.filter((c) => c.isCompleted).length;

  return (
    <div className="space-y-6">
      <EntetePage
        title={ec.titre}
        subtitle={ec.sousTitre}
        actions={
          <>
            <BoutonSecondaire onClick={() => definirRoute('rapports')}>
              {ec.ouvrirBilanResultat}
            </BoutonSecondaire>
            <BoutonPrincipal onClick={() => definirModaleRapide('journal')}>
              <Plus className="w-4 h-4" /> {ec.ecritureRegularisation}
            </BoutonPrincipal>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <Carte
          className="lg:col-span-7"
          title={t('espaceComptablePage.checklistTitre', {
            done: completed,
            total: company.accountantChecklist.length,
          })}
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
                      {item.category} · {t('espaceComptablePage.assigneA', { nom: item.assignedTo })} ·{' '}
                      {t('espaceComptablePage.echeance', { date: formaterDateFr(item.dueDate) })}
                    </span>
                  </span>
                </span>
                <BadgeStatut status={item.isCompleted ? 'validée' : 'en_cours'} />
              </label>
            ))}
          </div>
        </Carte>

        <div className="lg:col-span-5 space-y-4">
          <Carte title={ec.inviterCabinetTitre}>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                afficherNotification({
                  title: ec.notifInviteTitre,
                  description: t('espaceComptablePage.notifInviteDesc', { email: inviteEmail }),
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
                placeholder={ec.invitePlaceholder}
                className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <BoutonPrincipal type="submit">
                <Mail className="w-3.5 h-3.5" /> {ec.inviterBtn}
              </BoutonPrincipal>
            </form>
          </Carte>

          <Carte title={ec.verrouillageRapideTitre}>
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
                    {fp.isLocked ? ec.deverrouiller : ec.verrouiller}
                  </BoutonSecondaire>
                </div>
              ))}
            </div>
          </Carte>
        </div>
      </div>

      <Carte title={ec.commentairesTitre}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!commentMsg.trim()) return;
            ajouterCommentaireComptable({
              targetType: 'Transaction',
              targetId: commentTarget,
              targetLabel: commentTarget,
              authorName: ec.auteurDefaut,
              message: commentMsg.trim(),
            });
            setCommentMsg('');
          }}
          className="flex flex-wrap gap-2 mb-4"
        >
          <input
            value={commentTarget}
            onChange={(e) => setCommentTarget(e.target.value)}
            placeholder={ec.refPiecePlaceholder}
            className="w-48 px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <input
            value={commentMsg}
            onChange={(e) => setCommentMsg(e.target.value)}
            placeholder={ec.ajouterNotePlaceholder}
            className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
          />
          <BoutonPrincipal type="submit">{ec.publierBtn}</BoutonPrincipal>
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
                {cm.isResolved ? ec.resolu : ec.marquerResolu}
              </BoutonSecondaire>
            </div>
          ))}
        </div>
      </Carte>
    </div>
  );
}
