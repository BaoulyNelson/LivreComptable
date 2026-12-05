"""Routage racine de l'API ClairLivre (/api/v1/)."""
from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView
from apps.noyau.views import GeoDefaultsView
from apps.noyau.views_assistant import AssistantComptableView


admin.site.site_header = "ClairLivre — Administration"
admin.site.site_title = "ClairLivre Admin"
admin.site.index_title = "Administration générale de la plateforme"


def sante_api(_request):
    return JsonResponse({"service": "clairlivre-django", "statut": "ok"})


urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/v1/sante/", sante_api, name="sante-api"),
    path("api/v1/geo-defaults/", GeoDefaultsView.as_view(), name="geo-defaults"),
    path("api/v1/assistant/question/", AssistantComptableView.as_view(), name="assistant-question"),
    path("api/v1/schema/", SpectacularAPIView.as_view(), name="schema-openapi"),
    path("api/v1/docs/", SpectacularSwaggerView.as_view(url_name="schema-openapi"), name="swagger-ui"),
    path("api/v1/noyau/", include("apps.noyau.urls")),
    path("api/v1/abonnements/", include("apps.noyau.urls_abonnement")),
    path("api/v1/auth/", include("apps.utilisateurs.urls")),
    path("api/v1/comptabilite/", include("apps.comptabilite.urls")),
    path("api/v1/ventes/", include("apps.ventes.urls")),
    path("api/v1/achats/", include("apps.achats.urls")),
    path("api/v1/banque/", include("apps.banque.urls")),
    path("api/v1/paie-projets/", include("apps.paie_projets.urls")),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
