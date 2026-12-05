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
import { obtenirPermissionsDepuisEtat } from '../utilitaires/permissionsActions';

export function PageEspaceComptable() {
  const {
    obtenirEntrepriseActive,
    currentUserRole,
    currentUserName,
    isSuperuser,
    permissions,
    basculerChecklistComptable,
    ajouterCommentaireComptable,
    resoudreCommentaireComptable,
    basculerVerrouillagePeriode,
    creerInvitationUtilisateur,
    definirModaleRapide,
    definirRoute,
  } = utiliserMagasinApplication();
  const { dict, t } = utiliserTraduction();
  const ec = dict.espaceComptablePage;
  const company = obtenirEntrepriseActive();
  const perms = obtenirPermissionsDepuisEtat({
    currentUserRole,
    isSuperuser,
    permissions,
  });

  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteFirmName, setInviteFirmName] = useState('');
  const [inviteErreur, setInviteErreur] = useState<string | null>(null);
  const [inviteSuccesCode, setInviteSuccesCode] = useState<string | null>(null);

  const [commentTarget, setCommentTarget] = useState('');
  const [commentMsg, setCommentMsg] = useState('');
  const [commentErreur, setCommentErreur] = useState<string | null>(null);

  const completed = company.accountantChecklist.filter((c) => c.isCompleted).length;
  const invitationsCabinet = (company.invitations || []).filter(
    (inv) => inv.role === 'Comptable externe'
  );

  const gererInvitationCabinet = (e: React.FormEvent) => {
    e.preventDefault();
    setInviteErreur(null);
    setInviteSuccesCode(null);
    const emailNet = inviteEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNet)) {
      setInviteErreur('Veuillez saisir une adresse e-mail valide pour le cabinet.');
      return;
    }
    const res = creerInvitationUtilisateur({
      email: emailNet,
      recipientName: inviteFirmName.trim() || emailNet.split('@')[0],
      role: 'Comptable externe',
    });
    if (!res.ok) {
      setInviteErreur(res.error || 'Impossible de créer l’invitation.');
      return;
    }
    if (res.invitation) {
      setInviteSuccesCode(res.invitation.code);
    }
    setInviteEmail('');
    setInviteFirmName('');
  };

  const gererAjoutCommentaire = (e: React.FormEvent) => {
    e.preventDefault();
    setCommentErreur(null);
    if (!commentMsg.trim()) {
      setCommentErreur('Veuillez saisir une note ou un commentaire avant de publier.');
      return;
    }
    ajouterCommentaireComptable({
      targetType: 'Transaction',
      targetId: commentTarget.trim() || 'GENERAL',
      targetLabel: commentTarget.trim() || 'Révision générale',
      authorName: currentUserName || ec.auteurDefaut,
      message: commentMsg.trim(),
    });
    setCommentMsg('');
  };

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
            {perms.peutRegulariserComptabilite && (
              <BoutonPrincipal onClick={() => definirModaleRapide('journal')}>
                <Plus className="w-4 h-4" /> {ec.ecritureRegularisation}
              </BoutonPrincipal>
            )}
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
              <label
                key={item.id}
                className={`flex items-start justify-between gap-3 py-3 ${
                  perms.peutRegulariserComptabilite ? 'cursor-pointer' : 'cursor-default'
                }`}
              >
                <span className="flex items-start gap-2.5 text-xs">
                  <input
                    type="checkbox"
                    checked={item.isCompleted}
                    disabled={!perms.peutRegulariserComptabilite}
                    onChange={() => basculerChecklistComptable(item.id)}
                    className="mt-0.5 rounded border-slate-300 text-emerald-600 disabled:opacity-50"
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
          {perms.peutInviterCabinet && (
            <Carte title={ec.inviterCabinetTitre}>
              <form noValidate onSubmit={gererInvitationCabinet} className="space-y-2.5 text-xs">
                {inviteErreur && (
                  <p
                    role="alert"
                    className="p-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300"
                  >
                    {inviteErreur}
                  </p>
                )}
                {inviteSuccesCode && (
                  <div className="p-2 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200">
                    Invitation émise pour le cabinet · Code :{' '}
                    <span className="font-mono font-bold">{inviteSuccesCode}</span>
                  </div>
                )}
                <input
                  type="text"
                  value={inviteFirmName}
                  onChange={(e) => {
                    setInviteFirmName(e.target.value);
                    if (inviteErreur) setInviteErreur(null);
                  }}
                  placeholder="Nom du cabinet ou de l'expert-comptable"
                  className="w-full px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => {
                      setInviteEmail(e.target.value);
                      if (inviteErreur) setInviteErreur(null);
                    }}
                    placeholder={ec.invitePlaceholder}
                    className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                  <BoutonPrincipal type="submit">
                    <Mail className="w-3.5 h-3.5" /> {ec.inviterBtn}
                  </BoutonPrincipal>
                </div>
                {invitationsCabinet.length > 0 && (
                  <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-1.5">
                    {invitationsCabinet.slice(0, 4).map((inv) => (
                      <div key={inv.id} className="flex items-center justify-between gap-2 text-[11px]">
                        <div className="min-w-0 truncate">
                          <span className="font-semibold">{inv.recipientName}</span>{' '}
                          <span className="text-slate-500">({inv.email})</span>
                        </div>
                        <BadgeStatut status={inv.status} />
                      </div>
                    ))}
                  </div>
                )}
              </form>
            </Carte>
          )}

          <Carte title={ec.verrouillageRapideTitre}>
            <div className="space-y-2 text-xs">
              {company.fiscalPeriods.map((fp) => (
                <div key={fp.id} className="flex items-center justify-between py-1.5 gap-2">
                  <div>
                    <div className="font-semibold">{fp.name}</div>
                    <div className="text-[11px] text-slate-400">
                      {formaterDateFr(fp.startDate)} → {formaterDateFr(fp.endDate)}
                    </div>
                  </div>
                  {perms.peutVerrouillerPeriodes ? (
                    <BoutonSecondaire onClick={() => basculerVerrouillagePeriode(fp.id)}>
                      {fp.isLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                      {fp.isLocked ? ec.deverrouiller : ec.verrouiller}
                    </BoutonSecondaire>
                  ) : (
                    <BadgeStatut status={fp.isLocked ? 'verrouillée' : 'ouverte'} />
                  )}
                </div>
              ))}
            </div>
          </Carte>
        </div>
      </div>

      <Carte title={ec.commentairesTitre}>
        {perms.peutRegulariserComptabilite && (
          <form noValidate onSubmit={gererAjoutCommentaire} className="space-y-2 mb-4">
            {commentErreur && (
              <p
                role="alert"
                className="p-2 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300"
              >
                {commentErreur}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <input
                value={commentTarget}
                onChange={(e) => setCommentTarget(e.target.value)}
                placeholder={ec.refPiecePlaceholder}
                className="w-full sm:w-48 px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <input
                value={commentMsg}
                onChange={(e) => {
                  setCommentMsg(e.target.value);
                  if (commentErreur) setCommentErreur(null);
                }}
                placeholder={ec.ajouterNotePlaceholder}
                className="flex-1 min-w-[200px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
              />
              <BoutonPrincipal type="submit">{ec.publierBtn}</BoutonPrincipal>
            </div>
          </form>
        )}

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
              {perms.peutRegulariserComptabilite ? (
                <BoutonSecondaire onClick={() => resoudreCommentaireComptable(cm.id)}>
                  {cm.isResolved ? ec.resolu : ec.marquerResolu}
                </BoutonSecondaire>
              ) : (
                <BadgeStatut status={cm.isResolved ? 'validée' : 'en_cours'} />
              )}
            </div>
          ))}
        </div>
      </Carte>
    </div>
  );
}

