import { ART } from "../../data/products.js";
import { hideBroken } from "../../utils/helpers.js";

export default function ProductArt({product}){
  const art=ART[product.id];
  if(art)return <div className="art-tile" style={{background:`linear-gradient(135deg,${art[1]},${art[2]})`}}><span className="art-emoji">{art[0]}</span></div>;
  return <img className="product-image" src={product.image} alt={product.name} loading="lazy" onError={hideBroken}/>;
}
