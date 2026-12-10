import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

export default function NotFound({to,label}){
  return <div className="wrap page-content"><div className="empty-state"><span>🥺</span><h2>We couldn’t find that page.</h2><p>It may have moved or never existed.</p><Link to={to} className="button button-dark">{label} <ArrowRight size={16}/></Link></div></div>;
}
