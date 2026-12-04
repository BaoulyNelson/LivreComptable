"""Vues DRF paie & projets : employés, cycles de paie validés, congés et facturation d'heures."""
import uuid
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response

from apps.banque.models import CompteBancaire
from apps.noyau.models import Entreprise, JournalAudit
from apps.noyau.permissions import ROLES_PAIE_RH, ROLES_VENTES
from apps.noyau.views import BaseEntrepriseViewSet
from apps.ventes.models import Client, DocumentVente, LigneDocumentVente
from apps.ventes.services import (
    calculer_montant_temps_decimal,
    generer_prochain_numero_document_vente,
)
from .models import BulletinPaie, CyclePaie, DemandeConge, Employe, Projet, SaisieTemps, TacheInterne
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

    def perform_destroy(self, instance):
        if instance.status in {CyclePaie.Statut.VALIDE, CyclePaie.Statut.PAYE}:
            raise ValidationError("Un cycle de paie validé ou payé est verrouillé et ne peut pas être supprimé.")
        super().perform_destroy(instance)

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def valider(self, request, pk=None):
        cycle = CyclePaie.objects.select_for_update().get(pk=self.get_object().pk)
        if cycle.status != CyclePaie.Statut.BROUILLON:
            return Response({"detail": "Seul un cycle brouillon peut être validé."}, status=status.HTTP_400_BAD_REQUEST)

        bulletins = list(cycle.payslips.select_for_update().all())
        if not bulletins:
            return Response(
                {"detail": "Impossible de valider un cycle de paie sans bulletin."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        cycle.total_gross_cents = sum(b.gross_salary_cents for b in bulletins)
        cycle.total_net_cents = sum(b.net_payable_cents for b in bulletins)
        cycle.total_employer_cost_cents = sum(b.total_employer_cost_cents for b in bulletins)
        cycle.status = CyclePaie.Statut.VALIDE
        cycle.save(update_fields=["status", "total_gross_cents", "total_net_cents", "total_employer_cost_cents"])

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

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def payer(self, request, pk=None):
        cycle = CyclePaie.objects.select_for_update().get(pk=self.get_object().pk)
        if cycle.status != CyclePaie.Statut.VALIDE:
            return Response(
                {"detail": "Seul un cycle validé peut être marqué comme payé."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        bank_account_id = request.data.get("bank_account_id") or cycle.bank_account_id
        if bank_account_id:
            banque = CompteBancaire.objects.filter(entreprise=cycle.entreprise, id=bank_account_id).first()
            if banque is None:
                return Response(
                    {"detail": "Compte bancaire introuvable dans l'entreprise active."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            cycle.bank_account_id = banque.id

        cycle.status = CyclePaie.Statut.PAYE
        cycle.save(update_fields=["status", "bank_account_id"])
        cycle.payslips.update(status=BulletinPaie.Statut.PAYE)

        JournalAudit.enregistrer_scelle(
            entreprise=cycle.entreprise,
            user_id=str(request.user.id),
            user_name=request.user.full_name or request.user.email,
            user_role=request.membre_entreprise.role,
            action=JournalAudit.Action.VALIDATION,
            entity_type="Cycle de paie",
            entity_id=str(cycle.id),
            entity_label=cycle.period_label,
            after_summary=f"Paie marquée payée ({cycle.total_net_cents} centimes nets)",
        )
        return Response(CyclePaieSerializer(cycle).data)


class DemandeCongeViewSet(BaseEntrepriseViewSet):
    queryset = DemandeConge.objects.select_related("employee")
    serializer_class = DemandeCongeSerializer
    permission_classes = [PeutGererTempsEtProjets]
    filterset_fields = ["status", "type", "employee"]

    def perform_destroy(self, instance):
        if instance.status in {DemandeConge.Statut.APPROUVE, DemandeConge.Statut.REFUSE}:
            raise ValidationError("Une demande de congé déjà décidée est verrouillée.")
        super().perform_destroy(instance)

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def approuver(self, request, pk=None):
        if request.membre_entreprise.role not in ROLES_PAIE_RH:
            return Response({"detail": "Rôle insuffisant pour approuver un congé."}, status=status.HTTP_403_FORBIDDEN)
        demande = DemandeConge.objects.select_for_update().get(pk=self.get_object().pk)
        if demande.status != DemandeConge.Statut.EN_ATTENTE:
            return Response(
                {"detail": f"Cette demande ne peut pas être approuvée depuis le statut « {demande.status} »."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        demande.status = DemandeConge.Statut.APPROUVE
        demande.save(update_fields=["status"])
        return Response(DemandeCongeSerializer(demande).data)

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def refuser(self, request, pk=None):
        if request.membre_entreprise.role not in ROLES_PAIE_RH:
            return Response({"detail": "Rôle insuffisant pour refuser un congé."}, status=status.HTTP_403_FORBIDDEN)
        demande = DemandeConge.objects.select_for_update().get(pk=self.get_object().pk)
        if demande.status != DemandeConge.Statut.EN_ATTENTE:
            return Response(
                {"detail": f"Cette demande ne peut pas être refusée depuis le statut « {demande.status} »."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        demande.status = DemandeConge.Statut.REFUSE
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

        Entreprise.objects.select_for_update().get(pk=request.membre_entreprise.entreprise_id)
        projet = Projet.objects.select_for_update().get(pk=self.get_object().pk)

        qs_saisies = SaisieTemps.objects.select_for_update().filter(
            entreprise=projet.entreprise,
            project=projet,
            is_billable=True,
            is_billed=False,
        )

        ids_demandes = request.data.get("time_entry_ids") if isinstance(request.data, dict) else None
        if ids_demandes is not None:
            if not isinstance(ids_demandes, list) or not ids_demandes:
                return Response(
                    {"detail": "La liste time_entry_ids doit contenir au moins un identifiant valide."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            try:
                uuids_demandes = [uuid.UUID(str(val)) for val in ids_demandes]
            except (ValueError, TypeError):
                return Response({"detail": "Identifiant de saisie invalide dans time_entry_ids."}, status=status.HTTP_400_BAD_REQUEST)
            qs_saisies = qs_saisies.filter(id__in=uuids_demandes)

        saisies = list(qs_saisies.order_by("date", "created_at"))
        if not saisies:
            return Response({"detail": "Aucune saisie d'heures facturables en attente."}, status=status.HTTP_400_BAD_REQUEST)

        client = Client.objects.filter(entreprise=projet.entreprise, id=projet.customer_id).first()
        if not client:
            return Response({"detail": "Client du projet introuvable dans l'entreprise active."}, status=status.HTTP_400_BAD_REQUEST)

        prefixe = projet.entreprise.invoice_prefix or "FAC"
        numero = generer_prochain_numero_document_vente(projet.entreprise, prefixe=prefixe)

        try:
            lignes_calculees = [(s, calculer_montant_temps_decimal(s.hours, s.hourly_rate_cents)) for s in saisies]
        except ValueError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)

        total_ht = sum(montant for _, montant in lignes_calculees)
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
        for s, montant in lignes_calculees:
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
        return Response(
            {"invoice_id": str(facture.id), "invoice_number": facture.number, "total_cents": total_ht, "billed_entries": len(saisies)},
            status=status.HTTP_201_CREATED,
        )


class SaisieTempsViewSet(BaseEntrepriseViewSet):
    queryset = SaisieTemps.objects.select_related("project", "employee")
    serializer_class = SaisieTempsSerializer
    permission_classes = [PeutGererTempsEtProjets]
    filterset_fields = ["project", "employee", "is_billable", "is_billed"]

    def perform_destroy(self, instance):
        if instance.is_billed:
            raise ValidationError("Une saisie d'heures déjà facturée est verrouillée et ne peut pas être supprimée.")
        super().perform_destroy(instance)


class TacheInterneViewSet(BaseEntrepriseViewSet):
    queryset = TacheInterne.objects.all()
    serializer_class = TacheInterneSerializer
    permission_classes = [PeutGererTempsEtProjets]
    filterset_fields = ["status", "priority", "linked_type"]
    search_fields = ["title", "description", "assignee_name", "linked_label"]
