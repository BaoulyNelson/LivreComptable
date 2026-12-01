"""Vues API et ViewSet de base multi-entreprises pour le noyau ClairLivre."""
from django.utils import timezone
from rest_framework import permissions, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import (
    CentreCout,
    DeclarationTaxe,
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
    EstMembreEntreprise,
)
from .serializers import (
    CentreCoutSerializer,
    DeclarationTaxeSerializer,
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


class BaseEntrepriseViewSet(viewsets.ModelViewSet):
    """Isole systématiquement les requêtes et créations sur l'entreprise active."""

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
            return Response(
                {
                    "authenticated": False,
                    "platform": plateforme_data,
                    "workspace": None,
                }
            )
        snap, _ = EspaceSnapshot.objects.get_or_create(id=1)
        nb_dossiers = request.user.appartenances.filter(is_active=True).count()
        return Response(
            {
                "authenticated": True,
                "currentUserId": str(request.user.id),
                "currentUserName": request.user.full_name or request.user.email,
                "isSuperuser": bool(request.user.is_superuser),
                "isStaff": bool(request.user.is_staff),
                "attachedCompaniesCount": nb_dossiers,
                "platform": plateforme_data,
                "workspace": snap.payload or None,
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

        # Sécurité : les tarifs catalogue et états de facturation ne sont jamais modifiables par snapshot PUT
        if "plans" in ancien_payload:
            payload["plans"] = ancien_payload["plans"]
        else:
            payload.pop("plans", None)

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

        snap.schema_version = int(payload.get("schemaVersion") or payload.get("version") or 3)
        snap.payload = payload
        snap.save(update_fields=["schema_version", "payload", "updated_at"])
        return Response({"ok": True, "updatedAt": snap.updated_at.isoformat()})


class ReinitialiserEspaceView(APIView):
    """Réinitialise l'instantané consolidé de l'espace de travail en base MySQL."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        snap, _ = EspaceSnapshot.objects.get_or_create(id=1)
        snap.payload = {}
        snap.save(update_fields=["payload", "updated_at"])
        return Response({"ok": True, "workspace": None, "updatedAt": snap.updated_at.isoformat()})


class EntrepriseViewSet(viewsets.ModelViewSet):
    serializer_class = EntrepriseSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        return Entreprise.objects.filter(membres__utilisateur=self.request.user, membres__is_active=True).distinct()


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
    def verrouiller(self, request, pk=None):
        periode = self.get_object()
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
