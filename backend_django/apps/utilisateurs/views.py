"""Vues d'authentification JWT, e-mail/username, téléphone + OTP SMS, Google OAuth et profil."""
from datetime import timedelta
import logging
from django.conf import settings
from django.contrib.auth import login, logout
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from google.auth.transport import requests as google_requests
from google.oauth2 import id_token as google_id_token
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError as DrfValidationError
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from apps.noyau.models import Entreprise, JournalAudit, PeriodeFiscale, PlateformeConfig
from apps.noyau.serializers import AbonnementEntrepriseSerializer, PaiementAbonnementSerializer
from apps.noyau.services_abonnement import (
    assurer_forfaits_par_defaut,
    calculer_devis_souscription,
    creer_abonnement_initial_entreprise,
    resoudre_choix_depuis_legacy,
    synchroniser_expiration_abonnement,
    verifier_absence_falsification_montant,
)
from .fournisseurs_sms import ErreurFournisseurNonConfigure, ErreurFournisseurSMS
from .models import CodeVerificationSMS, InvitationUtilisateur, MembreEntreprise, Utilisateur
from .permissions import PeutGererEquipe
from .serializers import (
    AccepterInvitationSerializer,
    ConnexionSerializer,
    ConnexionTelephoneSerializer,
    DefinirMotDePasseSerializer,
    GoogleAuthSerializer,
    InscriptionEspaceSerializer,
    InvitationSerializer,
    MembreEntrepriseSerializer,
    ProfilTelephoneDemanderOtpSerializer,
    ProfilTelephoneVerifierOtpSerializer,
    RenvoyerOtpTelephoneSerializer,
    UtilisateurSerializer,
    VerifierOtpTelephoneSerializer,
)
from .services_otp import (
    ErreurLimiteDebit,
    creer_et_envoyer_otp,
    enregistrer_evenement_limite,
    valider_code_otp,
    verifier_limite,
)
from .services_telephone import (
    extraire_ip_cliente,
    masquer_telephone,
    normaliser_telephone_e164,
)

logger = logging.getLogger("clairlivre.auth")


def _synchroniser_session_admin(request, utilisateur: Utilisateur) -> None:
    """Ouvre la session cookie Django pour /admin/ lorsque le compte connecté est staff/superuser."""
    if utilisateur.is_active and (utilisateur.is_staff or utilisateur.is_superuser):
        login(request, utilisateur, backend="django.contrib.auth.backends.ModelBackend")


def _generer_reponse_tokens(utilisateur: Utilisateur) -> dict:
    refresh = RefreshToken.for_user(utilisateur)
    appartenances = [
        {
            "entreprise_id": str(m.entreprise_id),
            "entreprise_nom": m.entreprise.name,
            "role": m.role,
            "plan_tier": m.plan_tier,
        }
        for m in utilisateur.appartenances.select_related("entreprise").filter(is_active=True)
    ]
    return {
        "access": str(refresh.access_token),
        "refresh": str(refresh),
        "utilisateur": UtilisateurSerializer(utilisateur).data,
        "entreprises": appartenances,
        "isSuperuser": bool(utilisateur.is_superuser),
        "isStaff": bool(utilisateur.is_staff),
        "attachedCompaniesCount": len(appartenances),
    }


def _enregistrer_audit_utilisateur(
    utilisateur: Utilisateur,
    *,
    action_audit: str,
    entity_type: str,
    after_summary: str,
) -> None:
    membre = (
        utilisateur.appartenances.select_related("entreprise")
        .filter(is_active=True)
        .order_by("-entreprise_id")
        .first()
    )
    entreprise = utilisateur.last_active_company or (membre.entreprise if membre else None)
    if not entreprise:
        return
    role = membre.role if membre else MembreEntreprise.Role.EMPLOYE
    JournalAudit.enregistrer_scelle(
        entreprise=entreprise,
        user_id=str(utilisateur.id),
        user_name=utilisateur.full_name,
        user_role=role,
        action=action_audit,
        entity_type=entity_type,
        entity_id=str(utilisateur.id),
        entity_label=utilisateur.full_name,
        after_summary=after_summary,
    )


class ConnexionJwtView(APIView):
    """Connexion par adresse e-mail ou nom d'utilisateur + mot de passe (sans création automatique)."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        ip = extraire_ip_cliente(request)
        serializer = ConnexionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        identifiant = serializer.validated_data["identifier"].strip()
        password = serializer.validated_data["password"]
        ident_norm = identifiant.lower()

        try:
            verifier_limite("auth_ip", ip, int(getattr(settings, "AUTH_RATE_LIMIT_IP_15M", 20)))
            verifier_limite("auth_ident", ident_norm, int(getattr(settings, "AUTH_RATE_LIMIT_IDENT_15M", 10)))
        except ErreurLimiteDebit as exc:
            return Response(
                {"detail": str(exc), "retry_after_seconds": exc.retry_after_seconds},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        if "@" in identifiant:
            correspondances = list(Utilisateur.objects.filter(email__iexact=identifiant)[:2])
            mode_ident = "e-mail"
        else:
            correspondances = list(Utilisateur.objects.filter(username__iexact=identifiant)[:2])
            mode_ident = "nom d'utilisateur"

        if len(correspondances) > 1:
            logger.warning("Ambiguïté de compte détectée pour l'identifiant (%s).", mode_ident)
            enregistrer_evenement_limite("auth_ip", ip)
            enregistrer_evenement_limite("auth_ident", ident_norm)
            return Response(
                {"detail": "Identifiant ou mot de passe incorrect."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        utilisateur = correspondances[0] if correspondances else None
        if (
            not utilisateur
            or not utilisateur.is_active
            or not utilisateur.has_usable_password()
            or not utilisateur.check_password(password)
        ):
            enregistrer_evenement_limite("auth_ip", ip)
            enregistrer_evenement_limite("auth_ident", ident_norm)
            return Response(
                {"detail": "Identifiant ou mot de passe incorrect."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        utilisateur.last_login = timezone.now()
        utilisateur.save(update_fields=["last_login"])
        _synchroniser_session_admin(request, utilisateur)
        _enregistrer_audit_utilisateur(
            utilisateur,
            action_audit=JournalAudit.Action.CONNEXION,
            entity_type="Session utilisateur",
            after_summary=f"Connexion API par {mode_ident}",
        )
        return Response({"ok": True, **_generer_reponse_tokens(utilisateur)})


class ConnexionTelephoneView(APIView):
    """Étape 1 : vérifie téléphone vérifié + mot de passe puis envoie un code OTP SMS (aucun JWT émis ici)."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        ip = extraire_ip_cliente(request)
        serializer = ConnexionTelephoneSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        phone_brut = serializer.validated_data["phone"]
        region = serializer.validated_data.get("country_code") or getattr(settings, "DEFAULT_PHONE_REGION", "HT")
        password = serializer.validated_data["password"]

        try:
            phone_e164 = normaliser_telephone_e164(phone_brut, region_par_defaut=region)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        try:
            verifier_limite("auth_ip", ip, int(getattr(settings, "AUTH_RATE_LIMIT_IP_15M", 20)))
            verifier_limite("auth_ident", phone_e164, int(getattr(settings, "AUTH_RATE_LIMIT_IDENT_15M", 10)))
        except ErreurLimiteDebit as exc:
            return Response(
                {"detail": str(exc), "retry_after_seconds": exc.retry_after_seconds},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        correspondances = list(Utilisateur.objects.filter(phone_e164=phone_e164)[:2])
        if len(correspondances) > 1:
            logger.warning("Ambiguïté phone_e164 détectée.")
            enregistrer_evenement_limite("auth_ip", ip)
            enregistrer_evenement_limite("auth_ident", phone_e164)
            return Response(
                {"detail": "Numéro de téléphone ou mot de passe incorrect."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        utilisateur = correspondances[0] if correspondances else None
        if (
            not utilisateur
            or not utilisateur.phone_verified
            or not utilisateur.is_active
            or not utilisateur.has_usable_password()
            or not utilisateur.check_password(password)
        ):
            enregistrer_evenement_limite("auth_ip", ip)
            enregistrer_evenement_limite("auth_ident", phone_e164)
            return Response(
                {"detail": "Numéro de téléphone ou mot de passe incorrect."},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        try:
            defi = creer_et_envoyer_otp(
                utilisateur=utilisateur,
                phone_e164=phone_e164,
                purpose=CodeVerificationSMS.Objectif.CONNEXION,
                request_ip=ip,
            )
        except ErreurLimiteDebit as exc:
            return Response(
                {"detail": str(exc), "retry_after_seconds": exc.retry_after_seconds},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        except ErreurFournisseurNonConfigure as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except ErreurFournisseurSMS as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        ttl = int(getattr(settings, "OTP_TTL_SECONDS", 300))
        cooldown = int(getattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 60))
        masque = masquer_telephone(phone_e164)
        return Response(
            {
                "ok": True,
                "requires_phone_otp": True,
                "requiresPhoneOtp": True,
                "challenge_id": str(defi.challenge_id),
                "challengeId": str(defi.challenge_id),
                "masked_phone": masque,
                "maskedPhone": masque,
                "expires_in_seconds": ttl,
                "expiresInSeconds": ttl,
                "resend_cooldown_seconds": cooldown,
                "resendCooldownSeconds": cooldown,
            },
            status=status.HTTP_200_OK,
        )


class VerifierOtpTelephoneView(APIView):
    """Étape 2 : valide le code SMS OTP et ouvre la session JWT uniquement après validation."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        ip = extraire_ip_cliente(request)
        try:
            verifier_limite("auth_ip", ip, int(getattr(settings, "AUTH_RATE_LIMIT_IP_15M", 20)))
        except ErreurLimiteDebit as exc:
            return Response(
                {"detail": str(exc), "retry_after_seconds": exc.retry_after_seconds},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        serializer = VerifierOtpTelephoneSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        challenge_id = serializer.validated_data["challenge_id"]
        code = serializer.validated_data["code"]

        ok, msg_err, defi = valider_code_otp(
            challenge_id=challenge_id,
            code=code,
            purpose=CodeVerificationSMS.Objectif.CONNEXION,
        )
        if not ok or defi is None:
            enregistrer_evenement_limite("auth_ip", ip)
            code_http = (
                status.HTTP_429_TOO_MANY_REQUESTS
                if defi is not None and defi.attempts_count >= defi.max_attempts
                else status.HTTP_400_BAD_REQUEST
            )
            return Response({"detail": msg_err}, status=code_http)

        utilisateur = defi.utilisateur
        if not utilisateur.is_active or not utilisateur.phone_verified or utilisateur.phone_e164 != defi.phone_e164:
            return Response(
                {"detail": "Ce compte n'est plus autorisé à se connecter avec ce numéro."},
                status=status.HTTP_403_FORBIDDEN,
            )

        utilisateur.last_login = timezone.now()
        utilisateur.save(update_fields=["last_login"])
        _synchroniser_session_admin(request, utilisateur)
        _enregistrer_audit_utilisateur(
            utilisateur,
            action_audit=JournalAudit.Action.CONNEXION,
            entity_type="Session utilisateur",
            after_summary=f"Connexion API par téléphone + OTP SMS ({masquer_telephone(defi.phone_e164)})",
        )
        return Response({"ok": True, **_generer_reponse_tokens(utilisateur)}, status=status.HTTP_200_OK)


class RenvoyerOtpTelephoneView(APIView):
    """Renvoie un nouveau code OTP SMS en invalidant le précédent et en respectant le cooldown."""

    permission_classes = [permissions.AllowAny]

    def post(self, request):
        ip = extraire_ip_cliente(request)
        serializer = RenvoyerOtpTelephoneSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        challenge_id = serializer.validated_data["challenge_id"]

        defi_actuel = (
            CodeVerificationSMS.objects.select_related("utilisateur")
            .filter(challenge_id=challenge_id, purpose=CodeVerificationSMS.Objectif.CONNEXION)
            .first()
        )
        if not defi_actuel or defi_actuel.used_at is not None or defi_actuel.invalidated_at is not None:
            return Response(
                {"detail": "Session de vérification expirée ou déjà utilisée. Recommencez la connexion."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        utilisateur = defi_actuel.utilisateur
        if not utilisateur.is_active or not utilisateur.phone_verified or utilisateur.phone_e164 != defi_actuel.phone_e164:
            return Response(
                {"detail": "Compte inactif ou numéro modifié."},
                status=status.HTTP_403_FORBIDDEN,
            )

        maintenant = timezone.now()
        if maintenant < defi_actuel.resend_available_at:
            attente = max(1, int((defi_actuel.resend_available_at - maintenant).total_seconds()))
            return Response(
                {
                    "detail": f"Veuillez patienter {attente} seconde(s) avant de demander un nouveau code.",
                    "retry_after_seconds": attente,
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        try:
            nouveau = creer_et_envoyer_otp(
                utilisateur=utilisateur,
                phone_e164=defi_actuel.phone_e164,
                purpose=CodeVerificationSMS.Objectif.CONNEXION,
                request_ip=ip,
            )
        except ErreurLimiteDebit as exc:
            return Response(
                {"detail": str(exc), "retry_after_seconds": exc.retry_after_seconds},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        except ErreurFournisseurNonConfigure as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except ErreurFournisseurSMS as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        ttl = int(getattr(settings, "OTP_TTL_SECONDS", 300))
        cooldown = int(getattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 60))
        masque = masquer_telephone(nouveau.phone_e164)
        return Response(
            {
                "ok": True,
                "challenge_id": str(nouveau.challenge_id),
                "challengeId": str(nouveau.challenge_id),
                "masked_phone": masque,
                "maskedPhone": masque,
                "expires_in_seconds": ttl,
                "expiresInSeconds": ttl,
                "resend_cooldown_seconds": cooldown,
                "resendCooldownSeconds": cooldown,
            },
            status=status.HTTP_200_OK,
        )


class ProfilTelephoneDemanderOtpView(APIView):
    """Permet à un utilisateur connecté d'enregistrer un numéro E.164 et de demander un SMS de vérification."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        ip = extraire_ip_cliente(request)
        serializer = ProfilTelephoneDemanderOtpSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        phone_brut = serializer.validated_data["phone"]
        region = serializer.validated_data.get("country_code") or getattr(settings, "DEFAULT_PHONE_REGION", "HT")

        try:
            phone_e164 = normaliser_telephone_e164(phone_brut, region_par_defaut=region)
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        utilisateur: Utilisateur = request.user
        if Utilisateur.objects.filter(phone_e164=phone_e164).exclude(id=utilisateur.id).exists():
            return Response(
                {"detail": "Ce numéro de téléphone est déjà associé à un autre compte."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        utilisateur.phone = phone_e164
        utilisateur.phone_e164 = phone_e164
        utilisateur.phone_verified = False
        utilisateur.phone_verified_at = None
        utilisateur.save(update_fields=["phone", "phone_e164", "phone_verified", "phone_verified_at"])

        try:
            defi = creer_et_envoyer_otp(
                utilisateur=utilisateur,
                phone_e164=phone_e164,
                purpose=CodeVerificationSMS.Objectif.VERIFICATION_PROFIL,
                request_ip=ip,
            )
        except ErreurLimiteDebit as exc:
            return Response(
                {"detail": str(exc), "retry_after_seconds": exc.retry_after_seconds},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        except ErreurFournisseurNonConfigure as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except ErreurFournisseurSMS as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        ttl = int(getattr(settings, "OTP_TTL_SECONDS", 300))
        cooldown = int(getattr(settings, "OTP_RESEND_COOLDOWN_SECONDS", 60))
        masque = masquer_telephone(phone_e164)
        return Response(
            {
                "ok": True,
                "challenge_id": str(defi.challenge_id),
                "challengeId": str(defi.challenge_id),
                "masked_phone": masque,
                "maskedPhone": masque,
                "expires_in_seconds": ttl,
                "expiresInSeconds": ttl,
                "resend_cooldown_seconds": cooldown,
                "resendCooldownSeconds": cooldown,
                "utilisateur": UtilisateurSerializer(utilisateur).data,
            },
            status=status.HTTP_200_OK,
        )


class ProfilTelephoneVerifierOtpView(APIView):
    """Confirme le code SMS saisi dans le profil et marque le numéro comme vérifié."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = ProfilTelephoneVerifierOtpSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        challenge_id = serializer.validated_data["challenge_id"]
        code = serializer.validated_data["code"]

        defi_cible = CodeVerificationSMS.objects.filter(
            challenge_id=challenge_id,
            utilisateur=request.user,
            purpose=CodeVerificationSMS.Objectif.VERIFICATION_PROFIL,
        ).first()
        if not defi_cible:
            return Response(
                {"detail": "Demande de vérification introuvable pour ce compte."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        ok, msg_err, defi = valider_code_otp(
            challenge_id=challenge_id,
            code=code,
            purpose=CodeVerificationSMS.Objectif.VERIFICATION_PROFIL,
        )
        if not ok or defi is None:
            code_http = (
                status.HTTP_429_TOO_MANY_REQUESTS
                if defi is not None and defi.attempts_count >= defi.max_attempts
                else status.HTTP_400_BAD_REQUEST
            )
            return Response({"detail": msg_err}, status=code_http)

        utilisateur: Utilisateur = request.user
        utilisateur.phone = defi.phone_e164
        utilisateur.phone_e164 = defi.phone_e164
        utilisateur.phone_verified = True
        utilisateur.phone_verified_at = timezone.now()
        utilisateur.save(update_fields=["phone", "phone_e164", "phone_verified", "phone_verified_at"])
        _enregistrer_audit_utilisateur(
            utilisateur,
            action_audit=JournalAudit.Action.MODIFICATION,
            entity_type="Profil utilisateur",
            after_summary=f"Numéro de téléphone vérifié par SMS ({masquer_telephone(defi.phone_e164)})",
        )
        return Response({"ok": True, "utilisateur": UtilisateurSerializer(utilisateur).data})


class DeconnexionJwtView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        refresh_token = request.data.get("refresh") if isinstance(request.data, dict) else None
        if refresh_token:
            try:
                token = RefreshToken(refresh_token)
                token.blacklist()
            except Exception:
                pass
        logout(request)
        return Response({"ok": True, "detail": "Session fermée."})


class InscriptionEspaceView(APIView):
    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def post(self, request):
        cfg, _ = PlateformeConfig.objects.get_or_create(id=1)
        if not cfg.allow_public_signup:
            return Response(
                {"detail": "L'inscription publique est désactivée par l'administrateur de la plateforme."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = InscriptionEspaceSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        email = data["email"].strip().lower()
        username = (data.get("username") or "").strip()
        phone_brut = (data.get("phone") or "").strip()
        region = (
            data.get("countryCode")
            or data.get("country_code")
            or getattr(settings, "DEFAULT_PHONE_REGION", "HT")
        ).strip().upper()

        if Utilisateur.objects.filter(email__iexact=email).exists():
            return Response(
                {"detail": "Un compte utilise déjà cette adresse courriel."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if username and Utilisateur.objects.filter(username__iexact=username).exists():
            return Response(
                {"detail": "Ce nom d'utilisateur est déjà pris."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        phone_e164 = None
        if phone_brut:
            try:
                phone_e164 = normaliser_telephone_e164(phone_brut, region_par_defaut=region)
            except ValueError as exc:
                return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
            if Utilisateur.objects.filter(phone_e164=phone_e164).exists():
                return Response(
                    {"detail": "Ce numéro de téléphone est déjà associé à un autre compte."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        plans = assurer_forfaits_par_defaut()
        plan_code, modality, billing_cycle = resoudre_choix_depuis_legacy(
            plan_code=data.get("plan_code") or data.get("planCode"),
            plan_tier=data.get("plan_tier"),
            modality=data.get("modality"),
            billing_cycle=data.get("billing_cycle") or data.get("billingCycle"),
        )
        plan_choisi = next((p for p in plans if p.code.lower() == plan_code.lower() and p.is_active), None)
        if not plan_choisi:
            return Response(
                {"detail": "Le forfait sélectionné est introuvable ou inactif."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            devis = calculer_devis_souscription(
                plan=plan_choisi,
                modality=modality,
                billing_cycle=billing_cycle,
            )
            verifier_absence_falsification_montant(request.data, devis["immediateAmountCents"])
            if devis["modality"] == "achat" and not devis["pricingConfigured"]:
                raise ValueError(
                    "Le tarif commercial de l'achat immédiat n'est pas encore configuré par l'administrateur. "
                    "Choisissez l'essai gratuit de 30 jours ou configurez un tarif."
                )
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        plan_tier_legacy = (
            MembreEntreprise.Formule.GRATUIT_LIMITE
            if plan_choisi.is_free
            else (
                MembreEntreprise.Formule.ESSAI_30J
                if devis["modality"] == "essai"
                else MembreEntreprise.Formule.PRO
            )
        )

        entreprise = Entreprise.objects.create(
            name=data["company_name"].strip(),
            sector=data["sector"],
            country=data["country"].strip(),
            city=data["city"].strip(),
            primary_currency=data["primary_currency"],
            nif=data.get("nif", ""),
            fiscal_year_start_month=data["fiscal_year_start_month"],
            email=email,
        )
        utilisateur = Utilisateur.objects.create_user(
            email=email,
            username=username or email,
            password=data["password"],
            full_name=data["full_name"].strip(),
            phone=phone_e164 or "",
            phone_e164=phone_e164,
            phone_verified=False,
            two_factor_enabled=data["two_factor_enabled"],
            last_active_company=entreprise,
        )
        MembreEntreprise.objects.create(
            utilisateur=utilisateur,
            entreprise=entreprise,
            role=MembreEntreprise.Role.PROPRIETAIRE,
            plan_tier=plan_tier_legacy,
        )
        idem_key = (
            data.get("idempotency_key")
            or data.get("idempotencyKey")
            or request.headers.get("X-Idempotency-Key")
            or ""
        ).strip() or None
        abonnement, paiement, devis_final = creer_abonnement_initial_entreprise(
            entreprise=entreprise,
            plan=plan_choisi,
            modality=devis["modality"],
            billing_cycle=devis["billingCycle"],
            actor_user_id=str(utilisateur.id),
            actor_name=utilisateur.full_name,
            customer_email=email,
            idempotency_key=idem_key,
        )
        mois = data["fiscal_year_start_month"]
        PeriodeFiscale.objects.create(
            entreprise=entreprise,
            name="Exercice 2026-2027" if mois == 10 else "Exercice 2026",
            start_date="2026-10-01" if mois == 10 else "2026-01-01",
            end_date="2027-09-30" if mois == 10 else "2026-12-31",
        )
        JournalAudit.enregistrer_scelle(
            entreprise=entreprise,
            user_id=str(utilisateur.id),
            user_name=utilisateur.full_name,
            user_role=MembreEntreprise.Role.PROPRIETAIRE,
            action=JournalAudit.Action.CREATION,
            entity_type="Espace entreprise",
            entity_id=str(entreprise.id),
            entity_label=entreprise.name,
            after_summary=f"Création initiale ({plan_choisi.name} — {devis_final['modality']}/{devis_final['billingCycle']})",
        )
        return Response(
            {
                **_generer_reponse_tokens(utilisateur),
                "subscription": AbonnementEntrepriseSerializer(abonnement).data,
                "quote": devis_final,
                "payment": PaiementAbonnementSerializer(paiement).data if paiement else None,
            },
            status=status.HTTP_201_CREATED,
        )


class AccepterInvitationView(APIView):
    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def post(self, request):
        serializer = AccepterInvitationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        cle = data["code_or_email"].strip()
        email = data["email"].strip().lower()
        username = (data.get("username") or "").strip()

        inv = (
            InvitationUtilisateur.objects.select_related("entreprise")
            .filter(status=InvitationUtilisateur.Statut.EN_ATTENTE)
            .filter(Q(code__iexact=cle) | Q(email__iexact=cle))
            .first()
        )
        if not inv or inv.est_expiree():
            return Response(
                {"detail": "Invitation introuvable, expirée ou déjà utilisée."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if Utilisateur.objects.filter(email__iexact=email).exists():
            return Response(
                {"detail": "Un compte existe déjà avec ce courriel. Connectez-vous d'abord."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if username and Utilisateur.objects.filter(username__iexact=username).exists():
            return Response(
                {"detail": "Ce nom d'utilisateur est déjà pris."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        phone_brut = (data.get("phone") or "").strip()
        region = (
            data.get("countryCode")
            or data.get("country_code")
            or getattr(settings, "DEFAULT_PHONE_REGION", "HT")
        ).strip().upper()
        phone_e164 = None
        if phone_brut:
            try:
                phone_e164 = normaliser_telephone_e164(phone_brut, region_par_defaut=region)
            except ValueError as exc:
                return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
            if Utilisateur.objects.filter(phone_e164=phone_e164).exists():
                return Response(
                    {"detail": "Ce numéro de téléphone est déjà associé à un autre compte."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        utilisateur = Utilisateur.objects.create_user(
            email=email,
            username=username or email,
            password=data["password"],
            full_name=data["full_name"].strip(),
            phone=phone_e164 or "",
            phone_e164=phone_e164,
            phone_verified=False,
            two_factor_enabled=data["two_factor_enabled"],
            last_active_company=inv.entreprise,
        )
        MembreEntreprise.objects.create(
            utilisateur=utilisateur,
            entreprise=inv.entreprise,
            role=inv.role,
            plan_tier=MembreEntreprise.Formule.INVITATION,
        )
        inv.status = InvitationUtilisateur.Statut.ACCEPTEE
        inv.accepted_at = timezone.now()
        inv.save(update_fields=["status", "accepted_at"])
        JournalAudit.enregistrer_scelle(
            entreprise=inv.entreprise,
            user_id=str(utilisateur.id),
            user_name=utilisateur.full_name,
            user_role=inv.role,
            action=JournalAudit.Action.CREATION,
            entity_type="Accès sur invitation",
            entity_id=str(utilisateur.id),
            entity_label=utilisateur.full_name,
            after_summary=f"Invitation {inv.code} acceptée",
        )
        return Response(_generer_reponse_tokens(utilisateur), status=status.HTTP_201_CREATED)


class ConnexionGoogleView(APIView):
    """Vérifie le jeton Google OAuth côté serveur puis gère les 3 parcours multi-dossiers."""

    permission_classes = [permissions.AllowAny]

    @transaction.atomic
    def post(self, request):
        client_id = getattr(settings, "GOOGLE_CLIENT_ID", "") or getattr(settings, "GOOGLE_OAUTH_CLIENT_ID", "")
        if not client_id:
            return Response(
                {"detail": "GOOGLE_CLIENT_ID non configuré sur le serveur."},
                status=status.HTTP_503_SERVICE_UNAVAILABLE,
            )

        serializer = GoogleAuthSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data
        token_brut = data["id_token"]
        flow = data.get("flow", "login")

        try:
            infos = google_id_token.verify_oauth2_token(
                token_brut,
                google_requests.Request(),
                client_id,
            )
        except Exception:
            return Response({"detail": "Jeton Google invalide ou expiré."}, status=status.HTTP_401_UNAUTHORIZED)

        if infos.get("aud") != client_id:
            return Response({"detail": "Audience du jeton Google invalide."}, status=status.HTTP_401_UNAUTHORIZED)

        if infos.get("email_verified") is not True:
            return Response({"detail": "Adresse Google non vérifiée."}, status=status.HTTP_401_UNAUTHORIZED)

        google_sub = str(infos.get("sub") or "").strip()
        email = str(infos.get("email") or "").strip().lower()
        if not google_sub or not email:
            return Response({"detail": "Identité Google incomplète (sub ou email manquant)."}, status=status.HTTP_401_UNAUTHORIZED)

        nom = str(infos.get("name") or email.split("@")[0]).strip()

        def _trouver_utilisateur():
            par_sub = Utilisateur.objects.filter(google_sub=google_sub).first()
            if par_sub:
                return par_sub
            return Utilisateur.objects.filter(Q(email=email) | Q(google_email=email)).first()

        if flow == "login":
            utilisateur = _trouver_utilisateur()
            if not utilisateur:
                return Response(
                    {
                        "ok": True,
                        "status": "onboarding_required",
                        "email": email,
                        "name": nom,
                        "google_sub": google_sub,
                    },
                    status=status.HTTP_200_OK,
                )

            if not utilisateur.is_active:
                return Response({"detail": "Compte désactivé."}, status=status.HTTP_403_FORBIDDEN)

            utilisateur.auth_provider = Utilisateur.FournisseurAuth.GOOGLE
            utilisateur.google_sub = google_sub
            utilisateur.google_email = email
            utilisateur.last_login = timezone.now()
            utilisateur.save(update_fields=["auth_provider", "google_sub", "google_email", "last_login"])
            _synchroniser_session_admin(request, utilisateur)
            return Response(
                {
                    "ok": True,
                    "status": "authenticated",
                    "mode": "existing",
                    **_generer_reponse_tokens(utilisateur),
                }
            )

        if flow == "register":
            cfg, _ = PlateformeConfig.objects.get_or_create(id=1)
            if not cfg.allow_public_signup:
                return Response(
                    {"detail": "L'inscription publique est désactivée. Demandez une invitation."},
                    status=status.HTTP_403_FORBIDDEN,
                )

            if _trouver_utilisateur():
                return Response(
                    {
                        "detail": "Un compte ClairLivre existe déjà avec ce compte Google. Utilisez l'onglet Se connecter.",
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

            nom_societe = (data.get("company_name") or "").strip()
            if not nom_societe:
                return Response(
                    {"detail": "La raison sociale de votre entreprise est obligatoire."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            phone_brut = (data.get("phone") or "").strip()
            region = (
                data.get("countryCode")
                or data.get("country_code")
                or getattr(settings, "DEFAULT_PHONE_REGION", "HT")
            ).strip().upper()
            phone_e164 = None
            if phone_brut:
                try:
                    phone_e164 = normaliser_telephone_e164(phone_brut, region_par_defaut=region)
                except ValueError as exc:
                    return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
                if Utilisateur.objects.filter(phone_e164=phone_e164).exists():
                    return Response(
                        {"detail": "Ce numéro de téléphone est déjà associé à un autre compte."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            plans = assurer_forfaits_par_defaut()
            plan_code, modality, billing_cycle = resoudre_choix_depuis_legacy(
                plan_code=data.get("plan_code") or data.get("planCode"),
                plan_tier=data.get("plan_tier"),
                modality=data.get("modality"),
                billing_cycle=data.get("billing_cycle") or data.get("billingCycle"),
            )
            plan_choisi = next((p for p in plans if p.code.lower() == plan_code.lower() and p.is_active), None)
            if not plan_choisi:
                return Response(
                    {"detail": "Le forfait sélectionné est introuvable ou inactif."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            try:
                devis = calculer_devis_souscription(
                    plan=plan_choisi,
                    modality=modality,
                    billing_cycle=billing_cycle,
                )
                verifier_absence_falsification_montant(request.data, devis["immediateAmountCents"])
                if devis["modality"] == "achat" and not devis["pricingConfigured"]:
                    raise ValueError(
                        "Le tarif commercial de l'achat immédiat n'est pas encore configuré par l'administrateur."
                    )
            except ValueError as exc:
                return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

            plan_tier_legacy = (
                MembreEntreprise.Formule.GRATUIT_LIMITE
                if plan_choisi.is_free
                else (
                    MembreEntreprise.Formule.ESSAI_30J
                    if devis["modality"] == "essai"
                    else MembreEntreprise.Formule.PRO
                )
            )

            mois = data.get("fiscal_year_start_month") or 10
            entreprise = Entreprise.objects.create(
                name=nom_societe,
                sector=data.get("sector", Entreprise.Secteur.COMMERCE),
                country=(data.get("country") or "Haïti").strip(),
                city=(data.get("city") or "Port-au-Prince").strip(),
                primary_currency=data.get("primary_currency") or cfg.default_currency,
                nif=(data.get("nif") or "").strip(),
                fiscal_year_start_month=mois,
                email=email,
            )
            utilisateur = Utilisateur.objects.create_user(
                email=email,
                password=None,
                full_name=nom,
                phone=phone_e164 or "",
                phone_e164=phone_e164,
                phone_verified=False,
                two_factor_enabled=bool(data.get("two_factor_enabled", False)),
                auth_provider=Utilisateur.FournisseurAuth.GOOGLE,
                google_sub=google_sub,
                google_email=email,
                last_active_company=entreprise,
            )
            MembreEntreprise.objects.create(
                utilisateur=utilisateur,
                entreprise=entreprise,
                role=MembreEntreprise.Role.PROPRIETAIRE,
                plan_tier=plan_tier_legacy,
            )
            idem_key = (
                data.get("idempotency_key")
                or data.get("idempotencyKey")
                or request.headers.get("X-Idempotency-Key")
                or ""
            ).strip() or None
            abonnement, paiement, devis_final = creer_abonnement_initial_entreprise(
                entreprise=entreprise,
                plan=plan_choisi,
                modality=devis["modality"],
                billing_cycle=devis["billingCycle"],
                actor_user_id=str(utilisateur.id),
                actor_name=utilisateur.full_name,
                customer_email=email,
                idempotency_key=idem_key,
            )
            PeriodeFiscale.objects.create(
                entreprise=entreprise,
                name="Exercice 2026-2027" if mois == 10 else "Exercice 2026",
                start_date="2026-10-01" if mois == 10 else "2026-01-01",
                end_date="2027-09-30" if mois == 10 else "2026-12-31",
            )
            JournalAudit.enregistrer_scelle(
                entreprise=entreprise,
                user_id=str(utilisateur.id),
                user_name=utilisateur.full_name,
                user_role=MembreEntreprise.Role.PROPRIETAIRE,
                action=JournalAudit.Action.CREATION,
                entity_type="Espace entreprise",
                entity_id=str(entreprise.id),
                entity_label=entreprise.name,
                after_summary=f"Création Google OAuth ({plan_choisi.name} — {devis_final['modality']}/{devis_final['billingCycle']})",
            )
            return Response(
                {
                    "ok": True,
                    "status": "authenticated",
                    "mode": "created",
                    **_generer_reponse_tokens(utilisateur),
                    "subscription": AbonnementEntrepriseSerializer(abonnement).data,
                    "quote": devis_final,
                    "payment": PaiementAbonnementSerializer(paiement).data if paiement else None,
                },
                status=status.HTTP_201_CREATED,
            )

        code_inv = (data.get("invitation_code") or "").strip()
        if code_inv:
            inv = (
                InvitationUtilisateur.objects.select_related("entreprise")
                .filter(status=InvitationUtilisateur.Statut.EN_ATTENTE)
                .filter(Q(code__iexact=code_inv) | Q(email__iexact=code_inv))
                .first()
            )
        else:
            inv = (
                InvitationUtilisateur.objects.select_related("entreprise")
                .filter(status=InvitationUtilisateur.Statut.EN_ATTENTE, email__iexact=email)
                .first()
            )

        if not inv or inv.est_expiree():
            return Response(
                {"detail": "Invitation introuvable, expirée ou déjà utilisée."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        email_invite = inv.email.strip().lower()
        if email_invite != email:
            return Response(
                {
                    "detail": f"Cette invitation a été envoyée à {inv.email}, mais vous êtes connecté avec {email}.",
                    "code": "google_email_mismatch",
                    "invited_email": inv.email,
                    "google_email": email,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        utilisateur = _trouver_utilisateur()
        if utilisateur:
            if not utilisateur.is_active:
                return Response({"detail": "Compte désactivé."}, status=status.HTTP_403_FORBIDDEN)
            utilisateur.auth_provider = Utilisateur.FournisseurAuth.GOOGLE
            utilisateur.google_sub = google_sub
            utilisateur.google_email = email
            utilisateur.last_active_company = inv.entreprise
            utilisateur.last_login = timezone.now()
            utilisateur.save(
                update_fields=["auth_provider", "google_sub", "google_email", "last_active_company", "last_login"]
            )
            MembreEntreprise.objects.get_or_create(
                utilisateur=utilisateur,
                entreprise=inv.entreprise,
                defaults={"role": inv.role, "plan_tier": MembreEntreprise.Formule.INVITATION},
            )
            statut_http = status.HTTP_200_OK
        else:
            phone_brut = (data.get("phone") or "").strip()
            region = (
                data.get("countryCode")
                or data.get("country_code")
                or getattr(settings, "DEFAULT_PHONE_REGION", "HT")
            ).strip().upper()
            phone_e164 = None
            if phone_brut:
                try:
                    phone_e164 = normaliser_telephone_e164(phone_brut, region_par_defaut=region)
                except ValueError as exc:
                    return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
                if Utilisateur.objects.filter(phone_e164=phone_e164).exists():
                    return Response(
                        {"detail": "Ce numéro de téléphone est déjà associé à un autre compte."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
            utilisateur = Utilisateur.objects.create_user(
                email=email,
                password=None,
                full_name=nom,
                phone=phone_e164 or "",
                phone_e164=phone_e164,
                phone_verified=False,
                two_factor_enabled=bool(data.get("two_factor_enabled", False)),
                auth_provider=Utilisateur.FournisseurAuth.GOOGLE,
                google_sub=google_sub,
                google_email=email,
                last_active_company=inv.entreprise,
            )
            MembreEntreprise.objects.create(
                utilisateur=utilisateur,
                entreprise=inv.entreprise,
                role=inv.role,
                plan_tier=MembreEntreprise.Formule.INVITATION,
            )
            statut_http = status.HTTP_201_CREATED

        inv.status = InvitationUtilisateur.Statut.ACCEPTEE
        inv.accepted_at = timezone.now()
        inv.save(update_fields=["status", "accepted_at"])
        JournalAudit.enregistrer_scelle(
            entreprise=inv.entreprise,
            user_id=str(utilisateur.id),
            user_name=utilisateur.full_name,
            user_role=inv.role,
            action=JournalAudit.Action.CREATION,
            entity_type="Accès Google sur invitation",
            entity_id=str(utilisateur.id),
            entity_label=utilisateur.full_name,
            after_summary=f"Invitation {inv.code} acceptée via Google ({email})",
        )
        _synchroniser_session_admin(request, utilisateur)
        _synchroniser_session_admin(request, utilisateur)
        return Response(
            {
                "ok": True,
                "status": "authenticated",
                "mode": "invitation",
                **_generer_reponse_tokens(utilisateur),
            },
            status=statut_http,
        )


class DefinirMotDePasseView(APIView):
    """Permet à un utilisateur Google sans mot de passe local d'en définir un (sans ancien mot de passe),
    ou à un utilisateur existant de modifier son mot de passe après vérification de l'actuel."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        serializer = DefinirMotDePasseSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        current_password = serializer.validated_data.get("current_password") or ""
        new_password = serializer.validated_data["new_password"]

        utilisateur: Utilisateur = request.user
        if utilisateur.has_usable_password():
            if not current_password or not utilisateur.check_password(current_password):
                return Response(
                    {"detail": "Le mot de passe actuel est incorrect."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        try:
            validate_password(new_password, user=utilisateur)
        except DjangoValidationError as exc:
            return Response({"detail": " ".join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)

        utilisateur.set_password(new_password)
        utilisateur.save(update_fields=["password"])
        return Response({"ok": True, "has_usable_password": True})


class ProfilUtilisateurView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(UtilisateurSerializer(request.user).data)

    def patch(self, request):
        serializer = UtilisateurSerializer(request.user, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


def _verifier_limite_utilisateurs_entreprise(entreprise: Entreprise) -> None:
    abonnement = getattr(entreprise, "abonnement", None)
    if abonnement is not None:
        abonnement = synchroniser_expiration_abonnement(abonnement)
        statut = abonnement.status
        limits = (abonnement.plan.limits or {}) if abonnement.plan_id else {}
        if statut == "expire":
            raise DrfValidationError(
                {
                    "detail": "Votre essai gratuit est expiré. Passez à la Formule Pro PME ou au forfait Gratuit limité avant d'ajouter de nouveaux utilisateurs."
                }
            )
        max_users = limits.get("maxUsers")
        if max_users is not None:
            actifs = entreprise.membres.filter(is_active=True).count()
            if actifs >= int(max_users):
                raise DrfValidationError(
                    {
                        "detail": f"Votre forfait actuel limite ce dossier à {max_users} utilisateur(s) actif(s). Passez à la Formule Pro PME pour inviter votre équipe."
                    }
                )


class MembreEntrepriseViewSet(viewsets.ModelViewSet):
    queryset = MembreEntreprise.objects.select_related("utilisateur")
    serializer_class = MembreEntrepriseSerializer
    permission_classes = [PeutGererEquipe]

    def get_queryset(self):
        return super().get_queryset().filter(entreprise=self.request.membre_entreprise.entreprise)

    def perform_create(self, serializer):
        _verifier_limite_utilisateurs_entreprise(self.request.membre_entreprise.entreprise)
        serializer.save(entreprise=self.request.membre_entreprise.entreprise)


class InvitationViewSet(viewsets.ModelViewSet):
    queryset = InvitationUtilisateur.objects.all()
    serializer_class = InvitationSerializer
    permission_classes = [PeutGererEquipe]

    def get_queryset(self):
        return super().get_queryset().filter(entreprise=self.request.membre_entreprise.entreprise)

    def perform_create(self, serializer):
        _verifier_limite_utilisateurs_entreprise(self.request.membre_entreprise.entreprise)
        serializer.save(
            entreprise=self.request.membre_entreprise.entreprise,
            code=InvitationUtilisateur.generer_code(),
            invited_by_name=self.request.user.full_name or self.request.user.email,
            expires_at=timezone.now() + timedelta(days=14),
        )

    @action(detail=True, methods=["post"])
    def revoquer(self, request, pk=None):
        inv = self.get_object()
        inv.status = InvitationUtilisateur.Statut.REVOQUEE
        inv.save(update_fields=["status"])
        return Response(InvitationSerializer(inv).data)
