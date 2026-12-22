/* Petit moteur maison : sert d'adversaire de 400 à 1200, et de secours si Stockfish ne se charge pas. */
importScripts("chess.js");
const V={p:100,n:310,b:325,r:500,q:900,k:0};
const evalB=c=>{let s=0;const b=c._board;for(let i=0;i<120;i++){if(i&0x88){i+=7;continue}const p=b[i];if(!p)continue;
  const f=i&7,r=i>>4,w=p.color==="w",cen=3.5-Math.max(Math.abs(f-3.5),Math.abs(r-3.5));let v=V[p.type];
  if(p.type==="n"||p.type==="b")v+=cen*9;else if(p.type==="p"){const a=w?6-r:r-1;v+=a*a*2+(f>2&&f<5?a*7:0)}
  else if(p.type==="k")v+=(w?r===7:r===0)&&(f>5||f<3)?25:0;else v+=cen*2;
  s+=w?v:-v}return c._turn==="w"?s:-s};
const val=m=>(m.captured?V[m.captured]*10-V[m.piece]:0)+(m.promotion?8000:0);
function ab(c,d,a,b,q){
  if(d<=0){const e=evalB(c);if(!q)return e;if(e>=b)return e;if(e>a)a=e}
  let ms=c._moves();if(!ms.length)return c.isCheck()?-90000-d:0;
  if(d<=0){ms=ms.filter(m=>m.captured||m.promotion);if(!ms.length)return a}
  ms.sort((x,y)=>val(y)-val(x));
  for(const m of ms){c._makeMove(m);const s=-ab(c,d-1,-b,-a,q>0?(d<=0?q-1:q):0);c._undoMove();if(s>=b)return s;if(s>a)a=s}
  return a}
onmessage=e=>{const{id,fen,d=2,bruit=0,q=3}=e.data,c=new self.Chess(fen);let best=null,bs=-1e9;
  const sq=i=>"abcdefgh"[i&7]+(8-(i>>4));
  for(const m of c._moves()){c._makeMove(m);let s=-ab(c,d-1,-1e9,1e9,q);c._undoMove();
    s+=bruit*(Math.random()+Math.random()-1)*1.6;if(s>bs){bs=s;best=m}}
  postMessage({id,best:best&&sq(best.from)+sq(best.to)+(best.promotion||""),cp:Math.round(bs)})};
