"use strict";
{
/* ===== Outils ===== */
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const main=$("#main"),wait=ms=>new Promise(r=>setTimeout(r,ms));
const jour=(d=new Date())=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0");
const plus=n=>{const d=new Date();d.setDate(d.getDate()+n);return jour(d)};
const fr=s=>s.replace(/[KQRBN]/g,c=>({K:"R",Q:"D",R:"T",B:"F",N:"C"}[c]));
const uci=m=>m.from+m.to+(m.promotion||"");
const play=(c,u)=>c.move({from:u.slice(0,2),to:u.slice(2,4),promotion:u[4]});
const calme=matchMedia("(prefers-reduced-motion:reduce)");
const nb=(n,s,p)=>n+" "+(n>1?p||s+"s":s);
const bg=p=>`url("data:image/svg+xml,${encodeURIComponent(PIECES[p])}")`;
{const st=document.createElement("style");st.textContent=Object.keys(PIECES).map(p=>`.${p}{background-image:${bg(p)}!important}`).join("");document.head.append(st)}

/* ===== État et sauvegarde ===== */
const CLE="huitieme-rangee-1";
const neuf=()=>({n:0,lvl:null,pr:600,pn:0,hist:[],srs:{},vus:[],th:{},les:{},exam:{},fin:{},ouv:{},jours:{},err:[],parties:[],auj:null,jeu:null,pseudo:""});
let S=neuf();try{const x=JSON.parse(localStorage.getItem(CLE));if(x)S={...S,...x}}catch{}
let doc=null,lu=false,tm;
const local=()=>{try{localStorage.setItem(CLE,JSON.stringify(S))}catch{}};
const envoyer=async()=>{if(!doc||!lu)return;try{await doc.set({json:JSON.stringify(S),n:S.n})}catch{}};
const save=()=>{S.n++;local();clearTimeout(tm);tm=setTimeout(envoyer,1500)};
const lire=async()=>{if(!doc)return false;try{const s=await doc.get();if(!s.exists&&s.metadata?.fromCache)return false;
  if(s.exists){const x=s.data();if(x.n>S.n){S={...neuf(),...JSON.parse(x.json)};local();return true}}lu=true}catch{}return false};
const synchro=async()=>{try{const[db,user]=await Promise.all([window.claude?.use("db"),window.claude?.use("user")]);const id=await user?.id();if(!db||!id)return;
  doc=db.doc("data/users/"+id+"/progression");if(await lire()){lu=true;if(!occupe)route()}else if(lu&&S.n)envoyer()}catch{}};
addEventListener("visibilitychange",async()=>{if(document.hidden){if(lu){clearTimeout(tm);envoyer()}}else if(doc&&await lire()&&!occupe)route()});
let occupe=false; // vrai pendant un exercice entamé

const auj=()=>{if(S.auj?.d!==jour())S.auj={d:jour(),pz:0,ok:0,rev:0,les:0,jeu:0};return S.auj};
const actif=()=>{const j=jour();S.jours[j]=(S.jours[j]||0)+1};
const serie=()=>{let n=0,k=S.jours[jour()]?0:1;while(S.jours[plus(-k)]){n++;k++}return n};
const niv=()=>S.lvl??0,PAL=()=>PALIERS[niv()];

/* ===== Moteurs ===== */
const SF={w:null,etat:null,file:Promise.resolve(),cb:null,
  demarrer(){return this.etat??=new Promise(ok=>{let t=setTimeout(()=>ok(false),45000);
    try{const w=this.w=new Worker("stockfish-18-lite-single.js");w.onerror=()=>{clearTimeout(t);ok(false)};
      w.onmessage=e=>{const l=typeof e.data==="string"?e.data:"";if(l==="uciok")w.postMessage("isready");if(l==="readyok"){clearTimeout(t);ok(true)}this.cb?.(l)};w.postMessage("uci")}catch{clearTimeout(t);ok(false)}})},
  go(fen,o={}){const f=async()=>{if(o.stop?.())return null;if(!await this.demarrer())return null;if(o.stop?.())return null;
      return new Promise(r=>{const L=[];this.cb=l=>{const m=l.match(/multipv (\d+).* score (cp|mate) (-?\d+).* pv (.+)/);if(m&&!/bound/.test(l))L[m[1]-1]={cp:m[2]==="cp"?+m[3]:(+m[3]>0?1e5-+m[3]:-1e5-+m[3]),mat:m[2]==="mate"?+m[3]:null,pv:m[4].split(" ")};
          if(l.startsWith("bestmove")){this.cb=null;r({lignes:L.filter(Boolean),best:l.split(" ")[1]})}};
        const p=x=>this.w.postMessage(x);p("setoption name MultiPV value "+(o.mpv||1));p("setoption name UCI_LimitStrength value "+!!o.elo);if(o.elo)p("setoption name UCI_Elo value "+o.elo);
        p("position fen "+fen);p("go "+(o.depth?"depth "+o.depth:"movetime "+(o.ms||300)))})};
    return this.file=this.file.then(f,f)}};
const MINI={w:null,id:0,att:{},go(fen,o){return new Promise(r=>{if(!this.w){this.w=new Worker("mini.js");this.w.onmessage=e=>{this.att[e.data.id]?.(e.data);delete this.att[e.data.id]}}this.att[++this.id]=r;this.w.postMessage({id:this.id,fen,...o})})}};
const ADV=[[400,{d:1,q:0,bruit:330}],[600,{d:1,q:0,bruit:190}],[800,{d:2,q:0,bruit:170}],[1000,{d:2,q:1,bruit:95}],[1200,{d:2,q:3,bruit:45}],[1400,1400],[1600,1600],[1800,1800],[2000,2000],[2200,2200],[3000,0]];
const coupAdv=async(fen,lv)=>{const a=(ADV.find(x=>x[0]===lv)||ADV[0])[1];if(typeof a==="object")return(await MINI.go(fen,a)).best;const r=await SF.go(fen,a?{ms:500,elo:a}:{ms:900});return r?.best||(await MINI.go(fen,{d:2,q:4})).best};
const meilleur=async fen=>(await SF.go(fen,{ms:350}))?.best||(await MINI.go(fen,{d:2,q:4})).best;

/* ===== Échiquier ===== */
class Echiquier{
  constructor(el,o={}){this.el=el;this.o=o;this.cote=o.cote||"w";this.c=new Chess();this.libre=null;this.sel=null;el.className="board";el.setAttribute("role","group");el.setAttribute("aria-label","Échiquier");this.cases();
    el.addEventListener("pointerdown",e=>this.bas(e));el.addEventListener("click",e=>{if(e.detail===0)this.toucher(e.target.closest(".sq")?.dataset.s)});
    el.addEventListener("keydown",e=>{const d={ArrowLeft:-1,ArrowRight:1,ArrowUp:-8,ArrowDown:8}[e.key],b=e.target.closest(".sq");if(!d||!b)return;e.preventDefault();e.stopPropagation();$$(".sq",el)[$$(".sq",el).indexOf(b)+d]?.focus()})}
  cases(){const F=[..."abcdefgh"],R=[..."87654321"];if(this.cote==="b"){F.reverse();R.reverse()}
    this.el.innerHTML=R.map((r,y)=>F.map((f,x)=>`<button type="button" tabindex="${x+y?-1:0}" class="sq ${(x+y)%2?"d":""}" data-s="${f+r}">${y===7?`<b class="f">${f}</b>`:""}${x===0?`<b class="r">${r}</b>`:""}</button>`).join("")).join("")+'<svg class="arw" viewBox="0 0 8 8"></svg>';this.q={};$$(".sq",this.el).forEach(b=>this.q[b.dataset.s]=b)}
  tourner(c){this.cote=c||(this.cote==="w"?"b":"w");this.cases();this.dessin()}
  pos(fen,o={}){this.c=new Chess(fen,{skipValidation:true});this.last=o.last||null;this.fl=o.fl||[];this.sel=null;this.dessin(o.anim)}
  dessin(anim){const N={p:"pion",n:"cavalier",b:"fou",r:"tour",q:"dame",k:"roi"},t=this.c.turn(),chk=this.c.inCheck();
    for(const s in this.q){const b=this.q[s],p=this.c.get(s);$("i",b)?.remove();b.classList.remove("mv","last","sel","chk","hint","dot","cap","bad");
      if(p){const i=document.createElement("i");i.className=p.color+p.type;b.prepend(i);if(p.color===this.libre&&t===this.libre)b.classList.add("mv");if(chk&&p.type==="k"&&p.color===t)b.classList.add("chk")}
      b.setAttribute("aria-label",s+(p?", "+N[p.type]+(p.color==="w"?" blanc":" noir")+("rq".includes(p.type)?p.color==="w"?"he":"e":""):""))}
    if(this.last){const[a,z]=[this.last.slice(0,2),this.last.slice(2,4)];this.q[a].classList.add("last");this.q[z].classList.add("last");
      if(anim&&!calme.matches){const A=this.q[a],Z=this.q[z],i=$("i",Z);i?.animate([{transform:`translate(${A.offsetLeft-Z.offsetLeft}px,${A.offsetTop-Z.offsetTop}px)`},{transform:"none"}],{duration:170,easing:"ease-out"});Z.style.zIndex=4;setTimeout(()=>Z.style.zIndex="",180)}}
    this.fleches(this.fl)}
  xy(s){let x="abcdefgh".indexOf(s[0]),y=8-s[1];if(this.cote==="b"){x=7-x;y=7-y}return[x+.5,y+.5]}
  fleches(L=[]){this.fl=L;$(".arw",this.el).innerHTML=L.map(u=>{const[a,b]=this.xy(u.slice(0,2)),[c,d]=this.xy(u.slice(2,4)),n=Math.hypot(c-a,d-b),ux=(c-a)/n,uy=(d-b)/n,X=c-ux*.42,Y=d-uy*.42;return`<g fill="#22C55E" stroke="#22C55E" style="paint-order:stroke;filter:drop-shadow(0 0 .03px #111827)"><path d="M${a+ux*.25} ${b+uy*.25}L${X} ${Y}" stroke-width=".15"/><path stroke="none" d="M${c-ux*.08} ${d-uy*.08}L${X-uy*.24} ${Y+ux*.24}L${X+uy*.24} ${Y-ux*.24}Z"/></g>`}).join("")}
  jouer(u,o={}){const m=play(this.c,u);this.last=u;this.sel=null;this.fl=[];this.dessin(o.anim??true);return m}
  permettre(c){this.libre=c;this.sel=null;this.dessin()}
  choisir(s){this.sel=s;for(const k in this.q)this.q[k].classList.remove("sel","dot","cap");if(!s)return;this.q[s].classList.add("sel");for(const m of this.c.moves({square:s,verbose:true}))this.q[m.to].classList.add("dot",...(m.captured?["cap"]:[]))}
  sien(s){const p=this.c.get(s);return p&&p.color===this.libre&&this.c.turn()===this.libre}
  toucher(s){if(!s||!this.libre)return;if(this.sel&&this.sel!==s&&this.essai(this.sel,s))return;this.choisir(this.sien(s)&&this.sel!==s?s:null)}
  essai(a,z,glisse){const L=this.c.moves({square:a,verbose:true}).filter(m=>m.to===z);if(!L.length)return false;this.choisir(null);
    if(L[0].promotion)this.promo(L[0].color).then(p=>p&&this.o.coup?.(a+z+p,glisse));else this.o.coup?.(a+z,glisse);return true}
  promo(c){return new Promise(r=>{const d=document.createElement("div");d.className="promo";d.innerHTML=[["q","Dame"],["r","Tour"],["b","Fou"],["n","Cavalier"]].map(([p,n])=>`<button type="button" class="${c+p}" data-p="${p}" aria-label="${n}"></button>`).join("");this.el.append(d);d.onpointerdown=e=>e.stopPropagation();d.onclick=e=>{e.stopPropagation();d.remove();r(e.target.dataset.p)};$("button",d).focus()})}
  bas(e){const b=e.target.closest(".sq");if(!b||e.button>0||!this.libre)return;const s=b.dataset.s;
    if(!this.sien(s)){this.toucher(s);return}
    const deja=this.sel===s;this.choisir(s);const i=$("i",b),x0=e.clientX,y0=e.clientY,t=b.offsetWidth;let g=null;
    const mv=v=>{if(!g&&Math.hypot(v.clientX-x0,v.clientY-y0)<6)return;if(!g){g=document.createElement("div");g.className="ghost "+i.className;g.style.width=g.style.height=t+"px";document.body.append(g);i.style.opacity=.25}g.style.left=v.clientX-t/2+"px";g.style.top=v.clientY-t/2+"px"};
    const fin=v=>{removeEventListener("pointermove",mv);removeEventListener("pointerup",fin);removeEventListener("pointercancel",fin);i.style.opacity="";if(!g){if(deja)this.choisir(null);return}g.remove();
      const z=v.type==="pointerup"&&document.elementFromPoint(v.clientX,v.clientY)?.closest?.(".sq")?.dataset.s;if(z&&z!==s)this.essai(s,z,true)};
    addEventListener("pointermove",mv);addEventListener("pointerup",fin);addEventListener("pointercancel",fin)}
}

/* ===== Problèmes ===== */
let PZ=[],parId=new Map(),V=0;
const chargement=fetch("problemes.json").then(r=>r.json()).then(j=>{PZ=j.map(([id,fen,c,r,t])=>({id,fen,c:c.split(" "),r,t:t.split(" ")}));PZ.forEach(p=>parId.set(p.id,p))});
const tirer=(n,a,z,th,sauf=[])=>{const vus=new Set(S.vus),out=[],pris=new Set(sauf);
  for(let e=0;e<8&&out.length<n;e++){const L=PZ.filter(p=>p.r>=a-e*60&&p.r<=z+e*60&&!pris.has(p.id)&&(e>3||!vus.has(p.id))&&(!th||p.t.some(t=>th.includes(t))));
    while(out.length<n&&L.length){const p=L.splice(Math.random()*L.length|0,1)[0];pris.add(p.id);out.push(p)}}return out};
const revisions=()=>{const j=jour();return[...Object.entries(S.srs).filter(([id,v])=>v[0]<=j&&parId.has(id)).map(([id])=>parId.get(id)),...S.err.filter(e=>e.due<=j).map(e=>({...e,err:e}))]};
const DELAIS=[1,3,7,21,60];
const planifier=(p,ok)=>{if(p.err){const e=S.err.find(x=>x.fen===p.fen);if(!e)return;e.pas=ok?(e.pas||0)+1:0;e.due=plus(DELAIS[e.pas]||999);if(e.pas>=5)S.err=S.err.filter(x=>x!==e);return}
  const v=S.srs[p.id];if(!ok)S.srs[p.id]=[plus(1),0];else if(v){v[1]++;if(v[1]>=5)delete S.srs[p.id];else v[0]=plus(DELAIS[v[1]])}};
const elo=(r,ok)=>{const e=1/(1+10**((r-S.pr)/400)),K=S.pn<12?90:S.pn<40?36:20;S.pr=Math.max(300,Math.round(S.pr+K*(ok-e)));S.pn++;const j=jour(),h=S.hist.at(-1);if(h&&h[0]===j)h[1]=S.pr;else S.hist.push([j,S.pr]);if(S.hist.length>400)S.hist.shift()};

/* Série de problèmes. o: {el(stage .w), titre, items|suivant, n, note(bool classement), type, fin(res,pan)} */
class Serie{
  constructor(o){this.o=o;this.res=[];this.i=-1;this.v=V;o.el.innerHTML=`<div><div id="bd"></div></div><div class="col"><h1></h1><div class="pips" aria-hidden="true"></div><p class="msg" role="status"></p><div class="info"></div><div class="row act"></div><div class="sup col"></div></div>`;
    this.b=new Echiquier($("#bd",o.el),{coup:u=>this.coup(u)});this.p=o.el.lastElementChild;$("h1",this.p).textContent=o.titre;if(o.sup)$(".sup",this.p).innerHTML=o.sup;this.next()}
  get vif(){return this.v===V}
  dire(t,c=""){const m=$(".msg",this.p);m.textContent=t;m.className="msg "+c}
  act(L){const a=$(".act",this.p);a.replaceChildren(...L.map(([t,f,s])=>{const b=document.createElement("button");b.type="button";b.className="b"+(s?" s":"");b.textContent=t;b.onclick=f;return b}))}
  pips(){const n=this.o.n;$(".pips",this.p).innerHTML=n>1&&n<=20?Array.from({length:n},(_,k)=>`<span class="${this.res[k]===1?"o":""} ${k===this.i?"c":""}">${this.res[k]==null?"":this.res[k]===1?"✓":"✕"}</span>`).join(""):""}
  async next(){this.i++;const z=this.z=this.o.suivant?this.o.suivant(this):this.o.items[this.i];if(!z||this.o.n&&this.i>=this.o.n)return this.fin();
    this.faute=false;this.aide=0;this.clos=false;this.k=z.err?0:1;const c=new Chess(z.fen),t=c.turn();this.moi=z.err?t:t==="w"?"b":"w";this.pips();$(".info",this.p).innerHTML="";
    this.b.libre=null;this.b.cote=this.moi;this.b.cases();this.b.pos(z.fen);const i=this.i;this.dire(z.err?"Une position de tes parties.":"L'adversaire joue…");this.act([]);
    if(!z.err){await wait(550);if(!this.vif||this.i!==i)return;this.b.jouer(z.c[0])}
    this.attendre()}
  attendre(){const z=this.z,mt=z.t?.find(t=>/^mateIn\d/.test(t)),cote=this.moi==="w"?"Trait aux blancs.":"Trait aux noirs.";this.b.permettre(this.moi);
    if(!this.faute&&!this.aide)this.dire(cote+" "+(z.err?`Tu avais joué ${fr(z.joue)}. Trouve mieux.`:this.k>1?"Continue.":mt&&this.o.mat!==false?`Mat en ${mt.slice(-1)}.`:"Trouve le meilleur coup."));
    this.act([["Indice",()=>this.indice(),1],["Voir la solution",()=>this.solution(),1]])}
  indice(){this.aide++;this.faute=true;const u=this.sol();this.b.q[u.slice(0,2)].classList.add("hint");if(this.aide>1)this.b.fleches([u]);this.dire(this.aide>1?"Voici le coup. Joue-le.":"La pièce à jouer est entourée.")}
  sol(){return this.z.err?this.z.best:this.z.c[this.k]}
  async coup(u){if(this.clos)return;const z=this.z;let ok=u===this.sol()||z.err&&z.ok?.includes(u);
    if(!ok&&!z.err){const c=new Chess(this.b.c.fen());play(c,u);ok=c.isCheckmate()}
    occupe=true;
    if(!ok){this.faute=true;const f=this.b.c.fen(),l=this.b.last;this.b.jouer(u);this.b.q[u.slice(2,4)].classList.add("bad");this.b.libre=null;this.dire(`${this.nom(f,u)} n'est pas le bon coup. Cherche encore.`,"ko");await wait(700);if(!this.vif||this.clos)return;this.b.pos(f,{last:l});this.b.permettre(this.moi);return}
    this.b.jouer(u);if(z.err||++this.k>=z.c.length||this.b.c.isCheckmate())return this.clore();
    this.b.libre=null;this.dire("Oui.","ok");await wait(380);if(!this.vif||this.clos)return;this.b.jouer(z.c[this.k++]);this.attendre()}
  nom(f,u){const c=new Chess(f);return fr(play(c,u).san)}
  async solution(){if(this.clos)return;this.faute=true;this.clos=true;this.act([]);this.b.permettre(null);if(this.z.err)this.b.jouer(this.sol());else{for(;this.k<this.z.c.length;this.k++){this.b.jouer(this.z.c[this.k]);await wait(750);if(!this.vif)return}}this.clore()}
  clore(){this.clos=true;this.b.permettre(null);const z=this.z,ok=this.faute?0:1;this.res[this.i]=ok;const av=S.pr;
    if(!z.err){S.vus.push(z.id);if(S.vus.length>5000)S.vus.shift();for(const t of z.t)if(THEMES[t]){const a=S.th[t]??=[0,0];a[0]+=ok;a[1]++}if(this.o.note)elo(z.r,ok)}
    planifier(z,ok);const a=auj();a.pz++;a.ok+=ok;if(this.o.type==="rev")a.rev++;actif();save();this.pips();
    this.dire(ok?"Résolu.":"À revoir : ce problème reviendra demain.",ok?"ok":"ko");
    const th=(z.t||[]).filter(t=>THEMES[t]).slice(0,3),d=S.pr-av;
    const c=new Chess(z.fen),L=[];(z.err?[z.best]:z.c).forEach(u=>{const n=c.moveNumber(),w=c.turn()==="w",m=play(c,u);L.push((w?n+". ":L.length?"":n+"… ")+fr(m.san))});
    $(".info",this.p).innerHTML=`<div class="col" style="gap:8px"><p><strong>${L.join(" ")}</strong></p>${th.map(t=>`<p><strong>${THEMES[t][0]}.</strong> ${THEMES[t][1]}</p>`).join("")}${z.r?`<p>Problème classé ${z.r}.${this.o.note?` Ton niveau en problèmes : ${S.pr} (${d>=0?"+":"−"}${Math.abs(d)}).`:""} <a href="https://lichess.org/training/${encodeURIComponent(z.id)}">Voir sur Lichess</a></p>`:""}</div>`;
    const der=this.o.n&&this.i+1>=this.o.n;this.act([[der?"Voir le bilan":"Suivant",()=>this.next()],["Revoir",()=>this.revoir(),1]]);$(".act .b",this.p).focus({preventScroll:true});this.o.apres?.(this)}
  async revoir(){const z=this.z,i=this.i;this.b.pos(z.fen);for(const u of z.err?[z.best]:z.c){await wait(750);if(!this.vif||this.i!==i)return;this.b.jouer(u)}}
  fin(){occupe=false;const n=this.res.length,ok=this.res.filter(x=>x===1).length;this.i=n;this.pips();this.b.permettre(null);$(".info",this.p).innerHTML="";this.act([]);this.dire(n?`${nb(ok,"réussi","réussis")} sur ${n}.`:"Rien à faire ici pour le moment.");this.o.fin?.({ok,n},this)}
}

/* ===== Vues ===== */
const stage=(apres="")=>{main.innerHTML=`<section class="stage"><div class="w" id="st"></div></section>${apres}`;return $("#st")};
const lecSuiv=()=>{const o=[...PALIERS.slice(niv()),...PALIERS.slice(0,niv())];for(const p of o){const l=LECONS.find(l=>l.p===p.id&&!S.les[l.id]);if(l)return l}return LECONS[0]};
const choixNiveau=`<label for="depart">Mon niveau de départ<select id="depart">${PALIERS.map((p,i)=>`<option value="${i}">${p.id==="p9"?"2000 et plus":p.de+" à "+p.a} : ${p.nom}</option>`).join("")}</select></label>`;
const definir=i=>{S.lvl=i;if(S.pn<12)S.pr=Math.round((PALIERS[i].pz[0]+PALIERS[i].pz[1])/2);save()};

const VUES={
jour(){
  if(S.lvl===null){const s=stage(`<section class="band"><div class="w col"><h2>Comment ça marche</h2><ul class="pts"><li>Neuf paliers, de 400 à plus de 2000, avec ${LECONS.length} leçons : une explication, un exemple à dérouler, puis une pratique.</li><li>Chaque problème raté revient après 1, 3, 7, 21, puis 60 jours, jusqu'à ce qu'il soit acquis.</li><li>Tes propres parties deviennent des exercices : colle un PGN dans l'onglet Analyse.</li></ul></div></section>`);
    s.innerHTML=`<div><div id="bd"></div></div><div class="col"><h1>Des échecs, un palier à la fois</h1><p>Choisis ton niveau de départ, ou laisse douze problèmes le situer. Tu pourras le changer à tout moment.</p>${choixNiveau}<div class="row"><button class="b" id="go" type="button">Commencer</button><button class="b s" id="test" type="button">Test de niveau</button></div></div>`;
    const b=new Echiquier($("#bd"));b.pos("r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4");$("#go").onclick=()=>{definir(+$("#depart").value);route()};$("#test").onclick=()=>test();return}
  const a=auj(),rev=revisions().length,l=lecSuiv(),reste=Math.max(0,10-a.pz+a.rev);
  const pl=(f,h,t,d)=>`<li><a href="#${h}"><span class="k ${f?"on":""}">${f?"✓":""}</span><strong>${t}</strong><span>${d}</span></a></li>`;
  const plan=()=>`<h2>Séance du jour</h2><ul class="plan">${pl(!revisions().length,"revision","Révisions",revisions().length||"à jour")}${pl(auj().pz-auj().rev>=10,"jour","10 problèmes",Math.min(10,auj().pz-auj().rev)+" / 10")}${pl(auj().les>0,"lecon-"+l.id,esc(l.t),"leçon")}${pl(auj().jeu>0,"jouer","Une partie","à analyser ensuite")}</ul>`;
  const st=stage(`<section class="band"><div class="w kpi"><div><span class="num">${S.pr}</span><span class="mut">niveau en problèmes</span></div><div><span class="num">${serie()}</span><span class="mut">${serie()>1?"jours":"jour"} de suite</span></div><div><span class="num">${PAL().id==="p9"?"2000+":PAL().de+"–"+PAL().a}</span><span class="mut">palier : ${PAL().nom}</span></div><div><span class="num">${Object.keys(S.les).length} / ${LECONS.length}</span><span class="mut">leçons validées</span></div></div></section>`);
  new Serie({el:st,titre:"Problèmes du jour",note:1,sup:plan(),n:reste||undefined,suivant:s=>tirer(1,S.pr-90,S.pr+90)[0],apres:s=>$(".sup",s.p).innerHTML=plan(),fin:(r,s)=>{s.dire("Les dix problèmes du jour sont faits.","ok");s.act([["Continuer en tactique",()=>location.hash="tactique"]])}})},

parcours(){main.innerHTML=`<section class="stage"><div class="w" style="grid-template-columns:minmax(0,1fr)"><div class="col"><h1>Le parcours, de 400 à 2000 et plus</h1><p>Avance rangée par rangée, comme un pion. Un palier est validé par un examen de dix problèmes, à réussir à 7 sur 10. Rien n'est verrouillé.</p><button type="button" class="b" id="ici" style="justify-self:start">Aller à mon palier</button></div></div></section><section class="band"><div class="w"><div class="ranks">${PALIERS.map((p,i)=>`<div class="pal" ${i===niv()?'id="moi"':""}><div class="n">${i===niv()?PIECES.wp:""}<span>${p.de}${p.id==="p9"?"+":""}</span></div><div class="col"><div><h2>${p.nom}</h2><p>${p.but}</p></div><div class="chips">${LECONS.filter(l=>l.p===p.id).map(l=>`<a class="chip ${S.les[l.id]?"on":""}" href="#lecon-${l.id}">${l.t}</a>`).join("")}</div><p class="mut">En partie : ${p.jeu}</p><div class="row"><a class="chip ${S.exam[p.id]>=7?"on":""}" href="#examen-${p.id}">Examen${S.exam[p.id]!=null?" : "+S.exam[p.id]+" / 10":""}</a>${i===niv()?"<strong>Palier actuel</strong>":`<button type="button" class="chip" data-i="${i}">En faire mon palier</button>`}</div></div></div>`).reverse().join("")}</div></div></section>`;
  $("#ici").onclick=()=>$("#moi").scrollIntoView({behavior:calme.matches?"auto":"smooth"});
  $$("[data-i]").forEach(b=>b.onclick=()=>{S.lvl=+b.dataset.i;save();route()})},

examen(id){const p=PALIERS.find(p=>p.id===id);if(!p)return VUES.parcours();new Serie({el:stage(),titre:"Examen : "+p.nom,n:10,mat:false,items:tirer(10,...p.pz),fin:(r,s)=>{S.exam[id]=Math.max(S.exam[id]||0,r.ok);const ok=r.ok>=7,i=PALIERS.indexOf(p);if(ok&&niv()===i&&i<8)S.lvl=i+1;save();s.dire(`${r.ok} sur 10. `+(ok?"Palier validé.":"Il en faut 7. Reprends les leçons du palier, puis reviens."),ok?"ok":"ko");s.act([["Retour au parcours",()=>location.hash="parcours"]])}})},

lecon(id){const l=LECONS.find(x=>x.id===id);if(!l)return VUES.parcours();const p=PALIERS.find(x=>x.id===l.p),st=stage(`<section class="band"><div class="w col"><h2>À retenir</h2><ul class="pts">${l.x.map(t=>`<li>${t}</li>`).join("")}</ul></div></section>`);
  let fen,cs,notes,intro,cote="w",ex=null;
  if(Array.isArray(l.d)){ex=PZ.filter(z=>z.t.includes(l.d[1])).reduce((a,z)=>Math.abs(z.r-l.d[2])+z.c.length*8<Math.abs(a.r-l.d[2])+a.c.length*8?z:a);fen=ex.fen;const c=new Chess(fen);cote=c.turn()==="w"?"b":"w";cs=ex.c.map(u=>play(c,u).san);intro="Exemple tiré d'une vraie partie. L'adversaire vient jouer un premier coup : cherche la réponse avant d'avancer.";notes=cs.map((_,i)=>i?i%2?"Le coup à trouver.":"La réponse adverse.":"Le coup qui permet la combinaison.")}
  else{fen=l.d.fen||new Chess().fen();cs=l.d.m.map(m=>m[0]);notes=l.d.m.map(m=>m[1]);intro=l.d.c;if(/ b /.test(fen)&&l.id==="philidor")cote="b"}
  const c=new Chess(fen),F=[fen],U=[],N=[];for(const m of cs){const n=c.moveNumber(),w=c.turn()==="w",r=c.move(m);U.push(uci(r));N.push(n+(w?". ":"… ")+fr(r.san));F.push(c.fen())}
  st.innerHTML=`<div><div id="bd"></div></div><div class="col"><p><a href="#parcours" style="color:inherit">${p.de} à ${p.a} : ${p.nom}</a></p><h1>${l.t}</h1><p class="msg" role="status"></p><div class="row"><button type="button" class="b s" id="av" aria-label="Coup précédent">←</button><button type="button" class="b s" id="ap">Coup suivant →</button></div><button type="button" class="b" id="pr" style="justify-self:start">Passer à la pratique</button></div>`;
  const b=new Echiquier($("#bd"),{cote});let k=0;const v=V;
  const voir=an=>{b.pos(F[k],{last:k?U[k-1]:null,anim:an});$(".msg").textContent=k?N[k-1]+" : "+notes[k-1]:intro;$("#av").disabled=!k;$("#ap").disabled=k>=U.length};
  $("#av").onclick=()=>{if(k)k--;voir()};$("#ap").onclick=()=>{if(k<U.length)k++;voir(true)};if(!U.length)$("#av").parentNode.hidden=true;voir();
  const valide=n=>{if(!S.les[id])S.les[id]=n;auj().les++;actif();save()};
  const suite=s=>{const x=lecSuiv();return[["Leçon suivante : "+x.t,()=>location.hash="lecon-"+x.id],["Parcours",()=>location.hash="parcours",1]]};
  $("#pr").onclick=()=>{V++;scrollTo(0,0);const[t,x]=l.pr;if(t==="puz")new Serie({el:st,titre:l.t,n:5,items:tirer(5,...p.pz,x,ex?[ex.id]:[]),fin:(r,s)=>{const ok=r.ok>=3;if(ok)valide(r.ok);s.dire(`${r.ok} sur 5. `+(ok?"Leçon validée.":"Il en faut 3. Relis les points clés et recommence."),ok?"ok":"ko");s.act([...(ok?suite():[["Recommencer",()=>route()]])])}});
    else if(t==="end")finale(FINALES.find(f=>f.id===x),st,()=>{valide(1);return suite()});else if(t==="open")reciter(OUVERTURES.find(o=>o.id===x),st,()=>{valide(1);return suite()});
    else if(t==="coord")coord(st,()=>{valide(1);return suite()});else quiz(x,l,st,b,F,()=>{valide(1);return suite()})}},

revision(){const L=revisions();new Serie({el:stage(),titre:"Révisions",type:"rev",n:Math.min(15,L.length)||0,items:L.slice(0,15),fin:(r,s)=>{s.dire(r.n?`${r.ok} sur ${r.n}. Les réussites reviendront plus tard, les ratés demain.`:"Aucune révision aujourd'hui. Les problèmes ratés arriveront ici.");s.act([["Retour à la séance",()=>location.hash="jour"]])}})},

tactique(){const T=["mateIn1","mateIn2","mateIn3","fork","pin","skewer","discoveredAttack","hangingPiece","trappedPiece","deflection","attraction","sacrifice","backRankMate","kingsideAttack","promotion","quietMove","defensiveMove","intermezzo","clearance","pawnEndgame","rookEndgame"];
  const st=stage(`<section class="band"><div class="w col"><h2>Travailler un thème</h2><p class="mut">Le pourcentage indique tes réussites sur ce thème. Le classement n'est pas modifié, puisque le thème est annoncé.</p><div class="chips">${T.map(t=>`<button type="button" class="chip" data-t="${t}">${THEMES[t][0]}${S.th[t]?.[1]?` <span class="mut">${Math.round(100*S.th[t][0]/S.th[t][1])} %</span>`:""}</button>`).join("")}</div><h2 style="margin-top:18px">Autres séries</h2><div class="row"><a class="chip" href="#revision">Révisions : ${revisions().length}</a><button type="button" class="chip" id="surv">Survie : trois erreurs et c'est fini</button><button type="button" class="chip" id="test">Test de niveau</button></div></div></section>`);
  const lib=()=>{V++;occupe=false;new Serie({el:st,titre:"Problèmes à ton niveau",note:1,suivant:()=>tirer(1,S.pr-90,S.pr+90)[0]})};lib();
  $$("[data-t]").forEach(b=>b.onclick=()=>{V++;$$(".chip.sel").forEach(x=>x.classList.remove("sel"));b.classList.add("sel");scrollTo(0,0);new Serie({el:st,titre:THEMES[b.dataset.t][0],mat:true,suivant:()=>tirer(1,S.pr-150,S.pr+100,[b.dataset.t])[0]})});
  $("#surv").onclick=()=>{V++;scrollTo(0,0);let e=0;new Serie({el:st,titre:"Survie",suivant:s=>{if(s.res.filter(x=>x===0).length>=3)return null;return tirer(1,400+s.i*55,480+s.i*55)[0]},apres:s=>{const f=s.res.filter(x=>x===0).length;$(".sup",s.p).innerHTML=`<p>Résolus : <strong>${s.res.filter(x=>x).length}</strong>. Erreurs : <strong>${f} / 3</strong>.</p>`},fin:(r,s)=>{const rec=Math.max(S.surv||0,r.ok);S.surv=rec;save();s.dire(`${nb(r.ok,"problème résolu","problèmes résolus")}. Record : ${rec}.`,"ok");s.act([["Recommencer",()=>$("#surv").click()]])}})};
  $("#test").onclick=test},

ouvertures(){main.innerHTML=`<section class="stage"><div class="w" style="grid-template-columns:minmax(0,1fr)"><div class="col"><h1>Un répertoire court, à comprendre</h1><p>Découvre la ligne et ses idées, puis récite-la. En dessous de 1200, une ouverture blanche et une défense par premier coup adverse suffisent largement.</p></div></div></section><section class="band"><div class="w col">${[["w","Avec les blancs"],["b","Avec les noirs"]].map(([c,t])=>`<h2>${t}</h2><div class="cards">${OUVERTURES.filter(o=>o.cote===c).map(o=>`<a href="#ouverture-${o.id}"><h3>${o.t}</h3><span>${o.x}</span><span class="mut">${S.ouv[o.id]?S.ouv[o.id][0]?"Récitée sans faute":"Déjà travaillée":"À découvrir"}</span></a>`).join("")}</div>`).join("")}</div></section>`},
ouverture(id){const o=OUVERTURES.find(o=>o.id===id);if(!o)return VUES.ouvertures();const st=stage(`<section class="band"><div class="w col"><h2>Les plans après l'ouverture</h2><ul class="pts">${o.plans.map(p=>`<li>${p}</li>`).join("")}</ul></div></section>`),c=new Chess(),L=o.c.split(" "),F=[c.fen()],U=[],N=[];for(const m of L){const n=c.moveNumber(),w=c.turn()==="w",r=c.move(m);U.push(uci(r));N.push(n+(w?". ":"… ")+fr(r.san));F.push(c.fen())}
  st.innerHTML=`<div><div id="bd"></div></div><div class="col"><h1>${o.t}</h1><p>${o.x}</p><p class="msg" role="status"></p><div class="row"><button type="button" class="b s" id="av" aria-label="Coup précédent">←</button><button type="button" class="b s" id="ap">Coup suivant →</button></div><div class="mvs"></div><button type="button" class="b" id="pr" style="justify-self:start">Réciter la ligne</button></div>`;
  const b=new Echiquier($("#bd"),{cote:o.cote});let k=0;const voir=an=>{b.pos(F[k],{last:k?U[k-1]:null,anim:an});$(".msg").textContent=k?N[k-1]+(o.n[L[k-1]]?" : "+o.n[L[k-1]]:""):"Avance coup par coup.";$("#av").disabled=!k;$("#ap").disabled=k>=U.length;$(".mvs").innerHTML=N.map((n,i)=>`<button type="button" data-k="${i+1}" ${i+1===k?'aria-current="true"':""}>${i%2?n.split("… ")[1]:n}</button>`).join("");$$(".mvs button").forEach(x=>x.onclick=()=>{k=+x.dataset.k;voir()})};
  $("#av").onclick=()=>{k--;voir()};$("#ap").onclick=()=>{k++;voir(true)};voir();$("#pr").onclick=()=>{V++;reciter(o,st,()=>[["Toutes les ouvertures",()=>location.hash="ouvertures",1]])}},

finales(){main.innerHTML=`<section class="stage"><div class="w" style="grid-template-columns:minmax(0,1fr)"><div class="col"><h1>Les finales à savoir jouer les yeux fermés</h1><p>Le moteur défend, ou attaque, de son mieux. Tu dois obtenir le résultat théorique.</p></div></div></section><section class="band"><div class="w"><div class="cards">${FINALES.map(f=>`<a href="#finale-${f.id}"><h3>${f.t}</h3><span>${f.x}</span><span class="mut">Dès ${f.niv} · ${S.fin[f.id]?"réussie "+S.fin[f.id]+" fois":"à faire"}</span></a>`).join("")}</div></div></section>`},
finale(id){const f=FINALES.find(f=>f.id===id);if(!f)return VUES.finales();finale(f,stage(),()=>[["Toutes les finales",()=>location.hash="finales",1]])},

jouer(){const st=stage();if(!S.jeu){const def=ADV.reduce((a,x)=>Math.abs(x[0]-(PAL().de+100))<Math.abs(a-(PAL().de+100))?x[0]:a,400);
    st.innerHTML=`<div><div id="bd"></div></div><div class="col"><h1>Jouer contre le moteur</h1><label for="lv">Force de l'adversaire<select id="lv">${ADV.map(([l])=>`<option value="${l}" ${l===def?"selected":""}>${l===3000?"Stockfish sans limite":"Environ "+l}</option>`).join("")}</select></label><label for="cl">Ma couleur<select id="cl"><option value="w">Blancs</option><option value="b">Noirs</option><option value="h">Au hasard</option></select></label><button type="button" class="b" id="go" style="justify-self:start">Commencer la partie</button><p>À partir de 1400, c'est Stockfish réglé sur ce classement. En dessous, un petit moteur maison qui se trompe volontairement : sa force est une estimation, non mesurée.</p></div>`;
    new Echiquier($("#bd")).pos(new Chess().fen());$("#go").onclick=()=>{let c=$("#cl").value;if(c==="h")c=Math.random()<.5?"w":"b";S.jeu={lv:+$("#lv").value,c,u:[]};save();route()};return}
  const J=S.jeu,v=V,c=new Chess();J.u.forEach(u=>play(c,u));
  st.innerHTML=`<div><div id="bd"></div></div><div class="col"><h1>${J.lv===3000?"Stockfish":"Adversaire à "+J.lv}</h1><p class="msg" role="status"></p><div class="mvs"></div><div class="row act"></div></div>`;
  const b=new Echiquier($("#bd"),{cote:J.c,coup:u=>{b.jouer(u);J.u.push(u);save();tour()}});b.pos(c.fen(),{last:J.u.at(-1)});
  const liste=()=>{const d=new Chess();$(".mvs").innerHTML=J.u.map((u,i)=>`${i%2?"":`<span>${i/2+1}.</span>`}<button type="button" tabindex="-1">${fr(play(d,u).san)}</button>`).join("")||"<span>La liste des coups s'affichera ici.</span>";$(".mvs").scrollTop=1e5;return d};
  const act=L=>$(".act").replaceChildren(...L.map(([t,f,s])=>{const x=document.createElement("button");x.type="button";x.className="b"+(s?" s":"");x.textContent=t;x.onclick=f;return x}));
  const finir=(r,t)=>{occupe=false;b.permettre(null);const d=liste();S.parties.unshift({d:jour(),lv:J.lv,c:J.c,r,pgn:d.pgn()});S.parties.length=Math.min(S.parties.length,40);S.jeu=null;auj().jeu++;actif();save();$(".msg").textContent=t;act([["Analyser cette partie",()=>{enAttente={pgn:S.parties[0].pgn,c:J.c};location.hash="analyse"}],["Nouvelle partie",()=>route(),1]])};
  const base=()=>act([["Reprendre",()=>{if(b.c.turn()!==J.c||J.u.length<2)return;J.u.splice(-2);save();const d=new Chess();J.u.forEach(u=>play(d,u));b.pos(d.fen(),{last:J.u.at(-1)});tour()},1],["Tourner",()=>b.tourner(),1],["Abandonner",()=>act([["Confirmer l'abandon",()=>finir(0,"Partie abandonnée.")],["Continuer",base,1]]),1]]);
  const tour=async()=>{const d=liste();if(d.isGameOver()){const m=d.isCheckmate();return finir(m?d.turn()===J.c?0:1:.5,m?d.turn()===J.c?"Mat. L'adversaire gagne.":"Mat. Tu gagnes.":d.isStalemate()?"Pat : partie nulle.":"Partie nulle.")}
    occupe=J.u.length>0;if(d.turn()===J.c){b.permettre(J.c);$(".msg").textContent=(d.inCheck()?"Échec. ":"")+"À toi de jouer.";return}
    b.permettre(null);$(".msg").textContent=J.lv>=1400&&!SF.w?"Chargement de Stockfish (7 Mo)…":"L'adversaire réfléchit…";const n=J.u.length,[u]=await Promise.all([coupAdv(d.fen(),J.lv),wait(350)]);if(v!==V||J.u.length!==n)return;b.jouer(u);J.u.push(u);save();tour()};
  base();tour()},

analyse(){const st=stage(`<section class="band"><div class="w col" id="an"></div></section>`),P=enAttente;enAttente=null;
  st.innerHTML=`<div><div id="bd"></div></div><div class="col" id="pa"><h1>Tes erreurs deviennent tes exercices</h1><p>Colle le PGN d'une partie. Sur Chess.com : ouvre la partie, Partager, puis PGN.</p><label for="pgn">PGN<textarea id="pgn" rows="5" spellcheck="false"></textarea></label><label for="ps">Mon pseudo dans le PGN<input id="ps" autocomplete="off" value="${esc(S.pseudo)}"></label><label for="cl">Ma couleur<select id="cl"><option value="">Selon le pseudo</option><option value="w">Blancs</option><option value="b">Noirs</option></select></label><button type="button" class="b" id="go" style="justify-self:start">Analyser</button><p class="msg" role="status"></p></div>`;
  const b=new Echiquier($("#bd"));b.pos(new Chess().fen());
  $("#an").innerHTML=S.parties.length?`<h2>Mes parties jouées ici</h2><div class="chips">${S.parties.slice(0,12).map((p,i)=>`<button type="button" class="chip" data-g="${i}">${p.d.split("-").reverse().slice(0,2).join("/")} · ${p.lv===3000?"Stockfish":p.lv} · ${p.r===1?"gagnée":p.r?"nulle":"perdue"}</button>`).join("")}</div>`:"";
  $$("[data-g]").forEach(x=>x.onclick=()=>{const p=S.parties[x.dataset.g];$("#pgn").value=p.pgn;$("#cl").value=p.c;scrollTo(0,0);$("#go").click()});
  $("#go").onclick=async()=>{const c=new Chess(),m=$(".msg");let t=$("#pgn").value.trim().replace(/\{[^}]*\}/g,"");if(!t){m.textContent="Colle d'abord un PGN.";return}
    try{c.loadPgn(t)}catch{m.textContent="Ce PGN n'est pas lisible. Copie-le en entier, avec les coups en notation anglaise (N, B, R, Q, K).";return}
    if(!c.history().length){m.textContent="Aucun coup trouvé dans ce PGN.";return}
    S.pseudo=$("#ps").value.trim();save();const h=c.getHeaders?.()||{};let moi=$("#cl").value;if(!moi&&S.pseudo)moi=(h.White||"").toLowerCase()===S.pseudo.toLowerCase()?"w":(h.Black||"").toLowerCase()===S.pseudo.toLowerCase()?"b":"";
    if(!moi){m.textContent="Indique ta couleur : ton pseudo n'est pas dans le PGN.";return}
    analyser(c,moi,h,st)};
  if(P){$("#pgn").value=P.pgn;$("#cl").value=P.c;$("#go").click()}},

progres(){const th=Object.entries(S.th).filter(([,v])=>v[1]>=4).map(([t,v])=>[t,v[0]/v[1],v]).sort((a,b)=>a[1]-b[1]);
  main.innerHTML=`<section class="stage"><div class="w" style="grid-template-columns:minmax(0,1fr)"><div class="col"><h1>Mes progrès</h1><div class="kpi"><div><span class="num">${S.pr}</span><span>niveau en problèmes</span></div><div><span class="num">${S.vus.length}</span><span>problèmes faits</span></div><div><span class="num">${serie()}</span><span>${serie()>1?"jours":"jour"} de suite</span></div><div><span class="num">${Object.keys(S.les).length} / ${LECONS.length}</span><span>leçons</span></div><div><span class="num">${Object.values(S.exam).filter(x=>x>=7).length} / 9</span><span>paliers validés</span></div></div><svg id="gr" width="100%" height="220" role="img" aria-label="Évolution du niveau en problèmes"></svg></div></div></section>
  <section class="band"><div class="w col"><h2>Mes thèmes, du plus faible au plus solide</h2>${th.length?`<div>${th.map(([t,r,v])=>`<div class="bar"><strong>${THEMES[t][0]}</strong><u><i style="width:${Math.round(r*100)}%"></i></u><span>${Math.round(r*100)} % <span class="mut">(${v[1]})</span></span></div>`).join("")}</div>`:"<p class='mut'>Il faut au moins quatre problèmes par thème pour afficher un taux de réussite.</p>"}
  <h2 style="margin-top:18px">Mes quatre dernières semaines</h2><div class="days">${Array.from({length:28},(_,i)=>{const d=plus(i-27),n=S.jours[d]||0;return`<i class="${n>9?"z":n?"a":""}" title="${d} : ${n}"></i>`}).join("")}</div>
  <h2 style="margin-top:18px">Ce que mesure ce chiffre</h2><p>Le niveau en problèmes se compare au classement des problèmes Lichess, pas à ton Elo en partie. Les deux échelles sont différentes : il sert à choisir des problèmes adaptés et à suivre ta tendance. Ton vrai Elo reste celui de tes parties.</p>
  <details><summary>Réglages</summary><div class="col">${choixNiveau}<div class="row"><button type="button" class="b" id="ch">Changer de palier</button><button type="button" class="b s" id="rz">Tout effacer</button></div><h3>Transférer ma progression</h3><p>Copie ta progression ici, puis colle-la dans ce même champ sur l'autre appareil ou l'autre version de l'application.</p><label for="tr">Progression à importer<textarea id="tr" rows="3" spellcheck="false"></textarea></label><div class="row"><button type="button" class="b s" id="cop">Copier ma progression</button><button type="button" class="b s" id="imp">Importer et remplacer</button></div><p id="trm" role="status"></p></div></details></div></section>`;
  $("#depart").value=niv();$("#ch").onclick=()=>{S.lvl=+$("#depart").value;save();location.hash="parcours"};$("#rz").onclick=e=>{if(e.target.dataset.ok){const n=S.n;S=neuf();S.n=n;save();location.hash="jour";route()}else{e.target.dataset.ok=1;e.target.textContent="Confirmer : effacer toute ma progression"}};
  $("#cop").onclick=async()=>{const t=JSON.stringify(S);try{await navigator.clipboard.writeText(t);$("#trm").textContent="Progression copiée."}catch{$("#tr").value=t;$("#tr").select();$("#trm").textContent="Copie automatique refusée : le texte est sélectionné, copie-le à la main."}};
  $("#imp").onclick=()=>{let x;try{x=JSON.parse($("#tr").value)}catch{}const D=neuf(),bon=x&&typeof x==="object"&&["pr","n"].every(k=>Number.isFinite(x[k]))&&Object.keys(D).every(k=>x[k]==null||D[k]===null||Array.isArray(D[k])===Array.isArray(x[k])&&typeof D[k]===typeof x[k]);
    if(!bon){$("#trm").textContent="Ce texte n'est pas une progression valide. Rien n'a changé.";return}const n=Math.max(S.n,x.n);S=D;for(const k of [...Object.keys(D),"surv"])if(x[k]!=null)S[k]=x[k];S.n=n;save();location.hash="jour"};
  const g=$("#gr"),H=S.hist;const dess=()=>{const W=g.clientWidth;if(!W)return;if(H.length<2){g.setAttribute("height",40);g.innerHTML=`<text x="0" y="30" fill="var(--text-primary)">La courbe apparaîtra après deux jours d'entraînement.</text>`;return}
    const ys=H.map(h=>h[1]),a=Math.floor((Math.min(...ys)-30)/100)*100,z=Math.ceil((Math.max(...ys)+30)/100)*100,X=i=>46+i*(W-60)/(H.length-1),Y=v=>195-(v-a)*180/(z-a),pas=(z-a)>600?200:100;let s="";for(let v=a;v<=z;v+=pas)s+=`<path d="M46 ${Y(v)}H${W}" stroke="var(--text-primary)" opacity=".2"/><text x="0" y="${Y(v)+4}" fill="var(--text-primary)" font-size="13">${v}</text>`;
    const d=x=>x.split("-").reverse().slice(0,2).join("/");g.innerHTML=s+`<path d="M${H.map((h,i)=>X(i)+" "+Y(h[1])).join("L")}" fill="none" stroke="var(--accent)" stroke-width="3"/><circle cx="${X(H.length-1)}" cy="${Y(ys.at(-1))}" r="6" fill="var(--accent)"/><text x="46" y="216" fill="var(--text-primary)" font-size="13">${d(H[0][0])}</text><text x="${W}" y="216" text-anchor="end" fill="var(--text-primary)" font-size="13">${d(H.at(-1)[0])}</text>`};const ro=new ResizeObserver(dess);ro.observe(g)}
};
let enAttente=null;

function test(){V++;scrollTo(0,0);let r=900,p=320;const st=stage();new Serie({el:st,titre:"Test de niveau",n:12,mat:false,suivant:s=>{if(s.i>=12)return null;if(s.i){r+=s.res[s.i-1]?p:-p;p=Math.max(70,p*.78);r=Math.max(420,Math.min(2700,r))}return tirer(1,r-60,r+60)[0]},fin:(x,s)=>{let i=PALIERS.findIndex(q=>r<(q.pz[0]+q.pz[1])/2+120);if(i<0)i=8;S.pr=Math.round(r);S.pn=Math.max(S.pn,12);S.lvl=i;S.hist.push([jour(),S.pr]);S.hist=S.hist.filter((h,k,a)=>a[k+1]?.[0]!==h[0]);save();s.dire(`${x.ok} sur 12. Niveau en problèmes estimé : ${S.pr}. Palier conseillé : ${PALIERS[i].nom}.`,"ok");s.act([["Commencer ce palier",()=>{location.hash="parcours";route()}],["Voir ma séance",()=>{location.hash="jour";route()},1]])}})}

const boutons=(el,L)=>el.replaceChildren(...L.map(([t,f,s])=>{const x=document.createElement("button");x.type="button";x.className="b"+(s?" s":"");x.textContent=t;x.onclick=f;return x}));

function quiz(Q,l,st,b,F,ok){let i=0,j=0;const pan=st.lastElementChild;b.pos(F.at(-1));const q=()=>{const[t,ch,bon,why]=Q[i];pan.innerHTML=`<h1>${l.t}</h1><p>Question ${i+1} sur ${Q.length}</p><p class="msg">${t}</p><div class="col" style="gap:8px">${ch.map((c,k)=>`<button type="button" class="chip" data-k="${k}">${c}</button>`).join("")}</div><p class="why" role="status"></p><div class="row act"></div>`;
    $$("[data-k]",pan).forEach(x=>x.onclick=()=>{const y=+x.dataset.k===bon;if(y)j++;$$("[data-k]",pan).forEach(z=>{z.disabled=true;if(+z.dataset.k===bon)z.classList.add("on")});$(".why",pan).innerHTML=`<strong>${y?"Exact.":"Non."}</strong> ${why}`;boutons($(".act",pan),[[i+1<Q.length?"Question suivante":"Terminer",()=>{i++;i<Q.length?q():fin()}]]);$(".act .b",pan).focus({preventScroll:true})})};
  const fin=()=>{const y=j>=2;pan.innerHTML=`<h1>${l.t}</h1><p class="msg ${y?"ok":"ko"}">${j} sur ${Q.length}. ${y?"Leçon validée.":"Relis les points clés, puis recommence."}</p><div class="row act"></div>`;boutons($(".act",pan),y?ok():[["Recommencer",()=>route()]])};q()}

function coord(st,ok){const v=V;st.innerHTML=`<div><div id="bd"></div></div><div class="col"><h1>Trouve la case</h1><p class="num" id="cb" role="status">…</p><p class="msg"></p><div class="row act"></div></div>`;const b=new Echiquier($("#bd"));b.pos("8/8/8/8/8/8/8/8 w - - 0 1");$$(".sq b").forEach(x=>x.remove());let n=0,c,f=0,t0=Date.now();
  const nx=()=>{if(n>=15){const s=Math.round((Date.now()-t0)/1000);$("#cb").textContent="15 / 15";$(".msg").textContent=`Terminé en ${s} secondes, avec ${nb(f,"erreur")}. Leçon validée.`;boutons($(".act"),ok());return}let d;do d="abcdefgh"[Math.random()*8|0]+(1+(Math.random()*8|0));while(d===c);c=d;$("#cb").textContent=c;$(".msg").textContent=`Case ${n+1} sur 15`};
  $("#bd").addEventListener("click",e=>{const q=e.target.closest(".sq");if(!q||n>=15||v!==V)return;if(q.dataset.s===c){n++;nx()}else{f++;q.classList.add("bad");setTimeout(()=>q.classList.remove("bad"),350);$(".msg").textContent="Ici, c'est "+q.dataset.s+"."}});nx()}

function reciter(o,st,ok){const v=V,L=o.c.split(" "),c0=new Chess(),U=L.map(m=>uci(c0.move(m)));let k=0,f=0,e=0;st.innerHTML=`<div><div id="bd"></div></div><div class="col"><h1>${o.t}</h1><p class="msg" role="status"></p><div class="row act"></div></div>`;const M=$(".msg");
  const b=new Echiquier($("#bd"),{cote:o.cote,coup:async u=>{if(u===U[k]){const n=o.n[L[k]];b.jouer(u);k++;e=0;M.className="msg ok";M.textContent=fr(L[k-1])+(n?" : "+n:"");await wait(500);if(v===V)av()}else{e++;f++;const x=b.c.fen(),l=b.last;b.jouer(u);b.libre=null;M.className="msg ko";M.textContent="Jouable peut-être, mais ce n'est pas la ligne.";await wait(700);if(v!==V)return;b.pos(x,{last:l});b.permettre(o.cote);if(e>1){b.fleches([U[k]]);M.textContent="Le coup de la ligne est fléché."}}}});b.pos(new Chess().fen());
  const av=async()=>{if(k>=U.length)return fin();if((k%2?"b":"w")===o.cote){b.permettre(o.cote);if(!k)M.textContent="À toi : joue le premier coup de la ligne."}else{b.permettre(null);await wait(400);if(v!==V)return;b.jouer(U[k]);k++;av()}};
  const fin=()=>{b.permettre(null);const p=S.ouv[o.id]||[0,0];S.ouv[o.id]=[p[0]||!f?1:0,p[1]+1];actif();save();const S2=ok();M.className="msg ok";M.textContent=f?`Ligne terminée avec ${nb(f,"erreur")}.`:"Ligne récitée sans faute.";boutons($(".act"),[...S2,["Recommencer",()=>{V++;reciter(o,st,ok)},1]])};av()}

function finale(f,st,ok){const v=V,moi=f.fen.split(" ")[1];let n=0,dame=null,fait=false;st.innerHTML=`<div><div id="bd"></div></div><div class="col"><h1>${f.t}</h1><p>${f.x}</p><p class="msg" role="status"></p><div class="row act"></div></div>`;const M=$(".msg"),passe=[];
  const c=new Chess(f.fen);const b=new Echiquier($("#bd"),{cote:moi,coup:async u=>{passe.push(c.fen());play(c,u);b.jouer(u);n++;if(u[4])dame=u.slice(2,4);if(etat())return;b.permettre(null);M.textContent=SF.w?"…":"Chargement de Stockfish (7 Mo)…";const[r]=await Promise.all([meilleur(c.fen()),wait(300)]);if(v!==V)return;const m=play(c,r);b.jouer(r);if(m.promotion&&f.but!=="mat")dame=f.but==="nulle"?"perdu":dame;if(etat(true))return;b.permettre(moi);M.textContent=`${n} ${n>1?"coups joués":"coup joué"}. À toi.`}});b.pos(f.fen);b.permettre(moi);M.textContent={mat:"Objectif : mat.",promo:"Objectif : promouvoir sans perdre la dame.",nulle:"Objectif : la nulle. Tiens 20 coups."}[f.but];
  const etat=rep=>{const mat=c.isCheckmate(),nul=!mat&&c.isDraw();let r=null;if(mat)r=c.turn()!==moi;else if(nul)r=f.but==="nulle";else if(f.but==="promo"&&dame&&rep){const p=c.get(dame);if(p&&p.color===moi&&"qr".includes(p.type))r=true;dame=null}else if(f.but==="nulle"){if(dame==="perdu")r=false;else if(n>=20&&rep)r=true}
    if(r===null)return false;fait=true;b.permettre(null);M.className="msg "+(r?"ok":"ko");M.textContent=r?(mat?"Mat en "+nb(n,"coup")+".":f.but==="nulle"?"Nulle tenue.":"Le pion est passé. Objectif atteint."):(c.isStalemate()?"Pat : c'est nul. Laisse toujours une case au roi.":nul?"Nulle. L'avantage a filé.":mat?"Mat contre toi.":"Le pion adverse a promu.");
    const re=["Recommencer",()=>{V++;finale(f,st,ok)},1];if(r){S.fin[f.id]=(S.fin[f.id]||0)+1;auj().jeu++;actif();save();boutons($(".act"),[...ok(),re])}else boutons($(".act"),[[...re.slice(0,2)]]);return true};
  boutons($(".act"),[["Reprendre",()=>{if(!passe.length||c.turn()!==moi||fait)return;c.load(passe.pop());n--;dame=null;b.pos(c.fen());b.permettre(moi)},1],["Recommencer",()=>{V++;finale(f,st,ok)},1]])}

/* ===== Analyse de partie ===== */
const gain=cp=>50+50*(2/(1+Math.exp(-.00368208*Math.max(-1000,Math.min(1000,cp))))-1);
let ECO=null;
const ouverture=async san=>{try{ECO??=await fetch("ouvertures.json").then(r=>r.json());const s=san.map((m,i)=>(i%2?"":i/2+1+". ")+m).join(" ");let b=null;for(const o of ECO)if((s+" ").startsWith(o[2]+" ")&&(!b||o[2].length>b[2].length))b=o;return b}catch{return null}};
async function analyser(c,moi,h,st){const v=++V,H=c.history({verbose:true}),F=[H[0].before,...H.map(m=>m.after)],E=[];
  st.innerHTML=`<div><div id="bd"></div></div><div class="col"><h1>Analyse en cours</h1><p class="msg" role="status">Chargement de Stockfish (7 Mo)…</p><progress max="${F.length}" value="0"></progress></div>`;const b=new Echiquier($("#bd"),{cote:moi});b.pos(F[0]);$("#an").innerHTML="";
  for(let i=0;i<F.length;i++){const d=new Chess(F[i]);let e;if(d.isGameOver())e={cp:d.isCheckmate()?-1e5:0,pv:[]};else{const r=await SF.go(F[i],{ms:220,stop:()=>v!==V});if(v!==V)return;if(!r){$(".msg").textContent="Stockfish n'a pas pu se charger sur cet appareil. L'analyse n'est pas possible ici ; essaie un navigateur récent.";$("progress").remove();return}e=r.lignes[0]||{cp:0,pv:[]}}
    E.push({...e,b:d.turn()==="w"?e.cp:-e.cp});$("progress").value=i+1;$(".msg").textContent=`Position ${i+1} sur ${F.length}`}
  const A={w:[],b:[]},K=H.map((m,i)=>{const s=m.color==="w"?1:-1,p=Math.max(0,gain(s*E[i].b)-gain(s*E[i+1].b)),best=E[i].pv[0]===uci(m);A[m.color].push(Math.max(0,Math.min(100,103.1668*Math.exp(-.04354*(best?0:p))-3.1669)));return best?0:p>=15?3:p>=10?2:p>=5?1:0});
  const NOM=["","Imprécision","Erreur","Gaffe"],SG=["","?!","?","??"],moy=a=>a.length?Math.round(a.reduce((x,y)=>x+y,0)/a.length):0;
  let aj=0;const miennes=H.map((m,i)=>i).filter(i=>H[i].color===moi&&K[i]>1&&gain((moi==="w"?1:-1)*E[i].b)>12);
  for(const i of miennes.slice(0,8)){if(S.err.some(e=>e.fen===F[i]))continue;const r=await SF.go(F[i],{ms:500,mpv:3,stop:()=>v!==V});if(v!==V)return;if(!r?.lignes.length)continue;const L=r.lignes,okk=L.filter(x=>gain(L[0].cp)-gain(x.cp)<3).map(x=>x.pv[0]).filter(u=>u!==uci(H[i]));if(!okk.length)continue;S.err.push({fen:F[i],best:okk[0],ok:okk,joue:H[i].san,due:jour(),pas:0});aj++}
  if(S.err.length>150)S.err.splice(0,S.err.length-150);actif();save();const eco=await ouverture(H.map(m=>m.san));if(v!==V)return;
  const cpt=x=>[3,2,1].map(k=>nb(K.filter((q,i)=>q===k&&H[i].color===x).length,NOM[k].toLowerCase())).join(", ");
  st.innerHTML=`<div><div id="bd"></div></div><div class="col"><h1>${esc(h.White&&h.White!=="?"?h.White+" – "+h.Black:"Partie analysée")}</h1><div class="kpi"><div><span class="num">${moy(A[moi])} %</span><span>ta précision</span></div><div><span class="num">${moy(A[moi==="w"?"b":"w"])} %</span><span>adversaire</span></div></div><svg id="ev" width="100%" height="90" role="img" aria-label="Courbe d'évaluation"></svg><p class="msg" role="status"></p><div class="mvs"></div><div class="row"><button type="button" class="b s" id="av" aria-label="Coup précédent">←</button><button type="button" class="b s" id="ap" aria-label="Coup suivant">→</button><button type="button" class="b s" id="er">Mon erreur suivante</button><button type="button" class="b s" id="to">Tourner</button></div></div>`;
  $("#an").innerHTML=`<h2>Bilan</h2><p>${eco?`Ouverture : ${esc(eco[1])} (${esc(eco[0])}). `:""}Toi : ${cpt(moi)}.</p><p>${aj?`${nb(aj,"position ajoutée","positions ajoutées")} à tes révisions, disponibles dès maintenant.`:"Aucune nouvelle position à ajouter aux révisions."}</p><div class="row">${aj?'<a class="chip" href="#revision">Rejouer mes erreurs</a>':""}<button type="button" class="chip" id="au">Analyser une autre partie</button></div><p class="mut">Précision calculée avec la formule publiée par Lichess, sur une analyse rapide (0,2 s par position). Le chiffre peut différer de celui de Chess.com.</p>`;$("#au").onclick=()=>route();
  const B=new Echiquier($("#bd"),{cote:moi});let k=0;$(".mvs").innerHTML=H.map((m,i)=>`${m.color==="w"?`<span>${(i>>1)+1}.</span>`:""}<button type="button" data-k="${i+1}">${fr(m.san)}<em>${SG[K[i]]}</em></button>`).join("");
  const sc=e=>Math.abs(e.b)>9e4?(e.b>0?"mat pour les blancs":"mat pour les noirs"):(e.b>=0?"+":"−")+(Math.abs(e.b)/100).toFixed(1).replace(".",",");
  const voir=an=>{const i=k-1,mt=i>=0&&K[i];B.pos(F[k],{last:k?uci(H[i]):null,anim:an});let t="Position de départ.";if(k){t=`${fr(H[i].san)} : ${mt?NOM[mt].toLowerCase()+". ":""}Évaluation ${sc(E[k])}.`;if(mt&&E[i].pv[0]){const x=new Chess(F[i]),m=play(x,E[i].pv[0]);t+=` Mieux : ${fr(m.san)}.`;B.fleches([E[i].pv[0]])}}$(".msg").textContent=t;$$(".mvs button").forEach(x=>{const y=+x.dataset.k===k;y?x.setAttribute("aria-current","true"):x.removeAttribute("aria-current");if(y)$(".mvs").scrollTop=x.offsetTop-$(".mvs").offsetTop-80});dess()};
  const g=$("#ev"),dess=()=>{const W=g.clientWidth,X=i=>i*W/(E.length-1),Y=e=>88-gain(e.b)*.86;g.innerHTML=`<rect width="${W}" height="90" rx="4" fill="#111827" stroke="#374151"/><path d="M0 90L${E.map((e,i)=>X(i)+" "+Y(e)).join("L")}L${W} 90Z" fill="#F3F4F6"/><path d="M0 45H${W}" stroke="#9CA3AF"/>${miennes.map(i=>`<circle cx="${X(i+1)}" cy="${Y(E[i+1])}" r="5" fill="#EF4444" stroke="#111827"/>`).join("")}<path d="M${X(k)} 0V90" stroke="#D4AF37" stroke-width="3"/>`};
  g.onclick=e=>{k=Math.round(e.offsetX/g.clientWidth*(E.length-1));voir()};const go=(n,a)=>{k=Math.max(0,Math.min(H.length,n));voir(a)};$("#av").onclick=()=>go(k-1);$("#ap").onclick=()=>go(k+1,true);$("#to").onclick=()=>B.tourner();$("#er").disabled=!miennes.length;$("#er").onclick=()=>go((miennes.find(i=>i+1>k)??miennes[0])+1);$$(".mvs button").forEach(x=>x.onclick=()=>go(+x.dataset.k));
  const ro=new ResizeObserver(dess);ro.observe(g);miennes.length?go(miennes[0]+1):voir()}

/* ===== Navigation ===== */
addEventListener("keydown",e=>{if(/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;if(e.key==="ArrowLeft")$("#av")?.click();if(e.key==="ArrowRight")$("#ap")?.click()});
const route=()=>{V++;occupe=false;const h=location.hash.slice(1)||"jour",i=h.indexOf("-"),n=i<0?h:h.slice(0,i),a=i<0?"":h.slice(i+1),f=Object.hasOwn(VUES,n)?n:"jour";
  const tab={lecon:"parcours",examen:"parcours",ouverture:"ouvertures",finale:"finales",revision:"tactique"}[f]||f;$(".auj").toggleAttribute("aria-current",tab==="jour");if(tab==="jour"){$(".auj").setAttribute("aria-current","page");$("#nav").scrollLeft=0}$$("#nav a").forEach(x=>x.getAttribute("href")==="#"+tab?(x.setAttribute("aria-current","page"),x.parentNode.scrollTo({left:x.offsetLeft-x.parentNode.offsetLeft-60})):x.removeAttribute("aria-current"));scrollTo(0,0);VUES[f](a)};
addEventListener("hashchange",route);
chargement.then(()=>{route();synchro()},()=>{main.innerHTML='<section class="stage"><div class="w"><h1>Les problèmes n\'ont pas pu se charger. Recharge la page.</h1></div></section>'});
}
