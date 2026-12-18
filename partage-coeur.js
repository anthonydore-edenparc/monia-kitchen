/* MONIA V0.27 — Partage entre appareils : la partie sans écran (essayée par tests/unit/v027.test.mjs).
   Un « canal » (ici : cuisine) est un ensemble d'éléments { c: collection, id, le: date de modification, d: l'élément }.
   Le relais Google du propriétaire (1.5) garde l'état commun ; pour chaque élément, la modification la plus récente gagne et une
   suppression reste un élément marqué « supprime ». Chaque appareil retient, élément par élément, la date que le relais
   connaît (« connus ») : il n'envoie que ce qui a changé chez lui depuis. */
(function (G) {
  'use strict';
  const P = {};
  P.DOC_MAX = 1000000;        // comme le relais : 1 Mo par élément
  P.ENVOI_MAX = 1500000;      // un envoi au relais : 1,5 Mo (le relais accepte 2 Mo)
  P.RE_RELAIS = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/;
  P.RE_CLE = /^[a-f0-9]{64}$/;
  P.RE_CANAL = /^[a-z][a-z0-9-]{2,30}$/;
  P.RE_APPAREIL = /^[a-z0-9-]{4,40}$/;
  P.RE_ID = /^[a-z]+_[a-z0-9]{1,70}$/;
  P.RE_LE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/;

  /* L'état d'une appli (collections de listes d'éléments { id, majLe, … }) → les éléments à partager.
     garder(collection, élément) : false pour ce qui reste sur l'appareil. */
  P.docs = function (etat, collections, garder) {
    const l = [];
    collections.forEach((c) => (etat[c] || []).forEach((d) => {
      if (!d || !P.RE_ID.test(d.id || '') || !P.RE_LE.test(d.majLe || '')) return;
      if (garder && !garder(c, d)) return;
      l.push({ c, id: d.id, le: d.majLe, d });
    }));
    return l;
  };

  /* Ce qui a changé ici depuis la dernière synchro : inconnu du relais, ou plus récent que ce qu'il connaît. */
  P.aEnvoyer = (docs, connus) => docs.filter((x) => !Object.prototype.hasOwnProperty.call(connus, x.id) || x.le > connus[x.id]);

  P.taille = (x) => JSON.stringify(x.d).length;

  /* Découpe en envois ; les éléments trop gros sont mis de côté (et signalés). */
  P.lots = function (changements, max) {
    const lots = [], trop = [];
    let lot = [], t = 0;
    changements.forEach((x) => {
      const n = P.taille(x) + 120;
      if (n - 120 > P.DOC_MAX) { trop.push(x); return; }
      if (lot.length && t + n > (max || P.ENVOI_MAX)) { lots.push(lot); lot = []; t = 0; }
      lot.push(x); t += n;
    });
    if (lot.length) lots.push(lot);
    return { lots, trop };
  };

  /* Les éléments reçus → un paquet au format de l'appli, regroupé par collection. */
  P.regrouper = function (docs, collections) {
    const o = {};
    collections.forEach((c) => { o[c] = []; });
    docs.forEach((x) => { if (o[x.c] && x.d && x.d.id === x.id) o[x.c].push(x.d); });
    return o;
  };

  /* Appliquer ce qui arrive : chaque élément est vérifié seul (un élément illisible n'empêche pas les autres),
     puis fusionné par l'appli elle-même (la plus récente gagne). A : { fusion, vide, format(contenu), remplacable? }. */
  P.appliquer = function (etat, docs, collections, A) {
    const bons = [], ignores = [];
    docs.forEach((x) => {
      if (!collections.includes(x.c) || !x.d || x.d.id !== x.id) { ignores.push(x.id); return; }
      const un = {}; un[x.c] = [x.d];
      try { A.fusion(A.vide(), A.format(un)); bons.push(x); } catch (e) { ignores.push(x.id); }
    });
    if (!bons.length) return { etat, appliques: 0, ignores };
    // Un élément créé d'office sur cet appareil (A.remplacable) cède toujours la place à celui qui arrive.
    if (A.remplacable) {
      const copie = Object.assign({}, etat);
      bons.forEach((x) => { const l = copie[x.c] || []; const cour = l.find((y) => y.id === x.id); if (cour && A.remplacable(x.c, cour)) copie[x.c] = l.filter((y) => y !== cour); });
      etat = copie;
    }
    const avant = {};
    bons.forEach((x) => { const l = etat[x.c] || []; const cour = l.find((y) => y.id === x.id); avant[x.id] = cour ? cour.majLe : ''; });
    const etat2 = A.fusion(etat, A.format(P.regrouper(bons, collections)));
    const appliques = bons.filter((x) => x.le > avant[x.id]).length;
    return { etat: etat2, appliques, ignores };
  };

  /* Une synchro complète : envoie par lots, reçoit page par page, recommence si le relais repart de zéro.
     o : { lire() → docs locaux, ecrire(docs reçus) → nombre appliqué, transport(requete) → Promise<réponse>,
           memoire : { magasin, depuis, connus }, requete : { canal, cle, appareil, nom }, envoiMax } */
  P.synchroniser = async function (o) {
    const m = o.memoire;
    const bilan = { envoyes: 0, recus: 0, appliques: 0, trop: [], refuses: 0, appareils: null, tours: 0, attente: null };
    let envoyesCeTour = new Set();
    for (let tour = 0; tour < 40; tour++) {
      bilan.tours++;
      const { lots, trop } = P.lots(P.aEnvoyer(o.lire(), m.connus || {}).filter((x) => !envoyesCeTour.has(x.id + '@' + x.le)), o.envoiMax);
      bilan.trop = trop.map((x) => x.id);
      const lot = lots[0] || [];
      const rep = await o.transport(Object.assign({ action: 'partage', magasin: m.magasin || '', depuis: typeof m.depuis === 'number' ? m.depuis : 0, changements: lot }, o.requete));
      if (!rep || !rep.ok) { const e = new Error((rep && rep.erreur) || 'refus'); e.code = rep && rep.erreur; e.id = rep && rep.id; throw e; }
      lot.forEach((x) => envoyesCeTour.add(x.id + '@' + x.le));
      bilan.envoyes += rep.acceptes || 0;
      bilan.refuses += (rep.refuses || []).length;
      if (rep.reinit) { m.connus = {}; envoyesCeTour = new Set(); }
      const docs = (rep.docs || []).filter((x) => x && P.RE_ID.test(x.id || '') && P.RE_LE.test(x.le || ''));
      if (docs.length) bilan.appliques += o.ecrire(docs) || 0;
      bilan.recus += docs.length;
      m.connus = m.connus || {};
      docs.forEach((x) => { if (!(m.connus[x.id] > x.le)) m.connus[x.id] = x.le; });
      m.magasin = rep.magasin; m.depuis = rep.rev;
      if (rep.appareils) bilan.appareils = rep.appareils;
      if (typeof rep.attente === 'number') bilan.attente = rep.attente;
      const reste = P.aEnvoyer(o.lire(), m.connus).filter((x) => !envoyesCeTour.has(x.id + '@' + x.le) && P.taille(x) <= P.DOC_MAX);
      if (!rep.encore && !rep.reinit && !reste.length) break;
    }
    return bilan;
  };

  /* ---------- Le lien du QR code (affiché par MONIA sur le PC) ---------- */
  const b64 = (t) => (typeof btoa === 'function' ? btoa(unescape(encodeURIComponent(t))) : Buffer.from(t, 'utf8').toString('base64')).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const deB64 = (t) => { const s = t.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((t.length + 3) % 4); return typeof atob === 'function' ? decodeURIComponent(escape(atob(s))) : Buffer.from(s, 'base64').toString('utf8'); };
  P.lien = function (adresse, relais, cleCanal, canal) {
    let a = String(adresse || '').trim();
    if (!/^https:\/\/[a-z0-9.-]+\.[a-z]{2,}(\/[A-Za-z0-9._~\/-]*)?$/i.test(a)) return { ok: false, erreur: 'Adresse de Kitchen invalide (elle commence par https:// et finit par /cuisine/).' };
    a = a.replace(/index\.html$/i, ''); if (!a.endsWith('/')) a += '/';
    if (!P.RE_RELAIS.test(String(relais || '').trim())) return { ok: false, erreur: 'Adresse du relais invalide : copie l’« URL de l’application Web » (elle finit par /exec).' };
    if (!P.RE_CLE.test(cleCanal) || !P.RE_CANAL.test(canal)) return { ok: false, erreur: 'Clé du canal invalide.' };
    return { ok: true, adresse: a, lien: a + '#relier-partage=' + b64(JSON.stringify({ v: 1, u: String(relais).trim(), c: cleCanal, k: canal })) };
  };
  P.lireLien = function (h) {
    const m = /^#relier-partage=([A-Za-z0-9_-]{20,3000})$/.exec(h || '');
    if (!m) return null;
    try {
      const o = JSON.parse(deB64(m[1]));
      if (!o || o.v !== 1 || !P.RE_RELAIS.test(o.u) || !P.RE_CLE.test(o.c) || !P.RE_CANAL.test(o.k)) return null;
      return { u: o.u, c: o.c, canal: o.k };
    } catch (e) { return null; }
  };

  /* La clé d'un canal, calculée comme le relais : HMAC-SHA256(« monia-partage:<canal> », clé secrète), en hexadécimal. */
  P.cleCanal = async function (cle, canal) {
    const sub = (G.crypto && G.crypto.subtle) || null;
    if (!sub) throw new Error('Calcul impossible ici (il faut MONIA ouverte par le lanceur).');
    const enc = new TextEncoder();
    const k = await sub.importKey('raw', enc.encode(String(cle)), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = new Uint8Array(await sub.sign('HMAC', k, enc.encode('monia-partage:' + canal)));
    return Array.from(sig, (b) => b.toString(16).padStart(2, '0')).join('');
  };

  /* Un identifiant pour cet appareil (jamais rien de personnel). */
  P.nouvelAppareil = function () {
    const a = G.crypto && G.crypto.getRandomValues ? Array.from(G.crypto.getRandomValues(new Uint8Array(6)), (x) => x.toString(16).padStart(2, '0')).join('') : Math.random().toString(16).slice(2, 14);
    return 'app-' + a;
  };

  P.MESSAGES = {
    cle: 'clé refusée : relie à nouveau cet appareil (QR code sur le PC)',
    canal: 'canal inconnu',
    dossier: 'le relais ne trouve plus Mon Drive › MONIA : relance « installer » dans le script',
    occupe: 'relais occupé, nouvel essai dans un instant',
    taille: 'envoi trop gros',
    element: 'un élément est trop gros pour être partagé (plus d’1 Mo)',
    plein: 'le partage est plein (25 Mo) : allège les photos ou les livres',
    format: 'envoi refusé par le relais',
    appareil: 'appareil non reconnu par le relais',
    action: 'relais trop ancien : recolle le relais 1.5 (bouton « Copier le code du relais » sur le PC)',
    pont: 'MONIA sur le PC ne répond pas'
  };

  G.PartageMONIA = P;
  if (typeof module !== 'undefined' && module.exports) module.exports = P;
})(typeof globalThis !== 'undefined' ? globalThis : this);
