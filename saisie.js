function ingredient(line){
let l=line.trim().toLowerCase().replace(/^[-•*–]\s*/,'').replace(/(\d),(\d)/g,'$1.$2').replace(/\b(kilogrammes?|kilos?)\b/g,'kg').replace(/\bgrammes?\b/g,'g').replace(/\blitres?\b/g,'l').replace(/\bmillilitres?\b/g,'ml').replace(/\bcentilitres?\b/g,'cl').replace(/\boeuf/g,'œuf')
let m=l.match(/^(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|dl|l|pc|pièces?)?\b\s*(?:de\s+|d['’])?(.+)$/u)
let tail=l.match(/^(.+?)\s*[: ]\s*(\d+(?:\.\d+)?)\s*(kg|g|ml|cl|dl|l|pc|pièces?)?$/)
let [k,q,u]=tail?[tail[1],+tail[2],tail[3]]:m?[m[3],+m[1],m[2]]:[]
if(!k||!q||!k.trim()||/^[\d/.:]/.test(k.trim()))return null
return [k.trim(),q*({kg:1000,l:1000,dl:100,cl:10}[u]||1),['kg','g'].includes(u)?'g':['l','cl','dl','ml'].includes(u)?'ml':'pc']
}
function parseText(raw){
let n='',i=[],rest=[],steps=false,parts=raw.replace(/(pour \d+ personnes?)\s+(?=\d)/gi,'$1\n').replace(/(ingrédients?|préparation|instructions|étapes?)\s*[:：]/gi,'\n$1\n').split(/\n|;|,(?!\d)/)
for(let line of parts){let l=line.trim();if(!l)continue
if(/^(préparation|instructions|étapes?)$/i.test(l))steps=true
if(steps){rest.push(l);continue}
if(/^ingrédients?$/i.test(l))continue
let a=ingredient(l);if(a&&!/\b(min|minutes?|personnes?|pers|portions?)\b/i.test(l)){i.push(a);continue}
if(!n&&!/^\d/.test(l)&&!i.length&&!/^pour\s+\d/i.test(l))n=l.replace(/\s+pour\s+\d+.*$/i,'');else rest.push(l)}
return {n,i,d:rest.join('\n'),m:raw.match(/(\d+)\s*min/i)?.[1]||'',portions:raw.match(/(\d+)\s*(personnes?|pers|portions?)/i)?.[1]||4}}
function excerpts(text,query){
let words=[...new Set(query.toLowerCase().match(/[\p{L}]{4,}/gu)||[])],arr=[]
for(let j=0;j<text.length;j+=800){let t=text.slice(j,j+950);arr.push({t,weight:words.reduce((a,w)=>a+Number(t.toLowerCase().includes(w)),0)})}
return arr.sort((a,b)=>b.weight-a.weight).slice(0,2).map(x=>x.t)}
