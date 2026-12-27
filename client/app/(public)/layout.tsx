import Link from 'next/link';

export default function PublicLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <div className="topbar">
        <Link href="/" className="logo">Skill<b>Proof</b></Link>
        <nav>
          <Link href="/how-it-works">How it works</Link>
          <Link href="/candidates">For candidates</Link>
          <Link href="/companies">For companies</Link>
          <Link href="/institutes">For institutes</Link>
          <Link href="/skills">Skills</Link>
          <Link href="/about">About</Link>
          <Link href="/contact">Contact</Link>
          <Link href="/terms">Terms &amp; privacy</Link>
        </nav>
        <Link href="/login">Log in</Link>
        <Link href="/register" className="button">Register</Link>
      </div>
      <main className="wrap">{children}</main>
    </>
  );
}
