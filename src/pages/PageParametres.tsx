// ============================================================================
// MODULE 3.14 — PARAMÉTRAGE DE LA PLATEFORME, IDENTITÉ VISUELLE & ENTREPRISE
// ============================================================================

import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  Check,
  CreditCard,
  Globe,
  Moon,
  Palette,
  RotateCcw,
  ShieldCheck,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  BoutonPrincipal,
  BoutonSecondaire,
  Carte,
  EntetePage,
  OngletsSegmentes,
} from '../composants/interface/ComposantsCommuns';
import { utiliserMagasinApplication } from '../etat/magasinApplication';
import { obtenirInfoQuotaStockage } from '../services/serviceDonnees';
import type { CodeDevise, MethodeValorisationStock, ParametresEntreprise } from '../types/comptabilite';
import { estimerTailleDataUrlKo, preparerLogoDataUrl } from '../utilitaires/imageProfil';

const COULEURS_MARQUE = [
  { hex: '#059669', nom: 'Émeraude', pastille: 'bg-emerald-600' },
  { hex: '#2563EB', nom: 'Cobalt', pastille: 'bg-blue-600' },
  { hex: '#0F172A', nom: 'Ardoise', pastille: 'bg-slate-900' },
  { hex: '#4F46E5', nom: 'Indigo', pastille: 'bg-indigo-600' },
  { hex: '#D97706', nom: 'Ambre', pastille: 'bg-amber-600' },
  { hex: '#E11D48', nom: 'Carmin', pastille: 'bg-rose-600' },
];

export function PageParametres() {
  const {
    workspace,
    obtenirEntrepriseActive,
    obtenirConfigPlateforme,
    mettreAJourParametresEntreprise,
    mettreAJourConfigPlateforme,
    reinitialiserConfigPlateforme,
    reinitialiserDonneesDemo,
    basculerModeSombre,
    afficherAccueilPublic,
    definirRoute,
    afficherNotification,
  } = utiliserMagasinApplication();

  const company = obtenirEntrepriseActive();
  const plateforme = obtenirConfigPlateforme();
  const quotaInfo = obtenirInfoQuotaStockage(workspace);

  const [onglet, setOnglet] = useState<'plateforme' | 'entreprise' | 'systeme'>('plateforme');

  // --- État configuration plateforme ---
  const inputLogoPlateformeRef = useRef<HTMLInputElement | null>(null);
  const [platformName, setPlatformName] = useState(plateforme.platformName);
  const [tagline, setTagline] = useState(plateforme.tagline);
  const [description, setDescription] = useState(plateforme.description);
  const [accentColor, setAccentColor] = useState(plateforme.accentColor);
  const [supportEmail, setSupportEmail] = useState(plateforme.supportEmail);
  const [supportPhone, setSupportPhone] = useState(plateforme.supportPhone);
  const [cityCountry, setCityCountry] = useState(plateforme.cityCountry);
  const [defaultCurrency, setDefaultCurrency] = useState<CodeDevise>(plateforme.defaultCurrency);
  const [copyrightText, setCopyrightText] = useState(plateforme.copyrightText);
  const [legalNotice, setLegalNotice] = useState(plateforme.legalNotice);
  const [maintenanceNotice, setMaintenanceNotice] = useState(plateforme.maintenanceNotice || '');
  const [allowPublicSignup, setAllowPublicSignup] = useState(plateforme.allowPublicSignup);
  const [traitementLogoPlateforme, setTraitementLogoPlateforme] = useState(false);

  // --- État configuration entreprise active ---
  const inputLogoEntrepriseRef = useRef<HTMLInputElement | null>(null);
  const [name, setName] = useState(company.settings.name);
  const [sector, setSector] = useState<ParametresEntreprise['sector']>(company.settings.sector);
  const [country, setCountry] = useState(company.settings.country);
  const [city, setCity] = useState(company.settings.city);
  const [address, setAddress] = useState(company.settings.address);
  const [phone, setPhone] = useState(company.settings.phone);
  const [email, setEmail] = useState(company.settings.email);
  const [nif, setNif] = useState(company.settings.nif);
  const [registreCommerce, setRegistreCommerce] = useState(company.settings.registreCommerce);
  const [primaryCurrency, setPrimaryCurrency] = useState<CodeDevise>(company.settings.primaryCurrency);
  const [costingMethod, setCostingMethod] = useState<MethodeValorisationStock>(company.settings.costingMethod);
  const [invoicePrefix, setInvoicePrefix] = useState(company.settings.invoicePrefix);
  const [quotePrefix, setQuotePrefix] = useState(company.settings.quotePrefix);
  const [billPrefix, setBillPrefix] = useState(company.settings.billPrefix);
  const [threshold, setThreshold] = useState(String(company.settings.expenseApprovalThresholdCents / 100));
  const [terms, setTerms] = useState(company.settings.defaultInvoiceTerms);
  const [legalMentions, setLegalMentions] = useState(company.settings.defaultLegalMentions);
  const [traitementLogoEntreprise, setTraitementLogoEntreprise] = useState(false);

  useEffect(() => {
    setPlatformName(plateforme.platformName);
    setTagline(plateforme.tagline);
    setDescription(plateforme.description);
    setAccentColor(plateforme.accentColor);
    setSupportEmail(plateforme.supportEmail);
    setSupportPhone(plateforme.supportPhone);
    setCityCountry(plateforme.cityCountry);
    setDefaultCurrency(plateforme.defaultCurrency);
    setCopyrightText(plateforme.copyrightText);
    setLegalNotice(plateforme.legalNotice);
    setMaintenanceNotice(plateforme.maintenanceNotice || '');
    setAllowPublicSignup(plateforme.allowPublicSignup);
  }, [plateforme]);

  useEffect(() => {
    setName(company.settings.name);
    setSector(company.settings.sector);
    setCountry(company.settings.country);
    setCity(company.settings.city);
    setAddress(company.settings.address);
    setPhone(company.settings.phone);
    setEmail(company.settings.email);
    setNif(company.settings.nif);
    setRegistreCommerce(company.settings.registreCommerce);
    setPrimaryCurrency(company.settings.primaryCurrency);
    setCostingMethod(company.settings.costingMethod);
    setInvoicePrefix(company.settings.invoicePrefix);
    setQuotePrefix(company.settings.quotePrefix);
    setBillPrefix(company.settings.billPrefix);
    setThreshold(String(company.settings.expenseApprovalThresholdCents / 100));
    setTerms(company.settings.defaultInvoiceTerms);
    setLegalMentions(company.settings.defaultLegalMentions);
  }, [company.settings.id]);

  const televerserLogoPlateforme = async (fichier: File) => {
    setTraitementLogoPlateforme(true);
    try {
      const logoDataUrl = await preparerLogoDataUrl(fichier);
      mettreAJourConfigPlateforme({ logoDataUrl });
    } catch (err) {
      afficherNotification({
        title: 'Logo plateforme refusé',
        description: err instanceof Error ? err.message : 'Erreur lors du traitement du logo.',
        variant: 'erreur',
      });
    } finally {
      setTraitementLogoPlateforme(false);
      if (inputLogoPlateformeRef.current) inputLogoPlateformeRef.current.value = '';
    }
  };

  const televerserLogoEntreprise = async (fichier: File) => {
    setTraitementLogoEntreprise(true);
    try {
      const logoDataUrl = await preparerLogoDataUrl(fichier);
      mettreAJourParametresEntreprise({ logoDataUrl });
    } catch (err) {
      afficherNotification({
        title: 'Logo entreprise refusé',
        description: err instanceof Error ? err.message : 'Erreur lors du traitement du logo.',
        variant: 'erreur',
      });
    } finally {
      setTraitementLogoEntreprise(false);
      if (inputLogoEntrepriseRef.current) inputLogoEntrepriseRef.current.value = '';
    }
  };

  const sauvegarderPlateforme = (e: React.FormEvent) => {
    e.preventDefault();
    if (!platformName.trim()) {
      afficherNotification({
        title: 'Nom de plateforme requis',
        description: 'Veuillez indiquer le nom affiché dans la barre latérale et le pied de page.',
        variant: 'erreur',
      });
      return;
    }
    mettreAJourConfigPlateforme({
      platformName: platformName.trim(),
      tagline: tagline.trim() || "Comptabilité & gestion d'entreprise",
      description: description.trim(),
      accentColor,
      supportEmail: supportEmail.trim() || 'contact@clairlivre.ht',
      supportPhone: supportPhone.trim(),
      cityCountry: cityCountry.trim(),
      defaultCurrency,
      copyrightText: copyrightText.trim() || `© 2026 ${platformName.trim()}. Tous droits réservés.`,
      legalNotice: legalNotice.trim(),
      maintenanceNotice: maintenanceNotice.trim() || undefined,
      allowPublicSignup,
    });
  };

  const sauvegarderEntreprise = (e: React.FormEvent) => {
    e.preventDefault();
    mettreAJourParametresEntreprise({
      name: name.trim(),
      sector,
      country: country.trim(),
      city: city.trim(),
      address: address.trim(),
      phone: phone.trim(),
      email: email.trim(),
      nif: nif.trim(),
      registreCommerce: registreCommerce.trim(),
      primaryCurrency,
      costingMethod,
      invoicePrefix: invoicePrefix.trim() || 'FAC',
      quotePrefix: quotePrefix.trim() || 'DEV',
      billPrefix: billPrefix.trim() || 'ACH',
      expenseApprovalThresholdCents: Math.round((parseFloat(threshold) || 0) * 100),
      defaultInvoiceTerms: terms,
      defaultLegalMentions: legalMentions,
    });
  };

  return (
    <div className="space-y-6">
      <EntetePage
        title="Paramétrage de la plateforme & de l'entreprise"
        subtitle="Personnalisez le logo, le nom de la plateforme, le pied de page public, les coordonnées et les préférences comptables"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <BoutonSecondaire onClick={() => afficherAccueilPublic(true)}>
              <Globe className="w-4 h-4" /> Aperçu page d'accueil &amp; footer
            </BoutonSecondaire>
            <BoutonSecondaire onClick={reinitialiserDonneesDemo}>
              <RotateCcw className="w-4 h-4" /> Réinitialiser la démo
            </BoutonSecondaire>
          </div>
        }
      />

      <OngletsSegmentes
        activeTab={onglet}
        onChange={(id) => setOnglet(id as 'plateforme' | 'entreprise' | 'systeme')}
        tabs={[
          { id: 'plateforme', label: 'Plateforme, logo & pied de page' },
          { id: 'entreprise', label: 'Entreprise active & facturation' },
          { id: 'systeme', label: 'Apparence & base API' },
        ]}
      />

      {onglet === 'plateforme' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Colonne gauche : Logo de la plateforme */}
          <Carte
            className="lg:col-span-4"
            title="Logo de la plateforme"
            subtitle="Affiché dans le menu latéral, l'accueil public et le footer 4 colonnes"
          >
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="p-4 rounded-lg border border-slate-200 bg-white flex flex-col items-center justify-center min-h-[104px]">
                  {plateforme.logoDataUrl ? (
                    <img
                      src={plateforme.logoDataUrl}
                      alt={plateforme.platformName}
                      referrerPolicy="no-referrer"
                      className="max-h-14 max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-xs font-display font-bold text-slate-900">{platformName || 'ClairLivre'}</span>
                  )}
                  <span className="mt-2 text-[10px] text-slate-400">Fond clair</span>
                </div>
                <div className="p-4 rounded-lg border border-slate-800 bg-slate-950 flex flex-col items-center justify-center min-h-[104px]">
                  {plateforme.logoDataUrl ? (
                    <img
                      src={plateforme.logoDataUrl}
                      alt={plateforme.platformName}
                      referrerPolicy="no-referrer"
                      className="max-h-14 max-w-full object-contain"
                    />
                  ) : (
                    <span className="text-xs font-display font-bold text-slate-100">{platformName || 'ClairLivre'}</span>
                  )}
                  <span className="mt-2 text-[10px] text-slate-500">Fond sombre</span>
                </div>
              </div>

              <input
                ref={inputLogoPlateformeRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => {
                  const fichier = e.target.files?.[0];
                  if (fichier) void televerserLogoPlateforme(fichier);
                }}
              />

              <div className="flex flex-wrap items-center gap-2">
                <BoutonPrincipal
                  onClick={() => inputLogoPlateformeRef.current?.click()}
                  disabled={traitementLogoPlateforme}
                >
                  <Upload className="w-3.5 h-3.5" />
                  {traitementLogoPlateforme
                    ? 'Traitement…'
                    : plateforme.logoDataUrl
                      ? 'Remplacer le logo'
                      : 'Importer un logo'}
                </BoutonPrincipal>
                {plateforme.logoDataUrl && (
                  <BoutonSecondaire onClick={() => mettreAJourConfigPlateforme({ logoDataUrl: undefined })}>
                    <Trash2 className="w-3.5 h-3.5" /> Supprimer
                  </BoutonSecondaire>
                )}
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                Format PNG transparent, SVG, JPG ou WebP (max 360×160 px optimisé localement
                {plateforme.logoDataUrl ? ` · ${estimerTailleDataUrlKo(plateforme.logoDataUrl)} Ko` : ''}).
              </p>

              <div className="pt-4 border-t border-slate-200 dark:border-slate-800">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  <Palette className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Couleur d'accentuation du monogramme</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {COULEURS_MARQUE.map((c) => {
                    const active = accentColor === c.hex;
                    return (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => setAccentColor(c.hex)}
                        className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                          active
                            ? 'border-emerald-600 bg-emerald-50/70 dark:bg-emerald-950/40 text-slate-900 dark:text-slate-100'
                            : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <span className={`w-3.5 h-3.5 rounded-sm shrink-0 ${c.pastille} flex items-center justify-center`}>
                          {active && <Check className="w-2.5 h-2.5 text-white" />}
                        </span>
                        <span className="truncate">{c.nom}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </Carte>

          {/* Colonne droite : Paramètres globaux plateforme */}
          <Carte
            className="lg:col-span-8"
            title="Identité publique, coordonnées & contrôle d'accès"
            subtitle="Ces informations alimentent directement la barre supérieure, le pied de page à 4 colonnes et les pages publiques"
          >
            <form onSubmit={sauvegarderPlateforme} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cfg-nom" className="block font-semibold mb-1">
                    Nom de la plateforme *
                  </label>
                  <input
                    id="cfg-nom"
                    required
                    value={platformName}
                    onChange={(e) => setPlatformName(e.target.value)}
                    placeholder="ClairLivre"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-slogan" className="block font-semibold mb-1">
                    Slogan / Sous-titre
                  </label>
                  <input
                    id="cfg-slogan"
                    value={tagline}
                    onChange={(e) => setTagline(e.target.value)}
                    placeholder="Comptabilité & gestion d'entreprise"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="cfg-desc" className="block font-semibold mb-1">
                  Présentation courte (affichée dans le footer)
                </label>
                <textarea
                  id="cfg-desc"
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="cfg-email" className="block font-semibold mb-1">
                    Courriel support
                  </label>
                  <input
                    id="cfg-email"
                    type="email"
                    value={supportEmail}
                    onChange={(e) => setSupportEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-tel" className="block font-semibold mb-1">
                    Téléphone
                  </label>
                  <input
                    id="cfg-tel"
                    value={supportPhone}
                    onChange={(e) => setSupportPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-ville" className="block font-semibold mb-1">
                    Ville &amp; pays
                  </label>
                  <input
                    id="cfg-ville"
                    value={cityCountry}
                    onChange={(e) => setCityCountry(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-devise" className="block font-semibold mb-1">
                    Devise par défaut
                  </label>
                  <select
                    id="cfg-devise"
                    value={defaultCurrency}
                    onChange={(e) => setDefaultCurrency(e.target.value as CodeDevise)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="HTG">HTG</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="CAD">CAD</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="cfg-copy" className="block font-semibold mb-1">
                    Texte de copyright (bas de footer)
                  </label>
                  <input
                    id="cfg-copy"
                    value={copyrightText}
                    onChange={(e) => setCopyrightText(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label htmlFor="cfg-legal" className="block font-semibold mb-1">
                    Mention de conformité (footer)
                  </label>
                  <input
                    id="cfg-legal"
                    value={legalNotice}
                    onChange={(e) => setLegalNotice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="cfg-annonce" className="block font-semibold mb-1">
                  Message d'information public (optionnel, affiché sur l'accueil)
                </label>
                <input
                  id="cfg-annonce"
                  value={maintenanceNotice}
                  onChange={(e) => setMaintenanceNotice(e.target.value)}
                  placeholder="Ex : Clôture fiscale annuelle disponible jusqu'au 30 septembre."
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <label className="flex items-center gap-2.5 pt-2 border-t border-slate-200 dark:border-slate-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowPublicSignup}
                  onChange={(e) => setAllowPublicSignup(e.target.checked)}
                  className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                />
                <span>
                  <strong className="text-slate-800 dark:text-slate-200">
                    Autoriser l'inscription publique « Créer un compte » sur l'accueil
                  </strong>
                  <span className="block text-[11px] text-slate-500 dark:text-slate-400">
                    Si décoché, seuls les comptes existants et les invitations restent utilisables.
                  </span>
                </span>
              </label>

              <div className="pt-2 flex flex-wrap items-center justify-between gap-2">
                <BoutonSecondaire onClick={reinitialiserConfigPlateforme}>
                  <RotateCcw className="w-3.5 h-3.5" /> Rétablir valeurs par défaut
                </BoutonSecondaire>
                <BoutonPrincipal type="submit">Enregistrer le paramétrage plateforme</BoutonPrincipal>
              </div>
            </form>
          </Carte>
        </div>
      )}

      {onglet === 'entreprise' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Colonne gauche : Logo société pour PDF & sélecteur */}
          <Carte
            className="lg:col-span-4"
            title="Logo du dossier actif"
            subtitle="Utilisé dans le sélecteur d'entreprise et l'en-tête des factures / devis PDF"
          >
            <div className="space-y-4">
              <div className="p-5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center min-h-[120px]">
                {company.settings.logoDataUrl ? (
                  <img
                    src={company.settings.logoDataUrl}
                    alt={company.settings.name}
                    referrerPolicy="no-referrer"
                    className="max-h-20 max-w-full object-contain"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1.5 text-slate-400">
                    <Building2 className="w-8 h-8" />
                    <span className="text-xs">Aucun logo défini</span>
                  </div>
                )}
              </div>

              <input
                ref={inputLogoEntrepriseRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                className="hidden"
                onChange={(e) => {
                  const fichier = e.target.files?.[0];
                  if (fichier) void televerserLogoEntreprise(fichier);
                }}
              />

              <div className="flex flex-wrap items-center gap-2">
                <BoutonPrincipal
                  onClick={() => inputLogoEntrepriseRef.current?.click()}
                  disabled={traitementLogoEntreprise}
                >
                  <Upload className="w-3.5 h-3.5" />
                  {traitementLogoEntreprise
                    ? 'Traitement…'
                    : company.settings.logoDataUrl
                      ? 'Changer le logo'
                      : 'Ajouter un logo'}
                </BoutonPrincipal>
                {company.settings.logoDataUrl && (
                  <BoutonSecondaire onClick={() => mettreAJourParametresEntreprise({ logoDataUrl: undefined })}>
                    <Trash2 className="w-3.5 h-3.5" /> Retirer
                  </BoutonSecondaire>
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Exercice actif</span>
                  <span className="font-semibold text-slate-800 dark:text-slate-200">
                    {company.settings.fiscalYearLabel}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Écritures scellées</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                    {company.journalEntries.length}
                  </span>
                </div>
                {company.subscription && (
                  <div className="flex justify-between items-center pt-1.5 border-t border-slate-100 dark:border-slate-800/80">
                    <span>Forfait actif</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">
                      {company.subscription.planNameSnapshot}
                    </span>
                  </div>
                )}
              </div>

              <div className="pt-2">
                <BoutonSecondaire
                  className="w-full"
                  onClick={() => definirRoute('abonnement')}
                >
                  <CreditCard className="w-3.5 h-3.5" /> Gérer le forfait &amp; l'abonnement
                </BoutonSecondaire>
              </div>
            </div>
          </Carte>

          <Carte
            className="lg:col-span-8"
            title="Identité légale, numérotation & mentions"
            subtitle={`Dossier actif : ${company.settings.name}`}
          >
            <form onSubmit={sauvegarderEntreprise} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Raison sociale *</label>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Secteur d'activité</label>
                  <select
                    value={sector}
                    onChange={(e) => setSector(e.target.value as ParametresEntreprise['sector'])}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="commerce">Commerce &amp; distribution</option>
                    <option value="services">Prestations de services</option>
                    <option value="ong">ONG &amp; associations</option>
                    <option value="ecole">Écoles &amp; universités</option>
                    <option value="construction">Construction &amp; BTP</option>
                    <option value="restaurant">Restauration &amp; hôtellerie</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">NIF / Numéro fiscal</label>
                  <input
                    value={nif}
                    onChange={(e) => setNif(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Registre du commerce</label>
                  <input
                    value={registreCommerce}
                    onChange={(e) => setRegistreCommerce(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Courriel de l'entreprise</label>
                  <input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Téléphone</label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Ville</label>
                  <input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Pays</label>
                  <input
                    value={country}
                    onChange={(e) => setCountry(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold mb-1">Adresse complète</label>
                <input
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Devise base</label>
                  <select
                    value={primaryCurrency}
                    onChange={(e) => setPrimaryCurrency(e.target.value as CodeDevise)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="HTG">HTG</option>
                    <option value="USD">USD</option>
                    <option value="EUR">EUR</option>
                    <option value="CAD">CAD</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Stocks</label>
                  <select
                    value={costingMethod}
                    onChange={(e) => setCostingMethod(e.target.value as MethodeValorisationStock)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  >
                    <option value="CMUP">CMUP</option>
                    <option value="FIFO">FIFO</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold mb-1">Préfixe fact.</label>
                  <input
                    value={invoicePrefix}
                    onChange={(e) => setInvoicePrefix(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Préfixe devis</label>
                  <input
                    value={quotePrefix}
                    onChange={(e) => setQuotePrefix(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Seuil approb.</label>
                  <input
                    type="number"
                    value={threshold}
                    onChange={(e) => setThreshold(e.target.value)}
                    className="w-full px-3 py-2 font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1">Conditions de paiement par défaut</label>
                  <textarea
                    rows={2}
                    value={terms}
                    onChange={(e) => setTerms(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">Mentions légales (pied de facture PDF)</label>
                  <textarea
                    rows={2}
                    value={legalMentions}
                    onChange={(e) => setLegalMentions(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950"
                  />
                </div>
              </div>

              <div className="flex justify-end">
                <BoutonPrincipal type="submit">Enregistrer les paramètres entreprise</BoutonPrincipal>
              </div>
            </form>
          </Carte>
        </div>
      )}

      {onglet === 'systeme' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Carte
            className="lg:col-span-6"
            title="Apparence & thème de l'interface"
            subtitle="Basculez entre le mode clair et le mode sombre sur l'ensemble des écrans"
          >
            <div className="flex items-center justify-between gap-4 text-xs">
              <div>
                <div className="font-semibold text-slate-900 dark:text-slate-100">
                  Thème actuel : {workspace.darkMode ? 'Mode sombre' : 'Mode clair'}
                </div>
                <div className="text-slate-500 dark:text-slate-400 mt-0.5">
                  Préférence conservée dans votre navigateur.
                </div>
              </div>
              <BoutonSecondaire onClick={basculerModeSombre}>
                {workspace.darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                {workspace.darkMode ? 'Passer en mode clair' : 'Passer en mode sombre'}
              </BoutonSecondaire>
            </div>
          </Carte>

          <Carte
            className="lg:col-span-6"
            title="Persistance API & sauvegarde JSON"
            subtitle="Volume des données synchronisées via l'API (/api/v1/noyau/espace/)"
          >
            <div className="space-y-3 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-500">Volume instantané API</span>
                <span className="font-mono tabular-nums font-semibold">
                  {Math.round(quotaInfo.usedBytes / 1024)} Ko ({quotaInfo.percentUsed} %)
                </span>
              </div>
              <div className="h-2 w-full bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all"
                  style={{ width: `${Math.max(2, quotaInfo.percentUsed)}%` }}
                />
              </div>
              <div className="pt-2 flex flex-wrap gap-2">
                <BoutonSecondaire onClick={() => definirRoute('utilisateurs')}>
                  <ShieldCheck className="w-3.5 h-3.5" /> Exporter / restaurer JSON
                </BoutonSecondaire>
                <BoutonSecondaire onClick={reinitialiserDonneesDemo}>
                  <RotateCcw className="w-3.5 h-3.5" /> Réinitialiser la démo
                </BoutonSecondaire>
              </div>
            </div>
          </Carte>
        </div>
      )}
    </div>
  );
}
