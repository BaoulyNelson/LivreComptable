from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    ClientViewSet,
    DocumentVenteViewSet,
    EncaissementClientViewSet,
    MouvementStockViewSet,
    ProduitViewSet,
)

router = DefaultRouter()
router.register("clients", ClientViewSet, basename="clients")
router.register("produits", ProduitViewSet, basename="produits")
router.register("mouvements-stock", MouvementStockViewSet, basename="mouvements-stock")
router.register("documents", DocumentVenteViewSet, basename="documents-vente")
router.register("encaissements", EncaissementClientViewSet, basename="encaissements")

urlpatterns = [path("", include(router.urls))]
