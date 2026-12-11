import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { CircleUserRound, Gift, Heart, Home, Info, LayoutGrid, LogOut, Search, ShoppingBag, Star, Tag, UserRound, X } from "lucide-react";import { PRODUCTS } from "../../data/products.js";
import { NAV } from "../../data/site.js";
import { money } from "../../utils/helpers.js";
import "../../header.css";

const NAV_ICONS={"HOME":Home,"BEST SELLERS":Star,"CATEGORIES":LayoutGrid,"DEALS":Tag,"COMBOS":Gift,"ABOUT US":Info};
const NavIcon=({label})=>{const I=NAV_ICONS[label];return I?<I size={17}/>:null};
export default function Header({cartCount,authenticated,onLogout,searchValue,setSearchValue,searchOpen,setSearchOpen}){
  const navigate=useNavigate(); const location=useLocation(); const [mobileOpen,setMobileOpen]=useState(false);
  useEffect(()=>{if(!mobileOpen)return;const onKey=e=>{if(e.key==="Escape")setMobileOpen(false)};document.addEventListener("keydown",onKey);const prev=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{document.removeEventListener("keydown",onKey);document.body.style.overflow=prev}},[mobileOpen]);
  const suggestions=PRODUCTS.filter(p=>p.name.toLowerCase().includes(searchValue.toLowerCase())||p.category.toLowerCase().includes(searchValue.toLowerCase())).slice(0,4);
  return <header className={`site-header ${mobileOpen?"menu-open":""}`}>
    <div className="header-main wrap">
      <button className={`mobile-menu icon-button ${mobileOpen?"is-open":""}`} aria-label={mobileOpen?"Close menu":"Open menu"} aria-expanded={mobileOpen} onClick={()=>setMobileOpen(v=>!v)}><span className="burger" aria-hidden="true"><i/><i/><i/></span></button>
      <Link to="/" className="brand" aria-label="GrosGo home"><img className="brand-logo" src="/logo/logo-header.png" alt="GrosGo" draggable="false"/></Link>
      <div className={`search-box ${searchOpen?"search-focused":""}`}>
        <Search size={18}/><input value={searchValue} onFocus={()=>setSearchOpen(true)} onChange={e=>setSearchValue(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"){navigate(`/best-sellers?search=${encodeURIComponent(searchValue)}`);setSearchOpen(false)}}} placeholder="Search rice, ghee, mangoes…" aria-label="Search groceries"/>
        {searchValue&&<button className="clear-search" onClick={()=>setSearchValue("")}><X size={14}/></button>}
        <AnimatePresence>{searchOpen&&searchValue&&<motion.div className="suggestions" initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} exit={{opacity:0,y:6}}>{suggestions.map((p,i)=><motion.button key={p.id} initial={{opacity:0,x:-8}} animate={{opacity:1,x:0}} transition={{delay:i*.035}} onClick={()=>{navigate(`/best-sellers?search=${encodeURIComponent(p.name)}`);setSearchOpen(false)}}><img src={p.image} alt=""/><span>{p.name}<small>{p.category}</small></span><strong>{money(p.price)}</strong></motion.button>)}{!suggestions.length&&<p className="suggest-empty">Try rice, ghee, snacks or fresh produce.</p>}</motion.div>}</AnimatePresence>
      </div>
      <div className="header-actions">
        {!authenticated?<button className="sign-in" onClick={()=>navigate("/login")}><UserRound size={17}/> <span>Sign in</span></button>:<button className="icon-button profile-shortcut" aria-label="Profile" onClick={()=>navigate("/profile")}><CircleUserRound/></button>}
        <Link className="icon-button wishlist-shortcut" aria-label="Wishlist" to="/wishlist"><Heart /></Link>
        <button className="icon-button cart-shortcut" aria-label="Shopping cart" onClick={()=>navigate("/cart")}><ShoppingBag/><AnimatePresence>{cartCount>0&&<motion.span className="cart-count" key={cartCount} initial={{opacity:0,y:5,scale:.7}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:-3,scale:.7}}>{cartCount}</motion.span>}</AnimatePresence></button>
      </div>
    </div>
    <div className={`nav-backdrop ${mobileOpen?"show":""}`} onClick={()=>setMobileOpen(false)}/>
    <nav className={`nav-bar ${mobileOpen?"nav-open":""}`} aria-label="Main menu">
      <div className="nav-drawer-head">
        <Link to="/" className="brand" aria-label="GrosGo home" onClick={()=>setMobileOpen(false)}><img className="brand-logo" src="/logo/logo-header.png" alt="GrosGo" draggable="false"/></Link>
        <button className={`nav-drawer-close ${mobileOpen?"is-open":""}`} aria-label="Close menu" onClick={()=>setMobileOpen(false)}><span className="burger" aria-hidden="true"><i/><i/><i/></span></button>
      </div>
      <div className="wrap nav-inner">{NAV.map((n,ix)=><NavLink style={{"--i":ix}} key={n.to} to={n.to} end={n.to==="/"} onClick={()=>setMobileOpen(false)} className={({isActive})=>`nav-link ${isActive?"active":""}`}><span className="nav-emoji"><NavIcon label={n.label}/></span><span>{n.label}</span></NavLink>)}</div>      <div className="nav-drawer-foot">
        <Link to="/wishlist" className="button button-cream full-button" onClick={()=>setMobileOpen(false)}><Heart size={16}/> Wishlist</Link>
        {authenticated
          ?<><button className="button button-cream full-button" onClick={()=>{setMobileOpen(false);navigate("/profile")}}><CircleUserRound size={16}/> My account</button><button className="nav-logout" onClick={()=>{setMobileOpen(false);onLogout&&onLogout()}}><LogOut size={15}/> Log out</button></>
          :<button className="button button-dark full-button" onClick={()=>{setMobileOpen(false);navigate("/login")}}><UserRound size={16}/> Sign in</button>}
      </div>
    </nav>
  </header>;
}
