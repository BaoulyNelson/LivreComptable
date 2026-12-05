from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (
    CentreCoutViewSet,
    DeclarationTaxeViewSet,
    DemandeContactView,
    EntrepotViewSet,
    EntrepriseActiveView,
    EntrepriseViewSet,
    EtablissementViewSet,
    GeoDefaultsView,
    IntegrationExterneViewSet,
    JournalAuditViewSet,
    PeriodeFiscaleViewSet,
    PermissionsRoleView,
    PieceJointeViewSet,
    PlateformeConfigView,
    RapportPlanifieViewSet,
    RegleAutomatisationViewSet,
    TauxChangeViewSet,
    TauxTaxeViewSet,
)
from .views_plateforme_admin import (
    PlateformeAdminApercuView,
    PlateformeAdminEntrepriseAbonnementView,
    PlateformeAdminMonProfilView,
    PlateformeAdminUtilisateurView,
)

router = DefaultRouter()
router.register("entreprises", EntrepriseViewSet, basename="entreprise")
router.register("etablissements", EtablissementViewSet, basename="etablissement")
router.register("entrepots", EntrepotViewSet, basename="entrepot")
router.register("centres-couts", CentreCoutViewSet, basename="centre-cout")
router.register("taux-change", TauxChangeViewSet, basename="taux-change")
router.register("periodes-fiscales", PeriodeFiscaleViewSet, basename="periode-fiscale")
router.register("taxes", TauxTaxeViewSet, basename="taxe")
router.register("declarations-taxes", DeclarationTaxeViewSet, basename="declaration-taxe")
router.register("journal-audit", JournalAuditViewSet, basename="journal-audit")
router.register("pieces-jointes", PieceJointeViewSet, basename="piece-jointe")
router.register("rapports-planifies", RapportPlanifieViewSet, basename="rapport-planifie")
router.register("integrations", IntegrationExterneViewSet, basename="integration")
router.register("regles-automatisation", RegleAutomatisationViewSet, basename="regle-automatisation")

urlpatterns = [
    path("geo-defaults/", GeoDefaultsView.as_view(), name="noyau-geo-defaults"),
    path("contact/", DemandeContactView.as_view(), name="noyau-contact"),
    path("permissions/", PermissionsRoleView.as_view(), name="noyau-permissions"),
    path("plateforme/", PlateformeConfigView.as_view(), name="plateforme-config"),
    path("plateforme-admin/apercu/", PlateformeAdminApercuView.as_view(), name="plateforme-admin-apercu"),
    path(
        "plateforme-admin/entreprises/<uuid:company_id>/abonnement/",
        PlateformeAdminEntrepriseAbonnementView.as_view(),
        name="plateforme-admin-entreprise-abonnement",
    ),
    path(
        "plateforme-admin/utilisateurs/<uuid:user_id>/",
        PlateformeAdminUtilisateurView.as_view(),
        name="plateforme-admin-utilisateur",
    ),
    path(
        "plateforme-admin/mon-profil/",
        PlateformeAdminMonProfilView.as_view(),
        name="plateforme-admin-mon-profil",
    ),
    path("entreprise-active/", EntrepriseActiveView.as_view(), name="entreprise-active"),
    path("", include(router.urls)),
]
