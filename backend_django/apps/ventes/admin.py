"""Interface Django Admin pour les ventes : clients, catalogue produits, stocks, factures et encaissements."""
from django.contrib import admin
from .models import (
    Client,
    DocumentVente,
    EncaissementClient,
    LigneDocumentVente,
    MouvementStock,
    Produit,
)


class LigneDocumentVenteInline(admin.TabularInline):
    model = LigneDocumentVente
    extra = 0
    fields = ("product", "description", "quantity", "unit_price_cents", "discount_percent", "subtotal_cents", "tax_cents", "total_cents")


@admin.register(Client)
class ClientAdmin(admin.ModelAdmin):
    list_display = ("code", "name", "company_name", "entreprise", "email", "phone", "city", "currency", "is_active")
    list_filter = ("category", "currency", "is_active")
    search_fields = ("code", "name", "company_name", "email", "nif", "entreprise__name")


@admin.register(Produit)
class ProduitAdmin(admin.ModelAdmin):
    list_display = ("sku", "name", "entreprise", "type", "category", "sale_price_cents", "stock_qty", "track_inventory", "is_active")
    list_filter = ("type", "track_inventory", "is_active")
    search_fields = ("sku", "name", "category", "entreprise__name")


@admin.register(MouvementStock)
class MouvementStockAdmin(admin.ModelAdmin):
    list_display = ("date", "entreprise", "product", "type", "qty", "unit_cost_cents", "total_cost_cents", "reference")
    list_filter = ("type",)
    search_fields = ("product__sku", "product__name", "reference", "reason", "entreprise__name")


@admin.register(DocumentVente)
class DocumentVenteAdmin(admin.ModelAdmin):
    list_display = ("number", "type", "entreprise", "customer", "date", "due_date", "total_cents", "paid_cents", "currency", "status")
    list_filter = ("type", "status", "currency", "template_style", "is_recurring")
    search_fields = ("number", "customer__name", "entreprise__name")
    readonly_fields = ("id", "share_token", "created_at")
    inlines = [LigneDocumentVenteInline]


@admin.register(LigneDocumentVente)
class LigneDocumentVenteAdmin(admin.ModelAdmin):
    list_display = ("document", "description", "quantity", "unit_price_cents", "total_cents")
    search_fields = ("document__number", "description")


@admin.register(EncaissementClient)
class EncaissementClientAdmin(admin.ModelAdmin):
    list_display = ("number", "entreprise", "customer", "date", "method", "amount_cents", "currency", "is_deposit")
    list_filter = ("method", "currency", "is_deposit")
    search_fields = ("number", "customer__name", "reference", "entreprise__name")
