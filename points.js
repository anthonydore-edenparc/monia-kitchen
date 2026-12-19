/* MONIA V0.29.1 — Kitchen : les points orange comme dans MONIA (demande du propriétaire du 19/12).
   - Capture de l'écran prise sur l'appareil AVANT la fenêtre (champs de saisie et prénom du profil masqués) ; jointe par
     défaut (règle V3), décochée sur l'écran « Espace » (profils de la famille) ; « Masquer une zone » ; « Supprimer l'image ».
   - Note de 0 à 10, idée, urgence et importance (0 à 10 en couleurs), type de retour, ce que j'attendais, contexte technique.
   - Sur le téléphone relié : la capture est rangée dans le Drive (« kitchen-originaux ») par le relais ; le point voyage
     avec les autres données de Kitchen ; le PC le fait entrer dans le Centre des points orange de MONIA, puis le marque
     « arrivé » (visible sur le téléphone). Dans MONIA (PC), le point s'ouvre directement dans le Centre, avec cette capture.
   - « 🟠 Points orange partout » : un petit point à côté de chaque bouton, pour une séance de demandes d'amélioration.
   Rien ne part vers une IA. */
;(function () {
  'use strict'
  if (typeof put !== 'function' || typeof show !== 'function') return
  const U = () => (globalThis.ImportKitchenUI && ImportKitchenUI.outils) || null
  const BLOC = '█', CLE_PARTOUT = 'monia-cuisine.points-partout', VERSION_POINTS = '0.29.1'
  const COULEURS = ['#E57373', '#EA8A6A', '#EEA162', '#F0B158', '#F2C14E', '#E3C55A', '#CDC566', '#B5C470', '#9CC478', '#86C47C', '#7BC47F']
  const LIBELLES = {
    urgence: { titre: 'Urgence de la correction', reperes: ['0 · quand tu veux', '5 · ces jours-ci', '10 · tout de suite'] },
    importance: { titre: 'Importance de l’amélioration', reperes: ['0 · négligeable', '5 · utile', '10 · prioritaire'] }
  }
  const CATEGORIES = [['bug', 'Un bug'], ['ergonomie', 'Une amélioration ergonomique'], ['suggestion', 'Une suggestion'], ['manquante', 'Une fonctionnalité manquante'], ['comprehension', 'Un problème de compréhension'], ['erreur-ia', 'Une erreur de l’IA ou du classement'], ['performance', 'Un problème de performance'], ['pepite', 'Un élément à conserver']]
  const SENSIBLES = ['espace']
  let dernierBouton = null
  document.addEventListener('pointerdown', (e) => { const b = e.target.closest && e.target.closest('button'); if (b) dernierBouton = b }, true)

  /* ---------- Capture de l'écran, sur l'appareil ---------- */
  function regles (liste) {
    let t = ''
    for (const r of liste) {
      if (r.selectorText) t += r.selectorText.split(',').map((x) => x.trim().replace(/^:root/, '.kcapture').replace(/^html/, '.kcapture').replace(/^body/, '.kcorps')).join(',') + '{' + r.style.cssText + '}\n'
      else if (r.cssRules && r.conditionText) t += '@media ' + r.conditionText + '{' + regles(r.cssRules) + '}\n'
    }
    return t
  }
  function css () {
    let t = ''
    for (const f of Array.from(document.styleSheets)) { try { t += regles(f.cssRules) } catch (e) { /* feuille illisible : ignorée */ } }
    return t
  }
  function masquer (racine) {
    const m = document.createTreeWalker(racine, NodeFilter.SHOW_TEXT), l = []
    while (m.nextNode()) l.push(m.currentNode)
    l.forEach((n) => { n.nodeValue = n.nodeValue.replace(/\S/g, BLOC) })
  }
  async function capturer (cible) {
    try {
      const modal = $('modal'), ouvert = !!(modal && modal.open)
      const W = innerWidth, H = innerHeight
      const marque = cible && cible.closest && cible.closest('.row, .ticket-ligne, label, li, section')
      if (marque) marque.classList.add('cible-signalee')
      const clone = (ouvert ? modal : document.body).cloneNode(true)
      if (marque) marque.classList.remove('cible-signalee')
      clone.querySelectorAll('[data-sensible], #marque .signature').forEach(masquer)
      clone.querySelectorAll('#status').forEach((x) => { x.textContent = '' })
      clone.querySelectorAll('input,textarea,select').forEach((c) => {
        if (c.type === 'checkbox' || c.type === 'radio') return
        if (c.type === 'file') { c.remove(); return }
        const v = c.value || ''
        c.setAttribute('value', v ? BLOC.repeat(Math.min(12, v.length)) : '')
        if (c.tagName === 'TEXTAREA') c.textContent = v ? BLOC.repeat(Math.min(24, v.length)) : ''
      })
      clone.querySelectorAll('script,iframe,video,audio,canvas,object,embed').forEach((x) => x.remove())
      if (!ouvert) clone.querySelectorAll('dialog').forEach((x) => x.remove())
      clone.querySelectorAll('img').forEach((i) => { if (!/^data:image\//.test(i.getAttribute('src') || '')) i.removeAttribute('src') })
      const corps = document.createElement('div')
      corps.className = 'kcorps'
      if (ouvert) {
        clone.removeAttribute('id')
        clone.setAttribute('style', 'position:static;display:block;margin:0 auto;max-height:none;width:100%;max-width:100%;transform:none')
        corps.appendChild(clone)
      } else while (clone.firstChild) corps.appendChild(clone.firstChild)
      const decal = ouvert ? modal.scrollTop : scrollY
      const html = new XMLSerializer().serializeToString(corps)
      const theme = document.documentElement.dataset.theme || 'rose'
      const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + W + '" height="' + H + '"><foreignObject x="0" y="0" width="100%" height="100%">' +
        '<div xmlns="http://www.w3.org/1999/xhtml" class="kcapture" data-theme="' + theme + '" style="width:' + W + 'px;height:' + H + 'px;overflow:hidden;position:relative;background:var(--fond);color:var(--texte);font-family:system-ui,sans-serif">' +
        '<style>' + css().replace(/&/g, '&amp;').replace(/</g, '&lt;') + '.cible-signalee{outline:3px solid #F08A4B;outline-offset:3px;border-radius:10px}</style>' +
        '<div style="transform:translateY(-' + decal + 'px)">' + html + '</div></div></foreignObject></svg>'
      const img = new Image()
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
      await img.decode()
      const e = Math.min(1.6, 720 / W), c = document.createElement('canvas')
      c.width = Math.round(W * e); c.height = Math.round(H * e)
      const ctx = c.getContext('2d')
      ctx.fillStyle = getComputedStyle(document.body).backgroundColor || '#fff'
      ctx.fillRect(0, 0, c.width, c.height)
      ctx.drawImage(img, 0, 0, c.width, c.height)
      return { image: c.toDataURL('image/jpeg', 0.72), largeur: c.width, hauteur: c.height, masques: 0, methode: 'dom-svg-canvas', sensible: SENSIBLES.includes(page) }
    } catch (e) {
      return { image: null, raison: 'La capture n’a pas pu être faite sur cet appareil.' }
    }
  }

  /* ---------- Masquer une zone à la main ---------- */
  function editeurMasques (capture, zone, fini) {
    const img = new Image()
    img.src = capture.image
    img.decode().then(() => {
      const c = document.createElement('canvas')
      c.width = img.naturalWidth; c.height = img.naturalHeight; c.className = 'pt-masquage'
      c.setAttribute('aria-label', 'Glisse le doigt pour masquer une zone')
      const ctx = c.getContext('2d'), rects = []
      const dessiner = (tmp) => { ctx.drawImage(img, 0, 0); ctx.fillStyle = '#111'; rects.concat(tmp ? [tmp] : []).forEach((r) => ctx.fillRect(r.x, r.y, r.w, r.h)) }
      let d = null
      const pos = (ev) => { const b = c.getBoundingClientRect(); return { x: (ev.clientX - b.left) * c.width / b.width, y: (ev.clientY - b.top) * c.height / b.height } }
      const rect = (a, b) => ({ x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) })
      c.addEventListener('pointerdown', (ev) => { d = pos(ev); c.setPointerCapture(ev.pointerId); ev.preventDefault() })
      c.addEventListener('pointermove', (ev) => { if (d) dessiner(rect(d, pos(ev))) })
      c.addEventListener('pointerup', (ev) => { if (!d) return; const r = rect(d, pos(ev)); d = null; if (r.w > 4 && r.h > 4) rects.push(r); dessiner() })
      dessiner()
      zone.innerHTML = '<p><small>Glisse le doigt sur ce qu’il faut cacher.</small></p>'
      zone.appendChild(c)
      const barre = document.createElement('div')
      barre.className = 'row'
      barre.innerHTML = '<button type=button data-pt-annuler>Annuler le dernier masque</button> <button type=button class=primary data-pt-fini>Terminer le masquage</button>'
      zone.appendChild(barre)
      barre.querySelector('[data-pt-annuler]').onclick = () => { rects.pop(); dessiner() }
      barre.querySelector('[data-pt-fini]').onclick = () => { capture.image = c.toDataURL('image/jpeg', 0.72); capture.masques = (capture.masques || 0) + rects.length; fini() }
    })
  }

  /* ---------- Le formulaire (comme dans MONIA) ---------- */
  function continuum (cle) {
    const L = LIBELLES[cle]
    let b = ''
    for (let i = 0; i <= 10; i++) b += '<button type=button class="pt-n pt-c' + i + '" role=radio aria-checked=false aria-label="' + i + ' sur 10" data-pt-n="' + i + '">' + i + '</button>'
    return '<div class="pt-continuum" data-pt-continuum="' + cle + '" data-valeur=""><div class="pt-titre">' + L.titre + ' <output>Non renseignée</output></div>' +
      '<div class="pt-graduation" role=radiogroup aria-label="' + L.titre + ', de 0 à 10">' + b + '</div>' +
      '<div class="pt-reperes"><small>' + L.reperes[0] + '</small><small>' + L.reperes[1] + '</small><small>' + L.reperes[2] + '</small></div>' +
      '<button type=button class="pt-sans" aria-pressed=true>Je ne réponds pas</button></div>'
  }
  function fixer (el, v) {
    el.dataset.valeur = v === null ? '' : String(v)
    el.querySelector('output').textContent = v === null ? 'Non renseignée' : v + '/10'
    el.querySelectorAll('.pt-n').forEach((b) => { const n = +b.dataset.ptN; b.setAttribute('aria-checked', String(n === v)); b.classList.toggle('pt-avant', v !== null && n <= v) })
    el.querySelector('.pt-sans').setAttribute('aria-pressed', String(v === null))
  }
  const lire = (racine, cle) => { const el = racine.querySelector('[data-pt-continuum="' + cle + '"]'); return el && el.dataset.valeur !== '' ? +el.dataset.valeur : null }
  function contexte () {
    const ua = navigator.userAgent
    return { application: 'Kitchen by MONIA', version: VERSION_POINTS, ecran: pages[page] || page, fenetre: innerWidth + '×' + innerHeight, navigateur: /SamsungBrowser/.test(ua) ? 'Samsung Internet' : /Chrome/.test(ua) ? 'Chrome' : /Firefox/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : 'autre', systeme: /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Windows/.test(ua) ? 'Windows' : 'autre', installee: matchMedia('(display-mode: standalone)').matches ? 'oui' : 'non', theme: document.documentElement.dataset.theme || 'rose' }
  }
  const nomProfil = () => { const p = find('profils', profil()); return (p && p.nom) || '' }
  function nomEndroit (p, titre) {
    const t = String(titre || '').replace(/\s+/g, ' ').trim().slice(0, 80)
    return t || p
  }

  function formulaire (p, titre, capture) {
    const nom = nomEndroit(p, titre), ecran = pages[page] || page, ctx = contexte()
    show('Améliorer Kitchen', 'retours.saisie',
      '<p class="pt-ou"><small>Où ?</small> <b>' + esc(nom) + '</b> <small>· écran « ' + esc(ecran) + ' »</small></p>' +
      '<div class="pt-champ"><span>Ta note pour cet endroit, de 0 à 10</span><div class="pt-notes" role=radiogroup aria-label="Note de 0 à 10">' +
      Array.from({ length: 11 }, (_, i) => '<button type=button aria-pressed=false data-pt-note="' + i + '">' + i + '</button>').join('') + '</div>' +
      '<div class="pt-reperes"><small>0 : pas du tout</small><small>10 : parfait</small></div></div>' +
      '<label>Ton idée pour l’améliorer<textarea id=ptIdee data-sensible placeholder="Ex. : le bouton est trop petit, je le voudrais deux fois plus grand."></textarea></label>' +
      '<p><small>Pour dicter : le micro 🎤 du clavier.</small></p>' +
      continuum('urgence') + continuum('importance') +
      '<details class="pt-capture"><summary>Capture de l’écran : <span data-pt-resume></span></summary><div data-pt-zone></div></details>' +
      '<details><summary>Plus de détails (facultatif)</summary>' +
        '<div class="pt-champ"><span>Type de retour</span><div class="pt-choix" role=radiogroup>' + CATEGORIES.map(([id, n]) => '<button type=button aria-pressed=false data-pt-cat="' + id + '">' + esc(n) + '</button>').join('') + '</div></div>' +
        '<label>Ce que j’attendais<textarea id=ptAttendu data-sensible placeholder="Ex. : un bouton deux fois plus grand."></textarea></label>' +
        '<details><summary>Contexte technique joint</summary><pre class="pt-code">' + esc(Object.entries(ctx).map(([k, v]) => k + ' : ' + v).join('\n')) + '</pre>' +
        '<label class="ticket-case"><input type=checkbox id=ptCtx checked> Joindre ces informations techniques (aucun contenu personnel)</label></details>' +
      '</details>' +
      '<div class=row><button type=button data-pt-annuler>Annuler</button> <button type=button class=primary data-pt-envoyer>✓ Envoyer</button></div>' +
      '<p><small>' + (relie() ? 'Le point part vers le Centre des points orange de MONIA, sur le PC, avec la capture si la case est cochée.' : 'Ce téléphone n’est pas relié à MONIA : le point reste dans Kitchen (onglet « Retours »).') + '</small></p>')
    const m = $('modal')
    const zone = m.querySelector('[data-pt-zone]'), resume = m.querySelector('[data-pt-resume]')
    const joint = () => !!(capture && capture.image && m.querySelector('#ptJoindre') && m.querySelector('#ptJoindre').checked)
    const resumer = () => { resume.textContent = capture && capture.image ? (joint() ? 'jointe' : 'non jointe') : 'aucune' }
    const rendre = () => {
      if (!capture || !capture.image) { zone.innerHTML = '<p><small>' + esc((capture && capture.raison) || 'Aucune capture.') + ' Le formulaire fonctionne sans image.</small></p>'; resumer(); return }
      zone.innerHTML = '<img class="pt-apercu" alt="Aperçu de la capture de Kitchen, champs de saisie masqués" src="' + capture.image + '">' +
        '<label class="ticket-case"><input type=checkbox id=ptJoindre' + (capture.sensible ? '' : ' checked') + '> <span><b>Joindre cette capture</b><br><small>' + (capture.sensible ? 'Décochée : cet écran montre les profils de la famille (règle V3, au cas par cas). Coche si tu veux vraiment l’envoyer.' : 'Cochée par défaut (règle V3). Les champs de saisie sont masqués. Décoche pour un écran sensible.') + '</small></span></label>' +
        '<div class=row><button type=button data-pt-masquer>Masquer une zone</button> <button type=button data-pt-supprimer>Supprimer l’image</button></div>' +
        (capture.masques ? '<p><small>' + capture.masques + ' zone(s) masquée(s) à la main.</small></p>' : '')
      zone.querySelector('[data-pt-masquer]').onclick = () => editeurMasques(capture, zone, rendre)
      zone.querySelector('[data-pt-supprimer]').onclick = () => { capture.image = null; capture.raison = 'Image supprimée.'; rendre() }
      zone.querySelector('#ptJoindre').onchange = resumer
      resumer()
    }
    rendre()
    let note = null, categorie = null
    m.querySelectorAll('[data-pt-note]').forEach((b) => { b.onclick = () => { note = +b.dataset.ptNote; m.querySelectorAll('[data-pt-note]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))) } })
    m.querySelectorAll('[data-pt-cat]').forEach((b) => { b.onclick = () => { categorie = b.dataset.ptCat; m.querySelectorAll('[data-pt-cat]').forEach((x) => x.setAttribute('aria-pressed', String(x === b))) } })
    m.querySelectorAll('.pt-continuum').forEach((el) => {
      el.querySelectorAll('.pt-n').forEach((b) => { b.onclick = () => fixer(el, +b.dataset.ptN) })
      el.querySelector('.pt-sans').onclick = () => fixer(el, null)
    })
    m.querySelector('[data-pt-annuler]').onclick = () => m.close()
    m.querySelector('[data-pt-envoyer]').onclick = async () => {
      const r = {
        format: 'kitchen.point', point: 'cuisine.' + p, titre: nom.slice(0, 120), ecran, le: now(),
        note, texte: val('ptIdee').slice(0, 8000), attendu: val('ptAttendu').slice(0, 4000), categorie: categorie || 'suggestion',
        urgence: lire(m, 'urgence'), importance: lire(m, 'importance'),
        profil: profil(), profilNom: nomProfil().slice(0, 40), appareil: U() ? U().nomAppareil().slice(0, 60) : '', version: VERSION_POINTS,
        contexte: m.querySelector('#ptCtx').checked ? ctx : null, etat: 'garde'
      }
      if (!r.texte && !r.attendu && r.note === null && r.urgence === null && r.importance === null && !categorie) { alert('Donne au moins une note ou écris ton idée.'); return }
      if (capture && capture.image && joint()) r.capture = { nom: 'or_pt' + aleatoire8() + '-p1.jpg', l: capture.largeur, h: capture.hauteur, masques: capture.masques || 0, drive: false }
      const id = uid('ret')
      if (r.capture && U()) { try { await U().garderLocal(r.capture.nom, capture.image) } catch (e) { delete r.capture } }
      if (relie()) r.etat = 'a-envoyer'
      change(() => put('retours', r, id))
      merci(r)
      if (relie()) envoyerCaptures()
    }
  }
  const aleatoire8 = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (x) => (x % 36).toString(36)).join('')
  function relie () { try { return !!(globalThis.KitchenPartage && KitchenPartage.etat && /^(relais|pont)$/.test(KitchenPartage.etat().mode || '')) } catch (e) { return false } }

  function merci (r) {
    show('Merci !', 'retours.merci',
      '<div class="pt-merci"><svg viewBox="0 0 120 120" aria-hidden="true" width="96" height="96"><circle cx="60" cy="60" r="54" fill="#E3C58A"/><circle cx="60" cy="60" r="54" fill="none" stroke="#B88E46" stroke-width="4"/><circle cx="42" cy="50" r="6" fill="#171D3C"/><circle cx="78" cy="50" r="6" fill="#171D3C"/><circle cx="32" cy="70" r="7" fill="#F08A4B" opacity=".55"/><circle cx="88" cy="70" r="7" fill="#F08A4B" opacity=".55"/><path d="M38 72 Q60 96 82 72" fill="none" stroke="#171D3C" stroke-width="6" stroke-linecap="round"/></svg>' +
      '<p><b>Ton idée est bien gardée.</b></p><p><small>' + (r.etat === 'a-envoyer' ? 'Elle part vers le Centre des points orange de MONIA, sur le PC' + (r.note !== null ? ', avec ta note de ' + r.note + '/10' : '') + '. Tu verras « ✓ arrivé » dans l’onglet Retours.' : 'Elle reste dans l’onglet « Retours » de cet appareil.') + '</small></p>' +
      '<div class=row>' + btn('Fermer', () => $('modal').close(), 'retours.merci') + ' ' + btn('Voir mes retours', () => { $('modal').close(); go('retours') }, 'retours.liste') + '</div></div>')
  }

  /* ---------- Point touché : dans MONIA (PC), le Centre de MONIA ; ailleurs, ce formulaire ---------- */
  async function point (p, titre) {
    const cible = dernierBouton
    $('status').textContent = '📸 Capture de l’écran…'
    const capture = await capturer(cible)
    $('status').textContent = ''
    const m = typeof pont === 'function' ? pont() : null
    if (m) { m.pointOrange('cuisine.' + p, titre, nomProfil(), capture); return }
    formulaire(p, titre, capture)
  }

  /* ---------- Téléphone relié : ranger les captures dans le Drive (relais), puis le point voyage avec Kitchen ---------- */
  let envoiEnCours = false
  async function envoyerCaptures () {
    const u = U()
    if (envoiEnCours || !u || !relie() || (KitchenPartage.etat().mode === 'pont')) return
    envoiEnCours = true
    try {
      for (const r of rows('retours').filter((x) => x.format === 'kitchen.point' && x.etat === 'a-envoyer')) {
        let c = r.capture
        if (c && !c.drive) {
          const data = await u.lireLocal(c.nom)
          if (data) {
            const rep = await u.relais('original-deposer', { nom: c.nom, donnees: String(data).split(',')[1] || '' })
            if (!rep || !rep.ok) continue
            c = Object.assign({}, c, { drive: true })
          } else c = null
        }
        const x = Object.assign({}, r, { etat: 'parti' })
        if (c) x.capture = c; else delete x.capture
        put('retours', x, r.id)
      }
      save()
      if (page === 'retours' && !$('modal').open) render()
    } finally { envoiEnCours = false }
  }

  /* ---------- PC (Kitchen dans MONIA) : faire entrer les points des téléphones dans le Centre de MONIA ---------- */
  let importEnCours = false
  async function versMonia () {
    const m = typeof pont === 'function' ? pont() : null
    if (importEnCours || !m || typeof m.importerPoint !== 'function') return
    importEnCours = true
    try {
      let n = 0
      for (const r of rows('retours').filter((x) => x.format === 'kitchen.point' && x.etat === 'parti')) {
        let image = null
        if (r.capture && r.capture.drive && U()) { try { image = await U().original(r.capture.nom) } catch (e) { image = null } }
        if (r.capture && !image && Date.now() - Date.parse(r.le) < 2 * 864e5) continue   // la capture arrivera ; sinon le point entre sans elle
        if (m.importerPoint(Object.assign({}, r, { id: r.id }), image)) { put('retours', Object.assign({}, r, { etat: 'arrive', arriveLe: now() }), r.id); n++ }
      }
      if (n) { save(); if (page === 'retours') render() }
    } finally { importEnCours = false }
  }

  /* ---------- « 🟠 Points orange partout » (séance de demandes d'amélioration) ---------- */
  const partout = () => { try { return localStorage.getItem(CLE_PARTOUT) === 'oui' } catch (e) { return false } }
  function basculerPartout (v) {
    try { localStorage.setItem(CLE_PARTOUT, v ? 'oui' : 'non') } catch (e) { /* stockage indisponible */ }
    decorer()
    render()
  }
  const EXCLUS = /^cuisine\.(retours\.|dialogue\.fermer)/
  function decorer () {
    const actif = partout()
    document.documentElement.classList.toggle('points-partout', actif)
    let bandeau = $('bandeauPoints')
    if (actif && !bandeau) {
      bandeau = document.createElement('div')
      bandeau.id = 'bandeauPoints'
      bandeau.className = 'pt-bandeau'
      bandeau.innerHTML = '<span>🟠 Demandes d’amélioration : touche un <b>●</b> à côté de ce que tu veux changer.</span> <button type=button data-pt-fin>Terminer</button>'
      document.body.insertBefore(bandeau, $('view'))
      bandeau.querySelector('[data-pt-fin]').onclick = () => basculerPartout(false)
    }
    if (!actif && bandeau) bandeau.remove()
    if (!actif) { document.querySelectorAll('.pt-mini').forEach((x) => x.remove()); document.querySelectorAll('.pt-porte').forEach((x) => x.classList.remove('pt-porte')) }
    if (!actif) return
    // Le petit point se pose dans le coin du bouton (sans déranger la mise en page) ; le toucher ouvre le point orange,
    // pas le bouton (il est intercepté avant).
    for (const b of document.querySelectorAll('#view button[data-point], #modal button[data-point], #nav button[data-point], header button[data-point]')) {
      if (b.classList.contains('point') || EXCLUS.test(b.dataset.point) || b.querySelector('.pt-mini')) continue
      const nom = (b.getAttribute('aria-label') || b.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60)
      const mini = document.createElement('span')
      mini.className = 'pt-mini'
      mini.setAttribute('role', 'button')
      mini.tabIndex = 0
      mini.textContent = '●'
      mini.dataset.ptCible = b.dataset.point.replace(/^cuisine\./, '')
      mini.dataset.ptNom = nom
      mini.setAttribute('aria-label', 'Améliorer « ' + nom + ' »')
      b.classList.add('pt-porte')
      b.appendChild(mini)
    }
  }
  document.addEventListener('click', (e) => {
    const m = e.target.closest && e.target.closest('.pt-mini')
    if (!m) return
    e.preventDefault(); e.stopPropagation()
    dernierBouton = m.parentElement || m
    point(m.dataset.ptCible, 'Bouton « ' + m.dataset.ptNom + ' »')
  }, true)
  document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('pt-mini')) { e.preventDefault(); e.stopPropagation(); e.target.click() } }, true)
  let attente = 0
  new MutationObserver(() => { if (!partout()) return; clearTimeout(attente); attente = setTimeout(decorer, 30) }).observe(document.body, { childList: true, subtree: true })

  /* ---------- Onglet « Retours » ---------- */
  const ETATS = { garde: '📱 gardé sur cet appareil', 'a-envoyer': '⏳ en partance vers le PC', parti: '📤 parti vers le PC', arrive: '✓ arrivé dans le Centre de MONIA' }
  function page_ () {
    const l = rows('retours').slice().sort((a, b) => String(b.le || b.creeLe).localeCompare(String(a.le || a.creeLe)))
    const neufs = l.filter((x) => x.format === 'kitchen.point'), anciens = l.filter((x) => x.format !== 'kitchen.point')
    return card('Points orange', 'retours.liste',
      '<p>Touche un point <span class="pt-exemple">●</span> à côté de ce que tu veux améliorer : une capture de l’écran est prise, tu notes, tu écris ton idée. ' + (relie() ? 'Le point part vers le Centre des points orange de MONIA, sur le PC.' : 'Ce téléphone n’est pas relié à MONIA : les points restent ici.') + '</p>' +
      '<div class=row>' + btn(partout() ? '🟠 Points orange partout : activés (Terminer)' : '🟠 Mettre des points orange partout', () => basculerPartout(!partout()), 'retours.partout', partout() ? '' : 'primary') + '</div>' +
      '<p><small>« Partout » ajoute un petit point à côté de chaque bouton, sur cet appareil, le temps d’une séance de demandes d’amélioration.</small></p>') +
      (neufs.length ? card('Mes points orange (' + neufs.length + ')', 'retours.avis', neufs.map((x) => '<div class="ticket-ligne"><span><b>' + esc(x.titre) + '</b> <small>· ' + esc(x.ecran || '') + '</small><br>' + (x.texte ? esc(x.texte.slice(0, 160)) + (x.texte.length > 160 ? '…' : '') + '<br>' : '') +
        '<small>' + esc(new Date(x.le).toLocaleString('fr', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })) + (x.note != null ? ' · ' + x.note + '/10' : '') + (x.urgence != null ? ' · urgence ' + x.urgence : '') + (x.importance != null ? ' · importance ' + x.importance : '') + (x.capture ? ' · 📸' : '') + (x.profilNom ? ' · ' + esc(x.profilNom) : '') + ' · ' + (ETATS[x.etat] || '') + '</small></span>' +
        (x.etat === 'garde' || x.etat === 'a-envoyer' ? btn('Retirer', () => { if (confirm('Retirer ce point orange ?')) change(() => del('retours', x.id)) }, 'retours.traiter') : '') + '</div>').join('')) : '') +
      (anciens.length ? '<details class=card><summary>Avis plus anciens (' + anciens.length + ')</summary>' + anciens.map((x) => '<p><small>' + esc(x.point || '') + ' · ' + esc(x.note) + '/10</small><br>' + esc(x.texte || '') + '</p>').join('') + '</details>' : '')
  }

  setTimeout(() => { decorer(); envoyerCaptures(); versMonia() }, 2500)
  setInterval(() => { envoyerCaptures(); versMonia() }, 45000)
  globalThis.KitchenPoints = { point, capturer, formulaire, versMonia, envoyerCaptures, decorer, basculerPartout, partout, page: page_ }
})()
