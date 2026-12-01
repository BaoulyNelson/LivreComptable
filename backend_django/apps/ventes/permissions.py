from apps.noyau.permissions import ROLES_VENTES, EstMembreEntreprise


class PeutGererVentes(EstMembreEntreprise):
    """Autorise la création et la facturation ventes aux profils commerciaux, caissiers et comptables."""

    roles_autorises = ROLES_VENTES
