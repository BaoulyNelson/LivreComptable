from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    CyclePaieViewSet,
    DemandeCongeViewSet,
    EmployeViewSet,
    ProjetViewSet,
    SaisieTempsViewSet,
)

router = DefaultRouter()
router.register("employes", EmployeViewSet, basename="employes")
router.register("cycles-paie", CyclePaieViewSet, basename="cycles-paie")
router.register("conges", DemandeCongeViewSet, basename="conges")
router.register("projets", ProjetViewSet, basename="projets")
router.register("saisies-temps", SaisieTempsViewSet, basename="saisies-temps")

urlpatterns = [path("", include(router.urls))]
