// ============================================================================
// SUPERPOSITIONS GLOBALES — RECHERCHE CTRL+K, ASSISTANT IA GEMINI, FORAGE COMPTE,
// PORTAIL FACTURE CLIENT PUBLIC & ASSISTANT DE CONFIGURATION
// ============================================================================

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  CheckCircle2,
  CreditCard,
  FileText,
  Loader2,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { utiliserMagasinApplication } from '../../etat/magasinApplication';
import { identifiantSuivantMoteur } from '../../moteur/moteurComptable';
import { clientApi } from '../../services/clientApi';
import type { RouteApplication } from '../../types/comptabilite';
import { formaterDateFr, formaterMontant } from '../../utilitaires/monnaie';
import { peutAccederRoute } from '../../utilitaires/permissionsRoutes';
import {
  BadgeStatut,
  BoutonPrincipal,
  BoutonSecondaire,
  Modale,
} from '../interface/ComposantsCommuns';

export function SuperpositionsGlobales() {
  return (
    <>
      <ModalePaletteCommandes />
      <TiroirAssistantIntelligent />
      <TiroirDetailCompte />
      <ModalePortailFacturePublique />
      <ModaleChecklistDemarrage />
    </>
  );
}

// ----------------------------------------------------------------------------
// 1. PALETTE DE COMMANDES GLOBALE (CTRL+K)
// ----------------------------------------------------------------------------
function ModalePaletteCommandes() {
  const {
    searchOpen,
    definirRechercheOuverte,
    obtenirEntrepriseActive,
    definirRoute,
    definirCompteDetailId,
    definirModaleRapide,
    definirJetonFacturePublique,
    currentUserRole,
    isSuperuser,
  } = utiliserMagasinApplication();
  const [requete, setRequete] = useState('');
  const entreprise = obtenirEntrepriseActive();

  const resultats = useMemo(() => {
    const terme = requete.trim().toLowerCase();
    const elements: { group: string; title: string; subtitle: string; onSelect: () => void }[] = [];

    const raccourcisNav: [string, string, RouteApplication][] = [
      ['Tableau de bord', 'Synthèse trésorerie, KPI et graphiques', 'tableau-de-bord'],
      ['Banque & rapprochement', 'Flux à catégoriser, règles, chèques', 'banque'],
      ['Ventes & facturation', 'Clients, devis, factures, encaissements', 'ventes'],
      ['Dépenses & fournisseurs', 'Factures fournisseurs, reçus, achats', 'depenses'],
      ['Comptabilité & grand livre', 'Plan comptable, écritures, clôture, budgets', 'comptabilite'],
      ['Taxes & TCA', 'Déclaration TCA 10 %, retenues à la source', 'taxes'],
      ['Rapports financiers', 'Bilan, compte de résultat, flux, balances âgées', 'rapports'],
      ['Paie & employés', 'Calcul paie, bulletins PDF, congés', 'paie'],
      ['Temps & projets', 'Chronomètre, feuilles de temps, rentabilité', 'projets'],
      ['Mon profil & photo', 'Photo de profil, coordonnées et activité du compte', 'profil'],
      ['Paramètres entreprise', 'Identité, exercice, modèles, devises', 'parametres'],
    ];

    raccourcisNav.forEach(([titre, sousTitre, route]) => {
      if (!peutAccederRoute(currentUserRole, route, isSuperuser)) return;
      if (!terme || titre.toLowerCase().includes(terme) || sousTitre.toLowerCase().includes(terme)) {
        elements.push({
          group: 'Navigation & Rapports',
          title: titre,
          subtitle: sousTitre,
          onSelect: () => definirRoute(route),
        });
      }
    });

    if (terme.length >= 1) {
      entreprise.customers
        .filter((c) => c.name.toLowerCase().includes(terme) || c.code.toLowerCase().includes(terme))
        .slice(0, 5)
        .forEach((c) => {
          elements.push({
            group: 'Clients',
            title: c.name,
            subtitle: `${c.code} · ${c.city} · ${c.currency}`,
            onSelect: () => definirRoute('ventes', 'clients'),
          });
        });

      entreprise.vendors
        .filter((v) => v.name.toLowerCase().includes(terme) || v.code.toLowerCase().includes(terme))
        .slice(0, 4)
        .forEach((v) => {
          elements.push({
            group: 'Fournisseurs',
            title: v.name,
            subtitle: `${v.code} · ${v.city}`,
            onSelect: () => definirRoute('depenses', 'fournisseurs'),
          });
        });

      entreprise.salesDocuments
        .filter((d) => d.number.toLowerCase().includes(terme))
        .slice(0, 5)
        .forEach((d) => {
          elements.push({
            group: 'Factures & Devis',
            title: d.number,
            subtitle: `${formaterDateFr(d.date)} · ${formaterMontant(d.totalCents, d.currency)}`,
            onSelect: () => definirJetonFacturePublique(d.shareToken),
          });
        });

      entreprise.accounts
        .filter((a) => a.code.includes(terme) || a.name.toLowerCase().includes(terme))
        .slice(0, 5)
        .forEach((a) => {
          elements.push({
            group: 'Plan comptable',
            title: `${a.code} — ${a.name}`,
            subtitle: `Nature : ${a.nature}`,
            onSelect: () => definirCompteDetailId(a.id),
          });
        });
    }

    return elements.slice(0, 14);
  }, [requete, entreprise, currentUserRole, isSuperuser, definirRoute, definirJetonFacturePublique, definirCompteDetailId]);

  if (!searchOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-start justify-center pt-16 px-4">
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={requete}
            onChange={(e) => setRequete(e.target.value)}
            placeholder="Rechercher un client, une facture, un compte (ex: 4100), un rapport…"
            className="flex-1 text-sm bg-transparent focus:outline-none"
          />
          <button
            type="button"
            onClick={() => definirRechercheOuverte(false)}
            className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto p-2 space-y-1">
          <div className="px-2 py-1 flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                definirRechercheOuverte(false);
                definirModaleRapide('invoice');
              }}
              className="px-2.5 py-1 text-xs font-semibold rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 cursor-pointer"
            >
              + Nouvelle facture
            </button>
            <button
              type="button"
              onClick={() => {
                definirRechercheOuverte(false);
                definirModaleRapide('expense');
              }}
              className="px-2.5 py-1 text-xs font-semibold rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              + Nouvelle dépense
            </button>
            <button
              type="button"
              onClick={() => {
                definirRechercheOuverte(false);
                definirModaleRapide('journal');
              }}
              className="px-2.5 py-1 text-xs font-semibold rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              + Écriture manuelle
            </button>
          </div>

          {resultats.map((r, i) => (
            <button
              key={i}
              type="button"
              onClick={() => {
                definirRechercheOuverte(false);
                setRequete('');
                r.onSelect();
              }}
              className="w-full text-left px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">{r.title}</div>
                <div className="text-[11px] text-slate-500 truncate">{r.group} · {r.subtitle}</div>
              </div>
              <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------
// 2. ASSISTANT FINANCIER IA (CONNECTÉ AU SERVEUR GEMINI & DONNÉES VÉRIFIÉES)
// ----------------------------------------------------------------------------
interface MessageChatAssistant {
  role: 'user' | 'assistant';
  text: string;
  isError?: boolean;
  retryQuestion?: string;
}

function rendreLigneAvecGras(ligne: string): React.ReactNode {
  const morceaux = ligne.split(/(\*\*[^*]+\*\*)/g);
  return morceaux.map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={index} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
}

function messageBienvenueAssistant(nomEntreprise: string, roleUtilisateur: string): MessageChatAssistant {
  return {
    role: 'assistant',
    text: `Bonjour ! Je suis l'assistant financier IA de ${nomEntreprise}. Mes analyses s'appuient directement côté serveur sur vos écritures vérifiées, votre bilan et vos contrôles comptables (périmètre de votre rôle : ${roleUtilisateur}). Posez-moi n'importe quelle question ou utilisez un raccourci ci-dessous.`,
  };
}

function TiroirAssistantIntelligent() {
  const { assistantOpen, definirAssistantOuvert, obtenirEntrepriseActive, currentUserRole } =
    utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();
  const companyId = entreprise.settings.id;
  const companyName = entreprise.settings.name;

  const [question, setQuestion] = useState('');
  const [chargement, setChargement] = useState(false);
  const [conversations, setConversations] = useState<Record<string, MessageChatAssistant[]>>({});
  const finListeRef = useRef<HTMLDivElement | null>(null);

  const messages = useMemo(
    () =>
      conversations[companyId] ?? [messageBienvenueAssistant(companyName, currentUserRole)],
    [conversations, companyId, companyName, currentUserRole]
  );

  useEffect(() => {
    if (assistantOpen) {
      finListeRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [assistantOpen, messages.length, chargement]);

  if (!assistantOpen) return null;

  const reinitialiserConversation = () => {
    if (chargement) return;
    setConversations((prev) => ({
      ...prev,
      [companyId]: [messageBienvenueAssistant(companyName, currentUserRole)],
    }));
  };

  const repondreQuestion = async (texteBrut: string) => {
    const texteQuestion = texteBrut.trim();
    if (!texteQuestion || chargement) return;

    const historiqueEnvoye = messages
      .filter((m, idx) => idx > 0 && !m.isError)
      .slice(-14)
      .map((m) => ({ role: m.role, text: m.text }));

    setConversations((prev) => {
      const base = prev[companyId] ?? [messageBienvenueAssistant(companyName, currentUserRole)];
      return {
        ...prev,
        [companyId]: [...base, { role: 'user', text: texteQuestion }],
      };
    });
    setChargement(true);

    try {
      const res = await clientApi.poserQuestionAssistant({
        question: texteQuestion,
        history: historiqueEnvoye,
        companyId,
      });

      setConversations((prev) => {
        const base = prev[companyId] ?? [messageBienvenueAssistant(companyName, currentUserRole)];
        if (!res.ok || !res.answer) {
          return {
            ...prev,
            [companyId]: [
              ...base,
              {
                role: 'assistant',
                text:
                  res.error ||
                  "Impossible de joindre l'assistant IA pour le moment. Veuillez réessayer.",
                isError: true,
                retryQuestion: texteQuestion,
              },
            ],
          };
        }
        return {
          ...prev,
          [companyId]: [...base, { role: 'assistant', text: res.answer }],
        };
      });
    } finally {
      setChargement(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 flex justify-end">
      <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full border-l border-slate-200 dark:border-slate-800 flex flex-col">
        <div className="px-4 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="w-4 h-4 text-emerald-600 shrink-0" />
            <div className="min-w-0">
              <div className="text-sm font-bold truncate">Assistant financier IA</div>
              <div className="text-[11px] text-slate-500 flex items-center gap-1 truncate">
                <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                <span className="truncate">
                  {companyName} · {currentUserRole}
                </span>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={reinitialiserConversation}
              disabled={chargement}
              title="Nouvelle conversation"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer disabled:opacity-40"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => definirAssistantOuvert(false)}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Fermer l'assistant"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap gap-1.5 bg-slate-50 dark:bg-slate-950/50">
          {[
            'Quels clients me doivent le plus ?',
            'Analyse mes dépenses sur 90 jours',
            "Vérifie l'équilibre du bilan et anomalies",
            'Synthèse de l’exercice en cours',
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              disabled={chargement}
              onClick={() => void repondreQuestion(preset)}
              className="px-2.5 py-1 text-[11px] font-medium rounded-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:border-emerald-500 cursor-pointer disabled:opacity-50"
            >
              {preset}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`p-3 rounded-lg text-xs leading-relaxed space-y-1.5 ${
                m.role === 'user'
                  ? 'bg-emerald-600 text-white ml-8'
                  : m.isError
                    ? 'bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-200 mr-4'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 mr-4'
              }`}
            >
              {m.text.split('\n').map((ligne, lIdx) => (
                <div key={lIdx} className={ligne.trim() === '' ? 'h-1.5' : ''}>
                  {rendreLigneAvecGras(ligne)}
                </div>
              ))}
              {m.isError && m.retryQuestion && (
                <div className="pt-1">
                  <button
                    type="button"
                    disabled={chargement}
                    onClick={() => void repondreQuestion(m.retryQuestion!)}
                    className="text-[11px] font-semibold underline hover:no-underline cursor-pointer"
                  >
                    Réessayer cette question
                  </button>
                </div>
              )}
            </div>
          ))}
          {chargement && (
            <div className="p-3 rounded-lg text-xs bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 mr-4 flex items-center gap-2">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600 shrink-0" />
              <span>Analyse des données comptables vérifiées…</span>
            </div>
          )}
          <div ref={finListeRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!question.trim() || chargement) return;
            const q = question.trim();
            setQuestion('');
            void repondreQuestion(q);
          }}
          className="p-3 border-t border-slate-200 dark:border-slate-800 flex gap-2"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={chargement}
            maxLength={2000}
            placeholder="Posez une question libre sur vos chiffres…"
            className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 disabled:opacity-60"
          />
          <BoutonPrincipal type="submit" disabled={chargement || !question.trim()}>
            {chargement ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
          </BoutonPrincipal>
        </form>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------
// 3. TIROIR DE FORAGE (DRILL-DOWN) SUR UN COMPTE COMPTABLE
// ----------------------------------------------------------------------------
function TiroirDetailCompte() {
  const { drillDownAccountId, definirCompteDetailId, obtenirEntrepriseActive } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  if (!drillDownAccountId) return null;
  const compte = entreprise.accounts.find((a) => a.id === drillDownAccountId);
  if (!compte) return null;

  const lignes = entreprise.journalEntries
    .flatMap((je) =>
      je.lines
        .filter((l) => l.accountId === compte.id)
        .map((l) => ({
          id: l.id,
          date: je.date,
          entryNumber: je.entryNumber,
          reference: je.reference,
          description: l.description || je.memo,
          debitCents: l.debitCents,
          creditCents: l.creditCents,
          status: je.status,
        }))
    )
    .sort((a, b) => b.date.localeCompare(a.date));

  const totalDebit = lignes.reduce((s, l) => s + l.debitCents, 0);
  const totalCredit = lignes.reduce((s, l) => s + l.creditCents, 0);
  const soldeNet = compte.normalBalance === 'debit' ? totalDebit - totalCredit : totalCredit - totalDebit;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/50 flex justify-end">
      <div className="w-full max-w-2xl bg-white dark:bg-slate-900 h-full border-l border-slate-200 dark:border-slate-800 flex flex-col">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <div>
            <div className="text-xs font-mono text-emerald-600 dark:text-emerald-400">
              Registre du compte {compte.code}
            </div>
            <h3 className="text-base font-bold">{compte.name}</h3>
          </div>
          <button
            type="button"
            onClick={() => definirCompteDetailId(null)}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/60 text-xs">
          <div>
            <div className="text-slate-500">Total Débits</div>
            <div className="font-mono font-bold tabular-nums mt-0.5">{formaterMontant(totalDebit, 'HTG')}</div>
          </div>
          <div>
            <div className="text-slate-500">Total Crédits</div>
            <div className="font-mono font-bold tabular-nums mt-0.5">{formaterMontant(totalCredit, 'HTG')}</div>
          </div>
          <div>
            <div className="text-slate-500">Solde net</div>
            <div className="font-mono font-bold tabular-nums text-emerald-600 dark:text-emerald-400 mt-0.5">
              {formaterMontant(soldeNet, 'HTG')}
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {lignes.length === 0 ? (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              Aucun mouvement comptable enregistré sur ce compte.
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                  <th className="py-2 text-left">Date</th>
                  <th className="py-2 text-left">Pièce / Libellé</th>
                  <th className="py-2 text-right">Débit</th>
                  <th className="py-2 text-right">Crédit</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {lignes.slice(0, 120).map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                    <td className="py-2 whitespace-nowrap font-mono">{formaterDateFr(l.date)}</td>
                    <td className="py-2 pr-2">
                      <div className="font-medium text-slate-800 dark:text-slate-200">{l.description}</div>
                      <div className="text-[11px] text-slate-400 font-mono">
                        {l.entryNumber} · {l.reference}
                      </div>
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {l.debitCents > 0 ? formaterMontant(l.debitCents, 'HTG', false) : '—'}
                    </td>
                    <td className="py-2 text-right font-mono tabular-nums">
                      {l.creditCents > 0 ? formaterMontant(l.creditCents, 'HTG', false) : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------------------------------
// 4. PORTAIL PUBLIC SIMULÉ DE FACTURE PARTAGEABLE (PAIEMENT EN LIGNE SIMULÉ)
// ----------------------------------------------------------------------------
function ModalePortailFacturePublique() {
  const { publicInvoiceToken, definirJetonFacturePublique, obtenirEntrepriseActive, enregistrerEncaissementClient } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();
  const [modePaiement, setModePaiement] = useState<'moncash' | 'carte' | 'virement'>('moncash');

  if (!publicInvoiceToken) return null;
  const doc = entreprise.salesDocuments.find((d) => d.shareToken === publicInvoiceToken);
  if (!doc) return null;
  const client = entreprise.customers.find((c) => c.id === doc.customerId);
  const soldeOuvert = Math.max(0, doc.totalCents - (doc.withholdingCents || 0) - doc.paidCents);

  const gererPaiementEnLigneSimule = () => {
    if (soldeOuvert <= 0) return;
    const compteBancaire = entreprise.bankAccounts.find((b) => b.currency === doc.currency) || entreprise.bankAccounts[0];
    enregistrerEncaissementClient({
      id: identifiantSuivantMoteur('cpay'),
      number: `WEB-${Date.now().toString().slice(-5)}`,
      customerId: doc.customerId,
      date: '2026-11-22',
      bankAccountId: compteBancaire.id,
      method: modePaiement === 'moncash' ? 'mobile_money' : modePaiement === 'carte' ? 'carte' : 'virement',
      currency: doc.currency,
      exchangeRate: doc.exchangeRate || 1,
      amountCents: soldeOuvert,
      allocations: [{ documentId: doc.id, documentNumber: doc.number, amountCents: soldeOuvert }],
      reference: `LIEN-${modePaiement.toUpperCase()}`,
      notes: 'Paiement en ligne simulé depuis le lien client partagé.',
      createdAt: new Date().toISOString(),
    });
  };

  return (
    <Modale
      open={Boolean(publicInvoiceToken)}
      onClose={() => definirJetonFacturePublique(null)}
      title={`Portail client partagé — ${doc.number}`}
      subtitle="Aperçu de la page publique reçue par votre client (paiement en ligne simulé)."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-500">Émetteur</div>
            <div className="font-bold text-sm">{entreprise.settings.name}</div>
            <div className="text-xs text-slate-500">{entreprise.settings.address}</div>
          </div>
          <div className="text-right">
            <BadgeStatut status={doc.status} />
            <div className="mt-1 text-lg font-bold font-mono tabular-nums">
              {formaterMontant(soldeOuvert, doc.currency)}
            </div>
            <div className="text-[11px] text-slate-500">Solde restant dû</div>
          </div>
        </div>

        <div className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex justify-between text-xs">
            <span className="text-slate-500">Client : <strong className="text-slate-900 dark:text-slate-100">{client?.name}</strong></span>
            <span className="text-slate-500">Échéance : <strong className="font-mono">{formaterDateFr(doc.dueDate)}</strong></span>
          </div>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <th className="py-2 text-left">Désignation</th>
                <th className="py-2 text-right">Qté</th>
                <th className="py-2 text-right">P.U.</th>
                <th className="py-2 text-right">Total TTC</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {doc.lines.map((l) => (
                <tr key={l.id}>
                  <td className="py-2">{l.description}</td>
                  <td className="py-2 text-right font-mono">{l.quantity}</td>
                  <td className="py-2 text-right font-mono">{formaterMontant(l.unitPriceCents, doc.currency, false)}</td>
                  <td className="py-2 text-right font-mono">{formaterMontant(l.totalCents, doc.currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {soldeOuvert > 0 && doc.type === 'facture' ? (
          <div className="p-4 rounded-lg border border-emerald-200 dark:border-emerald-800 bg-emerald-50/60 dark:bg-emerald-950/30 space-y-3">
            <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              Régler cette facture en ligne (Simulation)
            </div>
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['moncash', 'MonCash Business'],
                  ['carte', 'Carte Visa / Mastercard'],
                  ['virement', 'Virement Unibank / Sogebank'],
                ] as const
              ).map(([m, libelle]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setModePaiement(m)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                    modePaiement === m
                      ? 'bg-emerald-600 text-white border-emerald-600'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {libelle}
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between pt-1">
              <span className="text-xs text-slate-600 dark:text-slate-400">
                Aucun prélèvement réel — comptabilise un encaissement dans ClairLivre.
              </span>
              <BoutonPrincipal onClick={gererPaiementEnLigneSimule}>
                <CreditCard className="w-4 h-4" />
                Payer {formaterMontant(soldeOuvert, doc.currency)}
              </BoutonPrincipal>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
            <CheckCircle2 className="w-4 h-4" />
            Ce document est soldé ou ne nécessite aucun règlement immédiat.
          </div>
        )}
      </div>
    </Modale>
  );
}

// ----------------------------------------------------------------------------
// 5. ASSISTANT DE CONFIGURATION / LISTE PREMIERS PAS
// ----------------------------------------------------------------------------
function ModaleChecklistDemarrage() {
  const { onboardingOpen, definirDemarrageOuvert, obtenirEntrepriseActive, definirRoute, definirModaleRapide } = utiliserMagasinApplication();
  const entreprise = obtenirEntrepriseActive();

  if (!onboardingOpen) return null;
  const etapes = entreprise.settings.onboardingSteps;
  const elements = [
    { key: 'identity', done: etapes.identity, title: "1. Configurer l'identité fiscale et la devise", desc: 'Nom, adresse, NIF, exercice du 1er oct. au 30 sept.', action: () => definirRoute('parametres') },
    { key: 'taxes', done: etapes.taxes, title: '2. Vérifier le moteur de taxes (TCA 10 %, retenues)', desc: 'Comptes de taxe collectée et déductible.', action: () => definirRoute('taxes') },
    { key: 'bank', done: etapes.bank, title: '3. Connecter ou importer vos comptes bancaires', desc: 'Unibank HTG, Sogebank USD, Caisse.', action: () => definirRoute('banque') },
    { key: 'firstInvoice', done: etapes.firstInvoice, title: '4. Créer et envoyer votre première facture client', desc: 'Génération automatique des écritures de vente.', action: () => definirModaleRapide('invoice') },
    { key: 'firstExpense', done: etapes.firstExpense, title: '5. Enregistrer une dépense ou un reçu fournisseur', desc: 'Capture de reçu et imputation comptable.', action: () => definirModaleRapide('expense') },
  ];

  const completees = elements.filter((i) => i.done).length;

  return (
    <Modale
      open={onboardingOpen}
      onClose={() => definirDemarrageOuvert(false)}
      title="Assistant de démarrage — Premiers pas"
      subtitle={`Progression : ${completees} sur ${elements.length} étapes complétées pour ${entreprise.settings.name}`}
      maxWidthClass="max-w-xl"
    >
      <div className="space-y-3">
        {elements.map((it) => (
          <div
            key={it.key}
            className="flex items-center justify-between gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800"
          >
            <div className="flex items-start gap-3">
              {it.done ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
              )}
              <div>
                <div className="text-sm font-semibold">{it.title}</div>
                <div className="text-xs text-slate-500">{it.desc}</div>
              </div>
            </div>
            <BoutonSecondaire
              onClick={() => {
                definirDemarrageOuvert(false);
                it.action();
              }}
            >
              Ouvrir
            </BoutonSecondaire>
          </div>
        ))}
        <div className="flex justify-end pt-2">
          <BoutonPrincipal onClick={() => definirDemarrageOuvert(false)}>Fermer</BoutonPrincipal>
        </div>
      </div>
    </Modale>
  );
}

export { Building2, FileText, TrendingUp, Users };
