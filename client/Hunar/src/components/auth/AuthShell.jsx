import { Link } from 'react-router-dom'

export default function AuthShell({ eyebrow = 'Hunar marketplace', title, description, children }) {
  return (
    <section className="auth-screen">
      <aside className="auth-story" aria-label="Hunar, a home for handmade craft">
        <div className="auth-story-top"><span className="auth-flower" aria-hidden="true">✳</span><span>Made slowly, by hand</span></div>
        <div className="auth-story-copy">
          <p className="auth-story-kicker">A home for handmade</p>
          <p className="auth-story-quote">Keep the stories<br />close to <em>home.</em></p>
          <p className="auth-story-description">Meet the makers, places and traditions behind the things you bring into your life.</p>
        </div>
        <div className="auth-story-bottom"><span>India’s living craft traditions</span><span aria-hidden="true">01 / 03</span></div>
        <span className="auth-orbit auth-orbit-one" aria-hidden="true" />
        <span className="auth-orbit auth-orbit-two" aria-hidden="true" />
      </aside>
      <div className="auth-panel">
        <Link className="auth-brand" to="/" aria-label="Hunar home"><span aria-hidden="true">✳</span> hunar.</Link>
        <div className="auth-heading">
          <p className="eyebrow">{eyebrow}</p>
          <h1 id="auth-title">{title}</h1>
          <p className="auth-description">{description}</p>
        </div>
        <div className="auth-content">{children}</div>
        <p className="auth-privacy">Your details stay private and secure.</p>
      </div>
    </section>
  );
}
