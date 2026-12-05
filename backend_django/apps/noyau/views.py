"""Vues API et ViewSet de base multi-entreprises pour le noyau ClairLivre (sans snapshot global)."""
from django.db import transaction
from django.http import FileResponse
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken

from .packs_pays import resoudre_geo_depuis_requete
from .models import (
    CentreCout,
    DeclarationTaxe,
    Entrepot,
    Entreprise,
    Etablissement,
    IntegrationExterne,
    JournalAudit,
    PeriodeFiscale,
    PieceJointe,
    PlateformeConfig,
    RapportPlanifie,
    RegleAutomatisation,
    TauxChange,
    TauxTaxe,
)
from .permissions import (
    ROLES_ADMINISTRATION,
    ROLES_COMPTABILITE,
    ROLES_COMPTABILITE_ET_EXTERNE,
    ROLES_ECRITURE_TOUS,
    ROLES_TOUS,
    EstMembreEntreprise,
    calculer_permissions_role,
    obtenir_entreprise_depuis_requete,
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
    RapportPlanifieSerializer,
    RegleAutomatisationSerializer,
    TauxChangeSerializer,
    TauxTaxeSerializer,
)


class GeoDefaultsView(APIView):
    """Détecte dynamiquement les valeurs régionales initiales (pays, devise, fuseau, langue, pack pays)."""

    permission_classes = [permissions.AllowAny]

    def get(self, request):
        return Response({"ok": True, **resoudre_geo_depuis_requete(request)})


class DemandeContactView(APIView):
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        serializer = DemandeContactSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response({"ok": True}, status=status.HTTP_201_CREATED)


class PermissionsRoleView(APIView):
    """Retourne la matrice autoritative des permissions pour l'entreprise de session."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        entreprise = obtenir_entreprise_depuis_requete(request)
        if not entreprise:
            if request.user.is_superuser:
                return Response(
                    {
                        "ok": True,
                        "role": "Superutilisateur plateforme",
                        "isSuperuser": True,
                        "companyId": None,
                        "permissions": calculer_permissions_role("Propriétaire", is_superuser=True),
                    }
                )
            return Response(
                {"detail": "Aucune entreprise active autorisée dans cette session."},
                status=status.HTTP_403_FORBIDDEN,
            )
        role = request.membre_entreprise.role
        return Response(
            {
                "ok": True,
                "role": role,
                "isSuperuser": bool(request.user.is_superuser),
                "companyId": str(entreprise.id),
                "permissions": calculer_permissions_role(role, is_superuser=bool(request.user.is_superuser)),
            }
        )


class BaseEntrepriseViewSet(viewsets.ModelViewSet):
    """Isole systématiquement les requêtes et créations sur l'entreprise de la session."""

    permission_classes = [EstMembreEntreprise]

    def get_queryset(self):
        return super().get_queryset().filter(entreprise=self.request.membre_entreprise.entreprise)

    def perform_create(self, serializer):
        serializer.save(entreprise=self.request.membre_entreprise.entreprise)


class PlateformeConfigView(APIView):
    """Lecture publique de la vitrine/logo/paramètres plateforme; écriture réservée aux administrateurs."""

    def get_permissions(self):
        if self.request.method in permissions.SAFE_METHODS:
            return [permissions.AllowAny()]
        return [permissions.IsAuthenticated()]

    def get(self, _request):
        cfg, _ = PlateformeConfig.objects.get_or_create(id=1)
        return Response(PlateformeConfigSerializer(cfg).data)

    def patch(self, request):
        est_admin_plateforme = request.user.is_superuser or request.user.appartenances.filter(
            role__in=ROLES_ADMINISTRATION, is_active=True
        ).exists()
        if not est_admin_plateforme:
            return Response(
                {"detail": "Seul un propriétaire ou administrateur peut configurer la plateforme."},
                status=status.HTTP_403_FORBIDDEN,
            )
        cfg, _ = PlateformeConfig.objects.get_or_create(id=1)
        serializer = PlateformeConfigSerializer(cfg, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class EntrepriseActiveView(APIView):
    """Bascule l'entreprise active après contrôle d'appartenance et réémet des jetons JWT scellés."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        company_id = str(
            (request.data.get("companyId") if isinstance(request.data, dict) else None)
            or (request.data.get("entreprise_id") if isinstance(request.data, dict) else None)
            or ""
        ).strip()
        if not company_id:
            return Response(
                {"detail": "Identifiant d'entreprise manquant."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        membre = (
            request.user.appartenances.select_related("entreprise")
            .filter(entreprise_id=company_id, is_active=True)
            .first()
        )
        if not membre:
            return Response(
                {"detail": "Accès refusé : vous n'êtes pas membre actif de cette entreprise."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if request.user.last_active_company_id != membre.entreprise_id:
            request.user.last_active_company = membre.entreprise
            request.user.save(update_fields=["last_active_company"])

        refresh = RefreshToken.for_user(request.user)
        refresh["company_id"] = str(membre.entreprise_id)
        refresh["role"] = membre.role

        appartenances_count = request.user.appartenances.filter(is_active=True).count()
        return Response(
            {
                "ok": True,
                "companyId": str(membre.entreprise_id),
                "currentUserRole": membre.role,
                "permissions": calculer_permissions_role(
                    membre.role, is_superuser=bool(request.user.is_superuser)
                ),
                "access": str(refresh.access_token),
                "refresh": str(refresh),
                "attachedCompaniesCount": appartenances_count,
            }
        )


class EntrepriseViewSet(viewsets.ModelViewSet):
    serializer_class = EntrepriseSerializer
    permission_classes = [EstMembreEntreprise]
    roles_autorises = ROLES_ADMINISTRATION
    roles_lecture = ROLES_TOUS

    def get_queryset(self):
        return Entreprise.objects.filter(membres__utilisateur=self.request.user, membres__is_active=True).distinct()

    def perform_create(self, serializer):
        from apps.utilisateurs.models import MembreEntreprise

        entreprise = serializer.save()
        MembreEntreprise.objects.get_or_create(
            utilisateur=self.request.user,
            entreprise=entreprise,
            defaults={"role": MembreEntreprise.Role.PROPRIETAIRE, "is_active": True},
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
    roles_autorises = ROLES_ECRITURE_TOUS
    roles_lecture = ROLES_TOUS

    @action(detail=True, methods=["get"])
    def telecharger(self, request, pk=None):
        piece = self.get_object()
        if not piece.file:
            return Response(
                {"detail": "Aucun fichier binaire enregistré pour cette pièce jointe."},
                status=status.HTTP_404_NOT_FOUND,
            )
        return FileResponse(piece.file.open("rb"), as_attachment=True, filename=piece.file_name)


class RapportPlanifieViewSet(BaseEntrepriseViewSet):
    queryset = RapportPlanifie.objects.all()
    serializer_class = RapportPlanifieSerializer
    roles_autorises = ROLES_COMPTABILITE_ET_EXTERNE | {"Gestionnaire de ventes", "Gestionnaire d'achats"}
    roles_lecture = ROLES_TOUS

    def perform_create(self, serializer):
        serializer.save(
            entreprise=self.request.membre_entreprise.entreprise,
            created_by_name=self.request.user.full_name or self.request.user.email,
        )


class IntegrationExterneViewSet(BaseEntrepriseViewSet):
    queryset = IntegrationExterne.objects.all()
    serializer_class = IntegrationExterneSerializer
    roles_autorises = ROLES_ADMINISTRATION


class RegleAutomatisationViewSet(BaseEntrepriseViewSet):
    queryset = RegleAutomatisation.objects.all()
    serializer_class = RegleAutomatisationSerializer
    roles_autorises = ROLES_ADMINISTRATION
