"""Permissions RBAC partagées et résolution stricte de l'entreprise de session."""
from rest_framework import permissions

from .matrice_rbac import (
    ROLES_ACHATS,
    ROLES_ADMINISTRATION,
    ROLES_COMPTABILITE,
    ROLES_COMPTABILITE_ET_EXTERNE,
    ROLES_ECRITURE_TOUS,
    ROLES_LECTURE_SEULE,
    ROLES_PAIE_RH,
    ROLES_TOUS,
    ROLES_VENTES,
    calculer_permissions_role,
)


def obtenir_entreprise_depuis_requete(request):
    """Résout l'entreprise active exclusivement depuis la session/JWT authentifiée (jamais par en-tête client libre)."""
    if not request.user or not request.user.is_authenticated:
        return None

    entreprise_id = None
    auth = getattr(request, "auth", None)
    if auth is not None:
        try:
            entreprise_id = auth.get("company_id")
        except Exception:
            entreprise_id = None

    if not entreprise_id:
        entreprise_id = getattr(request.user, "last_active_company_id", None)

    if not entreprise_id:
        membre_defaut = (
            request.user.appartenances.select_related("entreprise")
            .filter(is_active=True)
            .order_by("created_at")
            .first()
        )
        if membre_defaut:
            request.membre_entreprise = membre_defaut
            return membre_defaut.entreprise
        return None

    membre = (
        request.user.appartenances.select_related("entreprise")
        .filter(entreprise_id=entreprise_id, is_active=True)
        .first()
    )
    if membre:
        request.membre_entreprise = membre
        return membre.entreprise
    return None


class EstMembreEntreprise(permissions.BasePermission):
    """Vérifie que l'utilisateur connecté appartient activement à l'entreprise de sa session."""

    message = "Accès refusé : vous n'êtes pas membre actif de cette entreprise."

    def has_permission(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return False
        entreprise = obtenir_entreprise_depuis_requete(request)
        if entreprise is None:
            return False
        roles_autorises = getattr(view, "roles_autorises", ROLES_ECRITURE_TOUS)
        if request.method in permissions.SAFE_METHODS:
            roles_lecture = getattr(view, "roles_lecture", roles_autorises | ROLES_LECTURE_SEULE)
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
