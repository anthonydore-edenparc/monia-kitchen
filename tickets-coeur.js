/* MONIA V0.29 — Kitchen : lire un ticket de caisse (PDF téléchargé depuis le compte du magasin, ou photo lue par Gemini).
   Sans écran (essayé seul dans les tests). Format observé : tickets Intermarché (« MONTANT DU », « … EUR A »).
   Règles :
   - on ne devine rien : une ligne non comprise est signalée, jamais inventée ;
   - contrôle : la somme des lignes (articles + remises) doit tomber juste sur le total du ticket ;
   - le numéro de carte de fidélité, le mode de paiement et la monnaie rendue ne sont JAMAIS gardés. */
'use strict'
;(function (G) {
  const T = (G.TicketsKitchen = {})
  const nb = (s) => { const n = parseFloat(String(s).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null }
  const arrondi = (x) => Math.round(x * 100) / 100
  const propre = (s, max) => String(s || '').replace(/\s+/g, ' ').trim().slice(0, max || 80)
  const RE = {
    article: /^(.+?) (-?\d+,\d{2}) EUR ([A-Z])$/,
    prixSeul: /^(-?\d+,\d{2}) EUR ([A-Z])$/,
    poids: /^(\d+,\d{3}) kg X (-?\d+,\d{2}) ?EURO\/kg(?: (-?\d+,\d{2}) EUR ([A-Z]))?$/,
    quantite: /^(\d+) X (-?\d+,\d{2}) EUR(?: (-?\d+,\d{2}) EUR ([A-Z]))?$/,
    remiseSeule: /^(-\d+,\d{2})$/,
    heure: /^(\d{1,2}):(\d{2}):(\d{2})$/,
    jour: /^(\d{1,2})\/(\d{2})\/(\d{4})$/,
    remise: /^(.+?) (-\d+,\d{2})$/,
    total: /^MONTANT DU(?: (\d+,\d{2}) EUR)?$/,
    montantSeul: /^(\d+,\d{2}) EUR$/,
    date: /(\d{1,2}):(\d{2}):(\d{2}) +(\d{1,2})\/(\d{2})\/(\d{4})/,
    nombre: /Nombre d'articles vendus= ?(\d+)/,
    ville: /^(\d{5}) (.+)$/,
    pdv: /pdv(\d+)@/i,
    ignore: /^(Dont .*ECO-PART.*|\d+ \d+E=\d+ ?Vignette|\d+ Total .*|Total .*Vign.*)$/i
  }

  /* Le texte du ticket, ligne par ligne → le ticket. Accepte les deux découpages : « LIBELLÉ 1,56 EUR A » sur une ligne,
     ou le libellé puis le prix sur la ligne suivante (selon la façon dont le PDF est lu). */
  T.lire = function (texte) {
    const L = (Array.isArray(texte) ? texte : String(texte || '').split(/\r?\n/)).map((l) => String(l).replace(/[\u00a0\s]+/g, ' ').trim())
    const t = { magasin: '', ville: '', pdv: '', date: '', articles: [], remises: [], total: null, nb: null, inconnues: [] }
    const iMail = L.findIndex((l) => RE.pdv.test(l))
    const iTotal = L.findIndex((l) => RE.total.test(l))
    if (iTotal < 0) return Object.assign(t, { ok: false, erreur: 'Ce n’est pas un ticket lisible (pas de « MONTANT DU »).' })
    const entete = L.slice(0, iMail >= 0 ? iMail + 1 : Math.min(6, iTotal)).filter(Boolean)
    t.magasin = propre(entete[0], 60)
    const v = entete.map((l) => l.match(RE.ville)).find(Boolean)
    if (v) t.ville = propre(v[2], 40)
    if (iMail >= 0) t.pdv = L[iMail].match(RE.pdv)[1]
    let debut = iMail >= 0 ? iMail + 1 : 0
    if (iMail < 0) { const j = L.findIndex((l) => /^FAX|^T[ée]l/i.test(l)); if (j >= 0) debut = j + 1 }
    let nom = null, mesure = null
    const ajouter = (libelle, prix, tva, m) => {
      const a = { libelle: propre(libelle, 80), prix: nb(prix), tva }
      if (m) Object.assign(a, m)
      if (a.libelle && a.prix != null) t.articles.push(a)
    }
    for (let i = debut; i < iTotal; i++) {
      const l = L[i]
      if (!l || l === '.' || RE.ignore.test(l)) continue
      let m
      if ((m = l.match(RE.poids)) || (m = l.match(RE.quantite))) {
        const enKg = RE.poids.test(l)
        const mes = enKg ? { q: nb(m[1]), u: 'kg', pu: nb(m[2]) } : { q: +m[1], u: 'pc', pu: nb(m[2]) }
        if (m[3] != null) { ajouter(nom || '?', m[3], m[4], mes); nom = null; mesure = null } else mesure = mes
        continue
      }
      if ((m = l.match(RE.prixSeul)) && nom) { ajouter(nom, m[1], m[2], mesure); nom = null; mesure = null; continue }
      if ((m = l.match(RE.remiseSeule)) && nom) { t.remises.push({ libelle: propre(nom, 80), montant: nb(m[1]) }); nom = null; continue }
      if ((m = l.match(RE.article))) { if (nom) t.inconnues.push(nom); ajouter(m[1], m[2], m[3]); nom = null; mesure = null; continue }
      if ((m = l.match(RE.remise))) { if (nom) t.inconnues.push(nom); t.remises.push({ libelle: propre(m[1], 80), montant: nb(m[2]) }); nom = null; continue }
      if (nom) t.inconnues.push(nom)
      nom = l
    }
    if (nom) t.inconnues.push(nom)
    const mt = L[iTotal].match(RE.total)
    t.total = mt[1] ? nb(mt[1]) : nb(((L[iTotal + 1] || '').match(RE.montantSeul) || [])[1])
    const n = L.map((l) => l.match(RE.nombre)).find(Boolean)
    if (n) t.nb = +n[1]
    let d = L.map((l) => l.match(RE.date)).find(Boolean)
    if (!d) { const h = L.map((l) => l.match(RE.heure)).find(Boolean), j = L.map((l) => l.match(RE.jour)).find(Boolean); if (h && j) d = [null, h[1], h[2], h[3], j[1], j[2], j[3]] }
    if (d) t.date = d[6] + '-' + d[5] + '-' + d[4].padStart(2, '0') + 'T' + d[1].padStart(2, '0') + ':' + d[2] + ':' + d[3]
    // Une ligne annulée en caisse (même libellé, montant opposé) : les deux disparaissent (la somme ne change pas).
    for (let i = t.articles.length - 1; i >= 0; i--) {
      const a = t.articles[i]
      if (!(a.prix < 0)) continue
      const j = t.articles.findIndex((b, k) => k < i && b.libelle === a.libelle && Math.abs(b.prix + a.prix) < 0.005)
      if (j >= 0) { t.articles.splice(i, 1); t.articles.splice(j, 1); i-- }
    }
    return T.controler(t)
  }

  /* La somme des lignes doit tomber juste sur le total. */
  /* Le texte d'un ticket PDF (Intermarché « Mes achats ») : les morceaux de texte regroupés en lignes (même hauteur),
     de haut en bas, puis de gauche à droite. pdfjs = la bibliothèque PDF.js déjà présente dans Kitchen ; rien ne sort. */
  T.lignesPdf = async function (pdfjs, donnees) {
    const pdf = await pdfjs.getDocument({ data: donnees, isEvalSupported: false, useWorkerFetch: false, disableFontFace: true }).promise
    const lignes = []
    try {
      for (let j = 1; j <= Math.min(pdf.numPages, 8); j++) {
        const items = (await (await pdf.getPage(j)).getTextContent()).items.filter((x) => x && typeof x.str === 'string' && x.str.trim())
        const groupes = []
        for (const it of items) {
          const y = it.transform[5]
          let g = groupes.find((x) => Math.abs(x.y - y) < 2.5)
          if (!g) { g = { y, mots: [] }; groupes.push(g) }
          g.mots.push({ x: it.transform[4], s: it.str })
        }
        groupes.sort((a, b) => b.y - a.y)
        for (const g of groupes) lignes.push(g.mots.sort((a, b) => a.x - b.x).map((m) => m.s).join(' '))
      }
    } finally { await pdf.destroy() }
    return lignes
  }
  // Un ticket gardé (l, p…) remis au format de lecture (libelle, prix…), pour le recontrôler après une correction.
  T.versLecture = function (el) {
    return {
      magasin: el.magasin, ville: el.ville || '', date: el.date, total: el.total, nb: el.nb == null ? null : el.nb, inconnues: [],
      articles: (el.articles || []).map((a) => { const x = { libelle: a.l, prix: a.p }; if (a.q != null) { x.q = a.q; x.u = a.u; if (a.pu) x.pu = a.pu } if (a.doute) x.doute = true; return x }),
      remises: (el.remises || []).map((r) => ({ libelle: r.l, montant: r.p }))
    }
  }
  // Une correction à la main : une ligne par article « LIBELLÉ ; prix » (« ; 2,765 kg » ou « ; 5 pc » en plus si besoin) ;
  // un prix négatif est une réduction. Renvoie null si une ligne n'est pas comprise.
  T.depuisTexte = function (texte) {
    const articles = [], remises = [], erreurs = []
    for (const brute of String(texte || '').split(/\r?\n/)) {
      const l = brute.trim()
      if (!l) continue
      const m = l.match(/^(.+?)\s*;\s*(-?\d+(?:[.,]\d{1,2})?)\s*(?:€|EUR)?\s*(?:;\s*(\d+(?:[.,]\d+)?)\s*(kg|pc)\s*)?$/i)
      if (!m) { erreurs.push(l); continue }
      const libelle = propre(m[1], 80).toUpperCase(), prix = arrondi(nb(m[2]))
      if (prix < 0) { remises.push({ libelle, montant: prix }); continue }
      const a = { libelle, prix }
      if (m[3]) { const q = nb(m[3]), u = m[4].toLowerCase(); if (q > 0 && !(u === 'pc' && q === 1)) { a.q = q; a.u = u; a.pu = arrondi(prix / q) } }
      articles.push(a)
    }
    return { articles, remises, erreurs }
  }
  T.versTexte = function (el) {
    const n = (x) => String(x).replace('.', ',')
    return (el.articles || []).map((a) => a.l + ' ; ' + n(a.p.toFixed(2)) + (a.q != null ? ' ; ' + n(a.q) + ' ' + a.u : '')).concat((el.remises || []).map((r) => r.l + ' ; ' + n(r.p.toFixed(2)))).join('\n')
  }
  // Une contenance tapée à la main (« 500 g », « 1 l », « 75 cl », « 6 ») vers g / ml / pc.
  T.contenance = function (s) {
    const brut = String(s || '').trim().toLowerCase().replace(/\s+/g, ' ')
    // V0.29.2 : « pièce », « à la pièce », « unité » sans chiffre = 1 pièce ; « au kilo », « vrac » = rien à garder (le poids vient du ticket).
    if (/^(à |a )?(la )?(pi[eè]ces?|pcs?|unit[ée]s?)$/.test(brut)) return { quantite: 1, unite: 'pc' }
    if (/^(au |le )?(kilo|kg|poids|vrac)$/.test(brut)) return { vide: true }
    const lot = brut.match(/^(?:lot de |x ?)(\d{1,3})$/)
    if (lot) return +lot[1] > 0 ? { quantite: +lot[1], unite: 'pc' } : null
    const m = brut.replace(',', '.').match(/^(\d+(?:\.\d+)?)\s*(kg|g|gr|l|cl|ml|pc|pcs|pièces?|pieces?)?$/)
    if (!m) return null
    const v = parseFloat(m[1]), u = m[2] || 'pc'
    if (!(v > 0)) return null
    if (u === 'kg') return { quantite: Math.round(v * 1000), unite: 'g' }
    if (u === 'g' || u === 'gr') return { quantite: Math.round(v), unite: 'g' }
    if (u === 'l') return { quantite: Math.round(v * 1000), unite: 'ml' }
    if (u === 'cl') return { quantite: Math.round(v * 10), unite: 'ml' }
    if (u === 'ml') return { quantite: Math.round(v), unite: 'ml' }
    return { quantite: Math.round(v), unite: 'pc' }
  }
  T.texteContenance = function (x) {
    if (!x || !x.quantite || !x.unite) return ''
    if (x.unite === 'g') return x.quantite >= 1000 ? String(x.quantite / 1000).replace('.', ',') + ' kg' : x.quantite + ' g'
    if (x.unite === 'ml') return x.quantite >= 1000 ? String(x.quantite / 1000).replace('.', ',') + ' l' : x.quantite >= 10 && x.quantite % 10 === 0 ? x.quantite / 10 + ' cl' : x.quantite + ' ml'
    return x.quantite + ' pc'
  }

  T.controler = function (t) {
    const somme = arrondi(t.articles.reduce((s, a) => s + (a.prix || 0), 0) + t.remises.reduce((s, r) => s + (r.montant || 0), 0))
    t.somme = somme
    t.ok = !!t.articles.length && t.total != null
    t.controle = t.ok && Math.abs(somme - t.total) < 0.011 ? 'ok' : 'ecart'
    if (!t.ok && !t.erreur) t.erreur = 'Aucun article ou pas de total.'
    return t
  }

  /* Ce que Gemini a lu sur la photo d'un ticket papier → le même ticket (toujours « à vérifier »). */
  T.depuisLecture = function (o) {
    const t = { magasin: propre(o && o.magasin, 60), ville: propre(o && o.ville, 40), pdv: '', date: '', articles: [], remises: [], total: null, nb: null, inconnues: [] }
    if (!o || o.lisible === false) return Object.assign(t, { ok: false, controle: 'ecart', erreur: 'Ticket illisible.' })
    const d = String(o.date || '').match(/^(\d{4})-(\d{2})-(\d{2})/)
    const h = String(o.heure || '').match(/^(\d{1,2}):(\d{2})/)
    if (d) t.date = d[1] + '-' + d[2] + '-' + d[3] + 'T' + (h ? h[1].padStart(2, '0') + ':' + h[2] : '12:00') + ':00'
    for (const a of (Array.isArray(o.articles) ? o.articles : []).slice(0, 300)) {
      const prix = typeof a.prix === 'number' ? a.prix : nb(a.prix)
      if (!a || !a.libelle || prix == null) continue
      const x = { libelle: propre(a.libelle, 80).toUpperCase(), prix: arrondi(prix) }
      const q = typeof a.quantite === 'number' ? a.quantite : nb(a.quantite)
      if (q && q > 0 && (a.unite === 'kg' || a.unite === 'pc') && !(a.unite === 'pc' && q === 1)) { x.q = q; x.u = a.unite; const pu = typeof a.prixUnitaire === 'number' ? a.prixUnitaire : nb(a.prixUnitaire); if (pu) x.pu = pu }
      if (a.doute === true) x.doute = true
      t.articles.push(x)
    }
    for (const r of (Array.isArray(o.remises) ? o.remises : []).slice(0, 50)) {
      const m = typeof r.montant === 'number' ? r.montant : nb(r.montant)
      if (r && r.libelle && m != null) t.remises.push({ libelle: propre(r.libelle, 80).toUpperCase(), montant: -Math.abs(arrondi(m)) })
    }
    t.total = typeof o.total === 'number' ? arrondi(o.total) : nb(o.total)
    return T.controler(t)
  }

  /* Un identifiant stable : le même ticket ajouté deux fois (PDF puis photo, ou deux téléphones) ne compte qu'une fois. */
  T.id = function (t) {
    const s = [t.pdv || t.magasin, t.date.slice(0, 16), (t.total || 0).toFixed(2)].join('|')
    let h = 2166136261
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 }
    return 'ti_' + h.toString(36) + (t.date ? t.date.slice(0, 10).replace(/-/g, '') : '')
  }
  T.idLibelle = function (libelle) {
    const s = propre(libelle, 80).toUpperCase()
    let h = 2166136261
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0 }
    return 'li_' + h.toString(36)
  }

  /* L'élément Kitchen (collection « tickets ») : seulement ce qui sert, rien sur la carte ni le paiement. */
  T.element = function (t, extra) {
    return Object.assign({
      magasin: t.magasin || 'Magasin', ville: t.ville || undefined, date: t.date, total: t.total, nb: t.nb || undefined,
      articles: t.articles.map((a) => { const x = { l: a.libelle, p: a.prix }; if (a.q != null) { x.q = a.q; x.u = a.u; if (a.pu) x.pu = a.pu } if (a.doute) x.doute = true; return x }),
      remises: t.remises.map((r) => ({ l: r.libelle, p: r.montant })),
      controle: t.controle, somme: t.somme
    }, extra || {})
  }

  /* Un nom lisible proposé sans IA (« FIORINI TORTI BLE CO » → « fiorini torti ble co ») : la personne corrige une fois. */
  // Une première proposition sans IA : le libellé en minuscules, sans « VRAC », « PIECE » ni contenance (500G, 1L, X6).
  T.nomSimple = function (libelle) {
    const s = propre(libelle, 80).toLowerCase()
    const n = s.replace(/\b\d+(?:[.,]\d+)? ?(kg|g|gr|cl|ml|l)\b/g, ' ').replace(/\bx ?\d{1,2}\b|\b\d{1,2} ?x\b/g, ' ').replace(/\b(vrac|vra|piece|pièce|pce|pc|bq|barq|sach)\b/g, ' ').replace(/\s+/g, ' ').trim() || s
    return n.charAt(0).toUpperCase() + n.slice(1)
  }
  /* Une quantité écrite dans le libellé (« LAITUE 320G », « 1,5L », « X6 ») → pour les stocks. */
  T.quantiteDansLibelle = function (libelle) {
    const s = String(libelle).toUpperCase()
    let m = s.match(/(\d+(?:[.,]\d+)?) ?(KG|G|GR|CL|ML|L)\b/)
    if (m) {
      const v = nb(m[1]), u = m[2]
      if (u === 'KG') return { quantite: v * 1000, unite: 'g' }
      if (u === 'G' || u === 'GR') return { quantite: v, unite: 'g' }
      if (u === 'L') return { quantite: v * 1000, unite: 'ml' }
      if (u === 'CL') return { quantite: v * 10, unite: 'ml' }
      return { quantite: v, unite: 'ml' }
    }
    m = s.match(/\bX ?(\d{1,2})\b|\b(\d{1,2}) ?X\b/)
    if (m) return { quantite: +(m[1] || m[2]), unite: 'pc' }
    return null
  }

  /* Ce qu'un article ajoute aux stocks, avec le nom choisi pour son libellé. */
  T.versStock = function (a, nomLibelle) {
    if (!nomLibelle || nomLibelle.ignore || !nomLibelle.nom) return null
    if (a.u === 'kg') return { nom: nomLibelle.nom, unite: 'g', q: Math.round(a.q * 1000) }
    const n = a.u === 'pc' ? a.q : 1
    if (nomLibelle.quantite && nomLibelle.unite) return { nom: nomLibelle.nom, unite: nomLibelle.unite, q: Math.round(n * nomLibelle.quantite) }
    return { nom: nomLibelle.nom, unite: 'pc', q: n }
  }

  /* Dépenses par mois et par semaine (lundi), et prix par libellé. */
  T.depenses = function (tickets) {
    const mois = new Map(), semaines = new Map()
    for (const t of tickets) {
      if (!t.date || t.total == null) continue
      const d = new Date(t.date.slice(0, 10) + 'T12:00:00')
      const m = t.date.slice(0, 7)
      mois.set(m, arrondi((mois.get(m) || 0) + t.total))
      const lundi = new Date(d); lundi.setDate(d.getDate() - ((d.getDay() + 6) % 7))
      const k = lundi.toISOString().slice(0, 10)
      semaines.set(k, arrondi((semaines.get(k) || 0) + t.total))
    }
    return { mois: [...mois].sort((a, b) => b[0].localeCompare(a[0])), semaines: [...semaines].sort((a, b) => b[0].localeCompare(a[0])) }
  }
  T.prix = function (tickets) {
    const p = new Map()
    for (const t of tickets) for (const a of t.articles || []) {
      if (!(a.p > 0)) continue
      const unitaire = a.u === 'kg' ? a.pu : a.u === 'pc' ? a.pu : a.p
      if (!unitaire) continue
      const x = p.get(a.l) || { libelle: a.l, parKg: a.u === 'kg', releves: [] }
      x.releves.push({ date: t.date, prix: unitaire })
      p.set(a.l, x)
    }
    return [...p.values()].map((x) => {
      x.releves.sort((a, b) => a.date.localeCompare(b.date))
      const v = x.releves.map((r) => r.prix)
      return Object.assign(x, { dernier: v[v.length - 1], premier: v[0], min: Math.min(...v), max: Math.max(...v), fois: v.length })
    }).sort((a, b) => b.fois - a.fois || a.libelle.localeCompare(b.libelle))
  }
})(globalThis)
