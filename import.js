/* MONIA V0.28 — Kitchen : ajouter des recettes depuis un site, une capture d'écran (Instagram…) ou la photo d'une page
   de livre (chargé APRÈS partage.js).
   - Sur le téléphone : « Partager » vers Kitchen (Chrome, Instagram, Galerie), ou 📷 dans l'onglet Recettes.
   - L'original est TOUJOURS gardé : lien du site + copie du texte de la page, photos et captures (sur le téléphone et
     dans le Drive du propriétaire de MONIA, dossier « kitchen-originaux »), consultable depuis la fiche.
   - Sites : le relais lit la fiche recette standard du site, sans IA. Photos et captures : lues par Gemini (Google) par
     le relais, si la personne l'a accepté sur son téléphone et si la lecture n'est pas coupée (Mon espace).
   - Une fiche lue reste « À vérifier » jusqu'à ce qu'on la valide ou la corrige ; si la lecture échoue, la recette reste
     « à compléter », avec son original.
   - Sur le PC (MONIA, sans Internet) : on voit les fiches, leurs originaux, on valide et on corrige ; on n'ajoute pas. */
'use strict'
;(function () {
  const I = globalThis.ImportKitchen
  if (!I || typeof fusion !== 'function' || typeof put !== 'function') return
  let pont = null
  try { if (window.top !== window && window.parent.FORTOO && window.parent.FORTOO.cuisinePartage) pont = window.parent.FORTOO.cuisinePartage } catch (e) { pont = null }
  const TELEPHONE = !pont
  const ACCORD = 'monia-cuisine.import-accord'
  // Décision provisoire (choix délégués à Claude par le propriétaire de MONIA) : à revoir selon l'usage.
  const DECISION = { le: '18/12/2026', revoir: '2027-01-18', texte: 'Lecture des sites par le relais, lecture des photos et captures par Gemini (Google) : choix provisoires faits le 18/12/2026, à revoir selon l’usage.' }
  const MESSAGES = {
    plat: 'Un plat goûté : complète la recette quand tu veux (ingrédients, étapes). Ta photo et ton commentaire sont gardés.',
    'non-relie': 'Kitchen n’est pas reliée au relais sur ce téléphone : l’original est gardé ici. Relie-la (Mon espace › Partage entre appareils), puis touche « 🔄 Relire ».',
    reseau: 'Pas de réseau : l’original est gardé. Touche « 🔄 Relire » quand le réseau revient.',
    relais: 'Le relais n’a pas répondu : l’original est gardé. Touche « 🔄 Relire » un peu plus tard.',
    coupe: 'La lecture automatique est coupée (Mon espace › Ajouter des recettes). Recopie la recette en regardant l’original.',
    refus: 'Tu as choisi de ne pas faire lire tes photos par Gemini sur ce téléphone. Recopie la recette en regardant l’original.',
    'gemini-cle': 'La lecture des photos n’est pas encore prête (la clé Gemini doit être rangée dans le relais). L’original est gardé : touche « 🔄 Relire » plus tard, ou recopie la recette.',
    quota: 'Gemini a atteint sa limite gratuite pour aujourd’hui. L’original est gardé : touche « 🔄 Relire » demain.',
    site: 'Le site n’a pas voulu être lu. L’adresse est gardée : ouvre la page, fais une capture d’écran de la recette, puis touche « 📷 Ajouter des photos ou captures ».',
    'pas-html': 'Cette adresse n’est pas une page de recette lisible. L’adresse est gardée.',
    adresse: 'Cette adresse n’est pas acceptée (elle doit commencer par https://).',
    instagram: 'Lien Instagram gardé. Ajoute maintenant la capture d’écran de la recette : touche « 📷 Ajouter des photos ou captures ».',
    cle: 'Le relais ne reconnaît pas cette demande : il doit sans doute être mis à jour (relais 1.6). L’original est gardé : touche « 🔄 Relire » après la mise à jour.',
    'sans-fiche': 'Ce site n’a pas de fiche recette lisible. La page est gardée (lien et copie du texte) : recopie la recette, ou fais une capture d’écran et ajoute-la.',
    illisible: 'Je n’ai pas réussi à lire la recette. L’original est gardé : ouvre-le et recopie les ingrédients quand tu as un moment.',
    interrompue: 'La lecture a été interrompue (appli fermée ?). L’original est gardé : touche « 🔄 Relire ».',
    absent: 'Une page d’origine manque sur ce téléphone et dans le Drive : ajoute-la de nouveau.',
    defaut: 'La lecture a échoué. L’original est gardé : touche « 🔄 Relire » ou recopie la recette.'
  }
  MESSAGES.action = MESSAGES.cle
  const message = (rep) => MESSAGES[rep && rep.erreur] || MESSAGES.defaut
  const VERS = { site: 'le site', gemini: 'Gemini (Google)', drive: 'ton Drive' }
  const TYPES = { site: 'Page d’un site', instagram: 'Instagram', photo: 'Photo d’une page de livre', capture: 'Capture d’écran', ticket: 'Ticket de caisse en photo' }

  /* ---------- Réglages partagés (bouton « Couper ») et accord de la personne sur CET appareil ---------- */
  const reglages = () => { const x = find('imports', 'im_reglages'); return { sites: !x || x.sites !== false, gemini: !x || x.gemini !== false } }
  const accord = () => { try { return localStorage.getItem(ACCORD) || '' } catch (e) { return '' } }
  const iaPermise = () => accord() === 'oui' && reglages().gemini
  const nomAppareil = () => { const M = globalThis.KitchenPartage && KitchenPartage.etat(); return ((M && M.nom) || (TELEPHONE ? 'Téléphone' : 'PC')).slice(0, 40) }
  const quand = (t) => { try { return new Date(t).toLocaleString('fr', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) } catch (e) { return '' } }

  /* ---------- Les originaux sur cet appareil (IndexedDB, partagée avec le service worker) ---------- */
  const BASE = 'monia-kitchen'
  function base () {
    return new Promise((ok, ko) => {
      const r = indexedDB.open(BASE, 1)
      r.onupgradeneeded = () => { const d = r.result; ['originaux', 'partages'].forEach((n) => { if (!d.objectStoreNames.contains(n)) d.createObjectStore(n) }) }
      r.onsuccess = () => ok(r.result)
      r.onerror = () => ko(r.error)
    })
  }
  async function idb (mag, mode, f) {
    const d = await base()
    return new Promise((ok, ko) => {
      const t = d.transaction(mag, mode), r = f(t.objectStore(mag))
      let res
      if (r) r.onsuccess = () => { res = r.result }
      t.oncomplete = () => { d.close(); ok(res) }
      t.onerror = () => { d.close(); ko(t.error) }
    })
  }
  const garderLocal = (nom, v) => idb('originaux', 'readwrite', (m) => m.put(v, nom)).catch(() => null)
  const lireLocal = (nom) => idb('originaux', 'readonly', (m) => m.get(nom)).catch(() => null)

  /* ---------- Le relais (téléphone) ou MONIA (PC, lecture des originaux seulement) ---------- */
  async function relais (action, donnees) {
    if (pont) {
      if (action !== 'original-lire') return { ok: false, erreur: 'pc' }
      if (typeof pont.original !== 'function') return { ok: false, erreur: 'lanceur' }
      try { return await pont.original(donnees.nom) } catch (e) { return { ok: false, erreur: 'lanceur' } }
    }
    const M = globalThis.KitchenPartage && KitchenPartage.etat()
    if (!M || M.mode !== 'relais' || !M.u || !M.c) return { ok: false, erreur: 'non-relie' }
    if (!navigator.onLine) return { ok: false, erreur: 'reseau' }
    let rep
    try { rep = await fetch(M.u, { method: 'POST', body: JSON.stringify(Object.assign({ action, canal: 'cuisine', cle: M.c, appareil: M.appareil }, donnees)), redirect: 'follow', cache: 'no-store', credentials: 'omit' }) } catch (e) { return { ok: false, erreur: 'reseau' } }
    if (!rep.ok) return { ok: false, erreur: 'relais', code: rep.status }
    try { return await rep.json() } catch (e) { return { ok: false, erreur: 'relais' } }
  }
  /* Un original (image en data URL, ou texte) : d'abord sur l'appareil, sinon au Drive (puis gardé ici). */
  async function original (nom) {
    const ici = await lireLocal(nom)
    if (ici) return ici
    const rep = await relais('original-lire', { nom })
    if (!rep || !rep.ok) return null
    const v = rep.texte != null ? rep.texte : 'data:image/jpeg;base64,' + rep.donnees
    garderLocal(nom, v)
    return v
  }

  /* ---------- Images : réduites mais lisibles (2000 px au plus, ≈ 1 Mo au plus) ---------- */
  function chargerImage (src) {
    return new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ko(new Error('Image illisible.')); i.src = src })
  }
  function dessiner (img, l, h, sx = 0, sy = 0, sl = img.naturalWidth, sh = img.naturalHeight) {
    const c = document.createElement('canvas'); c.width = l; c.height = h
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, l, h); g.drawImage(img, sx, sy, sl, sh, 0, 0, l, h)
    return c
  }
  async function preparerImage (fichier) {
    const url = URL.createObjectURL(fichier)
    try {
      const img = await chargerImage(url)
      let cote = 2000, q = 0.85, data = '', l = 1, h = 1
      for (let n = 0; n < 8; n++) {
        const f = Math.min(1, cote / Math.max(img.naturalWidth, img.naturalHeight))
        l = Math.max(1, Math.round(img.naturalWidth * f)); h = Math.max(1, Math.round(img.naturalHeight * f))
        data = dessiner(img, l, h).toDataURL('image/jpeg', q)
        if (data.length <= 1300000) break
        if (q > 0.62) q -= 0.08; else cote = Math.round(cote * 0.85)
      }
      return { data, l, h, floue: floue(img) }
    } finally { URL.revokeObjectURL(url) }
  }
  /* V0.35 (point orange du 21/12 : « partager une vidéo Instagram et en faire une recette ») — BÊTA : une vidéo
     téléchargée (Instagram › Partager › Télécharger, si l'auteur le permet) devient 8 images prises à intervalles
     réguliers, sur le téléphone. Ensuite, lecture normale comme des captures d'écran : seul le TEXTE affiché à l'écran
     peut être lu, pas les paroles. La vidéo elle-même ne part nulle part et n'est pas gardée. */
  async function imagesDeVideo (fichier, combien = 8) {
    const url = URL.createObjectURL(fichier)
    const v = document.createElement('video')
    v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = url
    const attendre = (ev, ms) => new Promise((ok, ko) => { const t = setTimeout(() => ko(new Error('La vidéo ne s’ouvre pas sur ce téléphone.')), ms); v.addEventListener(ev, () => { clearTimeout(t); ok() }, { once: true }); v.addEventListener('error', () => { clearTimeout(t); ko(new Error('Ce format de vidéo n’est pas lisible ici.')) }, { once: true }) })
    try {
      await attendre('loadeddata', 20000)
      const d = isFinite(v.duration) && v.duration > 0 ? Math.min(v.duration, 600) : 0
      if (!d || !v.videoWidth) throw new Error('Cette vidéo ne peut pas être découpée en images.')
      const f = Math.min(1, 1280 / Math.max(v.videoWidth, v.videoHeight))
      const l = Math.max(1, Math.round(v.videoWidth * f)), h = Math.max(1, Math.round(v.videoHeight * f))
      const c = document.createElement('canvas'); c.width = l; c.height = h
      const g = c.getContext('2d'), sortie = []
      for (let i = 0; i < combien; i++) {
        v.currentTime = d * (i + 0.5) / combien
        await attendre('seeked', 8000)
        g.drawImage(v, 0, 0, l, h)
        sortie.push({ data: c.toDataURL('image/jpeg', 0.8), l, h, floue: false, video: true })
      }
      return sortie
    } finally { v.removeAttribute('src'); try { v.load() } catch (e) { /* rien */ } URL.revokeObjectURL(url) }
  }
  async function videoVersBrouillon (fichier) {
    $('status').textContent = '⏳ Je découpe la vidéo en images…'
    try {
      const l = await imagesDeVideo(fichier, 8)
      brouillon.images = brouillon.images.concat(l).slice(0, 12)
      brouillon.type = 'capture'; brouillon.video = true
      $('status').textContent = '🎬 ' + l.length + ' images tirées de la vidéo (bêta) : retire celles qui ne montrent pas la recette.'
    } catch (e) { $('status').textContent = ''; alert(e.message || 'La vidéo n’a pas pu être découpée.') }
  }

  /* Netteté approximative (variance du laplacien sur une petite copie en gris) : un avertissement, jamais un refus. */
  function floue (img) {
    try {
      const L = 320, H = Math.max(1, Math.round(img.naturalHeight * L / img.naturalWidth))
      const d = dessiner(img, L, H).getContext('2d').getImageData(0, 0, L, H).data
      const gris = new Float32Array(L * H)
      for (let i = 0; i < L * H; i++) gris[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11
      let s = 0, s2 = 0, n = 0
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < L - 1; x++) { const i = y * L + x, v = 4 * gris[i] - gris[i - 1] - gris[i + 1] - gris[i - L] - gris[i + L]; s += v; s2 += v * v; n++ }
      return n ? (s2 / n - (s / n) ** 2) < 18 : false
    } catch (e) { return false }
  }
  /* Photo du plat : petite (≤ 150 Ko, comme dans le reste de Kitchen), éventuellement découpée dans une page. */
  async function photoPetite (src, zone) {
    const img = await chargerImage(src)
    let sx = 0, sy = 0, sl = img.naturalWidth, sh = img.naturalHeight
    if (zone) { sy = Math.round(zone[0] / 1000 * sh); sx = Math.round(zone[1] / 1000 * sl); sh = Math.round((zone[2] - zone[0]) / 1000 * sh); sl = Math.round((zone[3] - zone[1]) / 1000 * sl) }
    if (sl < 40 || sh < 40) return null
    for (const [cote, q] of [[800, 0.8], [640, 0.72], [480, 0.65], [360, 0.6]]) {
      const f = Math.min(1, cote / Math.max(sl, sh))
      const data = dessiner(img, Math.round(sl * f), Math.round(sh * f), sx, sy, sl, sh).toDataURL('image/jpeg', q)
      if (data.length <= 150000) return data
    }
    return null
  }

  /* ---------- Ajouter : créer tout de suite la fiche « à compléter » avec son original, puis lire ---------- */
  const aleatoire = () => Array.from(crypto.getRandomValues(new Uint32Array(2)), (n) => n.toString(36)).join('').replace(/[^a-z0-9]/g, '').slice(0, 12).padEnd(8, '0')
  async function ajouter (job) {
    const ref = 'or_' + aleatoire()
    const pages = []
    for (let i = 0; i < (job.images || []).length && i < 12; i++) {
      const nom = ref + '-p' + (i + 1) + '.jpg'
      await garderLocal(nom, job.images[i].data)
      pages.push({ nom, l: job.images[i].l, h: job.images[i].h })
    }
    const origine = { type: job.type, ref, le: now(), par: nomAppareil(), parti: [], lecture: 'en-cours' }
    if (job.url) origine.url = job.url
    if (job.lien) origine.lien = job.lien
    if (pages.length) origine.pages = pages
    const hote = job.url ? (String(job.url).match(/^https?:\/\/(?:www\.)?([^/?#:]+)/i) || [])[1] : ''
    const titre = job.type === 'plat' ? 'Plat goûté (lecture…)' : job.type === 'site' ? 'Recette de ' + (hote || 'un site') + ' (lecture…)' : job.type === 'instagram' ? 'Recette Instagram (lecture…)' : 'Recette en photo (lecture…)'
    const neuve = { nom: titre, minutes: 0, parts: (cfg() && cfg().parts) || 4, ingredients: [], etapes: '', statut: 'a-completer', origine }
    if (job.commentaire) neuve.commentaire = String(job.commentaire).slice(0, 1000)   // V0.34.1
    if (job.notes) Object.assign(neuve, job.notes)   // V0.35 : facilité, rapidité
    const r = put('recettes', neuve)
    page = 'recettes'
    change(() => {})
    if (job.type === 'instagram' && !pages.length) return terminer(r.id, { lecture: 'aucune' }, {}, MESSAGES.instagram)
    // V0.34.1 : un plat goûté (restaurant…) : pas de lecture par l'IA, la photo devient la photo du plat
    if (job.type === 'plat') { let photo = null; try { photo = job.images && job.images[0] ? await photoPetite(job.images[0].data) : null } catch (e) { photo = null } return terminer(r.id, { lecture: 'aucune' }, photo ? { photo } : {}, MESSAGES.plat) }
    $('status').textContent = '⏳ Lecture de la recette…'
    await lire(r.id)
  }
  async function ajouterPages (rid, images) {
    const r = find('recettes', rid)
    if (!r || !r.origine) return
    const o = structuredClone(r.origine)
    const pages = o.pages || []
    if (!o.ref) o.ref = 'or_' + aleatoire()
    for (const im of images) {
      if (pages.length >= 12) break
      const nom = o.ref + '-p' + (pages.length + 1) + '.jpg'
      await garderLocal(nom, im.data)
      pages.push({ nom, l: im.l, h: im.h })
    }
    o.pages = pages
    if (o.type === 'site') o.type = 'capture'
    put('recettes', Object.assign({}, r, { origine: o }), rid)
    change(() => {})
    $('status').textContent = '⏳ Lecture de la recette…'
    await lire(rid)
  }

  function terminer (rid, champsOrigine, champs, msg) {
    const cour = find('recettes', rid)
    if (!cour) return
    const o = Object.assign({}, cour.origine, champsOrigine, { message: msg || '' })
    if (!msg) delete o.message
    const x = Object.assign({}, cour, champs, { origine: o })
    if (/ \(lecture…\)$/.test(x.nom)) x.nom = x.nom.replace(/ \(lecture…\)$/, '') + ' du ' + new Date(o.le || Date.now()).toLocaleDateString('fr', { day: 'numeric', month: 'short' })
    try { verifier('recettes', Object.assign({}, x, { id: 're_essai', creeLe: now(), majLe: now() })) } catch (e) {
      // Ce qui a été lu ne tient pas dans une fiche : on garde l'original, à compléter.
      Object.assign(x, { statut: 'a-completer', ingredients: [], origine: Object.assign(o, { message: MESSAGES.illisible }) })
    }
    put('recettes', x, rid)
    save()
    $('status').textContent = x.statut === 'a-verifier' ? '✓ Recette lue : vérifie-la avec l’original.' : '✍️ Recette gardée, à compléter.'
    if (!($('modal') && $('modal').open) && !document.querySelector('dialog.kitchen-calque[open]')) { render(); const r = find('recettes', rid); if (r && page === 'recettes') detail(r) }
  }

  let lectures = 0
  async function lire (rid) {
    const r = find('recettes', rid)
    if (!r || !r.origine) return
    lectures++
    const o = structuredClone(r.origine)
    o.parti = o.parti || []
    o.lecture = 'en-cours'
    const parti = (vers, quoi) => { o.parti = o.parti.concat([{ le: now(), vers, quoi: String(quoi).slice(0, 120) }]).slice(-40) }
    const fin = (champs, msg) => { lectures--; terminer(rid, Object.assign(o, { lecture: champs.statut === 'a-verifier' ? o.lecture : 'aucune' }), champs, msg) }
    try {
      // 1. Les originaux vont au Drive (pour les autres appareils et pour la lecture).
      const pages = o.pages || []
      const aDeposer = pages.filter((p) => !p.drive)
      for (const p of aDeposer) {
        const data = await lireLocal(p.nom)
        if (!data) return fin({ statut: 'a-completer' }, MESSAGES.absent)
        const rep = await relais('original-deposer', { nom: p.nom, donnees: String(data).split(',')[1] || '' })
        if (!rep.ok) return fin({ statut: 'a-completer' }, message(rep))
        p.drive = true
      }
      if (aDeposer.length) parti('drive', aDeposer.length + (aDeposer.length > 1 ? ' images d’origine rangées' : ' image d’origine rangée'))
      // 2. La lecture.
      let rep
      if (pages.length) {
        if (!reglages().gemini) return fin({ statut: 'a-completer' }, MESSAGES.coupe)
        if (accord() !== 'oui') return fin({ statut: 'a-completer' }, MESSAGES.refus)
        rep = await relais('recette-photos', { original: o.ref, pages: pages.map((p) => p.nom) })
      } else if (o.type === 'site') {
        if (!reglages().sites) return fin({ statut: 'a-completer' }, MESSAGES.coupe)
        rep = await relais('recette-site', { url: o.url, original: o.ref, ia: iaPermise() })
        if (rep && rep.ok) { o.texte = rep.texte; if (rep.titre) o.titreSite = String(rep.titre).slice(0, 200) }
      } else return fin({ statut: 'a-completer' }, MESSAGES.instagram)
      ;(rep.envois || []).forEach((e) => { if (VERS[e.vers]) parti(e.vers, e.quoi) })
      if (!rep.ok) return fin({ statut: 'a-completer' }, message(rep))
      if (!rep.recette || rep.recette.lisible === false || !(rep.recette.ingredients || []).length) {
        return fin({ statut: 'a-completer', nom: rep.titre ? String(rep.titre).slice(0, 200) : r.nom }, o.type === 'site' && !pages.length ? MESSAGES['sans-fiche'] : MESSAGES.illisible)
      }
      const f = I.versRecette(rep.recette, { titre: rep.titre, parts: (cfg() && cfg().parts) || 4 })
      o.lecture = rep.mode
      if (rep.modele) o.moteur = String(rep.modele).slice(0, 60)
      o.alertes = f.alertes.slice(0, 6)
      const champs = { nom: f.nom, minutes: f.minutes, parts: f.parts, ingredients: f.ingredients, etapes: f.etapes, statut: 'a-verifier', ia: rep.mode === 'gemini' }
      try {
        if (rep.photo && rep.photo.donnees) champs.photo = await photoPetite('data:' + rep.photo.type + ';base64,' + rep.photo.donnees)
        else if (rep.recette.photo && pages[rep.recette.photo.page - 1]) champs.photo = await photoPetite(await lireLocal(pages[rep.recette.photo.page - 1].nom), rep.recette.photo.zone)
      } catch (e) { /* pas de photo du plat : tant pis */ }
      if (!champs.photo) delete champs.photo
      fin(champs, '')
    } catch (e) {
      fin({ statut: 'a-completer' }, MESSAGES.defaut)
    }
  }
  const relire = (rid) => { $('status').textContent = '⏳ Nouvelle lecture…'; return lire(rid) }

  /* ---------- Accord de la personne (une fois par téléphone, modifiable) ---------- */
  function demanderAccord (suite) {
    show('Lire tes photos avec l’IA ?', 'import.accord',
      '<p>Pour transformer une photo ou une capture en fiche (recette ou ticket de caisse), Kitchen l’envoie à <b>Gemini, l’IA de Google</b>, par le relais Google du propriétaire de MONIA, seulement pour la lire. Pour proposer des noms de produits, seuls leurs libellés partent.</p>' +
      '<p>L’original reste dans Kitchen et dans le Drive. Avec l’offre gratuite, Google peut se servir de ce qu’on envoie à Gemini pour améliorer ses produits : <b>n’envoie pas de photo personnelle</b> (visages, papiers…).</p>' +
      '<p>Les pages des sites, elles, sont lues sans IA. Tu peux changer d’avis à tout moment : Mon espace › Ajouter des recettes.</p>' +
      '<div class=row>' + btn('✅ D’accord', () => { try { localStorage.setItem(ACCORD, 'oui') } catch (e) { /* rien */ } $('modal').close(); suite() }, 'import.accord', 'primary') + ' ' +
      btn('Non, je recopierai moi-même', () => { try { localStorage.setItem(ACCORD, 'non') } catch (e) { /* rien */ } $('modal').close(); suite() }, 'import.accord') + '</div>')
  }
  const avecAccord = (suite) => (accord() ? suite() : demanderAccord(suite))

  /* ---------- V0.35 : notes de facilité et de rapidité (0 à 10), dès l'ajout ---------- */
  function notesHtml (b) {
    const choix = (id, v) => '<select id=' + id + '><option value="">—</option>' + Array.from({ length: 11 }, (x, i) => '<option value=' + i + (String(v) === String(i) ? ' selected' : '') + '>' + i + '</option>').join('') + '</select>'
    return '<div class="row notes-ajout"><label>👌 Facilité (0 à 10)' + choix('impFac', b.facilite) + '</label><label>⚡ Rapidité (0 à 10)' + choix('impRap', b.rapidite) + '</label></div>'
  }
  function notesLues (b) {
    const n = {}, f = $('impFac') ? $('impFac').value : b.facilite, r = $('impRap') ? $('impRap').value : b.rapidite
    if (f !== '' && f != null) n.facilite = +f
    if (r !== '' && r != null) n.rapidite = +r
    return Object.keys(n).length ? n : null
  }
  /* ---------- V0.35 : « ➕ » dans l'en-tête : toutes les façons d'ajouter une recette, en un toucher ---------- */
  function ajoutRapide () {
    show('➕ Ajouter une recette', 'import.rapide',
      (TELEPHONE ? '<div class="row ajout-rapide">' + btn('📷 Photo d’une page ou d’un plat', () => ouvrirPhoto(), 'import.photo', 'primary') + btn('🔗 Depuis un site', () => ouvrirSite(), 'import.site') + '</div>' : '') +
      '<div class="row ajout-rapide">' + btn('✍️ Écrire la recette', () => { $('modal').close(); go('recettes'); capture() }, 'recettes.ajouter') +
      (globalThis.RechercheWebKitchen ? btn('🌐 Chercher sur Internet', () => RechercheWebKitchen.ouvrir(), 'recherche.web') : '') + '</div>' +
      (TELEPHONE ? '<p><small>Depuis Instagram, Chrome ou la Galerie : « Partager » puis « Kitchen ». Une vidéo Instagram : « Partager » › « Télécharger » dans Instagram (si l’auteur le permet), puis partage la vidéo vers Kitchen.</small></p>' : '<p><small>Les photos et les partages se font depuis Kitchen sur le téléphone.</small></p>'))
  }
  if ($('ajoutRapide')) $('ajoutRapide').onclick = ajoutRapide
  /* V0.39 (demande du propriétaire du 24/12) : deux gros appareils photo sous l'en-tête, sur le téléphone : « T » à gauche pour un
     ticket (tickets.js), « R » à droite pour une recette. Un toucher ouvre l'appareil photo ; la page arrive dans
     « Recette depuis une photo », prête à être lue (ou complétée par une 2e page). */
  function photoRecetteRapide () {
    const l = $('photoRecette'), i = $('photoRecetteInput'), rang = $('photosRapides')
    if (!l || !i || !TELEPHONE) return
    if (rang) rang.hidden = false
    l.hidden = false
    i.onchange = async () => {
      const fichiers = Array.from(i.files || []).filter((f) => /^image\//.test(f.type))
      i.value = ''
      if (!fichiers.length) return
      brouillon = { images: [], lien: '', rid: '', type: 'photo' }
      $('status').textContent = '⏳ Préparation de la photo…'
      for (const f of fichiers.slice(0, 12)) { try { brouillon.images.push(await preparerImage(f)) } catch (e) { alert(e.message) } }
      $('status').textContent = ''
      ouvrirPhoto('', true)
    }
  }
  photoRecetteRapide()

  /* ---------- Fenêtre « 📷 Recette depuis une photo » (pages de livre, captures, galerie) ---------- */
  let brouillon = { images: [], lien: '', rid: '', type: 'photo', commentaire: '', facilite: '', rapidite: '' }
  function ouvrirPhoto (rid, recues) {
    if (!TELEPHONE) return
    if (!recues) brouillon = { images: [], lien: '', rid: rid || '', type: 'photo' }
    const cible = brouillon.rid && find('recettes', brouillon.rid)
    const vignettes = brouillon.images.map((im, i) => '<figure class="import-vignette"><img alt="Page ' + (i + 1) + '" src="' + im.data + '"><figcaption>Page ' + (i + 1) + (im.floue ? ' · ⚠ semble floue' : '') + '</figcaption>' + btn('✕ Retirer', () => { brouillon.images.splice(i, 1); ouvrirPhoto(rid, true) }, 'import.photo') + '</figure>').join('')
    show(cible ? 'Ajouter des photos à « ' + cible.nom + ' »' : '📷 Recette depuis une photo', 'import.lecture',
      '<p>Prends la page bien à plat, avec de la lumière, sans reflet. Plusieurs pages ? Ajoute-les une par une, dans l’ordre. Pour Instagram : une capture d’écran de la recette, ou la vidéo téléchargée (bêta).</p>' +
      (brouillon.video ? '<p class=import-alerte>🎬 Bêta : seul le texte écrit sur la vidéo peut être lu, pas ce qui est dit à voix haute. Si la recette n’est que parlée, recopie-la ou fais une capture de la description.</p>' : '') +
      '<div class="row import-choix"><label class="bouton primary" data-point="cuisine.import.photo">📷 Prendre une page en photo<input id=impCamera type=file accept="image/*" capture=environment hidden></label>' +
      '<label class="bouton" data-point="cuisine.import.photo">🖼️ Choisir des captures ou des photos<input id=impGalerie type=file accept="image/*" multiple hidden></label>' +
      '<label class="bouton" data-point="cuisine.import.video">🎬 Une vidéo (bêta)<input id=impVideo type=file accept="video/*" hidden></label></div>' +
      (vignettes ? '<div class="import-vignettes">' + vignettes + '</div>' : '<p><small>Aucune page pour l’instant.</small></p>') +
      (brouillon.images.some((im) => im.floue) ? '<p class="import-alerte">⚠ Une photo semble floue : zoome dessus ; si tu n’arrives pas à lire le texte, retire-la et reprends-la.</p>' : '') +
      (cible ? '' : '<label class=champ-commentaire>💬 Ton commentaire (facultatif) : décris le plat, où tu l’as mangé, ce qui t’a plu<textarea id=impCom maxlength=1000 rows=3>' + esc(brouillon.commentaire || '') + '</textarea></label>') +
      (cible ? '' : notesHtml(brouillon)) +   // V0.35 : facilité et rapidité, de 0 à 10
      (cible ? '' : field('Lien du post Instagram (facultatif)', 'impLien', brouillon.lien, 'url', 'placeholder="https://www.instagram.com/p/…" inputmode=url') + btn('📋 Coller le lien', async () => { try { const t = await navigator.clipboard.readText(); const u = I.lien(t); if (u) { brouillon.lien = u; $('impLien').value = u } else alert('Pas de lien dans le presse-papiers.') } catch (e) { alert('Colle le lien à la main (appui long dans la case).') } }, 'import.photo')) +
      '<div class=row>' + btn('✅ Ajouter la recette', () => {
        if (!brouillon.images.length) throw new Error('Ajoute d’abord au moins une photo ou une capture.')
        const lien = $('impLien') ? val('impLien') : ''
        if (lien && !/^https?:\/\//i.test(lien)) throw new Error('Le lien doit commencer par https://')
        const b = brouillon, com = $('impCom') ? $('impCom').value.trim() : ''
        brouillon = { images: [], lien: '', rid: '', type: 'photo', commentaire: '', facilite: '', rapidite: '' }
        $('modal').close()
        avecAccord(() => (b.rid ? ajouterPages(b.rid, b.images) : ajouter({ type: lien && I.estInstagram(lien) ? 'instagram' : b.type, lien: lien || undefined, images: b.images, commentaire: com, notes: notesLues(b) })))
      }, 'import.lire', 'primary fluo') + (!cible && brouillon.images.length ? ' ' + btn('🍽️ C’est un plat (restaurant…)', () => {
        // V0.34.1 (point orange du 20/12) : garder la photo d'un plat goûté avec un commentaire, sans lecture par l'IA
        const b = brouillon, com = $('impCom') ? $('impCom').value.trim() : ''
        brouillon = { images: [], lien: '', rid: '', type: 'photo', commentaire: '', facilite: '', rapidite: '' }
        $('modal').close()
        ajouter({ type: 'plat', images: b.images.slice(0, 1), commentaire: com, notes: notesLues(b) })
      }, 'import.plat') : '') + (globalThis.TicketsKitchenUI && !cible && brouillon.images.length ? ' ' + btn('🧾 C’est un ticket de caisse', () => { const im = brouillon.images; brouillon = { images: [], lien: '', rid: '', type: 'photo' }; $('modal').close(); go('tickets'); TicketsKitchenUI.ouvrirPhoto(im) }, 'tickets.photo') : '') + '</div>' +
      '<p><small>L’original est toujours gardé, même si la lecture échoue.</small></p>')
    const prendre = async (input) => {
      const video = Array.from(input.files || []).find((f) => /^video\//.test(f.type))
      if (video) { if ($('impLien')) brouillon.lien = val('impLien'); await videoVersBrouillon(video); return ouvrirPhoto(rid, true) }
      const fichiers = Array.from(input.files || []).filter((f) => /^image\//.test(f.type))
      // Des captures d'écran (PNG) ou des photos (JPEG) : seulement pour l'étiquette de l'original.
      if (input.id === 'impGalerie' && fichiers.length && !brouillon.images.length) brouillon.type = fichiers.every((f) => f.type === 'image/png') ? 'capture' : 'photo'
      if ($('impLien')) brouillon.lien = val('impLien')
      $('status').textContent = '⏳ Préparation des images…'
      for (const f of fichiers.slice(0, 12 - brouillon.images.length)) { try { brouillon.images.push(await preparerImage(f)) } catch (e) { alert(e.message) } }
      $('status').textContent = ''
      ouvrirPhoto(rid, true)
    }
    if ($('impCamera')) $('impCamera').onchange = (e) => prendre(e.target)
    if ($('impGalerie')) $('impGalerie').onchange = (e) => prendre(e.target)
    if ($('impVideo')) $('impVideo').onchange = (e) => prendre(e.target)   // V0.35 : vidéo (bêta)
    if ($('impCom')) $('impCom').oninput = (e) => { brouillon.commentaire = e.target.value }   // V0.34.1 : gardé quand on ajoute une photo
    if ($('impFac')) $('impFac').onchange = (e) => { brouillon.facilite = e.target.value }   // V0.35
    if ($('impRap')) $('impRap').onchange = (e) => { brouillon.rapidite = e.target.value }
  }

  /* ---------- Fenêtre « 🔗 Recette depuis un site » ---------- */
  function ouvrirSite (valeur) {
    show('🔗 Recette depuis un site', 'import.site',
      '<p>Le plus simple : sur la page de la recette dans Chrome, touche « Partager » puis « Kitchen ». Sinon, colle l’adresse ici.</p>' +
      field('Adresse de la page', 'impUrl', valeur || '', 'url', 'placeholder="https://…" inputmode=url') +
      '<div class=row>' + btn('📋 Coller', async () => { try { const u = I.lien(await navigator.clipboard.readText()); if (u) $('impUrl').value = u; else alert('Pas de lien dans le presse-papiers.') } catch (e) { alert('Colle l’adresse à la main (appui long dans la case).') } }, 'import.site') + ' ' +
      btn('✅ Ajouter la recette', () => { const u = I.lien(val('impUrl')); if (!u) throw new Error('Colle une adresse qui commence par https://'); $('modal').close(); recevoirLien(u) }, 'import.lire', 'primary fluo') + '</div>' +
      '<p><small>Seule l’adresse part vers le site, depuis le relais Google. La page est gardée (lien et copie du texte).</small></p>')
  }
  function recevoirLien (u) {
    if (I.estInstagram(u)) {
      ajouter({ type: 'instagram', lien: u }).then(() => { const r = rows('recettes').find((x) => x.origine && x.origine.lien === u && x.statut === 'a-completer'); if (r) { brouillon = { images: [], lien: u, rid: r.id, type: 'capture' }; ouvrirPhoto(r.id, true) } })
      return
    }
    ajouter({ type: 'site', url: u })
  }

  /* ---------- Ce qui arrive par « Partager » (le service worker l'a rangé, puis a ouvert ./?partage=…) ---------- */
  async function arriveeDuPartage () {
    const m = location.search.match(/[?&]partage=([a-z0-9_]+|erreur)/)
    if (!m) return
    try { history.replaceState(null, '', location.pathname) } catch (e) { /* rien */ }
    if (m[1] === 'erreur') { $('status').textContent = 'Le partage n’a pas pu être reçu : réessaie, ou utilise 📷 dans Recettes.'; return }
    let e = null
    try { e = await idb('partages', 'readonly', (s) => s.get(m[1])); await idb('partages', 'readwrite', (s) => s.delete(m[1])) } catch (x) { e = null }
    if (!e) return
    const lien = I.lien([e.url, e.texte, e.titre].join(' '))
    // (V0.29) Des PDF (tickets de caisse téléchargés) : vers l'onglet Tickets.
    const pdf = (e.images || []).filter((f) => f && (f.type === 'application/pdf' || /\.pdf$/i.test(f.name || '')))
    if (pdf.length && globalThis.TicketsKitchenUI) { go('tickets'); return TicketsKitchenUI.recevoirPdf(pdf) }
    const fichiers = (e.images || []).filter((f) => f && /^image\//.test(f.type || ''))
    const video = (e.images || []).find((f) => f && /^video\//.test(f.type || ''))
    go('recettes')
    if (video && !fichiers.length) {   // V0.35 : une vidéo partagée (bêta)
      brouillon = { images: [], lien: lien && I.estInstagram(lien) ? lien : '', rid: '', type: 'capture' }
      await videoVersBrouillon(video)
      ouvrirPhoto('', true)
    } else if (fichiers.length) {
      brouillon = { images: [], lien: lien && I.estInstagram(lien) ? lien : '', rid: '', type: fichiers.every((f) => f.type === 'image/png') ? 'capture' : 'photo' }
      $('status').textContent = '⏳ Préparation des images reçues…'
      for (const f of fichiers.slice(0, 12)) { try { brouillon.images.push(await preparerImage(f)) } catch (x) { /* image ignorée */ } }
      $('status').textContent = brouillon.images.length + ' image(s) reçue(s) : vérifie, ajoute le lien si tu l’as, puis « Ajouter la recette ».'
      ouvrirPhoto('', true)
    } else if (lien) {
      recevoirLien(lien)
    } else {
      $('status').textContent = 'Rien de lisible dans ce partage (ni lien, ni image).'
    }
  }

  /* ---------- Vérifier, corriger ---------- */
  function valider (rid) {
    const r = find('recettes', rid)
    if (!r) return
    const { statut, ...reste } = r
    change(() => put('recettes', Object.assign({}, reste, {
      ingredients: r.ingredients.map(({ doute, raison, ...i }) => i),
      origine: Object.assign({}, r.origine, { verifieeLe: now(), verifieePar: nomAppareil(), message: undefined })
    }), rid))
    $('status').textContent = '✓ Fiche vérifiée.'
    detail(find('recettes', rid))
  }
  function corriger (rid) {
    const r = find('recettes', rid)
    if (!r) return
    show(r.statut === 'a-completer' ? '✏️ Compléter la recette' : '✏️ Corriger la fiche', 'import.corriger',
      '<p>' + btn('📄 Voir l’original', () => voirOriginal(rid), 'import.original', 'primary') + '</p>' +
      field('Nom', 'impNom', r.nom.replace(/ \(lecture…\)$/, ''), 'text', 'required') +
      '<div class=row>' + field('Minutes', 'impMin', r.minutes || '', 'number', 'min=0') + field('Parts', 'impParts', r.parts, 'number', 'min=1 max=100 required') + '</div>' +
      area('Ingrédients · un par ligne, ex. farine 200 g · œufs 3 pc · sel, poivre', 'impIng', I.texteIngredients(r.ingredients)) +
      '<small>Unités : g, ml ou pc (pièce). Les lignes marquées ⚠ étaient douteuses : vérifie-les avec l’original.</small>' +
      area('Étapes', 'impEtapes', r.etapes) +
      btn('✅ Garder (fiche vérifiée)', () => {
        const nom = val('impNom'), parts = +val('impParts'), minutes = +val('impMin') || 0
        if (!nom) throw new Error('Donne un nom à la recette.')
        if (!(parts >= 1)) throw new Error('Indique le nombre de parts.')
        const ingredients = I.lireIngredients($('impIng').value)
        if (!ingredients.length) throw new Error('Ajoute au moins un ingrédient.')
        const { statut, ...reste } = r
        const x = Object.assign({}, reste, { nom, parts, minutes, ingredients, etapes: $('impEtapes').value.trim(), origine: Object.assign({}, r.origine, { verifieeLe: now(), verifieePar: nomAppareil(), message: undefined }) })
        verifier('recettes', Object.assign({}, x, { id: 're_essai', creeLe: now(), majLe: now() }))
        change(() => put('recettes', x, rid))
        $('status').textContent = '✓ Fiche corrigée et vérifiée.'
        detail(find('recettes', rid))
      }, 'import.corriger', 'primary'))
  }

  /* ---------- « Voir l'original » : une seconde fenêtre, au-dessus de la fiche ---------- */
  function calque () {
    let d = document.getElementById('originalKitchen')
    if (!d) {
      d = document.createElement('dialog'); d.id = 'originalKitchen'; d.className = 'kitchen-calque original-vue'
      document.body.appendChild(d)
      d.addEventListener('click', (e) => {
        const b = e.target.closest('[data-original]')
        if (!b) return
        if (b.dataset.original === 'fermer') d.close()
        if (b.dataset.original === 'zoom') b.closest('figure').classList.toggle('zoom')
        if (b.dataset.original === 'texte') montrerTexte(b.dataset.nom, b)
      })
    }
    return d
  }
  function voirOriginal (rid) {
    const r = find('recettes', rid)
    if (r && r.origine) montrerOriginal(r.nom, r.origine)
  }
  // (V0.29) Aussi pour les tickets de caisse en photo.
  function montrerOriginal (nom, o) {
    const d = calque(), ticket = o.type === 'ticket'
    const lien = (u, t) => '<p><a href="' + esc(u) + '" target="_blank" rel="noopener noreferrer">' + t + ' ↗</a><small>' + esc(u) + '</small></p>'
    d.innerHTML = '<button type=button data-original=fermer>Fermer</button>' +
      '<div class=row><h2 data-point="cuisine.import.original">📄 Original de « ' + esc(nom) + ' »</h2>' + pt('import.original', 'Voir l’original') + '</div>' +
      '<p><small>' + esc(TYPES[o.type] || '') + (ticket ? ' · ajouté ' : ' · ajoutée ') + esc(quand(o.le)) + (o.par ? ' depuis « ' + esc(o.par) + ' »' : '') + '</small></p>' +
      (o.url ? lien(o.url, '🌐 Ouvrir la page du site') : '') + (o.lien ? lien(o.lien, '📸 Ouvrir le post Instagram') : '') +
      (o.pages || []).map((p, i) => '<figure class="original-page" data-nom="' + esc(p.nom) + '"><figcaption>' + (ticket ? 'Photo ' : 'Page ') + (i + 1) + ' · touche l’image pour zoomer</figcaption><button type=button class="original-image" data-original=zoom aria-label="Zoomer"><span>⏳ Chargement…</span></button></figure>').join('') +
      (o.texte ? '<p><button type=button data-original=texte data-nom="' + esc(o.texte) + '">📝 Texte copié de la page (au cas où elle disparaît)</button></p><div class="original-texte"></div>' : '') +
      ((o.parti || []).length ? '<details><summary>Ce qui est parti pour ' + (ticket ? 'ce ticket' : 'cette recette') + '</summary><ul>' + o.parti.map((e) => '<li>' + esc(quand(e.le)) + ' → ' + esc(VERS[e.vers] || e.vers) + ' : ' + esc(e.quoi) + '</li>').join('') + '</ul></details>' : '') +
      (!o.url && !o.lien && !(o.pages || []).length ? '<p>Pas d’original ' + (ticket ? 'pour ce ticket' : 'pour cette fiche') + '.</p>' : '')
    d.showModal(); d.scrollTop = 0
    ;(o.pages || []).forEach(async (p) => {
      const fig = d.querySelector('figure[data-nom="' + p.nom + '"] .original-image')
      const v = await original(p.nom)
      if (!fig) return
      fig.innerHTML = v ? '<img alt="Page d’origine" src="' + v + '">' : '<span>Image introuvable ici et dans le Drive' + (TELEPHONE ? '' : ' (le Drive est-il synchronisé sur ce PC ?)') + '.</span>'
    })
  }
  async function montrerTexte (nom, bouton) {
    const zone = bouton.parentNode.nextElementSibling
    zone.textContent = '⏳ Chargement…'
    const v = await original(nom)
    let o = null
    try { o = JSON.parse(v) } catch (e) { o = null }
    zone.innerHTML = o ? '<p><small>Copie du ' + esc(quand(o.le)) + (o.titre ? ' · ' + esc(o.titre) : '') + '</small></p><pre>' + esc(o.texte || '') + '</pre>' : '<p>Copie introuvable.</p>'
  }

  /* ---------- Sur la fiche, dans la liste, dans l'onglet Recettes ---------- */
  function entete (r) {
    if (!r || !r.origine) return ''
    const o = r.origine, doutes = (r.ingredients || []).filter((i) => i.doute).length
    const enCours = o.lecture === 'en-cours' && Date.now() - Date.parse(r.majLe) < 3 * 60000
    let h = '<div class="import-entete" data-point="cuisine.import.fiche">'
    if (enCours) h += '<p class="import-alerte">⏳ <b>Lecture en cours…</b> La fiche se remplira toute seule.</p>'
    else if (r.statut === 'a-completer') h += '<p class="import-alerte">✍️ <b>Recette à compléter.</b> ' + esc(o.lecture === 'en-cours' ? MESSAGES.interrompue : o.message || MESSAGES.illisible) + '</p>'
    else if (r.statut === 'a-verifier') {
      h += '<p class="import-alerte">⚠️ <b>' + (r.ia ? 'Fiche créée par l’IA : des erreurs sont possibles, vérifie toujours avec l’original.' : 'Fiche lue automatiquement sur le site : vérifie avec l’original.') + '</b> Elle reste « À vérifier » tant qu’elle n’est pas validée ou corrigée.' +
        (doutes ? ' <b>' + doutes + (doutes > 1 ? ' quantités douteuses signalées' : ' quantité douteuse signalée') + ' ⚠️.</b>' : '') + '</p>' +
        ((o.alertes || []).length ? '<ul class="import-alertes">' + o.alertes.map((a) => '<li>' + esc(a) + '</li>').join('') + '</ul>' : '')
    } else h += '<p><small>' + (r.ia ? '🤖 Fiche créée par l’IA (des erreurs sont possibles) : vérifie avec l’original.' : '🌐 Fiche lue sur le site.') + (o.verifieeLe ? ' Vérifiée le ' + esc(quand(o.verifieeLe)) + (o.verifieePar ? ' (' + esc(o.verifieePar) + ')' : '') + '.' : '') + '</small></p>'
    h += '<div class=row>' + pt('import.fiche', 'Fiche ajoutée automatiquement') + btn('📄 Voir l’original', () => voirOriginal(r.id), 'import.original', 'primary')
    if (r.statut === 'a-verifier') h += btn('✅ J’ai vérifié, c’est juste', () => valider(r.id), 'import.verifier') + btn('✏️ Corriger', () => corriger(r.id), 'import.corriger')
    if (r.statut === 'a-completer' && !enCours) {
      h += btn('✏️ Compléter', () => corriger(r.id), 'import.corriger')
      if (TELEPHONE && ((o.pages || []).length || o.type === 'site')) h += btn('🔄 Relire', () => relire(r.id), 'import.relire')
      if (TELEPHONE) h += btn('📷 Ajouter des photos ou captures', () => ouvrirPhoto(r.id), 'import.photo')
    }
    return h + '</div></div>'
  }
  function badge (r) {
    if (!r || !r.statut) return r && r.origine ? '<small class="import-badge ok">' + (r.ia ? '🤖 IA · vérifiée' : '🌐 vérifiée') + '</small>' : ''
    const enCours = r.origine && r.origine.lecture === 'en-cours' && Date.now() - Date.parse(r.majLe) < 3 * 60000
    return '<small class="import-badge">' + (enCours ? '⏳ Lecture en cours' : r.statut === 'a-verifier' ? '⚠️ À vérifier' + (r.ia ? ' · créée par l’IA' : '') : '✍️ À compléter') + '</small>'
  }
  /* ---------- V0.35 : chercher une recette sur Internet (point orange du 21/12 : « si le propriétaire n'a pas trouvé la recette,
     elle indique un nom et Kitchen va d'elle-même chercher une recette sur Internet »). Relais 1.8 : seul le nom part chez
     Gemini (Google), qui trouve des pages ; le relais ne garde que les pages avec une vraie fiche recette ; la recette
     choisie est ensuite lue sur le site, sans IA, et son adresse reste dans la fiche. ---------- */
  const MESSAGES_WEB = {
    action: 'Le relais Google doit être mis à jour (relais 1.8) pour chercher sur Internet. En attendant : 🔍 ou « 🔗 Depuis un site ».',
    cle: 'Le relais Google doit être mis à jour (relais 1.8) pour chercher sur Internet.',
    coupe: 'La lecture des sites ou Gemini est coupée (Mon espace › Ajouter des recettes).',
    'gemini-cle': 'La recherche n’est pas prête : la clé Gemini doit être rangée dans le relais.',
    quota: 'Gemini a atteint sa limite gratuite pour aujourd’hui : réessaie demain.',
    'non-relie': 'Kitchen n’est pas reliée au relais sur ce téléphone (Mon espace › Partage entre appareils).',
    reseau: 'Pas de réseau pour l’instant.',
    format: 'Tape au moins trois lettres.'
  }
  function chercherWeb (nom, creneau) {
    const rendre = (resultat) => show('🌐 Chercher une recette sur Internet', 'recherche.web',
      '<p><small>Ce que tu tapes part chez Gemini (Google) pour trouver des pages de recettes ; rien d’autre. La recette choisie est ensuite lue sur son site et gardée avec son adresse.' + (creneau ? ' Elle ira ensuite au menu de ' + esc(dateLabel(creneau.d) + ' ' + creneau.t) + '.' : '') + '</small></p>' +
      field('Le nom de la recette', 'webNom', nom || '', 'search', 'placeholder="Ex. : pâtes carbonara aux champignons" autocomplete=off') +
      '<div class=row>' + btn('🔎 Chercher', () => { const n = val('webNom').trim(); if (n.length < 3) throw new Error(MESSAGES_WEB.format); avecAccord(() => lancer(n)) }, 'recherche.web', 'primary fluo') + '</div>' + (resultat || ''))
    async function lancer (n) {
      if (!reglages().sites || !reglages().gemini || accord() === 'non') { rendre('<p class=import-alerte>' + esc(MESSAGES_WEB.coupe) + '</p>'); return }
      nom = n; rendre('<p>⏳ Je cherche « ' + esc(n) + ' »…</p>')
      const rep = await relais('recette-chercher', { nom: n })
      if (!rep || !rep.ok) { rendre('<p class=import-alerte>' + esc(MESSAGES_WEB[rep && rep.erreur] || MESSAGES.defaut) + '</p>'); return }
      const l = rep.propositions || []
      rendre(l.length ? '<p><small>Trouvé avec Gemini, vérifié sur chaque site : ' + l.length + ' recette' + (l.length > 1 ? 's' : '') + '.</small></p>' + l.map((p, i) => '<div class="card web-prop"><b>' + esc(p.titre) + '</b><small>' + esc(p.site) + '</small><div class=row><a class=bouton href="' + esc(p.url) + '" target=_blank rel="noopener noreferrer">Voir la page ↗</a>' +
        btn('✅ Ajouter cette recette', async () => {
          $('modal').close()
          await ajouter({ type: 'site', url: p.url })
          const r = rows('recettes').filter((x) => x.origine && x.origine.url === p.url).sort((a, b) => b.creeLe.localeCompare(a.creeLe))[0]
          if (r && creneau && typeof addPlan === 'function') change(() => addPlan(creneau.d, creneau.t, r.id, cfg().parts))
          $('status').textContent = r ? '✓ « ' + r.nom + ' » ajoutée' + (creneau ? ' et mise au menu' : '') + ' : vérifie-la avec l’original.' : 'Recette ajoutée.'
        }, 'recherche.web-ajouter', 'primary') + '</div></div>').join('') : '<p>Aucune page avec une vraie fiche recette trouvée pour « ' + esc(n) + ' ». Essaie un autre nom, plus simple.</p>')
    }
    rendre('')
    const champ = $('webNom'); if (champ) champ.focus()
  }
  globalThis.RechercheWebKitchen = TELEPHONE ? { ouvrir: chercherWeb } : null   // seulement sur le téléphone (relais)

  globalThis.ImportKitchenUI = {
    entete, badge, voirOriginal, relire, lire, ajouter, recevoirLien, ouvrirPhoto, ouvrirSite, ajoutRapide, MESSAGES,
    // (V0.29) Ce que les tickets de caisse réutilisent : le relais, les originaux, l'accord, le bouton « Couper ».
    outils: { relais, original, garderLocal, lireLocal, preparerImage, avecAccord, accord, reglages, iaPermise, aleatoire, message, MESSAGES, TELEPHONE, nomAppareil, quand, montrerOriginal, VERS }
  }

  // V0.37 : après le clic sur « à vérifier », on descend jusqu'aux fiches concernées
  // V0.38 (point rouvert le 22/12) : une seule fiche ? elle s'ouvre directement ; plusieurs ? la liste de ces fiches seulement.
  function montrerStatut (statut) {
    const l = rows('recettes').filter((r) => r.statut === statut)
    if (l.length === 1) { detail(l[0]); return }
    filtreMoment = statut; render(); montrerFiltre()
  }
  function montrerFiltre () { setTimeout(() => { const x = document.querySelector('.filtre-statut'); if (x) x.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, 60) }
  // V0.38 : les photos d'origine affichées comme image de la recette quand il n'y a pas de photo du plat.
  // Dans une liste sur le téléphone : seulement si l'image est déjà sur l'appareil (pas de données mobiles) ; sur une fiche ouverte
  // ou sur le PC (Drive synchronisé) : aussi depuis le Drive.
  const imagesOriginales = new Map()
  async function remplirOriginaux () {
    for (const el of document.querySelectorAll('[data-photo-originale]:not([data-charge])')) {
      el.setAttribute('data-charge', '1')
      const nom = el.dataset.photoOriginale, ouverte = !!el.closest('dialog')
      let v = imagesOriginales.get(nom)
      if (!v) v = (TELEPHONE && !ouverte) ? await lireLocal(nom) : await original(nom)
      if (!v || !/^data:image\//.test(String(v))) { el.removeAttribute('data-charge'); el.setAttribute('data-charge', 'absent'); continue }
      imagesOriginales.set(nom, v)
      const img = document.createElement('img'); img.className = (el.dataset.classe || 'photo-plat') + ' photo-originale'; img.alt = ''; img.src = v
      if (el.dataset.voirRecette) { img.dataset.voirRecette = el.dataset.voirRecette; img.title = 'Voir la recette' }
      el.replaceWith(img)
    }
  }
  let attenteOriginaux = 0
  new MutationObserver(() => { clearTimeout(attenteOriginaux); attenteOriginaux = setTimeout(remplirOriginaux, 80) }).observe(document.documentElement, { childList: true, subtree: true })

  const recettesAvant = recettes
  recettes = function () {
    const l = rows('recettes'), av = l.filter((r) => r.statut === 'a-verifier').length, ac = l.filter((r) => r.statut === 'a-completer').length
    return card('Ajouter une recette', 'import.barre',
      (TELEPHONE ? '<div class=row>' + btn('📷 Recette depuis une photo', () => ouvrirPhoto(), 'import.photo', 'primary') + ' ' + btn('🔗 Depuis un site', () => ouvrirSite(), 'import.site') + ' ' + btn('❓ Comment faire', aide, 'import.aide') + '</div>' +
        '<p><small>Depuis Chrome, Instagram ou la Galerie : « Partager » puis « Kitchen ».</small></p>'
        : '<p><small>Les recettes des sites, d’Instagram et des livres s’ajoutent depuis Kitchen sur le téléphone (« Partager » ou 📷). Ici, tu peux les vérifier et les corriger.</small></p>' + btn('❓ Comment faire', aide, 'import.aide')) +
      // V0.37 (point orange du 22/12) : les compteurs sont des boutons qui montrent ces fiches
      (av || ac ? '<p class="import-compte">' + (av ? btn('⚠️ ' + av + ' fiche' + (av > 1 ? 's' : '') + ' à vérifier', () => montrerStatut('a-verifier'), 'import.verifier') : '') + (av && ac ? ' ' : '') + (ac ? btn('✍️ ' + ac + ' à compléter', () => montrerStatut('a-completer'), 'import.verifier') : '') + '</p>' : '')) + recettesAvant()
  }

  /* ---------- Mon espace : « Ajouter des recettes » (réglages, accord, ce qui est parti, décision à revoir) ---------- */
  function carteReglages () {
    const g = reglages(), a = accord(), tout = g.sites || g.gemini
    const ecrire = (sites, gemini) => change(() => put('imports', { sites, gemini }, 'im_reglages'))
    const envois = rows('recettes').filter((r) => r.origine && r.origine.parti).flatMap((r) => r.origine.parti.map((e) => Object.assign({ nom: r.nom }, e)))
      .concat(globalThis.TicketsKitchenUI ? TicketsKitchenUI.envois() : []).sort((x, y) => y.le.localeCompare(x.le)).slice(0, 50)
    const aRevoir = new Date().toISOString().slice(0, 10) >= DECISION.revoir
    return card('Ajouter des recettes', 'import.reglages',
      '<p>🌐 Lecture des sites (par le relais, sans IA) : <b>' + (g.sites ? 'permise' : '⛔ coupée') + '</b><br>🤖 Lecture des photos, captures et tickets par Gemini : <b>' + (g.gemini ? 'permise' : '⛔ coupée') + '</b>' +
      (TELEPHONE ? '<br>📱 Sur ce téléphone : <b>' + (a === 'oui' ? 'tu as accepté la lecture par Gemini' : a === 'non' ? 'tu as refusé la lecture par Gemini' : 'pas encore demandé') + '</b>' : '') + '</p>' +
      '<div class=row>' + btn(tout ? '⛔ Couper la lecture automatique (pour tous)' : 'Réactiver la lecture automatique', () => (tout ? ecrire(false, false) : ecrire(true, true)), 'import.couper', tout ? '' : 'primary') + ' ' +
      (tout ? btn(g.gemini ? 'Couper seulement Gemini' : 'Réactiver Gemini', () => ecrire(g.sites, !g.gemini), 'import.couper') + ' ' : '') +
      (TELEPHONE ? btn(a === 'oui' ? 'Ne plus envoyer mes photos à Gemini' : 'Accepter la lecture par Gemini', () => { try { localStorage.setItem(ACCORD, a === 'oui' ? 'non' : 'oui') } catch (e) { /* rien */ } render() }, 'import.accord') : '') + '</div>' +
      '<p><small>Couper vaut pour tous les appareils (au prochain passage de la synchro) ; le relais le vérifie aussi. Les originaux restent gardés.</small></p>' +
      '<p class="' + (aRevoir ? 'import-alerte' : '') + '"><small>📌 ' + esc(DECISION.texte) + ' ' + (aRevoir ? '<b>⏰ C’est le moment de revoir ces choix.</b>' : 'À revoir le 18 janvier 2027.') + '</small></p>' +
      '<details><summary>Ce qui est parti (' + envois.length + ')</summary>' + (envois.length ? '<ul>' + envois.map((e) => '<li>' + esc(quand(e.le)) + ' → ' + esc(VERS[e.vers] || e.vers) + ' : ' + esc(e.quoi) + ' · « ' + esc(e.nom) + ' »</li>').join('') + '</ul>' : '<p><small>Rien pour l’instant.</small></p>') + '</details>' +
      btn('❓ Comment ajouter une recette', aide, 'import.aide'))
  }
  const espaceAvant = espace
  espace = function () { return espaceAvant() + carteReglages() }

  /* ---------- La notice ---------- */
  function aide () {
    show('❓ Ajouter une recette', 'import.aide',
      '<p><b>1. Une recette d’un site</b> : sur la page de la recette dans Chrome, touche ⋮ puis « Partager », puis « Kitchen ». La fiche se remplit toute seule en quelques secondes.</p>' +
      '<p><b>2. Une recette d’Instagram</b> : fais une capture d’écran de la recette (ingrédients bien visibles), puis « Partager » la capture vers « Kitchen ». Si tu peux, ajoute le lien du post (dans Instagram : ⋯ puis « Copier le lien », et « Coller le lien » dans Kitchen).</p>' +
      '<p><b>3. Une recette d’un livre</b> : dans Kitchen, onglet Recettes, touche « 📷 Recette depuis une photo ». Prends la page bien à plat, avec de la lumière. Plusieurs pages ? « Prendre une page en photo » encore, puis « Ajouter la recette ».</p>' +
      '<p><b>Ensuite</b> : la fiche est marquée « ⚠️ À vérifier ». Touche « 📄 Voir l’original » et compare : les quantités douteuses sont marquées ⚠️. Si tout est juste : « ✅ J’ai vérifié ». Sinon : « ✏️ Corriger ».</p>' +
      '<p><b>Si la lecture échoue</b> : rien n’est perdu. La recette reste « ✍️ à compléter » avec son original ; touche « 🔄 Relire » plus tard, ou « ✏️ Compléter » pour la recopier.</p>' +
      '<p><small>Kitchen n’apparaît pas dans « Partager » ? Elle doit être installée sur l’écran d’accueil (Chrome ⋮ › « Ajouter à l’écran d’accueil » ou « Installer l’application »). Après une mise à jour, la réinstaller peut être nécessaire.</small></p>')
  }

  /* ---------- Au démarrage ---------- */
  // Une lecture interrompue (appli fermée pendant la lecture) se voit sur la fiche : bouton « Relire ».
  if (TELEPHONE) setTimeout(() => { arriveeDuPartage().catch(() => { $('status').textContent = 'Le partage n’a pas pu être lu : réessaie.' }) }, 300)
})()
