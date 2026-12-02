// ============================================================================
// PAGE PROFIL UTILISATEUR — PHOTO DE PROFIL, INFORMATIONS & ACTIVITÉ
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';
import {
  AlertCircle,
  AtSign,
  Camera,
  Check,
  CheckCircle2,
  CreditCard,
  KeyRound,
  LogOut,
  Mail,
  MessageSquare,
  Phone,
  Shield,
  Trash2,
  Upload,
  UserCheck,
} from 'lucide-react';
import { ChampMotDePasse } from '../composants/interface/ChampMotDePasse';
import { ChampTelephoneInternational } from '../composants/interface/ChampTelephoneInternational';
import { IndicateurRobustesseMotDePasse } from '../composants/interface/IndicateurRobustesseMotDePasse';
import {
  AvatarUtilisateur,
  BadgeStatut,
  BoutonPrincipal,
  BoutonSecondaire,
  Carte,
  EntetePage,
} from '../composants/interface/ComposantsCommuns';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import { FR } from '../traductions/fr';
import {
  estimerTailleDataUrlKo,
  preparerPhotoProfilDataUrl,
} from '../utilitaires/imageProfil';
import { formaterDateFr, formaterMontant } from '../utilitaires/monnaie';
import {
  extraireChiffresTelephone,
  normaliserTelephoneE164,
  validerNomUtilisateur,
} from '../utilitaires/telephone';
import { evaluerRobustesseMotDePasse } from '../utilitaires/validationMotDePasse';

function decomposerTelephoneInitial(brut?: string): { country: CountryCode; digits: string } {
  const texte = (brut || '').trim();
  if (!texte) return { country: 'HT', digits: '' };
  const normalise = texte.startsWith('00') ? `+${texte.slice(2)}` : texte;
  const parsed = parsePhoneNumberFromString(normalise, normalise.startsWith('+') ? undefined : 'HT');
  if (parsed && parsed.country) {
    return {
      country: parsed.country,
      digits: extraireChiffresTelephone(parsed.nationalNumber),
    };
  }
  return {
    country: 'HT',
    digits: extraireChiffresTelephone(texte),
  };
}

export function PageProfil() {
  const {
    workspace,
    currentUserId,
    isSuperuser,
    attachedCompaniesCount,
    obtenirEntrepriseActive,
    obtenirUtilisateurConnecte,
    changerUtilisateurConnecte,
    mettreAJourProfilUtilisateur,
    majProfilSuperuserPlateforme,
    demanderVerificationTelephoneProfil,
    confirmerVerificationTelephoneProfil,
    definirMotDePasse,
    definirRoute,
    definirModaleDeconnexionOuverte,
    afficherNotification,
  } = utiliserMagasinApplication();

  const estSuperuserSansDossier = isSuperuser && attachedCompaniesCount === 0;
  const superuserConnecte = isSuperuser
    ? (workspace.platformSuperusers || []).find((u) => u.id === currentUserId)
    : undefined;
  const entreprise = obtenirEntrepriseActive();
  const utilisateur = obtenirUtilisateurConnecte();
  const inputFichierRef = useRef<HTMLInputElement | null>(null);
  const telInitial = decomposerTelephoneInitial(utilisateur?.phoneE164 || utilisateur?.phone);

  const [nom, setNom] = useState(
    (estSuperuserSansDossier ? superuserConnecte?.name : utilisateur?.name) || ''
  );
  const [courriel, setCourriel] = useState(
    (estSuperuserSansDossier ? superuserConnecte?.email : utilisateur?.email) || ''
  );
  const [nomUtilisateur, setNomUtilisateur] = useState(
    (estSuperuserSansDossier ? superuserConnecte?.username : utilisateur?.username) || ''
  );
  const [fonction, setFonction] = useState(
    (estSuperuserSansDossier ? superuserConnecte?.jobTitle : utilisateur?.jobTitle) || ''
  );
  const [paysTelephone, setPaysTelephone] = useState<CountryCode>(telInitial.country);
  const [numeroTelephone, setNumeroTelephone] = useState(telInitial.digits);
  const [biographie, setBiographie] = useState(
    (estSuperuserSansDossier ? superuserConnecte?.bio : utilisateur?.bio) || ''
  );
  const [deuxFacteurs, setDeuxFacteurs] = useState(Boolean(utilisateur?.twoFactorEnabled));
  const [defiVerifTel, setDefiVerifTel] = useState<{
    challengeId: string;
    maskedPhone: string;
    phoneE164: string;
    expiresAtMs: number;
    resendAvailableAtMs: number;
  } | null>(null);
  const [codeOtpProfil, setCodeOtpProfil] = useState('');
  const [verifTelEnCours, setVerifTelEnCours] = useState(false);
  const [erreurVerifTel, setErreurVerifTel] = useState<string | null>(null);
  const [maintenantMs, setMaintenantMs] = useState(() => Date.now());
  const [motDePasseActuel, setMotDePasseActuel] = useState('');
  const [nouveauMotDePasse, setNouveauMotDePasse] = useState('');
  const [confirmationMotDePasse, setConfirmationMotDePasse] = useState('');
  const [erreurMotDePasse, setErreurMotDePasse] = useState<string | null>(null);
  const [revoquerAutresSessions, setRevoquerAutresSessions] = useState(false);
  const [enregistrementMotDePasse, setEnregistrementMotDePasse] = useState(false);
  const [googleEmailAssocie, setGoogleEmailAssocie] = useState(utilisateur?.googleEmail || utilisateur?.email || '');
  const [traitementImage, setTraitementImage] = useState(false);
  const [survolDepot, setSurvolDepot] = useState(false);

  useEffect(() => {
    if (!defiVerifTel) return;
    setMaintenantMs(Date.now());
    const id = window.setInterval(() => setMaintenantMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [defiVerifTel]);

  // Resynchroniser le formulaire lorsque l'utilisateur connecté ou l'entreprise change
  useEffect(() => {
    if (estSuperuserSansDossier && superuserConnecte) {
      setNom(superuserConnecte.name || '');
      setCourriel(superuserConnecte.email || '');
      setNomUtilisateur(superuserConnecte.username || '');
      setFonction(superuserConnecte.jobTitle || '');
      setBiographie(superuserConnecte.bio || '');
      return;
    }
    if (!utilisateur) return;
    const tel = decomposerTelephoneInitial(utilisateur.phoneE164 || utilisateur.phone);
    setNom(utilisateur.name || '');
    setCourriel(utilisateur.email || '');
    setNomUtilisateur(utilisateur.username || '');
    setFonction(utilisateur.jobTitle || '');
    setPaysTelephone(tel.country);
    setNumeroTelephone(tel.digits);
    setBiographie(utilisateur.bio || '');
    setDeuxFacteurs(Boolean(utilisateur.twoFactorEnabled));
    setGoogleEmailAssocie(utilisateur.googleEmail || utilisateur.email || '');
    setDefiVerifTel(null);
    setCodeOtpProfil('');
    setErreurVerifTel(null);
    setMotDePasseActuel('');
    setNouveauMotDePasse('');
    setConfirmationMotDePasse('');
    setErreurMotDePasse(null);
    setRevoquerAutresSessions(false);
  }, [estSuperuserSansDossier, superuserConnecte?.id, utilisateur?.id, entreprise.settings.id]);

  const activiteUtilisateur = useMemo(() => {
    if (!utilisateur) return [];
    return entreprise.auditLogs.filter(
      (a) => a.userId === utilisateur.id || a.userName === utilisateur.name
    );
  }, [entreprise.auditLogs, utilisateur]);

  const nbEcrituresCreees = useMemo(() => {
    if (!utilisateur) return 0;
    return entreprise.journalEntries.filter((e) => e.createdBy === utilisateur.name).length;
  }, [entreprise.journalEntries, utilisateur]);

  const compteCibleMdp = estSuperuserSansDossier ? superuserConnecte : utilisateur;
  const aMotDePasseLocal = estSuperuserSansDossier
    ? (superuserConnecte?.hasUsablePassword ?? superuserConnecte?.authProvider !== 'google')
    : (utilisateur?.hasUsablePassword ?? Boolean(utilisateur?.passwordHash));
  const dateMajMdp = compteCibleMdp?.passwordUpdatedAt;

  const evalMdpProfil = evaluerRobustesseMotDePasse(nouveauMotDePasse, {
    email: compteCibleMdp?.email,
    fullName: compteCibleMdp?.name,
    username: compteCibleMdp?.username,
  });

  const sauvegarderMotDePasse = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreurMotDePasse(null);
    if (aMotDePasseLocal && !motDePasseActuel) {
      setErreurMotDePasse('Saisissez votre mot de passe actuel.');
      return;
    }
    if (!evalMdpProfil.valide) {
      setErreurMotDePasse(
        evalMdpProfil.erreurs[0] ||
          'Choisissez un mot de passe d’au moins 8 caractères qui respecte les critères de sécurité.'
      );
      return;
    }
    if (nouveauMotDePasse !== confirmationMotDePasse) {
      setErreurMotDePasse('Les deux mots de passe saisis ne correspondent pas.');
      return;
    }
    setEnregistrementMotDePasse(true);
    try {
      const res = await definirMotDePasse({
        currentPassword: aMotDePasseLocal ? motDePasseActuel : undefined,
        newPassword: nouveauMotDePasse,
        revokeOtherSessions: revoquerAutresSessions,
      });
      if (!res.ok) {
        setErreurMotDePasse(res.error || 'Impossible de mettre à jour le mot de passe.');
        return;
      }
      setMotDePasseActuel('');
      setNouveauMotDePasse('');
      setConfirmationMotDePasse('');
      setRevoquerAutresSessions(false);
    } finally {
      setEnregistrementMotDePasse(false);
    }
  };

  const blocCarteMotDePasse = compteCibleMdp ? (
    <Carte
      title={aMotDePasseLocal ? 'Modifier votre mot de passe' : 'Définir un mot de passe'}
      subtitle={
        aMotDePasseLocal
          ? 'Un mot de passe personnel est configuré. Renseignez votre mot de passe actuel pour le modifier.'
          : compteCibleMdp.authProvider === 'google'
            ? "Compte créé via Google sans mot de passe local : définissez-en un pour pouvoir aussi vous connecter par courriel."
            : 'Aucun mot de passe personnel défini : définissez un mot de passe pour sécuriser la connexion locale.'
      }
      action={
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border whitespace-nowrap ${
              aMotDePasseLocal
                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70'
                : 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70'
            }`}
          >
            {aMotDePasseLocal ? 'Mot de passe configuré' : 'À définir'}
          </span>
          {dateMajMdp && (
            <span className="text-[11px] text-slate-500 dark:text-slate-400">
              Mis à jour le {formaterDateFr(dateMajMdp)}
            </span>
          )}
        </div>
      }
    >
      <form onSubmit={sauvegarderMotDePasse} className="space-y-4">
        <div className={`grid grid-cols-1 ${aMotDePasseLocal ? 'sm:grid-cols-3' : 'sm:grid-cols-2'} gap-3`}>
          {aMotDePasseLocal && (
            <div>
              <label htmlFor="profil-mdp-actuel" className="block text-xs font-semibold mb-1">
                Ancien mot de passe *
              </label>
              <ChampMotDePasse
                id="profil-mdp-actuel"
                autoComplete="current-password"
                required
                value={motDePasseActuel}
                onChange={(e) => setMotDePasseActuel(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          )}
          <div>
            <label htmlFor="profil-mdp" className="block text-xs font-semibold mb-1">
              Nouveau mot de passe (8+ car.) *
            </label>
            <ChampMotDePasse
              id="profil-mdp"
              autoComplete="new-password"
              required
              minLength={8}
              value={nouveauMotDePasse}
              onChange={(e) => setNouveauMotDePasse(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
          <div>
            <label htmlFor="profil-mdp-confirm" className="block text-xs font-semibold mb-1">
              Confirmer le mot de passe *
            </label>
            <ChampMotDePasse
              id="profil-mdp-confirm"
              autoComplete="new-password"
              required
              minLength={8}
              value={confirmationMotDePasse}
              onChange={(e) => setConfirmationMotDePasse(e.target.value)}
              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>
        </div>

        <IndicateurRobustesseMotDePasse
          password={nouveauMotDePasse}
          confirmation={confirmationMotDePasse}
          email={compteCibleMdp.email}
          fullName={compteCibleMdp.name}
          username={compteCibleMdp.username}
        />

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={revoquerAutresSessions}
              onChange={(e) => setRevoquerAutresSessions(e.target.checked)}
              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
            />
            <span>Déconnecter mes autres sessions actives</span>
          </label>
          <BoutonSecondaire
            type="submit"
            disabled={enregistrementMotDePasse}
            className="justify-center py-2"
          >
            <KeyRound className="w-3.5 h-3.5" />
            {enregistrementMotDePasse
              ? 'Enregistrement…'
              : aMotDePasseLocal
                ? 'Mettre à jour le mot de passe'
                : 'Définir un mot de passe'}
          </BoutonSecondaire>
        </div>

        {erreurMotDePasse && (
          <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
            {erreurMotDePasse}
          </div>
        )}
      </form>
    </Carte>
  ) : null;

  if (estSuperuserSansDossier && superuserConnecte) {
    const taillePhotoSuKo = estimerTailleDataUrlKo(superuserConnecte.avatarDataUrl);

    const traiterPhotoSuperuser = async (fichier: File) => {
      setTraitementImage(true);
      try {
        const dataUrl = await preparerPhotoProfilDataUrl(fichier);
        await majProfilSuperuserPlateforme({ avatarDataUrl: dataUrl });
      } catch (err) {
        afficherNotification({
          title: 'Photo non importée',
          description: err instanceof Error ? err.message : 'Erreur lors du traitement de l’image.',
          variant: 'erreur',
        });
      } finally {
        setTraitementImage(false);
        if (inputFichierRef.current) {
          inputFichierRef.current.value = '';
        }
      }
    };

    const supprimerPhotoSuperuser = async () => {
      await majProfilSuperuserPlateforme({ avatarDataUrl: null });
    };

    const sauvegarderProfilSuperuser = async (e: React.FormEvent) => {
      e.preventDefault();
      if (!nom.trim()) {
        afficherNotification({
          title: 'Nom requis',
          description: 'Le nom complet est obligatoire.',
          variant: 'erreur',
        });
        return;
      }
      await majProfilSuperuserPlateforme({
        name: nom.trim(),
        jobTitle: fonction.trim(),
        bio: biographie.trim(),
      });
    };

    return (
      <div className="space-y-6">
        <EntetePage
          title="Mon profil superutilisateur"
          subtitle="Photo de profil et identité de votre compte d'administration générale de la plateforme"
          actions={
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <BoutonSecondaire onClick={() => definirRoute('admin-plateforme')}>
                <Shield className="w-3.5 h-3.5" /> Console plateforme
              </BoutonSecondaire>
              <button
                type="button"
                onClick={() => definirModaleDeconnexionOuverte(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg border border-red-200 dark:border-red-900/70 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Se déconnecter
              </button>
            </div>
          }
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Carte
            className="lg:col-span-4"
            title="Photo de profil"
            subtitle="Affichée dans la barre supérieure et l'accès console"
          >
            <div className="flex flex-col items-center text-center">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setSurvolDepot(true);
                }}
                onDragLeave={() => setSurvolDepot(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setSurvolDepot(false);
                  const fichier = e.dataTransfer.files?.[0];
                  if (fichier) void traiterPhotoSuperuser(fichier);
                }}
                className={`relative p-2 rounded-full transition-colors ${
                  survolDepot ? 'ring-2 ring-emerald-500 bg-emerald-50 dark:bg-emerald-950/30' : ''
                }`}
              >
                <AvatarUtilisateur
                  name={superuserConnecte.name}
                  avatarDataUrl={superuserConnecte.avatarDataUrl}
                  size="xl"
                />
                <button
                  type="button"
                  onClick={() => inputFichierRef.current?.click()}
                  disabled={traitementImage}
                  title="Changer la photo de profil"
                  aria-label="Changer la photo de profil"
                  className="absolute bottom-1 right-1 w-8 h-8 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center border-2 border-white dark:border-slate-900 cursor-pointer disabled:opacity-50"
                >
                  <Camera className="w-4 h-4" />
                </button>
              </div>

              <input
                ref={inputFichierRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const fichier = e.target.files?.[0];
                  if (fichier) void traiterPhotoSuperuser(fichier);
                }}
              />

              <h2 className="mt-4 text-base font-bold text-slate-900 dark:text-slate-100">
                {superuserConnecte.name}
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {superuserConnecte.jobTitle || superuserConnecte.role || 'Superutilisateur plateforme'}
              </p>

              <div className="mt-5 w-full flex flex-wrap items-center justify-center gap-2">
                <BoutonPrincipal
                  onClick={() => inputFichierRef.current?.click()}
                  disabled={traitementImage}
                >
                  <Upload className="w-3.5 h-3.5" />
                  {traitementImage
                    ? 'Traitement…'
                    : superuserConnecte.avatarDataUrl
                      ? 'Changer la photo'
                      : 'Ajouter une photo'}
                </BoutonPrincipal>
                {superuserConnecte.avatarDataUrl && (
                  <BoutonSecondaire onClick={() => void supprimerPhotoSuperuser()}>
                    <Trash2 className="w-3.5 h-3.5" /> Supprimer
                  </BoutonSecondaire>
                )}
              </div>

              <p className="mt-3 text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed">
                Glissez une image ici ou importez un fichier JPG, PNG ou WebP. Recadrage carré automatique en 256×256 px
                {superuserConnecte.avatarDataUrl ? ` (${taillePhotoSuKo} Ko enregistrés)` : ''}.
              </p>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 shrink-0" /> Courriel
                </span>
                <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                  {superuserConnecte.email}
                </span>
              </div>
              {superuserConnecte.username && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                    <AtSign className="w-3.5 h-3.5 shrink-0" /> Identifiant
                  </span>
                  <span className="font-mono text-slate-900 dark:text-slate-100 truncate">
                    {superuserConnecte.username}
                  </span>
                </div>
              )}
            </div>
          </Carte>

          <div className="lg:col-span-8 space-y-6">
            <Carte
              title="Informations du compte superutilisateur"
              subtitle="Nom affiché, fonction et présentation"
            >
              <form onSubmit={sauvegarderProfilSuperuser} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Nom complet
                    </label>
                    <input
                      type="text"
                      required
                      value={nom}
                      onChange={(e) => setNom(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                      Fonction / Titre
                    </label>
                    <input
                      type="text"
                      value={fonction}
                      onChange={(e) => setFonction(e.target.value)}
                      placeholder="Ex: Administrateur général plateforme"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Courriel associé
                  </label>
                  <input
                    type="email"
                    disabled
                    value={courriel}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-500 cursor-not-allowed"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Biographie / note interne
                  </label>
                  <textarea
                    rows={3}
                    value={biographie}
                    onChange={(e) => setBiographie(e.target.value)}
                    placeholder="Présentation ou note de supervision..."
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>

                <div className="flex justify-end pt-2">
                  <BoutonPrincipal type="submit">
                    <Check className="w-4 h-4" /> Enregistrer les modifications
                  </BoutonPrincipal>
                </div>
              </form>
            </Carte>

            {blocCarteMotDePasse}
          </div>
        </div>
      </div>
    );
  }

  if (!utilisateur) {
    return (
      <div className="space-y-6">
        <EntetePage
          title="Mon profil"
          subtitle="Aucun compte utilisateur actif trouvé pour cette entreprise."
        />
        <Carte title="Aucun profil sélectionné">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Créez ou activez un compte dans la section Utilisateurs &amp; audit pour gérer votre profil.
          </p>
          <div className="mt-4">
            <BoutonPrincipal onClick={() => definirRoute('utilisateurs')}>
              Aller vers Utilisateurs &amp; audit
            </BoutonPrincipal>
          </div>
        </Carte>
      </div>
    );
  }

  const traiterFichierPhoto = async (fichier: File) => {
    setTraitementImage(true);
    try {
      const dataUrl = await preparerPhotoProfilDataUrl(fichier);
      mettreAJourProfilUtilisateur(utilisateur.id, { avatarDataUrl: dataUrl });
    } catch (err) {
      afficherNotification({
        title: 'Photo non importée',
        description: err instanceof Error ? err.message : 'Erreur lors du traitement de l’image.',
        variant: 'erreur',
      });
    } finally {
      setTraitementImage(false);
      if (inputFichierRef.current) {
        inputFichierRef.current.value = '';
      }
    }
  };

  const supprimerPhoto = () => {
    mettreAJourProfilUtilisateur(utilisateur.id, { avatarDataUrl: undefined });
  };

  const sauvegarderInformations = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nom.trim() || !courriel.trim()) {
      afficherNotification({
        title: 'Champs requis manquants',
        description: 'Le nom complet et le courriel sont obligatoires.',
        variant: 'erreur',
      });
      return;
    }

    let usernameValide: string | undefined;
    if (nomUtilisateur.trim()) {
      const checkUser = validerNomUtilisateur(nomUtilisateur);
      if (!checkUser.ok) {
        afficherNotification({
          title: "Nom d'utilisateur invalide",
          description: checkUser.error,
          variant: 'erreur',
        });
        return;
      }
      const doublonUser = entreprise.users.some(
        (u) =>
          u.id !== utilisateur.id &&
          (u.username || '').trim().toLowerCase() === checkUser.username.toLowerCase()
      );
      if (doublonUser) {
        afficherNotification({
          title: "Nom d'utilisateur déjà pris",
          description: 'Choisissez un autre nom d’utilisateur.',
          variant: 'erreur',
        });
        return;
      }
      usernameValide = checkUser.username;
    }

    let phoneE164Valide: string | undefined;
    if (numeroTelephone.trim()) {
      const normTel = normaliserTelephoneE164(numeroTelephone, paysTelephone);
      if (!normTel.ok) {
        afficherNotification({
          title: 'Numéro de téléphone invalide',
          description: normTel.error,
          variant: 'erreur',
        });
        return;
      }
      const doublonTel = entreprise.users.some(
        (u) => u.id !== utilisateur.id && (u.phoneE164 || '').trim() === normTel.e164
      );
      if (doublonTel) {
        afficherNotification({
          title: 'Numéro déjà utilisé',
          description: 'Ce numéro de téléphone est déjà associé à un autre compte.',
          variant: 'erreur',
        });
        return;
      }
      phoneE164Valide = normTel.e164;
    }

    mettreAJourProfilUtilisateur(utilisateur.id, {
      name: nom.trim(),
      email: courriel.trim(),
      username: usernameValide,
      jobTitle: fonction.trim() || undefined,
      phone: phoneE164Valide,
      phoneE164: phoneE164Valide,
      bio: biographie.trim() || undefined,
      twoFactorEnabled: deuxFacteurs,
    });
  };

  const lancerVerificationTelephoneSms = async () => {
    setErreurVerifTel(null);
    const normTel = normaliserTelephoneE164(numeroTelephone, paysTelephone);
    if (!normTel.ok) {
      setErreurVerifTel(normTel.error);
      return;
    }
    setVerifTelEnCours(true);
    try {
      const res = await demanderVerificationTelephoneProfil({
        phone: normTel.e164,
        countryCode: paysTelephone,
      });
      if (!res.ok || !res.challengeId) {
        setErreurVerifTel(res.error || "Impossible d'envoyer le code SMS.");
        return;
      }
      const maintenant = Date.now();
      const expSec = res.expiresInSeconds || 300;
      const resendSec = res.resendCooldownSeconds || 60;
      setDefiVerifTel({
        challengeId: res.challengeId,
        maskedPhone: res.maskedPhone || normTel.e164,
        phoneE164: res.phoneE164 || normTel.e164,
        expiresAtMs: maintenant + expSec * 1000,
        resendAvailableAtMs: maintenant + resendSec * 1000,
      });
      setCodeOtpProfil('');
    } finally {
      setVerifTelEnCours(false);
    }
  };

  const confirmerCodeSmsProfil = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!defiVerifTel) return;
    setErreurVerifTel(null);
    setVerifTelEnCours(true);
    try {
      const res = await confirmerVerificationTelephoneProfil({
        challengeId: defiVerifTel.challengeId,
        code: codeOtpProfil,
      });
      if (!res.ok) {
        setErreurVerifTel(res.error || 'Code de vérification invalide.');
        return;
      }
      setDefiVerifTel(null);
      setCodeOtpProfil('');
    } finally {
      setVerifTelEnCours(false);
    }
  };

  const abonnement = entreprise.subscription;
  const libelleFormule = abonnement
    ? `${abonnement.planNameSnapshot} (${(FR.statuts as Record<string, string>)[abonnement.status] || abonnement.status})`
    : utilisateur.planTier === 'essai_30j'
      ? 'Formule Pro PME (Essai 30 jours)'
      : utilisateur.planTier === 'pro'
        ? 'Formule Pro PME'
        : utilisateur.planTier === 'gratuit_limite'
          ? 'Gratuit limité'
          : utilisateur.planTier === 'invitation'
            ? 'Accès sur invitation'
            : 'Compte de démonstration';

  const taillePhotoKo = estimerTailleDataUrlKo(utilisateur.avatarDataUrl);

  return (
    <div className="space-y-6">
      <EntetePage
        title="Mon profil"
        subtitle="Photo de profil, coordonnées personnelles et préférences de sécurité du compte connecté"
        actions={
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label htmlFor="select-utilisateur-connecte" className="text-slate-500 dark:text-slate-400">
              Utilisateur connecté :
            </label>
            <select
              id="select-utilisateur-connecte"
              value={utilisateur.id}
              onChange={(e) => changerUtilisateurConnecte(e.target.value)}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-semibold text-slate-900 dark:text-slate-100"
            >
              {entreprise.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} ({u.role})
                </option>
              ))}
            </select>
            <BoutonSecondaire onClick={() => definirRoute('utilisateurs')}>
              <Shield className="w-3.5 h-3.5" /> Rôles &amp; audit
            </BoutonSecondaire>
            <button
              type="button"
              onClick={() => definirModaleDeconnexionOuverte(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs sm:text-sm font-semibold rounded-lg border border-red-200 dark:border-red-900/70 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" /> Se déconnecter
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Colonne gauche : Photo de profil & résumé identité */}
        <Carte
          className="lg:col-span-4"
          title="Photo de profil"
          subtitle="Affichée dans la barre supérieure et le registre d'équipe"
        >
          <div className="flex flex-col items-center text-center">
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setSurvolDepot(true);
              }}
              onDragLeave={() => setSurvolDepot(false)}
              onDrop={(e) => {
                e.preventDefault();
                setSurvolDepot(false);
                const fichier = e.dataTransfer.files?.[0];
                if (fichier) void traiterFichierPhoto(fichier);
              }}
              className={`relative p-2 rounded-full transition-colors ${
                survolDepot ? 'ring-2 ring-emerald-500 bg-emerald-50 dark:bg-emerald-950/30' : ''
              }`}
            >
              <AvatarUtilisateur
                name={utilisateur.name}
                avatarDataUrl={utilisateur.avatarDataUrl}
                size="xl"
              />
              <button
                type="button"
                onClick={() => inputFichierRef.current?.click()}
                disabled={traitementImage}
                title="Changer la photo de profil"
                aria-label="Changer la photo de profil"
                className="absolute bottom-1 right-1 w-8 h-8 rounded-full bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center border-2 border-white dark:border-slate-900 cursor-pointer disabled:opacity-50"
              >
                <Camera className="w-4 h-4" />
              </button>
            </div>

            <input
              ref={inputFichierRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              className="hidden"
              onChange={(e) => {
                const fichier = e.target.files?.[0];
                if (fichier) void traiterFichierPhoto(fichier);
              }}
            />

            <h2 className="mt-4 text-base font-bold text-slate-900 dark:text-slate-100">
              {utilisateur.name}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              {utilisateur.jobTitle || utilisateur.role}
            </p>

            <div className="mt-2 flex flex-wrap items-center justify-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span>{utilisateur.role}</span>
              <span aria-hidden="true">·</span>
              <span>{utilisateur.twoFactorEnabled ? '2FA activée' : '2FA désactivée'}</span>
            </div>

            <div className="mt-5 w-full flex flex-wrap items-center justify-center gap-2">
              <BoutonPrincipal
                onClick={() => inputFichierRef.current?.click()}
                disabled={traitementImage}
              >
                <Upload className="w-3.5 h-3.5" />
                {traitementImage
                  ? 'Traitement…'
                  : utilisateur.avatarDataUrl
                    ? 'Changer la photo'
                    : 'Ajouter une photo'}
              </BoutonPrincipal>
              {utilisateur.avatarDataUrl && (
                <BoutonSecondaire onClick={supprimerPhoto}>
                  <Trash2 className="w-3.5 h-3.5" /> Supprimer
                </BoutonSecondaire>
              )}
            </div>

            <p className="mt-3 text-[11px] text-slate-400 dark:text-slate-500 leading-relaxed">
              Glissez une image ici ou importez un fichier JPG, PNG ou WebP. Recadrage carré automatique en 256×256 px
              {utilisateur.avatarDataUrl ? ` (${taillePhotoKo} Ko enregistrés)` : ''}.
            </p>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 shrink-0" /> Courriel
              </span>
              <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                {utilisateur.email}
              </span>
            </div>
            {utilisateur.username && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <AtSign className="w-3.5 h-3.5 shrink-0" /> Identifiant
                </span>
                <span className="font-mono text-slate-900 dark:text-slate-100 truncate">
                  {utilisateur.username}
                </span>
              </div>
            )}
            {(utilisateur.phoneE164 || utilisateur.phone) && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 shrink-0" /> Téléphone
                </span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  {utilisateur.phoneE164 || utilisateur.phone}
                  {utilisateur.phoneVerified ? (
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" aria-label="Vérifié" />
                  ) : (
                    <AlertCircle className="w-3.5 h-3.5 text-amber-500 shrink-0" aria-label="Non vérifié" />
                  )}
                </span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 shrink-0" /> Dernière session
              </span>
              <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
                {formaterDateFr(utilisateur.lastLoginAt)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Forfait dossier</span>
              <span className="font-medium text-slate-900 dark:text-slate-100 text-right">{libelleFormule}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Abonnement</span>
              <button
                type="button"
                onClick={() => definirRoute('abonnement')}
                className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
              >
                <CreditCard className="w-3.5 h-3.5 shrink-0" /> Gérer l'abonnement
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Connexion</span>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                {utilisateur.authProvider === 'google'
                  ? `Google (${utilisateur.googleEmail || utilisateur.email})`
                  : 'Identifiant local'}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 dark:text-slate-400">Statut du compte</span>
              <BadgeStatut status={utilisateur.isActive ? 'actif' : 'brouillon'} />
            </div>
          </div>
        </Carte>

        {/* Colonne droite : Informations éditables & activité récente */}
        <div className="lg:col-span-8 space-y-6">
          <Carte
            title="Informations personnelles & sécurité"
            subtitle="Les modifications sont enregistrées localement et tracées dans la piste d'audit"
          >
            <form onSubmit={sauvegarderInformations} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="profil-nom" className="block text-xs font-semibold mb-1">
                    Nom complet *
                  </label>
                  <input
                    id="profil-nom"
                    type="text"
                    required
                    value={nom}
                    onChange={(e) => setNom(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label htmlFor="profil-courriel" className="block text-xs font-semibold mb-1">
                    Courriel professionnel *
                  </label>
                  <input
                    id="profil-courriel"
                    type="email"
                    required
                    value={courriel}
                    onChange={(e) => setCourriel(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="profil-username" className="block text-xs font-semibold mb-1">
                    Nom d'utilisateur (connexion sans e-mail)
                  </label>
                  <input
                    id="profil-username"
                    type="text"
                    value={nomUtilisateur}
                    onChange={(e) => setNomUtilisateur(e.target.value)}
                    placeholder="Ex : nadege (3 à 50 car., sans @)"
                    className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label htmlFor="profil-fonction" className="block text-xs font-semibold mb-1">
                    Fonction / Poste
                  </label>
                  <input
                    id="profil-fonction"
                    type="text"
                    value={fonction}
                    onChange={(e) => setFonction(e.target.value)}
                    placeholder="Ex : Directrice financière, Chef comptable"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="profil-bio" className="block text-xs font-semibold mb-1">
                  Signature / Note professionnelle
                </label>
                <textarea
                  id="profil-bio"
                  rows={3}
                  value={biographie}
                  onChange={(e) => setBiographie(e.target.value)}
                  placeholder="Ex : Responsable de la validation des paiements fournisseurs et de la clôture mensuelle."
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="flex items-center gap-2.5 text-xs cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={deuxFacteurs}
                    onChange={(e) => setDeuxFacteurs(e.target.checked)}
                    className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                  />
                  <KeyRound className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    <strong className="text-slate-800 dark:text-slate-200">
                      Authentification à deux facteurs (2FA simulée)
                    </strong>
                    <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                      Renforce la protection simulée lors des validations comptables.
                    </span>
                  </span>
                </label>

                <BoutonPrincipal type="submit">
                  <Check className="w-4 h-4" /> Enregistrer le profil
                </BoutonPrincipal>
              </div>
            </form>
          </Carte>

          <Carte
            title="Numéro de téléphone & vérification par SMS"
            subtitle="Requis pour activer la connexion par numéro de téléphone avec code OTP à usage unique"
          >
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 text-xs">
                <div className="flex items-center gap-2">
                  {utilisateur.phoneVerified ? (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                        Numéro vérifié : <span className="font-mono">{utilisateur.phoneE164}</span>
                      </span>
                    </>
                  ) : (
                    <>
                      <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                      <span className="font-semibold text-slate-700 dark:text-slate-300">
                        {utilisateur.phoneE164 || utilisateur.phone
                          ? `Numéro enregistré (${utilisateur.phoneE164 || utilisateur.phone}) — cliquez sur « Vérifier par SMS » pour activer la connexion par téléphone.`
                          : 'Aucun numéro de téléphone vérifié'}
                      </span>
                    </>
                  )}
                </div>
                {utilisateur.phoneVerifiedAt && utilisateur.phoneVerified && (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Vérifié le {formaterDateFr(utilisateur.phoneVerifiedAt)}
                  </span>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                <div className="flex-1">
                  <ChampTelephoneInternational
                    id="profil-tel"
                    label="Numéro de téléphone mobile"
                    countryCode={paysTelephone}
                    value={numeroTelephone}
                    onChangeCountry={setPaysTelephone}
                    onChangeValue={setNumeroTelephone}
                    hint="Modifier le numéro réinitialise son statut de vérification jusqu'à validation par SMS."
                  />
                </div>
                <div className="sm:pb-5">
                  <BoutonSecondaire
                    type="button"
                    disabled={verifTelEnCours || !numeroTelephone.trim()}
                    onClick={() => void lancerVerificationTelephoneSms()}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    {verifTelEnCours ? 'Envoi…' : 'Vérifier par SMS'}
                  </BoutonSecondaire>
                </div>
              </div>

              {defiVerifTel && (
                <form
                  onSubmit={confirmerCodeSmsProfil}
                  className="p-4 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-3"
                >
                  <div className="text-xs text-slate-700 dark:text-slate-200">
                    Saisissez le code à 6 chiffres envoyé par SMS au{' '}
                    <strong className="font-mono">{defiVerifTel.maskedPhone}</strong>.{' '}
                    <span className="font-mono text-slate-500 dark:text-slate-400">
                      (
                      {Math.max(0, Math.ceil((defiVerifTel.expiresAtMs - maintenantMs) / 1000)) > 0
                        ? `valide ${Math.floor(
                            Math.max(0, Math.ceil((defiVerifTel.expiresAtMs - maintenantMs) / 1000)) / 60
                          )}:${String(
                            Math.max(0, Math.ceil((defiVerifTel.expiresAtMs - maintenantMs) / 1000)) % 60
                          ).padStart(2, '0')}`
                        : 'expiré'}
                      )
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <input
                      id="profil-tel-otp"
                      type="text"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      maxLength={6}
                      required
                      value={codeOtpProfil}
                      onChange={(e) => setCodeOtpProfil(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="000000"
                      className="w-40 px-3 py-2 text-sm font-mono tracking-[0.3em] text-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                    <BoutonPrincipal type="submit" disabled={verifTelEnCours || codeOtpProfil.length !== 6}>
                      <Check className="w-4 h-4" /> Confirmer le code
                    </BoutonPrincipal>
                    <button
                      type="button"
                      disabled={
                        verifTelEnCours ||
                        Math.max(0, Math.ceil((defiVerifTel.resendAvailableAtMs - maintenantMs) / 1000)) > 0
                      }
                      onClick={() => void lancerVerificationTelephoneSms()}
                      className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-50 px-2 py-1 cursor-pointer"
                    >
                      {Math.max(0, Math.ceil((defiVerifTel.resendAvailableAtMs - maintenantMs) / 1000)) > 0
                        ? `Renvoyer (${Math.max(
                            0,
                            Math.ceil((defiVerifTel.resendAvailableAtMs - maintenantMs) / 1000)
                          )}s)`
                        : 'Renvoyer le code'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDefiVerifTel(null);
                        setCodeOtpProfil('');
                        setErreurVerifTel(null);
                      }}
                      className="text-xs text-slate-500 hover:underline px-2 py-1 cursor-pointer"
                    >
                      Annuler
                    </button>
                  </div>
                </form>
              )}

              {erreurVerifTel && (
                <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                  {erreurVerifTel}
                </div>
              )}
            </div>
          </Carte>

          {blocCarteMotDePasse}

          <Carte
            title="Connexion avec Google (simulation locale)"
            subtitle="Associez une adresse Google pour vous reconnecter en un clic depuis l'écran d'accueil"
          >
            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
              <div className="flex-1">
                <label htmlFor="profil-google-email" className="block text-xs font-semibold mb-1">
                  Adresse Google associée
                </label>
                <input
                  id="profil-google-email"
                  type="email"
                  value={googleEmailAssocie}
                  onChange={(e) => setGoogleEmailAssocie(e.target.value)}
                  placeholder="prenom.nom@gmail.com"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <BoutonSecondaire
                  onClick={() => {
                    const emailNet = googleEmailAssocie.trim().toLowerCase();
                    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNet)) {
                      afficherNotification({
                        title: 'Adresse Google invalide',
                        description: 'Saisissez une adresse courriel valide.',
                        variant: 'erreur',
                      });
                      return;
                    }
                    mettreAJourProfilUtilisateur(utilisateur.id, {
                      authProvider: 'google',
                      googleEmail: emailNet,
                    });
                  }}
                >
                  Associer ce compte Google
                </BoutonSecondaire>
                {utilisateur.authProvider === 'google' && (
                  <BoutonSecondaire
                    onClick={() => {
                      mettreAJourProfilUtilisateur(utilisateur.id, {
                        authProvider: 'local',
                        googleEmail: undefined,
                      });
                    }}
                  >
                    Dissocier
                  </BoutonSecondaire>
                )}
              </div>
            </div>
          </Carte>

          <Carte
            title="Activité récente de cet utilisateur"
            subtitle="Indicateurs et dernières opérations tracées dans le dossier actif"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Actions auditées</div>
                <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {activiteUtilisateur.length}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Écritures comptables</div>
                <div className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                  {nbEcrituresCreees}
                </div>
              </div>
              <div>
                <div className="text-xs text-slate-500 dark:text-slate-400">Plafond d'approbation</div>
                <div className="mt-1 text-lg font-bold font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {utilisateur.approvalLimitCents
                    ? formaterMontant(utilisateur.approvalLimitCents, entreprise.settings.primaryCurrency)
                    : 'Illimité'}
                </div>
              </div>
            </div>

            {activiteUtilisateur.length === 0 ? (
              <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                Aucune opération enregistrée récemment pour ce compte utilisateur.
              </div>
            ) : (
              <div className="overflow-x-auto pt-3">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                      <th className="py-2 text-left">Date</th>
                      <th className="py-2 text-left">Action</th>
                      <th className="py-2 text-left">Objet</th>
                      <th className="py-2 text-left">Détail</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {activiteUtilisateur.slice(0, 8).map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                        <td className="py-2 pr-3 font-mono tabular-nums whitespace-nowrap">
                          {formaterDateFr(a.timestamp)} {a.timestamp.slice(11, 16)}
                        </td>
                        <td className="py-2 pr-3">
                          <BadgeStatut status={a.action === 'extourne' ? 'extournée' : 'validée'} />
                        </td>
                        <td className="py-2 pr-3">
                          <span className="text-slate-500 dark:text-slate-400">{a.entityType}</span>{' '}
                          <span aria-hidden="true">·</span>{' '}
                          <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">
                            {a.entityLabel}
                          </span>
                        </td>
                        <td className="py-2 text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                          {a.afterSummary || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Carte>
        </div>
      </div>
    </div>
  );
}
