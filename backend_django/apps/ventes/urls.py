from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AvisClientViewSet,
    ClientViewSet,
    ContratClientViewSet,
    DocumentVenteViewSet,
    EncaissementClientViewSet,
    MouvementStockViewSet,
    OpportuniteCrmViewSet,
    ProduitViewSet,
)

router = DefaultRouter()
router.register("clients", ClientViewSet, basename="clients")
router.register("produits", ProduitViewSet, basename="produits")
router.register("mouvements-stock", MouvementStockViewSet, basename="mouvements-stock")
router.register("documents", DocumentVenteViewSet, basename="documents-vente")
router.register("encaissements", EncaissementClientViewSet, basename="encaissements")
router.register("opportunites", OpportuniteCrmViewSet, basename="opportunites-crm")
router.register("contrats", ContratClientViewSet, basename="contrats-clients")
router.register("avis", AvisClientViewSet, basename="avis-clients")

urlpatterns = [path("", include(router.urls))]
