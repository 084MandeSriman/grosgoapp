import { Link } from "react-router-dom";
import { ArrowRight, ChevronRight } from "lucide-react";
import { hideBroken } from "../../utils/helpers.js";


export default function CollectionGrid({ categories, heading }) {
  if (!categories.length) return null;
  return (
    <section className="gg-collections md:mt-6">
      <style>{collectionStyles}</style>
      {heading}
      <div className="gg-collection-grid md:grid md:grid-cols-8 md:gap-x-3 md:gap-y-5 md:px-0 md:pt-0">
        {categories.map((c, index) => (
          <Link key={c.slug} to={`/collections/${c.slug}`} className={`collection-card group md:flex min-w-0 md:flex-col md:items-center md:gap-1.5 md:rounded-[20px] md:text-center focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-gg-green active:scale-95 ${index >= 7 ? "md:hidden" : ""}`}>
            <span aria-hidden="true" className="gg-collection-art md:relative md:grid md:aspect-square md:place-items-center md:overflow-hidden md:bg-gg-cream md:w-24 md:max-w-full md:rounded-full md:text-4xl md:shadow-md md:ring-[3px] md:ring-gg-paper">
              {c.image ? null : c.icon}
              {c.image && <img src={c.image} alt="" loading="lazy" onError={hideBroken} className="absolute inset-0 h-full w-full object-cover motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-105" />}
            </span>
            <span className="gg-collection-name md:text-[13px] md:leading-tight md:text-gg-ink md:line-clamp-2 md:font-bold">{c.title}<ChevronRight className="md:hidden" aria-hidden="true" strokeWidth={3} /></span>
          </Link>
        ))}
        <Link to="/collections" aria-label="See all collections" className="group hidden flex-col items-center gap-1.5 text-center active:scale-95 md:flex">
          <span className="grid aspect-square w-24 max-w-full place-items-center rounded-full bg-gradient-to-br from-gg-green to-gg-dark text-gg-paper shadow-lg shadow-gg-green/30 ring-[3px] ring-gg-paper">
            <ArrowRight size={26} strokeWidth={2.75} className="motion-safe:transition-transform motion-safe:group-hover:translate-x-1" />
          </span>
          <span className="rounded-full bg-gg-green/10 px-2.5 py-0.5 text-[13px] font-extrabold leading-tight tracking-wide text-gg-green">See all</span>
        </Link>
      </div>
    </section>
  );
}

const collectionStyles = `
@media (width < 48rem) {
  .gg-collections {
    --navy:#081e3d;
    position:relative;
    isolation:isolate;
    overflow:hidden;
    margin-top:14px;
    padding:clamp(22px,6vw,36px) 0 16px;
    background:radial-gradient(ellipse at 102% -4%,#f2efc9,transparent 27%),linear-gradient(115deg,#fffcf6,#fff8e9);
    color:var(--navy);
  }
  .gg-collection-grid { margin-inline:4.5%; padding-top:10px; }
  .gg-collection-grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:clamp(9px,2.3vw,18px) clamp(7px,1.9vw,16px); }
  .gg-collection-grid > a.collection-card {
    display:flex; flex-direction:column; overflow:hidden; color:var(--navy);
    background:linear-gradient(115deg,#fffdf8,#fff6e5); border:1px solid white;
    border-radius:clamp(16px,4.5vw,26px); box-shadow:0 4px 10px #79501424,0 1px 3px #79501412;
    transition:transform .2s ease;
  }
  .gg-collection-art { display:grid; place-items:center; position:relative; isolation:isolate; aspect-ratio:1.13; overflow:hidden; font-size:32px; }
  .gg-collection-art::before {
    content:""; position:absolute; inset:10% 10% 6%; z-index:-1; border-radius:50%; background:linear-gradient(135deg,#edeebd,#ffebaf);
  }
  .gg-collection-grid > a:nth-child(even) .gg-collection-art::before { background:linear-gradient(135deg,#fff0be,#ffdd9b); }
  .gg-collection-art img {
    position:absolute; width:100%; height:100%; object-fit:cover; mix-blend-mode:multiply;
    filter:brightness(1.06);
    mask-image:linear-gradient(transparent,#000 6%,#000 93%,transparent);
  }
  .gg-collection-name {
    display:flex; align-items:center; justify-content:space-between; flex:1; gap:2px;
    padding:2px 6% 7%; min-height:3em; font-size:clamp(11px,3.3vw,17px); line-height:1.13;
    font-weight:750; letter-spacing:-.035em; overflow-wrap:anywhere;
  }
  .gg-collection-name svg { flex:none; width:1.55em; height:1.55em; padding:.22em; border-radius:50%; color:white; background:#064e39; }
  @media(prefers-reduced-motion:no-preference){
    .gg-collection-grid > a:hover { transform:translateY(-3px); }
    .gg-collection-grid > a:active { transform:scale(.96); }
  }
}
`;
