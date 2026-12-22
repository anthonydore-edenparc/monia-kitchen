'use strict'
/* MONIA V0.21 — Kitchen by… : ajouts de Claude à la Cuisine (points orange du propriétaire du 17/12/2026, travaillés avec ChatGPT).
   - Identité : « Kitchen by » + prénom du profil en écriture manuscrite, signature « By Monia and Eden Parc »,
     thèmes Rose Framboise / Bleu Nuit & Or (Classique = l'ancien vert), choisis par profil.
   - Évaluation des recettes : 11 critères facultatifs, avis par profil, commentaire, à améliorer, coût et temps réels.
   - Centre des évaluations : filtres combinés, tri, préférées de chacun, statistiques simples.
   - Recherche 🔍 : nom, ingrédients (avec / sans), temps, budget, coups de cœur, tolérance aux fautes, phrases naturelles.
   - Photo du plat (réduite, gardée sur l'appareil).
   Chargé AVANT app.js : ce fichier ne fait que définir des fonctions ; elles utilisent celles d'app.js au moment de l'appel.
   Aucun moteur d'IA, aucune connexion : tout est calculé sur l'appareil. */

const CRITERES=[
 ['gout','😋','Goût',['Mauvais','Bof','Bon','Très bon','Excellent']],
 ['facilite','👩‍🍳','Facilité',['Très facile','Facile','Complexe']],
 ['prix','💰','Prix',['Économique','Raisonnable','Cher']],
 ['temps','⏱️','Temps de préparation',['Rapide','Moyen','Long']],
 ['famille','👨‍👩‍👧‍👦','Avis familial',['Mitigé','Apprécié','Adoré']],
 ['refaire','🔁','Envie de refaire',['Jamais','Parfois','Régulièrement']],
 ['fiabilite','⚖️','Reproductibilité',['Difficile','Variable','Fiable']],
 ['vaisselle','🧽','Vaisselle',['Peu','Moyenne','Beaucoup']],
 ['satiete','🥗','Satiété',['Insuffisante','Satisfaisante','Excellente']],
 ['conservation','❄️','Conservation',['Réfrigération','Congélation','Réchauffage'],true]
]
const THEMES=[['rose','🌸 Rose Framboise','Ivoire, rose poudré, framboise et champagne'],['nuit','🌙 Bleu Nuit & Or','Bleu nuit, anthracite et touches dorées'],['classique','🌿 Classique','Le vert d’origine de la Cuisine']]
let filtresEval=new Set(),triEval='meilleures',personneEval=''

const bouton=(html,f,p,c='',attrs='')=>`<button data-point="cuisine.${p}" data-act="${actions.push(f)-1}" class="${c}" ${attrs}>${html}</button>`
const sansAccent=t=>String(t||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/œ/g,'oe')
const aujourdhui=()=>new Date().toLocaleDateString('sv-SE')
const ilYaJours=d=>d?Math.round((Date.parse(aujourdhui()+'T12:00')-Date.parse(d+'T12:00'))/864e5):null
const dateCourte=d=>d?new Date(d+'T12:00').toLocaleDateString('fr',{day:'numeric',month:'short'}):''
const EMOJIS=[['tortilla espagnole|omelette|oeuf','🍳'],['pate|penne|spaghetti|lasagne|tagliatelle','🍝'],['curry|pois chiche|dahl','🥘'],['pizza','🍕'],['wrap|tortilla|burrito|taco','🌯'],['riz|risotto','🍚'],['salade|quinoa','🥗'],['veloute|soupe|potage','🥣'],['quiche|tarte','🥧'],['gateau|cake|brownie|muffin','🍰'],['crepe|pancake|gaufre','🥞'],['poulet|dinde','🍗'],['poisson|saumon|cabillaud|thon','🐟'],['pomme de terre|patate|gratin|frite','🥔'],['burger|hamburger','🍔'],['sandwich|croque','🥪'],['boeuf|steak|viande','🥩']]
const emoji=r=>{const n=sansAccent(r.nom);return (EMOJIS.find(([m])=>new RegExp(m).test(n))||[0,'🍽️'])[1]}

/* ---------- Identité : Kitchen by <prénom>, thème du profil ---------- */
function prenomCuisine(){const n=find('profils',profil())?.nom||'';return !n||n==='Maison'?'Monia':n}
function themeProfil(){const t=find('profils',profil())?.theme;return ['rose','nuit','classique'].includes(t)?t:'rose'}
function marque(){
 const n=prenomCuisine()
 $('marque').innerHTML='Kitchen<span class=par>by</span><span class=signature>'+esc(n)+'</span>'
 document.title='Kitchen by '+n+' · MONIA'
 document.documentElement.dataset.theme=themeProfil()
}
function carteIdentite(){
 const p=find('profils',profil())
 return card('Mon univers','espace.theme','<p>Chaque profil choisit son ambiance. Le prénom du profil signe l’application : « Kitchen by '+esc(prenomCuisine())+' ».</p><div class=theme-choix>'+
  THEMES.map(([id,nom,txt])=>bouton(esc(nom)+'<small>'+esc(txt)+'</small>',()=>change(()=>put('profils',{...p,theme:id},p.id)),'espace.theme',id+(themeProfil()===id?' choisi':''))).join('')+'</div>'+
  field('Prénom de ce profil','renom',p?.nom||'')+btn('Renommer',()=>{const v=val('renom');if(v&&p)change(()=>put('profils',{...p,nom:v.slice(0,40)},p.id))},'espace.renommer'))
}

/* ---------- Évaluations : la dernière de chaque profil compte pour la synthèse ---------- */
function evaluationsDe(r){return rows('evaluations').filter(e=>e.recette===r.id).sort((a,b)=>a.date.localeCompare(b.date)||a.majLe.localeCompare(b.majLe))}
function dernieresParProfil(r){const m=new Map();for(const e of evaluationsDe(r))m.set(e.profil,e);return [...m.values()]}
function synthese(r){
 const l=dernieresParProfil(r),moy=k=>{const v=l.map(e=>e.c[k]).filter(Number.isInteger);return v.length?v.reduce((a,b)=>a+b,0)/v.length:null}
 const faits=rows('historique').filter(h=>h.recette===r.id).map(h=>h.date),avis=evaluationsDe(r).map(e=>e.date)
 const derniere=[...faits,...avis].sort().pop()||''
 const couts=evaluationsDe(r).filter(e=>e.cout!=null)
 const insp=rows('inspirations').filter(i=>i.recette===r.id) // MONIA V0.22 : gestes du mode Inspiration
 const res={nbAvis:evaluationsDe(r).length,coeur:l.some(e=>e.c.coeur===true)||insp.some(i=>i.coeur),essayer:insp.some(i=>i.essayer),familleInsp:insp.some(i=>i.famille),fois:faits.length,derniere,cout:couts.length?couts[couts.length-1].cout:null,conservation:[...new Set(l.flatMap(e=>Array.isArray(e.c.conservation)?e.c.conservation:[]))],ameliorer:l.map(e=>e.ameliorer).filter(Boolean)}
 for(const [k] of CRITERES)if(k!=='conservation')res[k]=moy(k)
 return res
}
// Pour les menus proposés : une note sur 10 tirée du goût (null si personne n'a évalué).
function noteFamille(r){const g=synthese(r).gout;return g==null?null:g*2.5}
const libelle=(k,v)=>{const c=CRITERES.find(x=>x[0]===k);return c&&v!=null?c[3][Math.round(v)]:''}
function ligneSynthese(r){
 const y=synthese(r),bits=[]
 if(y.coeur)bits.push('❤️')
 if(y.gout!=null)bits.push('😋 '+libelle('gout',y.gout))
 if(y.prix!=null)bits.push('💰 '+libelle('prix',y.prix))
 bits.push('⏱️ '+r.minutes+' min')
 if(Number.isInteger(r.facilite))bits.push('👌 facilité '+r.facilite+'/10')   // MONIA V0.35
 if(Number.isInteger(r.rapidite))bits.push('⚡ rapidité '+r.rapidite+'/10')
 if(y.famille!=null)bits.push('👨‍👩‍👧‍👦 '+libelle('famille',y.famille))
 if(y.fois)bits.push('🔁 '+y.fois+' fois')
 if(y.derniere)bits.push('dernière : '+dateCourte(y.derniere))
 if(!y.nbAvis&&!y.fois)bits.push('jamais testée')
 return '<div class=synthese>'+bits.map(b=>'<span>'+esc(b)+'</span>').join('')+'</div>'
}
// MONIA V0.38 (point orange du 22/12 : « les photos de ma recette ne s'affichent pas ») : sans photo du plat, la photo d'origine
// (celle prise avec le téléphone) sert d'image ; import.js la charge (sur l'appareil, sinon depuis le Drive).
function visuel(r,classe='photo-plat'){if(r.photo)return '<img class="'+classe+'" alt="" src="'+r.photo+'">';const p=r.origine&&r.origine.type!=='ticket'&&(r.origine.pages||[])[0];return p&&/^[\w.-]{1,120}$/.test(p.nom||'')?'<div class="vignette-plat avec-original" data-photo-originale="'+p.nom+'" data-classe="'+classe+'" aria-hidden=true>'+emoji(r)+'</div>':'<div class=vignette-plat aria-hidden=true>'+emoji(r)+'</div>'}

function evaluer(r){
 const mien=evaluationsDe(r).filter(e=>e.profil===profil()),dejaAujourdhui=mien.find(e=>e.date===aujourdhui()),base=dejaAujourdhui||mien[mien.length-1]
 const brouillon={c:structuredClone(base?.c||{})}
 const puces=([k,ic,nom,choix,multi])=>'<div class=critere><b>'+ic+' '+esc(nom)+'</b><div class=puces>'+choix.map((t,i)=>{
  const on=multi?(brouillon.c[k]||[]).includes(i):brouillon.c[k]===i
  return '<button type=button class="puce'+(on?' choisi':'')+'" data-crit="'+k+'" data-v="'+i+'" aria-pressed="'+on+'">'+esc(t)+'</button>'}).join('')+'</div></div>'
 show(r.nom,'evaluations.fiche','<small>'+(base?(dejaAujourdhui?'Ton avis d’aujourd’hui, à modifier.':'Repris de ton dernier avis ('+dateCourte(base.date)+') : touche pour changer.'):'Tous les critères sont facultatifs : touche ce qui compte pour toi.')+'</small>'+
  CRITERES.map(puces).join('')+
  '<div class=critere><b>❤️ Coup de cœur</b><div class=puces><button type=button class="puce'+(brouillon.c.coeur?' choisi':'')+'" data-crit=coeur data-v=1 aria-pressed="'+!!brouillon.c.coeur+'">Oui, coup de cœur</button></div></div>'+
  area('Commentaire (tu peux dicter avec le micro du clavier)','ev_texte',base&&dejaAujourdhui?base.texte:'')+
  area('À améliorer la prochaine fois','ev_ameliorer',base&&dejaAujourdhui?base.ameliorer:'')+
  '<div class=row>'+field('Coût réel du plat (€, facultatif)','ev_cout',dejaAujourdhui?.cout??'','number','min=0 step=0.01')+field('Temps réel (min, facultatif)','ev_min',dejaAujourdhui?.minutes??'','number','min=0 step=1')+'</div>'+
  '<small>Coût et temps réels : ce que tu as constaté, pas une estimation.</small>'+
  btn('Enregistrer mon avis',()=>{
   const n=id=>{const v=$(id).value.trim();return v===''?null:Math.max(0,+v)}
   const ev={recette:r.id,profil:profil(),date:aujourdhui(),c:brouillon.c,texte:val('ev_texte'),ameliorer:val('ev_ameliorer'),cout:n('ev_cout'),minutes:n('ev_min')}
   verifier('evaluations',{...ev,id:'ev_test',creeLe:now(),majLe:now()})
   change(()=>put('evaluations',ev,dejaAujourdhui?.id))
  },'evaluations.garder','primary'))
 $('modal').onclick=e=>{
  const b=e.target.closest('button[data-crit]');if(!b)return
  const k=b.dataset.crit,i=+b.dataset.v,multi=CRITERES.find(x=>x[0]===k)?.[4]
  if(k==='coeur'){brouillon.c.coeur=!brouillon.c.coeur;if(!brouillon.c.coeur)delete brouillon.c.coeur}
  else if(multi){const l=new Set(brouillon.c[k]||[]);l.has(i)?l.delete(i):l.add(i);if(l.size)brouillon.c[k]=[...l].sort();else delete brouillon.c[k]}
  else if(brouillon.c[k]===i)delete brouillon.c[k];else brouillon.c[k]=i
  b.parentElement.querySelectorAll('button[data-crit]').forEach(x=>{const v=+x.dataset.v,on=k==='coeur'?!!brouillon.c.coeur:multi?(brouillon.c[k]||[]).includes(v):brouillon.c[k]===v;x.classList.toggle('choisi',on);x.setAttribute('aria-pressed',on)})
 }
}

function photoPlat(r){
 let photo=r.photo
 show(r.nom,'recettes.photo','<img id="apercu" alt="Photo du plat" '+(photo?'src="'+photo+'"':'hidden')+'><label>Prendre une photo<input type=file accept="image/*" capture="environment" id="camera"></label><label>Choisir une image<input type=file accept="image/*" id="galerie"></label><small>Seule une photo réduite est gardée sur cet appareil.</small>'+
  btn('Garder la photo',()=>{if(!photo)throw Error('Choisis d’abord une photo.');change(()=>put('recettes',{...r,photo},r.id))},'recettes.photogarder','primary')+(r.photo?btn('Retirer la photo',()=>{const {photo:_,...reste}=r;change(()=>put('recettes',reste,r.id))},'recettes.photoretirer'):''))
 for(const id of ['camera','galerie'])$(id).onchange=async()=>{const f=$(id).files[0];if(!f)return;try{photo=await miniature(f);if(photo.length>150000)throw Error();$('apercu').src=photo;$('apercu').hidden=false}catch{alert('Photo illisible ou trop lourde. Essaie une autre image.')}}
}

/* ---------- Centre des évaluations ---------- */
const FILTRES=[
 ['excellentes','😋 Excellentes',(r,y)=>y.gout!=null&&y.gout>=3],
 ['economiques','💰 Économiques',(r,y)=>y.prix!=null&&y.prix<=0.5],
 ['rapides','⏱️ Rapides',(r,y)=>y.temps!=null?y.temps<=0.5:r.minutes<=25],
 ['faciles','👩‍🍳 Faciles',(r,y)=>y.facilite!=null&&y.facilite<=1],
 ['vaisselle','🧽 Peu de vaisselle',(r,y)=>y.vaisselle!=null&&y.vaisselle<=0.5],
 ['coeur','❤️ Coups de cœur',(r,y)=>y.coeur],
 ['adorees','👨‍👩‍👧‍👦 Adorées',(r,y)=>y.famille!=null&&y.famille>=1.5||y.familleInsp],
 ['essayer','🔖 À essayer',(r,y)=>y.essayer], // MONIA V0.22 : marquées dans l'Inspiration
 ['anticipees','❄️ À préparer d’avance',(r,y)=>y.conservation.some(i=>i<=1)],
 ['oubliees','🕰️ Aimées mais oubliées',(r,y)=>(y.gout>=3||y.famille>=1.5||y.coeur)&&y.derniere&&ilYaJours(y.derniere)>=60],
 ['ameliorer','🛠️ À améliorer',(r,y)=>y.ameliorer.length>0||(y.gout!=null&&y.gout<=1)],
 ['jamais','✨ Jamais testées',(r,y)=>!y.nbAvis&&!y.fois]
]
const TRIS=[['meilleures','Les meilleures'],['economiques','Les plus économiques'],['rapides','Les plus rapides'],['frequentes','Les plus faites'],['anciennes','Pas faites depuis longtemps']]
function trierEval(l){
 const v=(y,k,d)=>y[k]==null?d:y[k]
 const f={meilleures:(a,b)=>v(b.y,'gout',-1)-v(a.y,'gout',-1)||(b.y.coeur-a.y.coeur),economiques:(a,b)=>v(a.y,'prix',9)-v(b.y,'prix',9)||(a.y.cout??1e9)-(b.y.cout??1e9),rapides:(a,b)=>a.r.minutes-b.r.minutes,frequentes:(a,b)=>b.y.fois-a.y.fois,anciennes:(a,b)=>(a.y.derniere||'0').localeCompare(b.y.derniere||'0')}[triEval]
 return l.sort((a,b)=>f(a,b)||a.r.nom.localeCompare(b.r.nom,'fr'))
}
function preferees(pid){return r=>{const e=dernieresParProfil(r).find(x=>x.profil===pid);return !!e&&(e.c.gout>=3||e.c.coeur===true)}}
function evaluations(){
 const toutes=rows('recettes').map(r=>({r,y:synthese(r)}))
 let l=toutes.filter(({r,y})=>[...filtresEval].every(k=>FILTRES.find(f=>f[0]===k)[2](r,y)))
 if(personneEval)l=l.filter(({r})=>preferees(personneEval)(r))
 l=trierEval(l)
 const evaluees=toutes.filter(x=>x.y.nbAvis),dernieres=rows('recettes').flatMap(dernieresParProfil)
 const parGout=[0,1,2,3,4].map(i=>dernieres.filter(e=>e.c.gout===i).length),max=Math.max(1,...parGout)
 const top=evaluees.filter(x=>x.y.gout!=null).sort((a,b)=>b.y.gout-a.y.gout||b.y.fois-a.y.fois).slice(0,3)
 return '<section class=hero>'+title('Centre des évaluations','evaluations.centre')+'<p>Toutes tes recettes et leurs avis : combine les filtres pour trouver le bon plat.</p>'+
  '<div class=stats><div class=stat><b>'+evaluees.length+'/'+toutes.length+'</b>recettes évaluées</div><div class=stat><b>'+rows('evaluations').length+'</b>avis donnés</div><div class=stat><b>'+toutes.filter(x=>x.y.coeur).length+'</b>coups de cœur</div><div class=stat><b>'+toutes.filter(x=>!x.y.nbAvis&&!x.y.fois).length+'</b>jamais testées</div></div></section>'+
  card('Filtres','evaluations.filtres','<div class=filtres>'+FILTRES.map(([k,t])=>bouton(esc(t),()=>{filtresEval.has(k)?filtresEval.delete(k):filtresEval.add(k);render()},'evaluations.filtre','puce'+(filtresEval.has(k)?' choisi':''),'aria-pressed="'+filtresEval.has(k)+'"')).join('')+'</div>'+
   '<div class=row><label>Préférées de<select id=ev_personne><option value="">Toute la famille</option>'+rows('profils').map(p=>'<option value="'+p.id+'"'+(personneEval===p.id?' selected':'')+'>'+esc(p.nom)+'</option>').join('')+'</select></label>'+
   '<label>Trier<select id=ev_tri>'+TRIS.map(([k,t])=>'<option value="'+k+'"'+(triEval===k?' selected':'')+'>'+t+'</option>').join('')+'</select></label></div>'+
   (filtresEval.size||personneEval?btn('Tout effacer',()=>{filtresEval.clear();personneEval='';render()},'evaluations.effacer'):''))+
  '<h3>'+l.length+' recette'+(l.length>1?'s':'')+'</h3><div class=grid>'+l.map(({r})=>card(r.nom,'evaluations.resultat',visuel(r)+ligneSynthese(r)+btn('Voir la recette',()=>detail(r),'evaluations.voir')+' '+btn('⭐ Évaluer',()=>evaluer(r),'evaluations.evaluer'))).join('')+'</div>'+
  card('Les goûts de la famille','evaluations.stats',(dernieres.length?'<p>Dernier avis de chacun, sur le goût :</p>'+CRITERES[0][3].map((t,i)=>'<div class=barre><span>'+t+'</span><meter min=0 max="'+max+'" value="'+parGout[i]+'"></meter><b>'+parGout[i]+'</b></div>').join('')+
   (top.length?'<p>Le podium : '+top.map((x,i)=>['🥇','🥈','🥉'][i]+' '+esc(x.r.nom)).join(' · ')+'</p>':''):'<p>Pas encore d’avis : ouvre une recette et touche « ⭐ Évaluer ».</p>'))
}
function lierEvaluations(){
 const p=$('ev_personne'),t=$('ev_tri')
 if(p)p.onchange=()=>{personneEval=p.value;render()}
 if(t)t.onchange=()=>{triEval=t.value;render()}
}

/* ---------- Recherche : mots, ingrédients, temps, budget, phrases naturelles ---------- */
const VIDES=new Set('a au aux avec ce ces cette chez cuisiner cuisine dans de des du en est et faire fait il ils je j la le les leur lui ma me mes moi mon ne on ou par pas peux puis puisje plat plats pour qu que quel quelle qui recette recettes repas retrouve retrouver sa se ses son sur ta te tes toi ton trouve trouver tu un une vos votre veux voudrais avaient avait ai as a-t-il moi-meme personne personnes quatre deux trois cinq six'.split(' '))
const nombresMots={un:1,une:1,deux:2,trois:3,quatre:4,cinq:5,six:6,sept:7,huit:8}
function distance(a,b){if(Math.abs(a.length-b.length)>1)return 9;const d=Array.from({length:a.length+1},(_,i)=>[i]);for(let j=1;j<=b.length;j++)d[0][j]=j;for(let i=1;i<=a.length;i++)for(let j=1;j<=b.length;j++)d[i][j]=Math.min(d[i-1][j]+1,d[i][j-1]+1,d[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return d[a.length][b.length]}
const racineMot=w=>w.length>4?w.replace(/(es|s|x)$/,''):w
function correspond(mot,texte){
 const t=sansAccent(texte),m=racineMot(mot)
 if(t.includes(m))return true
 return m.length>=4&&t.split(/[^a-z0-9]+/).some(x=>x.length>=3&&distance(racineMot(x),m)<=1)
}
function analyser(q){
 let t=sansAccent(q).replace(/[’']/g,' ')
 const crit={mots:[],sans:[],maxMin:null,budget:null,coeur:false,famille:false,jamais:false,depuis:null}
 t=t.replace(/(?:sans|pas de|-)\s*([a-z]{3,})/g,(_,m)=>{crit.sans.push(m);return ' '})
 t=t.replace(/(?:moins de|max(?:imum)?|en)?\s*(\d+)\s*(?:min|minutes?)\b/g,(_,n)=>{crit.maxMin=+n;return ' '})
 t=t.replace(/(?:moins de|max(?:imum)?|pour)?\s*(\d+(?:[.,]\d+)?)\s*(?:€|e\b|euros?)/g,(_,n)=>{crit.budget=+n.replace(',','.');return ' '})
 if(/\brapides?\b/.test(t)){crit.maxMin=crit.maxMin||25;t=t.replace(/\brapides?\b/g,' ')}
 if(/coup de coeur|favori|prefere|❤/.test(t)){crit.coeur=true;t=t.replace(/coup de coeur|favoris?|preferee?s?/g,' ')}
 if(/adore|enfants|famille/.test(t)){crit.famille=true;t=t.replace(/adoree?s?|enfants|famille/g,' ')}
 if(/jamais (fait|teste)|nouvelle/.test(t)){crit.jamais=true;t=t.replace(/jamais (faite?s?|testee?s?)|nouvelles?/g,' ')}
 if(/mois dernier/.test(t)){crit.depuis=['mois',1];t=t.replace(/mois dernier/g,' ')}
 if(/semaine derniere/.test(t)){crit.depuis=['semaine',1];t=t.replace(/semaine derniere/g,' ')}
 crit.mots=t.split(/[^a-z0-9]+/).filter(w=>w.length>=3&&!VIDES.has(w)&&!nombresMots[w])
 return crit
}
function chercher(q){
 const c=analyser(q),out=[]
 for(const r of rows('recettes')){
  const y=synthese(r),ingr=r.ingredients.map(i=>i.nom).join(' ')
  if(c.sans.some(m=>correspond(m,ingr)||correspond(m,r.nom)))continue
  if(c.maxMin&&r.minutes>c.maxMin)continue
  if(c.budget!=null&&(y.cout==null||y.cout>c.budget))continue
  if(c.coeur&&!y.coeur)continue
  if(c.famille&&!(y.famille>=1.5||y.coeur))continue
  if(c.jamais&&(y.nbAvis||y.fois))continue
  if(c.depuis){const d=ilYaJours(y.derniere);if(d==null||d>(c.depuis[0]==='mois'?62:14)||d<(c.depuis[0]==='mois'?20:5))continue}
  let score=0,ok=true
  for(const m of c.mots){if(correspond(m,r.nom))score+=3;else if(correspond(m,ingr)||correspond(m,r.etapes))score+=1;else{ok=false;break}}
  if(!ok)continue
  out.push({r,score:score+(y.gout||0)*.3+(y.coeur?.5:0)})
 }
 return out.sort((a,b)=>b.score-a.score||a.r.nom.localeCompare(b.r.nom,'fr')).slice(0,30)
}
function resultatsHtml(q){
 if(!q.trim())return '<small>Exemples : « courgettes jambon », « sans gluten 20 min », « moins de 10 € », « coup de cœur », « ce que les enfants ont adoré ».</small>'
 const l=chercher(q),c=analyser(q),compris=[c.mots.length?'mots : '+c.mots.join(', '):'',c.sans.length?'sans : '+c.sans.join(', '):'',c.maxMin?'≤ '+c.maxMin+' min':'',c.budget!=null?'≤ '+c.budget+' € (coût réel connu)':'',c.coeur?'coups de cœur':'',c.famille?'appréciées de la famille':'',c.jamais?'jamais testées':'',c.depuis?(c.depuis[0]==='mois'?'faites le mois dernier':'faites la semaine dernière'):''].filter(Boolean)
 return '<small>J’ai compris : '+esc(compris.join(' · ')||'—')+'</small><div class=resultats>'+(l.length?l.map(({r})=>bouton((r.photo?'<img alt="" src="'+r.photo+'">':'<span class=mini aria-hidden=true>'+emoji(r)+'</span>')+'<span><b>'+esc(r.nom)+'</b>'+ligneSynthese(r)+'</span>',()=>detail(r),'recherche.resultat','resultat')).join(''):'<p>Aucune recette ne correspond. Essaie moins de mots, ou une autre orthographe.</p>')+'</div>'
}
function rechercher(){
 show('Rechercher une recette','recherche.fenetre','<label>Que veux-tu cuisiner ?<input id=q type=search autocomplete=off placeholder="Ex. : courgettes et jambon, moins de 30 min"></label><small>Astuce : le micro de ton clavier permet de dicter.</small><div id=resq>'+resultatsHtml('')+'</div>')
 const q=$('q');q.focus()
 // MONIA V0.35 : « 🌐 Chercher sur Internet » sous les résultats (téléphone, relais 1.8).
 const web=()=>globalThis.RechercheWebKitchen&&!pont()&&q.value.trim().length>2?'<p>'+btn('🌐 Chercher « '+esc(q.value.trim().slice(0,60))+' » sur Internet',()=>RechercheWebKitchen.ouvrir(q.value.trim()),'recherche.web','fluo wide')+'</p>':''
 q.oninput=()=>{$('resq').innerHTML=resultatsHtml(q.value)+web()}
}

/* MONIA V0.35 — Courses proposées (points orange du 21/12 : « une liste de courses en fonction des statistiques :
   ce que nous sommes susceptibles d'acheter à ce moment précis », et l'idée de l'IA du PC : « les recettes notées 7 à 10 »).
   1) D'après les tickets : chaque produit acheté au moins 2 jours différents a un rythme (tous les N jours) ;
      il est proposé quand le dernier achat date d'au moins 80 % de ce rythme. Rien ne part : tout est calculé ici.
   2) Les recettes bien notées (7/10 ou plus, par toi ou par la famille) : leurs ingrédients qui manquent au stock. */
function habitudesAchat(){
 const noms=new Map(rows('libelles').map(x=>[x.libelle,x])),jours=new Map(),aujourdhui=new Date(iso(new Date())+'T12:00:00')
 for(const t of rows('tickets'))for(const a of t.articles||[]){
  const m=noms.get(a.l);if(m&&m.ignore)continue
  const nom=(m?m.nom:a.l).trim();if(!nom||/^(remise|total|carte|tva|sous-?total)/i.test(nom))continue
  const k=nom.toLowerCase(),e=jours.get(k)||{nom,dates:new Set(),q:[]}
  e.dates.add(t.date.slice(0,10))
  if(m&&m.quantite&&m.unite)e.q.push([m.quantite,m.unite]);else if(a.q&&a.u==='kg')e.q.push([Math.round(a.q*1000),'g']);else if(a.q&&a.u==='pc')e.q.push([a.q,'pc']);else e.q.push([1,'pc'])
  jours.set(k,e)
 }
 const l=[]
 for(const e of jours.values()){
  const d=[...e.dates].sort();if(d.length<2)continue
  const premier=new Date(d[0]+'T12:00:00'),dernier=new Date(d[d.length-1]+'T12:00:00')
  const rythme=Math.max(1,Math.round((dernier-premier)/86400000/(d.length-1))),depuis=Math.round((aujourdhui-dernier)/86400000)
  if(rythme>60)continue
  const [q,unite]=e.q.sort((a,b)=>a[0]-b[0])[Math.floor(e.q.length/2)]
  l.push({nom:e.nom,q,unite,rythme,depuis,fois:d.length,ratio:depuis/rythme})
 }
 return l.filter(x=>x.ratio>=0.8).sort((a,b)=>b.ratio-a.ratio).slice(0,30)
}
function recettesAimees(){
 return rows('recettes').filter(r=>!r.statut&&r.ingredients.length).map(r=>{
  const n=note(r),moy=n&&Array.isArray(n.scores)?n.scores.reduce((a,b)=>a+b,0)/n.scores.length:null,fam=noteFamille(r)
  const meilleure=Math.max(moy??-1,fam??-1)
  const manque=quantites(r,cfg().parts).map(i=>{const a=rows('placards').find(x=>cle(x)===cle(i));return {...i,q:Math.max(0,i.q-(a?.q||0))}}).filter(i=>i.q>0)
  return {r,note:meilleure,manque}
 }).filter(x=>x.note>=7&&x.manque.length).sort((a,b)=>b.note-a.note).slice(0,12)
}
function coursesProposees(){
 const deja=new Set(rows('courses').map(cle)),h=habitudesAchat(),a=recettesAimees(),nbTickets=rows('tickets').length
 const ligne=(i,k,coche,txt)=>'<label class="prop-courses"><input type=checkbox data-prop="'+k+'"'+(coche?' checked':'')+'> <span><b>'+esc(i.nom)+'</b> · '+i.q+' '+i.unite+'<small>'+esc(txt)+'</small></span></label>'
 show('🧠 Courses proposées','courses.proposees',
  '<h3>D’après vos tickets de caisse</h3>'+(nbTickets<2?'<p><small>Il faut au moins deux tickets (onglet Tickets) pour connaître vos habitudes.</small></p>':
   h.length?'<p><small>Ce que vous achetez régulièrement et qui revient bientôt. Calculé sur ce téléphone, rien ne part.</small></p>'+h.map((i,j)=>ligne(i,'h'+j,i.ratio>=1&&!deja.has(cle(i)),'tous les '+i.rythme+' j · dernier achat il y a '+i.depuis+' j'+(deja.has(cle(i))?' · déjà dans la liste':''))).join(''):'<p><small>Rien ne revient pour l’instant.</small></p>')+
  '<h3>Les recettes que vous aimez (7/10 ou plus)</h3>'+(a.length?a.map((x,j)=>'<label class="prop-courses"><input type=checkbox data-prop="r'+j+'"> <span><b>'+esc(x.r.nom)+'</b> · '+Math.round(x.note*10)/10+'/10<small>Il manque '+x.manque.length+' ingrédient'+(x.manque.length>1?'s':'')+' : '+esc(x.manque.map(i=>i.nom).slice(0,5).join(', '))+(x.manque.length>5?'…':'')+'</small></span></label>').join(''):'<p><small>Aucune recette notée 7/10 ou plus ne manque d’ingrédients (« Fréquence au menu » ou « ⭐ Évaluer » pour les noter).</small></p>')+
  '<div class=row>'+btn('🛒 Ajouter à la liste',()=>{
   const coches=[...document.querySelectorAll('#modal input[data-prop]:checked')].map(e=>e.dataset.prop)
   if(!coches.length)throw Error('Coche au moins une ligne.')
   change(()=>{for(const c of coches){if(c[0]==='h'){const i=h[+c.slice(1)];if(!deja.has(cle(i)))addBuy({nom:i.nom,q:i.q,unite:i.unite})}else for(const i of a[+c.slice(1)].manque)addBuy(i)}})
   $('modal').close();$('status').textContent='✓ Ajouté à la liste de courses.'
  },'courses.proposees-ajouter','primary')+'</div>')
}
