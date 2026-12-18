/* MONIA V0.28 — Kitchen : transformer une recette lue (fiche recette d'un site, ou lecture de Gemini) en fiche Kitchen.
   Sans écran (essayé seul dans les tests). Utilise ingredient() de saisie.js quand il est là.
   Règles :
   - on ne devine rien : une quantité absente reste absente (q = 0, la ligne d'origine est gardée) ;
   - une quantité douteuse est signalée (doute + raison) : chiffre mal lu, unité inconnue, quantité inhabituelle ;
   - les cuillères sont converties (1 c. à soupe = 15 ml, 1 c. à café = 5 ml) et la ligne d'origine reste visible. */
'use strict'
;(function (G) {
  const I = (G.ImportKitchen = {})
  const FRACTIONS = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3, '⅛': 0.125 }
  const CUILLERE_SOUPE = /\b(?:cuill(?:è|e)re?s?|cuil\.?|c\.?)\s*(?:à|a)\s*(?:soupe|s\.?)(?=\s|$|[.,;])|\bc\.\s*s\.|\bc\.?à\.?s\.?(?=\s|$)|\bcàs\b|\bcs\b|\bcas\b(?=\s+d)/i
  const CUILLERE_CAFE = /\b(?:cuill(?:è|e)re?s?|cuil\.?|c\.?)\s*(?:à|a)\s*(?:café|cafe|thé|the|c\.?)(?=\s|$|[.,;])|\bc\.\s*c\.|\bc\.?à\.?c\.?(?=\s|$)|\bcàc\b|\bcc\b/i
  const CONTENANCE = /\b(verres?|tasses?|bols?|mugs?)\b/i
  const CONVERSION = /cuill|c\.\s?à|càs|càc|\bc\.?s\b|\bc\.?c\b|verre|tasse|bol|pincée/i
  const SANS_QUANTITE = /\b(pincées?|selon (?:le |votre |ton )?goût|au goût|à volonté|facultatif|q\.?\s?s\.?|quelques|un peu|un filet|une noisette)\b/i

  const nombre = (s) => {
    s = String(s).trim()
    if (FRACTIONS[s] != null) return FRACTIONS[s]
    let m = s.match(/^(\d+)\s*([½¼¾⅓⅔⅛])$/)
    if (m) return +m[1] + FRACTIONS[m[2]]
    m = s.match(/^(\d+)\s*\/\s*(\d+)$/)
    if (m && +m[2]) return +m[1] / +m[2]
    m = s.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/)
    if (m && +m[3]) return +m[1] + +m[2] / +m[3]
    const n = parseFloat(s.replace(',', '.'))
    return Number.isFinite(n) ? n : null
  }
  const arrondi = (q) => (q >= 10 ? Math.round(q) : Math.round(q * 100) / 100)
  const nomPropre = (s) => String(s || '').replace(/^\s*(?:de |d['’]|des |du )/i, '').replace(/\s+/g, ' ').trim().slice(0, 120)

  /* Une ligne d'ingrédient (texte) → { nom, q, unite, ligne, doute?, raison? } (toujours une fiche valide). */
  I.ingredientDepuisLigne = function (ligne) {
    const l0 = String(ligne || '').replace(/\s+/g, ' ').trim().slice(0, 300)
    if (!l0) return null
    let l = l0.replace(/^[-•*–·]\s*/, '')
    // Chiffre collé à un O (ou un |) : souvent un 0 mal lu sur une photo.
    if (/\d[Oo|]|[Oo|]\d/.test(l0)) {
      const i = I.ingredientDepuisLigne(l0.replace(/(\d)[Oo]|[Oo](\d)/g, (a, x, y) => (x ? x + '0' : '0' + y)).replace(/\|/g, '1'))
      return i ? Object.assign(i, { ligne: l0, doute: true, raison: 'chiffre peut-être mal lu (O ou 0 ?)' }) : null
    }
    // Quantité en tête : « 1 ½ », « 1/2 », « ½ », « 2,5 »…
    const m = l.match(/^(\d+\s+\d+\s*\/\s*\d+|\d+\s*\/\s*\d+|\d+\s*[½¼¾⅓⅔⅛]|[½¼¾⅓⅔⅛]|\d+(?:[.,]\d+)?)\s*(.*)$/)
    if (m) {
      const q = nombre(m[1])
      let reste = m[2]
      if (q != null && q > 0) {
        if (CUILLERE_SOUPE.test(reste.split(/\s+(?:de |d['’])/i)[0] + ' ')) return { nom: nomPropre(reste.replace(CUILLERE_SOUPE, '').replace(/^\s*(?:rases?|bombées?)\b/i, '')) || 'ingrédient', q: arrondi(q * 15), unite: 'ml', ligne: l0 }
        if (CUILLERE_CAFE.test(reste.split(/\s+(?:de |d['’])/i)[0] + ' ')) return { nom: nomPropre(reste.replace(CUILLERE_CAFE, '').replace(/^\s*(?:rases?|bombées?)\b/i, '')) || 'ingrédient', q: arrondi(q * 5), unite: 'ml', ligne: l0 }
        if (/^pincées?\b/i.test(reste)) return { nom: nomPropre(reste.replace(/^pincées?\s*/i, '')) || 'ingrédient', q: 0, unite: 'pc', ligne: l0 }
        if (CONTENANCE.test(reste.split(/\s+(?:de |d['’])/i)[0])) return { nom: nomPropre(reste.replace(CONTENANCE, '')) || 'ingrédient', q: arrondi(q * 200), unite: 'ml', ligne: l0, doute: true, raison: 'contenance approximative (1 verre ≈ 200 ml)' }
        l = String(q) + ' ' + reste
      }
    }
    const a = typeof G.ingredient === 'function' ? G.ingredient(l) : null
    if (a && a[1] > 0) {
      const i = { nom: nomPropre(a[0]) || 'ingrédient', q: arrondi(a[1]), unite: a[2], ligne: l0 }
      return I.douteux(i)
    }
    // Pas de quantité comprise.
    if (/\d/.test(l0) && !SANS_QUANTITE.test(l0)) return { nom: nomPropre(l0.replace(/^[\d\s.,/½¼¾⅓⅔⅛]+/, '')) || l0, q: 0, unite: 'pc', ligne: l0, doute: true, raison: 'quantité non comprise' }
    return { nom: nomPropre(l0) || 'ingrédient', q: 0, unite: 'pc', ligne: l0 }
  }

  /* Un ingrédient venu de Gemini (quantité, unité, nom déjà séparés) → fiche Kitchen. */
  I.ingredientDepuisLecture = function (x) {
    if (!x) return null
    if (typeof x === 'string') return I.ingredientDepuisLigne(x)
    const ligne = String(x.ligne || '').trim().slice(0, 300)
    let i = null
    const u = String(x.unite || '').toLowerCase().trim()
    const q = typeof x.quantite === 'number' && Number.isFinite(x.quantite) && x.quantite > 0 ? x.quantite : null
    const nom = nomPropre(x.nom)
    if (q != null && nom) {
      const f = { g: [1, 'g'], gr: [1, 'g'], gramme: [1, 'g'], grammes: [1, 'g'], kg: [1000, 'g'], ml: [1, 'ml'], cl: [10, 'ml'], dl: [100, 'ml'], l: [1000, 'ml'], litre: [1000, 'ml'], litres: [1000, 'ml'], '': [1, 'pc'], 'pièce': [1, 'pc'], 'pièces': [1, 'pc'], pc: [1, 'pc'] }
      if (f[u]) i = { nom, q: arrondi(q * f[u][0]), unite: f[u][1], ligne: ligne || undefined }
      else if (CUILLERE_SOUPE.test(u + ' ')) i = { nom, q: arrondi(q * 15), unite: 'ml', ligne: ligne || undefined }
      else if (CUILLERE_CAFE.test(u + ' ')) i = { nom, q: arrondi(q * 5), unite: 'ml', ligne: ligne || undefined }
      else if (/pinc/.test(u)) i = { nom, q: 0, unite: 'pc', ligne: ligne || (q + ' ' + u + ' ' + nom) }
    }
    if (!i) i = I.ingredientDepuisLigne(ligne || [x.quantite, x.unite, x.nom].filter((v) => v != null && v !== '').join(' '))
    if (!i) return null
    if (!i.ligne) i.ligne = ligne || undefined
    if (i.ligne === undefined) delete i.ligne
    if (x.doute === true) { i.doute = true; i.raison = String(x.raison || 'quantité difficile à lire').slice(0, 200) }
    return I.douteux(i)
  }

  /* Quantités inhabituelles : signalées, jamais corrigées. */
  I.douteux = function (i) {
    if (i.doute) return i
    if ((i.unite === 'g' || i.unite === 'ml') && i.q > 5000) return Object.assign(i, { doute: true, raison: 'quantité inhabituelle (plus de 5 kg ou 5 l)' })
    if (i.unite === 'pc' && i.q > 60) return Object.assign(i, { doute: true, raison: 'nombre inhabituel' })
    return i
  }

  /* La recette lue → les champs de la fiche Kitchen, avec les alertes (parts ou temps absents…). */
  I.versRecette = function (lu, autre) {
    autre = autre || {}
    const alertes = []
    const ingredients = (Array.isArray(lu.ingredients) ? lu.ingredients : []).map(I.ingredientDepuisLecture).filter(Boolean).slice(0, 80)
    let parts = Number.isInteger(lu.parts) && lu.parts >= 1 && lu.parts <= 100 ? lu.parts : null
    if (!parts) { parts = autre.parts || 4; alertes.push('Nombre de parts non trouvé : ' + parts + ' par défaut.') }
    const t = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? Math.round(v) : 0)
    let minutes = t(lu.tempsTotal) || t(lu.tempsPreparation) + t(lu.tempsCuisson)
    if (!minutes) alertes.push('Temps non trouvé.')
    const etapes = (Array.isArray(lu.etapes) ? lu.etapes : []).map((e) => String(e || '').trim()).filter(Boolean)
    let n = 0
    const texte = etapes.map((e) => (/^— .* —$/.test(e) ? e : (++n) + '. ' + e.replace(/^\d+[.)]\s*/, ''))).join('\n')
    if (!etapes.length) alertes.push('Étapes non trouvées.')
    return {
      nom: String(lu.titre || autre.titre || 'Recette sans titre').trim().slice(0, 200),
      minutes, parts, ingredients, etapes: texte, alertes,
      doutes: ingredients.filter((i) => i.doute).length
    }
  }

  /* Les ingrédients en texte (fenêtre « Corriger ») et retour. */
  I.texteIngredients = function (liste) {
    return (liste || []).map((i) => (i.doute ? '⚠ ' : '') + (i.q === 0 && i.ligne ? i.ligne : i.nom + ' ' + i.q + ' ' + i.unite)).join('\n')
  }
  I.lireIngredients = function (texte) {
    // Ce que la personne a écrit fait foi : seuls un chiffre peut-être mal lu ou une quantité incomprise sont refusés.
    return String(texte || '').split('\n').map((l) => l.replace(/^\s*⚠\s*/, '').trim()).filter(Boolean).map((l) => {
      const i = I.ingredientDepuisLigne(l)
      if (!i || (i.doute && /^(chiffre|quantité non comprise)/.test(i.raison || ''))) throw new Error('À vérifier · ' + l + ' (exemples : farine 200 g · œufs 3 pc · sel, poivre)')
      delete i.doute; delete i.raison
      if (i.q > 0 && !CONVERSION.test(l)) delete i.ligne
      return i
    })
  }

  /* Affichage d'un ingrédient sur la fiche (esc fourni par l'appli). */
  /* Une quantité lisible : ½, 1 ¼, 2,5… (pièces), 150 ou 7,5 (g, ml). */
  const FR = [[0.25, '¼'], [0.5, '½'], [0.75, '¾'], [1 / 3, '⅓'], [2 / 3, '⅔']]
  I.quantiteTexte = function (q, unite) {
    if (!(q > 0)) return '0'
    if (unite === 'pc') {
      const e = Math.floor(q + 1e-9), f = q - e
      if (f < 0.02) return String(e)
      const s = FR.find(([v]) => Math.abs(f - v) < 0.02)
      if (s) return (e ? e + ' ' : '') + s[1]
    }
    const r = q >= 10 ? Math.round(q) : Math.round(q * 10) / 10
    return String(r).replace('.', ',')
  }
  I.htmlIngredient = function (i, esc) {
    let h = i.q === 0 && i.ligne ? esc(i.ligne) : esc(i.nom) + ' · ' + I.quantiteTexte(i.q, i.unite) + ' ' + i.unite
    if (i.q !== 0 && i.ligne && (i.doute || CONVERSION.test(i.ligne))) h += ' <small class="ligne-origine">(' + esc(i.ligne) + ')</small>'
    if (i.doute) h = '<span class="doute">⚠️ ' + h + ' <small>' + esc(i.raison || 'quantité douteuse') + ' : vérifie avec l’original.</small></span>'
    return h
  }

  /* Liens reçus par « Partager ». */
  I.lien = function (texte) {
    const m = String(texte || '').match(/https?:\/\/[^\s<>"']+/i)
    return m ? m[0].replace(/[).,;!?»]+$/, '') : ''
  }
  I.estInstagram = (u) => /^https?:\/\/([^/?#]*\.)?(instagram\.com|instagr\.am)(\/|$)/i.test(String(u || ''))
})(globalThis)
