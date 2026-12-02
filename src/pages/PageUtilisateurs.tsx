// ============================================================================
// MODULE 3.13 — UTILISATEURS, RÔLES, PISTE D'AUDIT & SAUVEGARDES
// ============================================================================

import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  Download,
  FileUp,
  KeyRound,
  Lock,
  MailPlus,
  Send,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  UserPlus,
  XCircle,
} from 'lucide-react';
import { ChampMotDePasse } from '../composants/interface/ChampMotDePasse';
import {
  AvatarUtilisateur,
  BadgeStatut,
  BoutonPrincipal,
  BoutonSecondaire,
  Carte,
  EntetePage,
  Modale,
  OngletsSegmentes,
  TableauDonnees,
} from '../composants/interface/ComposantsCommuns';
import { IndicateurRobustesseMotDePasse } from '../composants/interface/IndicateurRobustesseMotDePasse';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import {
  identifiantSuivantMoteur,
  verifierReconciliationCroisee,
} from '../moteur/moteurComptable';
import {
  obtenirInfoQuotaStockage,
  sauvegardeHebdomadaireRequise,
  serviceDonnees,
  VERSION_SCHEMA_ACTUELLE,
} from '../services/serviceDonnees';
import type { CompteUtilisateur, TypeRole } from '../types/comptabilite';
import {
  analyserTableurImporte,
  exporterVersCsv,
  exporterVersExcel,
  telechargerBlob,
} from '../utilitaires/exportations';
import { formaterDateFr, formaterMontant } from '../utilitaires/monnaie';
import {
  evaluerRobustesseMotDePasse,
  genererMotDePasseSecurise,
} from '../utilitaires/validationMotDePasse';

const LISTE_ROLES: TypeRole[] = [
  'Propriétaire',
  'Administrateur',
  'Comptable',
  'Gestionnaire de ventes',
  "Gestionnaire d'achats",
  'Caissier',
  'Employé',
  'Lecture seule',
  'Comptable externe',
];

export function PageUtilisateurs() {
  const {
    workspace,
    obtenirEntrepriseActive,
    currentUserId,
    currentUserRole,
    isSuperuser,
    definirRoleUtilisateurActuel,
    changerUtilisateurConnecte,
    definirRoute,
    enregistrerCompteUtilisateur,
    creerMembreDirectServeur,
    reinitialiserMotDePasseMembre,
    creerInvitationUtilisateur,
    revoquerInvitationUtilisateur,
    enregistrerClient,
    restaurerSauvegardeEspace,
    marquerSauvegardeTelechargee,
    afficherNotification,
  } = utiliserMagasinApplication();
  const company = obtenirEntrepriseActive();

  const [tab, setTab] = useState('audit');
  const [modeAjout, setModeAjout] = useState<'inviter' | 'direct'>('inviter');
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newRole, setNewRole] = useState<TypeRole>('Comptable');
  const [newTempPassword, setNewTempPassword] = useState('');
  const [newMustChangePassword, setNewMustChangePassword] = useState(true);
  const [creationDirecteEnCours, setCreationDirecteEnCours] = useState(false);
  const [erreurCreationDirecte, setErreurCreationDirecte] = useState<string | null>(null);
  const [dernierMdpTempCree, setDernierMdpTempCree] = useState<{
    name: string;
    email: string;
    password: string;
  } | null>(null);
  const [dernierCodeInvite, setDernierCodeInvite] = useState<string | null>(null);
  const [codeCopieId, setCodeCopieId] = useState<string | null>(null);
  const [tamperReport, setTamperReport] = useState<ReturnType<typeof verifierReconciliationCroisee> | null>(null);

  // Modale gestion mot de passe membre
  const [membreModaleMdp, setMembreModaleMdp] = useState<CompteUtilisateur | null>(null);
  const [modeReinitMembre, setModeReinitMembre] = useState<'temp_password' | 'send_reset'>('temp_password');
  const [mdpTempMembre, setMdpTempMembre] = useState('');
  const [exigerChangementMembre, setExigerChangementMembre] = useState(true);
  const [revoquerSessionsMembre, setRevoquerSessionsMembre] = useState(true);
  const [canalReinitMembre, setCanalReinitMembre] = useState<'auto' | 'email' | 'sms'>('auto');
  const [reinitEnCours, setReinitEnCours] = useState(false);
  const [erreurReinitMembre, setErreurReinitMembre] = useState<string | null>(null);
  const [confirmationMdpTempMembre, setConfirmationMdpTempMembre] = useState<{
    name: string;
    email: string;
    password: string;
  } | null>(null);

  const peutGererMdpEquipe =
    isSuperuser || currentUserRole === 'Propriétaire' || currentUserRole === 'Administrateur';

  const estCibleMdpAutorisee = (u: CompteUtilisateur) =>
    peutGererMdpEquipe &&
    (!u.isSuperuser || isSuperuser) &&
    (u.role !== 'Propriétaire' || currentUserRole === 'Propriétaire' || isSuperuser);

  const fermerModaleMdpMembre = () => {
    setMembreModaleMdp(null);
    setMdpTempMembre('');
    setErreurReinitMembre(null);
    setConfirmationMdpTempMembre(null);
  };

  const integrityReport = verifierReconciliationCroisee(company);
  const quotaInfo = obtenirInfoQuotaStockage(workspace);
  const weeklyBackupNeeded = sauvegardeHebdomadaireRequise(workspace);

  const handleSimulateTamper = () => {
    const clone = JSON.parse(JSON.stringify(company)) as typeof company;
    if (clone.journalEntries[0]?.lines[0]) {
      clone.journalEntries[0].lines[0].debitCents += 100;
    }
    if (clone.auditLogs[0]) {
      clone.auditLogs[0].afterSummary = `${clone.auditLogs[0].afterSummary || ''} [ALTÉRÉ]`;
    }
    setTamperReport(verifierReconciliationCroisee(clone));
  };

  const handleBackupDownload = () => {
    const json = serviceDonnees.exporterSauvegardeJson(workspace);
    const blob = new Blob([json], { type: 'application/json' });
    telechargerBlob(blob, `clairlivre_sauvegarde_${new Date().toISOString().slice(0, 10)}.json`);
    marquerSauvegardeTelechargee();
    afficherNotification({
      title: 'Sauvegarde JSON téléchargée',
      description: `Schéma v${VERSION_SCHEMA_ACTUELLE} avec somme de contrôle SHA-256.`,
      variant: 'succes',
    });
  };

  const handleBackupRestore = async (file: File) => {
    try {
      const text = await file.text();
      const { snapshot, migratedFrom, checksumVerified } = serviceDonnees.analyserSauvegardeJson(text);
      restaurerSauvegardeEspace(snapshot);
      afficherNotification({
        title: 'Sauvegarde restaurée',
        description: `${checksumVerified ? 'Empreinte SHA-256 vérifiée.' : 'Format historique sans enveloppe importé.'}${
          migratedFrom !== null ? ` Migration v${migratedFrom} → v${VERSION_SCHEMA_ACTUELLE} effectuée.` : ''
        }`,
        variant: 'succes',
      });
    } catch (err) {
      afficherNotification({
        title: 'Restauration échouée',
        description: err instanceof Error ? err.message : 'Erreur',
        variant: 'erreur',
      });
    }
  };

  const handleBulkImportCustomers = async (file: File) => {
    try {
      const { rows } = await analyserTableurImporte(file);
      let added = 0;
      rows.forEach((r, idx) => {
        const name = r.Nom || r.name || r['Raison sociale'] || Object.values(r)[0];
        if (!name) return;
        enregistrerClient({
          id: identifiantSuivantMoteur('cust_imp'),
          code: `CLI-IMP-${idx + 1}`,
          name: String(name),
          email: String(r.Email || r.email || 'import@client.ht'),
          phone: String(r.Telephone || r.phone || '+509 3700-0000'),
          address: String(r.Adresse || r.city || 'Port-au-Prince'),
          city: String(r.Ville || 'Port-au-Prince'),
          paymentTermsDays: 30,
          currency: 'HTG',
          defaultTaxId: 'tax_tca10',
          category: 'commerce',
          isActive: true,
          createdAt: '2026-11-22',
        });
        added += 1;
      });
      afficherNotification({ title: `${added} client(s) importé(s)`, variant: 'succes' });
    } catch (err) {
      afficherNotification({
        title: 'Import échoué',
        description: err instanceof Error ? err.message : 'Erreur',
        variant: 'erreur',
      });
    }
  };

  return (
    <div className="space-y-6">
      <EntetePage
        title="Utilisateurs, rôles, sécurité & piste d'audit"
        subtitle="Contrôle d'accès par rôle, journal immuable des opérations (avant/après), 2FA simulée et sauvegardes"
        actions={
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-500">Tester le rôle actif :</span>
            <select
              value={currentUserRole}
              onChange={(e) => definirRoleUtilisateurActuel(e.target.value as TypeRole)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold"
            >
              {LISTE_ROLES.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        }
      />

      <OngletsSegmentes
        activeTab={tab}
        onChange={setTab}
        tabs={[
          { id: 'audit', label: "Piste d'audit complète", count: company.auditLogs.length },
          { id: 'integrite', label: "Vérifier l'intégrité" },
          { id: 'utilisateurs', label: 'Utilisateurs & 2FA', count: company.users.length },
          { id: 'matrice', label: 'Matrice des 9 rôles' },
          { id: 'sauvegarde', label: 'Sauvegarde & imports' },
        ]}
      />

      {tab === 'audit' && (
        <div className="space-y-3">
          <div className="flex justify-end gap-2">
            <BoutonSecondaire
              onClick={() =>
                exporterVersExcel(
                  'piste_audit.xlsx',
                  'Audit',
                  company.auditLogs.map((a) => ({
                    Date: a.timestamp,
                    Utilisateur: a.userName,
                    Role: a.userRole,
                    Action: a.action,
                    Entite: a.entityType,
                    Reference: a.entityLabel,
                    Apres: a.afterSummary || '',
                  }))
                )
              }
            >
              <Download className="w-3.5 h-3.5" /> Exporter Audit (Excel)
            </BoutonSecondaire>
            <BoutonSecondaire
              onClick={() =>
                exporterVersCsv(
                  'piste_audit.csv',
                  company.auditLogs.map((a) => ({
                    Date: a.timestamp,
                    Utilisateur: a.userName,
                    Action: a.action,
                    Reference: a.entityLabel,
                  }))
                )
              }
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </BoutonSecondaire>
          </div>

          <TableauDonnees
            data={company.auditLogs}
            searchPlaceholder="Filtrer par utilisateur, action ou pièce…"
            searchFilter={(a, q) =>
              a.userName.toLowerCase().includes(q) ||
              a.entityLabel.toLowerCase().includes(q) ||
              a.action.toLowerCase().includes(q)
            }
            columns={[
              {
                key: 'ts',
                header: 'Horodatage',
                render: (a) => (
                  <span className="font-mono text-xs">
                    {formaterDateFr(a.timestamp)} {a.timestamp.slice(11, 16)}
                  </span>
                ),
              },
              {
                key: 'user',
                header: 'Utilisateur & rôle',
                render: (a) => (
                  <div>
                    <div className="text-xs font-semibold">{a.userName}</div>
                    <div className="text-[11px] text-slate-400">{a.userRole}</div>
                  </div>
                ),
              },
              {
                key: 'act',
                header: 'Action',
                render: (a) => <BadgeStatut status={a.action === 'extourne' ? 'extournée' : 'validée'} />,
              },
              {
                key: 'ent',
                header: 'Objet & référence',
                render: (a) => (
                  <div className="text-xs">
                    <span className="text-slate-500">{a.entityType}</span> ·{' '}
                    <span className="font-mono font-semibold">{a.entityLabel}</span>
                  </div>
                ),
              },
              {
                key: 'diff',
                header: 'Avant / Après',
                render: (a) => (
                  <div className="text-[11px] text-slate-500">
                    {a.beforeSummary ? `${a.beforeSummary} → ` : ''}
                    {a.afterSummary || '—'}
                  </div>
                ),
              },
            ]}
          />
        </div>
      )}

      {tab === 'integrite' && (
        <div className="space-y-4">
          <div
            className={`p-4 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
              integrityReport.allPassed
                ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
                : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100'
            }`}
          >
            <div className="flex items-start gap-2.5 text-xs">
              {integrityReport.allPassed ? (
                <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="font-bold text-sm">
                  {integrityReport.allPassed
                    ? 'Intégrité vérifiée : chaînes SHA-256 et 7 réconciliations croisées conformes'
                    : 'Anomalie détectée dans la chaîne de hachage ou les réconciliations'}
                </div>
                <div className="mt-1 opacity-85">
                  Grand livre : {integrityReport.journalChain.totalChecked} écriture(s) · Tête{' '}
                  <span className="font-mono">{integrityReport.journalChain.headHash.slice(0, 14)}…</span> | Audit :{' '}
                  {integrityReport.auditChain.totalChecked} entrée(s) · Tête{' '}
                  <span className="font-mono">{integrityReport.auditChain.headHash.slice(0, 14)}…</span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 shrink-0">
              <BoutonSecondaire onClick={handleSimulateTamper}>
                <ShieldAlert className="w-3.5 h-3.5" /> Simuler une altération (test)
              </BoutonSecondaire>
              {tamperReport && (
                <BoutonSecondaire onClick={() => setTamperReport(null)}>Fermer la simulation</BoutonSecondaire>
              )}
            </div>
          </div>

          {tamperReport && (
            <Carte title="Résultat de la simulation d'altération (en mémoire uniquement, aucune donnée modifiée)">
              <div className="space-y-2 text-xs">
                <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800 text-red-900 dark:text-red-200">
                  <div className="font-bold">Altération immédiatement interceptée</div>
                  <ul className="mt-1.5 list-disc pl-4 space-y-1">
                    <li>
                      Chaîne écritures : <strong>{tamperReport.journalChain.valid ? 'Valide' : 'ROMPUE'}</strong>
                      {tamperReport.journalChain.reason ? ` — ${tamperReport.journalChain.reason}` : ''}
                    </li>
                    <li>
                      Chaîne piste d'audit : <strong>{tamperReport.auditChain.valid ? 'Valide' : 'ROMPUE'}</strong>
                      {tamperReport.auditChain.reason ? ` — ${tamperReport.auditChain.reason}` : ''}
                    </li>
                    <li>
                      Réconciliations croisées validées :{' '}
                      {tamperReport.checks.filter((c) => c.passed).length}/{tamperReport.checks.length}
                    </li>
                  </ul>
                </div>
              </div>
            </Carte>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Carte title="Chaîne SHA-256 des écritures comptables">
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Statut de la chaîne</span>
                  <BadgeStatut status={integrityReport.journalChain.valid ? 'validée' : 'en_retard'} />
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Écritures chaînées</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {integrityReport.journalChain.totalChecked}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 shrink-0">Empreinte de tête</span>
                  <span className="font-mono text-[11px] truncate">{integrityReport.journalChain.headHash}</span>
                </div>
                {integrityReport.journalChain.reason && (
                  <p className="text-red-600 dark:text-red-400 font-medium">{integrityReport.journalChain.reason}</p>
                )}
              </div>
            </Carte>

            <Carte title="Chaîne SHA-256 de la piste d'audit">
              <div className="space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Statut de la chaîne</span>
                  <BadgeStatut status={integrityReport.auditChain.valid ? 'validée' : 'en_retard'} />
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Événements chaînés</span>
                  <span className="font-mono tabular-nums font-semibold">
                    {integrityReport.auditChain.totalChecked}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 shrink-0">Empreinte de tête</span>
                  <span className="font-mono text-[11px] truncate">{integrityReport.auditChain.headHash}</span>
                </div>
                {integrityReport.auditChain.reason && (
                  <p className="text-red-600 dark:text-red-400 font-medium">{integrityReport.auditChain.reason}</p>
                )}
              </div>
            </Carte>
          </div>

          <Carte title="Contrôles de réconciliation croisée en temps réel">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                    <th className="py-2 text-left">Contrôle</th>
                    <th className="py-2 text-right">Source auxiliaire / Débit</th>
                    <th className="py-2 text-right">Grand livre / Crédit</th>
                    <th className="py-2 text-right">Écart</th>
                    <th className="py-2 text-right">Statut</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {integrityReport.checks.map((chk) => (
                    <tr key={chk.code}>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold">{chk.label}</div>
                        <div className="text-[11px] text-slate-400">{chk.details}</div>
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums">
                        {formaterMontant(chk.leftCents, 'HTG')}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums">
                        {formaterMontant(chk.rightCents, 'HTG')}
                      </td>
                      <td className="py-2.5 text-right font-mono tabular-nums font-semibold">
                        {formaterMontant(chk.diffCents, 'HTG')}
                      </td>
                      <td className="py-2.5 text-right">
                        <BadgeStatut status={chk.passed ? 'validée' : 'en_retard'} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Carte>

          <div className="p-3.5 rounded-xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-100 text-xs flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
            <div>
              <strong>Intégrité serveur API + SHA-256 :</strong> la chaîne de hachage SHA-256 détecte toute
              modification d'une écriture, d'une ligne ou d'un journal d'audit isolé, ainsi que toute altération d'un
              fichier de sauvegarde JSON. Toutefois, comme les données résident dans votre navigateur (sans serveur
              d'horodatage ni stockage WORM externe), un utilisateur ayant accès aux outils de développement pourrait
              recalculer toute la chaîne localement. Conservez vos sauvegardes JSON horodatées hors navigateur.
            </div>
          </div>
        </div>
      )}

      {tab === 'utilisateurs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          <Carte
            className="lg:col-span-4"
            title="Inviter ou ajouter un membre"
            subtitle="Générez un code d'invitation ou créez un compte local directement"
          >
            <div className="mb-3 grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/70 text-xs">
              <button
                type="button"
                onClick={() => {
                  setModeAjout('inviter');
                  setErreurCreationDirecte(null);
                }}
                className={`py-1.5 px-2 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  modeAjout === 'inviter'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Inviter par code
              </button>
              <button
                type="button"
                onClick={() => {
                  setModeAjout('direct');
                  setErreurCreationDirecte(null);
                }}
                className={`py-1.5 px-2 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  modeAjout === 'direct'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Création directe
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                setErreurCreationDirecte(null);
                if (!newName.trim() || !newEmail.trim()) return;
                if (modeAjout === 'inviter') {
                  const res = creerInvitationUtilisateur({
                    recipientName: newName,
                    email: newEmail,
                    role: newRole,
                  });
                  if (res.ok && res.invitation) {
                    setDernierCodeInvite(res.invitation.code);
                    setNewName('');
                    setNewEmail('');
                  }
                } else {
                  const evalMdp = evaluerRobustesseMotDePasse(newTempPassword, {
                    email: newEmail,
                    fullName: newName,
                    username: newUsername,
                  });
                  if (!evalMdp.valide) {
                    setErreurCreationDirecte(
                      evalMdp.erreurs[0] ||
                        'Choisissez un mot de passe temporaire d’au moins 8 caractères qui respecte les critères de sécurité.'
                    );
                    return;
                  }
                  setCreationDirecteEnCours(true);
                  setDernierMdpTempCree(null);
                  try {
                    const mdpSoumis = newTempPassword;
                    const nomSoumis = newName.trim();
                    const emailSoumis = newEmail.trim();
                    const res = await creerMembreDirectServeur({
                      fullName: nomSoumis,
                      email: emailSoumis,
                      username: newUsername.trim() || undefined,
                      role: newRole,
                      temporaryPassword: mdpSoumis,
                      mustChangePassword: newMustChangePassword,
                    });
                    if (!res.ok) {
                      setErreurCreationDirecte(res.error || 'Impossible de créer ce membre.');
                      return;
                    }
                    setDernierMdpTempCree({
                      name: nomSoumis,
                      email: emailSoumis,
                      password: mdpSoumis,
                    });
                    setNewName('');
                    setNewEmail('');
                    setNewUsername('');
                    setNewTempPassword('');
                    setNewMustChangePassword(true);
                  } finally {
                    setCreationDirecteEnCours(false);
                  }
                }
              }}
              className="space-y-3 text-xs"
            >
              <div>
                <label className="block font-semibold mb-1">Nom complet *</label>
                <input
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ex : Me Jean-Baptiste"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">Courriel *</label>
                <input
                  required
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="collaborateur@cabinet.ht"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>
              {modeAjout === 'direct' && (
                <div>
                  <label className="block font-semibold mb-1">Nom d'utilisateur (optionnel)</label>
                  <input
                    value={newUsername}
                    onChange={(e) => setNewUsername(e.target.value)}
                    placeholder="Ex : jbaptiste"
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              )}
              <div>
                <label className="block font-semibold mb-1">Rôle attribué</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as TypeRole)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                >
                  {LISTE_ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
              {modeAjout === 'direct' && (
                <div className="space-y-2.5 pt-1 border-t border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label htmlFor="direct-temp-mdp" className="font-semibold">
                        Mot de passe temporaire initial (8+ car.) *
                      </label>
                      <button
                        type="button"
                        onClick={() => setNewTempPassword(genererMotDePasseSecurise())}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        <Sparkles className="w-3 h-3" /> Générer
                      </button>
                    </div>
                    <ChampMotDePasse
                      id="direct-temp-mdp"
                      autoComplete="new-password"
                      required
                      minLength={8}
                      value={newTempPassword}
                      onChange={(e) => setNewTempPassword(e.target.value)}
                      placeholder="Mot de passe initial sécurisé"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>

                  <IndicateurRobustesseMotDePasse
                    password={newTempPassword}
                    email={newEmail}
                    fullName={newName}
                    username={newUsername}
                  />

                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={newMustChangePassword}
                      onChange={(e) => setNewMustChangePassword(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Exiger un changement à la prochaine connexion</span>
                  </label>
                </div>
              )}

              {erreurCreationDirecte && modeAjout === 'direct' && (
                <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300">
                  {erreurCreationDirecte}
                </div>
              )}

              <BoutonPrincipal type="submit" disabled={creationDirecteEnCours} className="w-full">
                {modeAjout === 'inviter' ? (
                  <>
                    <MailPlus className="w-3.5 h-3.5" /> Générer l'invitation
                  </>
                ) : (
                  <>
                    <UserPlus className="w-3.5 h-3.5" />
                    {creationDirecteEnCours ? 'Création…' : "Créer l'accès directement"}
                  </>
                )}
              </BoutonPrincipal>
            </form>

            {modeAjout === 'inviter' && dernierCodeInvite && (
              <div className="mt-4 p-3 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs space-y-2">
                <div className="font-semibold text-emerald-900 dark:text-emerald-100">
                  Code d'invitation prêt à partager
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                    {dernierCodeInvite}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(dernierCodeInvite);
                      setCodeCopieId('latest');
                      setTimeout(() => setCodeCopieId(null), 2000);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-[11px] font-semibold cursor-pointer"
                  >
                    {codeCopieId === 'latest' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {codeCopieId === 'latest' ? 'Copié' : 'Copier'}
                  </button>
                </div>
                <p className="text-[11px] text-emerald-800 dark:text-emerald-200">
                  Le destinataire pourra utiliser ce code sur l'accueil public dans l'onglet « Rejoindre sur invitation ».
                </p>
              </div>
            )}

            {modeAjout === 'direct' && dernierMdpTempCree && (
              <div className="mt-4 p-3 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="font-semibold text-emerald-900 dark:text-emerald-100">
                    Accès créé pour {dernierMdpTempCree.name}
                  </div>
                  <button
                    type="button"
                    onClick={() => setDernierMdpTempCree(null)}
                    className="text-[11px] text-slate-500 hover:underline cursor-pointer"
                  >
                    Masquer
                  </button>
                </div>
                <div className="text-[11px] text-slate-600 dark:text-slate-300">
                  Transmettez ce mot de passe temporaire une seule fois ({dernierMdpTempCree.email}) :
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100 break-all">
                    {dernierMdpTempCree.password}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(dernierMdpTempCree.password);
                      setCodeCopieId('direct-temp');
                      setTimeout(() => setCodeCopieId(null), 2000);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-[11px] font-semibold shrink-0 cursor-pointer"
                  >
                    {codeCopieId === 'direct-temp' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                    {codeCopieId === 'direct-temp' ? 'Copié' : 'Copier'}
                  </button>
                </div>
              </div>
            )}
          </Carte>

          <div className="lg:col-span-8 space-y-5">
            <TableauDonnees
              data={company.users}
              columns={[
                {
                  key: 'name',
                  header: 'Utilisateur',
                  render: (u) => (
                    <div className="flex items-center gap-2.5">
                      <AvatarUtilisateur name={u.name} avatarDataUrl={u.avatarDataUrl} size="sm" />
                      <div className="min-w-0">
                        <div className="text-xs font-semibold truncate">{u.name}</div>
                        <div className="text-[11px] text-slate-400 truncate">{u.email}</div>
                      </div>
                    </div>
                  ),
                },
                { key: 'role', header: 'Rôle', render: (u) => <span className="text-xs font-medium">{u.role}</span> },
                {
                  key: '2fa',
                  header: '2FA (simulé)',
                  render: (u) => (
                    <button
                      type="button"
                      onClick={() => enregistrerCompteUtilisateur({ ...u, twoFactorEnabled: !u.twoFactorEnabled })}
                      className="inline-flex items-center gap-1 text-xs cursor-pointer"
                    >
                      <KeyRound className={`w-3.5 h-3.5 ${u.twoFactorEnabled ? 'text-emerald-600' : 'text-slate-400'}`} />
                      {u.twoFactorEnabled ? 'Activée' : 'Désactivée'}
                    </button>
                  ),
                },
                { key: 'st', header: 'Statut', render: (u) => <BadgeStatut status={u.isActive ? 'actif' : 'brouillon'} /> },
                {
                  key: 'profil',
                  header: 'Session & accès',
                  align: 'right',
                  render: (u) => (
                    <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                      {estCibleMdpAutorisee(u) && (
                        <button
                          type="button"
                          onClick={() => {
                            setMembreModaleMdp(u);
                            setModeReinitMembre('temp_password');
                            setMdpTempMembre('');
                            setExigerChangementMembre(true);
                            setRevoquerSessionsMembre(true);
                            setCanalReinitMembre('auto');
                            setErreurReinitMembre(null);
                            setConfirmationMdpTempMembre(null);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Lock className="w-3 h-3" /> Mot de passe
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          changerUtilisateurConnecte(u.id);
                          definirRoute('profil');
                        }}
                        className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {u.id === currentUserId ? 'Mon profil' : 'Ouvrir profil'}
                      </button>
                    </div>
                  ),
                },
              ]}
            />

            <Carte
              title="Invitations collaborateurs & comptables externes"
              subtitle="Suivi des codes d'invitation générés pour rejoindre ce dossier d'entreprise"
            >
              {(company.invitations || []).length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                  Aucune invitation émise pour cette entreprise. Utilisez le formulaire à gauche pour inviter un
                  comptable ou un membre de votre équipe.
                </div>
              ) : (
                <TableauDonnees
                  data={company.invitations || []}
                  pageSize={6}
                  searchPlaceholder="Filtrer les invitations par nom, courriel ou code…"
                  searchFilter={(inv, q) =>
                    inv.recipientName.toLowerCase().includes(q) ||
                    inv.email.toLowerCase().includes(q) ||
                    inv.code.toLowerCase().includes(q)
                  }
                  columns={[
                    {
                      key: 'dest',
                      header: 'Destinataire',
                      render: (inv) => (
                        <div>
                          <div className="text-xs font-semibold">{inv.recipientName}</div>
                          <div className="text-[11px] text-slate-400">{inv.email}</div>
                        </div>
                      ),
                    },
                    {
                      key: 'role',
                      header: 'Rôle',
                      render: (inv) => <span className="text-xs font-medium">{inv.role}</span>,
                    },
                    {
                      key: 'code',
                      header: 'Code',
                      render: (inv) => (
                        <div className="flex items-center gap-1.5">
                          <span className="font-mono text-xs font-semibold">{inv.code}</span>
                          {inv.status === 'en_attente' && (
                            <button
                              type="button"
                              title="Copier le code"
                              onClick={() => {
                                navigator.clipboard?.writeText(inv.code);
                                setCodeCopieId(inv.id);
                                setTimeout(() => setCodeCopieId(null), 1800);
                              }}
                              className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 cursor-pointer"
                            >
                              {codeCopieId === inv.id ? (
                                <Check className="w-3 h-3 text-emerald-600" />
                              ) : (
                                <Copy className="w-3 h-3" />
                              )}
                            </button>
                          )}
                        </div>
                      ),
                    },
                    {
                      key: 'exp',
                      header: 'Expire le',
                      render: (inv) => (
                        <span className="font-mono tabular-nums text-xs text-slate-500">
                          {formaterDateFr(inv.expiresAt)}
                        </span>
                      ),
                    },
                    {
                      key: 'statut',
                      header: 'Statut',
                      render: (inv) => <BadgeStatut status={inv.status} />,
                    },
                    {
                      key: 'act',
                      header: 'Action',
                      align: 'right',
                      render: (inv) =>
                        inv.status === 'en_attente' ? (
                          <button
                            type="button"
                            onClick={() => revoquerInvitationUtilisateur(inv.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-red-200 dark:border-red-900/70 text-[11px] font-medium text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 whitespace-nowrap cursor-pointer"
                          >
                            <XCircle className="w-3 h-3" /> Révoquer
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">—</span>
                        ),
                    },
                  ]}
                />
              )}
            </Carte>
          </div>
        </div>
      )}

      {tab === 'matrice' && (
        <Carte title="Permissions par rôle">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 text-left">Rôle</th>
                  <th className="py-2 text-center">Ventes</th>
                  <th className="py-2 text-center">Achats</th>
                  <th className="py-2 text-center">Grand livre &amp; Clôture</th>
                  <th className="py-2 text-center">Utilisateurs &amp; Abonnement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {LISTE_ROLES.map((role) => (
                  <tr key={role}>
                    <td className="py-2.5 font-semibold flex items-center gap-1.5">
                      <Shield className="w-3.5 h-3.5 text-emerald-600" /> {role}
                    </td>
                    <td className="py-2.5 text-center">
                      {['Propriétaire', 'Administrateur', 'Comptable', 'Gestionnaire de ventes', 'Caissier'].includes(role)
                        ? 'Complet'
                        : 'Lecture'}
                    </td>
                    <td className="py-2.5 text-center">
                      {['Propriétaire', 'Administrateur', 'Comptable', "Gestionnaire d'achats", 'Employé'].includes(role)
                        ? 'Saisie / Validation'
                        : 'Lecture'}
                    </td>
                    <td className="py-2.5 text-center">
                      {['Propriétaire', 'Administrateur', 'Comptable', 'Comptable externe'].includes(role)
                        ? 'Complet'
                        : 'Aucun'}
                    </td>
                    <td className="py-2.5 text-center">
                      {['Propriétaire', 'Administrateur'].includes(role) ? 'Complet' : 'Interdit'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Carte>
      )}

      {tab === 'sauvegarde' && (
        <div className="space-y-4">
          {quotaInfo.isWarning && (
            <div className="p-3.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-100 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div>
                <strong>Volume de l'instantané API élevé ({quotaInfo.percentUsed} %)</strong> — Exportez une
                sauvegarde JSON complète et archivez les anciennes pièces jointes pour conserver des réponses rapides.
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Carte title={`Sauvegarde & restauration complète (JSON v${VERSION_SCHEMA_ACTUELLE} + SHA-256)`}>
              <p className="text-xs text-slate-500 mb-3">
                Exportez l'intégralité des entreprises, écritures, pièces et paramètres avec vérification cryptographique
                SHA-256 et migration automatique des sauvegardes v1/v2.
              </p>

              <div className="mb-4 p-3 rounded-lg bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700 space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-500">Version du schéma</span>
                  <span className="font-mono font-semibold">v{VERSION_SCHEMA_ACTUELLE}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Dernière sauvegarde téléchargée</span>
                  <span className="font-mono">
                    {workspace.lastBackupAt ? formaterDateFr(workspace.lastBackupAt) : 'Jamais effectuée'}
                  </span>
                </div>
                {weeklyBackupNeeded && (
                  <div className="text-amber-700 dark:text-amber-400 font-medium">
                    Rappel hebdomadaire : pensez à télécharger une copie JSON externe.
                  </div>
                )}
                <div>
                  <div className="flex justify-between text-[11px] text-slate-500 mb-1">
                    <span>Volume instantané API (50 Mo max)</span>
                    <span className="font-mono tabular-nums">
                      {Math.round(quotaInfo.usedBytes / 1024)} Ko ({quotaInfo.percentUsed} %)
                    </span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all ${
                        quotaInfo.isCritical
                          ? 'bg-red-600'
                          : quotaInfo.isWarning
                            ? 'bg-amber-500'
                            : 'bg-emerald-600'
                      }`}
                      style={{ width: `${Math.max(2, quotaInfo.percentUsed)}%` }}
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap gap-2">
                <BoutonPrincipal onClick={handleBackupDownload}>
                  <Download className="w-4 h-4" /> Télécharger sauvegarde JSON
                </BoutonPrincipal>
                <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                  <input
                    type="file"
                    accept=".json"
                    className="hidden"
                    onChange={(e) => e.target.files?.[0] && handleBackupRestore(e.target.files[0])}
                  />
                  <Upload className="w-4 h-4" /> Restaurer un fichier JSON
                </label>
              </div>
            </Carte>

            <Carte title="Import de masse (Clients CSV / Excel)">
              <p className="text-xs text-slate-500 mb-4">
                Importez un fichier Excel ou CSV contenant une colonne « Nom » ou « Raison sociale ».
              </p>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800">
                <input
                  type="file"
                  accept=".csv,.xlsx"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleBulkImportCustomers(e.target.files[0])}
                />
                <FileUp className="w-4 h-4" /> Importer liste de clients
              </label>
            </Carte>
          </div>
        </div>
      )}
      <Modale
        open={Boolean(membreModaleMdp)}
        onClose={fermerModaleMdpMembre}
        title={membreModaleMdp ? `Gestion du mot de passe — ${membreModaleMdp.name}` : 'Gestion du mot de passe'}
        subtitle={membreModaleMdp ? `${membreModaleMdp.email} · ${membreModaleMdp.role}` : undefined}
        maxWidthClass="max-w-lg"
      >
        {membreModaleMdp && (
          <div className="space-y-4 text-xs">
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/70">
              <button
                type="button"
                onClick={() => {
                  setModeReinitMembre('temp_password');
                  setErreurReinitMembre(null);
                  setConfirmationMdpTempMembre(null);
                }}
                className={`py-1.5 px-2 rounded-md font-semibold transition-colors cursor-pointer ${
                  modeReinitMembre === 'temp_password'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Mot de passe temporaire
              </button>
              <button
                type="button"
                onClick={() => {
                  setModeReinitMembre('send_reset');
                  setErreurReinitMembre(null);
                  setConfirmationMdpTempMembre(null);
                }}
                className={`py-1.5 px-2 rounded-md font-semibold transition-colors cursor-pointer ${
                  modeReinitMembre === 'send_reset'
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Envoyer un code OTP
              </button>
            </div>

            {modeReinitMembre === 'temp_password' ? (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setErreurReinitMembre(null);
                  const evalMdp = evaluerRobustesseMotDePasse(mdpTempMembre, {
                    email: membreModaleMdp.email,
                    fullName: membreModaleMdp.name,
                    username: membreModaleMdp.username,
                  });
                  if (!evalMdp.valide) {
                    setErreurReinitMembre(
                      evalMdp.erreurs[0] ||
                        'Choisissez un mot de passe temporaire d’au moins 8 caractères qui respecte les critères de sécurité.'
                    );
                    return;
                  }
                  setReinitEnCours(true);
                  try {
                    const mdpSoumis = mdpTempMembre;
                    const res = await reinitialiserMotDePasseMembre(membreModaleMdp.id, {
                      mode: 'temp_password',
                      temporaryPassword: mdpSoumis,
                      mustChangePassword: exigerChangementMembre,
                      revokeSessions: revoquerSessionsMembre,
                    });
                    if (!res.ok) {
                      setErreurReinitMembre(res.error || 'Impossible de réinitialiser le mot de passe.');
                      return;
                    }
                    setConfirmationMdpTempMembre({
                      name: membreModaleMdp.name,
                      email: membreModaleMdp.email,
                      password: mdpSoumis,
                    });
                    setMdpTempMembre('');
                  } finally {
                    setReinitEnCours(false);
                  }
                }}
                className="space-y-3"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <label htmlFor="membre-mdp-temp" className="font-semibold">
                      Nouveau mot de passe temporaire (8+ car.) *
                    </label>
                    <button
                      type="button"
                      onClick={() => setMdpTempMembre(genererMotDePasseSecurise())}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" /> Générer
                    </button>
                  </div>
                  <ChampMotDePasse
                    id="membre-mdp-temp"
                    autoComplete="new-password"
                    required
                    minLength={8}
                    value={mdpTempMembre}
                    onChange={(e) => setMdpTempMembre(e.target.value)}
                    placeholder="Saisissez ou générez un mot de passe"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>

                <IndicateurRobustesseMotDePasse
                  password={mdpTempMembre}
                  email={membreModaleMdp.email}
                  fullName={membreModaleMdp.name}
                  username={membreModaleMdp.username}
                />

                <div className="space-y-2 pt-1">
                  <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={exigerChangementMembre}
                      onChange={(e) => setExigerChangementMembre(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Exiger un changement à la prochaine connexion</span>
                  </label>
                  <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={revoquerSessionsMembre}
                      onChange={(e) => setRevoquerSessionsMembre(e.target.checked)}
                      className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Révoquer ses sessions actives</span>
                  </label>
                </div>

                {erreurReinitMembre && (
                  <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300">
                    {erreurReinitMembre}
                  </div>
                )}

                {confirmationMdpTempMembre && (
                  <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-2">
                    <div className="font-semibold text-emerald-900 dark:text-emerald-100">
                      Mot de passe temporaire enregistré pour {confirmationMdpTempMembre.name}
                    </div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">
                      Communiquez ce mot de passe de manière sécurisée (affiché une seule fois) :
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-bold text-slate-900 dark:text-slate-100 break-all">
                        {confirmationMdpTempMembre.password}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(confirmationMdpTempMembre.password);
                          setCodeCopieId('modal-temp');
                          setTimeout(() => setCodeCopieId(null), 2000);
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded border border-emerald-300 dark:border-emerald-700 bg-white dark:bg-slate-900 text-[11px] font-semibold shrink-0 cursor-pointer"
                      >
                        {codeCopieId === 'modal-temp' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                        {codeCopieId === 'modal-temp' ? 'Copié' : 'Copier'}
                      </button>
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <BoutonSecondaire type="button" onClick={fermerModaleMdpMembre}>
                    Fermer
                  </BoutonSecondaire>
                  <BoutonPrincipal type="submit" disabled={reinitEnCours}>
                    <KeyRound className="w-3.5 h-3.5" />
                    {reinitEnCours ? 'Application…' : 'Appliquer le mot de passe'}
                  </BoutonPrincipal>
                </div>
              </form>
            ) : (
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  setErreurReinitMembre(null);
                  setReinitEnCours(true);
                  try {
                    const res = await reinitialiserMotDePasseMembre(membreModaleMdp.id, {
                      mode: 'send_reset',
                      channel: canalReinitMembre,
                    });
                    if (!res.ok) {
                      setErreurReinitMembre(res.error || "Impossible d'envoyer le code de réinitialisation.");
                      return;
                    }
                    fermerModaleMdpMembre();
                  } finally {
                    setReinitEnCours(false);
                  }
                }}
                className="space-y-4"
              >
                <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
                  Un code de réinitialisation à usage unique (valide 15 minutes) sera envoyé au membre afin qu'il définisse
                  lui-même un nouveau mot de passe.
                </p>

                <div className="space-y-2">
                  <div className="font-semibold text-slate-800 dark:text-slate-200">Canal d'envoi</div>
                  <label className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
                    <input
                      type="radio"
                      name="canal-reinit-membre"
                      value="auto"
                      checked={canalReinitMembre === 'auto'}
                      onChange={() => setCanalReinitMembre('auto')}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Automatique (courriel en priorité, sinon SMS vérifié)</span>
                  </label>
                  <label className="flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 cursor-pointer">
                    <input
                      type="radio"
                      name="canal-reinit-membre"
                      value="email"
                      checked={canalReinitMembre === 'email'}
                      onChange={() => setCanalReinitMembre('email')}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>Courriel ({membreModaleMdp.email})</span>
                  </label>
                  <label
                    className={`flex items-center gap-2 p-2.5 rounded-lg border border-slate-200 dark:border-slate-700 ${
                      membreModaleMdp.phoneVerified ? 'cursor-pointer' : 'opacity-50 cursor-not-allowed'
                    }`}
                  >
                    <input
                      type="radio"
                      name="canal-reinit-membre"
                      value="sms"
                      disabled={!membreModaleMdp.phoneVerified}
                      checked={canalReinitMembre === 'sms'}
                      onChange={() => setCanalReinitMembre('sms')}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>
                      SMS ({membreModaleMdp.phoneVerified ? membreModaleMdp.phoneE164 || membreModaleMdp.phone : 'aucun numéro vérifié'})
                    </span>
                  </label>
                </div>

                {erreurReinitMembre && (
                  <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-300">
                    {erreurReinitMembre}
                  </div>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <BoutonSecondaire type="button" onClick={fermerModaleMdpMembre}>
                    Annuler
                  </BoutonSecondaire>
                  <BoutonPrincipal type="submit" disabled={reinitEnCours}>
                    <Send className="w-3.5 h-3.5" />
                    {reinitEnCours ? 'Envoi…' : 'Envoyer le code de réinitialisation'}
                  </BoutonPrincipal>
                </div>
              </form>
            )}
          </div>
        )}
      </Modale>
    </div>
  );
}
