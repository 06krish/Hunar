export default function AuthShell({ eyebrow = 'Hunar marketplace', title, description, children }) {
  return (
    <main className="auth-page">
      <section className="auth-panel" aria-labelledby="auth-title">
        <a className="brand-mark" href="/" aria-label="Hunar home"><span aria-hidden="true">✳</span> hunar</a>
        <div className="auth-heading">
          <p className="eyebrow">{eyebrow}</p>
          <h1 id="auth-title">{title}</h1>
          <p className="auth-description">{description}</p>
        </div>
        {children}
      </section>
      <aside className="auth-art" aria-label="A celebration of handmade craft">
        <div className="art-copy"><span>Made by hand.</span><span>Made to be kept.</span></div>
        <p>Every piece carries a story. Find the one that feels like yours.</p>
        <span className="art-stamp" aria-hidden="true">H<br />✳<br />M</span>
      </aside>
    </main>
  );
}
