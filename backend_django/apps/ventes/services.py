"""Services métier partagés des ventes et de la facturation (numérotation sans collision, calculs Decimal)."""
import re
from decimal import Decimal, ROUND_HALF_UP
from typing import Iterable


def selectionner_prochain_numero_libre(prefixe: str, annee: int, numeros_existants: Iterable[str]) -> str:
    """Calcule le prochain numéro de document libre sans dépendre de count() + 1."""
    pref = (prefixe or "FAC").strip() or "FAC"
    motif = re.compile(rf"^{re.escape(pref)}-{annee}-(\d+)$")
    existants = set()
    max_seq = 0
    for num in numeros_existants:
        if not num:
            continue
        existants.add(num)
        corresp = motif.match(num)
        if corresp:
            val = int(corresp.group(1))
            if val > max_seq:
                max_seq = val

    suivant = max_seq + 1
    while True:
        candidat = f"{pref}-{annee}-{suivant:04d}"
        if candidat not in existants:
            return candidat
        suivant += 1


def calculer_montant_temps_decimal(hours, hourly_rate_cents: int) -> int:
    """Calcule les centimes d'une saisie d'heures en arithmétique Decimal exacte (ROUND_HALF_UP)."""
    heures_dec = Decimal(str(hours))
    taux_dec = Decimal(str(hourly_rate_cents))
    if heures_dec <= 0:
        raise ValueError("Le nombre d'heures facturable doit être strictement positif.")
    if taux_dec < 0:
        raise ValueError("Le taux horaire ne peut pas être négatif.")
    return int((heures_dec * taux_dec).quantize(Decimal("1"), rounding=ROUND_HALF_UP))


def generer_prochain_numero_document_vente(entreprise, prefixe: str | None = None, annee: int | None = None) -> str:
    """Verrouille l'entreprise et génère le prochain numéro DocumentVente libre (transaction.atomic requis)."""
    from django.utils import timezone
    from apps.noyau.models import Entreprise
    from apps.ventes.models import DocumentVente

    Entreprise.objects.select_for_update().get(pk=entreprise.pk)
    pref = (prefixe or entreprise.invoice_prefix or "FAC").strip() or "FAC"
    an = annee or timezone.localdate().year
    motif_prefixe = f"{pref}-{an}-"
    existants = DocumentVente.objects.filter(
        entreprise=entreprise,
        number__startswith=motif_prefixe,
    ).values_list("number", flat=True)
    return selectionner_prochain_numero_libre(pref, an, existants)
