export const money = (n) => `£${Number(n).toFixed(2)}`;
export const productPath = (id) => `/products/${id}`;
export const isProductPath = (pathname) => /^\/products\/[^/]+\/?$/.test(pathname);

export const img = (id, w=900) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=85`;

export const hideBroken = (e) => { e.currentTarget.style.visibility = "hidden"; };

export const EASE = [0.16,1,0.3,1];

export function flyToCart(source,anchor){
  const cartBtn=document.querySelector(".cart-shortcut");
  if(!cartBtn)return;
  const bump=()=>{cartBtn.classList.remove("bump");void cartBtn.offsetWidth;cartBtn.classList.add("bump")};
  if(!source){bump();return}
  const t=cartBtn.getBoundingClientRect();
  let r=source.getBoundingClientRect();
  if(anchor){const a=anchor.getBoundingClientRect();r={left:a.left+a.width/2-55,top:a.top+a.height/2-55,width:110,height:110}}
  const size=Math.min(r.width,r.height,110);
  const startX=r.left+r.width/2-size/2, startY=r.top+r.height/2-size/2;
  const endX=t.left+t.width/2-size/2, endY=t.top+t.height/2-size/2;
  const dx=endX-startX, dy=endY-startY;
  const ghost=source.tagName==="IMG"?Object.assign(document.createElement("img"),{src:source.currentSrc||source.src}):source.cloneNode(true);
  Object.assign(ghost.style,{position:"fixed",left:`${startX}px`,top:`${startY}px`,width:`${size}px`,height:`${size}px`,objectFit:"cover",borderRadius:"16px",zIndex:9999,pointerEvents:"none",boxShadow:"0 14px 30px rgba(0, 0, 0,.28)"});
  document.body.appendChild(ghost);
  ghost.style.overflow="hidden";
  const anim=ghost.animate([
    {transform:"translate(0,0) scale(1) rotate(0deg)",opacity:1,borderRadius:"16px",offset:0},
    {transform:`translate(${dx*.45}px,${dy*.45-90}px) scale(.7) rotate(-12deg)`,opacity:1,offset:.45},
    {transform:`translate(${dx}px,${dy}px) scale(.12) rotate(18deg)`,opacity:.4,borderRadius:"50%",offset:1}
  ],{duration:850,easing:"cubic-bezier(.45,.05,.55,.95)"});
  anim.onfinish=()=>{ghost.remove();bump()};
}
