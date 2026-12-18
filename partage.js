/* MONIA V0.27 — Kitchen by partagée entre les téléphones et le PC (chargé APRÈS app.js).
   - Sur un téléphone (Kitchen installée depuis GitHub Pages) : relié par le QR code affiché par MONIA sur le PC, il parle
     au relais Google du propriétaire de MONIA (1.5), avec la clé du canal « cuisine » seulement (elle n'ouvre rien d'autre).
   - Dans MONIA sur le PC : la page n'a pas Internet (connect-src 'none') ; elle passe par MONIA (window.parent), qui
     dépose ses changements dans Mon Drive › MONIA › partage et lit l'état commun rangé là par le relais.
   - Partagé : recettes, menus, courses, stocks, avis, profils… Reste sur l'appareil : le profil choisi et le nombre de
     parts (collection « reglages »).
   - Pour chaque élément, la modification la plus récente gagne ; une suppression est partagée comme telle. */
'use strict'
;(function () {
  const P = globalThis.PartageMONIA
  if (!P || typeof fusion !== 'function') return
  const CLE_PARTAGE = 'monia-cuisine.partage'
  const CANAL = 'cuisine'
  const PARTAGEES = collections.filter((k) => k !== 'reglages')
  let pont = null
  try { if (window.top !== window && window.parent.FORTOO && window.parent.FORTOO.cuisinePartage) pont = window.parent.FORTOO.cuisinePartage } catch (e) { pont = null }

  /* ---------- Mémoire de la synchro (sur cet appareil) ---------- */
  let M = null
  try { M = JSON.parse(localStorage.getItem(CLE_PARTAGE) || 'null') } catch (e) { M = null }
  if (M && !(pont ? M.mode === 'pont' : (M.mode === 'relais' && P.RE_RELAIS.test(M.u) && P.RE_CLE.test(M.c) && P.RE_APPAREIL.test(M.appareil)))) M = null
  if (!M && pont) M = { mode: 'pont', appareil: 'pc', nom: 'PC', actif: true }
  if (M) M = Object.assign({ actif: true, magasin: '', depuis: 0, connus: {}, journal: [], dernier: '', erreur: '', appareils: [], trop: [] }, M)
  const garderM = () => { try { if (M) localStorage.setItem(CLE_PARTAGE, JSON.stringify(M)); else localStorage.removeItem(CLE_PARTAGE) } catch (e) { /* mémoire pleine : la synchro recommencera */ } }

  /* Le profil « Maison » créé d'office au premier lancement d'un appareil n'écrase pas celui des autres. */
  const garder = (c, d) => !(d.id === 'pr_defaut' && d.nom === 'Maison' && d.creeLe === d.majLe)
  const format = (o) => Object.assign({ format: 'monia.cuisine', schemaVersion: 1, le: now() }, o)

  /* ---------- Écrire ce qui arrive, sans déranger l'utilisateur ---------- */
  const saveBrut = save
  save = function () { saveBrut(); planifier() }
  let aRafraichir = false
  const occupe = () => ($('modal') && $('modal').open) || document.querySelector('.inspiration') || document.querySelector('dialog.kitchen-calque[open]') || (document.activeElement && document.activeElement.matches && document.activeElement.matches('input,textarea,select'))
  function rafraichir () {
    if (occupe()) {
      aRafraichir = true
      const st = $('status')
      if (st) { st.innerHTML = '<button type="button" class="maj-partage">↻ Nouveautés reçues d’un autre appareil : toucher pour afficher</button>'; st.querySelector('button').onclick = () => { aRafraichir = false; st.textContent = ''; render() } }
      return
    }
    aRafraichir = false
    render()
  }
  if ($('modal')) $('modal').addEventListener('close', () => { if (aRafraichir) setTimeout(() => { if (!occupe()) { aRafraichir = false; if ($('status')) $('status').textContent = ''; render() } }, 50) })
  function ecrire (docs) {
    const r = P.appliquer(s, docs, PARTAGEES, { fusion, vide, format, remplacable: (c, d) => !garder(c, d) })
    if (r.appliques) { s = r.etat; saveBrut(); rafraichir() }
    return r.appliques
  }

  /* ---------- Le transport : le relais (téléphone) ou MONIA (PC) ---------- */
  async function transport (req) {
    if (pont) return pont.echanger(req)
    const rep = await fetch(M.u, { method: 'POST', body: JSON.stringify(req), redirect: 'follow', cache: 'no-store', credentials: 'omit' })
    if (!rep.ok) throw new Error('le relais ne répond pas (' + rep.status + ')')
    try { return await rep.json() } catch (e) { throw new Error('réponse illisible du relais') }
  }

  let enCours = false, minuterie = null
  function planifier () {
    if (!M || !M.actif) return
    clearTimeout(minuterie)
    minuterie = setTimeout(() => synchro(false), 3000)
  }
  async function synchro (manuel) {
    if (!M || !M.actif || enCours) return
    if (!pont && !navigator.onLine) { if (manuel) $('status').textContent = 'Pas de réseau : la synchro se fera dès qu’il revient.'; return }
    enCours = true
    try {
      const b = await P.synchroniser({
        lire: () => P.docs(s, PARTAGEES, garder),
        ecrire,
        transport,
        memoire: M,
        requete: { canal: CANAL, cle: M.c || '', appareil: M.appareil, nom: M.nom || '' },
        envoiMax: pont ? 50e6 : undefined
      })
      M.dernier = now(); M.erreur = ''; M.trop = b.trop
      if (b.attente != null) M.attente = b.attente
      if (b.appareils) M.appareils = b.appareils.slice(0, 20)
      if (b.envoyes || b.appliques) M.journal = [{ le: now(), envoyes: b.envoyes, appliques: b.appliques }].concat(M.journal || []).slice(0, 20)
      garderM()
      if (manuel && !aRafraichir) $('status').textContent = 'Synchronisé ✓' + (b.envoyes ? ' Parti : ' + b.envoyes + '.' : '') + (b.appliques ? ' Reçu : ' + b.appliques + '.' : '') + (b.trop.length ? ' ' + b.trop.length + ' élément(s) trop gros restent ici.' : '')
      if (page === 'espace' && !occupe()) render()
    } catch (e) {
      M.erreur = (P.MESSAGES[e.code] || String(e && e.message ? e.message : 'erreur')).slice(0, 200)
      garderM()
      if (manuel) $('status').textContent = 'Synchro impossible : ' + M.erreur + '. Tout reste sur cet appareil.'
    }
    enCours = false
  }

  /* ---------- Mon espace : la carte « Partage entre appareils » ---------- */
  const quand = (t) => { if (!t) return 'jamais'; const m = Math.round((Date.now() - Date.parse(t)) / 60000); return m < 1 ? 'à l’instant' : m < 60 ? 'il y a ' + m + ' min' : m < 1440 ? 'il y a ' + Math.round(m / 60) + ' h' : new Date(t).toLocaleDateString('fr') }
  function cartePartage () {
    if (!M) {
      return card('Partage entre appareils', 'partage.carte', '<p>Pas encore relié. Sur le PC : MONIA › Cuisine › « 📱 Relier un téléphone à Kitchen », puis vise le QR code avec l’appareil photo de ce téléphone.</p><p><small>Les menus, les courses et les recettes seront les mêmes sur tous les téléphones de la famille et sur le PC, par le Google Drive du propriétaire de MONIA (règle V3).</small></p>')
    }
    const appareils = (M.appareils || []).map((a) => '<li>' + esc(a.nom || 'Appareil') + ' · vu ' + esc(quand(a.vu)) + '</li>').join('')
    const journal = (M.journal || []).slice(0, 5).map((j) => '<li>' + esc(quand(j.le)) + ' : ' + (j.envoyes ? j.envoyes + ' parti(s)' : '') + (j.envoyes && j.appliques ? ', ' : '') + (j.appliques ? j.appliques + ' reçu(s)' : '') + '</li>').join('')
    return card('Partage entre appareils', 'partage.carte',
      '<p>' + (M.actif ? (M.erreur ? '⚠ ' + esc(M.erreur) : '✓ Synchro active') : '⏸ Synchro coupée : rien ne part, rien n’arrive.') + ' · dernière : ' + esc(quand(M.dernier)) + '</p>' +
      (pont && M.attente ? '<p>📤 ' + M.attente + ' changement(s) faits sur le PC attendent le passage d’un téléphone : ils partent par ton Drive dès qu’un téléphone se synchronise.</p>' : '') +
      (pont ? '<p><small>Sur le PC, la Cuisine passe par MONIA et ton Google Drive. Pour relier un téléphone : MONIA › Cuisine › « 📱 Relier un téléphone à Kitchen ».</small></p>' : '<p><small>Cet appareil : ' + esc(M.nom || 'Téléphone') + '. Ce qui part : menus, courses, recettes, stocks, avis et profils, vers le relais Google et le Drive du propriétaire de MONIA (Mon Drive › MONIA › partage), et rien d’autre.</small></p>') +
      (appareils ? '<p><b>Appareils reliés</b></p><ul>' + appareils + '</ul>' : '') +
      (journal ? '<p><b>Dernières synchros</b></p><ul>' + journal + '</ul>' : '') +
      ((M.trop || []).length ? '<p>⚠ ' + M.trop.length + ' élément(s) trop gros restent sur cet appareil (photo ou livre de plus d’1 Mo).</p>' : '') +
      '<div class=row>' + btn('Synchroniser maintenant', () => synchro(true), 'partage.synchro', 'primary') + ' ' +
      btn(M.actif ? 'Couper la synchro' : 'Réactiver la synchro', () => { M.actif = !M.actif; garderM(); render(); if (M.actif) synchro(true) }, 'partage.couper') +
      (pont ? '' : ' ' + btn('Délier cet appareil', () => { if (confirm('Délier ce téléphone ? Il oublie la clé du relais. Tes recettes et menus restent ici ; pour relier à nouveau, scanne le QR code du PC.')) { M = null; garderM(); render() } }, 'partage.delier')) + '</div>')
  }
  const espaceAvant = espace
  espace = function () { return espaceAvant() + cartePartage() }

  /* ---------- Relier ce téléphone (lien du QR code affiché par MONIA sur le PC) ---------- */
  if (!pont && /^#relier-partage=/.test(location.hash)) {
    const l = P.lireLien(location.hash)
    try { history.replaceState(null, '', location.pathname + location.search) } catch (e) { /* rien */ }
    if (l && l.canal === CANAL) {
      show('Relier ce téléphone ?', 'partage.relier',
        '<p>Kitchen sera la même sur ce téléphone, sur les autres téléphones de la famille et sur le PC : menus, courses, recettes, stocks, avis et profils. Tout passe par le relais Google et le Drive du propriétaire de MONIA, et rien d’autre (la clé ouvre seulement la cuisine).</p>' +
        field('Le nom de cet appareil (affiché sur les autres)', 'nomAppareil', (M && M.nom) || 'Téléphone', 'text', 'maxlength=40') +
        '<div class=row>' + btn('Annuler', () => $('modal').close(), 'partage.relier') + ' ' +
        btn('Relier', () => {
          const ancien = M
          M = { mode: 'relais', u: l.u, c: l.c, appareil: (ancien && ancien.appareil) || P.nouvelAppareil(), nom: (val('nomAppareil') || 'Téléphone').slice(0, 40), actif: true, magasin: '', depuis: 0, connus: {}, journal: (ancien && ancien.journal) || [], dernier: '', erreur: '', appareils: [], trop: [] }
          garderM(); $('modal').close(); go('espace'); $('status').textContent = 'Relié ✓ Première synchro…'; synchro(true)
        }, 'partage.relier', 'primary') + '</div>')
    } else {
      $('status').textContent = 'Ce lien de liaison est illisible : affiche à nouveau le QR code sur le PC.'
    }
  }

  /* ---------- Quand synchroniser ---------- */
  setTimeout(() => synchro(false), 1500)
  window.addEventListener('online', () => synchro(false))
  document.addEventListener('visibilitychange', () => { if (!document.hidden) synchro(false) })
  setInterval(() => { if (!document.hidden) synchro(false) }, 2 * 60 * 1000)
  globalThis.KitchenPartage = { synchro, etat: () => M }
})()
