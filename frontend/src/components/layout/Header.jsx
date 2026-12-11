import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { CircleUserRound, Gift, Heart, Home, LayoutGrid, LogOut, Search, ShoppingBag, Star, Tag, UserRound, X } from "lucide-react";
import { PRODUCTS } from "../../data/products.js";
import { NAV } from "../../data/site.js";
import { useWishlist } from "../../hooks/useWishlist.jsx";
import ProductArt from "../ui/ProductArt.jsx";
import ProductLink from "../ui/ProductLink.jsx";
import "../../header.css";

const NAV_ICONS={"HOME":Home,"ALL PRODUCTS":Star,"CATEGORIES":LayoutGrid,"DEALS":Tag,"COMBOS":Gift};
const NavIcon=({label})=>{const I=NAV_ICONS[label];return I?<I size={17}/>:null};

function HeaderCount({ count }) {
  return (
    <AnimatePresence>
      {count > 0 && (
        <motion.span className="cart-count" key={count} aria-hidden="true"
          initial={{ opacity: 0, y: 5, scale: .7 }} animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -3, scale: .7 }}>{count}</motion.span>
      )}
    </AnimatePresence>
  );
}

export default function Header({cartCount,authenticated,onLogout}){
  const navigate = useNavigate();
  const { ids } = useWishlist();
  const wishlistCount = PRODUCTS.filter((product) => ids.includes(product.id)).length;
  const searchInput = useRef(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchValue, setSearchValue] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  useEffect(()=>{if(!mobileOpen)return;const onKey=e=>{if(e.key==="Escape")setMobileOpen(false)};document.addEventListener("keydown",onKey);const prev=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{document.removeEventListener("keydown",onKey);document.body.style.overflow=prev}},[mobileOpen]);
  const query = searchValue.trim().toLowerCase();
  const showSuggestions = searchOpen && Boolean(query);
  const suggestions = showSuggestions
    ? PRODUCTS.filter(({ name }) => name.toLowerCase().includes(query))
        .sort((a, b) => Number(b.name.toLowerCase().startsWith(query)) - Number(a.name.toLowerCase().startsWith(query)))
        .slice(0, 6)
    : [];

  function submitSearch(event) {
    event.preventDefault();
    if (!query) return;
    setSearchOpen(false);
    navigate(`/all-products?search=${encodeURIComponent(searchValue.trim())}`);
  }

  return <header className={`site-header ${mobileOpen?"menu-open":""}`}>
    <div className="header-main wrap">
      <button className={`mobile-menu icon-button ${mobileOpen?"is-open":""}`} aria-label={mobileOpen?"Close menu":"Open menu"} aria-expanded={mobileOpen} onClick={()=>setMobileOpen(v=>!v)}><span className="burger" aria-hidden="true"><i/><i/><i/></span></button>
      <Link to="/" className="brand" aria-label="GrosGo home"><img className="brand-logo" src="/logo/logo-header.png" alt="GrosGo" draggable="false"/></Link>
      <form className={`search-box ${searchOpen ? "search-focused" : ""}`} role="search"
        onSubmit={submitSearch}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setSearchOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key !== "Escape" || !searchOpen) return;
          searchInput.current?.focus();
          setSearchOpen(false);
        }}>
        <Search size={18} aria-hidden="true" />
        <input ref={searchInput} value={searchValue} autoComplete="off"
          onFocus={() => setSearchOpen(true)} onClick={() => setSearchOpen(true)}
          onChange={(event) => {
            setSearchValue(event.target.value);
            setSearchOpen(true);
          }}
          placeholder="Search groceries" aria-label="Search groceries" />
        {searchValue && (
          <button type="button" className="clear-search" aria-label="Clear search" onClick={() => {
            setSearchValue("");
            searchInput.current?.focus();
          }}><X size={14} /></button>
        )}
        {showSuggestions && (
          <div className="suggestions">
            {suggestions.length ? (
              <ul aria-label="Matching products">
                {suggestions.map((product) => (
                  <li key={product.id}>
                    <ProductLink id={product.id} onMouseDown={(event) => event.preventDefault()}
                      onClick={() => setSearchOpen(false)}>
                      {product.name}
                      <span className="search-result-thumbnail" aria-hidden="true"><ProductArt product={product} /></span>
                    </ProductLink>
                  </li>
                ))}
              </ul>
            ) : <p className="suggest-empty" role="status">No matching products</p>}
          </div>
        )}
      </form>
      <div className="header-actions">
        {!authenticated?<button className="sign-in" onClick={()=>navigate("/login")}><UserRound size={17}/> <span>Sign in</span></button>:<button className="icon-button profile-shortcut" aria-label="Profile" onClick={()=>navigate("/profile")}><CircleUserRound/></button>}
        <Link className="icon-button wishlist-shortcut" data-filled={wishlistCount > 0}
          aria-label={`Wishlist, ${wishlistCount} saved`} to="/wishlist">
          <Heart fill={wishlistCount > 0 ? "currentColor" : "none"} aria-hidden="true" />
          <HeaderCount count={wishlistCount} />
        </Link>
        <button type="button" className="icon-button cart-shortcut" data-filled={cartCount > 0}
          aria-label={`Shopping cart, ${cartCount} items`} onClick={() => navigate("/cart")}>
          <ShoppingBag fill={cartCount > 0 ? "currentColor" : "none"} aria-hidden="true" />
          <HeaderCount count={cartCount} />
        </button>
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
