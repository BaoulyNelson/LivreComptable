"""Vues DRF achats : fournisseurs, commandes, réceptions, factures/dépenses et approbation hiérarchique."""
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.noyau.models import JournalAudit
from apps.noyau.permissions import ROLES_ACHATS, ROLES_COMPTABILITE
from apps.noyau.views import BaseEntrepriseViewSet
from .models import (
    BonCommandeAchat,
    DocumentAchat,
    Fournisseur,
    NoteFraisEmploye,
    PaiementFournisseur,
    ReceptionMarchandise,
)
from .permissions import PeutGererAchats, PeutSoumettreNoteFrais
from .serializers import (
    BonCommandeAchatSerializer,
    DocumentAchatSerializer,
    FournisseurSerializer,
    NoteFraisEmployeSerializer,
    PaiementFournisseurSerializer,
    ReceptionMarchandiseSerializer,
)


class FournisseurViewSet(BaseEntrepriseViewSet):
    queryset = Fournisseur.objects.all()
    serializer_class = FournisseurSerializer
    permission_classes = [PeutGererAchats]
    search_fields = ["code", "name", "email", "nif"]


class BonCommandeAchatViewSet(BaseEntrepriseViewSet):
    queryset = BonCommandeAchat.objects.select_related("vendor").prefetch_related("lines")
    serializer_class = BonCommandeAchatSerializer
    permission_classes = [PeutGererAchats]
    filterset_fields = ["status", "vendor"]


class ReceptionMarchandiseViewSet(BaseEntrepriseViewSet):
    queryset = ReceptionMarchandise.objects.select_related("purchase_order", "vendor")
    serializer_class = ReceptionMarchandiseSerializer
    permission_classes = [PeutGererAchats]


class DocumentAchatViewSet(BaseEntrepriseViewSet):
    queryset = DocumentAchat.objects.select_related("vendor").prefetch_related("lines")
    serializer_class = DocumentAchatSerializer
    permission_classes = [PeutGererAchats]
    filterset_fields = ["type", "status", "vendor", "currency"]

    @action(detail=True, methods=["post"])
    def approuver(self, request, pk=None):
        doc = self.get_object()
        membre = request.membre_entreprise
        if membre.role not in ROLES_COMPTABILITE and (
            membre.approval_limit_cents is not None and doc.total_cents > membre.approval_limit_cents
        ):
            return Response(
                {"detail": "Le montant dépasse votre plafond d'approbation."},
                status=status.HTTP_403_FORBIDDEN,
            )
        doc.status = DocumentAchat.Statut.APPROUVEE
        doc.save(update_fields=["status"])
        JournalAudit.enregistrer_scelle(
            entreprise=doc.entreprise,
            user_id=str(request.user.id),
            user_name=request.user.full_name or request.user.email,
            user_role=membre.role,
            action=JournalAudit.Action.VALIDATION,
            entity_type="Document d'achat",
            entity_id=str(doc.id),
            entity_label=doc.number,
            after_summary="Approuvé pour paiement",
        )
        return Response(DocumentAchatSerializer(doc).data)


class PaiementFournisseurViewSet(BaseEntrepriseViewSet):
    queryset = PaiementFournisseur.objects.select_related("vendor")
    serializer_class = PaiementFournisseurSerializer
    permission_classes = [PeutGererAchats]


class NoteFraisEmployeViewSet(BaseEntrepriseViewSet):
    queryset = NoteFraisEmploye.objects.all()
    serializer_class = NoteFraisEmployeSerializer
    permission_classes = [PeutSoumettreNoteFrais]
    filterset_fields = ["status", "employee_id"]

    @action(detail=True, methods=["post"])
    def approuver(self, request, pk=None):
        if request.membre_entreprise.role not in (ROLES_ACHATS | ROLES_COMPTABILITE):
            return Response({"detail": "Rôle insuffisant pour approuver cette note de frais."}, status=status.HTTP_403_FORBIDDEN)
        note = self.get_object()
        note.status = NoteFraisEmploye.Statut.APPROUVEE
        note.save(update_fields=["status"])
        JournalAudit.enregistrer_scelle(
            entreprise=note.entreprise,
            user_id=str(request.user.id),
            user_name=request.user.full_name or request.user.email,
            user_role=request.membre_entreprise.role,
            action=JournalAudit.Action.VALIDATION,
            entity_type="Note de frais",
            entity_id=str(note.id),
            entity_label=note.number,
            after_summary="Note de frais approuvée",
        )
        return Response(NoteFraisEmployeSerializer(note).data)

    @action(detail=True, methods=["post"])
    def rembourser(self, request, pk=None):
        if request.membre_entreprise.role not in ROLES_COMPTABILITE:
            return Response({"detail": "Seul un comptable ou administrateur peut rembourser."}, status=status.HTTP_403_FORBIDDEN)
        note = self.get_object()
        note.status = NoteFraisEmploye.Statut.REMBOURSEE
        note.reimbursed_bank_account_id = request.data.get("bank_account_id") or note.reimbursed_bank_account_id
        note.reimbursed_at = timezone.now()
        note.save(update_fields=["status", "reimbursed_bank_account_id", "reimbursed_at"])
        return Response(NoteFraisEmployeSerializer(note).data)
