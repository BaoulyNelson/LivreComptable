"""Vues API et ViewSet de base multi-entreprises pour le noyau ClairLivre."""
import logging
from django.conf import settings
from django.core.mail import send_mail
from django.db import DatabaseError, transaction
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.utilisateurs.services_invitations import (
    collecter_invitations_en_attente_utilisateur,
    synchroniser_invitations_snapshot_vers_db,
)
from apps.utilisateurs.services_otp import (
    ErreurLimiteDebit,
    enregistrer_evenement_limite,
    verifier_limite,
)
from apps.utilisateurs.services_telephone import extraire_ip_cliente
from .compat_schema import message_erreur_schema_mysql
from .packs_pays import resoudre_geo_depuis_requete
from .services_snapshot import (
    assurer_entreprises_utilisateur_dans_snapshot,
    calculer_octets_snapshot,
    enregistrer_entreprise_dans_snapshot,
    synchroniser_langue_utilisateur_depuis_snapshot,
)
from .validations_dates import valider_dates_snapshot
from .models import (
    CentreCout,
    DeclarationTaxe,
    DemandeContact,
    Entrepot,
    Entreprise,
    EspaceSnapshot,
    Etablissement,
    IntegrationExterne,
    JournalAudit,
    PeriodeFiscale,
    PieceJointe,
    PlateformeConfig,
    RegleAutomatisation,
    TauxChange,
    TauxTaxe,
)
from .permissions import (
    ROLES_ADMINISTRATION,
    ROLES_COMPTABILITE,
    ROLES_COMPTABILITE_ET_EXTERNE,
    ROLES_TOUS,
    EstMembreEntreprise,
)
from .serializers import (
    CentreCoutSerializer,
    DeclarationTaxeSerializer,
    DemandeContactSerializer,
    EntrepotSerializer,
    EntrepriseSerializer,
    EtablissementSerializer,
    IntegrationExterneSerializer,
    JournalAuditSerializer,
    PeriodeFiscaleSerializer,
    PieceJointeSerializer,
    PlateformeConfigSerializer,
    RegleAutomatisationSerializer,
    TauxChangeSerializer,
    TauxTaxeSerializer,
)


def _resoudre_acces_entreprise_snapshot(user, cid: str, comp_val: dict | None, appartenances: list):
    """Vérifie si l'utilisateur appartient activement à l'entreprise (SQL ou snapshot) et retourne (autorise, role, entreprise_sql)."""
    email_u = (getattr(user, "email", "") or "").strip().lower()
    uid_str = str(getattr(user, "id", ""))
    comp_nom = str(((comp_val or {}).get("settings") or {}).get("name") or "").strip().lower()

    for m in appartenances:
        if str(m.entreprise_id) == cid or (comp_nom and (m.entreprise.name or "").strip().lower() == comp_nom):
            return True, m.role, m.entreprise

    if isinstance(comp_val, dict):
        for u in comp_val.get("users") or []:
            if not isinstance(u, dict) or not u.get("isActive", True):
                continue
            if str(u.get("id") or "") == uid_str or (
                email_u and str(u.get("email") or "").strip().lower() == email_u
            ):
                ent_sql = None
                if comp_nom:
                    ent_sql = Entreprise.objects.filter(name__iexact=comp_nom).first()
                return True, str(u.get("role") or "Employé"), ent_sql

    return False, None, None


def _construire_roles_snapshot_serveur(user, companies: dict, anciennes_entreprises: dict) -> dict[str, str]:
    """Résout les rôles utilisateur par entreprise uniquement depuis SQL ou l'ancien snapshot serveur."""
    roles: dict[str, str] = {}
    if getattr(user, "is_superuser", False):
        return {str(cid): "Propriétaire" for cid in companies}

    appartenances = list(
        user.appartenances.select_related("entreprise").filter(is_active=True)
    )
    email_u = (getattr(user, "email", "") or "").strip().lower()
    uid_str = str(getattr(user, "id", ""))

    for cid in companies:
        cid_str = str(cid)
        ancien_comp = (
            anciennes_entreprises.get(cid)
            if isinstance(anciennes_entreprises.get(cid), dict)
            else None
        )
        ancien_nom = str(((ancien_comp or {}).get("settings") or {}).get("name") or "").strip().lower()
        role_trouve = None
        for m in appartenances:
            if str(m.entreprise_id) == cid_str or (
                ancien_nom and (m.entreprise.name or "").strip().lower() == ancien_nom
            ):
                role_trouve = m.role
                break
        if role_trouve is None and isinstance(ancien_comp, dict):
            for u in ancien_comp.get("users") or []:
                if not isinstance(u, dict) or not u.get("isActive", True):
                    continue
                if str(u.get("id") or "") == uid_str or (
                    email_u and str(u.get("email") or "").strip().lower() == email_u
                ):
                    role_trouve = str(u.get("role") or "Employé")
                    break
        if role_trouve:
            roles[cid_str] = role_trouve
    return roles


_CLES_INTERDITES_COMPTABLE_EXTERNE = (
    "invitations",
    "salesDocuments",
    "customerPayments",
    "customers",
    "products",
    "purchaseDocuments",
    "purchaseOrders",
    "goodsReceipts",
    "vendorPayments",
    "vendors",
    "employees",
    "payrollRuns",
    "leaveRequests",
    "expenseClaims",
    "projects",
    "timeEntries",
    "settings",
    "integrations",
    "workflowRules",
    "recurringTemplates",
)

_CHAMPS_PROFIL_PERSO_AUTORISES = {
    "name",
    "jobTitle",
    "bio",
    "avatarDataUrl",
    "preferredLanguage",
    "twoFactorEnabled",
    "phone",
    "phoneE164",
    "username",
}


def _mutation_utilisateurs_non_admin_detectee(user, anciens_users: list, nouveaux_users: list) -> bool:
    """Vérifie si une liste d'utilisateurs a été modifiée au-delà du propre profil de l'utilisateur."""
    if not isinstance(anciens_users, list) or not isinstance(nouveaux_users, list):
        return anciens_users != nouveaux_users
    if len(anciens_users) != len(nouveaux_users):
        return True
    uid_str = str(getattr(user, "id", ""))
    email_u = (getattr(user, "email", "") or "").strip().lower()
    anciens_par_id = {str(u.get("id") or ""): u for u in anciens_users if isinstance(u, dict)}
    for u_new in nouveaux_users:
        if not isinstance(u_new, dict):
            return True
        uid_new = str(u_new.get("id") or "")
        u_old = anciens_par_id.get(uid_new)
        if u_old is None:
            return True
        if u_new == u_old:
            continue
        est_soi = uid_new == uid_str or (
            email_u and str(u_old.get("email") or "").strip().lower() == email_u
        )
        if not est_soi:
            return True
        cles_diff = {
            k for k in (set(u_old.keys()) | set(u_new.keys())) if u_old.get(k) != u_new.get(k)
        }
        if not cles_diff.issubset(_CHAMPS_PROFIL_PERSO_AUTORISES):
            return True
    return False


def _verifier_rbac_snapshot_put(
    user,
    nouvelles_entreprises: dict,
    anciennes_entreprises: dict,
    roles_par_entreprise: dict[str, str],
) -> str | None:
    """Bloque côté serveur toute mutation hors rôle (notamment Comptable externe et Lecture seule)."""
    if getattr(user, "is_superuser", False):
        return None
    for cid, comp_new in nouvelles_entreprises.items():
        if not isinstance(comp_new, dict):
            continue
        comp_old = anciennes_entreprises.get(cid)
        if not isinstance(comp_old, dict):
            continue
        role = roles_par_entreprise.get(str(cid))
        if not role:
            if comp_new != comp_old:
                return "Accès refusé : vous n'êtes pas membre actif de cette entreprise."
            continue
        if role in ROLES_ADMINISTRATION:
            continue
        if _mutation_utilisateurs_non_admin_detectee(
            user, comp_old.get("users") or [], comp_new.get("users") or []
        ):
            return "Accès refusé : seuls les propriétaires et administrateurs peuvent gérer les utilisateurs."
        if (comp_new.get("invitations") or []) != (comp_old.get("invitations") or []):
            return "Accès refusé : seuls les propriétaires et administrateurs peuvent gérer les invitations."
        if role == "Lecture seule":
            for cle in set(comp_old.keys()) | set(comp_new.keys()):
                if cle in {"users", "subscription", "payments", "subscriptionHistory"}:
                    continue
                if comp_new.get(cle) != comp_old.get(cle):
                    return "Accès refusé : le rôle Lecture seule ne permet aucune modification."
        if role == "Comptable externe":
            for cle in _CLES_INTERDITES_COMPTABLE_EXTERNE:
                if comp_new.get(cle) != comp_old.get(cle):
                    return (
                        "Accès refusé : le rôle Comptable externe est limité à la révision comptable "
                        "(aucun accès en écriture aux utilisateurs, paramètres ou à la facturation)."
                    )
    return None


class GeoDefaultsView(APIView):
    """Détecte dynamiquement les valeurs régionales initiales (pays, devise, fuseau, langue, pack pays)."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response({"ok": True, **resoudre_geo_depuis_requete(request)})


logger_contact = logging.getLogger("clairlivre.contact")


class DemandeContactView(APIView):
    """Enregistre les demandes de présentation guidée en base et notifie par e-mail si configuré."""

    def get_permissions(self):
        if self.request.method == "POST":
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get(self, request):
        if not (request.user and request.user.is_authenticated and request.user.is_superuser):
            return Response(
                {"detail": "Accès réservé au super-administrateur de la plateforme."},
                status=status.HTTP_403_FORBIDDEN,
            )
        demandes = DemandeContact.objects.all()[:200]
        return Response({"ok": True, "results": DemandeContactSerializer(demandes, many=True).data})

    def post(self, request):
        ip = extraire_ip_cliente(request)
        limite_max = int(getattr(settings, "CONTACT_RATE_LIMIT_IP_15M", 10) or 10)
        try:
            verifier_limite("contact_ip", ip, limite_max, fenetre_secondes=900)
        except ErreurLimiteDebit as exc:
            return Response(
                {
                    "ok": False,
                    "error": str(exc),
                    "detail": str(exc),
                    "retryAfterSeconds": exc.retry_after_seconds,
                },
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )

        serializer = DemandeContactSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        enregistrer_evenement_limite("contact_ip", ip)

        ip_valide = ip if ip and ip != "unknown" else None
        demande = serializer.save(source_ip=ip_valide)

        email_envoye = False
        cfg = PlateformeConfig.objects.filter(id=1).first()
        destinataire = (
            getattr(settings, "CONTACT_NOTIFICATION_EMAIL", "")
            or (cfg.support_email if cfg else "")
            or ""
        ).strip()
        email_backend = (getattr(settings, "EMAIL_BACKEND", "") or "").strip()
        email_host = (getattr(settings, "EMAIL_HOST", "") or "").strip()
        envoi_possible = bool(
            destinataire
            and not destinataire.endswith(".example")
            and (
                email_host
                or email_backend == "django.core.mail.backends.console.EmailBackend"
                or email_backend == "django.core.mail.backends.locmem.EmailBackend"
            )
        )
        if envoi_possible:
            nom_plateforme = (cfg.platform_name if cfg and cfg.platform_name else "ClairLivre").strip()
            sujet = f"[{nom_plateforme}] Nouvelle demande de présentation — {demande.name}"
            corps = (
                f"Nouvelle demande de présentation guidée enregistrée (#{demande.id}).\n\n"
                f"Nom : {demande.name}\n"
                f"Courriel : {demande.email}\n"
                f"Secteur : {demande.sector}\n"
                f"Langue : {demande.language}\n"
                f"Date (UTC) : {demande.created_at.isoformat()}\n\n"
                f"Message :\n{demande.message or '(Aucun message complémentaire)'}\n"
            )
            try:
                nb = send_mail(
                    subject=sujet,
                    message=corps,
                    from_email=getattr(settings, "DEFAULT_FROM_EMAIL", "noreply@clairlivre.local"),
                    recipient_list=[destinataire],
                    fail_silently=False,
                )
                if nb > 0:
                    email_envoye = True
                    demande.email_notified = True
                    demande.save(update_fields=["email_notified"])
            except Exception as exc:
                logger_contact.warning("Notification e-mail contact échouée (#%s): %s", demande.id, exc)

        return Response(
            {
                "ok": True,
                "id": demande.id,
                "createdAt": demande.created_at.isoformat(),
                "emailNotified": email_envoye,
                "message": "Votre demande de présentation guidée a bien été enregistrée.",
            },
            status=status.HTTP_201_CREATED,
        )


class BaseEntrepriseViewSet(viewsets.ModelViewSet):
    """Isole systématiquement les requêtes et créations sur l'entreprise active."""

    permission_classes = [EstMembreEntreprise]

    def get_queryset(self):
        return super().get_queryset().filter(entreprise=self.request.membre_entreprise.entreprise)

    def perform_create(self, serializer):
        serializer.save(entreprise=self.request.membre_entreprise.entreprise)


class PlateformeConfigView(APIView):
    """Lecture publique de la vitrine/logo/paramètres plateforme; écriture réservée au super-administrateur."""

    def get_permissions(self):
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get(self, _request):
        cfg, _ = PlateformeConfig.objects.get_or_create(id=1)
        return Response(PlateformeConfigSerializer(cfg).data)

    @staticmethod
    def _refuser_si_non_superadmin(request):
        if not (request.user and request.user.is_authenticated and request.user.is_superuser):
            return Response(
                {
                    "detail": (
                        "Accès refusé : seuls les super-administrateurs de la plateforme "
                        "peuvent modifier la configuration globale."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        return None

    def _mettre_a_jour(self, request, *, partial: bool):
        refus = self._refuser_si_non_superadmin(request)
        if refus is not None:
            return refus
        cfg, _ = PlateformeConfig.objects.get_or_create(id=1)
        serializer = PlateformeConfigSerializer(cfg, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        donnees = serializer.data
        snap = EspaceSnapshot.objects.filter(id=1).first()
        if snap and isinstance(snap.payload, dict) and snap.payload:
            payload_maj = dict(snap.payload)
            payload_maj["platform"] = donnees
            snap.payload = payload_maj
            snap.save(update_fields=["payload", "updated_at"])
        return Response(donnees)

    def patch(self, request):
        return self._mettre_a_jour(request, partial=True)

    def put(self, request):
        return self._mettre_a_jour(request, partial=False)

    def post(self, request):
        return self._mettre_a_jour(request, partial=True)


class EspaceSnapshotView(APIView):
    """Lit ou met à jour l'instantané consolidé de l'espace de travail persisté en base MySQL."""

    def get_permissions(self):
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get(self, request):
        cfg, _ = PlateformeConfig.objects.get_or_create(id=1)
        plateforme_data = PlateformeConfigSerializer(cfg).data
        if not request.user or not request.user.is_authenticated:
            refresh_cookie_name = getattr(settings, "JWT_AUTH_REFRESH_COOKIE", "cl_refresh")
            has_refresh_cookie = bool((request.COOKIES.get(refresh_cookie_name) or "").strip())
            return Response(
                {
                    "authenticated": False,
                    "hasRefreshCookie": has_refresh_cookie,
                    "sessionRevoked": bool(getattr(request, "_cl_jwt_cookie_revoked", False)),
                    "platform": plateforme_data,
                    "workspace": None,
                }
            )
        snap, _ = EspaceSnapshot.objects.get_or_create(id=1)
        appartenances = list(
            request.user.appartenances.select_related("entreprise").filter(is_active=True)
        )
        nb_dossiers = len(appartenances)

        requested_company_id = (
            request.headers.get("X-Company-Id")
            or request.query_params.get("entreprise")
            or request.query_params.get("company")
            or ""
        ).strip()

        payload_assure = assurer_entreprises_utilisateur_dans_snapshot(request.user, appartenances)
        payload_retour = (
            dict(payload_assure)
            if (isinstance(payload_assure, dict) and payload_assure.get("companies"))
            else (
                dict(snap.payload)
                if (isinstance(snap.payload, dict) and snap.payload.get("companies"))
                else None
            )
        )
        role_courant = "Superutilisateur plateforme" if request.user.is_superuser else "Employé"

        if payload_retour and isinstance(payload_retour.get("companies"), dict):
            companies = payload_retour["companies"]
            candidats: list[str] = []
            if requested_company_id and requested_company_id in companies:
                candidats.append(requested_company_id)
            if request.user.last_active_company_id:
                last_id = str(request.user.last_active_company_id)
                if last_id in companies and last_id not in candidats:
                    candidats.append(last_id)
                last_nom = (request.user.last_active_company.name or "").strip().lower()
                for cid, cval in companies.items():
                    if isinstance(cval, dict) and str((cval.get("settings") or {}).get("name") or "").strip().lower() == last_nom:
                        if cid not in candidats:
                            candidats.append(cid)
            snap_active = str(payload_retour.get("activeCompanyId") or "")
            if snap_active in companies and snap_active not in candidats:
                candidats.append(snap_active)
            for cid in companies:
                if cid not in candidats:
                    candidats.append(cid)

            resolved_cid = None
            resolved_role = None
            resolved_ent = None
            for cid in candidats:
                autorise, role_trouve, ent_sql = _resoudre_acces_entreprise_snapshot(
                    request.user, cid, companies.get(cid), appartenances
                )
                if autorise:
                    resolved_cid = cid
                    resolved_role = role_trouve
                    resolved_ent = ent_sql
                    break

            if resolved_cid:
                payload_retour["activeCompanyId"] = resolved_cid
                if resolved_role:
                    role_courant = resolved_role
                if resolved_ent and request.user.last_active_company_id != resolved_ent.id:
                    request.user.last_active_company = resolved_ent
                    request.user.save(update_fields=["last_active_company"])
        elif appartenances:
            membre_cible = None
            if requested_company_id:
                membre_cible = next(
                    (m for m in appartenances if str(m.entreprise_id) == requested_company_id),
                    None,
                )
            if membre_cible is None and request.user.last_active_company_id:
                membre_cible = next(
                    (m for m in appartenances if m.entreprise_id == request.user.last_active_company_id),
                    None,
                )
            if membre_cible is None:
                membre_cible = appartenances[0]
            role_courant = membre_cible.role
            if request.user.last_active_company_id != membre_cible.entreprise_id:
                request.user.last_active_company = membre_cible.entreprise
                request.user.save(update_fields=["last_active_company"])

        pending_invitations = collecter_invitations_en_attente_utilisateur(request.user.email)
        return Response(
            {
                "authenticated": True,
                "currentUserId": str(request.user.id),
                "currentUserName": request.user.full_name or request.user.email,
                "currentUserRole": role_courant,
                "isSuperuser": bool(request.user.is_superuser),
                "isStaff": bool(request.user.is_staff),
                "attachedCompaniesCount": nb_dossiers,
                "mustChangePassword": bool(getattr(request.user, "must_change_password", False)),
                "passwordUpdatedAt": (
                    request.user.password_updated_at.isoformat()
                    if getattr(request.user, "password_updated_at", None)
                    else None
                ),
                "pendingInvitations": pending_invitations,
                "platform": plateforme_data,
                "workspace": payload_retour,
                "usedBytes": calculer_octets_snapshot(payload_retour),
                "updatedAt": snap.updated_at.isoformat(),
            }
        )

    def put(self, request):
        payload = request.data.get("workspace") if isinstance(request.data, dict) else None
        if not isinstance(payload, dict) or not payload.get("companies"):
            return Response(
                {"detail": "Objet workspace invalide."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        snap, _ = EspaceSnapshot.objects.get_or_create(id=1)
        ancien_payload = snap.payload if isinstance(snap.payload, dict) else {}

        # Sécurité : les tarifs catalogue, la config globale plateforme (hors super-admin) et la facturation
        # ne sont jamais modifiables par un non super-administrateur via snapshot PUT
        if "plans" in ancien_payload:
            payload["plans"] = ancien_payload["plans"]
        else:
            payload.pop("plans", None)

        if not request.user.is_superuser:
            if "platform" in ancien_payload:
                payload["platform"] = ancien_payload["platform"]
            else:
                cfg, _ = PlateformeConfig.objects.get_or_create(id=1)
                payload["platform"] = PlateformeConfigSerializer(cfg).data

        anciennes_entreprises = (
            ancien_payload.get("companies")
            if isinstance(ancien_payload.get("companies"), dict)
            else {}
        )
        if isinstance(payload.get("companies"), dict):
            for cid, comp_val in list(payload["companies"].items()):
                if not isinstance(comp_val, dict):
                    continue
                ancien_comp = (
                    anciennes_entreprises.get(cid)
                    if isinstance(anciennes_entreprises.get(cid), dict)
                    else None
                )
                for cle_prot in ("subscription", "payments", "subscriptionHistory"):
                    if ancien_comp is not None and cle_prot in ancien_comp:
                        comp_val[cle_prot] = ancien_comp[cle_prot]
                    else:
                        comp_val.pop(cle_prot, None)

        roles_par_entreprise = _construire_roles_snapshot_serveur(
            request.user,
            payload["companies"] if isinstance(payload.get("companies"), dict) else {},
            anciennes_entreprises,
        )
        err_rbac = _verifier_rbac_snapshot_put(
            request.user,
            payload["companies"] if isinstance(payload.get("companies"), dict) else {},
            anciennes_entreprises,
            roles_par_entreprise,
        )
        if err_rbac:
            return Response({"ok": False, "detail": err_rbac, "error": err_rbac}, status=status.HTTP_403_FORBIDDEN)
        valider_dates_snapshot(payload, ancien_payload, roles_par_entreprise)

        snap.schema_version = int(payload.get("schemaVersion") or payload.get("version") or 3)
        snap.payload = payload
        snap.save(update_fields=["schema_version", "payload", "updated_at"])
        synchroniser_invitations_snapshot_vers_db(payload)
        synchroniser_langue_utilisateur_depuis_snapshot(request.user, payload)
        return Response(
            {
                "ok": True,
                "usedBytes": calculer_octets_snapshot(payload),
                "updatedAt": snap.updated_at.isoformat(),
            }
        )


class EntrepriseActiveView(APIView):
    """Persiste côté serveur l'entreprise active sélectionnée par l'utilisateur multi-entreprises."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        company_id = str(
            (request.data.get("companyId") if isinstance(request.data, dict) else None)
            or (request.data.get("entreprise_id") if isinstance(request.data, dict) else None)
            or request.headers.get("X-Company-Id")
            or ""
        ).strip()
        if not company_id:
            return Response(
                {"detail": "Identifiant d'entreprise manquant."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        appartenances = list(
            request.user.appartenances.select_related("entreprise").filter(is_active=True)
        )
        snap, _ = EspaceSnapshot.objects.get_or_create(id=1)
        payload = dict(snap.payload) if (isinstance(snap.payload, dict) and snap.payload.get("companies")) else None
        comp_snap = (
            payload["companies"].get(company_id)
            if (payload and isinstance(payload.get("companies"), dict))
            else None
        )

        autorise, role_trouve, ent_sql = _resoudre_acces_entreprise_snapshot(
            request.user, company_id, comp_snap, appartenances
        )
        if not autorise:
            return Response(
                {"detail": "Accès refusé : vous n'êtes pas membre actif de cette entreprise."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if ent_sql and request.user.last_active_company_id != ent_sql.id:
            request.user.last_active_company = ent_sql
            request.user.save(update_fields=["last_active_company"])

        if payload and isinstance(payload.get("companies"), dict) and company_id in payload["companies"]:
            payload["activeCompanyId"] = company_id
            snap.payload = payload
            snap.save(update_fields=["payload", "updated_at"])

        return Response(
            {
                "ok": True,
                "companyId": company_id,
                "currentUserRole": role_trouve,
                "attachedCompaniesCount": len(appartenances),
            }
        )



class ReinitialiserEspaceView(APIView):
    """Réinitialise l'instantané consolidé de l'espace de travail en base MySQL."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if not request.user.is_superuser:
            return Response(
                {
                    "detail": (
                        "Accès refusé : seul un super-administrateur de la plateforme "
                        "peut réinitialiser l'espace global."
                    )
                },
                status=status.HTTP_403_FORBIDDEN,
            )
        snap, _ = EspaceSnapshot.objects.get_or_create(id=1)
        snap.payload = {}
        snap.save(update_fields=["payload", "updated_at"])
        return Response({"ok": True, "workspace": None, "updatedAt": snap.updated_at.isoformat()})


class EntrepriseViewSet(viewsets.ModelViewSet):
    serializer_class = EntrepriseSerializer
    permission_classes = [EstMembreEntreprise]
    roles_autorises = ROLES_ADMINISTRATION
    roles_lecture = ROLES_TOUS

    def get_permissions(self):
        if self.action == "create":
            return [permissions.IsAuthenticated()]
        return super().get_permissions()

    def get_queryset(self):
        return Entreprise.objects.filter(membres__utilisateur=self.request.user, membres__is_active=True).distinct()

    def create(self, request, *args, **kwargs):
        from apps.utilisateurs.models import MembreEntreprise

        camel_map = {
            "primaryCurrency": "primary_currency",
            "secondaryCurrencies": "secondary_currencies",
            "countryCode": "country_code",
            "dateFormat": "date_format",
            "countryPackCode": "country_pack_code",
            "accountingStandard": "accounting_standard",
            "taxIdLabel": "tax_id_label",
            "indirectTaxLabel": "indirect_tax_label",
            "taxAuthorityName": "tax_authority_name",
            "fiscalYearStartMonth": "fiscal_year_start_month",
            "fiscalYearLabel": "fiscal_year_label",
            "registreCommerce": "registre_commerce",
            "expenseApprovalThresholdCents": "expense_approval_threshold_cents",
            "logoDataUrl": "logo_data_url",
        }
        data = dict(request.data) if isinstance(request.data, dict) else request.data
        if isinstance(data, dict):
            for camel, snake in camel_map.items():
                if camel in data and snake not in data:
                    data[snake] = data.pop(camel)

        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        try:
            with transaction.atomic():
                entreprise = serializer.save()
                MembreEntreprise.objects.get_or_create(
                    utilisateur=request.user,
                    entreprise=entreprise,
                    defaults={"role": MembreEntreprise.Role.PROPRIETAIRE, "is_active": True},
                )
                request.user.last_active_company = entreprise
                request.user.save(update_fields=["last_active_company"])
                workspace = enregistrer_entreprise_dans_snapshot(
                    entreprise,
                    request.user,
                    role=MembreEntreprise.Role.PROPRIETAIRE,
                    set_active=True,
                )
        except DatabaseError as exc:
            msg_schema = message_erreur_schema_mysql(exc, debug=bool(settings.DEBUG))
            if msg_schema:
                logging.getLogger("clairlivre.noyau").exception(
                    "Erreur de schéma MySQL lors de la création d'entreprise."
                )
                return Response(
                    {"ok": False, "error": msg_schema, "detail": msg_schema},
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR,
                )
            raise
        nb_dossiers = request.user.appartenances.filter(is_active=True).count()
        headers = self.get_success_headers(serializer.data)
        return Response(
            {
                **serializer.data,
                "ok": True,
                "companyId": str(entreprise.id),
                "attachedCompaniesCount": nb_dossiers,
                "workspace": workspace,
            },
            status=status.HTTP_201_CREATED,
            headers=headers,
        )

    def perform_update(self, serializer):
        ancien_seuil = serializer.instance.expense_approval_threshold_cents
        entreprise = serializer.save()
        if entreprise.expense_approval_threshold_cents != ancien_seuil:
            JournalAudit.enregistrer_scelle(
                entreprise=entreprise,
                user_id=str(self.request.user.id),
                user_name=self.request.user.full_name or self.request.user.email,
                user_role=self.request.membre_entreprise.role,
                action=JournalAudit.Action.MODIFICATION,
                entity_type="Paramètres entreprise",
                entity_id=str(entreprise.id),
                entity_label=entreprise.name,
                before_summary=f"Seuil approbation : {ancien_seuil}",
                after_summary=f"Seuil approbation : {entreprise.expense_approval_threshold_cents}",
            )


class EtablissementViewSet(BaseEntrepriseViewSet):
    queryset = Etablissement.objects.all()
    serializer_class = EtablissementSerializer
    roles_autorises = ROLES_ADMINISTRATION


class EntrepotViewSet(BaseEntrepriseViewSet):
    queryset = Entrepot.objects.all()
    serializer_class = EntrepotSerializer
    roles_autorises = ROLES_ADMINISTRATION


class CentreCoutViewSet(BaseEntrepriseViewSet):
    queryset = CentreCout.objects.all()
    serializer_class = CentreCoutSerializer
    roles_autorises = ROLES_COMPTABILITE


class TauxChangeViewSet(BaseEntrepriseViewSet):
    queryset = TauxChange.objects.all()
    serializer_class = TauxChangeSerializer
    roles_autorises = ROLES_COMPTABILITE


class PeriodeFiscaleViewSet(BaseEntrepriseViewSet):
    queryset = PeriodeFiscale.objects.all()
    serializer_class = PeriodeFiscaleSerializer
    roles_autorises = ROLES_COMPTABILITE_ET_EXTERNE

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def verrouiller(self, request, pk=None):
        periode = PeriodeFiscale.objects.select_for_update().get(pk=self.get_object().pk)
        periode.is_locked = not periode.is_locked
        periode.locked_at = timezone.now() if periode.is_locked else None
        periode.locked_by = request.user.full_name or request.user.email if periode.is_locked else ""
        periode.save(update_fields=["is_locked", "locked_at", "locked_by"])
        JournalAudit.enregistrer_scelle(
            entreprise=periode.entreprise,
            user_id=str(request.user.id),
            user_name=request.user.full_name or request.user.email,
            user_role=request.membre_entreprise.role,
            action=JournalAudit.Action.VERROUILLAGE,
            entity_type="Période fiscale",
            entity_id=str(periode.id),
            entity_label=periode.name,
            after_summary="Verrouillée" if periode.is_locked else "Déverrouillée",
        )
        return Response(PeriodeFiscaleSerializer(periode).data)


class TauxTaxeViewSet(BaseEntrepriseViewSet):
    queryset = TauxTaxe.objects.all()
    serializer_class = TauxTaxeSerializer
    roles_autorises = ROLES_COMPTABILITE


class DeclarationTaxeViewSet(BaseEntrepriseViewSet):
    queryset = DeclarationTaxe.objects.all()
    serializer_class = DeclarationTaxeSerializer
    roles_autorises = ROLES_COMPTABILITE_ET_EXTERNE


class JournalAuditViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = JournalAudit.objects.all()
    serializer_class = JournalAuditSerializer
    permission_classes = [EstMembreEntreprise]
    roles_autorises = ROLES_COMPTABILITE_ET_EXTERNE

    def get_queryset(self):
        return super().get_queryset().filter(entreprise=self.request.membre_entreprise.entreprise)


class PieceJointeViewSet(BaseEntrepriseViewSet):
    queryset = PieceJointe.objects.all()
    serializer_class = PieceJointeSerializer


class IntegrationExterneViewSet(BaseEntrepriseViewSet):
    queryset = IntegrationExterne.objects.all()
    serializer_class = IntegrationExterneSerializer
    roles_autorises = ROLES_ADMINISTRATION


class RegleAutomatisationViewSet(BaseEntrepriseViewSet):
    queryset = RegleAutomatisation.objects.all()
    serializer_class = RegleAutomatisationSerializer
    roles_autorises = ROLES_ADMINISTRATION
