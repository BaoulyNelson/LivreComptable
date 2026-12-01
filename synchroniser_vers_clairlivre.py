#!/usr/bin/env python3
"""
Script de synchronisation intelligente : LivreComptable -> clairLivre.git
Conserve l'arborescence racine de clairLivre.git (apps/, config/, render.yaml,
migrations/, tests) tout en ajoutant les nouveautés React (src/, public/, dist/),
le design actuel et tous les nouveaux modules Django de backend_django/.

Usage :
    python synchroniser_vers_clairlivre.py --cible /chemin/vers/clairLivre
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import subprocess
import sys
from pathlib import Path


SOURCE_RACINE = Path(__file__).resolve().parent
BACKEND_SOURCE = SOURCE_RACINE / "backend_django"

DOSSIERS_FRONTEND = ["src", "public"]
FICHIERS_FRONTEND = [
    "index.html",
    "metadata.json",
    "tsconfig.json",
    "vite.config.ts",
    "server.ts",
]

APPS_DJANGO = [
    "achats",
    "banque",
    "comptabilite",
    "noyau",
    "paie_projets",
    "utilisateurs",
    "ventes",
]

FICHIERS_PROTEGES_APP = {
    "tests.py",
    "validations_dates.py",
}


def copier_arborescence_sans_ecraser_proteges(src_dir: Path, dst_dir: Path, ignores: set[str]) -> int:
    """Copie src_dir -> dst_dir en préservant migrations/, tests.py, etc."""
    compteur = 0
    if not src_dir.exists():
        return compteur
    dst_dir.mkdir(parents=True, exist_ok=True)
    for element in src_dir.iterdir():
        if element.name in ignores or element.name == "__pycache__":
            continue
        cible = dst_dir / element.name
        if element.is_dir():
            if element.name == "migrations":
                continue
            compteur += copier_arborescence_sans_ecraser_proteges(element, cible, ignores)
        else:
            shutil.copy2(element, cible)
            compteur += 1
    return compteur


def synchroniser_frontend(source: Path, cible: Path) -> None:
    # src/ : remplacement complet pour refléter exactement le dernier code React
    src_d = source / "src"
    dst_src = cible / "src"
    if dst_src.exists():
        shutil.rmtree(dst_src)
    if src_d.exists():
        shutil.copytree(src_d, dst_src)
        print("  [OK] Dossier src/ synchronisé")

    # public/ : fusion (ajoute les nouveaux assets sans supprimer favicons / og-cover.png / site.webmanifest)
    pub_s = source / "public"
    pub_d = cible / "public"
    if pub_s.exists():
        copier_arborescence_sans_ecraser_proteges(pub_s, pub_d, set())
        print("  [OK] Dossier public/ fusionné (favicons & og-cover préservés)")

    for nom_fichier in FICHIERS_FRONTEND:
        src_f = source / nom_fichier
        dst_f = cible / nom_fichier
        if not src_f.exists():
            continue
        if nom_fichier == "index.html" and dst_f.exists() and "og-cover.png" in dst_f.read_text(encoding="utf-8"):
            print("  [OK] index.html SEO/OpenGraph de clairLivre préservé")
            continue
        shutil.copy2(src_f, dst_f)
        print(f"  [OK] Fichier {nom_fichier} synchronisé")

    # Fusionner package.json en conservant le build server.js utilisé par render.yaml
    src_pkg = json.loads((source / "package.json").read_text(encoding="utf-8"))
    dst_pkg_path = cible / "package.json"
    if dst_pkg_path.exists():
        dst_pkg = json.loads(dst_pkg_path.read_text(encoding="utf-8"))
    else:
        dst_pkg = {}

    fusion_pkg = dict(src_pkg)
    scripts = dict(src_pkg.get("scripts", {}))
    if "server.js" in dst_pkg.get("scripts", {}).get("build", ""):
        scripts["build"] = dst_pkg["scripts"]["build"]
        scripts["start"] = dst_pkg["scripts"].get("start", "node server.js")
    fusion_pkg["scripts"] = scripts
    dst_pkg_path.write_text(json.dumps(fusion_pkg, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    print("  [OK] package.json fusionné (dépendances + scripts Render préservés)")


def fusionner_noyau_models(src_models: Path, dst_models: Path) -> None:
    """Conserve EspaceSnapshot(owner) + DemandeContact de clairLivre et ajoute les modèles Abonnement."""
    src_text = src_models.read_text(encoding="utf-8")
    dst_text = dst_models.read_text(encoding="utf-8")

    marqueur = "class PlanAbonnement("
    if marqueur in dst_text:
        # Remplacer depuis class PlanAbonnement jusqu'à la fin avec la version à jour
        debut_dst = dst_text.index(marqueur)
        debut_src = src_text.index(marqueur)
        nouveau = dst_text[:debut_dst].rstrip() + "\n\n\n" + src_text[debut_src:].lstrip()
    elif marqueur in src_text:
        debut_src = src_text.index(marqueur)
        nouveau = dst_text.rstrip() + "\n\n\n" + src_text[debut_src:].lstrip()
    else:
        nouveau = dst_text

    # S'assurer que Decimal et validators nécessaires sont importés si PlanAbonnement est ajouté
    for imp in [
        "from decimal import Decimal",
        "from django.core.validators import MinValueValidator",
    ]:
        if imp in src_text and imp not in nouveau:
            nouveau = nouveau.replace("import uuid\n", f"import uuid\n{imp}\n", 1)

    dst_models.write_text(nouveau, encoding="utf-8")


def fusionner_noyau_serializers(src_ser: Path, dst_ser: Path) -> None:
    """Conserve DemandeContactSerializer de clairLivre et importe les serializers Abonnement."""
    src_text = src_ser.read_text(encoding="utf-8")
    dst_text = dst_ser.read_text(encoding="utf-8")

    bloc_import_abo = (
        "from .models import (\n"
        "    AbonnementEntreprise,\n"
        "    HistoriqueAbonnement,\n"
        "    PaiementAbonnement,\n"
        "    PlanAbonnement,\n"
        ")\n"
    )
    if "AbonnementEntreprise" not in dst_text:
        dst_text = dst_text.replace("from rest_framework import serializers\n", f"from rest_framework import serializers\n{bloc_import_abo}", 1)

    marqueur = "class PlanAbonnementSerializer("
    if marqueur in src_text and marqueur not in dst_text:
        debut_src = src_text.index(marqueur)
        dst_text = dst_text.rstrip() + "\n\n\n" + src_text[debut_src:].lstrip()

    dst_ser.write_text(dst_text, encoding="utf-8")


def synchroniser_backend_django(backend_src: Path, cible: Path) -> None:
    # 1. Copier templates/
    src_tpl = backend_src / "templates"
    if src_tpl.exists():
        copier_arborescence_sans_ecraser_proteges(src_tpl, cible / "templates", set())
        print("  [OK] templates/ synchronisé")

    # 2. Copier apps/* tout en protégeant migrations/, tests.py et noyau Render (models/serializers/views)
    for app in APPS_DJANGO:
        src_app = backend_src / "apps" / app
        dst_app = cible / "apps" / app
        if not src_app.exists():
            continue

        if app == "noyau":
            ignores = FICHIERS_PROTEGES_APP | {"models.py", "serializers.py", "views.py"}
            copier_arborescence_sans_ecraser_proteges(src_app, dst_app, ignores)
            fusionner_noyau_models(src_app / "models.py", dst_app / "models.py")
            fusionner_noyau_serializers(src_app / "serializers.py", dst_app / "serializers.py")
            # S'assurer que PlateformeAdminApercuView & PlateformeAdminEntrepriseAbonnementView & PlateformeAdminUtilisateurView existent
            print("  [OK] apps/noyau/ fusionné (DemandeContact, ETag & Abonnements)")
        else:
            copier_arborescence_sans_ecraser_proteges(src_app, dst_app, FICHIERS_PROTEGES_APP)
            print(f"  [OK] apps/{app}/ synchronisé")

    # 3. Mettre à jour requirements.txt en gardant Postgres / WhiteNoise / Gunicorn
    req_path = cible / "requirements.txt"
    if req_path.exists():
        req_text = req_path.read_text(encoding="utf-8")
        ajouts = []
        if "phonenumbers" not in req_text:
            ajouts.append("phonenumbers>=8.13,<9.0")
        if ajouts:
            req_path.write_text(req_text.rstrip() + "\n" + "\n".join(ajouts) + "\n", encoding="utf-8")
            print("  [OK] requirements.txt mis à jour (phonenumbers ajouté)")

    # 4. Mettre à jour config/settings.py en conservant Render (dj_database_url, WhiteNoise, dist/)
    settings_path = cible / "config" / "settings.py"
    if settings_path.exists():
        st = settings_path.read_text(encoding="utf-8")
        st = st.replace('"DIRS": [],', '"DIRS": [BASE_DIR / "templates"],')
        if "plateforme_admin_branding" not in st:
            st = st.replace(
                '"django.contrib.messages.context_processors.messages",',
                '"django.contrib.messages.context_processors.messages",\n                "apps.noyau.context_processors.plateforme_admin_branding",',
            )
        if "GOOGLE_CLIENT_ID =" not in st and "GOOGLE_OAUTH_CLIENT_ID =" in st:
            st = st.replace(
                'GOOGLE_OAUTH_CLIENT_ID = os.environ.get("GOOGLE_OAUTH_CLIENT_ID", "")',
                'GOOGLE_OAUTH_CLIENT_ID = os.environ.get("GOOGLE_OAUTH_CLIENT_ID", "")\nGOOGLE_CLIENT_ID = os.environ.get("GOOGLE_CLIENT_ID") or GOOGLE_OAUTH_CLIENT_ID',
            )
        if "SMS_PROVIDER =" not in st:
            bloc_extra = '''

# Authentification par téléphone, OTP SMS & Abonnements
DEFAULT_PHONE_REGION = (os.environ.get("DEFAULT_PHONE_REGION") or "HT").strip().upper()
SMS_PROVIDER = (os.environ.get("SMS_PROVIDER") or ("console" if DEBUG else "")).strip().lower()
OTP_HMAC_SECRET = os.environ.get("OTP_HMAC_SECRET") or SECRET_KEY
OTP_TTL_SECONDS = int(os.environ.get("OTP_TTL_SECONDS", "300"))
OTP_MAX_ATTEMPTS = int(os.environ.get("OTP_MAX_ATTEMPTS", "5"))
OTP_RESEND_COOLDOWN_SECONDS = int(os.environ.get("OTP_RESEND_COOLDOWN_SECONDS", "60"))
SMS_RATE_LIMIT_PHONE_15M = int(os.environ.get("SMS_RATE_LIMIT_PHONE_15M", "5"))
SMS_RATE_LIMIT_IP_15M = int(os.environ.get("SMS_RATE_LIMIT_IP_15M", "10"))
AUTH_RATE_LIMIT_IP_15M = int(os.environ.get("AUTH_RATE_LIMIT_IP_15M", "20"))
AUTH_RATE_LIMIT_IDENT_15M = int(os.environ.get("AUTH_RATE_LIMIT_IDENT_15M", "10"))

TWILIO_ACCOUNT_SID = os.environ.get("TWILIO_ACCOUNT_SID", "").strip()
TWILIO_AUTH_TOKEN = os.environ.get("TWILIO_AUTH_TOKEN", "").strip()
TWILIO_FROM_NUMBER = os.environ.get("TWILIO_FROM_NUMBER", "").strip()

VONAGE_API_KEY = os.environ.get("VONAGE_API_KEY", "").strip()
VONAGE_API_SECRET = os.environ.get("VONAGE_API_SECRET", "").strip()
VONAGE_FROM_NAME = os.environ.get("VONAGE_FROM_NAME", "ClairLivre").strip()

SMS_WEBHOOK_URL = os.environ.get("SMS_WEBHOOK_URL", "").strip()
SMS_WEBHOOK_BEARER_TOKEN = os.environ.get("SMS_WEBHOOK_BEARER_TOKEN", "").strip()

CLAIRLIVRE_PRO_MONTHLY_PRICE_CENTS = max(0, int(os.environ.get("CLAIRLIVRE_PRO_MONTHLY_PRICE_CENTS", "0") or "0"))
CLAIRLIVRE_PRO_ANNUAL_PRICE_CENTS = max(0, int(os.environ.get("CLAIRLIVRE_PRO_ANNUAL_PRICE_CENTS", "0") or "0"))
PAYMENT_GATEWAY = (os.environ.get("PAYMENT_GATEWAY") or "non_configuree").strip().lower()
PAYMENT_WEBHOOK_SECRET = os.environ.get("PAYMENT_WEBHOOK_SECRET", "").strip()
PAYMENT_CHECKOUT_BASE_URL = os.environ.get("PAYMENT_CHECKOUT_BASE_URL", "").strip()
ALLOW_DEV_PAYMENT_SIMULATION = _env_bool("ALLOW_DEV_PAYMENT_SIMULATION", default=DEBUG) and DEBUG
'''
            st = st.rstrip() + "\n" + bloc_extra
        settings_path.write_text(st, encoding="utf-8")
        print("  [OK] config/settings.py fusionné (Render + templates + SMS/Abonnements)")

    # 5. Mettre à jour config/urls.py en conservant frontend_app & SPA fallback
    urls_path = cible / "config" / "urls.py"
    if urls_path.exists():
        ut = urls_path.read_text(encoding="utf-8")
        if "apps.noyau.urls_abonnement" not in ut:
            ut = ut.replace(
                'path("api/v1/noyau/", include("apps.noyau.urls")),',
                'path("api/v1/noyau/", include("apps.noyau.urls")),\n    path("api/v1/abonnements/", include("apps.noyau.urls_abonnement")),',
            )
        if "admin.site.site_header" not in ut:
            ut = ut.replace(
                "urlpatterns = [",
                'admin.site.site_header = "ClairLivre — Administration"\n'
                'admin.site.site_title = "ClairLivre Admin"\n'
                'admin.site.index_title = "Administration générale de la plateforme"\n\n'
                "urlpatterns = [",
            )
        urls_path.write_text(ut, encoding="utf-8")
        print("  [OK] config/urls.py fusionné (/api/v1/abonnements/ + SPA Render conservée)")


def executer_etapes_post_sync(cible: Path, skip_build: bool) -> None:
    # Vérifier la syntaxe Python de tous les fichiers Django
    py_files = [str(p) for p in (cible / "apps").rglob("*.py")] + [str(p) for p in (cible / "config").rglob("*.py")]
    subprocess.run([sys.executable, "-m", "py_compile", *py_files], check=True)
    print("  [OK] Syntaxe Python vérifiée (py_compile)")

    if not skip_build and (cible / "package.json").exists():
        npm_bin = shutil.which("npm")
        if npm_bin:
            print("  [...] Compilation frontend (npm install && npm run build)...")
            subprocess.run([npm_bin, "install"], cwd=str(cible), check=True)
            subprocess.run([npm_bin, "run", "build"], cwd=str(cible), check=True)
            print("  [OK] Build frontend dist/ régénéré")


def main() -> int:
    parser = argparse.ArgumentParser(description="Synchronise LivreComptable -> clairLivre en gardant son arborescence.")
    parser.add_argument("--cible", required=True, help="Chemin local vers le dépôt cloné clairLivre")
    parser.add_argument("--skip-build", action="store_true", help="Ignorer npm install / npm run build")
    args = parser.parse_args()

    cible = Path(args.cible).resolve()
    if not (cible / "manage.py").exists() or not (cible / "config").exists():
        print(f"Erreur : {cible} ne ressemble pas à la racine de clairLivre.git", file=sys.stderr)
        return 1

    print(f"Synchronisation {SOURCE_RACINE} -> {cible}")
    synchroniser_frontend(SOURCE_RACINE, cible)
    synchroniser_backend_django(BACKEND_SOURCE, cible)
    executer_etapes_post_sync(cible, args.skip_build)

    print("\nSynchronisation terminée avec succès !")
    print("Prochaines commandes dans le dossier clairLivre :")
    print("  python manage.py makemigrations")
    print("  python manage.py check")
    print("  git status && git add . && git commit -m 'Sync design + QBO Advanced + abonnements' && git push")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
