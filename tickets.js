/* MONIA V0.29 — Kitchen : les tickets de caisse.
   - PDF (Intermarché « Mes achats ») : lus sur l'appareil, sans IA, sans Internet ; le total est contrôlé.
   - Photo d'un ticket papier (téléphone) : lue par Gemini via le relais Google, avec l'accord de la personne
     (le même que pour les recettes) ; l'original est gardé ; la fiche est « à vérifier ».
   - Historique, dépenses par semaine et par mois, prix de chaque produit et son évolution.
   - Noms clairs des produits : Kitchen propose, une personne valide une fois, Kitchen s'en souvient.
   - Ranger les achats dans les stocks : Kitchen propose, une personne valide.
   Jamais gardés : le numéro de carte de fidélité, le moyen de paiement (le lecteur s'arrête au total). */
;(function () {
  'use strict'
  const T = globalThis.TicketsKitchen
  const U = globalThis.ImportKitchenUI && ImportKitchenUI.outils
  if (!T || !U || typeof put !== 'function') return
  const { relais, original, garderLocal, lireLocal, preparerImage, avecAccord, accord, reglages, aleatoire, message, MESSAGES, TELEPHONE, nomAppareil, quand, montrerOriginal, VERS } = U

  const CONSIGNE_TICKET = 'Tu lis la photo d’un ticket de caisse de supermarché (en France). Les photos se suivent du haut vers le bas du ticket et peuvent se recouvrir : ne compte jamais deux fois la même ligne. ' +
    'Réponds seulement en JSON : {"lisible": true, "magasin": "…", "ville": "…", "date": "AAAA-MM-JJ", "heure": "HH:MM", "articles": [{"libelle": "…", "quantite": 1, "unite": "pc", "prixUnitaire": 1.09, "prix": 1.09, "doute": false}], "remises": [{"libelle": "…", "montant": -0.5}], "total": 0}. ' +
    'Règles : recopie chaque libellé exactement comme il est imprimé, en majuscules, sans le corriger. Une entrée par article, avec le montant de la ligne en euros (nombre avec un point). ' +
    'Article au poids (« 1,234 kg X 2,99 EUR/kg ») : quantite en kg, unite "kg", prixUnitaire au kilo ; son libellé est la ligne du dessus. Article multiplié (« 5 X 1,09 EUR ») : quantite 5, unite "pc", prixUnitaire 1.09. ' +
    'Les réductions (lignes négatives, « 2EME A -60% », « LOT », « DEGRESSIF », « 1+1 », « REMISE ») vont dans "remises" avec un montant négatif. Une ligne annulée en caisse (le même article en positif puis en négatif) : ne mets ni l’une ni l’autre. ' +
    'Ignore les lignes « Dont … ECO-PART », les vignettes, le moyen de paiement, la TVA, les numéros de carte (fidélité ou bancaire) et tout ce qui suit le total : ne les recopie jamais. ' +
    '"total" est le montant à payer (« MONTANT DU », « TOTAL », « A PAYER »). Si un chiffre est difficile à lire, mets ta meilleure lecture et "doute": true. N’invente rien. Si ce n’est pas un ticket de caisse ou s’il est illisible, réponds {"lisible": false}.'
  const CONSIGNE_NOMS = 'Voici des libellés de produits imprimés sur des tickets de caisse de supermarché (en France), un par ligne. Pour chacun, propose un nom court et clair en français, comme sur une liste de courses (exemple : « FIORINI TORTI BLE CO » → « Pâtes torti au blé complet »). ' +
    'Réponds seulement en JSON : {"noms": [{"libelle": "le libellé recopié tel quel", "nom": "…", "contenance": {"quantite": 500, "unite": "g"}, "aliment": true}]}. ' +
    '"contenance" seulement si elle est écrite dans le libellé (unite "g", "ml" ou "pc"), sinon null. "aliment" vaut false pour ce qui ne va pas dans les placards de la cuisine (hygiène, entretien, maison, sacs, vignettes). Si tu ne comprends pas un libellé, recopie-le en minuscules avec "aliment": true. N’invente pas de marque.'
  const MOIS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']

  /* ---------- Petits outils ---------- */
  const euros = (x) => (Number(x) || 0).toLocaleString('fr', { style: 'currency', currency: 'EUR' })
  const jour = (d, an) => { const x = new Date(String(d).slice(0, 10) + 'T12:00:00'); return x.getDate() + ' ' + MOIS[x.getMonth()] + (an ? ' ' + x.getFullYear() : '') }
  const dateLocale = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19) }
  const tickets = () => rows('tickets').slice().sort((a, b) => b.date.localeCompare(a.date))
  const comptes = (l) => l.filter((t) => t.statut !== 'a-verifier' && t.total > 0)
  const noms = () => new Map(rows('libelles').map((x) => [x.libelle, x]))
  const recent = (t) => Date.now() - Date.parse(t.date) < 4 * 864e5
  const aRanger = (t) => !t.stocks && t.statut !== 'a-verifier' && recent(t)
  function nomHtml (l, N) {
    const x = N.get(l)
    if (x && x.ignore) return '<span class="ticket-ignore">' + esc(x.nom) + '</span><br><small>' + esc(l) + '</small>'
    if (x) return '<b>' + esc(x.nom) + '</b><br><small>' + esc(l) + '</small>'
    return '<b>' + esc(l) + '</b><br><small class="ticket-anommer">à nommer</small>'
  }
  const quantite = (a) => (a.u === 'kg' ? String(a.q).replace('.', ',') + ' kg × ' + euros(a.pu) + '/kg' : a.u === 'pc' ? a.q + ' × ' + euros(a.pu) : '')
  // Les libellés sans nom, avec le nombre de tickets où ils apparaissent ; min = seuil (V0.29.1 : 2 achats par défaut).
  const SEUIL = 2
  function aNommer (l, N, min) {
    const n = new Map()
    for (const t of l) for (const lib of new Set(t.articles.map((a) => a.l))) if (!N.has(lib)) n.set(lib, (n.get(lib) || 0) + 1)
    return [...n].filter((x) => !min || x[1] >= min).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }
  function doublon (el, sauf) {
    const id = T.id(T.versLecture(el))
    return rows('tickets').find((x) => x.id !== sauf && (x.id === id || (x.date.slice(0, 16) === el.date.slice(0, 16) && Math.abs(x.total - el.total) < 0.005)))
  }
  function journal (quoi) {
    const j = find('imports', 'im_journal')
    put('imports', { parti: ((j && j.parti) || []).concat([{ le: now(), vers: 'gemini', quoi: String(quoi).slice(0, 120) }]).slice(-40) }, 'im_journal')
  }
  // Pour « Ce qui est parti » (Mon espace) : les tickets en photo et les noms proposés par Gemini.
  function envois () {
    const l = rows('tickets').filter((t) => t.origine && t.origine.parti).flatMap((t) => t.origine.parti.map((e) => Object.assign({ nom: 'Ticket du ' + jour(t.date) }, e)))
    const j = find('imports', 'im_journal')
    return l.concat(((j && j.parti) || []).map((e) => Object.assign({ nom: 'Noms des produits' }, e)))
  }

  /* ---------- L'onglet « Tickets » ---------- */
  let toutVoir = false
  globalThis.ticketsPage = function () {
    const l = tickets(), N = noms(), n = aNommer(l, N, SEUIL).length
    const av = l.filter((t) => t.statut === 'a-verifier'), ranger = l.filter(aRanger)
    return card('Ajouter un ticket', 'tickets.ajouter',
      '<div class="row import-choix">' + (TELEPHONE ? btn('📷 Ticket en photo', () => ouvrirPhoto(), 'tickets.photo', 'primary') + ' ' : '') +
      '<label class="bouton' + (TELEPHONE ? '' : ' primary') + '" data-point="cuisine.tickets.pdf">📄 Tickets PDF<input id=ticketsPdf type=file accept="application/pdf,.pdf" multiple hidden></label> ' +
      btn('❓ Comment faire', aide, 'tickets.aide') + '</div>' +
      '<p><small>' + (TELEPHONE ? 'Juste après les courses : 📷 photo du ticket. Ou le ticket PDF de l’appli du magasin : « Partager » puis « Kitchen ».' : 'Choisis un ou plusieurs tickets PDF téléchargés depuis ton compte du magasin. Ils sont lus ici, sans Internet.') + '</small></p>') +
      (av.length ? '<p class="import-compte">⚠️ ' + av.length + ' ticket' + (av.length > 1 ? 's' : '') + ' en photo à vérifier</p>' : '') +
      (ranger.length ? '<p class="import-compte">📦 ' + ranger.length + ' ticket' + (ranger.length > 1 ? 's' : '') + ' récent' + (ranger.length > 1 ? 's' : '') + ' à ranger dans les stocks</p>' : '') +
      (l.length ? '<div class=row>' + btn('🏷️ Noms des produits' + (n ? ' (' + n + ' à nommer)' : ''), () => ouvrirNoms(), 'tickets.noms', n ? 'primary' : '') + ' ' + btn('💶 Prix des produits', ouvrirPrix, 'tickets.prix') + (rows('libelles').length ? ' ' + btn('✏️ Modifier un nom', ouvrirModifier, 'tickets.renommer') : '') + '</div>' : '') +
      depenses(l) +
      card('Mes tickets', 'tickets.liste', l.length
        ? (toutVoir ? l : l.slice(0, 20)).map((t) => ligneTicket(t)).join('') + (l.length > 20 && !toutVoir ? btn('Voir les ' + l.length + ' tickets', () => { toutVoir = true; render() }, 'tickets.liste') : '')
        : '<p>Aucun ticket pour l’instant.</p>')
  }
  function ligneTicket (t) {
    const etat = t.statut === 'a-verifier' ? (t.origine && t.origine.lecture === 'en-cours' ? '⏳ lecture…' : '⚠️ à vérifier') : t.controle === 'ok' ? '✓ total juste' : '⚠️ écart'
    return '<div class="ticket-ligne"><span><b>' + esc(jour(t.date, true)) + '</b> · ' + esc(t.magasin) + '<br><small>' + t.articles.length + ' article' + (t.articles.length > 1 ? 's' : '') + ' · ' + etat + (aRanger(t) ? ' · 📦 à ranger' : '') + (t.source === 'photo' ? ' · 📷' : '') + '</small></span>' +
      '<b class="ticket-total">' + euros(t.total) + '</b>' + btn('Voir', () => detail(t.id), 'tickets.detail') + '</div>'
  }
  function depenses (l) {
    const v = comptes(l)
    if (!v.length) return ''
    const d = T.depenses(v), cle = (x) => x.toISOString().slice(0, 7)
    const ce = new Date(), avant = new Date(ce.getFullYear(), ce.getMonth() - 1, 15)
    const mois = new Map(d.mois), m1 = mois.get(cle(new Date(ce.getFullYear(), ce.getMonth(), 15))) || 0, m0 = mois.get(cle(avant)) || 0
    const sem = d.semaines.slice(0, 8), maxS = Math.max(...sem.map((x) => x[1]), 1), lesMois = d.mois.slice(0, 6), maxM = Math.max(...lesMois.map((x) => x[1]), 1)
    const barre = (label, x, max) => '<div class="ticket-barre"><span>' + esc(label) + '</span><progress max="' + max + '" value="' + x + '"></progress><b>' + euros(x) + '</b></div>'
    return card('Dépenses', 'tickets.depenses',
      '<p>Ce mois-ci : <b>' + euros(m1) + '</b> · le mois dernier : <b>' + euros(m0) + '</b></p>' +
      '<p><small>Par semaine (du lundi) :</small></p>' + sem.map(([k, x]) => barre('sem. du ' + jour(k), x, maxS)).join('') +
      '<details><summary>Par mois</summary>' + lesMois.map(([k, x]) => barre(MOIS[+k.slice(5) - 1] + ' ' + k.slice(0, 4), x, maxM)).join('') + '</details>' +
      '<p><small>D’après les tickets ajoutés dans Kitchen (les tickets en photo comptent une fois vérifiés).</small></p>')
  }

  /* ---------- Un ticket ---------- */
  function detail (id) {
    const t = find('tickets', id)
    if (!t) return
    const N = noms(), o = t.origine
    const enCours = o && o.lecture === 'en-cours'
    const controle = t.statut === 'a-verifier' && !t.articles.length ? ''
      : t.controle === 'ok' ? '<p class="ticket-ok">✓ Le total est juste : la somme des lignes fait bien ' + euros(t.total) + '.</p>'
        : '<p class="import-alerte">⚠️ Écart : les lignes font ' + euros(t.somme) + ', le total du ticket est ' + euros(t.total) + '. ' + (t.source === 'photo' ? 'Compare avec l’original, puis « Corriger ».' : 'Une ligne n’a peut-être pas été comprise : « Corriger ».') + '</p>'
    show('🧾 ' + jour(t.date, true) + ' · ' + t.magasin, 'tickets.detail',
      '<p><small>' + esc(t.date.slice(11, 16)) + (t.ville ? ' · ' + esc(t.ville) : '') + ' · ' + (t.source === 'photo' ? 'ticket en photo' : 'ticket PDF') + (t.par ? ' · ajouté depuis « ' + esc(t.par) + ' »' : '') + '</small></p>' +
      (o && o.message ? '<p class="import-alerte">' + esc(o.message) + '</p>' : '') +
      (enCours ? '<p>⏳ Lecture en cours… Tu peux fermer, le ticket se remplira tout seul.</p>' : '') +
      (t.statut === 'a-verifier' && t.articles.length ? '<p class="import-alerte">⚠️ Lu par l’IA : compare avec l’original (lignes ⚠️ surtout), puis « J’ai vérifié ».</p>' : '') +
      controle +
      (t.articles.length ? '<table class="ticket-table"><tbody>' + t.articles.map((a) => '<tr><td>' + btn('✏️', () => unNom(a.l, () => detail(id)), 'tickets.renommer', 'ticket-crayon') + nomHtml(a.l, N) + (a.q != null ? '<br><small>' + esc(quantite(a)) + '</small>' : '') + '</td><td class="num">' + (a.doute ? '<span title="chiffre douteux">⚠️</span> ' : '') + euros(a.p) + '</td></tr>').join('') +
        t.remises.map((r) => '<tr class="ticket-remise"><td>' + esc(r.l) + '</td><td class="num">' + euros(r.p) + '</td></tr>').join('') +
        '<tr class="ticket-somme"><td>Total payé</td><td class="num">' + euros(t.total) + '</td></tr></tbody></table>' : '') +
      '<div class=row>' +
      (o && (o.pages || []).length ? btn('📄 Voir l’original', () => montrerOriginal('ticket du ' + jour(t.date), o), 'tickets.original') + ' ' : '') +
      (t.statut === 'a-verifier' && t.articles.length && !enCours ? btn('✅ J’ai vérifié', () => verifie(id), 'tickets.verifier', 'primary') + ' ' : '') +
      (t.articles.length && !t.stocks && t.statut !== 'a-verifier' ? btn('📦 Ranger dans les stocks', () => ouvrirStocks(id), 'tickets.stocks', aRanger(t) ? 'primary' : '') + ' ' : '') +
      (!enCours ? btn('✏️ Corriger', () => corriger(id), 'tickets.corriger') + ' ' : '') +
      (o && (o.pages || []).length && !enCours && TELEPHONE ? btn('🔄 Relire', () => { $('modal').close(); lirePhoto(id) }, 'tickets.relire') + ' ' : '') +
      (aNommer([t], N).length ? btn('🏷️ Nommer les produits', () => ouvrirNoms(aNommer([t], N).map((x) => x[0])), 'tickets.noms') + ' ' : '') +
      btn('🗑️ Retirer ce ticket', () => { if (confirm('Retirer ce ticket de Kitchen ? (les stocks ne changent pas)')) change(() => del('tickets', id)) }, 'tickets.retirer') + '</div>' +
      (t.stocks === 'ranges' ? '<p><small>📦 Achats déjà rangés dans les stocks.</small></p>' : ''))
  }
  function verifie (id) {
    const t = find('tickets', id)
    if (!t) return
    const x = Object.assign({}, t)
    delete x.statut
    x.articles = x.articles.map((a) => { const b = Object.assign({}, a); delete b.doute; return b })
    change(() => put('tickets', x, id))
    detail(id)
  }
  function corriger (id) {
    const t = find('tickets', id)
    if (!t) return
    show('✏️ Corriger le ticket', 'tickets.corriger',
      '<p><small>Une ligne par article : <b>LIBELLÉ ; prix</b>. Au poids : « ; 2,765 kg » à la fin ; plusieurs pièces : « ; 5 pc ». Une réduction a un prix négatif.</small></p>' +
      field('Magasin', 'tkMagasin', t.magasin) +
      '<div class=row>' + field('Date', 'tkDate', t.date.slice(0, 10), 'date') + field('Heure', 'tkHeure', t.date.slice(11, 16), 'time') + field('Total payé (€)', 'tkTotal', String(t.total), 'number', 'step=0.01') + '</div>' +
      area('Lignes du ticket', 'tkLignes', T.versTexte(t)) +
      btn('Garder', () => {
        const total = Math.round(parseFloat(val('tkTotal').replace(',', '.')) * 100) / 100
        if (!Number.isFinite(total)) throw new Error('Le total doit être un nombre.')
        if (!/^\d{4}-\d{2}-\d{2}$/.test(val('tkDate')) || !/^\d{2}:\d{2}$/.test(val('tkHeure'))) throw new Error('Vérifie la date et l’heure.')
        const r = T.depuisTexte(val('tkLignes'))
        if (r.erreurs.length) throw new Error('Ligne non comprise : « ' + r.erreurs[0] + ' ». Exemple : PAIN COMPLET ; 1,20')
        const lu = T.controler({ magasin: val('tkMagasin') || 'Magasin', ville: t.ville || '', date: val('tkDate') + 'T' + val('tkHeure') + ':00', total, nb: t.nb == null ? null : t.nb, articles: r.articles, remises: r.remises, inconnues: [] })
        const x = Object.assign({}, t, T.element(lu, {}))
        delete x.statut
        if (!x.ville) delete x.ville
        if (!x.nb) delete x.nb
        verifier('tickets', Object.assign({}, x, { id, creeLe: now(), majLe: now() }))
        change(() => put('tickets', x, id))
        detail(id)
      }, 'tickets.corriger', 'primary'))
  }

  /* ---------- Les tickets PDF (lus ici, sans IA) ---------- */
  async function recevoirPdf (fichiers) {
    const ajoutes = [], deja = [], illisibles = []
    $('status').textContent = '⏳ Lecture des tickets…'
    for (const f of Array.from(fichiers || []).slice(0, 80)) {
      try {
        if (f.size > 8e6 || typeof pdfjsLib === 'undefined') throw new Error()
        const t = T.lire(await T.lignesPdf(pdfjsLib, await f.arrayBuffer()))
        if (t.total == null || !t.articles.length || !t.date) { illisibles.push(f.name || 'PDF'); continue }
        const el = T.element(t, { source: 'pdf', par: nomAppareil() })
        if (!el.ville) delete el.ville
        if (!el.nb) delete el.nb
        const id = T.id(t)
        if (doublon(el)) { deja.push(id); continue }
        verifier('tickets', Object.assign({}, el, { id, creeLe: now(), majLe: now() }))
        put('tickets', el, id)
        ajoutes.push(id)
      } catch (e) { illisibles.push(f.name || 'PDF') }
    }
    save()
    $('status').textContent = ''
    render()
    const l = ajoutes.map((id) => find('tickets', id)).filter(Boolean).sort((a, b) => a.date.localeCompare(b.date))
    const n = aNommer(tickets(), noms(), SEUIL).length, ecarts = l.filter((t) => t.controle !== 'ok').length
    show('🧾 Tickets PDF', 'tickets.bilan',
      (l.length ? '<p>✓ <b>' + l.length + ' ticket' + (l.length > 1 ? 's' : '') + ' ajouté' + (l.length > 1 ? 's' : '') + '</b>' + (l.length > 1 ? ' (du ' + jour(l[0].date, true) + ' au ' + jour(l[l.length - 1].date, true) + ')' : ' (' + jour(l[0].date, true) + ', ' + euros(l[0].total) + ')') + '.</p>' : '') +
      (l.length && !ecarts ? '<p class="ticket-ok">✓ Pour chacun, la somme des lignes est égale au total du ticket.</p>' : '') +
      (ecarts ? '<p class="import-alerte">⚠️ ' + ecarts + ' ticket' + (ecarts > 1 ? 's' : '') + ' avec un écart : ouvre-le' + (ecarts > 1 ? 's' : '') + ' pour vérifier.</p>' : '') +
      (deja.length ? '<p>' + deja.length + ' déjà dans Kitchen (pas ajouté' + (deja.length > 1 ? 's' : '') + ' deux fois).</p>' : '') +
      (illisibles.length ? '<p class="import-alerte">⚠️ Non reconnu' + (illisibles.length > 1 ? 's' : '') + ' : ' + illisibles.slice(0, 5).map(esc).join(', ') + '. Kitchen lit les tickets PDF de supermarché (texte, pas une image scannée).</p>' : '') +
      '<div class=row>' + (n ? btn('🏷️ Nommer les produits (' + n + ' achetés au moins ' + SEUIL + ' fois)', () => ouvrirNoms(), 'tickets.noms', 'primary') + ' ' : '') +
      (l.length === 1 && aRanger(l[0]) ? btn('📦 Ranger dans les stocks', () => ouvrirStocks(l[0].id), 'tickets.stocks') + ' ' : '') +
      (l.length === 1 ? btn('Voir le ticket', () => detail(l[0].id), 'tickets.detail') : '') + '</div>')
  }

  /* ---------- Le ticket papier en photo (téléphone, lu par Gemini) ---------- */
  let brouillon = []
  function ouvrirPhoto (recues) {
    if (!TELEPHONE) return
    brouillon = recues ? recues.slice(0, 6) : brouillon.length && $('modal').open ? brouillon : []
    const vignettes = brouillon.map((im, i) => '<figure class="import-vignette"><img alt="Photo ' + (i + 1) + '" src="' + im.data + '"><figcaption>Photo ' + (i + 1) + (im.floue ? ' · ⚠ semble floue' : '') + '</figcaption>' + btn('✕ Retirer', () => { brouillon.splice(i, 1); ouvrirPhoto(brouillon) }, 'tickets.photo') + '</figure>').join('')
    show('📷 Ticket en photo', 'tickets.photo',
      '<p>Pose le ticket à plat, bien éclairé, sans pli. Long ticket ? Prends-le en 2 ou 3 photos, du haut vers le bas, avec un petit recouvrement.</p>' +
      '<div class="row import-choix"><label class="bouton primary" data-point="cuisine.tickets.photo">📷 Prendre en photo<input id=tkCamera type=file accept="image/*" capture=environment hidden></label>' +
      '<label class="bouton" data-point="cuisine.tickets.photo">🖼️ Choisir des photos<input id=tkGalerie type=file accept="image/*" multiple hidden></label></div>' +
      (vignettes ? '<div class="import-vignettes">' + vignettes + '</div>' : '<p><small>Aucune photo pour l’instant.</small></p>') +
      (brouillon.some((im) => im.floue) ? '<p class="import-alerte">⚠ Une photo semble floue : si tu n’arrives pas à lire les prix en zoomant, reprends-la.</p>' : '') +
      '<div class=row>' + btn('🧾 Lire le ticket', () => {
        if (!brouillon.length) throw new Error('Prends d’abord le ticket en photo.')
        const images = brouillon
        brouillon = []
        $('modal').close()
        avecAccord(() => ajouterPhoto(images))
      }, 'tickets.lire', 'primary') + '</div>' +
      '<p><small>La photo est lue par Gemini (Google), avec ton accord. L’original est gardé dans Kitchen et le Drive, même si la lecture échoue. Le numéro de carte de fidélité et le paiement ne sont jamais gardés.</small></p>')
    const prendre = async (input) => {
      const fichiers = Array.from(input.files || []).filter((f) => /^image\//.test(f.type))
      $('status').textContent = '⏳ Préparation des photos…'
      for (const f of fichiers.slice(0, 6 - brouillon.length)) { try { brouillon.push(await preparerImage(f)) } catch (e) { alert(e.message) } }
      $('status').textContent = ''
      ouvrirPhoto(brouillon)
    }
    if ($('tkCamera')) $('tkCamera').onchange = (e) => prendre(e.target)
    if ($('tkGalerie')) $('tkGalerie').onchange = (e) => prendre(e.target)
  }
  async function ajouterPhoto (images) {
    const ref = 'or_' + aleatoire(), id = 'ti_' + ref.slice(3), pages = []
    for (let i = 0; i < images.length && i < 6; i++) {
      const nom = ref + '-p' + (i + 1) + '.jpg'
      await garderLocal(nom, images[i].data)
      pages.push({ nom, l: images[i].l, h: images[i].h })
    }
    put('tickets', { magasin: 'Ticket en photo', date: dateLocale(), total: 0, articles: [], remises: [], controle: 'ecart', source: 'photo', statut: 'a-verifier', par: nomAppareil(), origine: { type: 'ticket', ref, le: now(), par: nomAppareil(), parti: [], lecture: 'en-cours', pages } }, id)
    page = 'tickets'
    change(() => {})
    await lirePhoto(id)
  }
  async function lirePhoto (id) {
    const t = find('tickets', id)
    if (!t || !t.origine) return
    const o = structuredClone(t.origine)
    o.parti = o.parti || []
    o.lecture = 'en-cours'
    delete o.message
    put('tickets', Object.assign({}, t, { origine: o }), id)
    save(); if (page === 'tickets' && !$('modal').open) render()
    $('status').textContent = '⏳ Lecture du ticket…'
    const parti = (vers, quoi) => { o.parti = o.parti.concat([{ le: now(), vers, quoi: String(quoi).slice(0, 120) }]).slice(-40) }
    const fin = (champs, msg) => {
      const cour = find('tickets', id)
      if (!cour) return
      const oo = Object.assign({}, o, { lecture: champs.articles ? 'gemini' : 'aucune' })
      if (msg) oo.message = msg
      put('tickets', Object.assign({}, cour, champs, { origine: oo }), id)
      save()
      $('status').textContent = champs.articles ? '✓ Ticket lu : vérifie-le avec l’original.' : '🧾 Ticket gardé, non lu.'
      if (!$('modal').open && !document.querySelector('dialog.kitchen-calque[open]') && page === 'tickets') { render(); detail(id) }
    }
    try {
      const pages = o.pages || []
      const aDeposer = pages.filter((p) => !p.drive)
      for (const p of aDeposer) {
        const data = await lireLocal(p.nom)
        if (!data) return fin({}, MESSAGES.absent)
        const rep = await relais('original-deposer', { nom: p.nom, donnees: String(data).split(',')[1] || '' })
        if (!rep.ok) return fin({}, message(rep))
        p.drive = true
      }
      if (aDeposer.length) parti('drive', aDeposer.length + (aDeposer.length > 1 ? ' photos du ticket rangées' : ' photo du ticket rangée'))
      if (!reglages().gemini) return fin({}, 'La lecture automatique est coupée (Mon espace › Ajouter des recettes) : touche « ✏️ Corriger » pour recopier le ticket en regardant l’original.')
      if (accord() !== 'oui') return fin({}, 'Tu as refusé la lecture par Gemini : touche « ✏️ Corriger » pour recopier le ticket, ou accepte la lecture dans Mon espace.')
      const rep = await relais('lire', { original: o.ref, pages: pages.map((p) => p.nom), consigne: CONSIGNE_TICKET })
      ;(rep.envois || []).forEach((e) => { if (VERS[e.vers]) parti(e.vers, e.quoi.replace('image', 'photo').replace('à lire', 'du ticket à lire')) })
      if (!rep.ok) return fin({}, rep.erreur === 'action' || rep.erreur === 'format' ? 'Le relais doit être mis à jour (version 1.7) pour lire les tickets en photo.' : message(rep))
      if (rep.modele) o.moteur = String(rep.modele).slice(0, 60)
      const lu = T.depuisLecture(rep.resultat)
      if (lu.ok === false || !lu.articles.length || lu.total == null) return fin({}, 'Ticket illisible sur la photo : reprends-la (à plat, bien éclairée), puis « 🔄 Relire », ou « ✏️ Corriger » pour le recopier.')
      const el = T.element(lu, {})
      if (!el.date) el.date = t.date
      if (!el.ville) delete el.ville
      if (!el.nb) delete el.nb
      const autre = doublon(el, id)
      if (autre) {
        o.lecture = 'gemini'
        fin(Object.assign(el, { statut: 'a-verifier' }), 'Ce ticket semble déjà dans Kitchen (même date, même total) : retire l’un des deux.')
        return
      }
      fin(Object.assign(el, { statut: 'a-verifier' }), '')
    } catch (e) {
      fin({}, MESSAGES.defaut)
    }
  }

  /* ---------- Noms des produits : Kitchen propose, une personne valide une fois ----------
     V0.29.1 : seuls les produits achetés au moins 2 fois sont demandés (les autres gardent leur libellé, et peuvent être
     nommés plus tard) ; Gemini propose tous les noms d'un coup ; pages de 20 ; propositions gardées sur l'appareil. */
  const CLE_PROPOSITIONS = 'monia-cuisine.noms-proposes'
  const propositions = new Map((() => { try { return JSON.parse(localStorage.getItem(CLE_PROPOSITIONS) || '[]') } catch (e) { return [] } })())
  const garderPropositions = () => { try { localStorage.setItem(CLE_PROPOSITIONS, JSON.stringify([...propositions].slice(-600))) } catch (e) { /* plein : tant pis */ } }
  const LOT = 20
  let voirTout = false
  function ouvrirNoms (seulement) {
    const N = noms(), l = tickets()
    for (const k of [...propositions.keys()]) if (N.has(k)) propositions.delete(k)
    const frequents = aNommer(l, N, SEUIL), rares = aNommer(l, N).length - frequents.length
    const tous = seulement ? aNommer(l, N).filter((x) => seulement.includes(x[0])) : voirTout ? aNommer(l, N) : frequents
    const lot = tous.slice(0, LOT), sansProposition = tous.filter(([x]) => !propositions.has(x)).length
    const autres = !seulement && rares ? '<p><small>' + (voirTout ? 'Tous les produits sont affichés. ' : rares + ' produit' + (rares > 1 ? 's' : '') + ' acheté' + (rares > 1 ? 's' : '') + ' une seule fois : ' + (rares > 1 ? 'ils gardent' : 'il garde') + ' le libellé du ticket. ') + '</small>' + btn(voirTout ? 'Seulement ceux achetés au moins ' + SEUIL + ' fois' : 'Les nommer aussi', () => { voirTout = !voirTout; ouvrirNoms() }, 'tickets.noms') + '</p>' : ''
    if (!lot.length) return show('🏷️ Noms des produits', 'tickets.noms', '<p>✓ ' + (seulement ? 'Ces produits ont un nom.' : 'Tous les produits achetés au moins ' + SEUIL + ' fois ont un nom.') + '</p>' + autres + gardes())
    show('🏷️ Noms des produits (' + tous.length + ' à nommer)', 'tickets.noms',
      '<p><small>Un nom clair pour chaque libellé du ticket : il servira pour les prix, les stocks et les courses. Une seule fois par produit. Corrige ce qui ne va pas, puis « Valider ».</small></p>' +
      (TELEPHONE && sansProposition ? '<div class=row>' + btn('✨ Proposer les ' + Math.min(sansProposition, 240) + ' noms avec Gemini', () => avecAccord(() => proposer(tous.filter(([x]) => !propositions.has(x)).slice(0, 240).map((x) => x[0]), seulement)), 'tickets.noms', 'primary') + '</div><p><small>✨ Seuls les libellés des produits partent vers Gemini (pas les prix, ni les dates).</small></p>' : '') +
      (!TELEPHONE ? '<p><small>Sur le téléphone, Kitchen peut demander à Gemini de proposer tous les noms d’un coup.</small></p>' : '') +
      lot.map(([lib, n], i) => {
        const p = propositions.get(lib) || {}
        const q = p.contenance || T.quantiteDansLibelle(lib)
        return '<fieldset class="ticket-nom"><legend>' + esc(lib) + ' <small>· ' + n + ' ticket' + (n > 1 ? 's' : '') + (p.ia ? ' · ✨ proposé par Gemini' : '') + '</small></legend>' +
          field('Nom', 'nomP' + i, p.nom || T.nomSimple(lib)) + field('Contenance (facultatif)', 'conP' + i, T.texteContenance(q), 'text', 'placeholder="500 g, 1 l, 6, pièce…"') +
          '<label class="ticket-case"><input type=checkbox id="ignP' + i + '"' + (p.aliment === false ? ' checked' : '') + '> Pas pour la cuisine (hygiène, maison…)</label></fieldset>'
      }).join('') +
      '<div class=row>' + btn('✓ Valider ces ' + lot.length + ' noms', () => {
        const items = lot.map(([lib], i) => {
          const nom = val('nomP' + i), c = val('conP' + i)
          if (!nom) throw new Error('Il manque un nom pour « ' + lib + ' ».')
          const x = { libelle: lib, nom: nom.slice(0, 80) }
          if (c) { const q = T.contenance(c); if (!q) throw new Error('Contenance non comprise pour « ' + nom + ' » : exemple 500 g, 1 l, 6 ou pièce.'); if (!q.vide) { x.quantite = q.quantite; x.unite = q.unite } }
          if ($('ignP' + i).checked) x.ignore = true
          return x
        })
        change(() => items.forEach((x) => put('libelles', x, T.idLibelle(x.libelle))))
        items.forEach((x) => propositions.delete(x.libelle)); garderPropositions()
        $('status').textContent = '✓ ' + items.length + ' noms gardés' + (tous.length > items.length ? ', encore ' + (tous.length - items.length) + '.' : '.')
        ouvrirNoms(seulement)
      }, 'tickets.noms', 'primary') + '</div>' + autres + gardes())
  }
  async function proposer (libelles, seulement) {
    if (!reglages().gemini) return alert('La lecture par Gemini est coupée (Mon espace › Ajouter des recettes) : les noms restent proposés par Kitchen seule.')
    if (accord() !== 'oui') return alert('Tu as refusé la lecture par Gemini : les noms restent proposés par Kitchen seule.')
    let faits = 0, erreur = null
    for (let i = 0; i < libelles.length; i += 60) {
      const paquet = libelles.slice(i, i + 60)
      $('status').textContent = '⏳ Gemini propose des noms… (' + faits + ' / ' + libelles.length + ')'
      const rep = await relais('lire', { consigne: CONSIGNE_NOMS, texte: paquet.join('\n') })
      if (rep && (rep.envois || []).length) change(() => journal(paquet.length + ' libellés de produits à nommer'))
      if (!rep || !rep.ok) { erreur = rep && (rep.erreur === 'action' || rep.erreur === 'format') ? 'Le relais doit être mis à jour (version 1.7).' : message(rep); break }
      const l = rep.resultat && Array.isArray(rep.resultat.noms) ? rep.resultat.noms : []
      for (const x of l.slice(0, 80)) {
        if (!x || typeof x.libelle !== 'string' || typeof x.nom !== 'string' || !paquet.includes(x.libelle)) continue
        const c0 = x.contenance && T.contenance(x.contenance.quantite + ' ' + (x.contenance.unite || '')), c = c0 && !c0.vide ? c0 : null
        propositions.set(x.libelle, { nom: x.nom.trim().slice(0, 80), contenance: c || null, aliment: x.aliment !== false, ia: true })
      }
      faits += paquet.length
      garderPropositions()
    }
    $('status').textContent = erreur ? '' : '✨ ' + faits + ' noms proposés : vérifie-les, puis « Valider ».'
    if (erreur) alert(erreur + (faits ? ' (' + faits + ' noms déjà proposés)' : ''))
    ouvrirNoms(seulement)
  }
  function ouvrirModifier () { show('✏️ Modifier le nom d’un produit', 'tickets.renommer', gardes(ouvrirModifier, true)) }
  function gardes (retour, ouvert) {
    const l = rows('libelles').slice().sort((a, b) => a.nom.localeCompare(b.nom))
    if (!l.length) return ''
    setTimeout(() => { const c = $('tkNomsCherche'); if (c) c.oninput = () => { const q = c.value.trim().toLowerCase(); document.querySelectorAll('#modal .ticket-garde').forEach((d) => { d.hidden = !!q && !d.dataset.cherche.includes(q) }) } }, 0)
    return '<details class="ticket-gardes"' + (ouvert ? ' open' : '') + '><summary>Noms déjà gardés (' + l.length + ') : les modifier</summary>' +
      field('Chercher un nom', 'tkNomsCherche', '', 'search', 'placeholder="pomelo, beurre…"') +
      l.map((x) => '<div class="ticket-ligne ticket-garde" data-cherche="' + esc((x.nom + ' ' + x.libelle).toLowerCase()) + '"><span>' + nomHtml(x.libelle, new Map([[x.libelle, x]])) + (x.quantite ? ' <small>· ' + esc(T.texteContenance(x)) + '</small>' : '') + '</span>' + btn('✏️ Modifier', () => unNom(x.libelle, retour || (() => ouvrirNoms())), 'tickets.renommer') + '</div>').join('') + '</details>'
  }
  function unNom (l, retour) {
    const x = noms().get(l) || { libelle: l, nom: T.nomSimple(l) }
    show('🏷️ Nom du produit', 'tickets.noms',
      '<p><small>Sur le ticket : <b>' + esc(l) + '</b>. Le nom que tu choisis remplace ce libellé partout dans Kitchen (prix, stocks, tickets).</small></p>' +
      field('Nom', 'unNom', x.nom) + field('Contenance (facultatif)', 'unCon', T.texteContenance(x), 'text', 'placeholder="500 g, 1 l, 6, pièce…"') +
      '<label class="ticket-case"><input type=checkbox id=unIgn' + (x.ignore ? ' checked' : '') + '> Pas pour la cuisine (hygiène, maison…)</label>' +
      btn('Garder', () => {
        if (!val('unNom')) throw new Error('Il manque le nom.')
        const y = { libelle: l, nom: val('unNom').slice(0, 80) }
        if (val('unCon')) { const q = T.contenance(val('unCon')); if (!q) throw new Error('Contenance non comprise : exemple 500 g, 1 l, 6 ou pièce.'); if (!q.vide) { y.quantite = q.quantite; y.unite = q.unite } }
        if ($('unIgn').checked) y.ignore = true
        change(() => put('libelles', y, T.idLibelle(l)))
        $('status').textContent = '✓ Nom gardé : ' + y.nom
        if (typeof retour === 'function') retour(); else $('modal').close()
      }, 'tickets.noms', 'primary') + (typeof retour === 'function' ? ' ' + btn('Retour', retour, 'tickets.noms') : ''))
  }

  /* ---------- Ranger les achats dans les stocks : Kitchen propose, une personne valide ---------- */
  function ouvrirStocks (id) {
    const t = find('tickets', id)
    if (!t) return
    const N = noms(), props = [], sansNom = [], horsCuisine = []
    for (const a of t.articles) {
      const x = N.get(a.l)
      if (!x) { if (!sansNom.includes(a.l)) sansNom.push(a.l); continue }
      if (x.ignore) { horsCuisine.push(x.nom); continue }
      const s = T.versStock(a, x)
      if (!s) continue
      const deja = props.find((p) => p.nom === s.nom && p.unite === s.unite)
      if (deja) deja.q += s.q; else props.push(s)
    }
    show('📦 Ranger les achats du ' + jour(t.date), 'tickets.stocks',
      '<p><small>Coche ce qui va dans les placards, le frigo ou le congélateur. Les quantités s’ajoutent aux stocks.</small></p>' +
      (props.length ? props.map((p, i) => '<label class="ticket-case"><input type=checkbox id="stP' + i + '" checked> ' + esc(p.nom) + ' · <b>' + p.q + ' ' + esc(p.unite) + '</b></label>').join('') : '<p>Rien à ranger pour l’instant.</p>') +
      (sansNom.length ? '<p class="import-alerte">🏷️ ' + sansNom.length + ' produit' + (sansNom.length > 1 ? 's' : '') + ' sans nom : nomme-' + (sansNom.length > 1 ? 'les' : 'le') + ' d’abord pour les ranger.</p>' + btn('🏷️ Nommer ces produits', () => ouvrirNoms(sansNom), 'tickets.noms') : '') +
      (horsCuisine.length ? '<p><small>Pas pour la cuisine : ' + horsCuisine.map(esc).join(', ') + '.</small></p>' : '') +
      '<div class=row>' + (props.length ? btn('✓ Ranger dans les stocks', () => {
        const choisis = props.filter((p, i) => $('stP' + i).checked)
        change(() => { choisis.forEach((p) => stock(p, p.q)); put('tickets', Object.assign({}, find('tickets', id), { stocks: 'ranges' }), id) })
        $('status').textContent = '📦 ' + choisis.length + ' produit' + (choisis.length > 1 ? 's' : '') + ' rangé' + (choisis.length > 1 ? 's' : '') + ' dans les stocks.'
      }, 'tickets.stocks', 'primary') + ' ' : '') +
      btn('Ne pas ranger ce ticket', () => change(() => put('tickets', Object.assign({}, find('tickets', id), { stocks: 'non' }), id)), 'tickets.stocks') + '</div>')
  }

  /* ---------- Prix des produits ---------- */
  function ouvrirPrix () {
    const N = noms(), l = T.prix(comptes(tickets()))
    const nomDe = (lib) => (N.get(lib) ? N.get(lib).nom : lib)
    show('💶 Prix des produits', 'tickets.prix',
      field('Chercher un produit', 'tkCherche', '', 'search', 'placeholder="lait, beurre…"') +
      '<p><small>Le dernier prix payé, au kilo pour ce qui se pèse. La flèche compare au premier achat noté dans Kitchen.</small></p>' +
      '<div id=tkPrix>' + l.map((x) => {
        const evo = x.fois > 1 && x.premier ? Math.round((x.dernier - x.premier) / x.premier * 100) : 0
        const fleche = evo > 0 ? ' <span class="ticket-hausse">↗ +' + evo + ' %</span>' : evo < 0 ? ' <span class="ticket-baisse">↘ ' + evo + ' %</span>' : ''
        return '<details class="ticket-prix" data-cherche="' + esc((nomDe(x.libelle) + ' ' + x.libelle).toLowerCase()) + '"><summary><b>' + esc(nomDe(x.libelle)) + '</b> · ' + euros(x.dernier) + (x.parKg ? '/kg' : '') + fleche + '<br><small>' + esc(x.libelle) + ' · acheté ' + x.fois + ' fois · de ' + euros(x.min) + ' à ' + euros(x.max) + '</small></summary>' +
          '<ul>' + x.releves.slice(-12).reverse().map((r) => '<li>' + esc(jour(r.date, true)) + ' : ' + euros(r.prix) + (x.parKg ? '/kg' : '') + '</li>').join('') + '</ul>' + btn('✏️ Nom du produit', () => unNom(x.libelle, ouvrirPrix), 'tickets.renommer') + '</details>'
      }).join('') + '</div>' + (!l.length ? '<p>Pas encore de prix : ajoute des tickets.</p>' : ''))
    $('tkCherche').oninput = () => {
      const q = $('tkCherche').value.trim().toLowerCase()
      document.querySelectorAll('#tkPrix .ticket-prix').forEach((d) => { d.hidden = !!q && !d.dataset.cherche.includes(q) })
    }
  }

  /* ---------- La notice ---------- */
  function aide () {
    show('❓ Ajouter un ticket de caisse', 'tickets.aide',
      '<p><b>1. Juste après les courses (ticket papier)</b> : dans Kitchen, onglet Tickets, « 📷 Ticket en photo ». Pose le ticket à plat, bien éclairé. Long ticket : 2 ou 3 photos, du haut vers le bas. Puis « 🧾 Lire le ticket ».</p>' +
      '<p><b>2. Le ticket PDF du magasin</b> : dans l’appli ou le site du magasin (Intermarché : « Mes achats »), télécharge le ticket, puis « Partager » › « Kitchen ». Sur le PC : onglet Tickets › « 📄 Tickets PDF », plusieurs d’un coup.</p>' +
      '<p><b>Ensuite</b> : un ticket PDF est lu sans IA et Kitchen vérifie que la somme des lignes donne le total. Un ticket en photo est lu par Gemini : il est marqué « ⚠️ à vérifier » ; compare avec « 📄 Voir l’original », puis « ✅ J’ai vérifié ».</p>' +
      '<p><b>Les noms</b> : la première fois qu’un produit apparaît, Kitchen propose un nom clair (« 🏷️ Noms des produits ») ; tu corriges si besoin, une seule fois.</p>' +
      '<p><b>Les stocks</b> : « 📦 Ranger dans les stocks » propose d’ajouter les achats ; tu décoches ce qui ne va pas dans la cuisine.</p>' +
      '<p><small>Jamais gardés : le numéro de carte de fidélité et le moyen de paiement. Le même ticket n’est jamais compté deux fois.</small></p>')
  }

  /* ---------- Branchements ---------- */
  document.addEventListener('change', (e) => { if (e.target && e.target.id === 'ticketsPdf') { const f = Array.from(e.target.files || []); e.target.value = ''; if (f.length) recevoirPdf(f) } })
  /* V0.31 (point orange du 19/12 : « que le propriétaire puisse prendre en photo un ticket très rapidement depuis la page
     d'accueil ») : 📷 dans l'en-tête, sur le téléphone. Un toucher ouvre l'appareil photo ; la photo arrive directement
     dans « Ticket en photo », prête pour « 🧾 Lire le ticket » (ou une 2e photo pour un long ticket). */
  function photoRapide () {
    const l = $('photoRapide'), i = $('photoRapideInput')
    if (!l || !i || !TELEPHONE) return
    l.hidden = false
    i.onchange = async () => {
      const fichiers = Array.from(i.files || []).filter((f) => /^image\//.test(f.type))
      i.value = ''
      if (!fichiers.length) return
      $('status').textContent = '⏳ Préparation de la photo…'
      const images = []
      for (const f of fichiers.slice(0, 6)) { try { images.push(await preparerImage(f)) } catch (e) { alert(e.message) } }
      $('status').textContent = ''
      if (images.length) ouvrirPhoto((brouillon.length && $('modal').open ? brouillon : []).concat(images).slice(0, 6))
    }
  }
  photoRapide()
  globalThis.TicketsKitchenUI = { ouvrirModifier, unNom, recevoirPdf, ouvrirPhoto, ouvrirNoms, ouvrirStocks, ouvrirPrix, detail, lirePhoto, envois, CONSIGNE_TICKET, CONSIGNE_NOMS }
})()
