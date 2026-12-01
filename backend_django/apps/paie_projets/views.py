"""Vues DRF paie & projets : employés, cycles de paie validés, congés et facturation d'heures."""
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.noyau.models import JournalAudit
from apps.noyau.permissions import ROLES_PAIE_RH, ROLES_VENTES
from apps.noyau.views import BaseEntrepriseViewSet
from apps.ventes.models import Client, DocumentVente, LigneDocumentVente
from .models import CyclePaie, DemandeConge, Employe, Projet, SaisieTemps, TacheInterne
from .permissions import PeutGererPaieRH, PeutGererTempsEtProjets
from .serializers import (
    CyclePaieSerializer,
    DemandeCongeSerializer,
    EmployeSerializer,
    ProjetSerializer,
    SaisieTempsSerializer,
    TacheInterneSerializer,
)


class EmployeViewSet(BaseEntrepriseViewSet):
    queryset = Employe.objects.all()
    serializer_class = EmployeSerializer
    permission_classes = [PeutGererPaieRH]
    search_fields = ["code", "first_name", "last_name", "department"]


class CyclePaieViewSet(BaseEntrepriseViewSet):
    queryset = CyclePaie.objects.prefetch_related("payslips")
    serializer_class = CyclePaieSerializer
    permission_classes = [PeutGererPaieRH]
    filterset_fields = ["status", "period_label"]

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def valider(self, request, pk=None):
        cycle = self.get_object()
        if cycle.status != CyclePaie.Statut.BROUILLON:
            return Response({"detail": "Seul un cycle brouillon peut être validé."}, status=status.HTTP_400_BAD_REQUEST)
        cycle.status = CyclePaie.Statut.VALIDE
        cycle.save(update_fields=["status"])
        JournalAudit.enregistrer_scelle(
            entreprise=cycle.entreprise,
            user_id=str(request.user.id),
            user_name=request.user.full_name or request.user.email,
            user_role=request.membre_entreprise.role,
            action=JournalAudit.Action.VALIDATION,
            entity_type="Cycle de paie",
            entity_id=str(cycle.id),
            entity_label=cycle.period_label,
            after_summary=f"Paie validée ({cycle.total_net_cents} centimes nets)",
        )
        return Response(CyclePaieSerializer(cycle).data)


class DemandeCongeViewSet(BaseEntrepriseViewSet):
    queryset = DemandeConge.objects.select_related("employee")
    serializer_class = DemandeCongeSerializer
    permission_classes = [PeutGererTempsEtProjets]
    filterset_fields = ["status", "type", "employee"]

    @action(detail=True, methods=["post"])
    def approuver(self, request, pk=None):
        if request.membre_entreprise.role not in ROLES_PAIE_RH:
            return Response({"detail": "Rôle insuffisant pour approuver un congé."}, status=status.HTTP_403_FORBIDDEN)
        demande = self.get_object()
        demande.status = DemandeConge.Statut.APPROUVE
        demande.save(update_fields=["status"])
        return Response(DemandeCongeSerializer(demande).data)


class ProjetViewSet(BaseEntrepriseViewSet):
    queryset = Projet.objects.prefetch_related("tasks")
    serializer_class = ProjetSerializer
    permission_classes = [PeutGererTempsEtProjets]
    filterset_fields = ["status"]

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def facturer_heures(self, request, pk=None):
        if request.membre_entreprise.role not in (ROLES_VENTES | ROLES_PAIE_RH):
            return Response({"detail": "Rôle insuffisant pour facturer les heures du projet."}, status=status.HTTP_403_FORBIDDEN)
        projet = self.get_object()
        saisies = list(projet.saisies_temps.filter(is_billable=True, is_billed=False))
        if not saisies:
            return Response({"detail": "Aucune saisie d'heures facturables en attente."}, status=status.HTTP_400_BAD_REQUEST)

        client = Client.objects.filter(entreprise=projet.entreprise, id=projet.customer_id).first()
        if not client:
            return Response({"detail": "Client du projet introuvable."}, status=status.HTTP_404_NOT_FOUND)

        prefixe = projet.entreprise.invoice_prefix or "FAC"
        compteur = DocumentVente.objects.filter(entreprise=projet.entreprise, type=DocumentVente.TypeDocument.FACTURE).count() + 1
        numero = f"{prefixe}-{timezone.localdate().year}-{compteur:04d}"

        total_ht = sum(int(round(float(s.hours) * s.hourly_rate_cents)) for s in saisies)
        facture = DocumentVente.objects.create(
            entreprise=projet.entreprise,
            type=DocumentVente.TypeDocument.FACTURE,
            number=numero,
            customer=client,
            date=timezone.localdate(),
            due_date=timezone.localdate(),
            currency=client.currency,
            subtotal_cents=total_ht,
            total_cents=total_ht,
            status=DocumentVente.Statut.BROUILLON,
            notes=f"Facturation heures projet {projet.code} - {projet.name}",
        )
        for s in saisies:
            montant = int(round(float(s.hours) * s.hourly_rate_cents))
            LigneDocumentVente.objects.create(
                document=facture,
                description=f"{s.date} — {s.description}",
                quantity=s.hours,
                unit_price_cents=s.hourly_rate_cents,
                project_id=projet.id,
                subtotal_cents=montant,
                total_cents=montant,
            )
            s.is_billed = True
            s.invoice_id = facture.id
            s.save(update_fields=["is_billed", "invoice_id"])

        JournalAudit.enregistrer_scelle(
            entreprise=projet.entreprise,
            user_id=str(request.user.id),
            user_name=request.user.full_name or request.user.email,
            user_role=request.membre_entreprise.role,
            action=JournalAudit.Action.CREATION,
            entity_type="Facture projet",
            entity_id=str(facture.id),
            entity_label=facture.number,
            after_summary=f"{len(saisies)} saisies facturées depuis {projet.code}",
        )
        return Response({"invoice_id": str(facture.id), "invoice_number": facture.number, "total_cents": total_ht}, status=status.HTTP_201_CREATED)


class SaisieTempsViewSet(BaseEntrepriseViewSet):
    queryset = SaisieTemps.objects.select_related("project", "employee")
    serializer_class = SaisieTempsSerializer
    permission_classes = [PeutGererTempsEtProjets]
    filterset_fields = ["project", "employee", "is_billable", "is_billed"]


class TacheInterneViewSet(BaseEntrepriseViewSet):
    queryset = TacheInterne.objects.all()
    serializer_class = TacheInterneSerializer
    permission_classes = [PeutGererTempsEtProjets]
    filterset_fields = ["status", "priority", "linked_type"]
    search_fields = ["title", "description", "assignee_name", "linked_label"]
