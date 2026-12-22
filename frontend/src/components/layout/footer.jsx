import { Link } from "react-router-dom";
import { Mail, MapPin, Phone } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { FaApple, FaFacebook, FaInstagram, FaWhatsapp, FaXTwitter, FaYoutube } from "react-icons/fa6";
import { SiApplepay } from "react-icons/si";
import { Amex, Diners, Discover, Maestro, Mastercard, Unionpay, Visa } from "react-payment-logos/dist/esm/flat-rounded";
import { storefrontSettings, policyTitles } from "../../data/storeSettings.js";


const links = {
  qr: "https://grosgo.co.uk/",
  playStore: "",
  appStore: "",
  instagram: "https://www.instagram.com/",
  x: "https://x.com/",
  facebook: "https://www.facebook.com/",
  youtube: "https://www.youtube.com/",
};

function BrandLink({ href, children, ...props }) {
  return href ? <a href={href} {...props}>{children}</a> : <span {...props}>{children}</span>;
}

function AppDownload() {
  return <div className="footer-download">
    <Link to="/" className="footer-home" aria-label="GrosGo home">
      <img className="footer-wordmark" src="/logo/logo-header.png" alt="GrosGo" draggable="false" />
      <span className="footer-tagline">Freshness Delivered Daily</span>
    </Link>
    <h2>Download the GrosGo App Now</h2>
    <a href={links.qr} aria-label="Open GrosGo"><QRCodeSVG value={links.qr} size={138} marginSize={4} /></a>
    <div className="footer-stores">
      <BrandLink href={links.playStore}><img src="/logo/google-play.svg" alt="" width="21" height="23" /><span><small>Download on the</small>Play Store</span></BrandLink>
      <BrandLink href={links.appStore}><FaApple /><span><small>Download on the</small>App Store</span></BrandLink>
    </div>
  </div>;
}

const social = [
  ["Instagram", links.instagram, FaInstagram],
  ["X", links.x, FaXTwitter],
  ["Facebook", links.facebook, FaFacebook],
  ["YouTube", links.youtube, FaYoutube],
];

function SocialPayments() {
  return <div className="footer-networks">
    <h2>Social</h2>
    <div className="footer-socials">
      {social.map(([name, href, Icon]) => (
        <a key={name} href={href} target="_blank" rel="noopener noreferrer" title={name} aria-label={name}><Icon className={name.toLowerCase()} aria-hidden="true" /></a>
      ))}
    </div>
    <h2>Secure Payments by</h2>
    <div className="footer-payments" role="img" aria-label="American Express, Apple Pay, Diners Club, Discover, Google Pay, Maestro, Mastercard, Shop Pay, UnionPay, Visa">
      <Amex /><span><SiApplepay /></span><Diners /><Discover /><span><img src="/logo/google-pay.svg" alt="" /></span>
      <Maestro /><Mastercard /><span className="footer-shop-pay">shop</span><Unionpay /><Visa />
    </div>
  </div>;
}

const contact = {
  phone: "+44 7448220381",
  whatsapp: "+44 7448220381",
  address: "66B Hereford Road, Feltham, TW13 5BS, United Kingdom",
  visitPhone: "",
  email: "",
};

function PhoneLink({ number }) {
  return number && <a className="footer-detail" href={"tel:" + number.replace(/[^+\d]/g, "")}><Phone />{number}</a>;
}

export default function Footer() {
  const { general, storefrontLocations } = storefrontSettings;
  const location = storefrontLocations?.[0];
  const email = contact.email || general.supportEmail;
  const address = general.storeAddress || contact.address || location?.address;
  return <footer className="footer store-footer">
    <style>{footerStyles}</style>
    <div className="wrap footer-content">
      <AppDownload />
      <SocialPayments />
      <div className="footer-contact">
        <h2>Contact Us</h2>
        <PhoneLink number={contact.phone || location?.phone} />
        <a className="footer-detail" href={"mailto:" + general.supportEmail}><Mail />{general.supportEmail}</a>
        {contact.whatsapp && <>
          <h2>Chat With Us</h2>
          <a className="footer-detail" href={"https://wa.me/" + contact.whatsapp.replace(/\D/g, "")}><FaWhatsapp />{contact.whatsapp}</a>
        </>}
      </div>
      <div className="footer-contact">
        <h2>Visit / Contact</h2>
        {address && (
          <a className="footer-detail" href={"https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(address)}
            target="_blank" rel="noopener noreferrer" title="Open in Google Maps">
            <MapPin />{address}
          </a>
        )}
        <PhoneLink number={contact.visitPhone || location?.phone} />
        <a className="footer-detail" href={"mailto:" + email}><Mail />{email}</a>
      </div>
    </div>
    <div className="wrap footer-bottom">
      <span>© {new Date().getFullYear()} {general.name}. All rights reserved.</span>
      <div className="footer-policies">
        {["privacy", "terms"].map(key =>
          <span key={key}>{policyTitles[key]}</span>
        )}
      </div>
    </div>
  </footer>;
}

const footerStyles = `
.footer.store-footer {
  padding-top: clamp(30px, 3vw, 48px);
  --footer-green: #054126;
  background: linear-gradient(#10492f, var(--footer-green) 48px);
  color: #fff8e6;
  font-family: "DM Sans", sans-serif;
}

.store-footer .footer-content {
  display: grid;
  grid-template-columns: 1.15fr 1.12fr 1fr 1fr;
  align-items: start;
  gap: 28px clamp(20px, 3vw, 48px);
  padding-bottom: clamp(24px, 3vw, 38px);
}

.store-footer .footer-home {
  display: grid;
  justify-items: center;
  gap: 2px;
  justify-self: center;
  width: clamp(134px, 16vw, 195px);
  max-width: 100%;
}

.store-footer .footer-home img {
  width: 100%;
  height: auto;
}

.store-footer .footer-home .footer-wordmark {
  width: 83%;
  filter: brightness(0) invert(1);
}

.store-footer .footer-tagline {
  width: 100%;
  padding-block: 3px;
  color: #fff;
  text-align: center;
  font-size: clamp(10px, 1.2vw, 14.5px);
  font-weight: 700;
  line-height: 1.3;
}


.store-footer .footer-content > * { min-width: 0; }
.store-footer h2 {
  margin: 0 0 18px;
  font: 700 20px/1.3 "Plus Jakarta Sans", sans-serif;
  color: white;
}
.store-footer .footer-download { display: grid; justify-items: center; gap: 12px; }
.store-footer .footer-download h2 { margin: 8px 0 0; font-size: 16px; text-align: center; }
.footer-download svg { display: block; }
.footer-stores, .footer-socials { display: flex; gap: 10px; flex-wrap: wrap; }
.footer-stores { justify-content: center; }
.footer-stores > *, .footer-socials > * {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: white;
}
.footer-stores > * {
  background: #ffffff16;
  border: 1px solid #ffffff38;
  border-radius: 7px;
  gap: 7px;
  padding: 7px 10px;
  font-size: 15px;
  line-height: 1.2;
}
.footer-stores small { display: block; font-size: 9px; }
.footer-stores svg { font-size: 21px; }
.footer-socials { margin-bottom: 40px; }
.footer-socials > * { width: 42px; height: 42px; font-size: 20px; border-radius: 50%; border: 1px solid #ffffffad; }
.footer-socials svg { width: 23px; height: 23px; }
.footer-socials .instagram {
  padding: 3px;
  border-radius: 27%;
  background: radial-gradient(circle at 28% 105%, #ffdc80 5%, #fcaf45 21%, #fd1d1d 40%, #c13584 63%, #833ab4 81%, #405de6);
}
.footer-socials .facebook { color: #0866ff; background: white; border-radius: 50%; }
.footer-socials .youtube {
  width: 26px;
  color: #ff0033;
  background: linear-gradient(white, white) center / 48% 48% no-repeat;
}
.footer-payments { display: grid; grid-template-columns: repeat(5, minmax(0, 46px)); gap: 8px; }
.footer-payments > * { width: 100%; height: auto; aspect-ratio: 1.56; border-radius: 4px; }
.footer-payments span { display: grid; place-items: center; background: white; color: black; }
.footer-payments span svg { width: 80%; height: 100%; }
.footer-payments span img { width: 85%; height: auto; }
.footer-payments .footer-shop-pay { color: white; background: #5a31f4; font-weight: 800; letter-spacing: -1px; font-size: 13px; }
.store-footer .footer-detail {
  display: flex;
  align-items: flex-start;
  gap: 12px;
  margin: 0 0 16px;
  font-size: 15px;
  line-height: 1.55;
  overflow-wrap: anywhere;
  color: inherit;
}
.footer-detail svg { flex: none; width: 22px; height: 22px; }
.store-footer .footer-detail + h2 { margin-top: 36px; }
.store-footer a:hover { text-decoration: underline; text-underline-offset: 4px; }
.store-footer a:focus-visible { outline: 2px solid white; outline-offset: 4px; }
.store-footer .footer-policies { display: flex; flex-wrap: wrap; gap: 8px 20px; }
.store-footer .footer-bottom {
  justify-content: space-between;
  padding-block: 20px;
  border-color: #ffffff33;
  color: #e1ede5;
  font-size: 13px;
}
@media (min-width: 1081px) {
  .store-footer .footer-content > :not(.footer-download) { padding-top: 48px; }
  .store-footer .footer-socials { margin-bottom: 56px; }
}
@media (max-width: 1080px) {
  .store-footer .footer-content {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    justify-items: center;
    gap: 28px 24px;
  }
  .store-footer .footer-content > * { width: min(100%, 320px); }
  .store-footer .footer-home { width: 178px; }
  .store-footer .footer-tagline { font-size: 13px; }
  .store-footer h2 { font-size: 18px; margin-bottom: 12px; }
  .store-footer .footer-download { gap: 10px; }
  .footer-download > a > svg { width: 112px; height: 112px; }
  .footer-stores > * { min-height: 44px; }
  .footer-networks { text-align: center; align-self: center; }
  .footer-socials, .footer-payments { justify-content: center; }
  .footer-socials { margin-bottom: 28px; gap: 14px; }
  .footer-socials > * { width: 44px; height: 44px; }
  .store-footer .footer-contact {
    border-top: 1px solid #ffffff33;
    padding-top: 22px;
  }
  .footer-contact h2 { margin-bottom: 6px; }
  .store-footer .footer-detail {
    align-items: center;
    min-height: 44px;
    margin: 0;
    padding-block: 6px;
  }
  .store-footer .footer-detail + h2 { margin-top: 16px; }
  .store-footer .footer-bottom { display: flex; flex-wrap: wrap; gap: 10px; }
}
@media (max-width: 640px) {
  .store-footer .footer-content { grid-template-columns: minmax(0, 1fr); gap: 22px; }
  .store-footer .footer-download {
    grid-template-columns: auto auto;
    justify-content: center;
    align-items: center;
    column-gap: 16px;
  }
  .footer-download .footer-home, .footer-download h2 { grid-column: 1 / -1; }
  .footer-stores { flex-direction: column; }
  .footer-networks { border-top: 1px solid #ffffff33; padding-top: 20px; }
  .footer-socials { margin-bottom: 22px; }
  .store-footer .footer-contact { padding-top: 18px; }
  .store-footer .footer-bottom {
    flex-direction: column;
    align-items: center;
    text-align: center;
    padding-block: 16px;
  }
  .store-footer .footer-policies { justify-content: center; }
}
`;
