import Link from 'next/link';

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="site">
      <header className="topbar">
        <div className="topbar-inner">
          <Link href="/" className="logo">Skill<b>Proof</b></Link>
          <nav>
            <Link href="/how-it-works">How it works</Link>
            <Link href="/candidates">For candidates</Link>
            <Link href="/companies">For companies</Link>
            <Link href="/institutes">For institutes</Link>
            <Link href="/skills">Skills</Link>
          </nav>
          <Link href="/login" className="signin">Log in</Link>
          <Link href="/register" className="button cta">Register</Link>
        </div>
      </header>
      <main className="wrap">{children}</main>
      <footer className="footer">
        <div className="footer-inner">
          <span>SkillProof · Skills that are proven, not just claimed.</span>
          <span>
            <Link href="/about">About</Link>
            <Link href="/contact">Contact</Link>
            <Link href="/terms">Terms &amp; privacy</Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
