// ============================================================================
// PLAN COMPTABLE GÉNÉRAL ADAPTÉ (HAÏTI - PCGH) & RÉGIMES DE TAXES PAR DÉFAUT
// ============================================================================

import type { CompteComptable, TauxTaxe } from '../types/comptabilite';

/** Plan comptable général adapté (Haïti - PCGH). */
export function construirePlanComptableParDefaut(): CompteComptable[] {
  return [
    // Actif - Trésorerie
    { id: 'acc_1110', code: '1110', name: 'Unibank — Compte Courant HTG', type: 'banque_caisse', nature: 'actif', normalBalance: 'debit', currency: 'HTG', isActive: true, isSystem: true },
    { id: 'acc_1120', code: '1120', name: 'Sogebank — Compte Épargne USD', type: 'banque_caisse', nature: 'actif', normalBalance: 'debit', currency: 'USD', isActive: true, isSystem: true },
    { id: 'acc_1130', code: '1130', name: 'Caisse Principale HTG', type: 'banque_caisse', nature: 'actif', normalBalance: 'debit', currency: 'HTG', isActive: true, isSystem: true },
    { id: 'acc_1140', code: '1140', name: 'MonCash Entreprise', type: 'banque_caisse', nature: 'actif', normalBalance: 'debit', currency: 'HTG', isActive: true },
    // Actif - Créances & Stocks
    { id: 'acc_1200', code: '1200', name: 'Clients — Créances commerciales', type: 'creances_clients', nature: 'actif', normalBalance: 'debit', currency: 'HTG', isActive: true, isSystem: true },
    { id: 'acc_1300', code: '1300', name: 'Stocks de marchandises', type: 'stocks', nature: 'actif', normalBalance: 'debit', currency: 'HTG', isActive: true, isSystem: true },
    { id: 'acc_1410', code: '1410', name: 'TCA déductible sur achats', type: 'actif_courant', nature: 'actif', normalBalance: 'debit', currency: 'HTG', isActive: true, isSystem: true },
    { id: 'acc_1420', code: '1420', name: "Retenues à la source subies (crédit d'impôt)", type: 'actif_courant', nature: 'actif', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_1430', code: '1430', name: "Charges constatées d'avance", type: 'actif_courant', nature: 'actif', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_4860', code: '4860', name: "Charges constatées d'avance (étalement)", type: 'actif_courant', nature: 'actif', normalBalance: 'debit', currency: 'HTG', isActive: true },
    // Actif - Immobilisations
    { id: 'acc_1810', code: '1810', name: 'Matériel de transport', type: 'actif_immobilise', nature: 'actif', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_1820', code: '1820', name: 'Matériel informatique & serveurs', type: 'actif_immobilise', nature: 'actif', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_1830', code: '1830', name: 'Équipements industriels & génératrices', type: 'actif_immobilise', nature: 'actif', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_1840', code: '1840', name: 'Mobilier et agencements', type: 'actif_immobilise', nature: 'actif', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_1890', code: '1890', name: 'Amortissements cumulés des immobilisations', type: 'actif_immobilise', nature: 'actif', normalBalance: 'debit', currency: 'HTG', isActive: true, description: "Solde créditeur venant en diminution de l'actif immobilisé" },
    // Passif - Dettes
    { id: 'acc_2100', code: '2100', name: "Fournisseurs — Dettes d'exploitation", type: 'dettes_fournisseurs', nature: 'passif', normalBalance: 'credit', currency: 'HTG', isActive: true, isSystem: true },
    { id: 'acc_2180', code: '2180', name: 'Fournisseurs — Factures non parvenues (réceptions)', type: 'passif_courant', nature: 'passif', normalBalance: 'credit', currency: 'HTG', isActive: true },
    { id: 'acc_2190', code: '2190', name: 'Clients — Avances et acomptes reçus', type: 'passif_courant', nature: 'passif', normalBalance: 'credit', currency: 'HTG', isActive: true },
    { id: 'acc_2310', code: '2310', name: 'Salaires nets à payer', type: 'dettes_fiscales_sociales', nature: 'passif', normalBalance: 'credit', currency: 'HTG', isActive: true },
    { id: 'acc_4280', code: '4280', name: 'Personnel — Notes de frais à rembourser', type: 'dettes_fiscales_sociales', nature: 'passif', normalBalance: 'credit', currency: 'HTG', isActive: true },
    { id: 'acc_2410', code: '2410', name: 'TCA collectée (10 %)', type: 'dettes_fiscales_sociales', nature: 'passif', normalBalance: 'credit', currency: 'HTG', isActive: true, isSystem: true },
    { id: 'acc_2420', code: '2420', name: 'Retenues à la source à reverser (DGI)', type: 'dettes_fiscales_sociales', nature: 'passif', normalBalance: 'credit', currency: 'HTG', isActive: true },
    { id: 'acc_2430', code: '2430', name: 'Impôt sur le revenu (IRI) à reverser', type: 'dettes_fiscales_sociales', nature: 'passif', normalBalance: 'credit', currency: 'HTG', isActive: true },
    { id: 'acc_2440', code: '2440', name: 'Cotisations ONA & OFATMA à payer', type: 'dettes_fiscales_sociales', nature: 'passif', normalBalance: 'credit', currency: 'HTG', isActive: true },
    { id: 'acc_4870', code: '4870', name: "Produits constatés d'avance (étalement)", type: 'passif_courant', nature: 'passif', normalBalance: 'credit', currency: 'HTG', isActive: true },
    { id: 'acc_2510', code: '2510', name: 'Emprunts bancaires à long terme', type: 'passif_non_courant', nature: 'passif', normalBalance: 'credit', currency: 'HTG', isActive: true },
    // Capitaux propres
    { id: 'acc_3100', code: '3100', name: 'Capital social libéré', type: 'capitaux_propres', nature: 'capitaux', normalBalance: 'credit', currency: 'HTG', isActive: true, isSystem: true },
    { id: 'acc_3200', code: '3200', name: 'Réserves & report à nouveau', type: 'capitaux_propres', nature: 'capitaux', normalBalance: 'credit', currency: 'HTG', isActive: true },
    // Produits
    { id: 'acc_4100', code: '4100', name: 'Ventes de marchandises', type: 'produits', nature: 'produits', normalBalance: 'credit', currency: 'HTG', isActive: true, isSystem: true },
    { id: 'acc_4120', code: '4120', name: 'Prestations de services & conseil', type: 'produits', nature: 'produits', normalBalance: 'credit', currency: 'HTG', isActive: true },
    { id: 'acc_4150', code: '4150', name: 'Frais de livraison & ports facturés', type: 'produits', nature: 'produits', normalBalance: 'credit', currency: 'HTG', isActive: true },
    { id: 'acc_4810', code: '4810', name: 'Gains de change réalisés & latents', type: 'produits', nature: 'produits', normalBalance: 'credit', currency: 'HTG', isActive: true },
    { id: 'acc_4820', code: '4820', name: "Produits de cession d'immobilisations", type: 'autres_produits_charges', nature: 'produits', normalBalance: 'credit', currency: 'HTG', isActive: true },
    { id: 'acc_7180', code: '7180', name: "Gains sur ajustements d'inventaire", type: 'autres_produits_charges', nature: 'produits', normalBalance: 'credit', currency: 'HTG', isActive: true },
    // Coût des ventes & Charges
    { id: 'acc_5100', code: '5100', name: 'Coût des marchandises vendues (CMV)', type: 'cout_ventes', nature: 'charges', normalBalance: 'debit', currency: 'HTG', isActive: true, isSystem: true },
    { id: 'acc_6110', code: '6110', name: 'Loyers et charges locatives', type: 'charges_exploitation', nature: 'charges', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_6120', code: '6120', name: 'Électricité, eau & carburant (EDH / Groupe)', type: 'charges_exploitation', nature: 'charges', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_6130', code: '6130', name: 'Télécommunications & internet', type: 'charges_exploitation', nature: 'charges', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_6140', code: '6140', name: 'Fournitures de bureau & papeterie', type: 'charges_exploitation', nature: 'charges', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_6150', code: '6150', name: 'Transport, fret & logistique', type: 'charges_exploitation', nature: 'charges', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_6160', code: '6160', name: 'Entretien, réparations & sécurité', type: 'charges_exploitation', nature: 'charges', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_6170', code: '6170', name: 'Honoraires professionnels & logiciels', type: 'charges_exploitation', nature: 'charges', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_6180', code: '6180', name: 'Marketing, publicité & représentation', type: 'charges_exploitation', nature: 'charges', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_6185', code: '6185', name: "Écarts et pertes d'inventaire", type: 'charges_exploitation', nature: 'charges', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_6410', code: '6410', name: 'Salaires et appointements bruts', type: 'charges_exploitation', nature: 'charges', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_6420', code: '6420', name: 'Charges sociales patronales (ONA / OFATMA)', type: 'charges_exploitation', nature: 'charges', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_6610', code: '6610', name: 'Dotations aux amortissements', type: 'charges_exploitation', nature: 'charges', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_6710', code: '6710', name: 'Frais bancaires et commissions', type: 'charges_financieres', nature: 'charges', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_6810', code: '6810', name: 'Pertes de change', type: 'charges_financieres', nature: 'charges', normalBalance: 'debit', currency: 'HTG', isActive: true },
    { id: 'acc_6820', code: '6820', name: "Pertes sur cessions d'immobilisations", type: 'autres_produits_charges', nature: 'charges', normalBalance: 'debit', currency: 'HTG', isActive: true },
  ];
}

export function construireTaxesParDefaut(): TauxTaxe[] {
  return [
    {
      id: 'tax_tca10',
      code: 'TCA10',
      name: 'TCA 10 % (Standard)',
      ratePercent: 10,
      scope: 'les_deux',
      category: 'tca',
      isCompound: false,
      isWithholding: false,
      collectedAccountId: 'acc_2410',
      deductibleAccountId: 'acc_1410',
      isActive: true,
    },
    {
      id: 'tax_ret2',
      code: 'RET2',
      name: 'Retenue à la source 2 % (DGI)',
      ratePercent: 2,
      scope: 'les_deux',
      category: 'retenue_source',
      isCompound: false,
      isWithholding: true,
      collectedAccountId: 'acc_2420',
      deductibleAccountId: 'acc_1420',
      isActive: true,
    },
    {
      id: 'tax_ret10',
      code: 'RET10',
      name: 'Retenue prestataire non-résident 10 %',
      ratePercent: 10,
      scope: 'achats',
      category: 'retenue_source',
      isCompound: false,
      isWithholding: true,
      collectedAccountId: 'acc_2420',
      deductibleAccountId: 'acc_1420',
      isActive: true,
    },
    {
      id: 'tax_acomp1',
      code: 'ACOMP1',
      name: 'Acompte provisionnel 1 %',
      ratePercent: 1,
      scope: 'achats',
      category: 'acompte',
      isCompound: false,
      isWithholding: false,
      collectedAccountId: 'acc_2420',
      deductibleAccountId: 'acc_1420',
      isActive: true,
    },
    {
      id: 'tax_exo',
      code: 'EXO',
      name: 'Exonéré de TCA (0 %)',
      ratePercent: 0,
      scope: 'les_deux',
      category: 'exonere',
      isCompound: false,
      isWithholding: false,
      collectedAccountId: 'acc_2410',
      deductibleAccountId: 'acc_1410',
      isActive: true,
    },
  ];
}
