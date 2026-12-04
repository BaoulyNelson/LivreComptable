"""Vues DRF ventes : clients, produits, stocks, facturation et conversion devis -> facture."""
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.response import Response

from apps.noyau.models import Entreprise, JournalAudit
from apps.noyau.views import BaseEntrepriseViewSet
from .models import (
    AvisClient,
    Client,
    ContratClient,
    DocumentVente,
    EncaissementClient,
    LigneDocumentVente,
    MouvementStock,
    OpportuniteCrm,
    Produit,
)
from .permissions import PeutGererVentes
from .services import generer_prochain_numero_document_vente
from .serializers import (
    AvisClientSerializer,
    ClientSerializer,
    ContratClientSerializer,
    DocumentVenteSerializer,
    EncaissementClientSerializer,
    MouvementStockSerializer,
    OpportuniteCrmSerializer,
    ProduitSerializer,
)


class ClientViewSet(BaseEntrepriseViewSet):
    queryset = Client.objects.all()
    serializer_class = ClientSerializer
    permission_classes = [PeutGererVentes]
    search_fields = ["code", "name", "company_name", "email", "nif"]


class ProduitViewSet(BaseEntrepriseViewSet):
    queryset = Produit.objects.all()
    serializer_class = ProduitSerializer
    permission_classes = [PeutGererVentes]
    search_fields = ["sku", "name", "category"]


class MouvementStockViewSet(BaseEntrepriseViewSet):
    queryset = MouvementStock.objects.select_related("product")
    serializer_class = MouvementStockSerializer
    permission_classes = [PeutGererVentes]


class DocumentVenteViewSet(BaseEntrepriseViewSet):
    queryset = DocumentVente.objects.select_related("customer").prefetch_related("lines")
    serializer_class = DocumentVenteSerializer
    permission_classes = [PeutGererVentes]
    filterset_fields = ["type", "status", "customer", "currency"]
    search_fields = ["number", "customer__name"]

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def convertir_en_facture(self, request, pk=None):
        Entreprise.objects.select_for_update().get(pk=request.membre_entreprise.entreprise_id)
        source = DocumentVente.objects.select_for_update().get(pk=self.get_object().pk)
        if source.type not in (
            DocumentVente.TypeDocument.DEVIS,
            DocumentVente.TypeDocument.PREFACTURE,
            DocumentVente.TypeDocument.COMMANDE,
        ):
            return Response(
                {"detail": "Seuls les devis, préfactures et commandes clients peuvent être convertis en facture."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if source.status == DocumentVente.Statut.CONVERTI:
            return Response({"detail": "Ce document a déjà été converti."}, status=status.HTTP_400_BAD_REQUEST)

        entreprise = source.entreprise
        prefixe = entreprise.invoice_prefix or "FAC"
        numero_facture = generer_prochain_numero_document_vente(entreprise, prefixe=prefixe)

        facture = DocumentVente.objects.create(
            entreprise=entreprise,
            type=DocumentVente.TypeDocument.FACTURE,
            number=numero_facture,
            customer=source.customer,
            date=timezone.localdate(),
            due_date=timezone.localdate(),
            currency=source.currency,
            exchange_rate=source.exchange_rate,
            shipping_cents=source.shipping_cents,
            deposit_applied_cents=source.deposit_applied_cents,
            subtotal_cents=source.subtotal_cents,
            discount_total_cents=source.discount_total_cents,
            tax_total_cents=source.tax_total_cents,
            withholding_cents=source.withholding_cents,
            total_cents=source.total_cents,
            paid_cents=0,
            status=DocumentVente.Statut.ENVOYEE,
            notes=source.notes,
            legal_mentions=source.legal_mentions,
            template_style=source.template_style,
            location_id=source.location_id,
            cost_center_id=source.cost_center_id,
            custom_fields=source.custom_fields,
            converted_from_id=source.id,
        )
        for ligne in source.lines.all():
            LigneDocumentVente.objects.create(
                document=facture,
                product=ligne.product,
                description=ligne.description,
                quantity=ligne.quantity,
                unit_price_cents=ligne.unit_price_cents,
                discount_percent=ligne.discount_percent,
                tax_rate_id=ligne.tax_rate_id,
                account_id=ligne.account_id,
                cost_center_id=ligne.cost_center_id,
                location_id=ligne.location_id,
                project_id=ligne.project_id,
                billable_customer_id=ligne.billable_customer_id,
                subtotal_cents=ligne.subtotal_cents,
                tax_cents=ligne.tax_cents,
                total_cents=ligne.total_cents,
            )
        source.status = DocumentVente.Statut.CONVERTI
        source.save(update_fields=["status"])

        JournalAudit.enregistrer_scelle(
            entreprise=entreprise,
            user_id=str(request.user.id),
            user_name=request.user.full_name or request.user.email,
            user_role=request.membre_entreprise.role,
            action=JournalAudit.Action.CREATION,
            entity_type="Facture client",
            entity_id=str(facture.id),
            entity_label=facture.number,
            after_summary=f"Convertie depuis {source.number}",
        )
        return Response(DocumentVenteSerializer(facture).data, status=status.HTTP_201_CREATED)


class EncaissementClientViewSet(BaseEntrepriseViewSet):
    queryset = EncaissementClient.objects.select_related("customer")
    serializer_class = EncaissementClientSerializer
    permission_classes = [PeutGererVentes]
    filterset_fields = ["customer", "method", "currency"]


class OpportuniteCrmViewSet(BaseEntrepriseViewSet):
    queryset = OpportuniteCrm.objects.select_related("customer")
    serializer_class = OpportuniteCrmSerializer
    permission_classes = [PeutGererVentes]
    filterset_fields = ["stage", "customer", "currency"]
    search_fields = ["code", "title", "prospect_name", "customer__name"]

    @action(detail=True, methods=["post"])
    @transaction.atomic
    def convertir_en_devis(self, request, pk=None):
        Entreprise.objects.select_for_update().get(pk=request.membre_entreprise.entreprise_id)
        opp = OpportuniteCrm.objects.select_for_update().get(pk=self.get_object().pk)
        entreprise = opp.entreprise
        client = opp.customer or Client.objects.filter(entreprise=entreprise).first()
        if not client:
            return Response({"detail": "Aucun client disponible pour créer le devis."}, status=status.HTTP_400_BAD_REQUEST)

        prefixe = entreprise.quote_prefix or "DEV"
        numero = generer_prochain_numero_document_vente(entreprise, prefixe=prefixe)

        devis = DocumentVente.objects.create(
            entreprise=entreprise,
            type=DocumentVente.TypeDocument.DEVIS,
            number=numero,
            customer=client,
            date=timezone.localdate(),
            due_date=opp.expected_close_date or timezone.localdate(),
            currency=opp.currency or client.currency,
            subtotal_cents=opp.estimated_amount_cents,
            total_cents=opp.estimated_amount_cents,
            status=DocumentVente.Statut.ENVOYEE,
            notes=opp.notes or f"Devis issu de l'opportunité CRM : {opp.title}",
        )
        LigneDocumentVente.objects.create(
            document=devis,
            description=opp.title,
            quantity=1,
            unit_price_cents=opp.estimated_amount_cents,
            subtotal_cents=opp.estimated_amount_cents,
            total_cents=opp.estimated_amount_cents,
        )
        opp.converted_doc_id = devis.id
        if opp.stage in (OpportuniteCrm.Etape.PROSPECT, OpportuniteCrm.Etape.QUALIFICATION):
            opp.stage = OpportuniteCrm.Etape.OFFRE_ENVOYEE
        opp.save(update_fields=["converted_doc_id", "stage"])
        return Response(DocumentVenteSerializer(devis).data, status=status.HTTP_201_CREATED)


class ContratClientViewSet(BaseEntrepriseViewSet):
    queryset = ContratClient.objects.select_related("customer")
    serializer_class = ContratClientSerializer
    permission_classes = [PeutGererVentes]
    filterset_fields = ["status", "billing_frequency", "customer"]
    search_fields = ["number", "title", "customer__name"]


class AvisClientViewSet(BaseEntrepriseViewSet):
    queryset = AvisClient.objects.select_related("customer")
    serializer_class = AvisClientSerializer
    permission_classes = [PeutGererVentes]
    filterset_fields = ["customer", "is_published", "source"]
    search_fields = ["customer_name", "comment"]
