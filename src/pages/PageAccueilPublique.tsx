// ============================================================================
// PAGE D'ACCUEIL PUBLIQUE — CLAIRLIVRE
// Vitrine institutionnelle et accès sécurisé à l'espace comptable.
// ============================================================================

import React, { useEffect, useMemo, useState } from 'react';
import type { CountryCode } from 'libphonenumber-js';
import {
  ArrowRight,
  Building2,
  Calculator,
  CheckCircle2,
  Info,
  KeyRound,
  Landmark,
  Lock,
  Mail,
  MailPlus,
  MapPin,
  MessageSquare,
  Phone,
  RefreshCw,
  Settings,
  ShieldCheck,
  UserPlus,
} from 'lucide-react';
import heroBureauImg from '../assets/images/hero_clairlivre_bureau_1795441720252.jpg';
import { SelecteurForfaitSouscription } from '../composants/abonnement/SelecteurForfaitSouscription';
import { ChampMotDePasse } from '../composants/interface/ChampMotDePasse';
import { ChampTelephoneInternational } from '../composants/interface/ChampTelephoneInternational';
import {
  AvatarUtilisateur,
  BoutonPrincipal,
  BoutonSecondaire,
  Modale,
  OngletsSegmentes,
} from '../composants/interface/ComposantsCommuns';
import { IndicateurRobustesseMotDePasse } from '../composants/interface/IndicateurRobustesseMotDePasse';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import { clientApi } from '../services/clientApi';
import { obtenirCataloguePlans } from '../services/serviceAbonnement';
import type {
  CodeDevise,
  DevisSouscription,
  FrequenceFacturation,
  ModaliteSouscription,
  ParametresEntreprise,
  TypeRole,
} from '../types/comptabilite';
import {
  demanderIdTokenGoogleGis,
  estGoogleOAuthReelConfigure,
  type IdentiteGoogleClient,
} from '../utilitaires/googleOAuth';
import { normaliserTelephoneE164, validerNomUtilisateur } from '../utilitaires/telephone';
import { evaluerRobustesseMotDePasse } from '../utilitaires/validationMotDePasse';

function IconeGoogle({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={`${className} shrink-0`} aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47a5.54 5.54 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.02c-1.08.72-2.46 1.15-4.05 1.15-3.11 0-5.75-2.1-6.69-4.93H1.3v3.1A11.99 11.99 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.31 14.29A7.18 7.18 0 0 1 4.94 12c0-.79.14-1.56.37-2.29v-3.1H1.3A11.99 11.99 0 0 0 0 12c0 1.93.46 3.76 1.3 5.39l4.01-3.1Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.78c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.69 1.3 6.61l4.01 3.1C6.25 6.88 8.89 4.78 12 4.78Z"
      />
    </svg>
  );
}

const CAPACITES_PHARES = [
  {
    numero: '01',
    titre: 'Ventes, devis et encaissements multi-canaux',
    description:
      'Émettez devis, factures, avoirs et reçus comptoir. Suivez les paiements partiels ou groupés, les acomptes clients et le portail de règlement en ligne simulé.',
    resultat: 'Balance âgée synchronisée automatiquement avec le compte Clients 4110.',
    span: 'lg:col-span-7',
  },
  {
    numero: '02',
    titre: 'Banque et rapprochement au centime',
    description:
      'Importez vos relevés, appliquez des règles automatiques de catégorisation et ventilez vos écritures sur plusieurs comptes et centres de coûts.',
    resultat: 'Écart de rapprochement suivi jusqu’à 0,00 HTG avant clôture.',
    span: 'lg:col-span-5',
  },
  {
    numero: '03',
    titre: 'Paie locale, congés et projets facturables',
    description:
      'Calcul structuré brut → retenues (ONA, OFATMA, IRI indicatifs à valider par votre comptable) → net à payer, bulletins PDF et transformation des heures en factures.',
    resultat: 'Écritures de paie et charges patronales générées sans ressaisie.',
    span: 'lg:col-span-5',
  },
  {
    numero: '04',
    titre: 'Grand livre scellé et réconciliation croisée',
    description:
      'Chaque écriture et événement d’audit est chaîné par empreinte SHA-256. Vérifiez en temps réel l’égalité entre grand livre, balance générale, bilan, stocks et banques.',
    resultat: 'Contrôle d’intégrité et export JSON versionné vérifiable en un clic.',
    span: 'lg:col-span-7',
  },
];

const SECTEURS_SUPPORTES: {
  id: ParametresEntreprise['sector'];
  nom: string;
  detail: string;
}[] = [
  {
    id: 'commerce',
    nom: 'Commerce & distribution',
    detail: 'Valorisation CMUP/FIFO, seuils de réapprovisionnement, multi-entrepôts et kits.',
  },
  {
    id: 'services',
    nom: 'Prestations de services',
    detail: 'Feuilles de temps hebdomadaires, rentabilité par projet et facturation au taux horaire.',
  },
  {
    id: 'ong',
    nom: 'ONG & associations',
    detail: 'Suivi analytique par bailleur, centre de coûts, budgets mensuels et étalement de subventions.',
  },
  {
    id: 'ecole',
    nom: 'Écoles & universités',
    detail: 'Facturation récurrente des scolarités, acomptes et suivi des impayés par classe.',
  },
  {
    id: 'construction',
    nom: 'Construction & BTP',
    detail: 'Bons de commande à réception 3-voies, retenues de garantie et immobilisations.',
  },
  {
    id: 'restaurant',
    nom: 'Restauration & hôtellerie',
    detail: 'Ventes comptoir immédiates, contrôle de caisse quotidien et fiches fournisseurs.',
  },
];

export function PageAccueilPublique() {
  const {
    workspace,
    isAuthenticated,
    obtenirEntrepriseActive,
    obtenirConfigPlateforme,
    changerEntreprise,
    seConnecterEspace,
    connecterParIdentifiants,
    demanderConnexionTelephone,
    verifierOtpTelephone,
    renvoyerOtpTelephone,
    annulerDefiOtpTelephone,
    pendingPhoneChallenge,
    demanderReinitialisationMotDePasse,
    renvoyerCodeReinitialisationMotDePasse,
    confirmerReinitialisationMotDePasse,
    inscrireNouvelEspace,
    accepterInvitation,
    connecterAvecGoogle,
    chargerPlansPublics,
    afficherAccueilPublic,
    definirRoute,
    afficherNotification,
  } = utiliserMagasinApplication();

  const entreprise = obtenirEntrepriseActive();
  const plateforme = obtenirConfigPlateforme();
  const listeEntreprises = Object.values(workspace.companies);
  const plansCatalogue = useMemo(() => obtenirCataloguePlans(workspace.plans), [workspace.plans]);

  const [ongletAcces, setOngletAcces] = useState<'connexion' | 'inscription' | 'invitation'>('connexion');
  const [utilisateurSelectionne, setUtilisateurSelectionne] = useState(
    entreprise.users[0]?.id || ''
  );
  const [erreurHeroImg, setErreurHeroImg] = useState(false);
  const [modaleLegale, setModaleLegale] = useState<'mentions' | 'confidentialite' | 'securite' | null>(null);

  // Onglet 1 : Connexion (mode E-mail / nom d'utilisateur OU Téléphone + OTP SMS)
  const [modeConnexion, setModeConnexion] = useState<'identifiant' | 'telephone'>('identifiant');
  const [loginIdentifiant, setLoginIdentifiant] = useState('');
  const [loginMotDePasse, setLoginMotDePasse] = useState('');
  const [loginCode2FA, setLoginCode2FA] = useState('');
  const [etape2FA, setEtape2FA] = useState<{
    name: string;
    role: TypeRole;
    companyName: string;
  } | null>(null);
  const [loginPaysTelephone, setLoginPaysTelephone] = useState<CountryCode>('HT');
  const [loginNumeroTelephone, setLoginNumeroTelephone] = useState('');
  const [loginTelephoneMotDePasse, setLoginTelephoneMotDePasse] = useState('');
  const [otpCodeSms, setOtpCodeSms] = useState('');
  const [connexionEnCours, setConnexionEnCours] = useState(false);
  const [maintenantMs, setMaintenantMs] = useState(() => Date.now());
  const [erreurConnexion, setErreurConnexion] = useState<string | null>(null);
  const [succesConnexion, setSuccesConnexion] = useState<string | null>(null);

  // Parcours Mot de passe oublié (2 étapes OTP)
  const [motDePasseOublieOuvert, setMotDePasseOublieOuvert] = useState(false);
  const [resetIdentifiant, setResetIdentifiant] = useState('');
  const [resetCanal, setResetCanal] = useState<'auto' | 'email' | 'sms'>('auto');
  const [resetChallenge, setResetChallenge] = useState<{
    challengeId: string;
    channel: 'email' | 'sms';
    expiresAtMs: number;
    resendAvailableAtMs: number;
    message?: string;
  } | null>(null);
  const [resetCode, setResetCode] = useState('');
  const [resetNouveauMdp, setResetNouveauMdp] = useState('');
  const [resetConfirmMdp, setResetConfirmMdp] = useState('');
  const [resetEnCours, setResetEnCours] = useState(false);
  const [resetErreur, setResetErreur] = useState<string | null>(null);

  // Onglet 2 : Créer un compte (Inscription + création d'entreprise)
  const [insNom, setInsNom] = useState('');
  const [insCourriel, setInsCourriel] = useState('');
  const [insUsername, setInsUsername] = useState('');
  const [insPaysTelephone, setInsPaysTelephone] = useState<CountryCode>('HT');
  const [insTelephone, setInsTelephone] = useState('');
  const [insMotDePasse, setInsMotDePasse] = useState('');
  const [insConfirmation, setInsConfirmation] = useState('');
  const [insSociete, setInsSociete] = useState('');
  const [insSecteur, setInsSecteur] = useState<ParametresEntreprise['sector']>('commerce');
  const [insPays, setInsPays] = useState('Haïti');
  const [insVille, setInsVille] = useState('Port-au-Prince');
  const [insDevise, setInsDevise] = useState<CodeDevise>('HTG');
  const [insMoisExercice, setInsMoisExercice] = useState<number>(10);
  const [insNif, setInsNif] = useState('');
  const [insPlanCode, setInsPlanCode] = useState<string>('pro');
  const [insModalite, setInsModalite] = useState<ModaliteSouscription>('essai');
  const [insFrequence, setInsFrequence] = useState<FrequenceFacturation>('mensuel');
  const [insDevis, setInsDevis] = useState<DevisSouscription | null>(null);
  const [inscriptionEnCours, setInscriptionEnCours] = useState(false);
  const [ins2FA, setIns2FA] = useState(false);
  const [erreurInscription, setErreurInscription] = useState<string | null>(null);

  // Onglet 3 : Rejoindre sur invitation
  const [invCodeOuEmail, setInvCodeOuEmail] = useState('');
  const [invNom, setInvNom] = useState('');
  const [invCourriel, setInvCourriel] = useState('');
  const [invUsername, setInvUsername] = useState('');
  const [invPaysTelephone, setInvPaysTelephone] = useState<CountryCode>('HT');
  const [invTelephone, setInvTelephone] = useState('');
  const [invMotDePasse, setInvMotDePasse] = useState('');
  const [inv2FA, setInv2FA] = useState(false);
  const [erreurInvitation, setErreurInvitation] = useState<string | null>(null);

  // Parcours Google OAuth (GIS réel si VITE_GOOGLE_CLIENT_ID configuré, sinon sélecteur d'aperçu local)
  const [modaleGoogleOuverte, setModaleGoogleOuverte] = useState(false);
  const [googleFlowActif, setGoogleFlowActif] = useState<'login' | 'register' | 'invite'>('login');
  const [googleEmail, setGoogleEmail] = useState('');
  const [googleNom, setGoogleNom] = useState('');
  const [googleCodeInvitation, setGoogleCodeInvitation] = useState('');
  const [erreurGoogle, setErreurGoogle] = useState<string | null>(null);
  const [googleEnCours, setGoogleEnCours] = useState(false);
  const [googleOnboarding, setGoogleOnboarding] = useState<{
    email: string;
    name: string;
    googleSub?: string;
    idToken?: string;
  } | null>(null);
  const [googleMismatchInfo, setGoogleMismatchInfo] = useState<{
    invitedEmail: string;
    googleEmail: string;
  } | null>(null);

  const googleReelConfigure = estGoogleOAuthReelConfigure();

  useEffect(() => {
    void chargerPlansPublics();
  }, [chargerPlansPublics]);

  useEffect(() => {
    if (!pendingPhoneChallenge && !resetChallenge) return;
    setMaintenantMs(Date.now());
    const id = window.setInterval(() => setMaintenantMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [pendingPhoneChallenge, resetChallenge]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const hashQuery = window.location.hash.includes('?')
      ? new URLSearchParams(window.location.hash.split('?')[1])
      : null;
    const codeUrl = (
      params.get('invitation') ||
      params.get('code') ||
      hashQuery?.get('invitation') ||
      hashQuery?.get('code') ||
      ''
    ).trim();
    if (codeUrl) {
      setOngletAcces('invitation');
      setInvCodeOuEmail(codeUrl);
    }
  }, []);

  // Formulaire de contact / demande de démo
  const [contactNom, setContactNom] = useState('');
  const [contactCourriel, setContactCourriel] = useState('');
  const [contactSecteur, setContactSecteur] = useState('Commerce & distribution');
  const [contactMessage, setContactMessage] = useState('');
  const [demandeEnvoyee, setDemandeEnvoyee] = useState(false);

  const invitationsEnAttenteDisponibles = useMemo(() => {
    const liste: { code: string; email: string; recipientName: string; companyName: string; role: TypeRole }[] = [];
    for (const comp of listeEntreprises) {
      for (const inv of comp.invitations || []) {
        if (inv.status === 'en_attente') {
          liste.push({
            code: inv.code,
            email: inv.email,
            recipientName: inv.recipientName,
            companyName: comp.settings.name,
            role: inv.role,
          });
        }
      }
    }
    return liste;
  }, [listeEntreprises]);

  const correspondanceInvitation = useMemo(() => {
    const cle = invCodeOuEmail.trim().toLowerCase();
    if (!cle) return null;
    return (
      invitationsEnAttenteDisponibles.find(
        (i) => i.code.toLowerCase() === cle || i.email.toLowerCase() === cle
      ) || null
    );
  }, [invCodeOuEmail, invitationsEnAttenteDisponibles]);

  const [invitationServeurApercu, setInvitationServeurApercu] = useState<{
    code: string;
    email: string;
    recipientName: string;
    companyName: string;
    role: TypeRole;
  } | null>(null);

  useEffect(() => {
    if (ongletAcces !== 'invitation') return;
    const cle = invCodeOuEmail.trim();
    if (cle.length < 4 || correspondanceInvitation) {
      setInvitationServeurApercu(null);
      return;
    }
    let annule = false;
    const timer = window.setTimeout(() => {
      void clientApi.verifierInvitationServeur(cle).then((res) => {
        if (annule) return;
        if (res.ok && res.invitation) {
          setInvitationServeurApercu({
            code: res.invitation.code,
            email: res.invitation.email,
            recipientName: res.invitation.recipientName,
            companyName: res.invitation.companyName,
            role: res.invitation.role,
          });
        } else {
          setInvitationServeurApercu(null);
        }
      });
    }, 300);
    return () => {
      annule = true;
      window.clearTimeout(timer);
    };
  }, [ongletAcces, invCodeOuEmail, correspondanceInvitation]);

  const invitationReconnue = correspondanceInvitation || invitationServeurApercu;

  const superusersActifs = useMemo(
    () => (workspace.platformSuperusers || []).filter((su) => su.isActive),
    [workspace.platformSuperusers]
  );

  const comptesGoogleSuggeres = useMemo(() => {
    const dejaVus = new Set<string>();
    const resultat: {
      email: string;
      name: string;
      subtitle: string;
      avatarDataUrl?: string;
    }[] = [];
    for (const su of superusersActifs) {
      const cle = (su.googleEmail || su.email).trim().toLowerCase();
      if (!dejaVus.has(cle)) {
        dejaVus.add(cle);
        resultat.push({
          email: su.googleEmail || su.email,
          name: su.name,
          subtitle: 'Superutilisateur plateforme · Console générale',
          avatarDataUrl: su.avatarDataUrl,
        });
      }
    }
    for (const comp of listeEntreprises) {
      for (const u of comp.users) {
        const cle = (u.googleEmail || u.email).trim().toLowerCase();
        if (!dejaVus.has(cle) && u.isActive) {
          dejaVus.add(cle);
          resultat.push({
            email: u.googleEmail || u.email,
            name: u.name,
            subtitle: `${u.role} · ${comp.settings.name}`,
            avatarDataUrl: u.avatarDataUrl,
          });
        }
      }
    }
    return resultat;
  }, [listeEntreprises, superusersActifs]);

  const statutGoogleSaisi = useMemo(() => {
    const cle = googleEmail.trim().toLowerCase();
    if (!cle) return null;
    const suMatch = superusersActifs.find(
      (su) =>
        su.email.trim().toLowerCase() === cle ||
        su.googleEmail?.trim().toLowerCase() === cle
    );
    if (suMatch) {
      return {
        type: 'existing' as const,
        label: 'Superutilisateur plateforme reconnu · Console générale',
      };
    }
    for (const comp of listeEntreprises) {
      const userMatch = comp.users.find(
        (u) =>
          u.email.trim().toLowerCase() === cle ||
          u.googleEmail?.trim().toLowerCase() === cle
      );
      if (userMatch) {
        return {
          type: 'existing' as const,
          label: `Compte existant reconnu · ${userMatch.role} sur ${comp.settings.name}`,
        };
      }
    }
    const cleInv = googleCodeInvitation.trim().toLowerCase();
    const invMatch = invitationsEnAttenteDisponibles.find(
      (i) =>
        i.email.trim().toLowerCase() === cle ||
        (cleInv !== '' && i.code.trim().toLowerCase() === cleInv)
    );
    if (invMatch) {
      return {
        type: 'invitation' as const,
        label: `Invitation en attente reconnue · ${invMatch.role} sur ${invMatch.companyName}`,
      };
    }
    return {
      type: 'new' as const,
      label:
        googleFlowActif === 'login'
          ? plateforme.allowPublicSignup
            ? "Nouveau compte Google : vous serez redirigé vers l'onglet Créer un compte pré-rempli."
            : "Inscription publique désactivée : utilisez une adresse déjà autorisée ou invitée."
          : 'Ce compte Google pré-remplira et vérifiera votre identité sur le formulaire.',
    };
  }, [
    googleEmail,
    googleCodeInvitation,
    googleFlowActif,
    listeEntreprises,
    superusersActifs,
    invitationsEnAttenteDisponibles,
    plateforme.allowPublicSignup,
  ]);

  const executerIdentiteGoogle = async (
    flow: 'login' | 'register' | 'invite',
    identite: IdentiteGoogleClient,
    options?: { invitationCode?: string }
  ) => {
    setErreurGoogle(null);

    if (flow === 'register') {
      setGoogleOnboarding({
        email: identite.email,
        name: identite.name,
        googleSub: identite.sub,
        idToken: identite.idToken,
      });
      setInsNom(identite.name);
      setInsCourriel(identite.email);
      setInsMotDePasse('');
      setInsConfirmation('');
      setErreurInscription(null);
      setModaleGoogleOuverte(false);
      afficherNotification({
        title: 'Identité Google vérifiée',
        description: 'Complétez les informations de votre entreprise pour créer votre dossier.',
        variant: 'succes',
      });
      return;
    }

    if (flow === 'login') {
      const res = await connecterAvecGoogle({
        flow: 'login',
        idToken: identite.idToken,
        email: identite.email,
        fullName: identite.name,
        googleSub: identite.sub,
      });
      if (res.status === 'onboarding_required') {
        const emailVerifie = res.email || identite.email;
        const nomVerifie = res.name || identite.name;
        setGoogleOnboarding({
          email: emailVerifie,
          name: nomVerifie,
          googleSub: res.googleSub || identite.sub,
          idToken: res.googleIdToken || identite.idToken,
        });
        setInsNom(nomVerifie);
        setInsCourriel(emailVerifie);
        setInsMotDePasse('');
        setInsConfirmation('');
        setErreurInscription(null);
        setOngletAcces('inscription');
        setModaleGoogleOuverte(false);
        afficherNotification({
          title: 'Compte Google reconnu — finalisez votre dossier',
          description: `Aucun dossier existant pour ${emailVerifie}. Renseignez votre entreprise ci-dessous.`,
          variant: 'info',
        });
        return;
      }
      if (!res.ok) {
        setErreurGoogle(res.error || 'Connexion Google impossible.');
        if (!modaleGoogleOuverte) setErreurConnexion(res.error || 'Connexion Google impossible.');
        return;
      }
      setModaleGoogleOuverte(false);
      return;
    }

    // flow === 'invite'
    let invTelPayload: { phone?: string; countryCode?: string } = {};
    if (invTelephone.trim()) {
      const normTel = normaliserTelephoneE164(invTelephone, invPaysTelephone);
      if (!normTel.ok) {
        setErreurGoogle(normTel.error);
        setErreurInvitation(normTel.error);
        setModaleGoogleOuverte(false);
        return;
      }
      invTelPayload = { phone: normTel.e164, countryCode: normTel.country };
    }
    const res = await connecterAvecGoogle({
      flow: 'invite',
      idToken: identite.idToken,
      email: identite.email,
      fullName: identite.name,
      ...invTelPayload,
      googleSub: identite.sub,
      invitationCode: (options?.invitationCode ?? googleCodeInvitation) || invCodeOuEmail.trim() || undefined,
      twoFactorEnabled: inv2FA,
    });
    if (!res.ok) {
      if (res.code === 'google_email_mismatch') {
        setGoogleMismatchInfo({
          invitedEmail: res.invitedEmail || '',
          googleEmail: res.googleEmail || identite.email,
        });
        setErreurInvitation(res.error || 'Le courriel Google ne correspond pas à cette invitation.');
        setModaleGoogleOuverte(false);
        return;
      }
      setErreurGoogle(res.error || "Impossible d'accepter l'invitation avec Google.");
      if (!modaleGoogleOuverte) {
        setErreurInvitation(res.error || "Impossible d'accepter l'invitation avec Google.");
      }
      return;
    }
    setModaleGoogleOuverte(false);
  };

  const ouvrirModaleGoogle = async (options?: {
    flow?: 'login' | 'register' | 'invite';
    invitationCode?: string;
    defaultEmail?: string;
    defaultName?: string;
  }) => {
    const flow = options?.flow || 'login';
    setGoogleFlowActif(flow);
    setErreurGoogle(null);
    setErreurConnexion(null);
    setErreurInscription(null);
    setErreurInvitation(null);
    setGoogleMismatchInfo(null);
    setGoogleCodeInvitation(options?.invitationCode || '');

    if (googleReelConfigure) {
      setGoogleEnCours(true);
      try {
        const identite = await demanderIdTokenGoogleGis();
        await executerIdentiteGoogle(flow, identite, { invitationCode: options?.invitationCode });
        return;
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (msg === 'CONNEXION_GOOGLE_ANNULEE') {
          return;
        }
        if (msg !== 'FENETRE_GOOGLE_BLOQUEE') {
          const texteErr = msg || "Impossible d'ouvrir l'authentification Google.";
          if (flow === 'login') setErreurConnexion(texteErr);
          if (flow === 'register') setErreurInscription(texteErr);
          if (flow === 'invite') setErreurInvitation(texteErr);
          return;
        }
      } finally {
        setGoogleEnCours(false);
      }
    }

    if (options?.defaultEmail) setGoogleEmail(options.defaultEmail);
    if (options?.defaultName) setGoogleNom(options.defaultName);
    setModaleGoogleOuverte(true);
  };

  const validerConnexionGoogle = async (e?: React.FormEvent, preset?: { email: string; name: string }) => {
    if (e) e.preventDefault();
    setErreurGoogle(null);
    const email = (preset ? preset.email : googleEmail).trim().toLowerCase();
    const name = (preset ? preset.name : googleNom).trim() || email.split('@')[0];
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setErreurGoogle('Veuillez saisir une adresse Google valide.');
      return;
    }
    await executerIdentiteGoogle(googleFlowActif, {
      email,
      name,
      mode: 'preview',
    });
  };

  const allerVersAcces = (onglet?: 'connexion' | 'inscription' | 'invitation') => {
    if (onglet) setOngletAcces(onglet);
    const cible = document.getElementById('acces-espace');
    if (cible) {
      cible.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const gererConnexionSession = () => {
    if (isAuthenticated) {
      afficherAccueilPublic(false);
      return;
    }
    allerVersAcces('connexion');
  };

  const gererSoumissionConnexion = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreurConnexion(null);
    setConnexionEnCours(true);
    try {
      const res = await connecterParIdentifiants({
        identifier: loginIdentifiant,
        password: loginMotDePasse,
        twoFactorCode: etape2FA ? loginCode2FA : undefined,
      });
      if (res.requires2FA && res.userPreview) {
        setEtape2FA(res.userPreview);
        if (res.error) setErreurConnexion(res.error);
        return;
      }
      if (!res.ok) {
        setErreurConnexion(res.error || 'Connexion impossible.');
      }
    } finally {
      setConnexionEnCours(false);
    }
  };

  const gererSoumissionTelephone = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreurConnexion(null);
    const norm = normaliserTelephoneE164(loginNumeroTelephone, loginPaysTelephone);
    if (!norm.ok) {
      setErreurConnexion(norm.error);
      return;
    }
    setConnexionEnCours(true);
    try {
      const res = await demanderConnexionTelephone({
        phone: norm.e164,
        countryCode: loginPaysTelephone,
        password: loginTelephoneMotDePasse,
      });
      if (!res.ok) {
        setErreurConnexion(res.error || 'Numéro de téléphone ou mot de passe incorrect.');
        return;
      }
      setOtpCodeSms('');
    } finally {
      setConnexionEnCours(false);
    }
  };

  const gererValidationOtpSms = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreurConnexion(null);
    setConnexionEnCours(true);
    try {
      const res = await verifierOtpTelephone({ code: otpCodeSms });
      if (!res.ok) {
        setErreurConnexion(res.error || 'Code de vérification invalide.');
      }
    } finally {
      setConnexionEnCours(false);
    }
  };

  const gererRenvoiOtpSms = async () => {
    setErreurConnexion(null);
    setConnexionEnCours(true);
    try {
      const res = await renvoyerOtpTelephone();
      if (!res.ok) {
        setErreurConnexion(res.error || 'Impossible de renvoyer le code SMS.');
      } else {
        setOtpCodeSms('');
      }
    } finally {
      setConnexionEnCours(false);
    }
  };

  const ouvrirMotDePasseOublie = () => {
    setMotDePasseOublieOuvert(true);
    setResetErreur(null);
    setSuccesConnexion(null);
    setResetChallenge(null);
    setResetCode('');
    setResetNouveauMdp('');
    setResetConfirmMdp('');
    if (!resetIdentifiant && loginIdentifiant.trim()) {
      setResetIdentifiant(loginIdentifiant.trim());
    }
  };

  const gererDemandeResetMotDePasse = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetErreur(null);
    if (!resetIdentifiant.trim()) {
      setResetErreur('Saisissez votre adresse courriel, nom d’utilisateur ou numéro.');
      return;
    }
    setResetEnCours(true);
    try {
      const res = await demanderReinitialisationMotDePasse({
        identifier: resetIdentifiant.trim(),
        channel: resetCanal,
        countryCode: loginPaysTelephone,
      });
      if (!res.ok || !res.challengeId) {
        setResetErreur(res.error || 'Impossible d’envoyer le code de réinitialisation.');
        return;
      }
      const maintenant = Date.now();
      const exp = res.expiresInSeconds || 900;
      const resend = res.resendCooldownSeconds || 60;
      setResetChallenge({
        challengeId: res.challengeId,
        channel: res.channel || 'email',
        expiresAtMs: maintenant + exp * 1000,
        resendAvailableAtMs: maintenant + resend * 1000,
        message: res.message,
      });
      setResetCode('');
    } finally {
      setResetEnCours(false);
    }
  };

  const gererRenvoiCodeReset = async () => {
    if (!resetChallenge) return;
    setResetErreur(null);
    setResetEnCours(true);
    try {
      const res = await renvoyerCodeReinitialisationMotDePasse({
        challengeId: resetChallenge.challengeId,
      });
      if (!res.ok || !res.challengeId) {
        setResetErreur(res.error || 'Impossible de renvoyer le code.');
        return;
      }
      const maintenant = Date.now();
      const exp = res.expiresInSeconds || 900;
      const resend = res.resendCooldownSeconds || 60;
      setResetChallenge({
        challengeId: res.challengeId,
        channel: res.channel || resetChallenge.channel,
        expiresAtMs: maintenant + exp * 1000,
        resendAvailableAtMs: maintenant + resend * 1000,
        message: resetChallenge.message,
      });
      setResetCode('');
    } finally {
      setResetEnCours(false);
    }
  };

  const gererConfirmationResetMotDePasse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetChallenge) return;
    setResetErreur(null);
    const evalMdp = evaluerRobustesseMotDePasse(resetNouveauMdp, {
      email: resetIdentifiant.includes('@') ? resetIdentifiant : undefined,
      username: !resetIdentifiant.includes('@') ? resetIdentifiant : undefined,
    });
    if (!evalMdp.valide) {
      setResetErreur(evalMdp.erreurs[0] || 'Choisissez un mot de passe plus robuste.');
      return;
    }
    if (resetNouveauMdp !== resetConfirmMdp) {
      setResetErreur('Les deux mots de passe saisis ne correspondent pas.');
      return;
    }
    setResetEnCours(true);
    try {
      const res = await confirmerReinitialisationMotDePasse({
        challengeId: resetChallenge.challengeId,
        code: resetCode,
        newPassword: resetNouveauMdp,
        confirmPassword: resetConfirmMdp,
      });
      if (!res.ok) {
        setResetErreur(res.error || 'Impossible de réinitialiser le mot de passe.');
        return;
      }
      setMotDePasseOublieOuvert(false);
      setResetChallenge(null);
      setResetCode('');
      setResetNouveauMdp('');
      setResetConfirmMdp('');
      setLoginMotDePasse('');
      setLoginTelephoneMotDePasse('');
      if (resetIdentifiant.trim() && !/^\+?\d[\d\s-]{6,}$/.test(resetIdentifiant.trim())) {
        setModeConnexion('identifiant');
        setLoginIdentifiant(resetIdentifiant.trim());
      }
      setSuccesConnexion(res.message || 'Mot de passe réinitialisé. Connectez-vous avec votre nouveau mot de passe.');
    } finally {
      setResetEnCours(false);
    }
  };

  const gererSoumissionInscription = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreurInscription(null);

    const estGratuit = insPlanCode === 'gratuit_limite';
    const planTierCompat: 'essai_30j' | 'gratuit_limite' | 'pro' = estGratuit
      ? 'gratuit_limite'
      : insModalite === 'essai'
        ? 'essai_30j'
        : 'pro';
    const modaliteEnvoi: ModaliteSouscription = estGratuit ? 'gratuit' : insModalite;
    const frequenceEnvoi: FrequenceFacturation = estGratuit ? 'aucun' : insFrequence;

    if (!estGratuit && modaliteEnvoi === 'achat' && insDevis && !insDevis.pricingConfigured) {
      setErreurInscription(
        "Le tarif payant pour cette fréquence n'est pas encore configuré par l'administrateur. Choisissez l'essai gratuit 30 jours ou le forfait Gratuit limité."
      );
      return;
    }

    let insTelPayload: { phone?: string; countryCode?: string } = {};
    if (insTelephone.trim()) {
      const normTel = normaliserTelephoneE164(insTelephone, insPaysTelephone);
      if (!normTel.ok) {
        setErreurInscription(normTel.error);
        return;
      }
      insTelPayload = { phone: normTel.e164, countryCode: normTel.country };
    }

    const idempotencyKey =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `reg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

    setInscriptionEnCours(true);
    try {
      if (googleOnboarding) {
        const res = await connecterAvecGoogle({
          flow: 'register',
          idToken: googleOnboarding.idToken,
          email: googleOnboarding.email,
          fullName: insNom.trim() || googleOnboarding.name,
          ...insTelPayload,
          googleSub: googleOnboarding.googleSub,
          companyName: insSociete,
          sector: insSecteur,
          country: insPays,
          city: insVille,
          primaryCurrency: insDevise,
          nif: insNif,
          fiscalYearStartMonth: insMoisExercice,
          planTier: planTierCompat,
          planCode: insPlanCode,
          modality: modaliteEnvoi,
          billingCycle: frequenceEnvoi,
          idempotencyKey,
          twoFactorEnabled: ins2FA,
        });
        if (!res.ok) {
          setErreurInscription(res.error || "Impossible de créer l'espace avec Google.");
        }
        return;
      }

      if (insUsername.trim()) {
        const verifUser = validerNomUtilisateur(insUsername);
        if (!verifUser.ok) {
          setErreurInscription(verifUser.error);
          return;
        }
      }

      const evalInsMdp = evaluerRobustesseMotDePasse(insMotDePasse, {
        email: insCourriel,
        username: insUsername,
        fullName: insNom,
      });
      if (!evalInsMdp.valide) {
        setErreurInscription(evalInsMdp.erreurs[0] || 'Choisissez un mot de passe plus robuste (8+ caractères).');
        return;
      }
      if (insMotDePasse !== insConfirmation) {
        setErreurInscription('Les deux mots de passe ne correspondent pas.');
        return;
      }
      const res = await inscrireNouvelEspace({
        fullName: insNom,
        email: insCourriel,
        username: insUsername.trim() || undefined,
        ...insTelPayload,
        password: insMotDePasse,
        companyName: insSociete,
        sector: insSecteur,
        country: insPays,
        city: insVille,
        primaryCurrency: insDevise,
        nif: insNif,
        fiscalYearStartMonth: insMoisExercice,
        planTier: planTierCompat,
        planCode: insPlanCode,
        modality: modaliteEnvoi,
        billingCycle: frequenceEnvoi,
        idempotencyKey,
        twoFactorEnabled: ins2FA,
      });
      if (!res.ok) {
        setErreurInscription(res.error || "Impossible de créer l'espace.");
      }
    } finally {
      setInscriptionEnCours(false);
    }
  };

  const gererSoumissionInvitation = async (e: React.FormEvent) => {
    e.preventDefault();
    setErreurInvitation(null);
    if (invUsername.trim()) {
      const verifUser = validerNomUtilisateur(invUsername);
      if (!verifUser.ok) {
        setErreurInvitation(verifUser.error);
        return;
      }
    }
    let invTelPayload: { phone?: string; countryCode?: string } = {};
    if (invTelephone.trim()) {
      const normTel = normaliserTelephoneE164(invTelephone, invPaysTelephone);
      if (!normTel.ok) {
        setErreurInvitation(normTel.error);
        return;
      }
      invTelPayload = { phone: normTel.e164, countryCode: normTel.country };
    }
    const res = await accepterInvitation({
      codeOrEmail: invCodeOuEmail,
      fullName: invNom,
      email: invCourriel,
      username: invUsername.trim() || undefined,
      ...invTelPayload,
      password: invMotDePasse,
      twoFactorEnabled: inv2FA,
    });
    if (!res.ok) {
      setErreurInvitation(res.error || "Impossible de valider l'invitation.");
    }
  };

  const secondesExpirationOtp = pendingPhoneChallenge
    ? Math.max(0, Math.ceil((pendingPhoneChallenge.expiresAtMs - maintenantMs) / 1000))
    : 0;
  const secondesRenvoiOtp = pendingPhoneChallenge
    ? Math.max(0, Math.ceil((pendingPhoneChallenge.resendAvailableAtMs - maintenantMs) / 1000))
    : 0;
  const secondesExpirationReset = resetChallenge
    ? Math.max(0, Math.ceil((resetChallenge.expiresAtMs - maintenantMs) / 1000))
    : 0;
  const secondesRenvoiReset = resetChallenge
    ? Math.max(0, Math.ceil((resetChallenge.resendAvailableAtMs - maintenantMs) / 1000))
    : 0;
  const formaterMinuteSeconde = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const gererSoumissionContact = (e: React.FormEvent) => {
    e.preventDefault();
    const courrielValide = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactCourriel.trim());
    if (!contactNom.trim() || !courrielValide) {
      afficherNotification({
        title: 'Coordonnées incomplètes',
        description: 'Veuillez indiquer votre nom et une adresse courriel valide.',
        variant: 'erreur',
      });
      return;
    }
    setDemandeEnvoyee(true);
    afficherNotification({
      title: 'Demande enregistrée (simulation locale)',
      description: `Merci ${contactNom.trim()}. Aucune donnée n'est transmise vers un serveur externe.`,
      variant: 'succes',
    });
  };

  return (
    <div
      id="haut"
      className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col"
    >
      {/* Barre supérieure publique : contrat strict à 3 zones sur une seule ligne */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-950/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="#haut"
            className="flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            {plateforme.logoDataUrl && (
              <img
                src={plateforme.logoDataUrl}
                alt={plateforme.platformName}
                referrerPolicy="no-referrer"
                className="h-7 w-auto max-w-[120px] object-contain"
              />
            )}
            <span>{plateforme.platformName}</span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-300">
            <a
              href="#modules"
              className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Capacités
            </a>
            <a
              href="#comptabilite"
              className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Comptabilité
            </a>
            <a
              href="#secteurs"
              className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Secteurs
            </a>
            <a
              href="#acces-espace"
              className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline underline-offset-4 whitespace-nowrap shrink-0"
            >
              Sécurité &amp; accès
            </a>
          </nav>

          <div className="flex items-center shrink-0">
            <BoutonPrincipal onClick={gererConnexionSession}>
              {isAuthenticated ? 'Reprendre ma session' : 'Se connecter'}
              <ArrowRight className="w-4 h-4" />
            </BoutonPrincipal>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {plateforme.maintenanceNotice && plateforme.maintenanceNotice.trim() !== '' && (
          <div className="bg-emerald-50/90 dark:bg-emerald-950/60 border-b border-emerald-200 dark:border-emerald-900">
            <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-2.5 flex items-center gap-2.5 text-xs sm:text-sm text-emerald-900 dark:text-emerald-200">
              <Info className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <p className="leading-snug">{plateforme.maintenanceNotice}</p>
            </div>
          </div>
        )}

        {/* Section Hero */}
        <section className="max-w-[1320px] mx-auto px-4 sm:px-6 pt-12 pb-14 lg:pt-16 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-xs font-semibold tracking-wide text-emerald-700 dark:text-emerald-400">
                Gestion financière &amp; partie double pour PME
              </p>
              <h1
                className="mt-3 font-display font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-[1.08] max-w-2xl"
                style={{ fontSize: 'clamp(2.25rem, 3.8vw, 3.4rem)', textWrap: 'balance' }}
              >
                La comptabilité en partie double pensée pour les PME exigeantes.
              </h1>
              <p className="mt-5 text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-[62ch]">
                Facturation multi-devises HTG et USD, flux bancaires rapprochés, gestion de stocks, paie locale et états
                financiers calculés directement depuis un grand livre unique et vérifiable.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-4">
                <BoutonPrincipal
                  onClick={() => {
                    if (isAuthenticated) {
                      afficherAccueilPublic(false);
                    } else {
                      allerVersAcces('inscription');
                    }
                  }}
                >
                  {isAuthenticated ? "Revenir dans l'application" : 'Créer un compte entreprise'}
                  <ArrowRight className="w-4 h-4" />
                </BoutonPrincipal>
                <button
                  type="button"
                  onClick={() => allerVersAcces('invitation')}
                  className="text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-emerald-700 dark:hover:text-emerald-400 underline underline-offset-4 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Rejoindre sur invitation
                </button>
              </div>

              <div className="mt-6 text-xs text-slate-500 dark:text-slate-400">
                Environnement de démonstration local dans le navigateur · Aucune connexion bancaire réelle ni envoi serveur.
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[280px] sm:min-h-[360px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-100 dark:bg-slate-900">
                {!erreurHeroImg ? (
                  <img
                    src={heroBureauImg}
                    alt="Espace de travail financier ClairLivre présentant des graphiques et journaux comptables"
                    referrerPolicy="no-referrer"
                    onError={() => setErreurHeroImg(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full min-h-[320px] p-8 flex flex-col justify-between bg-gradient-to-br from-slate-100 via-white to-emerald-50 dark:from-slate-900 dark:via-slate-950 dark:to-emerald-950/40">
                    <Calculator className="w-10 h-10 text-emerald-600" />
                    <div>
                      <div className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                        Grand livre unique en partie double
                      </div>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                        Chaque opération génère des écritures équilibrées Débit = Crédit en centimes entiers.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Bandeau de faits chiffrés pleine largeur */}
          <div className="mt-12 pt-8 pb-8 border-y border-slate-200 dark:border-slate-800 grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <div className="font-display text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                17 modules
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Ventes, achats, banque, paie, projets, stocks &amp; immobilisations
              </div>
            </div>
            <div>
              <div className="font-display text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                Débit = Crédit
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Équilibre imposé en centimes entiers sur chaque écriture validée
              </div>
            </div>
            <div>
              <div className="font-display text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                SHA-256
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                Chaînage cryptographique du grand livre, de l'audit et des exports JSON
              </div>
            </div>
            <div>
              <div className="font-display text-xl sm:text-2xl font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                4 devises
              </div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                HTG, USD, EUR et CAD avec calcul des écarts de change réalisés
              </div>
            </div>
          </div>
        </section>

        {/* Section Capacités principales (Bento asymétrique) */}
        <section id="modules" className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
              Des opérations quotidiennes jusqu'aux états financiers.
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-300">
              Chaque écran opérationnel produit directement les écritures comptables correspondantes et alimente en
              temps réel le bilan, le compte de résultat et les tableaux de trésorerie.
            </p>
          </div>

          <div id="comptabilite" className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-5">
            {CAPACITES_PHARES.map((cap) => (
              <article
                key={cap.numero}
                className={`${cap.span} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex flex-col justify-between`}
              >
                <div>
                  <div className="text-xs font-mono font-semibold text-emerald-700 dark:text-emerald-400">
                    {cap.numero}.
                  </div>
                  <h3 className="mt-2 font-display text-lg font-bold text-slate-900 dark:text-slate-100">
                    {cap.titre}
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {cap.description}
                  </p>
                </div>
                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200">
                  {cap.resultat}
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Section Secteurs */}
        <section
          id="secteurs"
          className="border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60"
        >
          <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-14">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="max-w-2xl">
                <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                  Plans comptables adaptés à six secteurs d'activité.
                </h2>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                  Créez plusieurs dossiers d'entreprises isolés avec exercice fiscal configurable (par défaut du 1er
                  octobre au 30 septembre) et taxes paramétrables.
                </p>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Multi-entreprises inclus dans l'espace local
              </div>
            </div>

            <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-6">
              {SECTEURS_SUPPORTES.map((sec) => (
                <div
                  key={sec.nom}
                  className="pt-4 border-t border-slate-200 dark:border-slate-800"
                >
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">{sec.nom}</h3>
                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {sec.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section Accès espace (Connexion / Inscription / Invitation) & Demande de présentation */}
        <section id="acces-espace" className="max-w-[1320px] mx-auto px-4 sm:px-6 py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Console d'accès 3 parcours : Se connecter / Créer un compte / Invitation */}
            <div className="lg:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                  <Lock className="w-3.5 h-3.5" />
                  <span>Compte utilisateur &amp; gestion multi-dossiers</span>
                </div>
                <h2 className="mt-2 font-display text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">
                  Accéder à ClairLivre ou créer votre entreprise
                </h2>
                <p className="mt-1.5 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
                  Connectez-vous avec votre courriel, démarrez un nouvel espace d'entreprise avec plan comptable adapté,
                  ou acceptez une invitation reçue d'un administrateur.
                </p>

                <div className="mt-5">
                  <OngletsSegmentes
                    activeTab={ongletAcces}
                    onChange={(id) => {
                      setOngletAcces(id as 'connexion' | 'inscription' | 'invitation');
                      setErreurConnexion(null);
                      setErreurInscription(null);
                      setErreurInvitation(null);
                    }}
                    tabs={[
                      { id: 'connexion', label: 'Se connecter' },
                      { id: 'inscription', label: 'Créer un compte' },
                      {
                        id: 'invitation',
                        label: 'Rejoindre sur invitation',
                        count: invitationsEnAttenteDisponibles.length || undefined,
                      },
                    ]}
                  />
                </div>

                {/* PARCOURS 1 : SE CONNECTER (EMAIL/USERNAME OU TÉLÉPHONE+OTP) + MOT DE PASSE OUBLIÉ + GOOGLE + ACCÈS DÉMO RAPIDE */}
                {ongletAcces === 'connexion' && (
                  <div className="mt-6 space-y-5">
                    {motDePasseOublieOuvert ? (
                      !resetChallenge ? (
                        <form onSubmit={gererDemandeResetMotDePasse} className="space-y-4">
                          <div className="p-4 sm:p-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/60 space-y-4">
                            <div className="flex items-start gap-3">
                              <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                                <KeyRound className="w-4 h-4" />
                              </div>
                              <div>
                                <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                                  Réinitialiser votre mot de passe
                                </div>
                                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                                  Saisissez votre courriel, nom d'utilisateur ou téléphone vérifié pour recevoir un code à
                                  usage unique.
                                </p>
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                              <div className="sm:col-span-2">
                                <label htmlFor="reset-identifier" className="block text-xs font-semibold mb-1">
                                  Courriel, nom d'utilisateur ou téléphone *
                                </label>
                                <input
                                  id="reset-identifier"
                                  type="text"
                                  required
                                  autoFocus
                                  value={resetIdentifiant}
                                  onChange={(e) => setResetIdentifiant(e.target.value)}
                                  placeholder="nom@entreprise.ht ou nadege"
                                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                              </div>
                              <div>
                                <label htmlFor="reset-canal" className="block text-xs font-semibold mb-1">
                                  Canal d'envoi
                                </label>
                                <select
                                  id="reset-canal"
                                  value={resetCanal}
                                  onChange={(e) => setResetCanal(e.target.value as 'auto' | 'email' | 'sms')}
                                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                                >
                                  <option value="auto">Automatique</option>
                                  <option value="email">Courriel</option>
                                  <option value="sms">SMS (numéro vérifié)</option>
                                </select>
                              </div>
                            </div>

                            {resetErreur && (
                              <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                                {resetErreur}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setMotDePasseOublieOuvert(false);
                                  setResetErreur(null);
                                }}
                                className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                              >
                                Retour à la connexion
                              </button>
                              <BoutonPrincipal type="submit" disabled={resetEnCours}>
                                {resetEnCours ? 'Envoi en cours…' : 'Envoyer le code de réinitialisation'}
                                <ArrowRight className="w-4 h-4" />
                              </BoutonPrincipal>
                            </div>
                          </div>
                        </form>
                      ) : (
                        <form onSubmit={gererConfirmationResetMotDePasse} className="space-y-4">
                          <div className="p-4 sm:p-5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/50 dark:bg-emerald-950/20 space-y-4">
                            <div>
                              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                                Vérifiez le code reçu et définissez un nouveau mot de passe
                              </div>
                              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                                {resetChallenge.message ||
                                  `Un code à 6 chiffres a été envoyé par ${resetChallenge.channel === 'sms' ? 'SMS' : 'courriel'}.`}{' '}
                                <span className="font-mono text-slate-500 dark:text-slate-400">
                                  ({secondesExpirationReset > 0 ? `valide ${formaterMinuteSeconde(secondesExpirationReset)}` : 'expiré'})
                                </span>
                              </p>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                              <div>
                                <label htmlFor="reset-code" className="block text-xs font-semibold mb-1">
                                  Code à 6 chiffres *
                                </label>
                                <input
                                  id="reset-code"
                                  type="text"
                                  inputMode="numeric"
                                  autoComplete="one-time-code"
                                  maxLength={6}
                                  required
                                  autoFocus
                                  value={resetCode}
                                  onChange={(e) => setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                  placeholder="000000"
                                  className="w-full px-3 py-2 text-sm font-mono tracking-[0.3em] text-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                              </div>
                              <div>
                                <label htmlFor="reset-new-password" className="block text-xs font-semibold mb-1">
                                  Nouveau mot de passe (8+ car.) *
                                </label>
                                <ChampMotDePasse
                                  id="reset-new-password"
                                  autoComplete="new-password"
                                  required
                                  minLength={8}
                                  value={resetNouveauMdp}
                                  onChange={(e) => setResetNouveauMdp(e.target.value)}
                                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                              </div>
                              <div>
                                <label htmlFor="reset-confirm-password" className="block text-xs font-semibold mb-1">
                                  Confirmer *
                                </label>
                                <ChampMotDePasse
                                  id="reset-confirm-password"
                                  autoComplete="new-password"
                                  required
                                  minLength={8}
                                  value={resetConfirmMdp}
                                  onChange={(e) => setResetConfirmMdp(e.target.value)}
                                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                />
                              </div>
                            </div>

                            <IndicateurRobustesseMotDePasse
                              password={resetNouveauMdp}
                              confirmation={resetConfirmMdp}
                              email={resetIdentifiant.includes('@') ? resetIdentifiant : undefined}
                              username={!resetIdentifiant.includes('@') ? resetIdentifiant : undefined}
                            />

                            {resetErreur && (
                              <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                                {resetErreur}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2.5">
                              <div className="flex flex-wrap items-center gap-3">
                                <button
                                  type="button"
                                  disabled={resetEnCours || secondesRenvoiReset > 0}
                                  onClick={() => void gererRenvoiCodeReset()}
                                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-50 cursor-pointer"
                                >
                                  <RefreshCw className="w-3.5 h-3.5" />
                                  {secondesRenvoiReset > 0 ? `Renvoyer (${secondesRenvoiReset}s)` : 'Renvoyer le code'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetChallenge(null);
                                    setResetErreur(null);
                                  }}
                                  className="text-xs text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                                >
                                  Modifier l'identifiant
                                </button>
                              </div>
                              <BoutonPrincipal
                                type="submit"
                                disabled={resetEnCours || resetCode.length !== 6 || secondesExpirationReset <= 0}
                              >
                                {resetEnCours ? 'Validation…' : 'Enregistrer le nouveau mot de passe'}
                                <ArrowRight className="w-4 h-4" />
                              </BoutonPrincipal>
                            </div>
                          </div>
                        </form>
                      )
                    ) : pendingPhoneChallenge ? (
                      <form onSubmit={gererValidationOtpSms} className="space-y-4">
                        <div className="p-4 sm:p-5 rounded-xl border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 space-y-4">
                          <div className="flex items-start gap-3">
                            <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                              <MessageSquare className="w-4 h-4" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                                Vérification par code SMS
                              </div>
                              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                                Un code à 6 chiffres vient d’être envoyé au numéro{' '}
                                <strong className="font-mono text-slate-900 dark:text-slate-100">
                                  {pendingPhoneChallenge.maskedPhone}
                                </strong>
                                .
                              </p>
                              <div className="mt-1.5 text-[11px] font-mono text-slate-600 dark:text-slate-400">
                                {secondesExpirationOtp > 0
                                  ? `Expire dans ${formaterMinuteSeconde(secondesExpirationOtp)}`
                                  : 'Code expiré — demandez un nouveau code.'}
                              </div>
                            </div>
                          </div>

                          <div>
                            <label htmlFor="login-sms-otp" className="block text-xs font-semibold mb-1.5">
                              Code de vérification à 6 chiffres *
                            </label>
                            <input
                              id="login-sms-otp"
                              type="text"
                              inputMode="numeric"
                              autoComplete="one-time-code"
                              maxLength={6}
                              required
                              autoFocus
                              value={otpCodeSms}
                              onChange={(e) => setOtpCodeSms(e.target.value.replace(/\D/g, '').slice(0, 6))}
                              placeholder="000000"
                              className="w-full sm:w-56 px-3.5 py-2.5 text-base font-mono tracking-[0.35em] text-center rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                          </div>

                          {erreurConnexion && (
                            <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                              {erreurConnexion}
                            </div>
                          )}

                          <div className="flex flex-wrap items-center gap-2.5">
                            <BoutonPrincipal
                              type="submit"
                              disabled={
                                connexionEnCours ||
                                otpCodeSms.length !== 6 ||
                                secondesExpirationOtp <= 0
                              }
                            >
                              {connexionEnCours ? 'Vérification…' : 'Valider le code'}
                              <ArrowRight className="w-4 h-4" />
                            </BoutonPrincipal>
                            <BoutonSecondaire
                              type="button"
                              disabled={connexionEnCours || secondesRenvoiOtp > 0}
                              onClick={() => void gererRenvoiOtpSms()}
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                              {secondesRenvoiOtp > 0
                                ? `Renvoyer (${secondesRenvoiOtp}s)`
                                : 'Renvoyer le code'}
                            </BoutonSecondaire>
                            <button
                              type="button"
                              onClick={() => {
                                annulerDefiOtpTelephone();
                                setOtpCodeSms('');
                                setErreurConnexion(null);
                              }}
                              className="text-xs font-medium text-slate-600 dark:text-slate-300 hover:underline px-2 py-1.5 cursor-pointer"
                            >
                              Modifier le numéro / Retour
                            </button>
                          </div>
                        </div>
                      </form>
                    ) : (
                      <>
                        <div className="space-y-3">
                          <button
                            type="button"
                            disabled={googleEnCours}
                            onClick={() => void ouvrirModaleGoogle({ flow: 'login' })}
                            className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 transition-colors cursor-pointer disabled:opacity-60"
                          >
                            <IconeGoogle className="w-4 h-4" />
                            <span className="whitespace-nowrap">
                              {googleEnCours ? 'Vérification Google…' : 'Continuer avec Google'}
                            </span>
                          </button>

                          <div className="relative flex items-center py-1">
                            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                            <span className="mx-3 text-[11px] font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap">
                              ou
                            </span>
                            <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                          </div>
                        </div>

                        <div
                          role="tablist"
                          aria-label="Mode de connexion"
                          className="grid grid-cols-2 gap-1.5 p-1 rounded-lg bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                        >
                          <button
                            type="button"
                            role="tab"
                            aria-selected={modeConnexion === 'identifiant'}
                            onClick={() => {
                              setModeConnexion('identifiant');
                              setErreurConnexion(null);
                            }}
                            className={`flex items-center justify-center gap-2 px-3 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                              modeConnexion === 'identifiant'
                                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            <Mail className="w-3.5 h-3.5 shrink-0" />
                            <span>E-mail ou nom d'utilisateur</span>
                          </button>
                          <button
                            type="button"
                            role="tab"
                            aria-selected={modeConnexion === 'telephone'}
                            onClick={() => {
                              setModeConnexion('telephone');
                              setEtape2FA(null);
                              setErreurConnexion(null);
                            }}
                            className={`flex items-center justify-center gap-2 px-3 py-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                              modeConnexion === 'telephone'
                                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                            }`}
                          >
                            <Phone className="w-3.5 h-3.5 shrink-0" />
                            <span>Numéro de téléphone</span>
                          </button>
                        </div>

                        {modeConnexion === 'identifiant' ? (
                          <form onSubmit={gererSoumissionConnexion} className="space-y-4">
                            {!etape2FA ? (
                              <>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                  <div>
                                    <label htmlFor="login-identifier" className="block text-xs font-semibold mb-1">
                                      Adresse e-mail ou nom d'utilisateur *
                                    </label>
                                    <input
                                      id="login-identifier"
                                      type="text"
                                      autoComplete="username"
                                      required
                                      value={loginIdentifiant}
                                      onChange={(e) => setLoginIdentifiant(e.target.value)}
                                      placeholder="nom@entreprise.ht ou nadege"
                                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                  </div>
                                  <div>
                                    <label htmlFor="login-password" className="block text-xs font-semibold mb-1">
                                      Mot de passe *
                                    </label>
                                    <ChampMotDePasse
                                      id="login-password"
                                      autoComplete="current-password"
                                      required
                                      minLength={6}
                                      value={loginMotDePasse}
                                      onChange={(e) => setLoginMotDePasse(e.target.value)}
                                      placeholder="Au moins 6 caractères"
                                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                    />
                                  </div>
                                </div>
                                {succesConnexion && (
                                  <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-200">
                                    {succesConnexion}
                                  </div>
                                )}
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                                  <span>
                                    Saisissez votre adresse courriel ou votre nom d'utilisateur personnel et votre mot de
                                    passe.
                                  </span>
                                  <button
                                    type="button"
                                    onClick={ouvrirMotDePasseOublie}
                                    className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0 cursor-pointer"
                                  >
                                    Mot de passe oublié ?
                                  </button>
                                </div>
                              </>
                            ) : (
                              <div className="p-4 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 space-y-3">
                                <div className="flex items-start gap-2.5 text-xs">
                                  <KeyRound className="w-4 h-4 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                                  <div>
                                    <div className="font-bold text-slate-900 dark:text-slate-100">
                                      Vérification en deux étapes (simulation locale 2FA)
                                    </div>
                                    <div className="text-slate-600 dark:text-slate-300 mt-0.5">
                                      Compte : <strong>{etape2FA.name}</strong> · {etape2FA.role} ·{' '}
                                      {etape2FA.companyName}
                                    </div>
                                  </div>
                                </div>
                                <div>
                                  <label htmlFor="login-2fa" className="block text-xs font-semibold mb-1">
                                    Code à 6 chiffres (simulation locale, ex : 482910) *
                                  </label>
                                  <input
                                    id="login-2fa"
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    required
                                    autoFocus
                                    value={loginCode2FA}
                                    onChange={(e) => setLoginCode2FA(e.target.value.replace(/\D/g, '').slice(0, 6))}
                                    placeholder="000000"
                                    className="w-full sm:w-52 px-3 py-2 text-sm font-mono tracking-widest rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                                  />
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <BoutonPrincipal type="submit" disabled={connexionEnCours}>
                                    Valider le code 2FA <ArrowRight className="w-4 h-4" />
                                  </BoutonPrincipal>
                                  <BoutonSecondaire
                                    onClick={() => {
                                      setEtape2FA(null);
                                      setLoginCode2FA('');
                                      setErreurConnexion(null);
                                    }}
                                  >
                                    Changer de compte
                                  </BoutonSecondaire>
                                </div>
                              </div>
                            )}

                            {erreurConnexion && (
                              <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                                {erreurConnexion}
                              </div>
                            )}

                            {!etape2FA && (
                              <div className="flex flex-wrap items-center justify-between gap-3">
                                <div className="text-xs text-slate-500 dark:text-slate-400">
                                  Pas encore de dossier ?{' '}
                                  <button
                                    type="button"
                                    onClick={() => setOngletAcces('inscription')}
                                    className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                                  >
                                    Créer un compte
                                  </button>
                                </div>
                                <BoutonPrincipal type="submit" disabled={connexionEnCours}>
                                  {connexionEnCours ? 'Connexion…' : 'Se connecter'}
                                  <ArrowRight className="w-4 h-4" />
                                </BoutonPrincipal>
                              </div>
                            )}
                          </form>
                        ) : (
                          <form onSubmit={gererSoumissionTelephone} className="space-y-4">
                            <ChampTelephoneInternational
                              id="login-phone"
                              label="Numéro de téléphone vérifié"
                              countryCode={loginPaysTelephone}
                              value={loginNumeroTelephone}
                              onChangeCountry={setLoginPaysTelephone}
                              onChangeValue={setLoginNumeroTelephone}
                              required
                            />

                            <div>
                              <label htmlFor="login-phone-password" className="block text-xs font-semibold mb-1">
                                Mot de passe *
                              </label>
                              <ChampMotDePasse
                                id="login-phone-password"
                                autoComplete="current-password"
                                required
                                minLength={6}
                                value={loginTelephoneMotDePasse}
                                onChange={(e) => setLoginTelephoneMotDePasse(e.target.value)}
                                placeholder="Votre mot de passe habituel"
                                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                              />
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                              <span>
                                Un code de confirmation à 6 chiffres sera envoyé par SMS après validation de votre mot de
                                passe. Le numéro doit être vérifié dans <strong>Mon profil</strong>.
                              </span>
                              <button
                                type="button"
                                onClick={ouvrirMotDePasseOublie}
                                className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline shrink-0 cursor-pointer"
                              >
                                Mot de passe oublié ?
                              </button>
                            </div>

                            {erreurConnexion && (
                              <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                                {erreurConnexion}
                              </div>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div className="text-xs text-slate-500 dark:text-slate-400">
                                Pas encore de dossier ?{' '}
                                <button
                                  type="button"
                                  onClick={() => setOngletAcces('inscription')}
                                  className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                                >
                                  Créer un compte
                                </button>
                              </div>
                              <BoutonPrincipal type="submit" disabled={connexionEnCours}>
                                {connexionEnCours ? 'Envoi du code…' : 'Continuer'}
                                <ArrowRight className="w-4 h-4" />
                              </BoutonPrincipal>
                            </div>
                          </form>
                        )}
                      </>
                    )}

                    {/* Raccourci bac à sable 1-clic */}
                    <div className="pt-5 border-t border-slate-200 dark:border-slate-800">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
                        <div className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          Accès rapide aux dossiers de démonstration (1 clic)
                        </div>
                        <span className="text-[11px] text-slate-500 dark:text-slate-400">
                          Cliquez sur un profil pour pré-remplir ou ouvrir directement
                        </span>
                      </div>

                      <div className="mb-3">
                        <label
                          htmlFor="accueil-select-entreprise"
                          className="sr-only"
                        >
                          Dossier entreprise
                        </label>
                        <div className="relative">
                          <Building2 className="w-4 h-4 text-emerald-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                          <select
                            id="accueil-select-entreprise"
                            value={entreprise.settings.id}
                            onChange={(e) => {
                              changerEntreprise(e.target.value);
                              const nouvelleComp = workspace.companies[e.target.value];
                              if (nouvelleComp?.users[0]) {
                                setUtilisateurSelectionne(nouvelleComp.users[0].id);
                              }
                            }}
                            className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-medium"
                          >
                            {listeEntreprises.map((comp) => (
                              <option key={comp.settings.id} value={comp.settings.id}>
                                {comp.settings.name} ({comp.settings.city} · {comp.settings.primaryCurrency})
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden max-h-64 overflow-y-auto">
                        {superusersActifs.map((su) => (
                          <div
                            key={su.id}
                            onClick={() => {
                              setModeConnexion('identifiant');
                              setLoginIdentifiant(su.email);
                              setEtape2FA(null);
                              setErreurConnexion(null);
                            }}
                            className="w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer bg-amber-50/70 dark:bg-amber-950/30 hover:bg-amber-100/70 dark:hover:bg-amber-950/50"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              {su.avatarDataUrl ? (
                                <AvatarUtilisateur
                                  name={su.name}
                                  avatarDataUrl={su.avatarDataUrl}
                                  size="sm"
                                />
                              ) : (
                                <div className="w-8 h-8 rounded-full bg-amber-600 text-white flex items-center justify-center shrink-0">
                                  <ShieldCheck className="w-4 h-4" />
                                </div>
                              )}
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                  {su.name}
                                </div>
                                <div className="text-[11px] text-amber-800 dark:text-amber-300 truncate">
                                  Superutilisateur plateforme · {su.email}
                                </div>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                seConnecterEspace(su.id);
                              }}
                              className="px-2.5 py-1 rounded-md border border-amber-300 dark:border-amber-700 bg-white dark:bg-slate-900 hover:border-amber-500 text-[11px] font-semibold text-amber-800 dark:text-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Console plateforme
                            </button>
                          </div>
                        ))}
                        {entreprise.users.map((u) => {
                          const selectionne = (utilisateurSelectionne || entreprise.users[0]?.id) === u.id;
                          return (
                            <div
                              key={u.id}
                              onClick={() => {
                                setUtilisateurSelectionne(u.id);
                                setModeConnexion('identifiant');
                                setLoginIdentifiant(u.email);
                                setEtape2FA(null);
                                setErreurConnexion(null);
                              }}
                              className={`w-full px-3.5 py-2 flex items-center justify-between gap-3 text-left transition-colors cursor-pointer ${
                                selectionne
                                  ? 'bg-emerald-50/80 dark:bg-emerald-950/40'
                                  : 'bg-white dark:bg-slate-950/40 hover:bg-slate-50 dark:hover:bg-slate-800/50'
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0">
                                <AvatarUtilisateur
                                  name={u.name}
                                  avatarDataUrl={u.avatarDataUrl}
                                  size="sm"
                                />
                                <div className="min-w-0">
                                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                                    {u.name}
                                  </div>
                                  <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    {u.role}
                                    {u.username ? ` · @${u.username}` : ''} · {u.email}
                                    {u.twoFactorEnabled ? ' · 2FA' : ''}
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  seConnecterEspace(u.id);
                                }}
                                className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-emerald-500 text-[11px] font-semibold text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                Ouvrir (démo)
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* PARCOURS 2 : CRÉER UN COMPTE (INSCRIPTION + PARAMÉTRAGE ENTREPRISE) */}
                {ongletAcces === 'inscription' && !plateforme.allowPublicSignup && (
                  <div className="mt-6 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-xs text-slate-600 dark:text-slate-300 space-y-2">
                    <div className="font-bold text-slate-900 dark:text-slate-100">
                      Création publique de compte désactivée
                    </div>
                    <p>
                      L'administrateur de {plateforme.platformName} a restreint la création libre d'espaces. Utilisez
                      l'onglet <strong>Rejoindre sur invitation</strong> ou connectez-vous avec vos identifiants.
                    </p>
                  </div>
                )}
                {ongletAcces === 'inscription' && plateforme.allowPublicSignup && (
                  <form onSubmit={gererSoumissionInscription} className="mt-6 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <div className="flex items-center gap-2">
                        <UserPlus className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span>1. Votre identifiant personnel (Propriétaire du dossier)</span>
                      </div>
                      {googleOnboarding && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Vérifié par Google
                        </span>
                      )}
                    </div>

                    {!googleOnboarding ? (
                      <div className="space-y-3">
                        <button
                          type="button"
                          disabled={googleEnCours}
                          onClick={() => void ouvrirModaleGoogle({ flow: 'register' })}
                          className="w-full flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <IconeGoogle className="w-4 h-4" />
                          <span className="whitespace-nowrap">
                            {googleEnCours ? 'Vérification Google…' : 'Continuer avec Google'}
                          </span>
                        </button>
                        <div className="relative flex items-center py-0.5">
                          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                          <span className="mx-3 text-[11px] font-medium text-slate-400 dark:text-slate-500 whitespace-nowrap">
                            ou remplir vos identifiants manuellement
                          </span>
                          <div className="flex-grow border-t border-slate-200 dark:border-slate-800" />
                        </div>
                      </div>
                    ) : (
                      <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2 text-emerald-900 dark:text-emerald-100">
                          <IconeGoogle className="w-4 h-4" />
                          <span>
                            Compte Google vérifié : <strong>{googleOnboarding.email}</strong>
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => void ouvrirModaleGoogle({ flow: 'register' })}
                            className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            Changer de compte
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setGoogleOnboarding(null);
                              setInsNom('');
                              setInsCourriel('');
                            }}
                            className="font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                          >
                            Saisie classique
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="ins-nom" className="block text-xs font-semibold mb-1">
                          Nom et prénom *
                        </label>
                        <input
                          id="ins-nom"
                          type="text"
                          required
                          readOnly={Boolean(googleOnboarding)}
                          value={insNom}
                          onChange={(e) => setInsNom(e.target.value)}
                          placeholder="Ex : Claire-Rose Auguste"
                          className={`w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                            googleOnboarding
                              ? 'bg-slate-100 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 cursor-not-allowed'
                              : 'bg-white dark:bg-slate-950'
                          }`}
                        />
                      </div>
                      <div>
                        <label htmlFor="ins-courriel" className="block text-xs font-semibold mb-1">
                          Adresse courriel *
                        </label>
                        <input
                          id="ins-courriel"
                          type="email"
                          required
                          readOnly={Boolean(googleOnboarding)}
                          value={insCourriel}
                          onChange={(e) => setInsCourriel(e.target.value)}
                          placeholder="claire@monentreprise.ht"
                          className={`w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500 ${
                            googleOnboarding
                              ? 'bg-slate-100 dark:bg-slate-900/70 text-slate-600 dark:text-slate-300 cursor-not-allowed'
                              : 'bg-white dark:bg-slate-950'
                          }`}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <ChampTelephoneInternational
                          id="ins-telephone"
                          label="Numéro de téléphone mobile (optionnel)"
                          countryCode={insPaysTelephone}
                          value={insTelephone}
                          onChangeCountry={setInsPaysTelephone}
                          onChangeValue={setInsTelephone}
                          hint="Recommandé pour activer la connexion par téléphone + code SMS (vérifiable ensuite dans Mon profil)."
                        />
                      </div>
                      {!googleOnboarding && (
                        <>
                          <div className="sm:col-span-2">
                            <label htmlFor="ins-username" className="block text-xs font-semibold mb-1">
                              Nom d'utilisateur (optionnel)
                            </label>
                            <input
                              id="ins-username"
                              type="text"
                              value={insUsername}
                              onChange={(e) => setInsUsername(e.target.value)}
                              placeholder="Ex : claire.auguste (3 à 50 car., sans @)"
                              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                          </div>
                          <div>
                            <label htmlFor="ins-pass" className="block text-xs font-semibold mb-1">
                              Mot de passe (8+ car.) *
                            </label>
                            <ChampMotDePasse
                              id="ins-pass"
                              autoComplete="new-password"
                              required
                              minLength={8}
                              value={insMotDePasse}
                              onChange={(e) => setInsMotDePasse(e.target.value)}
                              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                          </div>
                          <div>
                            <label htmlFor="ins-confirm" className="block text-xs font-semibold mb-1">
                              Confirmer le mot de passe *
                            </label>
                            <ChampMotDePasse
                              id="ins-confirm"
                              autoComplete="new-password"
                              required
                              minLength={8}
                              value={insConfirmation}
                              onChange={(e) => setInsConfirmation(e.target.value)}
                              className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <IndicateurRobustesseMotDePasse
                              password={insMotDePasse}
                              confirmation={insConfirmation}
                              email={insCourriel}
                              username={insUsername}
                              fullName={insNom}
                            />
                          </div>
                        </>
                      )}
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <Building2 className="w-4 h-4 text-emerald-600 shrink-0" />
                      <span>2. Paramétrage initial de l'entreprise &amp; exercice fiscal</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="ins-societe" className="block text-xs font-semibold mb-1">
                          Raison sociale *
                        </label>
                        <input
                          id="ins-societe"
                          type="text"
                          required
                          value={insSociete}
                          onChange={(e) => setInsSociete(e.target.value)}
                          placeholder="Ex : Épicerie Soleil S.A."
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label htmlFor="ins-secteur" className="block text-xs font-semibold mb-1">
                          Secteur (plan comptable)
                        </label>
                        <select
                          id="ins-secteur"
                          value={insSecteur}
                          onChange={(e) => setInsSecteur(e.target.value as ParametresEntreprise['sector'])}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          {SECTEURS_SUPPORTES.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.nom}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="ins-pays" className="block text-xs font-semibold mb-1">
                          Pays / Région
                        </label>
                        <input
                          id="ins-pays"
                          type="text"
                          value={insPays}
                          onChange={(e) => setInsPays(e.target.value)}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label htmlFor="ins-ville" className="block text-xs font-semibold mb-1">
                          Ville
                        </label>
                        <input
                          id="ins-ville"
                          type="text"
                          value={insVille}
                          onChange={(e) => setInsVille(e.target.value)}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        />
                      </div>
                      <div>
                        <label htmlFor="ins-devise" className="block text-xs font-semibold mb-1">
                          Devise principale
                        </label>
                        <select
                          id="ins-devise"
                          value={insDevise}
                          onChange={(e) => setInsDevise(e.target.value as CodeDevise)}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option value="HTG">HTG — Gourde haïtienne</option>
                          <option value="USD">USD — Dollar américain</option>
                          <option value="EUR">EUR — Euro</option>
                          <option value="CAD">CAD — Dollar canadien</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="ins-exercice" className="block text-xs font-semibold mb-1">
                          Exercice fiscal
                        </label>
                        <select
                          id="ins-exercice"
                          value={insMoisExercice}
                          onChange={(e) => setInsMoisExercice(Number(e.target.value))}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                        >
                          <option value={10}>1er octobre – 30 septembre</option>
                          <option value={1}>1er janvier – 31 décembre</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label htmlFor="ins-nif" className="block text-xs font-semibold mb-1">
                        NIF / Identifiant fiscal (optionnel)
                      </label>
                      <input
                        id="ins-nif"
                        type="text"
                        value={insNif}
                        onChange={(e) => setInsNif(e.target.value)}
                        placeholder="000-000-000-0"
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                      />
                    </div>

                    <SelecteurForfaitSouscription
                      mode="inscription"
                      plans={plansCatalogue}
                      selectedPlanCode={insPlanCode}
                      selectedModality={insModalite}
                      selectedCycle={insFrequence}
                      onChangePlan={setInsPlanCode}
                      onChangeModality={setInsModalite}
                      onChangeCycle={setInsFrequence}
                      onQuoteChange={setInsDevis}
                    />

                    <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={ins2FA}
                        onChange={(e) => setIns2FA(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>Activer la vérification à deux facteurs (2FA) à la connexion</span>
                    </label>

                    {erreurInscription && (
                      <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                        {erreurInscription}
                      </div>
                    )}

                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        Dossier isolé avec plan comptable, taxes et bilan d'ouverture initialisés.
                      </span>
                      <BoutonPrincipal
                        type="submit"
                        disabled={
                          inscriptionEnCours ||
                          (insPlanCode !== 'gratuit_limite' &&
                            insModalite === 'achat' &&
                            Boolean(insDevis && !insDevis.pricingConfigured))
                        }
                      >
                        {inscriptionEnCours
                          ? 'Création en cours…'
                          : insPlanCode === 'gratuit_limite'
                            ? 'Créer mon compte gratuit'
                            : insModalite === 'essai'
                              ? "Démarrer l'essai gratuit 30 jours"
                              : 'Créer et passer au paiement'}{' '}
                        <ArrowRight className="w-4 h-4" />
                      </BoutonPrincipal>
                    </div>
                  </form>
                )}

                {/* PARCOURS 3 : REJOINDRE UN DOSSIER SUR INVITATION */}
                {ongletAcces === 'invitation' && (
                  <form onSubmit={gererSoumissionInvitation} className="mt-6 space-y-4">
                    <div className="flex items-start gap-2.5 text-xs text-slate-600 dark:text-slate-300">
                      <MailPlus className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <p>
                        Un dirigeant ou administrateur peut inviter un comptable externe, un caissier ou un collaborateur
                        depuis <strong>Utilisateurs &amp; audit</strong>. Saisissez le code reçu pour créer votre accès.
                      </p>
                    </div>

                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                        <label htmlFor="inv-code" className="text-xs font-semibold">
                          Code d'invitation ou courriel invité *
                        </label>
                        {invitationsEnAttenteDisponibles[0] && (
                          <button
                            type="button"
                            onClick={() => {
                              const demoInv = invitationsEnAttenteDisponibles[0];
                              setInvCodeOuEmail(demoInv.code);
                              if (!invNom) setInvNom(demoInv.recipientName);
                              if (!invCourriel) setInvCourriel(demoInv.email);
                            }}
                            className="text-[11px] font-mono font-semibold text-emerald-700 dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            Essayer l'invitation démo ({invitationsEnAttenteDisponibles[0].code})
                          </button>
                        )}
                      </div>
                      <input
                        id="inv-code"
                        type="text"
                        required
                        value={invCodeOuEmail}
                        onChange={(e) => setInvCodeOuEmail(e.target.value)}
                        placeholder="Ex : INV-CARAIBE-2026 ou s.toussaint@cabinet-ht.com"
                        className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>

                    {invitationReconnue && (
                      <div className="p-3.5 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-xs space-y-1">
                        <div className="font-bold text-emerald-900 dark:text-emerald-100">
                          Invitation reconnue · {invitationReconnue.companyName}
                        </div>
                        <div className="text-emerald-800 dark:text-emerald-200">
                          Rôle attribué : <strong>{invitationReconnue.role}</strong> · Destinataire prévu :{' '}
                          {invitationReconnue.recipientName}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="inv-nom" className="block text-xs font-semibold mb-1">
                          Votre nom complet *
                        </label>
                        <input
                          id="inv-nom"
                          type="text"
                          required
                          value={invNom}
                          onChange={(e) => setInvNom(e.target.value)}
                          placeholder="Ex : Sébastien Toussaint"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label htmlFor="inv-courriel" className="block text-xs font-semibold mb-1">
                          Votre courriel *
                        </label>
                        <input
                          id="inv-courriel"
                          type="email"
                          required
                          value={invCourriel}
                          onChange={(e) => setInvCourriel(e.target.value)}
                          placeholder="s.toussaint@cabinet-ht.com"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="sm:col-span-2">
                        <ChampTelephoneInternational
                          id="inv-telephone"
                          label="Numéro de téléphone mobile (optionnel)"
                          countryCode={invPaysTelephone}
                          value={invTelephone}
                          onChangeCountry={setInvPaysTelephone}
                          onChangeValue={setInvTelephone}
                          hint="Recommandé pour activer la connexion par téléphone + code SMS (vérifiable ensuite dans Mon profil)."
                        />
                      </div>
                      <div>
                        <label htmlFor="inv-username" className="block text-xs font-semibold mb-1">
                          Nom d'utilisateur (optionnel)
                        </label>
                        <input
                          id="inv-username"
                          type="text"
                          value={invUsername}
                          onChange={(e) => setInvUsername(e.target.value)}
                          placeholder="Ex : s.toussaint"
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div>
                        <label htmlFor="inv-pass" className="block text-xs font-semibold mb-1">
                          Mot de passe (8+ car. pour nouveau compte) *
                        </label>
                        <ChampMotDePasse
                          id="inv-pass"
                          autoComplete="new-password"
                          required
                          minLength={6}
                          value={invMotDePasse}
                          onChange={(e) => setInvMotDePasse(e.target.value)}
                          className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <IndicateurRobustesseMotDePasse
                          password={invMotDePasse}
                          email={invCourriel}
                          username={invUsername}
                          fullName={invNom}
                        />
                      </div>
                    </div>

                    <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={inv2FA}
                        onChange={(e) => setInv2FA(e.target.checked)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <span>Activer la double authentification (2FA simulée)</span>
                    </label>

                    {erreurInvitation && (
                      <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300 space-y-2">
                        <div>{erreurInvitation}</div>
                        {googleMismatchInfo && (
                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            <button
                              type="button"
                              onClick={() =>
                                void ouvrirModaleGoogle({
                                  flow: 'invite',
                                  invitationCode: invCodeOuEmail.trim() || invitationsEnAttenteDisponibles[0]?.code,
                                  defaultEmail: googleMismatchInfo.invitedEmail,
                                  defaultName: invitationReconnue?.recipientName || invNom,
                                })
                              }
                              className="font-semibold underline underline-offset-2 cursor-pointer"
                            >
                              Changer de compte Google ({googleMismatchInfo.invitedEmail})
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-[11px] text-slate-500 dark:text-slate-400">
                        L'accès est activé immédiatement avec les droits du rôle invité.
                      </span>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={googleEnCours}
                          onClick={() =>
                            void ouvrirModaleGoogle({
                              flow: 'invite',
                              invitationCode: invCodeOuEmail.trim() || invitationsEnAttenteDisponibles[0]?.code,
                              defaultEmail: invitationReconnue?.email || invCourriel,
                              defaultName: invitationReconnue?.recipientName || invNom,
                            })
                          }
                          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs sm:text-sm font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap cursor-pointer disabled:opacity-60"
                        >
                          <IconeGoogle className="w-4 h-4" />
                          <span>Accepter l'invitation avec Google</span>
                        </button>
                        <BoutonPrincipal type="submit">
                          Accepter et rejoindre <ArrowRight className="w-4 h-4" />
                        </BoutonPrincipal>
                      </div>
                    </div>
                  </form>
                )}
              </div>

              <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  Sessions et données persistées côté serveur via l'API REST sécurisée (authentification par mot de
                  passe ou Google OAuth 2.0).
                </span>
              </div>
            </div>

            {/* Formulaire de contact / présentation */}
            <div className="lg:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-500 dark:text-slate-400">
                  <Landmark className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Accompagnement &amp; paramétrage fiscal</span>
                </div>
                <h2 className="mt-2 font-display text-xl font-bold text-slate-900 dark:text-slate-100">
                  Demander une présentation guidée
                </h2>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  Présentez votre secteur et vos obligations fiscales (TCA, retenues à la source, paie). Formulaire de
                  démonstration local sans envoi externe.
                </p>

                {demandeEnvoyee ? (
                  <div className="mt-6 p-4 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-900 dark:text-emerald-100 space-y-2">
                    <div className="flex items-center gap-2 font-bold">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                      Demande enregistrée pour {contactNom}
                    </div>
                    <p className="text-emerald-800 dark:text-emerald-200">
                      Secteur : {contactSecteur} · Courriel : {contactCourriel}. Vous pouvez ouvrir directement l'espace
                      ci-contre pour tester tous les modules comptables.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setDemandeEnvoyee(false);
                        setContactMessage('');
                      }}
                      className="text-xs font-semibold underline cursor-pointer"
                    >
                      Envoyer une autre demande
                    </button>
                  </div>
                ) : (
                  <form onSubmit={gererSoumissionContact} className="mt-5 space-y-3.5">
                    <div>
                      <label htmlFor="contact-nom" className="block text-xs font-semibold mb-1">
                        Nom et prénom *
                      </label>
                      <input
                        id="contact-nom"
                        type="text"
                        required
                        value={contactNom}
                        onChange={(e) => setContactNom(e.target.value)}
                        placeholder="Ex : Marc-Antoine Delva"
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-courriel" className="block text-xs font-semibold mb-1">
                        Courriel professionnel *
                      </label>
                      <input
                        id="contact-courriel"
                        type="email"
                        required
                        value={contactCourriel}
                        onChange={(e) => setContactCourriel(e.target.value)}
                        placeholder="nom@entreprise.ht"
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div>
                      <label htmlFor="contact-secteur" className="block text-xs font-semibold mb-1">
                        Secteur principal
                      </label>
                      <select
                        id="contact-secteur"
                        value={contactSecteur}
                        onChange={(e) => setContactSecteur(e.target.value)}
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                      >
                        {SECTEURS_SUPPORTES.map((s) => (
                          <option key={s.nom} value={s.nom}>
                            {s.nom}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label htmlFor="contact-message" className="block text-xs font-semibold mb-1">
                        Besoins prioritaires
                      </label>
                      <textarea
                        id="contact-message"
                        rows={2}
                        value={contactMessage}
                        onChange={(e) => setContactMessage(e.target.value)}
                        placeholder="Facturation HTG/USD, paie mensuelle, consolidation…"
                        className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                    <div className="pt-1">
                      <BoutonPrincipal type="submit" className="w-full">
                        Envoyer la demande
                      </BoutonPrincipal>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Pied de page professionnel à 4 colonnes */}
      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="max-w-[1320px] mx-auto px-4 sm:px-6 py-12 lg:py-14">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-8 lg:gap-10">
            {/* Colonne 1 : Identité plateforme & logo */}
            <div className="lg:col-span-4 space-y-3">
              <div className="flex items-center gap-2.5">
                {plateforme.logoDataUrl && (
                  <img
                    src={plateforme.logoDataUrl}
                    alt={plateforme.platformName}
                    referrerPolicy="no-referrer"
                    className="h-8 w-auto max-w-[140px] object-contain"
                  />
                )}
                <span className="font-display font-bold text-base text-slate-900 dark:text-slate-100">
                  {plateforme.platformName}
                </span>
              </div>
              <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                {plateforme.tagline}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-sm">
                {plateforme.description}
              </p>
              <div className="pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                Devise par défaut : {plateforme.defaultCurrency}
                <span aria-hidden="true"> · </span>
                {plateforme.cityCountry}
              </div>
            </div>

            {/* Colonne 2 : Produit & modules */}
            <div className="lg:col-span-3 space-y-3">
              <h3 className="text-xs font-bold tracking-wide text-slate-900 dark:text-slate-100">
                Plateforme &amp; modules
              </h3>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <li>
                  <a href="#modules" className="hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline underline-offset-4">
                    Capacités comptables
                  </a>
                </li>
                <li>
                  <a href="#comptabilite" className="hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline underline-offset-4">
                    Grand livre &amp; partie double
                  </a>
                </li>
                <li>
                  <a href="#secteurs" className="hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline underline-offset-4">
                    Plans comptables par secteur
                  </a>
                </li>
                <li>
                  <a href="#acces-espace" className="hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline underline-offset-4">
                    Espace de démonstration
                  </a>
                </li>
              </ul>
            </div>

            {/* Colonne 3 : Accès & comptes */}
            <div className="lg:col-span-2 space-y-3">
              <h3 className="text-xs font-bold tracking-wide text-slate-900 dark:text-slate-100">
                Accès &amp; comptes
              </h3>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
                <li>
                  <button
                    type="button"
                    onClick={() => allerVersAcces('connexion')}
                    className="hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline underline-offset-4 text-left cursor-pointer"
                  >
                    Se connecter
                  </button>
                </li>
                {plateforme.allowPublicSignup && (
                  <li>
                    <button
                      type="button"
                      onClick={() => allerVersAcces('inscription')}
                      className="hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline underline-offset-4 text-left cursor-pointer"
                    >
                      Créer un compte
                    </button>
                  </li>
                )}
                <li>
                  <button
                    type="button"
                    onClick={() => allerVersAcces('invitation')}
                    className="hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline underline-offset-4 text-left cursor-pointer"
                  >
                    Rejoindre sur invitation
                  </button>
                </li>
                <li>
                  <a
                    href="#contact-nom"
                    className="hover:text-emerald-700 dark:hover:text-emerald-400 hover:underline underline-offset-4"
                  >
                    Demander une présentation
                  </a>
                </li>
              </ul>
            </div>

            {/* Colonne 4 : Coordonnées & paramétrage */}
            <div className="lg:col-span-3 space-y-3">
              <h3 className="text-xs font-bold tracking-wide text-slate-900 dark:text-slate-100">
                Coordonnées &amp; conformité
              </h3>
              <ul className="space-y-2 text-xs text-slate-600 dark:text-slate-400">
                {plateforme.supportEmail && (
                  <li className="flex items-center gap-2">
                    <Mail className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <a
                      href={`mailto:${plateforme.supportEmail}`}
                      className="hover:text-emerald-700 dark:hover:text-emerald-400 truncate"
                    >
                      {plateforme.supportEmail}
                    </a>
                  </li>
                )}
                {plateforme.supportPhone && (
                  <li className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span className="font-mono tabular-nums">{plateforme.supportPhone}</span>
                  </li>
                )}
                {plateforme.cityCountry && (
                  <li className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>{plateforme.cityCountry}</span>
                  </li>
                )}
                {plateforme.legalNotice && (
                  <li className="pt-1 text-[11px] text-slate-500 dark:text-slate-400">
                    {plateforme.legalNotice}
                  </li>
                )}
              </ul>
              {isAuthenticated && (
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      definirRoute('parametres');
                      afficherAccueilPublic(false);
                    }}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 hover:underline underline-offset-4 cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" /> Paramétrer la plateforme
                  </button>
                </div>
              )}
            </div>
          </div>

          <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-500 dark:text-slate-400">
            <div>{plateforme.copyrightText}</div>
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => setModaleLegale('mentions')}
                className="hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Mentions légales
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setModaleLegale('confidentialite')}
                className="hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Confidentialité locale
              </button>
              <span aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => setModaleLegale('securite')}
                className="hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
              >
                Intégrité SHA-256
              </button>
            </div>
          </div>
        </div>
      </footer>

      {/* Modale de sélection de compte Google (aperçu local quand VITE_GOOGLE_CLIENT_ID n'est pas défini) */}
      <Modale
        open={modaleGoogleOuverte}
        onClose={() => setModaleGoogleOuverte(false)}
        title={`Continuer avec Google — ${plateforme.platformName}`}
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-4 text-xs">
          <div className="flex items-center gap-2.5 pb-3 border-b border-slate-200 dark:border-slate-800">
            <IconeGoogle className="w-5 h-5" />
            <div>
              <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">
                {googleFlowActif === 'register'
                  ? 'Pré-remplir votre identité avec Google'
                  : googleFlowActif === 'invite'
                    ? "Accepter l'invitation avec Google"
                    : 'Choisir un compte Google'}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                Mode aperçu local actif (renseignez <code>VITE_GOOGLE_CLIENT_ID</code> pour activer la fenêtre OAuth
                Google officielle).
              </div>
            </div>
          </div>

          {comptesGoogleSuggeres.length > 0 && (
            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Comptes enregistrés disponibles en un clic
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden max-h-48 overflow-y-auto">
                {comptesGoogleSuggeres.map((item) => (
                  <button
                    key={item.email}
                    type="button"
                    onClick={() => void validerConnexionGoogle(undefined, { email: item.email, name: item.name })}
                    className="w-full px-3.5 py-2.5 flex items-center justify-between gap-3 text-left bg-white dark:bg-slate-950/60 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarUtilisateur name={item.name} avatarDataUrl={item.avatarDataUrl} size="sm" />
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {item.name}
                        </div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {item.email} · {item.subtitle}
                        </div>
                      </div>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 shrink-0" />
                  </button>
                ))}
              </div>
            </div>
          )}

          <form onSubmit={(e) => void validerConnexionGoogle(e)} className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="font-semibold text-slate-800 dark:text-slate-200">
              Utiliser un autre compte Google
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="google-email" className="block font-semibold mb-1">
                  Adresse Google *
                </label>
                <input
                  id="google-email"
                  type="email"
                  required
                  value={googleEmail}
                  onChange={(e) => setGoogleEmail(e.target.value)}
                  placeholder="prenom.nom@gmail.com"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div>
                <label htmlFor="google-nom" className="block font-semibold mb-1">
                  Nom complet *
                </label>
                <input
                  id="google-nom"
                  type="text"
                  required
                  value={googleNom}
                  onChange={(e) => setGoogleNom(e.target.value)}
                  placeholder="Ex : Taïna Calixte"
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>

            {statutGoogleSaisi && (
              <div className="p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-[11px] text-slate-600 dark:text-slate-300">
                {statutGoogleSaisi.label}
              </div>
            )}

            {googleCodeInvitation && (
              <div className="text-[11px] font-mono text-emerald-700 dark:text-emerald-400">
                Code d'invitation appliqué : {googleCodeInvitation}
              </div>
            )}

            {erreurGoogle && (
              <div className="p-3 rounded-lg border border-red-200 dark:border-red-900/70 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
                {erreurGoogle}
              </div>
            )}

            <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
              <BoutonSecondaire onClick={() => setModaleGoogleOuverte(false)}>
                Annuler
              </BoutonSecondaire>
              <BoutonPrincipal type="submit">
                <IconeGoogle className="w-4 h-4" />
                Continuer avec ce compte
              </BoutonPrincipal>
            </div>
          </form>
        </div>
      </Modale>

      <Modale
        open={modaleLegale !== null}
        onClose={() => setModaleLegale(null)}
        title={
          modaleLegale === 'mentions'
            ? `Mentions légales — ${plateforme.platformName}`
            : modaleLegale === 'confidentialite'
              ? 'Confidentialité & persistance API'
              : 'Chaînage cryptographique SHA-256'
        }
        maxWidthClass="max-w-lg"
      >
        <div className="space-y-3 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          {modaleLegale === 'mentions' && (
            <>
              <p>
                <strong>{plateforme.platformName}</strong> — {plateforme.tagline}.
              </p>
              <p>
                Siège de démonstration : {plateforme.cityCountry} · Contact : {plateforme.supportEmail}
                {plateforme.supportPhone ? ` · ${plateforme.supportPhone}` : ''}.
              </p>
              <p>{plateforme.legalNotice}</p>
            </>
          )}
          {modaleLegale === 'confidentialite' && (
            <>
              <p>
                Toutes les données saisies (écritures comptables, factures, photos de profil, logos et paramètres)
                transitent exclusivement par l'API REST <code>/api/v1/</code> vers le serveur applicatif et la base de
                données MySQL (aucun stockage <code>localStorage</code> dans le navigateur).
              </p>
              <p>
                Les sessions sont authentifiées côté serveur via cookies <code>HttpOnly</code> ou jetons JWT. Utilisez
                le menu <strong>Utilisateurs &amp; audit → Sauvegarde</strong> pour exporter une archive JSON signée.
              </p>
            </>
          )}
          {modaleLegale === 'securite' && (
            <>
              <p>
                Chaque écriture validée et chaque événement de la piste d'audit sont chaînés par empreinte SHA-256. Toute
                modification manuelle d'une ligne ou d'une sauvegarde exportée est immédiatement détectée.
              </p>
              <p>
                Les mots de passe créés localement sont hachés avec un condensat SHA-256 salé par identifiant avant
                persistance.
              </p>
            </>
          )}
          <div className="pt-2 flex justify-end">
            <BoutonPrincipal onClick={() => setModaleLegale(null)}>Fermer</BoutonPrincipal>
          </div>
        </div>
      </Modale>
    </div>
  );
}
