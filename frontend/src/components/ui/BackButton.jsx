import { Link } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import "./BackButton.css";

/* Round back arrow shown on phones only (hidden on desktop by the CSS) */
export default function BackButton({to,label}){
  return <Link to={to} className="back-arrow" aria-label={label}>
    <span className="back-arrow-icon"><ArrowLeft size={20}/></span>
    <span>{label}</span>
  </Link>;
}
