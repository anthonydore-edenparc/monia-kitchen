'use strict'
/* Kitchen by… — mode Inspiration (MONIA V0.22, demande du 17/12/2026, point orange rt_6eadb16c…).
   Les recettes défilent en plein écran, une par écran, d'un glissement du doigt (ou des flèches au clavier),
   SANS les mécanismes addictifs des réseaux sociaux : 15 recettes au plus par série, puis une page de fin ;
   ni lecture automatique, ni compteur, ni série à entretenir.
   - Gestes, par profil : 👍 J'aime, 👎 Pas pour moi, ❤️ Coup de cœur, 🔖 À essayer, 👨‍👩‍👧‍👦 Adorée par la famille ;
     📅 Au menu (7 prochains jours), 🛒 Aux courses (seulement ce qui manque dans les stocks), 🎲 Surprends-moi.
   - ↶ Annuler le dernier geste ; 🕘 Historique des recettes vues.
   - Huit façons de défiler. « Selon nos goûts » apprend des gestes et des avis de chacun : c'est un calcul fait
     sur l'appareil, sans IA ni connexion ; une recette sur quatre reste une découverte, pour éviter la monotonie.
   Chargé AVANT kitchen.js et app.js : ce fichier ne fait que définir des fonctions.
   Les boutons de cet écran ont leurs propres écouteurs (render() d'app.js remet à zéro les actions des autres écrans). */
const INSP_SERIE=15
const INSP_MODES=[['gouts','💛','Selon nos goûts'],['hasard','🔀','Au hasard'],['jamais','✨','Jamais faites'],['rapides','⏱️','Rapides'],['economiques','💰','Économiques'],['stocks','🧺','Avec mes stocks'],['oubliees','🕰️','Oubliées'],['nouveautes','🆕','Nouveautés']]
const INSP_GESTES=[['aime','👍','J’aime'],['pas','👎','Pas pour moi'],['coeur','❤️','Coup de cœur'],['essayer','🔖','À essayer'],['famille','👨‍👩‍👧‍👦','Adorée par la famille'],['menu','📅','Au menu'],['courses','🛒','Aux courses']]
const INSP_VIDES={gouts:'Aucune recette à proposer : ajoute des recettes, ou retire quelques 👎 dans 🕘 Historique.',hasard:'Aucune recette.',jamais:'Toutes vos recettes ont déjà été faites ou évaluées. Bravo !',rapides:'Aucune recette de 25 minutes ou moins.',economiques:'Pas encore de recette économique connue : le prix vient de vos avis (⭐ Évaluer › Prix, ou coût réel).',stocks:'Aucune recette ne profite de tes stocks : ajoute ce que tu as dans l’onglet Stocks.',oubliees:'Aucune recette oubliée : tout a été fait ou évalué il y a moins de 45 jours.',nouveautes:'Aucune recette ajoutée depuis un mois.'}
let insp={mode:'gouts',fil:[],annuler:[],vues:new Set(),session:[],decouvertes:new Set(),z:null,obs:null}

/* ---------- Envies : un enregistrement par profil et par recette ---------- */
const enviesId=(r,p)=>('in_'+String((p||profil())+r.id).replace(/[^a-z0-9]/gi,'')).toLowerCase()
function envie(r,p){p=p||profil();return find('inspirations',enviesId(r,p))||{recette:r.id,profil:p,aime:0,coeur:false,essayer:false,famille:false,vues:0,vuLe:''}}
function poserEnvie(r,changement){const {id,creeLe,majLe,...reste}=envie(r);put('inspirations',{...reste,...changement,recette:r.id,profil:profil()},enviesId(r))}
const enviesDe=r=>rows('inspirations').filter(e=>e.recette===r.id)

/* ---------- Choix des recettes ---------- */
function melanger(l){l=[...l];for(let i=l.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[l[i],l[j]]=[l[j],l[i]]}return l}
function scoreGouts(r,y){
 const e=envie(r),autres=enviesDe(r).filter(x=>x.profil!==profil())
 let s=(y.gout??2)*1.5+(y.coeur?2:0)+(y.famille??0)
 s+=e.aime*3+(e.coeur?3:0)+(e.essayer?2:0)+(e.famille?1.5:0)
 s+=autres.reduce((a,x)=>a+x.aime+(x.coeur?1:0)+(x.famille?1:0),0)*.7
 s+=rows('votes').filter(v=>v.recette===r.id).length*.8
 s-=Math.min(e.vues,6)*.3
 const d=ilYaJours(y.derniere);if(d!=null&&d<7)s-=2
 return s
}
function tauxStock(r){const q=quantites(r,cfg().parts);return q.filter(i=>rows('placards').some(a=>cle(a)===cle(i)&&a.q>=i.q)).length/q.length}
function listeMode(mode){
 const toutes=rows('recettes'),Y=new Map(toutes.map(r=>[r.id,synthese(r)])),y=r=>Y.get(r.id),pas=r=>envie(r).aime===-1
 insp.decouvertes=new Set()
 let l
 if(mode==='hasard')l=melanger(toutes)
 else if(mode==='jamais')l=melanger(toutes.filter(r=>!y(r).nbAvis&&!y(r).fois))
 else if(mode==='rapides')l=toutes.filter(r=>y(r).temps!=null?y(r).temps<=.5:r.minutes<=25).sort((a,b)=>a.minutes-b.minutes)
 else if(mode==='economiques')l=toutes.filter(r=>y(r).prix!=null&&y(r).prix<=.5||y(r).cout!=null&&y(r).cout<=10).sort((a,b)=>(y(a).prix??1)-(y(b).prix??1)||(y(a).cout??99)-(y(b).cout??99))
 else if(mode==='stocks')l=toutes.map(r=>[r,tauxStock(r)]).filter(([,t])=>t>0).sort((a,b)=>b[1]-a[1]).map(([r])=>r)
 else if(mode==='oubliees')l=toutes.filter(r=>{const d=ilYaJours(y(r).derniere);return d!=null&&d>=45}).sort((a,b)=>y(a).derniere.localeCompare(y(b).derniere))
 else if(mode==='nouveautes')l=toutes.filter(r=>Date.now()-Date.parse(r.creeLe)<=30*864e5).sort((a,b)=>b.creeLe.localeCompare(a.creeLe))
 else{
  // Selon nos goûts : les préférées d'abord, avec un peu de hasard ; une sur quatre est une découverte.
  const base=toutes.filter(r=>!pas(r)).map(r=>({r,s:scoreGouts(r,y(r))+Math.random()*1.5})).sort((a,b)=>b.s-a.s).map(x=>x.r)
  const neuves=melanger(base.filter(r=>!envie(r).vues&&!y(r).nbAvis&&!y(r).fois)),pris=new Set()
  l=[]
  while(l.length<base.length){
   const decouverte=l.length%4===3&&neuves.find(r=>!pris.has(r.id))
   const r=decouverte||base.find(x=>!pris.has(x.id))
   if(!r)break
   if(decouverte)insp.decouvertes.add(r.id)
   pris.add(r.id);l.push(r)
  }
 }
 // Un « Pas pour moi » passe en fin de série, sauf au hasard.
 if(mode!=='hasard'&&mode!=='gouts')l=[...l.filter(r=>!pas(r)),...l.filter(pas)]
 return l.slice(0,INSP_SERIE)
}

/* ---------- Affichage ---------- */
function prixTexte(y){
 if(y.cout!=null)return '≈ '+y.cout.toLocaleString('fr-FR',{maximumFractionDigits:2})+' € le plat'
 if(y.prix!=null)return libelle('prix',y.prix)
 return 'prix à découvrir'
}
function gestesHtml(r){
 const e=envie(r)
 return INSP_GESTES.map(([k,ic,t])=>{
  const on=k==='aime'?e.aime===1:k==='pas'?e.aime===-1:['coeur','essayer','famille'].includes(k)?!!e[k]:null
  return '<button type=button class="insp-geste'+(on?' on':'')+'" data-insp="'+k+'" data-r="'+r.id+'" data-point="cuisine.inspiration.'+k+'"'+(on===null?'':' aria-pressed="'+on+'"')+'><span aria-hidden=true>'+ic+'</span><small>'+esc(t)+'</small></button>'
 }).join('')
}
function carteInsp(r,i){
 const y=synthese(r)
 return '<article class=insp-carte data-r="'+r.id+'" data-i="'+i+'" data-point="cuisine.inspiration.carte"><div class=insp-cadre>'+
  (r.photo?'<img class=insp-photo alt="" src="'+r.photo+'">':'<div class=insp-vignette aria-hidden=true>'+emoji(r)+'</div>')+
  '<div class=insp-infos>'+(insp.decouvertes.has(r.id)?'<span class=insp-badge>✨ Découverte</span>':'')+
  '<h2>'+esc(r.nom)+'</h2><p class=insp-meta>⏱️ '+r.minutes+' min · 💰 '+esc(prixTexte(y))+'</p>'+ligneSynthese(r).replace(/<span>(⏱️|💰) [^<]*<\/span>/g,'')+
  '<button type=button class=insp-voir data-insp=voir data-r="'+r.id+'" data-point="cuisine.inspiration.voir">Voir la recette</button></div>'+
  '<div class=insp-gestes>'+gestesHtml(r)+'</div></div></article>'
}
function finInsp(){
 const gardes=[...new Map(insp.session.filter(x=>['coeur','essayer','menu','courses','aime'].includes(x.k)).map(x=>[x.r+x.k,x])).values()]
 const ic=Object.fromEntries(INSP_GESTES.map(([k,i])=>[k,i]))
 return '<article class="insp-carte insp-fin" data-point="cuisine.inspiration.fin"><div class=insp-cadre><div class=insp-infos>'+
  '<h2>C’est tout pour cette série 🌿</h2><p>'+insp.fil.length+' recette'+(insp.fil.length>1?'s':'')+'. Pas de défilement sans fin : place au choix !</p>'+
  (gardes.length?'<p>Tu as gardé :</p><ul>'+gardes.map(x=>'<li>'+ic[x.k]+' '+esc(find('recettes',x.r)?.nom||'')+'</li>').join('')+'</ul>':'')+
  '<div class=insp-fin-actions><button type=button class=insp-voir data-insp=recommencer>Une autre série</button><button type=button class=insp-voir data-insp=fermer>Fermer</button></div></div></div></article>'
}
function toastInsp(t){const z=insp.z&&insp.z.querySelector('.insp-toast');if(!z)return;z.textContent=t;z.classList.add('visible');clearTimeout(toastInsp.m);toastInsp.m=setTimeout(()=>z.classList.remove('visible'),2600)}
function majAnnuler(){const b=insp.z&&insp.z.querySelector('[data-insp=annuler]');if(b){b.disabled=!insp.annuler.length;b.title=insp.annuler.length?'Annuler : '+insp.annuler[insp.annuler.length-1].label:'Rien à annuler'}}
function majCarte(r){const c=insp.z&&insp.z.querySelector('.insp-carte[data-r="'+r.id+'"] .insp-gestes');if(c)c.innerHTML=gestesHtml(r)}
function indexCourant(){const f=insp.z.querySelector('.insp-fil');return f.clientHeight?Math.round(f.scrollTop/f.clientHeight):0}
function allerA(i){const f=insp.z.querySelector('.insp-fil'),c=f.children[Math.max(0,Math.min(i,f.children.length-1))];if(c)f.scrollTo({top:c.offsetTop,behavior:'smooth'})}

function remplir(){
 insp.fil=listeMode(insp.mode)
 const f=insp.z.querySelector('.insp-fil')
 f.innerHTML=insp.fil.length?insp.fil.map(carteInsp).join('')+finInsp():'<article class="insp-carte insp-fin"><div class=insp-cadre><div class=insp-infos><h2>'+esc(INSP_MODES.find(m=>m[0]===insp.mode)[2])+'</h2><p>'+esc(INSP_VIDES[insp.mode])+'</p><div class=insp-fin-actions><button type=button class=insp-voir data-insp=mode data-mode=hasard>🔀 Au hasard</button><button type=button class=insp-voir data-insp=fermer>Fermer</button></div></div></div></article>'
 f.scrollTop=0
 observer()
}
// Une recette compte comme vue quand elle occupe l'écran (une fois par ouverture) : sert à l'historique et au dosage.
function observer(){
 if(insp.obs)insp.obs.disconnect()
 if(typeof IntersectionObserver!=='function')return
 insp.obs=new IntersectionObserver(l=>l.forEach(x=>{
  if(!x.isIntersecting)return
  const r=find('recettes',x.target.dataset.r);if(!r||insp.vues.has(r.id))return
  insp.vues.add(r.id);poserEnvie(r,{vues:envie(r).vues+1,vuLe:now()});save()
 }),{root:insp.z.querySelector('.insp-fil'),threshold:.6})
 insp.z.querySelectorAll('.insp-carte[data-r]').forEach(c=>insp.obs.observe(c))
}

/* ---------- Annuler : copie des seules collections touchées ---------- */
function memoriser(label,cles){insp.annuler.push({label,copie:Object.fromEntries(cles.map(k=>[k,structuredClone(s[k])]))});if(insp.annuler.length>10)insp.annuler.shift();majAnnuler()}
function annulerInsp(){
 const a=insp.annuler.pop();if(!a)return
 Object.assign(s,a.copie);save();render()
 insp.session.pop()
 insp.fil.forEach(majCarte);majAnnuler();toastInsp('↶ Annulé : '+a.label)
}

/* ---------- Gestes ---------- */
function geste(r,k){
 const e=envie(r),nom=r.nom
 let ch,t
 if(k==='aime'){ch={aime:e.aime===1?0:1};t=ch.aime?'👍 Noté : tu aimes '+nom:'👍 retiré'}
 else if(k==='pas'){ch={aime:e.aime===-1?0:-1};t=ch.aime?'👎 Noté : elle reviendra moins souvent':'👎 retiré'}
 else{ch={[k]:!e[k]};const lib=INSP_GESTES.find(g=>g[0]===k);t=lib[1]+' '+(ch[k]?lib[2]:'retiré')}
 memoriser(t,['inspirations'])
 poserEnvie(r,ch);save()
 insp.session.push({r:r.id,k})
 majCarte(r);toastInsp(t)
}
function auxCourses(r){
 memoriser('🛒 '+r.nom+' aux courses',['courses'])
 let ajout=0,enStock=0
 for(const i of quantites(r,cfg().parts)){
  const manque=i.q-(rows('placards').find(a=>cle(a)===cle(i))?.q||0)
  if(manque<=0){enStock++;continue}
  const c=rows('courses').find(x=>!x.date&&!x.coche&&cle(x)===cle(i))
  if(c)put('courses',{...c,q:c.q+manque},c.id);else addBuy({nom:i.nom,q:manque,unite:i.unite},'')
  ajout++
 }
 if(!ajout){insp.annuler.pop();majAnnuler();toastInsp('🛒 Tout est déjà dans tes stocks.');return}
 save();render();insp.session.push({r:r.id,k:'courses'})
 toastInsp('🛒 '+ajout+' ingrédient'+(ajout>1?'s':'')+' ajouté'+(ajout>1?'s':'')+' aux courses'+(enStock?' ('+enStock+' déjà en stock)':''))
}
function choisirCreneau(r){
 const jours=Array.from({length:7},(_,i)=>{const d=new Date();d.setHours(12);d.setDate(d.getDate()+i);return iso(d)})
 let h='<p>Pour quel repas ? (les 7 prochains jours)</p><div class=insp-creneaux>'
 for(const d of jours)for(const repas of ['Midi','Soir']){const m=plan(d,repas),avant=m&&find('recettes',m.recette)
  h+='<button type=button data-creneau="'+d+'|'+repas+'"><b>'+esc(dateLabel(d))+' · '+repas+'</b><small>'+(avant?'remplace : '+esc(avant.nom):'libre')+'</small></button>'}
 show(r.nom+' · au menu','inspiration.menu',h+'</div>')
 $('modal').querySelector('.insp-creneaux').onclick=ev=>{
  const b=ev.target.closest('[data-creneau]');if(!b)return
  const [d,repas]=b.dataset.creneau.split('|')
  memoriser('📅 '+r.nom+' au menu',['menus'])
  addPlan(d,repas,r.id,cfg().parts);save();render()
  insp.session.push({r:r.id,k:'menu'})
  toastInsp('📅 '+r.nom+' : '+dateLabel(d)+' · '+repas)
 }
}
function surprise(){
 const dans=new Set(insp.fil.map(r=>r.id)),l=rows('recettes').filter(r=>envie(r).aime!==-1)
 const choix=melanger(l.filter(r=>!dans.has(r.id)))[0]||melanger(l)[0]
 if(!choix){toastInsp('Aucune recette à proposer.');return}
 const i=Math.min(indexCourant()+1,insp.fil.length)
 insp.fil=insp.fil.filter(r=>r.id!==choix.id);insp.fil.splice(Math.min(i,insp.fil.length),0,choix)
 insp.decouvertes.add(choix.id)
 const f=insp.z.querySelector('.insp-fil'),haut=f.scrollTop
 f.innerHTML=insp.fil.map(carteInsp).join('')+finInsp();f.scrollTop=haut;observer()
 allerA(insp.fil.indexOf(choix))
 toastInsp('🎲 Surprise : '+choix.nom)
}
function historiqueInsp(){
 const l=rows('inspirations').filter(e=>e.profil===profil()&&e.vuLe).sort((a,b)=>b.vuLe.localeCompare(a.vuLe)).slice(0,30).map(e=>[e,find('recettes',e.recette)]).filter(([,r])=>r)
 const marques=e=>(e.aime===1?'👍':e.aime===-1?'👎':'')+(e.coeur?'❤️':'')+(e.essayer?'🔖':'')+(e.famille?'👨‍👩‍👧‍👦':'')
 show('Recettes déjà vues','inspiration.historique',l.length?'<p>Les 30 dernières recettes vues dans l’Inspiration, pour ce profil.</p><div class=insp-histo>'+l.map(([e,r])=>'<button type=button data-histo="'+r.id+'"><b>'+esc(r.nom)+'</b><small>vue le '+new Date(e.vuLe).toLocaleDateString('fr',{day:'numeric',month:'short'})+(e.vues>1?' · '+e.vues+' fois':'')+' '+marques(e)+'</small></button>').join('')+'</div>':'<p>Aucune recette vue pour l’instant.</p>')
 $('modal').querySelector('.insp-histo')?.addEventListener('click',ev=>{const b=ev.target.closest('[data-histo]');if(b)detail(find('recettes',b.dataset.histo))})
}

/* ---------- Ouvrir, naviguer, fermer ---------- */
function clicInsp(ev){
 const b=ev.target.closest('[data-insp]');if(!b||!insp.z||!insp.z.contains(b))return
 const k=b.dataset.insp,r=b.dataset.r?find('recettes',b.dataset.r):null
 try{
  if(k==='fermer')return fermerInspiration()
  if(k==='mode'){insp.mode=b.dataset.mode;insp.z.querySelectorAll('.insp-mode').forEach(x=>{const on=x.dataset.mode===insp.mode;x.classList.toggle('on',on);x.setAttribute('aria-pressed',on)});return remplir()}
  if(k==='recommencer')return remplir()
  if(k==='surprise')return surprise()
  if(k==='annuler')return annulerInsp()
  if(k==='historique')return historiqueInsp()
  if(k==='point')return feedback('inspiration.ecran','Mode Inspiration')
  if(!r)return
  if(k==='voir')return detail(r)
  if(k==='menu')return choisirCreneau(r)
  if(k==='courses')return auxCourses(r)
  geste(r,k)
 }catch(err){toastInsp(err.message)}
}
function toucheInsp(e){
 if(e.target.closest&&e.target.closest('input,textarea,select'))return
 if(['ArrowDown','PageDown','j'].includes(e.key)){e.preventDefault();allerA(indexCourant()+1)}
 else if(['ArrowUp','PageUp','k'].includes(e.key)){e.preventDefault();allerA(indexCourant()-1)}
 else if(e.key==='Escape'&&!$('modal').open){e.preventDefault();fermerInspiration()}
}
function inspiration(mode){
 if(!rows('recettes').length)throw Error('Ajoute d’abord quelques recettes.')
 if(insp.z)fermerInspiration()
 if(mode)insp.mode=mode
 insp.annuler=[];insp.vues=new Set();insp.session=[]
 const z=document.createElement('section')
 z.className='inspiration';z.setAttribute('role','dialog');z.setAttribute('aria-modal','true');z.setAttribute('aria-label','Inspiration : les recettes en plein écran')
 z.innerHTML='<div class=insp-haut>'+
  '<button type=button class=insp-btn data-insp=fermer data-point="cuisine.inspiration.ecran" aria-label="Fermer l’Inspiration">✕</button>'+
  '<div class=insp-modes role=group aria-label="Façon de défiler">'+INSP_MODES.map(([k,ic,t])=>'<button type=button class="insp-mode'+(k===insp.mode?' on':'')+'" data-insp=mode data-mode="'+k+'" data-point="cuisine.inspiration.mode" aria-pressed="'+(k===insp.mode)+'">'+ic+' '+esc(t)+'</button>').join('')+'</div>'+
  '<div class=insp-outils><button type=button class=insp-btn data-insp=surprise data-point="cuisine.inspiration.surprise" title="Surprends-moi" aria-label="Surprends-moi">🎲</button>'+
  '<button type=button class=insp-btn data-insp=annuler data-point="cuisine.inspiration.annuler" aria-label="Annuler le dernier geste" disabled>↶</button>'+
  '<button type=button class=insp-btn data-insp=historique data-point="cuisine.inspiration.historique" title="Recettes déjà vues" aria-label="Historique">🕘</button>'+
  '<button type=button class="insp-btn point" data-insp=point aria-label="Améliorer le mode Inspiration">●</button></div>'+
  '</div><div class=insp-fil tabindex=0 aria-label="Recettes, une par écran : glisse vers le haut ou utilise les flèches"></div><div class=insp-toast role=status aria-live=polite></div>'
 document.body.appendChild(z);insp.z=z;document.documentElement.classList.add('insp-ouvert')
 z.addEventListener('click',clicInsp);z.addEventListener('keydown',toucheInsp)
 remplir();majAnnuler()
 z.querySelector('.insp-fil').focus()
}
function fermerInspiration(){
 if(insp.obs)insp.obs.disconnect()
 if(insp.z)insp.z.remove()
 insp.z=null;insp.obs=null;insp.annuler=[]
 document.documentElement.classList.remove('insp-ouvert')
 render()
}
