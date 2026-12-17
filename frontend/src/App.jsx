import { storefrontSettings, policyTitles } from "./data/storeSettings.js";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Check } from "lucide-react";
import BottomNav from "./components/layout/BottomNav.jsx";
import CategorySheet from "./components/ui/CategorySheet.jsx";
import CartBar from "./components/layout/CartBar.jsx";
import Footer from "./components/layout/footer.jsx";
import Header from "./components/layout/Header.jsx";
import PageFrame from "./components/layout/PageFrame.jsx";
import ScrollTop from "./components/layout/ScrollTop.jsx";
import { PRODUCTS } from "./data/products.js";
import { usePersistentCart } from "./hooks/usePersistentCart.js";
import CartPage from "./pages/CartPage.jsx";
import CategoriesPage from "./pages/CategoriesPage.jsx";
import CategoryPage from "./pages/CategoryPage.jsx";
import CheckoutPage from "./pages/CheckoutPage.jsx";
import ComboPage from "./pages/ComboPage.jsx";
import CombosPage from "./pages/CombosPage.jsx";
import CreateAccount from "./pages/CreateAccount.jsx";
import DealPage from "./pages/DealPage.jsx";
import DealsPage from "./pages/DealsPage.jsx";
import Home from "./pages/Home.jsx";
import LoginPage from "./pages/LoginPage.jsx";
import PasswordResetPage from "./pages/PasswordResetPage.jsx";
import PaymentPage from "./pages/PaymentPage.jsx";
import StripeReturnPage from "./pages/StripeReturnPage.jsx";
import ProductListing from "./pages/ProductListing.jsx";
import ProductPage from "./pages/ProductPage.jsx";
import ProfilePage from "./pages/ProfilePage.jsx";
import SuccessPage from "./pages/SuccessPage.jsx";
import WishlistPage from "./pages/WishlistPage.jsx";
import { WishlistProvider } from "./hooks/useWishlist.jsx";
import TrackingPage from "./pages/TrackingPage.jsx";
import StoreLocationsPage from "./pages/StoreLocationsPage.jsx";
import { flyToCart, isProductPath } from "./utils/helpers.js";
import { api, getToken, setToken } from "./api.js";
import { trackStorefront } from "./data/storefrontAnalytics.js";

function App(){
 const location=useLocation();const navigate=useNavigate();const {cart,add: addToCart,decrement,remove,replace,count,subtotal}=usePersistentCart();
 const [user,setUser]=useState(()=>{try{return JSON.parse(localStorage.getItem("grosgo-user")||"null")}catch{return null}});
 const add = (id, quantity = 1) => { addToCart(id, quantity); trackStorefront("cart"); };
 useEffect(() => { trackStorefront("page", location.pathname); }, [location.pathname]);
 useEffect(() => {
   if (user?.id && count > 0 && ["/checkout", "/payment"].includes(location.pathname)) trackStorefront("checkout");
 }, [user?.id, count, location.pathname]);
 useEffect(() => {
   const heartbeat = () => { if (document.visibilityState === "visible") trackStorefront("heartbeat"); };
   const timer = setInterval(heartbeat, 60_000);
   document.addEventListener("visibilitychange", heartbeat);
   return () => { clearInterval(timer); document.removeEventListener("visibilitychange", heartbeat); };
 }, []);
 const [scrolled,setScrolled]=useState(false);const [showTop,setShowTop]=useState(false);
 useEffect(()=>{const on=()=>{setScrolled(window.scrollY>20);setShowTop(window.scrollY>500)};on();window.addEventListener("scroll",on,{passive:true});return()=>window.removeEventListener("scroll",on)},[]);
 const [toast,setToast]=useState("");const toastTimer=useRef(null);
 const showToast=(msg)=>{setToast(msg);clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(""),1900)};
 const addFx=(id,source,quantity = 1)=>{add(id,quantity);flyToCart(source)}; const addBundle=(items,source,name,anchor)=>{items.forEach(([id,q])=>addToCart(id,q));trackStorefront("cart");showToast(`${name} added to your basket`);flyToCart(source,anchor)};
 const hideBarOn=["/cart","/checkout","/payment","/stripe-return","/success","/tracking","/login","/create-account"];
 useEffect(()=>{localStorage.setItem("grosgo-user",JSON.stringify(user))},[user]);
 const login=async(identifier,password)=>{const d=await api("/auth/login",{method:"POST",body:{identifier,password}});setToken(d.token);setUser(d.user)};
 const register=async(name,email,phone,password)=>{const d=await api("/auth/register",{method:"POST",body:{name,email,phone,password}});setToken(d.token);setUser(d.user)};
 const clearSession=()=>{setToken(null);setUser(null);localStorage.removeItem("grosgo-user")};
 const logout=()=>{api("/auth/logout",{method:"POST"}).catch(()=>{});clearSession();navigate("/")};
 /* keep the session honest: validate the saved token on start, drop old demo sessions, react to expiry */
 useEffect(()=>{if(!getToken()){if(user)clearSession();return}api("/me").then(d=>setUser(d.user)).catch(e=>{if(e.status===401)clearSession()});const out=()=>clearSession();window.addEventListener("grosgo-unauth",out);return()=>window.removeEventListener("grosgo-unauth",out)},[]);
 /* basket follows the customer: merge on sign-in, then save changes to the server */
 const cartReady=useRef(false);
 const [destination, setDestination] = useState(null);
 useEffect(()=>{if(!user?.id){cartReady.current=false;return}let live=true;api("/cart").then(d=>{if(!live)return;const m={...d.items};Object.entries(cart).forEach(([id,q])=>{m[id]=Math.max(m[id]||0,q)});replace(m);cartReady.current=true}).catch(()=>{cartReady.current=true});return()=>{live=false}},[user?.id]);
 useEffect(()=>{if(!user?.id||!cartReady.current)return;const t=setTimeout(()=>{api("/cart",{method:"PUT",body:{items:cart}}).catch(()=>{})},600);return()=>clearTimeout(t)},[cart,user?.id]);
 if (location.pathname === "/forgot-password" || location.pathname === "/reset-password") {
   return <div className="app-shell auth-gate"><PasswordResetPage key={location.pathname} reset={location.pathname === "/reset-password"} onReset={clearSession}/></div>;
 }
 const policySlug = location.pathname.match(/^\/policies\/(privacy|terms|returns)\/?$/)?.[1];
 if (policySlug && (policySlug !== "returns" || storefrontSettings.policies[policySlug])) {
   return <main className="wrap page-content">
     <button className="button button-ghost" onClick={() => navigate("/")}>Back to store</button>
     <h1>{policyTitles[policySlug]}</h1>
     {storefrontSettings.policies[policySlug]?.trim() ? (
       <p style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{storefrontSettings.policies[policySlug]}</p>
     ) : (
       <p>To request a copy of our {policyTitles[policySlug]}, email <a href={"mailto:" + storefrontSettings.general.supportEmail}>{storefrontSettings.general.supportEmail}</a>.</p>
     )}
   </main>;
 }
 if(!user)return <div className="app-shell auth-gate"><Routes location={location}><Route path="/create-account" element={storefrontSettings.accounts.registration ? <CreateAccount onLogin={register}/> : <Navigate to="/login" replace/>}/><Route path="*" element={<LoginPage onLogin={login}/>}/></Routes></div>;
 return <WishlistProvider key={user.id} userId={user.id}><div className={`app-shell ${scrolled?"is-scrolled":""}`}>
  <ScrollTop/>
  <CategorySheet cart={cart} add={add} decrement={decrement} onAdd={addFx}/>
  <Header cartCount={count} authenticated={!!user} onLogout={logout} userId={user.id} onDestination={setDestination}/>
  <PageFrame><Routes location={location} key={location.pathname}>
    <Route path="/" element={<Home cart={cart} add={add} decrement={decrement} authenticated={true} onAdd={addFx} userName={user?.name}/>}/>    <Route path="/all-products" element={<ProductListing key={location.search} cart={cart} add={add} decrement={decrement} onAdd={addFx}/>}/>
    <Route path="/best-sellers" element={<ProductListing key={location.search} collection="best-sellers" cart={cart} add={add} decrement={decrement} onAdd={addFx} />} />
    <Route path="/wishlist" element={<WishlistPage cart={cart} add={add} decrement={decrement} onAdd={addFx}/>}/>
    <Route path="/categories/*" element={<Navigate replace to={{ pathname: location.pathname.replace(/^\/categories/i, "/collections"), search: location.search, hash: location.hash }} />} />
    <Route path="/collections" element={<CategoriesPage/>}/>
    <Route path="/collections/:slug" element={<CategoryPage cart={cart} add={add} decrement={decrement} onAdd={addFx}/>}/>
    <Route path="/products/:id" element={<ProductPage cart={cart} add={add} decrement={decrement} onAdd={addFx}/>}/>
    <Route path="/deals" element={<DealsPage/>}/>
    <Route path="/deals/:slug" element={<DealPage cart={cart} add={add} decrement={decrement} onAdd={addFx}/>}/>
    <Route path="/combos" element={<CombosPage/>}/>
    <Route path="/combos/:slug" element={<ComboPage cart={cart} add={add} decrement={decrement} onAdd={addFx} onBundle={addBundle}/>}/>
    <Route path="/login" element={<Navigate to="/" replace/>}/>
    <Route path="/create-account" element={<Navigate to="/" replace/>}/>
    <Route path="/cart" element={<CartPage cart={cart} add={add} decrement={decrement} remove={remove} subtotal={subtotal}/>}/>
    <Route path="/checkout" element={<CheckoutPage subtotal={subtotal} cart={cart} destination={destination?.userId === user.id ? destination.address : null}/>}/>
    <Route path="/payment" element={<PaymentPage cart={cart} subtotal={subtotal} clearCart={()=>{Object.keys(cart).forEach(k=>remove(Number(k)))}} onLogin={login}/>}/>
    <Route path="/stripe-return" element={<StripeReturnPage onPaid={(items) => {
      const next = { ...cart };
      for (const item of items) {
        next[item.id] = Math.max(0, (next[item.id] || 0) - item.qty);
        if (!next[item.id]) delete next[item.id];
      }
      replace(next);
    }} />}/>
    <Route path="/success" element={<SuccessPage/>}/>
    <Route path="/tracking" element={<TrackingPage/>}/>
    <Route path="/store-locations" element={<StoreLocationsPage/>}/>
    <Route path="/profile" element={<ProfilePage user={user} onLogout={logout} onUserChange={setUser}/>}/>
    <Route path="*" element={<div className="wrap page-content"><h1>Page not found</h1><Link to="/">Return home</Link></div>}/>
  </Routes></PageFrame>
  <Footer/>
  <BottomNav cartCount={count}/>
  <CartBar count={count} subtotal={subtotal} visible={!hideBarOn.includes(location.pathname) && !isProductPath(location.pathname)}/>  <AnimatePresence>{toast&&<motion.div className="toast" initial={{opacity:0,y:15,scale:.95}} animate={{opacity:1,y:0,scale:1}} exit={{opacity:0,y:10}}><Check size={17}/>{toast}</motion.div>}</AnimatePresence>
 </div></WishlistProvider>;
}

export default App;
