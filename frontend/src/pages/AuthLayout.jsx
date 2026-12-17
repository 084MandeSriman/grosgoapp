import "../auth.css";
import "./AuthLayout.css";

export default function AuthLayout({ signup = false, title, subtitle, badge, children }) {
  return (
    <main className={`al grocery-auth ${badge ? "auth-recovery" : signup ? "al-signup" : "al-login"}`}>
      <svg className="auth-wave" viewBox="0 0 390 110" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 0H205C171 62 105 43 64 83Q33 110 0 106Z" />
      </svg>
      <div className="auth-content">
        <img className="auth-brand" src="/logo/logo-header.png" alt="GrosGo" />
        <div className="auth-intro">
          <div>
            <h1>{title ?? (signup ? <>Create<br />account</> : <>Welcome<br />back</>)}</h1>
            <svg width="76" height="13" viewBox="0 0 76 13" aria-hidden="true">
              <path fill="#53b623" d="M1 10Q30 -6 75 8Q38 4 2 13Z" />
            </svg>
            <p>{subtitle ?? (signup ? "Get fresh groceries delivered to your door." : "Fresh groceries, ready when you are.")}</p>
          </div>
          <div className="auth-picture">
            <img src={signup ? "/auth-rider.webp" : "/auth-basket.webp"} alt="" />
            {badge && <span className="auth-badge" aria-hidden="true">{badge}</span>}
          </div>
        </div>
        {children}
      </div>
      <svg className="auth-wave bottom" viewBox="0 0 390 110" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 70C85 56 125 98 211 76S333 -5 390 5V110H0Z" />
      </svg>
    </main>
  );
}
