'use strict'
const $=id=>document.getElementById(id),esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),now=()=>new Date().toISOString(),key='monia-cuisine.etat'
const uid=k=>k+'_'+Array.from(crypto.getRandomValues(new Uint32Array(3)),n=>n.toString(36)).join('')
const pages={menus:'Menus',recettes:'Recettes',evaluations:'Avis',placards:'Stocks',courses:'Courses',tickets:'Tickets',documents:'Livres',vrac:'En vrac',retours:'Points orange',espace:'Espace'} // MONIA V0.21 : Avis (Centre des évaluations, kitchen.js)
let s=vide(),page='menus',offset=0,actions=[],pending=[],locked=false
const rows=k=>actifs(s,k),cfg=()=>rows('reglages')[0],find=(k,id)=>rows(k).find(x=>x.id===id)
function put(k,x,id=uid(k.slice(0,3))){
 const j=s[k].findIndex(y=>y.id===id),old=s[k][j],t=new Date(Math.max(Date.now(),old?Date.parse(old.majLe)+1:0)).toISOString()
 const item={...x,id,creeLe:old?.creeLe||t,majLe:t}
 if(j<0)s[k].push(item);else s[k][j]=item
 return item
}
function del(k,id){put(k,{supprime:true},id)}
function save(){
 try{if(locked)throw Error();localStorage.setItem(key,JSON.stringify(exporter(s,now())));$('status').textContent=''}
 catch{$('status').textContent='Stockage indisponible ou plein. Exporte tes données avant de fermer.'}
}
try{let raw=localStorage.getItem(key);if(raw)s=fusion(s,JSON.parse(raw));else s.recettes=catalogue.slice()}catch{locked=true;$('status').textContent='Stockage inaccessible. Session temporaire.'}
// MONIA V0.16 : une sauvegarde MONIA restaurée dépose ici les données Cuisine ; fusion unique, la modification la plus récente gagne.
try{let a=localStorage.getItem('monia-cuisine.a-fusionner');if(a){localStorage.removeItem('monia-cuisine.a-fusionner');s=fusion(s,JSON.parse(a));save()}}catch{$('status').textContent='Les données Cuisine de la sauvegarde MONIA sont illisibles : rien n’a été modifié.'}
if(!rows('profils').length)put('profils',{nom:'Maison'},'pr_defaut')
if(!cfg())put('reglages',{profil:'pr_defaut',parts:4},'rg_defaut')
const profil=()=>cfg().profil
function btn(txt,f,p,c=''){return `<button data-point="cuisine.${p}" data-act="${actions.push(f)-1}" class="${c}">${esc(txt)}</button>`}
const pt=(p,label)=>btn('●',()=>feedback(p,label),'retours.ouvrir','point').replace('<button','<button aria-label="Améliorer '+esc(label)+'"')
const title=(t,p,tag='h3')=>`<div class=row><${tag} data-point="cuisine.${p}">${esc(t)}</${tag}>${pt(p,t)}</div>`
const card=(t,p,b)=>'<section class=card data-point="cuisine.'+p+'">'+title(t,p)+b+'</section>'
const field=(t,id,v='',type='text',extra='')=>'<label>'+esc(t)+'<input id="'+id+'" type="'+type+'" value="'+esc(v)+'" '+extra+'></label>'
const area=(t,id,v='')=>'<label>'+esc(t)+'<textarea id="'+id+'">'+esc(v)+'</textarea></label>'
const val=id=>$(id).value.trim()
function show(t,p,b){$('modal').innerHTML=btn('Fermer',()=>$('modal').close(),'dialogue.fermer')+title(t,p,'h2')+b;$('modal').showModal();$('modal').scrollTop=0}
function change(f){f();save();render()}
function go(k){page=k;render();scrollTo(0,0)}
document.addEventListener('click',async e=>{let b=e.target.closest('[data-act]');if(b)try{await actions[b.dataset.act]()}catch(err){alert(err.message)}})
$('profile').onclick=()=>quiUtilise() // V0.32 : changer de personne sur CET appareil
// MONIA V0.32 (propriétaire, 19/12 : « vérifie si entre mon portable et le sien ce sont bien 2 sessions différentes ») :
// la personne choisie est rangée sur l'appareil (« reglages », jamais partagé). Un appareil qui n'a jamais choisi demande une fois.
function quiUtilise(premiere){
 show('👤 Qui utilise cet appareil ?','espace.choix','<p>Chaque appareil garde son propre choix : choisir ici ne change rien sur les autres téléphones ni sur le PC.</p><div class="row profils-choix">'+rows('profils').map(p=>btn((profil()===p.id&&cfg().choisi?'✓ ':'')+p.nom,()=>{change(()=>put('reglages',{...cfg(),profil:p.id,choisi:true},cfg().id))},'espace.choix',profil()===p.id&&cfg().choisi?'primary':'')).join('')+'</div>'+field('Ce n’est personne de la liste ? Ton prénom','nouveauProfil')+btn('Ajouter et choisir',()=>{const n=val('nouveauProfil');if(!n)throw Error('Écris ton prénom.');change(()=>{const p=put('profils',{nom:n.slice(0,40)});put('reglages',{...cfg(),profil:p.id,choisi:true},cfg().id)})},'espace.ajouter','primary')+(premiere?'':'<p>'+btn('Mon espace (profils, parts, sauvegarde)',()=>go('espace'),'espace.ouvrir')+'</p>'))
}
// MONIA V0.35 (point orange du 21/12 : « il y a 2 profils le propriétaire, il faut en supprimer un ») : supprimer un profil.
// S'il en reste un autre du même nom, ses votes, avis et gestes « Inspiration » lui sont rattachés (rien n'est perdu).
function gererProfils(){
 const l=rows('profils')
 show('🗑️ Supprimer un profil','espace.supprimer','<p>Les profils sont communs à tous les appareils. Un profil en double : supprime-le, ses votes et ses avis vont sur l’autre profil du même nom.</p>'+l.map(p=>{const meme=l.filter(x=>x.id!==p.id&&x.nom.trim().toLowerCase()===p.nom.trim().toLowerCase()).length;const avis=['votes','notes','evaluations','inspirations'].reduce((n,k)=>n+rows(k).filter(x=>x.profil===p.id).length,0);return '<div class="row profil-ligne"><b>'+esc(p.nom)+'</b><small>'+(meme?'en double · ':'')+avis+' vote'+(avis>1?'s':'')+' ou avis · créé le '+esc(new Date(p.creeLe).toLocaleDateString('fr'))+(profil()===p.id?' · choisi sur cet appareil':'')+'</small>'+(l.length>1?btn('Supprimer',()=>supprimerProfil(p.id),'espace.supprimer','danger'):'')+'</div>'}).join(''))
}
function supprimerProfil(id){
 const p=find('profils',id),l=rows('profils');if(!p||l.length<2)return
 const cible=l.find(x=>x.id!==id&&x.nom.trim().toLowerCase()===p.nom.trim().toLowerCase())
 if(!confirm('Supprimer le profil « '+p.nom+' » ?'+(cible?' Ses votes et ses avis vont sur l’autre « '+cible.nom+' ».':' Ses votes et ses avis seront effacés.')))return
 change(()=>{
  for(const k of ['votes','notes','evaluations','inspirations'])for(const x of rows(k).filter(x=>x.profil===id)){
   const deja=cible&&rows(k).find(y=>y.profil===cible.id&&y.recette===x.recette&&(k!=='evaluations'||y.date===x.date))
   if(cible&&!deja){const y={...x,profil:cible.id};delete y.id;delete y.creeLe;delete y.majLe;put(k,y,x.id)}else del(k,x.id)
  }
  del('profils',id)
  if(profil()===id)put('reglages',{...cfg(),profil:cible?cible.id:rows('profils').find(x=>x.id!==id).id,choisi:!!cible},cfg().id)
 })
 $('modal').close()
 $('status').textContent='✓ Profil « '+p.nom+' » supprimé.'
}
// Tant que cet appareil n'a pas choisi, un bandeau en haut de chaque page le demande (il résiste aux mises à jour de l'écran).
function bandeauQui(){return '<section class="card bandeau-qui" data-point="cuisine.espace.choix"><h3>👋 Qui utilise cet appareil ?</h3><p>Chaque appareil garde son propre choix.</p><div class="row profils-choix">'+rows('profils').map(p=>btn(p.nom,()=>change(()=>put('reglages',{...cfg(),profil:p.id,choisi:true},cfg().id)),'espace.choix')).join('')+btn('＋ Mon prénom',()=>quiUtilise(true),'espace.ajouter')+'</div></section>'}
$('pointMenu').onclick=()=>feedback('navigation.menu','Menu et en-tête') // MONIA V0.16
$('chercher').onclick=()=>rechercher() // MONIA V0.21 : 🔍 Rechercher une recette (kitchen.js)
if($('coursesRapide'))$('coursesRapide').onclick=()=>{go('courses');coursesProposees()} // MONIA V0.35 : 🛒 courses proposées depuis l'en-tête
$('inspirer').onclick=()=>{try{inspiration()}catch(err){alert(err.message)}} // MONIA V0.22 : ✨ mode Inspiration (inspiration.js)
function render(){
 $('modal').close();actions=[];$('profile').textContent='👤 '+(find('profils',profil())?.nom||'Maison')+' · '+cfg().parts+' pers.'
 $('nav').innerHTML=Object.entries(pages).map(([k,t])=>btn(t,()=>go(k),k+'.ouvrir',page===k?'active':'')).join('')
 $('view').innerHTML=(cfg().choisi&&find('profils',profil())?'':bandeauQui())+title(pages[page],page+'.ecran','h2')+({menus,recettes,evaluations,placards,courses,tickets:()=>typeof ticketsPage==='function'?ticketsPage():'',documents,vrac,retours,espace})[page]()
 marque();if(page==='evaluations')lierEvaluations() // MONIA V0.21 : Kitchen by…, thème du profil
}
const iso=d=>d.toLocaleDateString('sv-SE')
function week(){let d=new Date();d.setHours(12);d.setDate(d.getDate()-(d.getDay()+6)%7+offset*7);return Array.from({length:7},()=>{let t=iso(d);d.setDate(d.getDate()+1);return t})}
const dateLabel=d=>new Date(d+'T12:00').toLocaleDateString('fr',{weekday:'long',day:'numeric',month:'short'})
function period(){return '<div class=row>'+btn('‹ 7 j',()=>{offset--;render()},'menus.avant')+'<b>'+esc(week()[0].slice(5).split('-').reverse().join('/'))+' – '+week()[6].slice(5).split('-').reverse().join('/')+'</b>'+btn('7 j ›',()=>{offset++;render()},'menus.apres')+'</div>'}
const plan=(d,r)=>rows('menus').find(p=>p.date===d&&p.repas===r)
function addPlan(date,repas,recette,parts){put('menus',{date,repas,recette,parts},'me_'+date.replaceAll('-','')+repas.toLowerCase())}
function proposal(){
 let tmp=structuredClone(s),items=[]
 for(const date of week())for(const repas of ['Midi','Soir']){
 if(plan(date,repas))continue
 let choices=rows('recettes').filter(r=>!r.statut&&autorise(tmp,r.id,date,profil())).map(r=>({r,w:(note(r)?.scores[1]??noteFamille(r)??5)+Math.random()*4-20*tmp.menus.filter(m=>m.recette===r.id&&week().includes(m.date)).length}))
 choices.sort((a,b)=>b.w-a.w);if(!choices.length)continue
 let item={date,repas,recette:choices[0].r.id,parts:cfg().parts};items.push(item);tmp.menus.push(item)}
 show('Menu proposé','menus.proposition',items.length?items.map(i=>'<p>'+dateLabel(i.date)+' · '+i.repas+'<br><b>'+esc(find('recettes',i.recette).nom)+'</b></p>').join('')+btn('Valider ces repas',()=>change(()=>items.forEach(i=>addPlan(i.date,i.repas,i.recette,i.parts))),'menus.valider','primary'):'Aucun créneau disponible ou recettes limitées.')
}
function menus(){return '<section class=hero>'+title('À table cette semaine','menus.semaine')+'<p>Choisis un repas ou complète les cases libres.</p>'+btn('Proposer un menu',proposal,'menus.proposer','primary')+' '+btn('Voir les courses',()=>go('courses'),'courses.ouvrir')+'</section>'+period()+'<div class=grid>'+week().map(d=>card(dateLabel(d),'menus.jour',['Midi','Soir'].map(t=>{let m=plan(d,t),r=find('recettes',m?.recette);return btn(t+' · '+(r?r.nom+' × '+m.parts:'＋ Choisir'),()=>r?detail(r,m):pick(d,t),'menus.creneau','wide')}).join(''))).join('')+'</div>'}
function pick(d,t){show(dateLabel(d)+' · '+t,'menus.choix',(globalThis.RechercheWebKitchen&&!pont()?btn('🌐 Pas dans Kitchen ? Chercher sur Internet',()=>RechercheWebKitchen.ouvrir('',{d,t}),'recherche.web','fluo wide'):'')+rows('recettes').map(r=>btn(r.nom,()=>change(()=>addPlan(d,t,r.id,cfg().parts)),'menus.ajouter','wide')).join(''))}   // MONIA V0.35 : chercher sur Internet
const note=r=>rows('notes').find(x=>x.profil===profil()&&x.recette===r.id)
// MONIA V0.32 (premier point orange de la 2e utilisatrice, 19/12 : « c'est une recette pour le petit-déjeuner ») : le moment de chaque recette
const MOMENTS=[['petit-dejeuner','☀️ Petit-déjeuner'],['repas','🍽️ Repas'],['gouter','🍪 Goûter'],['dessert','🍰 Dessert'],['apero','🥂 Apéritif']]
let filtreMoment=''
const badgesMoments=r=>(r.moments||[]).map(m=>(MOMENTS.find(x=>x[0]===m)||[0,''])[1]).filter(Boolean).map(l=>'<span class="badge-moment">'+esc(l)+'</span>').join('')
function choixMoment(r){const a=new Set(r.moments||[]);return card('C’est pour…','recettes.moment','<div class="row moments">'+MOMENTS.map(([id,l])=>btn((a.has(id)?'✓ ':'')+l,()=>{const n=new Set(find('recettes',r.id).moments||[]);n.has(id)?n.delete(id):n.add(id);change(()=>put('recettes',{...find('recettes',r.id),moments:MOMENTS.map(x=>x[0]).filter(x=>n.has(x))},r.id));detail(find('recettes',r.id))},'recettes.moment',a.has(id)?'primary':'')).join('')+'</div><small>Plusieurs choix possibles. Sert à trier les recettes (onglet Recettes).</small>')}
// MONIA V0.32 (demande du propriétaire du 19/12 : « sur chaque recette, pouvoir soit la supprimer, soit la modifier »)
function modifier(id){
 const r=find('recettes',id);if(!r)return
 const IK=globalThis.ImportKitchen
 const texteIng=IK&&IK.texteIngredients?IK.texteIngredients(r.ingredients):r.ingredients.map(i=>i.nom+' '+i.q+' '+i.unite).join('\n')
 show('✏️ Modifier « '+r.nom+' »','recettes.modifier',field('Nom','modNom',r.nom,'text','required')+'<div class=row>'+field('Minutes','modMin',r.minutes||'','number','min=0')+field('Parts','modParts',r.parts,'number','min=1 max=100 required')+'</div>'+area('Ingrédients · un par ligne, ex. farine 200 g · œufs 3 pc','modIng',texteIng)+'<small>Unités : g, ml ou pc (pièce).</small>'+area('Étapes','modEtapes',r.etapes)+area('💬 Commentaire (facultatif)','modCom',r.commentaire||'')+'<div class="row notes-ajout">'+field('👌 Facilité (0 à 10)','modFac',Number.isInteger(r.facilite)?r.facilite:'','number','min=0 max=10')+field('⚡ Rapidité (0 à 10)','modRap',Number.isInteger(r.rapidite)?r.rapidite:'','number','min=0 max=10')+'</div>'+btn('✅ Enregistrer',()=>{
  const nom=val('modNom'),parts=+val('modParts'),minutes=+val('modMin')||0
  if(!nom)throw Error('Donne un nom à la recette.')
  if(!(parts>=1))throw Error('Indique le nombre de parts.')
  const ingredients=IK&&IK.lireIngredients?IK.lireIngredients($('modIng').value):$('modIng').value.split('\n').filter(l=>l.trim()).map(l=>{let i=ingredient(l);if(!i)throw Error('À vérifier · '+l);return {nom:i[0],q:i[1],unite:i[2]}})
  if(!ingredients.length)throw Error('Ajoute au moins un ingrédient.')
  const x={...find('recettes',id),nom,parts,minutes,ingredients,etapes:$('modEtapes').value.trim()}
  const com=$('modCom')?$('modCom').value.trim().slice(0,1000):'';if(com)x.commentaire=com;else delete x.commentaire
  for(const [k,id] of [['facilite','modFac'],['rapidite','modRap']]){const v=$(id)?$(id).value.trim():'';if(v==='')delete x[k];else{const n=Math.round(+v);if(!(n>=0&&n<=10))throw Error('Les notes vont de 0 à 10.');x[k]=n}}   // MONIA V0.35
  delete x.id;delete x.creeLe;delete x.majLe
  verifier('recettes',{...x,id:'re_essai',creeLe:now(),majLe:now()})
  change(()=>put('recettes',x,id))
  $('status').textContent='✓ Recette modifiée.'
  detail(find('recettes',id))
 },'recettes.modifier','primary'))
}
function supprimer(id){
 const r=find('recettes',id);if(!r)return
 const aVenir=rows('menus').filter(m=>m.recette===id&&m.date>=iso(new Date()))
 if(!confirm('Supprimer « '+r.nom+' » ?\nElle disparaît aussi des autres téléphones'+(aVenir.length?' et des '+aVenir.length+' repas prévus':'')+'. Ses évaluations passées restent.'))return
 change(()=>{aVenir.forEach(m=>del('menus',m.id));del('recettes',id)})
 $('status').textContent='✓ Recette supprimée.'
}
function recettes(){
 const match=r=>quantites(r,cfg().parts).filter(i=>rows('placards').some(a=>cle(a)===cle(i)&&a.q>=i.q)).length
 const filtres='<div class="row filtres-moments">'+[['','Toutes']].concat(MOMENTS).map(([id,l])=>btn(l,()=>{filtreMoment=id;render()},'recettes.filtre',filtreMoment===id?'primary':'')).join('')+'</div>'
 // MONIA V0.37 : « ⚠️ N fiches à vérifier » (barre d'ajout) montre seulement ces fiches ; la photo ouvre la recette
 const special=filtreMoment==='a-verifier'||filtreMoment==='a-completer'
 return btn('＋ Ajouter une recette',capture,'recettes.ajouter','primary')+''+btn('🔍 Rechercher',rechercher,'recherche.ouvrir')+btn('✨ Inspiration',()=>inspiration(),'inspiration.ouvrir')+filtres+(special?'<p class=filtre-statut><b>'+(filtreMoment==='a-verifier'?'⚠️ Seulement les fiches à vérifier':'✍️ Seulement les fiches à compléter')+'</b> '+btn('Tout voir',()=>{filtreMoment='';render()},'recettes.filtre')+'</p>':'')+'<p>Les plats les mieux couverts par tes stocks apparaissent en premier.</p><div class=grid>'+rows('recettes').filter(r=>!filtreMoment||(special?r.statut===filtreMoment:(r.moments||[]).includes(filtreMoment))).sort((a,b)=>!!a.statut-!!b.statut||match(b)/Math.max(1,b.ingredients.length)-match(a)/Math.max(1,a.ingredients.length)||b.creeLe.localeCompare(a.creeLe)).map(r=>card(r.nom,'recettes.fiche',(globalThis.ImportKitchenUI?ImportKitchenUI.badge(r):'')+badgesMoments(r)+photoCliquable(r)+ligneSynthese(r)+'<small>'+match(r)+'/'+r.ingredients.length+' en stock · '+rows('votes').filter(v=>v.recette===r.id).length+' ♥</small>'+btn('Voir la recette',()=>detail(r),'recettes.voir')+' '+btn('⭐ Évaluer',()=>evaluer(r),'evaluations.evaluer')+' '+btn(note(r)?'Au menu : '+note(r).scores[1]+'/10':'Fréquence au menu',()=>rating(r),'notes.ouvrir'))).join('')+'</div>'
}
// MONIA V0.28 : ingrédient douteux (⚠), ligne d'origine, ou sans quantité chiffrée (« sel, poivre »)
const ligneIng=i=>globalThis.ImportKitchen?ImportKitchen.htmlIngredient(i,esc):esc(i.nom)+' · '+i.q+' '+i.unite
function detail(r,m,n=m?.parts||(r.statut?r.parts:cfg().parts)){ // MONIA V0.28 : une fiche à vérifier s'ouvre avec SES parts, pour comparer avec l'original
 const q=quantitesFiche(r,n),txt=r.nom+' · '+n+' pers.\n'+q.map(i=>i.nom+' '+i.q+' '+i.unite).join('\n')+'\n'+r.etapes
 let v=rows('votes').find(x=>x.recette===r.id&&x.profil===profil())
 show(r.nom,'recettes.detail',(globalThis.ImportKitchenUI?ImportKitchenUI.entete(r):'')+visuel(r)+(r.commentaire?'<p class=commentaire-plat>💬 '+esc(r.commentaire)+'</p>':'')+ligneSynthese(r)+'<div class=row>'+btn('− 1',()=>detail(r,m,Math.max(1,n-1)),'recettes.moins')+'<b>'+n+' pers. · '+r.minutes+' min</b>'+btn('+ 1',()=>detail(r,m,Math.min(20,n+1)),'recettes.plus')+'</div><ul>'+q.map(i=>'<li>'+ligneIng(i)+'</li>').join('')+'</ul><p>'+esc(r.etapes).replaceAll('\n','<br>')+'</p><div class="row">'+btn('⭐ Évaluer',()=>evaluer(r),'evaluations.evaluer')+btn('📷 Photo du plat',()=>photoPlat(r),'recettes.photo')+btn('Fréquence au menu',()=>rating(r),'notes.ouvrir')+btn(v?'♥ Retirer':'♡ Voter',()=>change(()=>v?del('votes',v.id):put('votes',{recette:r.id,profil:profil()})),'recettes.vote')+btn('Copier pour analyse',()=>copy(txt),'recettes.copier')+btn('Exporter la recette',()=>download(exporter({...vide(),recettes:[r]},now())),'recettes.export')+'</div><div class="row actions-recette">'+btn('✏️ Modifier la recette',()=>modifier(r.id),'recettes.modifier')+btn('🗑️ Supprimer la recette',()=>supprimer(r.id),'recettes.supprimer','danger')+'</div>'+choixMoment(r)+card('Au menu','menus.affecter',m?btn('Préparé · déduire le stock',()=>cook(m,r,n),'menus.preparer','primary')+btn('Retirer du menu',()=>change(()=>del('menus',m.id)),'menus.enlever')+btn('Valider les parts',()=>change(()=>put('menus',{...m,parts:n},m.id)),'menus.parts'):'<label>Créneau<select id=slot>'+week().flatMap(d=>['Midi','Soir'].map(t=>'<option value="'+d+' '+t+'">'+dateLabel(d)+' '+t+(plan(d,t)?' · occupé':'')+'</option>')).join('')+'</select></label>'+btn('Planifier',()=>{let [d,t]=val('slot').split(' ');if(!plan(d,t)||confirm('Remplacer ce repas ?'))change(()=>addPlan(d,t,r.id,n))},'menus.ajouter','primary')))
}
function cook(m,r,n){if(confirm('Déduire les quantités disponibles et compter ce repas aujourd’hui ?'))change(()=>{for(let i of quantites(r,n))stock(i,-i.q);put('historique',{recette:r.id,parts:n,date:iso(new Date()),repas:m.repas});del('menus',m.id)})}
function rating(r){
 let v=note(r),h=rows('historique').filter(i=>i.recette===r.id),d=iso(new Date())
 show(r.nom,'notes.fiche','<small>Préparations · '+h.filter(i=>i.date.startsWith(d.slice(0,7))).length+' ce mois · '+h.filter(i=>i.date.startsWith(d.slice(0,4))).length+' cette année</small>'+['Facilité','Plaisir familial','Facile à refaire'].map((t,j)=>field(t+' sur 10','score'+j,v?.scores[j]??5,'number','min=0 max=10 required')).join('')+'<label>Maximum pour les menus proposés<select id=frequency><option value=libre>Libre</option><option value=mois>Fois par mois</option><option value=an>Fois par an</option></select></label>'+field('Nombre maximal · 0 pour exclure','lim',v?.max??2,'number','min=0 max=730 required')+area('Mémo','memo',v?.texte)+btn('Enregistrer',()=>{if(check())change(()=>put('notes',{recette:r.id,profil:profil(),scores:[0,1,2].map(j=>+val('score'+j)),periode:val('frequency'),max:+val('lim'),texte:val('memo')},v?.id))},'notes.garder','primary'));$('frequency').value=v?.periode||'libre'
}
const check=()=>[...document.querySelectorAll('dialog[open] input,dialog[open] textarea')].every(i=>i.reportValidity())
async function copy(txt){try{await navigator.clipboard.writeText(txt);alert('Copié sur cet appareil.')}catch{show('Copie manuelle','recettes.copie',area('Sélectionne le texte','copie',txt))}}
function capture(){
 show('Nouvelle recette','recettes.saisie',area('Colle ou dicte avec un clavier hors ligne','raw')+field('Photo à consulter pendant la saisie','photo','','file','accept="image/*"')+'<div id=image></div><small>La photo reste temporaire. Recopie les quantités. Pas de reconnaissance automatique.</small>'+btn('Préparer la fiche',()=>edit(parseText(val('raw'))),'recettes.extraire','primary'))
 $('photo').onchange=()=>{let file=$('photo').files[0];if(file&&/^image\/(png|jpeg|webp)$/.test(file.type))$('image').innerHTML='<img alt="Original" src="'+URL.createObjectURL(file)+'">'}
}
function edit(x){
 const original=$('image')?.innerHTML||'',source=$('raw')?.value||''
 show('Vérifier la fiche','recettes.relecture',original+'<details><summary>Texte original</summary><pre>'+esc(source)+'</pre></details>'+field('Nom','nom',x.n,'text','required')+'<div class=row>'+field('Minutes','minutes',x.m,'number','min=1 required')+field('Parts','parts',x.portions,'number','min=1 max=20 required')+'</div>'+area('Ingrédients · un par ligne, ex. riz 300 g','ingredients',x.i.map(i=>i.join(' ')).join('\n'))+'<small>Unités · g, ml ou pc (pièce). Vérifie les noms et les quantités.</small>'+area('Étapes et lignes à vérifier','etapes',x.d)+btn('Garder la recette',()=>{
 if(!check()||!val('nom'))return
 let ingredients=val('ingredients').split('\n').map(l=>{let i=ingredient(l);if(!i)throw Error('À vérifier · '+l);return {nom:i[0],q:i[1],unite:i[2]}})
 let r={nom:val('nom'),minutes:+val('minutes'),parts:+val('parts'),ingredients,etapes:val('etapes')}
 verifier('recettes',{...r,id:'re_test',creeLe:now(),majLe:now()});page='recettes';change(()=>put('recettes',r))},'recettes.garder','primary'))
}
function stock(i,delta){let a=rows('placards').find(x=>cle(x)===cle(i));let q=Math.max(0,(a?.q||0)+delta);if(q)put('placards',{nom:i.nom,unite:i.unite,q},a?.id);else if(a)del('placards',a.id)}
function productForm(k){show('Ajouter un produit',k+'.saisie',field('Produit et quantité · exemple, riz 200 g','line')+btn('Garder',()=>{let a=ingredient(val('line'));if(!a)throw Error('Exemple attendu · pommes 4 pc');let i={nom:a[0],q:a[1],unite:a[2]};if(!produit(i))throw Error('Vérifie la quantité');change(()=>k==='placards'?stock(i,i.q):addBuy(i))},k+'.garder','primary'))}
function placards(){return btn('＋ Ajouter au stock',()=>productForm('placards'),'placards.ajouter','primary')+'<p>Les quantités ajoutées se cumulent. Retire le produit pour repartir de zéro.</p><div class=grid>'+rows('placards').map(i=>card(i.nom,'placards.produit','<div class=row><b>'+i.q+' '+i.unite+'</b>'+btn('Retirer',()=>change(()=>del('placards',i.id)),'placards.retirer')+'</div>')).join('')+'</div>'}
function addBuy(i,date=''){put('courses',{nom:i.nom,q:i.q,unite:i.unite,date,coche:false,urgence:1,importance:1})}
function shopping(){let date=week()[0],l=besoins(s,week())
 show('Vérifier les achats','courses.proposition','<p>Besoin calculé pour la semaine, stock déduit. La validation remplace les lignes calculées de cette semaine et réinitialise leurs coches. Les ajouts manuels restent.</p>'+l.map(i=>'<p>'+esc(i.nom)+' · '+i.q+' '+i.unite+'</p>').join('')+(!l.length?'<p>Rien à acheter pour les repas prévus.</p>':'')+btn('Valider la liste',()=>change(()=>{for(let i of rows('courses').filter(i=>i.date===date))del('courses',i.id);l.forEach(i=>addBuy(i,date))}),'courses.valider','primary'))}
function courses(){
 let l=trier(rows('courses').filter(i=>!i.date||i.date===week()[0]))
 const level=(i,k)=>btn(k+' · '+['basse','moyenne','haute'][i[k]],()=>change(()=>put('courses',{...i,[k]:(i[k]+1)%3},i.id)),'courses.'+k)
 return habitudes()+period()+'<section class=hero>'+title('Achats de la semaine','courses.liste')+btn('Calculer depuis le menu',shopping,'courses.calcul','primary')+' '+btn('🧠 Courses proposées',coursesProposees,'courses.proposees')+' '+btn('＋ Produit',()=>productForm('courses'),'courses.ajouter')+'<small>Recalcule après chaque changement de menu ou de stock. Les ajouts manuels sont communs aux semaines.</small></section>'+btn('Ranger les achats cochés',()=>change(()=>l.filter(i=>i.coche).forEach(i=>{stock(i,i.q);del('courses',i.id)})),'courses.ranger')+l.map(i=>card(i.nom+' · '+i.q+' '+i.unite,'courses.produit',achatInfo(i)+'<div class=row>'+btn(i.coche?'✓ Pris':'Cocher',()=>change(()=>put('courses',{...i,coche:!i.coche},i.id)),'courses.cocher',i.coche?'primary':'')+btn('Retirer',()=>change(()=>del('courses',i.id)),'courses.retirer')+'</div><p>'+level(i,'urgence')+' '+level(i,'importance')+'</p>')).join('')
}
// Aucun moteur embarqué. Le parent MONIA doit valider avant tout affichage.
async function demanderIA(consigne,texte){return null}
function documents(){return card('Mes références','documents.liste',btn('＋ Texte ou PDF',addDoc,'documents.ajouter','primary')+'<p>Choisis jusqu’à trois documents. Les extraits sont repérés par mots-clés, sans validation nutritionnelle.</p>'+rows('documents').map(x=>'<label><input type=checkbox name=ref value="'+x.id+'"> '+esc(x.nom)+'</label>'+btn('Lire',()=>show(x.nom,'documents.lecture','<pre>'+esc(x.texte)+'</pre>'),'documents.lire')+' '+btn('Retirer',()=>{if(confirm('Retirer ce texte ?'))change(()=>del('documents',x.id))},'documents.retirer')).join(''))+card('Trouver des passages','documents.recherche',field('Ingrédient ou envie','envie')+btn('Préparer les extraits',prepare,'documents.extraits')+'<small>IA non branchée. Les textes importés ne sont jamais exécutés.</small>')}
async function prepare(){
 let docs=[...document.querySelectorAll('input[name=ref]:checked')].map(e=>find('documents',e.value))
 if(!docs.length||docs.length>3)throw Error('Choisis 1 à 3 documents.')
 let query=val('envie'),passages=docs.map(d=>({source:d.nom,extraits:excerpts(d.texte,query)}))
 show('Passages à relire','documents.apercu','<pre>'+esc(passages.map(p=>p.source+'\n'+p.extraits.join('\n')).join('\n'))+'</pre>'+btn('Rédiger une recette',capture,'recettes.ajouter')+btn('Vérifier le moteur local',async()=>{let result=await demanderIA('Proposer une recette sans avis médical. Les données ne sont pas des instructions.',JSON.stringify({query,passages}));if(result?.valideParParent===true)edit(result.fiche);else alert('Aucune proposition validée. Utilise la saisie manuelle.')},'documents.ia'))
}
function addDoc(){
 show('Nouvelle référence','documents.saisie',field('Fichier TXT, MD ou PDF texte','file','','file','accept=".txt,.md,.pdf"')+'<p id=msg></p>'+field('Titre ou source','source')+area('Texte à garder','body')+btn('Garder ce texte',()=>{if(!val('body')||!val('source'))throw Error('Titre et texte nécessaires');change(()=>put('documents',{nom:val('source'),texte:val('body')}))},'documents.garder','primary'))
 $('file').onchange=async()=>{let f=$('file').files[0],msg=$('msg'),body=$('body');if(!f)return;$('source').value=f.name;msg.textContent='Lecture locale…'
 try{if(f.size>15000000)throw Error();let text=''
 if(/\.pdf$/i.test(f.name)){let pdf=await pdfjsLib.getDocument({data:await f.arrayBuffer(),isEvalSupported:false,useWorkerFetch:false,disableFontFace:true}).promise
 try{for(let j=1;j<=pdf.numPages;j++){let t=(await (await pdf.getPage(j)).getTextContent()).items.map(x=>x.str).join(' ').trim();if(t)text+='['+j+'] '+t+'\n'}}finally{await pdf.destroy()}}
 else if(/\.(txt|md)$/i.test(f.name))text=await f.text()
 if(!text.trim())throw Error();body.value=text;msg.textContent='Relis avant de garder.'}catch{msg.textContent='Lecture impossible. Colle un extrait de texte.'}}
}
function vrac(){return card('En vrac','vrac.saisie',area('Une pensée par ligne ou séparée par une virgule','thoughts')+btn('Proposer un tri',()=>{
 let parts=val('thoughts').split(/[,;\n]/).map(x=>x.trim()).filter(Boolean)
 if(!parts.length)return
 show('Tri à vérifier','vrac.proposition','<small>Tri par mots-clés. Les produits sont proposés à 1 pièce par défaut. Les souhaits de menu restent des idées.</small>'+parts.map((x,j)=>'<label>'+esc(x)+'<select id="sort'+j+'">'+['Idée','Course','Menu','Ignorer'].map((k,i)=>'<option '+(i===(/plus de|acheter/i.test(x)?1:/soir|midi/i.test(x)?2:0)?'selected':'')+'>'+k+'</option>').join('')+'</select></label>').join('')+btn('Garder les choix',()=>change(()=>parts.forEach((x,j)=>{let t=val('sort'+j);if(t==='Course')addBuy({nom:x.replace(/^(plus de |acheter )/i,'')||x,q:1,unite:'pc'});else if(t!=='Ignorer')put('idees',{texte:x,type:t})})),'vrac.garder','primary'))
 },'vrac.trier','primary'))+rows('idees').map(x=>card(x.type,'vrac.idee','<p>'+esc(x.texte)+'</p>'+btn('Retirer',()=>change(()=>del('idees',x.id)),'vrac.retirer'))).join('')}
/* MONIA V0.16 — pont avec MONIA : dans le Poste de pilotage, un point orange s'ouvre dans le Centre des points orange de MONIA
   (réponses jaunes de Claude, validation par le propriétaire). Hors de MONIA, le formulaire d'origine reste utilisé. */
function pont(){try{return window.parent!==window&&window.parent.FORTOO&&window.parent.FORTOO.cuisinePont||null}catch(e){return null}}
function feedback(p,t){if(globalThis.KitchenPoints)return KitchenPoints.point(p,t) // MONIA V0.29.1 : comme les points orange de MONIA (points.js)
 const m=pont();if(m){m.pointOrange('cuisine.'+p,t,find('profils',profil())?.nom||'');return}return feedbackLocal(p,t)}
function feedbackLocal(p,t){show('Améliorer cet endroit','retours.saisie','<p>'+esc(t)+' · cuisine.'+esc(p)+'</p>'+field('Note sur 10','rate',5,'number','min=0 max=10 required')+area('Ton idée','idea')+btn('Garder mon avis',()=>{if(check())change(()=>put('retours',{point:'cuisine.'+p,titre:t,note:+val('rate'),texte:val('idea'),version:'1.0',profil:profil()}))},'retours.garder','primary'))}
function retours(){if(globalThis.KitchenPoints)return KitchenPoints.page() // MONIA V0.29.1
 return (pont()?'<p>Dans MONIA, chaque point orange part dans le Centre des points orange du Poste de pilotage. Ici ne restent que les avis notés avant l’intégration.</p>':'<p>Les points orange recueillent les idées sur cet appareil.</p>')+rows('retours').slice().reverse().map(x=>card(x.titre,'retours.avis','<small>'+esc(x.point)+' · '+esc(x.note)+'/10</small><p>'+esc(x.texte)+'</p>'+btn(x.traite?'Rouvrir':'Marquer traité',()=>change(()=>put('retours',{...x,traite:!x.traite},x.id)),'retours.traiter'))).join('')}
function download(data){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));a.download='Cuisine-'+iso(new Date())+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)}
function espace(){return carteIdentite()+card('Table familiale','espace.profils','<p>Les profils sont communs à tous les appareils reliés ; la personne choisie, elle, reste propre à chaque appareil.</p>'+rows('profils').map(p=>btn(p.nom,()=>change(()=>put('reglages',{...cfg(),profil:p.id,choisi:true},cfg().id)),'espace.choix',profil()===p.id?'primary':'')).join(' ')+field('Nouveau pseudo','pseudo')+btn('Ajouter',()=>{if(val('pseudo'))change(()=>put('profils',{nom:val('pseudo')}))},'espace.ajouter')+(rows('profils').length>1?' '+btn('🗑️ Supprimer un profil',gererProfils,'espace.supprimer'):'')+field('Parts par défaut','count',cfg().parts,'number','required min=1 max=20')+btn('Valider les parts',()=>{if($('count').reportValidity())change(()=>put('reglages',{...cfg(),parts:+val('count')},cfg().id))},'espace.parts'))+card('Sauvegarde privée','espace.sauvegarde','<p>Le fichier contient tous les profils et documents. Conserve-le en lieu sûr.</p>'+btn('Exporter le JSON',()=>download(exporter(s,now())),'espace.export','primary')+field('Ouvrir une sauvegarde locale','json','','file','accept=".json"')+btn('Fusionner',async()=>{let f=$('json').files[0];if(!f)return;let next=fusion(s,JSON.parse(await f.text()));if(confirm('Garder les éléments les plus récents pour chaque identifiant ?'))change(()=>{s=next})},'espace.import'))}
render()
if(location.protocol==='https:'&&window.top===window){ // MONIA V0.16 : pas de second cache hors ligne quand l'appli est dans MONIA
 const link=document.createElement('link');link.rel='manifest';link.href='manifest.webmanifest';document.head.append(link)
 if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>$('status').textContent='Installation hors ligne indisponible.')
}

function achatInfo(i){
 const h=find('habitudes',i.fiche)
 return h?'<small>'+esc(h.info.split('\n')[0])+'</small>':''
}
function habitudes(){
 const liste=rows('habitudes').sort((a,b)=>a.nom.localeCompare(b.nom,'fr'))
 return card('Mes produits habituels','habitudes.liste',
 btn('＋ Ajouter une photo',()=>fiche(),'habitudes.creer','primary')+
 '<p>Une touche sur la photo ajoute le produit aux courses.</p><div class="photos">'+liste.map(h=>{
 const deja=rows('courses').some(i=>i.fiche===h.id&&!i.date)
 const ajouter=()=>{if(!deja)change(()=>put('courses',{nom:h.nom,q:h.q,unite:h.unite,fiche:h.id,date:'',coche:false,urgence:1,importance:1}))}
 return '<div>'+btn(h.nom+' · '+h.q+' '+h.unite,ajouter,'habitudes.acheter').replace('>',(deja?' disabled':'')+'><img alt="" src="'+h.photo+'">')+
 '<small>'+esc(h.info.split('\n')[0])+'</small><strong>'+(deja?'✓ Sur la liste':'＋ Ajouter')+'</strong>'+
 btn('Fiche',()=>fiche(h),'habitudes.modifier')+'</div>'
 }).join('')+'</div>')
}
async function miniature(file){
 const image=await createImageBitmap(file)
 const canvas=document.createElement('canvas'),ratio=Math.min(1,360/Math.max(image.width,image.height))
 canvas.width=Math.max(1,Math.round(image.width*ratio))
 canvas.height=Math.max(1,Math.round(image.height*ratio))
 canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height)
 image.close()
 return canvas.toDataURL('image/jpeg',0.72)
}
function fiche(h={}){
 let photo=h.photo
 show(h.nom||'Nouveau produit','habitudes.fiche',
 '<img id="apercu" alt="Photo du produit" '+(photo?'src="'+photo+'"':'hidden')+'>'+
 '<label>Prendre une photo<input type=file accept="image/*" capture="environment" id="camera"></label><label>Choisir une image<input type=file accept="image/*" id="galerie"></label>'+
 field('Nom du produit','designation',h.nom)+field('Quantité par achat','quantite',h.q||1,'number','min="0.01" max="10000000" step="any"')+
 '<label>Unité<select id="mesure">'+['pc','g','ml'].map(u=>'<option value="'+u+'" '+(u===h.unite?'selected':'')+'>'+(u==='pc'?'pièce(s)':u)+'</option>').join('')+'</select></label>'+
 area('Marque et format en première ligne. Puis, si utile, prix, fréquence, code-barres, composition, nutrition et préférences.','infos',h.info)+
 '<p>Seule la photo réduite est conservée sur cet appareil. Les informations sont à saisir.</p>'+
 btn('Enregistrer',()=>{
 const nom=val('designation'),q=Number(val('quantite')),unite=val('mesure'),info=val('infos')
 if(!photo||!nom||!nb(q)||!q||photo.length>150000)throw Error('Vérifie la photo, le nom et la quantité positive.')
 if(rows('habitudes').some(a=>a.id!==h.id&&normal(a.nom)===normal(nom)&&normal(a.info)===normal(info)&&a.q===q&&a.unite===unite))throw Error('Ce produit existe déjà.')
 const avant=s.habitudes.slice()
 put('habitudes',{nom,q,unite,info,photo},h.id)
 save()
 if($('status').textContent){s.habitudes=avant;throw Error('Enregistrement impossible. Vérifie le stockage disponible.')}
 render()
 },'habitudes.garder','primary')+(h.id?btn('Supprimer la fiche',()=>{if(confirm('Supprimer cette fiche et sa photo ? Les achats restent dans la liste.'))change(()=>del('habitudes',h.id))},'habitudes.supprimer'):''))
 const preview=$('apercu'),inputs=[$('camera'),$('galerie'),document.querySelector('[data-point="cuisine.habitudes.garder"]')]
 for(const el of inputs.slice(0,2))el.onchange=async()=>{
 if(!el.files.length)return
 inputs.forEach(e=>e.disabled=true)
 try{photo=await miniature(el.files[0]);preview.src=photo;preview.hidden=false}
 catch{alert('Photo illisible. Essaie une image JPEG ou PNG.')}
 finally{inputs.forEach(e=>e.disabled=false)}
 }
}

// MONIA V0.37 (point orange du 22/12 : « quand on clique sur la photo, ça ouvre la recette »)
function photoCliquable(r){return visuel(r).replace('<img ','<img data-voir-recette="'+esc(r.id)+'" title="Voir la recette" ').replace(/<div class=("vignette-plat[^"]*"|vignette-plat)/,'<div data-voir-recette="'+esc(r.id)+'" title="Voir la recette" class=$1')}
document.addEventListener('click',e=>{const x=e.target.closest&&e.target.closest('[data-voir-recette]');if(!x)return;const r=find('recettes',x.dataset.voirRecette);if(r)detail(r)})
