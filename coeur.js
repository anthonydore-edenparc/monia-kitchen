'use strict'
const collections=['recettes','menus','placards','courses','notes','documents','retours','idees','historique','profils','votes','reglages','habitudes','evaluations','inspirations','imports','tickets','libelles'] // MONIA V0.21 : evaluations ; V0.22 : inspirations (gestes du mode Inspiration) ; V0.28 : imports (réglages de l'ajout de recettes) ; V0.29 : tickets (tickets de caisse), libelles (noms des produits des tickets)
const vide=()=>Object.fromEntries(collections.map(k=>[k,[]]))
const actifs=(s,k)=>s[k].filter(x=>!x.supprime)
const normal=x=>x.toLowerCase().trim().replace(/\s+/g,' ').replace(/oeuf/g,'œuf')
const cle=i=>normal(i.nom)+' · '+i.unite
const valideDate=t=>typeof t==='string'&&Number.isFinite(Date.parse(t))&&new Date(t).toISOString()===t
const nb=n=>Number.isFinite(n)&&n>=0&&n<=1e7
const ident=x=>typeof x==='string'&&/^[a-z]+_[a-z0-9]+$/.test(x)
const texte=x=>typeof x==='string'
const produit=x=>texte(x.nom)&&x.nom.trim()&&nb(x.q)&&['g','ml','pc'].includes(x.unite)
// MONIA V0.28 : recettes ajoutées depuis un site, une capture ou une photo de livre.
// Un ingrédient peut garder sa ligne d'origine (« 1 c. à soupe d'huile »), être signalé douteux, ou n'avoir pas de
// quantité chiffrée (q = 0, « sel, poivre ») s'il garde sa ligne. Une fiche « à compléter » peut n'avoir aucun ingrédient.
const RE_ORIGINE_NOM=/^or_[a-z0-9]{6,40}-(p[1-9][0-9]?\.jpg|texte\.json)$/
const ingredientOk=i=>produit(i)&&(i.q>0||i.q===0&&texte(i.ligne)&&i.ligne.trim()!=='')&&(i.ligne===undefined||texte(i.ligne)&&i.ligne.length<=300)&&(i.doute===undefined||typeof i.doute==='boolean')&&(i.raison===undefined||texte(i.raison)&&i.raison.length<=200)
// MONIA V0.29 : une ligne de ticket (l = libellé, p = prix, q/u/pu = quantité au poids ou à la pièce)
const articleOk=a=>a&&texte(a.l)&&a.l.length<=80&&Number.isFinite(a.p)&&(a.q===undefined||Number.isFinite(a.q)&&a.q>0&&['kg','pc'].includes(a.u))&&(a.pu===undefined||Number.isFinite(a.pu))&&(a.doute===undefined||typeof a.doute==='boolean')
function origineOk(o){
 if(!o||typeof o!=='object'||Array.isArray(o)||JSON.stringify(o).length>20000)return false
 if(!['site','instagram','photo','capture','ticket','plat'].includes(o.type))return false
 const lien=u=>u===undefined||texte(u)&&u.length<=2000&&/^https?:\/\//i.test(u)
 if(!lien(o.url)||!lien(o.lien))return false
 if(o.pages!==undefined&&!(Array.isArray(o.pages)&&o.pages.length<=12&&o.pages.every(p=>p&&RE_ORIGINE_NOM.test(p.nom)&&Number.isInteger(p.l)&&Number.isInteger(p.h))))return false
 if(o.texte!==undefined&&!(texte(o.texte)&&RE_ORIGINE_NOM.test(o.texte)))return false
 if(o.parti!==undefined&&!(Array.isArray(o.parti)&&o.parti.length<=40&&o.parti.every(e=>e&&valideDate(e.le)&&['site','gemini','drive'].includes(e.vers)&&texte(e.quoi))))return false
 return true
}
function verifier(k,x){
 const erreur=()=>{throw Error('Élément invalide dans '+k)}
 if(!x||!ident(x.id)||!valideDate(x.creeLe)||!valideDate(x.majLe)||x.majLe<x.creeLe)erreur()
 if(x.supprime===true)return
 if(x.supprime)erreur()
 switch(k){
 case 'habitudes':if(!produit(x)||!x.q||!texte(x.info)||!texte(x.photo)||x.photo.length>150000||!/^data:image[/]jpeg;base64,[A-Za-z0-9+/=]+$/.test(x.photo))erreur();break
 case 'recettes':if(!texte(x.nom)||!texte(x.etapes)||!nb(x.minutes)||!nb(x.parts)||!x.parts||!Array.isArray(x.ingredients)||!x.ingredients.length&&x.statut!=='a-completer'||!x.ingredients.every(ingredientOk))erreur()
 if(x.statut!==undefined&&!['a-verifier','a-completer'].includes(x.statut)||x.origine!==undefined&&!origineOk(x.origine)||x.ia!==undefined&&typeof x.ia!=='boolean')erreur()
 // MONIA V0.35 : notes de facilité et de rapidité (0 à 10), facultatives
 if(x.facilite!==undefined&&!(Number.isInteger(x.facilite)&&x.facilite>=0&&x.facilite<=10)||x.rapidite!==undefined&&!(Number.isInteger(x.rapidite)&&x.rapidite>=0&&x.rapidite<=10))erreur()
 // MONIA V0.34.1 : un commentaire à côté de la photo (« un plat goûté au restaurant… »), facultatif
 if(x.commentaire!==undefined&&!(typeof x.commentaire==='string'&&x.commentaire.length<=1000))erreur()
 // MONIA V0.32 : moment(s) de la recette (petit-déjeuner, repas, goûter, dessert, apéritif), facultatif
 if(x.moments!==undefined&&!(Array.isArray(x.moments)&&x.moments.length<=5&&new Set(x.moments).size===x.moments.length&&x.moments.every(m=>['petit-dejeuner','repas','gouter','dessert','apero'].includes(m))))erreur()
 // MONIA V0.21 : photo du plat facultative (réduite, JPEG)
 if(x.photo!==undefined&&!(texte(x.photo)&&x.photo.length<=150000&&/^data:image[/]jpeg;base64,[A-Za-z0-9+/=]+$/.test(x.photo)))erreur();break
 // MONIA V0.21 : évaluation d'une recette par un profil (critères facultatifs, voir kitchen.js)
 case 'evaluations':if(!ident(x.recette)||!ident(x.profil)||!/^\d{4}-\d\d-\d\d$/.test(x.date)||!x.c||typeof x.c!=='object'||Array.isArray(x.c)||!Object.entries(x.c).every(([k,v])=>/^[a-z]{2,16}$/.test(k)&&(Number.isInteger(v)&&v>=0&&v<=4||v===true||Array.isArray(v)&&v.length<=3&&v.every(n=>Number.isInteger(n)&&n>=0&&n<=2)))||!texte(x.texte??'')||!texte(x.ameliorer??'')||x.cout!=null&&!nb(x.cout)||x.minutes!=null&&!nb(x.minutes))erreur();break
 // MONIA V0.22 : gestes du mode Inspiration, un enregistrement par profil et par recette
 case 'inspirations':if(!ident(x.recette)||!ident(x.profil)||![-1,0,1].includes(x.aime)||typeof x.coeur!=='boolean'||typeof x.essayer!=='boolean'||typeof x.famille!=='boolean'||!Number.isInteger(x.vues)||x.vues<0||x.vuLe!==''&&!valideDate(x.vuLe))erreur();break
 case 'historique':case 'menus':if(!ident(x.recette)||!/^\d{4}-\d\d-\d\d$/.test(x.date)||!['Midi','Soir'].includes(x.repas)||!nb(x.parts)||!x.parts)erreur();break
 case 'placards':case 'courses':if(!produit(x))erreur();if(k==='courses'&&(![0,1,2].includes(x.urgence)||![0,1,2].includes(x.importance)||typeof x.coche!=='boolean'))erreur();break
 case 'votes':case 'notes':if(!ident(x.recette)||!ident(x.profil))erreur()
 if(k==='notes'&&(!Array.isArray(x.scores)||x.scores.length!==3||!x.scores.every(n=>Number.isInteger(n)&&n>=0&&n<=10)||!['libre','mois','an'].includes(x.periode)||!nb(x.max)))erreur();break
 case 'tickets':if(!/^ti_[a-z0-9]{4,40}$/.test(x.id)||!texte(x.magasin)||x.magasin.length>80||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(x.date)||x.ville!==undefined&&!(texte(x.ville)&&x.ville.length<=60)||x.nb!==undefined&&!(Number.isInteger(x.nb)&&x.nb>=0)||x.somme!==undefined&&!Number.isFinite(x.somme)||x.stocks!==undefined&&!['ranges','non'].includes(x.stocks)||x.par!==undefined&&!(texte(x.par)&&x.par.length<=60)||!Number.isFinite(x.total)||!Array.isArray(x.articles)||x.articles.length>400||!x.articles.every(articleOk)||!Array.isArray(x.remises)||x.remises.length>80||!x.remises.every(r=>r&&texte(r.l)&&r.l.length<=80&&Number.isFinite(r.p))||!['ok','ecart'].includes(x.controle)||!['pdf','photo'].includes(x.source)||x.statut!==undefined&&x.statut!=='a-verifier'||x.origine!==undefined&&!origineOk(x.origine)||JSON.stringify(x).length>80000)erreur();break
 case 'libelles':if(!/^li_[a-z0-9]{2,20}$/.test(x.id)||!texte(x.libelle)||x.libelle.length>80||!texte(x.nom)||x.nom.length>80||x.unite!==undefined&&!['g','ml','pc'].includes(x.unite)||x.quantite!==undefined&&!(Number.isFinite(x.quantite)&&x.quantite>0)||x.ignore!==undefined&&typeof x.ignore!=='boolean')erreur();break
 case 'retours':if(x.format==='kitchen.point'&&(!texte(x.point)||x.point.length>90||!['garde','a-envoyer','parti','arrive'].includes(x.etat)||x.capture!==undefined&&!(x.capture&&/^or_[a-z0-9]{6,40}-p1\.jpg$/.test(x.capture.nom))||JSON.stringify(x).length>20000))erreur();break // V0.29.1 : points orange comme dans MONIA
 case 'imports':if(x.id==='im_journal'){if(!Array.isArray(x.parti)||x.parti.length>40||!x.parti.every(e=>e&&valideDate(e.le)&&['gemini','drive','site'].includes(e.vers)&&texte(e.quoi)&&e.quoi.length<=120))erreur();break}if(x.id!=='im_reglages'||typeof x.sites!=='boolean'||typeof x.gemini!=='boolean')erreur();break // V0.29 : im_journal (ce qui est parti hors fiches : noms des produits)
 case 'reglages':if(!ident(x.profil)||!Number.isInteger(x.parts)||x.parts<1||x.parts>20)erreur();break
 case 'profils':if(!texte(x.nom))erreur();break
 default:if(!texte(x.texte))erreur()
 }}
function fusion(s,d){
 if(d.format!=='monia.cuisine'||d.schemaVersion!==1||!valideDate(d.le))throw Error('Format ou version incompatible')
 const out=vide(),ids=new Set()
 for(const k of collections){
 const m=new Map()
 for(const x of [...s[k],...(d[k]??[])]){
 verifier(k,x);if(!m.has(x.id)&&ids.has(x.id))throw Error('Identifiant partagé entre collections')
 ids.add(x.id);if(!m.has(x.id)||m.get(x.id).majLe<x.majLe)m.set(x.id,structuredClone(x))}
 out[k]=[...m.values()]}
 return out
}
function quantites(r,n){return r.ingredients.map(i=>({...i,q:i.q?Math.ceil(i.q*n/r.parts-1e-8):0}))}
// MONIA V0.28.1 : sur la fiche, la quantité exacte (½ sachet reste ½) ; l'arrondi au-dessus reste pour les courses et les stocks
function quantitesFiche(r,n){return r.ingredients.map(i=>({...i,q:i.q?Math.round(i.q*n/r.parts*100)/100:0}))}
function besoins(s,jours){
 const m=new Map()
 for(const p of actifs(s,'menus').filter(p=>jours.includes(p.date))){
 const r=actifs(s,'recettes').find(x=>x.id===p.recette);if(!r)continue
 for(const i of quantites(r,p.parts)){const k=cle(i);m.set(k,{...i,q:(m.get(k)?.q||0)+i.q})}}
 for(const i of actifs(s,'placards'))if(m.has(cle(i)))m.get(cle(i)).q-=i.q
 return [...m.values()].filter(i=>i.q>0)
}
function autorise(s,id,date,profil){
 const v=actifs(s,'notes').find(x=>x.recette===id&&x.profil===profil)
 if(!v||v.periode==='libre')return true
 return [...actifs(s,'menus'),...actifs(s,'historique')].filter(x=>x.recette===id&&x.date.startsWith(date.slice(0,v.periode==='mois'?7:4))).length<v.max
}
function trier(l){return [...l].sort((a,b)=>b.urgence-a.urgence||b.importance-a.importance||a.nom.localeCompare(b.nom,'fr'))}
function exporter(s,le){return {format:'monia.cuisine',schemaVersion:1,le,...s}}
