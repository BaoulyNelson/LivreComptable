"""Permissions RBAC partagées pour toutes les API ClairLivre."""
import uuid
from rest_framework import permissions

ROLES_ADMINISTRATION = {"Propriétaire", "Administrateur"}
ROLES_COMPTABILITE = {"Propriétaire", "Administrateur", "Comptable"}
ROLES_COMPTABILITE_ET_EXTERNE = {"Propriétaire", "Administrateur", "Comptable", "Comptable externe"}
ROLES_VENTES = {"Propriétaire", "Administrateur", "Comptable", "Gestionnaire de ventes", "Caissier"}
ROLES_ACHATS = {"Propriétaire", "Administrateur", "Comptable", "Gestionnaire d'achats"}
ROLES_PAIE_RH = {"Propriétaire", "Administrateur", "Comptable"}
ROLES_TOUS = {
    "Propriétaire",
    "Administrateur",
    "Comptable",
    "Gestionnaire de ventes",
    "Gestionnaire d'achats",
    "Caissier",
    "Employé",
    "Lecture seule",
    "Comptable externe",
}


def obtenir_entreprise_depuis_requete(request):
    """Extrait et valide l'entreprise active demandée via l'en-tête X-Company-Id ou ?entreprise= sans erreur 500 sur ID non-UUID."""
    if not request.user or not request.user.is_authenticated:
        return None

    entreprise_id_brut = (
        request.headers.get("X-Company-Id")
        or request.query_params.get("entreprise")
        or getattr(request.user, "last_active_company_id", None)
    )
    if not entreprise_id_brut:
        return None

    cle = str(entreprise_id_brut).strip()
    if not cle:
        return None

    membre = None
    try:
        uid = uuid.UUID(cle)
        membre = (
            request.user.appartenances.select_related("entreprise")
            .filter(entreprise_id=uid, is_active=True)
            .first()
        )
    except (ValueError, TypeError, AttributeError):
        # Identifiant d'entreprise historique issu du snapshot (ex. comp_...) : résoudre strictement parmi les appartenances actives
        from .models import EspaceSnapshot

        snap = EspaceSnapshot.objects.filter(id=1).first()
        companies = snap.payload.get("companies") if (snap and isinstance(snap.payload, dict)) else None
        comp_snap = companies.get(cle) if isinstance(companies, dict) else None
        nom_snap = (
            str((comp_snap.get("settings") or {}).get("name") or "").strip()
            if isinstance(comp_snap, dict)
            else ""
        )
        if nom_snap:
            membre = (
                request.user.appartenances.select_related("entreprise")
                .filter(entreprise__name__iexact=nom_snap, is_active=True)
                .first()
            )

    if membre:
        request.membre_entreprise = membre
        return membre.entreprise
    return None


class EstMembreEntreprise(permissions.BasePermission):
    """Vérifie que l'utilisateur connecté appartient activement à l'entreprise ciblée."""

    message = "Accès refusé : vous n'êtes pas membre actif de cette entreprise."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        entreprise = obtenir_entreprise_depuis_requete(request)
        if entreprise is None:
            return False
        roles_autorises = getattr(view, "roles_autorises", ROLES_TOUS)
        if request.method in permissions.SAFE_METHODS:
            roles_lecture = getattr(view, "roles_lecture", roles_autorises | {"Lecture seule", "Comptable externe"})
            return request.membre_entreprise.role in roles_lecture
        return request.membre_entreprise.role in roles_autorises

    def has_object_permission(self, request, view, obj):
        entreprise = getattr(request, "membre_entreprise", None)
        if not entreprise:
            return False
        obj_entreprise_id = getattr(obj, "entreprise_id", None) or getattr(obj, "id", None)
        return str(obj_entreprise_id) == str(entreprise.entreprise_id)


class EstSuperutilisateurPlateforme(permissions.BasePermission):
    """Autorise exclusivement les superutilisateurs Django (createsuperuser / is_superuser=True)."""

    message = "Accès réservé au superutilisateur de la plateforme."

    def has_permission(self, request, view):
        return bool(
            request.user
            and request.user.is_authenticated
            and getattr(request.user, "is_active", False)
            and getattr(request.user, "is_superuser", False)
        )

