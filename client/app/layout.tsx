import './globals.css';

export const metadata = {
  title: 'SkillProof — Skills that are proven, not just claimed',
  description: 'Practical skill assessment, project verification and shareable Skill Passports.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
