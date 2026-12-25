import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { domaineClair, lienSourceSur, VERDICTS, verdictDe, sousTitreVerdict } from './glossaire'
import { faitsAjoutes, messageFaitsAjoutes } from './faitsAjoutes'

const MARGE = 18
const NAVY = [30, 58, 95]
const GRIS = [100, 116, 139]
const TEXTE = [15, 23, 42]

// Le score n'est plus imprimé (cahier des charges du 18/11/2026) : le rapport porte le
// verdict en libellé, dans la couleur de l'écran de résultat.
const COULEUR_VERDICT = { revoir: [185, 28, 28], corriger: [180, 83, 9], rien: [4, 120, 87] }

const CANAUX = {
  email: 'Email', sms: 'SMS', push: 'Notification', script: 'Script d’appel', social: 'Réseaux sociaux',
  influenceur: 'Influenceur', landing: 'Landing page', publicite: 'Publicité / bannière',
  formulaire: 'Formulaire', autre: 'Autre',
}

const STATUT_PIECE = { fourni: 'Fournie', manquant: 'Manquante', sans_objet: 'Sans objet' }
const date = d => (d ? new Date(d).toLocaleDateString('fr-FR') : null)

// Section « Dossier de preuve » (idée A2). Elle établit la diligence de l'agence :
// ce qu'elle a demandé, ce qui manquait, l'alerte au client, sa décision. Elle ne
// dit jamais qu'un consentement est valide.
function sectionDiligence(doc, { dossier, grille }) {
  const d = dossier?.diligence
  const ev = dossier?.evaluation
  if (!d || !ev || !grille) return
  const seg = grille.segments?.[d.segment]
  doc.addPage()
  let y = MARGE + 4
  doc.setFontSize(14)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...NAVY)
  doc.text('Dossier de preuve de la campagne', MARGE, y)
  y += 7
  y = ecrireParagraphe(doc, `Situation : ${seg?.libelle ?? d.segment}`, y, { taille: 9 })
  y = ecrireParagraphe(doc, `Statut : ${ev.libelle_statut} — ${ev.nb_fournies} pièce(s) fournie(s) sur ${ev.nb_pieces}`, y, { taille: 9, style: 'bold' })
  y = ecrireParagraphe(doc, `Grille appliquée : version ${d.grille_version ?? grille.version}${d.updated_at ? ` — dossier mis à jour le ${date(d.updated_at)}` : ''}`, y, { taille: 8, couleur: GRIS })
  if (dossier.formulaire) {
    const f = dossier.formulaire
    y = ecrireParagraphe(doc, `Formulaire de collecte rattaché : contrôlé le ${date(f.created_at)}${f.headline ? ` — ${f.headline}` : ''}`, y, { taille: 8, couleur: GRIS })
  }
  y += 4

  const reponses = typeof d.reponses === 'string' ? JSON.parse(d.reponses) : (d.reponses ?? {})
  autoTable(doc, {
    startY: y,
    head: [['Pièce', 'Statut déclaré', 'Où se trouve la pièce']],
    body: (seg?.pieces ?? []).map(p => [
      p.libelle + (p.essentielle ? ' *' : ''),
      STATUT_PIECE[reponses[p.id]?.statut] ?? 'Non renseignée',
      reponses[p.id]?.ou || '—',
    ]),
    theme: 'striped',
    headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8, fontStyle: 'bold' },
    bodyStyles: { fontSize: 8, textColor: TEXTE, cellPadding: 2, valign: 'top' },
    columnStyles: { 0: { cellWidth: 92 }, 1: { cellWidth: 28 }, 2: { cellWidth: 54 } },
    margin: { left: MARGE, right: MARGE, bottom: 20 },
  })
  y = doc.lastAutoTable.finalY + 3
  y = ecrireParagraphe(doc, "* Pièce essentielle : son absence déclenche un signal d'alerte.", y, { taille: 7, couleur: GRIS })
  y += 4

  if (ev.alertes?.length > 0) {
    y = titreSection(doc, "Signaux d'alerte", y)
    for (const a of ev.alertes) {
      y = ecrireParagraphe(doc, `• ${a.message}`, y, { taille: 9, decalage: 2, couleur: [153, 27, 27] })
      if (a.fondement?.citation) {
        const suffixe = a.fondement.certitude === 'a_verifier' ? ' (référence à confirmer)' : ''
        y = ecrireParagraphe(doc, `${a.fondement.citation}${suffixe}`, y, { taille: 7.5, couleur: GRIS, decalage: 6 })
      }
    }
    y += 4
  }

  y = titreSection(doc, 'Alerte au client et décision', y)
  y = ecrireParagraphe(doc, d.alerte_envoyee_le
    ? `Le client a été alerté des pièces manquantes le ${date(d.alerte_envoyee_le)}.`
    : "Aucune alerte au client n'est enregistrée.", y, { taille: 9 })
  if (d.decision) {
    y = ecrireParagraphe(doc, `Décision enregistrée le ${date(d.decision_le)} : ${grille.decisions?.[d.decision] ?? d.decision}.`, y, { taille: 9 })
    if (d.decision_note) y = ecrireParagraphe(doc, `Note : ${d.decision_note}`, y, { taille: 8, couleur: GRIS, decalage: 2 })
  }
  y += 6
  ecrireParagraphe(doc,
    "Ce dossier indique si les pièces déclarées sont complètes au regard de la grille ci-dessus et relève des signaux d'alerte. " +
    "Les statuts sont déclarés par l'utilisateur ; aucune pièce n'a été transmise à RegulAI. " +
    "La validité du consentement relève de l'appréciation du responsable du traitement, de l'administration compétente ou du juge.",
    y, { taille: 8, couleur: GRIS })
}

// Écrit un paragraphe en gérant les sauts de page. Sans cela, un texte corrigé
// un peu long débordait silencieusement hors de la page : le rapport était
// inexploitable dès qu'une analyse était fournie.
function ecrireParagraphe(doc, texte, y, options = {}) {
  const { taille = 9, style = 'normal', couleur = TEXTE, interligne = 4.6, decalage = 0 } = options
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const largeur = pageW - MARGE * 2 - decalage

  doc.setFontSize(taille)
  doc.setFont('helvetica', style)
  doc.setTextColor(...couleur)

  const lignes = doc.splitTextToSize(String(texte ?? ''), largeur)
  for (const ligne of lignes) {
    if (y > pageH - 22) { doc.addPage(); y = MARGE }
    doc.text(ligne, MARGE + decalage, y)
    y += interligne
  }
  return y
}

function titreSection(doc, libelle, y) {
  const pageH = doc.internal.pageSize.getHeight()
  if (y > pageH - 40) { doc.addPage(); y = MARGE }
  doc.setFontSize(10)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...NAVY)
  doc.text(libelle, MARGE, y)
  return y + 6
}

// Pied de page appliqué à toutes les pages une fois le document terminé :
// l'ancienne version écrivait « Page 1 » sur la dernière page uniquement.
function piedDePage(doc, marqueBlanche = false) {
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const total = doc.getNumberOfPages()
  for (let i = 1; i <= total; i++) {
    doc.setPage(i)
    doc.setFontSize(7)
    doc.setFont('helvetica', 'normal')
    doc.setTextColor(148, 163, 184)
    doc.text(
      marqueBlanche
        ? "Contrôle réalisé avec RegulAI à partir du texte fourni. Ce rapport ne constitue pas un avis juridique."
        : "Rapport généré automatiquement par RegulAI à partir du texte fourni. Il ne constitue pas un avis juridique.",
      MARGE, pageH - 8
    )
    doc.text(`Page ${i} / ${total}`, pageW - MARGE, pageH - 8, { align: 'right' })
  }
}

// Bandeau d'en-tête commun aux rapports : logo et nom de l'agence à gauche, date
// et référence à droite. Sans nom ni logo, le rapport reste présenté sous RegulAI.
function enTete(doc, agence, { sousTitre, date, reference }) {
  const pageW = doc.internal.pageSize.getWidth()
  const marqueBlanche = Boolean(agence.nom || agence.logo)
  doc.setFillColor(...NAVY)
  doc.rect(0, 0, pageW, 22, 'F')
  let xTitre = MARGE
  if (agence.logo) {
    // Le logo est posé sur un cartouche blanc : un logo sombre resterait lisible
    // sur le bandeau. Hauteur plafonnée, largeur déduite des proportions.
    try {
      const props = doc.getImageProperties(agence.logo)
      const h = 12
      const w = Math.min(36, (props.width / props.height) * h)
      doc.setFillColor(255, 255, 255)
      doc.roundedRect(MARGE - 1.5, 4.5, w + 3, h + 1, 1.5, 1.5, 'F')
      doc.addImage(agence.logo, props.fileType, MARGE, 5, w, h)
      xTitre = MARGE + w + 6
    } catch {
      // Logo illisible : on continue sans lui plutôt que d'empêcher le rapport.
    }
  }
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(13)
  doc.setFont('helvetica', 'bold')
  doc.text(marqueBlanche && agence.nom ? agence.nom : 'RegulAI', xTitre, 11)
  doc.setFontSize(9)
  doc.setFont('helvetica', 'normal')
  doc.text(sousTitre, xTitre, 16.5)
  doc.setFontSize(8)
  doc.text(date, pageW - MARGE, 11, { align: 'right' })
  if (reference) {
    doc.text(`Réf. ${String(reference).slice(0, 8).toUpperCase()}`, pageW - MARGE, 16.5, { align: 'right' })
  }
}

// Convertit une analyse telle que stockée en base (page Dossiers, historique)
// vers la forme que renvoie l'API au moment de l'analyse.
export function resultatDepuisLigne(ligne) {
  const json = v => (typeof v === 'string' ? (() => { try { return JSON.parse(v) } catch { return null } })() : v)
  return {
    ...ligne,
    risks: json(ligne.risks_json) ?? [],
    recommendations: json(ligne.recommendations) ?? [],
    modifications: json(ligne.modifications) ?? [],
    verifications_hors_texte: json(ligne.verifications_hors_texte) ?? [],
    unfixable_reasons: json(ligne.unfixable_reasons),
    changements: json(ligne.changements_json) ?? [],
    texte_tronque: (ligne.input_text?.length ?? 0) > 4000,
  }
}

function slug(texte) {
  return (texte ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)
}

// Le texte livré : la version choisie dans l'assistant (revérifiée), sinon la version corrigée.
function texteLivre(m) {
  return m.version_retenue?.texte ?? m.corrected_text ?? null
}

function mentionVersionRetenue(v) {
  const points = v.nb_points > 0
    ? `${v.nb_points} point${v.nb_points > 1 ? 's' : ''} relevé${v.nb_points > 1 ? 's' : ''} à la revérification`
    : 'rien à corriger à la revérification'
  return `Version choisie avec l'assistant${v.demande ? ` (demande : « ${v.demande} »)` : ''}, revérifiée par le moteur : ${points}.`
}

// « Ce qu'on a changé, et pourquoi », avec la source de chaque changement. Les analyses
// antérieures au 18/11/2026 n'ont que la liste `modifications`, reprise telle quelle.
function sectionChangements(doc, m, y) {
  const changements = Array.isArray(m.changements) ? m.changements : []
  const modifications = Array.isArray(m.modifications) ? m.modifications : []
  if (changements.length === 0 && modifications.length === 0) return y
  y = titreSection(doc, 'Ce qu’on a changé, et pourquoi', y)
  if (changements.length === 0) {
    for (const mod of modifications) y = ecrireParagraphe(doc, `• ${mod}`, y, { decalage: 2 })
    return y + 4
  }
  changements.forEach((c, i) => {
    y = ecrireParagraphe(doc, `${i + 1}. ${c.avant ? `« ${c.avant} » → ` : 'Ajout : '}« ${c.apres} »`, y, { taille: 9, style: 'bold', decalage: 2 })
    if (c.pourquoi) y = ecrireParagraphe(doc, c.pourquoi.charAt(0).toUpperCase() + c.pourquoi.slice(1), y, { taille: 8.5, decalage: 6 })
    if (c.source?.citation) {
      y = ecrireParagraphe(doc, `Source : ${c.source.citation}${c.source.certitude === 'a_verifier' ? ' (référence à confirmer)' : ''}`, y, { taille: 7.5, couleur: GRIS, decalage: 6 })
      const url = lienSourceSur(c.source.source_url)
      if (url) {
        const pageH = doc.internal.pageSize.getHeight()
        if (y > pageH - 22) { doc.addPage(); y = MARGE }
        doc.setFontSize(7.5)
        doc.setTextColor(37, 99, 235)
        doc.textWithLink(url.length > 95 ? `${url.slice(0, 95)}…` : url, MARGE + 6, y, { url })
        y += 4.2
      }
    }
    y += 1.5
  })
  return y + 3
}

/**
 * @param result        l'analyse (forme de l'API, ou resultatDepuisLigne pour une ligne stockée)
 * @param originalText  le texte analysé
 * @param contexte      { agence: { nom, logo }, client, reference, date, diligence: { dossier, grille } }
 *   — tous facultatifs. `diligence` ajoute la page « Dossier de preuve ».
 *   Quand l'agence a un nom ou un logo, le rapport est présenté à son nom : c'est
 *   le document que l'agence remet à son client comme trace de son contrôle.
 */
export function generateReportPDF(result, originalText, contexte = {}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const risks = Array.isArray(result.risks) ? result.risks : []
  const verifications = Array.isArray(result.verifications_hors_texte) ? result.verifications_hors_texte : []
  const agence = contexte.agence ?? {}
  const marqueBlanche = Boolean(agence.nom || agence.logo)
  const dateAnalyse = contexte.date ? new Date(contexte.date) : new Date()

  // ── En-tête ────────────────────────────────────────────────────────────────
  enTete(doc, agence, {
    sousTitre: 'Rapport de contrôle avant diffusion',
    date: `Analysé le ${dateAnalyse.toLocaleString('fr-FR')}`,
    reference: contexte.reference,
  })

  // ── Pour qui, selon quelles règles ─────────────────────────────────────────
  let yInfo = 28
  doc.setTextColor(...TEXTE)
  doc.setFontSize(9)
  if (contexte.client) {
    doc.setFont('helvetica', 'bold')
    doc.text('Établi pour :', MARGE, yInfo)
    doc.setFont('helvetica', 'normal')
    doc.text(String(contexte.client), MARGE + 22, yInfo)
    yInfo += 5
  }
  if (result.prompt_version) {
    doc.setTextColor(...GRIS)
    doc.setFontSize(8)
    // La version des règles appliquées fait partie de la preuve : si un client
    // conteste ce contrôle dans six mois, on saura ce qui a été vérifié.
    doc.text(`Version des règles appliquées : ${result.prompt_version}`, MARGE, yInfo)
    yInfo += 5
  }

  let y = Math.max(32, yInfo + 6)

  // ── Verdict ────────────────────────────────────────────────────────────────
  const verdict = verdictDe(result)
  doc.setFontSize(16)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...COULEUR_VERDICT[verdict])
  doc.text(VERDICTS[verdict].label, MARGE, y)
  y += 6
  const nbChangements = (result.changements?.length || result.modifications?.length) ?? 0
  y = ecrireParagraphe(doc, sousTitreVerdict(verdict, nbChangements), y, { taille: 10, style: 'bold' })
  y += 1

  if (result.headline) {
    y = ecrireParagraphe(doc, result.headline, y, { taille: 10, couleur: GRIS })
    y += 2
  }

  if (result.texte_tronque) {
    y = ecrireParagraphe(
      doc,
      "Attention : le texte fourni dépassait 4 000 caractères. Seul son début a été analysé.",
      y, { taille: 9, style: 'bold', couleur: [180, 83, 9] }
    )
    y += 2
  }

  y += 4

  // ── Texte analysé ──────────────────────────────────────────────────────────
  y = titreSection(doc, 'Texte analysé (extrait)', y)
  const extrait = originalText.length > 400 ? originalText.slice(0, 400) + '…' : originalText
  y = ecrireParagraphe(doc, extrait, y, { couleur: [71, 85, 105] })
  y += 6

  // ── Points à corriger ──────────────────────────────────────────────────────
  if (risks.length > 0) {
    y = titreSection(doc, 'Points à corriger', y)

    autoTable(doc, {
      startY: y,
      head: [['#', 'Domaine', 'Problème relevé', 'En pratique']],
      body: risks.map((r, i) => [
        i + 1,
        domaineClair(r.domain || ''),
        [
          r.title || r.description || '',
          r.texte_incrimine ? `\nDans votre texte : « ${r.texte_incrimine} »` : '',
          r.why ? `\n${r.why}` : '',
        ].join(''),
        r.sanction_realiste || r.sanction || '—',
      ]),
      theme: 'striped',
      headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8, fontStyle: 'bold' },
      bodyStyles: { fontSize: 8, textColor: TEXTE, cellPadding: 2, valign: 'top' },
      columnStyles: { 0: { cellWidth: 8 }, 1: { cellWidth: 34 }, 2: { cellWidth: 82 }, 3: { cellWidth: 50 } },
      margin: { left: MARGE, right: MARGE, bottom: 20 },
    })
    y = doc.lastAutoTable.finalY + 8

    // Références légales, cliquables : le destinataire du rapport (agence,
    // avocat) doit pouvoir remonter au texte source lui-même.
    const references = risks
      .map((r, i) => ({ i: i + 1, libelle: [r.article_objet, r.article].filter(Boolean).join(' — '), url: lienSourceSur(r.source_url), certitude: r.certitude }))
      .filter(r => r.libelle || r.url)

    if (references.length > 0) {
      y = titreSection(doc, 'Références légales', y)
      doc.setFontSize(8)
      doc.setFont('helvetica', 'normal')
      for (const ref of references) {
        const pageH = doc.internal.pageSize.getHeight()
        if (y > pageH - 24) { doc.addPage(); y = MARGE }
        const suffixe = ref.certitude === 'a_verifier'
          ? ' (référence à confirmer)'
          : ref.certitude === 'sans_fondement'
          ? ' (aucune référence légale rattachée)'
          : ''
        doc.setTextColor(...TEXTE)
        y = ecrireParagraphe(doc, `${ref.i}. ${ref.libelle || 'Référence non précisée'}${suffixe}`, y, { taille: 8, decalage: 2 })
        if (ref.url) {
          doc.setFontSize(8)
          doc.setTextColor(37, 99, 235)
          doc.textWithLink(ref.url, MARGE + 6, y, { url: ref.url })
          y += 4.6
        }
      }
      y += 4
    }
  }

  // ── À vérifier de votre côté ───────────────────────────────────────────────
  if (verifications.length > 0) {
    y = titreSection(doc, 'À vérifier de votre côté', y)
    y = ecrireParagraphe(
      doc,
      "Ces points ne se lisent pas dans le texte. Vos réponses peuvent modifier le résultat de l'analyse.",
      y, { taille: 8, couleur: GRIS }
    )
    y += 2
    for (const v of verifications) {
      const libelle = typeof v === 'string' ? v : (v?.question ?? v?.label ?? '')
      if (libelle) y = ecrireParagraphe(doc, `• ${libelle}`, y, { taille: 9, decalage: 2 })
    }
    y += 6
  }

  // ── Version corrigée (ou version retenue avec l'assistant) ──────────────────
  const livre = texteLivre(result)
  if (livre) {
    y = titreSection(doc, result.version_retenue ? 'Version retenue, prête à envoyer' : 'Version corrigée, prête à envoyer', y)
    if (result.version_retenue) y = ecrireParagraphe(doc, mentionVersionRetenue(result.version_retenue), y, { taille: 8, couleur: GRIS }) + 1
    y = ecrireParagraphe(doc, livre, y)
    const alerteChiffres = messageFaitsAjoutes(faitsAjoutes(originalText, livre))
    if (alerteChiffres) y = ecrireParagraphe(doc, alerteChiffres, y + 2, { taille: 8, style: 'bold', couleur: [180, 83, 9] })
    y += 6
    y = sectionChangements(doc, result, y)
  } else if (result.corrected_version_possible === false) {
    y = titreSection(doc, 'Aucune version corrigée possible', y)
    y = ecrireParagraphe(
      doc,
      "Les points relevés ne se règlent pas en réécrivant le texte : c'est l'offre elle-même qui doit être revue.",
      y, { couleur: GRIS }
    )
    for (const raison of result.unfixable_reasons ?? []) {
      y = ecrireParagraphe(doc, `• ${raison}`, y, { decalage: 2 })
    }
    for (const changement of result.business_level_changes_needed ?? []) {
      y = ecrireParagraphe(doc, `→ ${changement}`, y, { decalage: 2 })
    }
    y += 6
  }

  // ── Recommandations ────────────────────────────────────────────────────────
  if (result.recommendations?.length > 0) {
    y = titreSection(doc, 'Recommandations', y)
    for (const reco of result.recommendations) {
      const priorite = reco.priority === 'high' ? 'Prioritaire' : reco.priority === 'medium' ? 'Recommandé' : 'Optionnel'
      y = ecrireParagraphe(doc, `• [${priorite}] ${reco.action}`, y, { decalage: 2 })
      if (reco.justification) {
        y = ecrireParagraphe(doc, reco.justification, y, { taille: 8, couleur: GRIS, decalage: 6 })
      }
    }
  }

  if (contexte.diligence) sectionDiligence(doc, contexte.diligence)

  piedDePage(doc, marqueBlanche)
  const nomClient = contexte.client ? `-${slug(contexte.client)}` : ''
  doc.save(`${contexte.diligence?.dossier?.diligence ? 'dossier-preuve' : 'rapport-controle'}${nomClient}-${dateAnalyse.toISOString().slice(0, 10)}.pdf`)
}

const NIVEAU_RISQUE = { high: 'Élevé', medium: 'Moyen', low: 'Faible' }
const nbRisquesEleves = risks => risks.filter(r => r?.severity === 'high').length

// Référence légale d'un risque, avec la mention de prudence quand elle est incertaine.
function referenceLegale(r) {
  const libelle = [r.article_objet, r.article].filter(Boolean).join(' — ') || domaineClair(r.domain || '') || '—'
  if (r.certitude === 'a_verifier') return `${libelle} (référence à confirmer)`
  if (r.certitude === 'sans_fondement') return `${libelle} (aucune référence légale rattachée)`
  return libelle
}

/**
 * Rapport de contrôle de campagne : UN document daté pour tous les messages d'une
 * campagne, au nom du client et à l'identité de l'agence. L'agence le remet à son
 * client : chaque point relevé est donc suivi de sa version corrigée, pour que le
 * rapport ne se lise jamais comme une liste de problèmes laissés sans réponse.
 *
 * @param campagne   { id, nom, created_at, client_nom } (GET /api/campagnes/:id)
 * @param analyses   les analyses de la campagne, lignes complètes (campagne.analyses)
 * @param contexte   { agence: { nom, logo }, client } — facultatifs
 */
export function generateCampaignPDF(campagne, analyses, contexte = {}) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageW = doc.internal.pageSize.getWidth()
  const pageH = doc.internal.pageSize.getHeight()
  const agence = contexte.agence ?? {}
  const marqueBlanche = Boolean(agence.nom || agence.logo)
  const client = contexte.client ?? campagne.client_nom ?? null
  // Les messages les plus exposés d'abord : à revoir, puis à corriger, puis sans point
  // relevé ; à verdict égal, par score croissant. Le score sert au tri, jamais affiché.
  const messages = (analyses ?? []).map(resultatDepuisLigne)
    .map(m => ({ ...m, verdict: verdictDe(m) }))
    .sort((a, b) => (VERDICTS[a.verdict].ordre - VERDICTS[b.verdict].ordre) || ((a.score ?? 0) - (b.score ?? 0)))

  // Date du contrôle : celle du dernier message contrôlé (à défaut, la création de la campagne).
  const dates = messages.map(m => new Date(m.created_at)).filter(d => !Number.isNaN(d.getTime()))
  const dateControle = dates.length > 0
    ? new Date(Math.max(...dates.map(d => d.getTime())))
    : new Date(campagne.created_at ?? Date.now())
  const premiere = dates.length > 0 ? new Date(Math.min(...dates.map(d => d.getTime()))) : dateControle
  const jour = d => d.toLocaleDateString('fr-FR')

  // ── En-tête et identité du contrôle ────────────────────────────────────────
  enTete(doc, agence, {
    sousTitre: 'Rapport de contrôle de campagne',
    date: `Contrôle du ${jour(dateControle)}`,
    reference: campagne.id,
  })

  let y = 33
  doc.setFontSize(16)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(...NAVY)
  for (const ligne of doc.splitTextToSize(String(campagne.nom ?? 'Campagne'), pageW - MARGE * 2)) {
    doc.text(ligne, MARGE, y)
    y += 7
  }
  y += 1
  if (client) y = ecrireParagraphe(doc, `Établi pour ${client}`, y, { taille: 10, style: 'bold' })
  y = ecrireParagraphe(
    doc,
    jour(premiere) === jour(dateControle)
      ? `Date du contrôle : ${jour(dateControle)}`
      : `Contrôle réalisé du ${jour(premiere)} au ${jour(dateControle)}`,
    y, { taille: 9 }
  )
  y = ecrireParagraphe(doc, `Réf. ${String(campagne.id ?? '').slice(0, 8).toUpperCase()}`, y, { taille: 9 })
  // La version des règles fait partie de la preuve : si un contrôle est contesté
  // dans six mois, on saura ce qui a été vérifié.
  const versions = [...new Set(messages.map(m => m.prompt_version).filter(Boolean))]
  if (versions.length > 0) {
    y = ecrireParagraphe(doc, `Version${versions.length > 1 ? 's' : ''} des règles appliquées : ${versions.join(', ')}`, y, { taille: 8, couleur: GRIS })
  }
  y += 5

  // ── Synthèse ───────────────────────────────────────────────────────────────
  y = titreSection(doc, 'Synthèse de la campagne', y)
  if (messages.length === 0) {
    y = ecrireParagraphe(doc, "Aucun message n'a encore été contrôlé dans cette campagne.", y, { couleur: GRIS })
  } else {
    const eleves = messages.reduce((n, m) => n + nbRisquesEleves(m.risks), 0)
    const nb = cle => messages.filter(m => m.verdict === cle).length
    y = ecrireParagraphe(
      doc,
      `${messages.length} message${messages.length > 1 ? 's' : ''} contrôlé${messages.length > 1 ? 's' : ''} : ` +
      `${nb('revoir')} à revoir avec le client, ${nb('corriger')} à corriger avant l'envoi, ${nb('rien')} sans point relevé · ` +
      `${eleves} point${eleves > 1 ? 's' : ''} d'attention de niveau élevé. Pour chaque message, la version corrigée suit les points relevés.`,
      y, { taille: 9 }
    )
    y += 2
    autoTable(doc, {
      startY: y,
      head: [['Message', 'Canal', 'Verdict', 'Niveau élevé']],
      body: messages.map((m, i) => [
        `${i + 1}. ${m.headline || 'Message'}`,
        CANAUX[m.channel] ?? m.channel,
        VERDICTS[m.verdict].label,
        nbRisquesEleves(m.risks),
      ]),
      theme: 'striped',
      headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8, fontStyle: 'bold' },
      bodyStyles: { fontSize: 8, textColor: TEXTE, cellPadding: 2, valign: 'top' },
      columnStyles: { 0: { cellWidth: 78 }, 1: { cellWidth: 30 }, 2: { cellWidth: 44 }, 3: { cellWidth: 22, halign: 'center' } },
      // Le verdict est coloré comme sur l'écran de résultat.
      didParseCell: data => {
        if (data.section === 'body' && data.column.index === 2) {
          data.cell.styles.textColor = COULEUR_VERDICT[messages[data.row.index].verdict]
          data.cell.styles.fontStyle = 'bold'
        }
      },
      margin: { left: MARGE, right: MARGE, bottom: 20 },
    })
    y = doc.lastAutoTable.finalY + 8
  }

  // ── Un message après l'autre : texte d'origine, points relevés, version corrigée ──
  messages.forEach((m, i) => {
    // Chaque message commence là où il a la place de démarrer.
    if (y > pageH - 80) { doc.addPage(); y = MARGE + 4 }
    y = titreSection(doc, `Message ${i + 1} — ${CANAUX[m.channel] ?? m.channel}`, y)

    doc.setFontSize(10)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...COULEUR_VERDICT[m.verdict])
    doc.text(VERDICTS[m.verdict].label, MARGE, y)
    y += 5
    if (m.headline) y = ecrireParagraphe(doc, m.headline, y, { taille: 9, couleur: GRIS })
    if (m.texte_tronque) {
      y = ecrireParagraphe(doc, 'Le texte dépassait 4 000 caractères : seul son début a été analysé.', y, { taille: 8, style: 'bold', couleur: [180, 83, 9] })
    }
    y += 2

    const original = m.input_text ?? ''
    y = ecrireParagraphe(doc, 'Texte d’origine (extrait)', y, { taille: 8, style: 'bold', couleur: GRIS })
    y = ecrireParagraphe(doc, original.length > 300 ? `${original.slice(0, 300)}…` : original, y, { taille: 8.5, couleur: [71, 85, 105] })
    y += 3

    if (m.risks.length > 0) {
      y = titreSection(doc, 'Points d’attention', y)
      autoTable(doc, {
        startY: y,
        head: [['Niveau', 'Point d’attention', 'Référence légale']],
        body: m.risks.map(r => [
          NIVEAU_RISQUE[r.severity] ?? '—',
          [r.title || r.description || '', r.texte_incrimine ? `\nDans votre texte : « ${r.texte_incrimine} »` : ''].join(''),
          referenceLegale(r),
        ]),
        theme: 'striped',
        headStyles: { fillColor: NAVY, textColor: 255, fontSize: 8, fontStyle: 'bold' },
        bodyStyles: { fontSize: 8, textColor: TEXTE, cellPadding: 2, valign: 'top' },
        columnStyles: { 0: { cellWidth: 16 }, 1: { cellWidth: 92 }, 2: { cellWidth: 66 } },
        margin: { left: MARGE, right: MARGE, bottom: 20 },
      })
      y = doc.lastAutoTable.finalY + 6
    } else {
      y = ecrireParagraphe(doc, 'Aucun point d’attention relevé sur ce message.', y, { taille: 9, couleur: GRIS })
      y += 3
    }

    // La version corrigée suit toujours les points relevés : le lecteur ne voit
    // jamais un risque sans la réponse qui l'accompagne.
    const livre = texteLivre(m)
    y = titreSection(doc, m.version_retenue ? 'Version retenue' : 'Version corrigée', y)
    if (livre) {
      if (m.version_retenue) y = ecrireParagraphe(doc, mentionVersionRetenue(m.version_retenue), y, { taille: 8, couleur: GRIS }) + 1
      y = ecrireParagraphe(doc, livre, y)
      const alerteChiffres = messageFaitsAjoutes(faitsAjoutes(m.input_text, livre))
      if (alerteChiffres) y = ecrireParagraphe(doc, alerteChiffres, y + 2, { taille: 8, style: 'bold', couleur: [180, 83, 9] })
      y = sectionChangements(doc, m, y + 4)
    } else if (m.corrected_version_possible === false) {
      y = ecrireParagraphe(
        doc,
        "Ce message ne se règle pas en le réécrivant : c'est l'offre elle-même qui doit être revue.",
        y, { couleur: GRIS }
      )
      for (const raison of Array.isArray(m.unfixable_reasons) ? m.unfixable_reasons : []) {
        y = ecrireParagraphe(doc, `• ${raison}`, y, { decalage: 2 })
      }
    } else {
      y = ecrireParagraphe(doc, "Aucune version corrigée n'a été produite pour ce message.", y, { couleur: GRIS })
    }
    y += 8
  })

  // ── Mention de clôture ─────────────────────────────────────────────────────
  if (y > pageH - 40) { doc.addPage(); y = MARGE + 4 }
  ecrireParagraphe(
    doc,
    'Ce rapport recense des points d’attention et propose une version corrigée pour chacun. Il ne constitue pas un avis juridique.',
    y, { taille: 8.5, style: 'bold', couleur: GRIS }
  )

  piedDePage(doc, marqueBlanche)
  doc.save(`rapport-campagne-${slug(client ?? campagne.nom) || 'campagne'}-${dateControle.toISOString().slice(0, 10)}.pdf`)
}
