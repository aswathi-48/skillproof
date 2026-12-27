'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useApi } from '@/lib/api';
import { Loading, Page, Passport } from '@/components/ui';

export default function MyPassport() {
  const { data, error } = useApi('/candidate/skill-passport');
  const [share, setShare] = useState({ url: '', qr: '' });
  useEffect(() => {
    if (!data) return;
    const url = `${window.location.origin}/p/${data.passport.slug}`;
    QRCode.toDataURL(url, { width: 140, margin: 1 }).then((qr) => setShare({ url, qr }));
  }, [data]);
  return (
    <Page title="Skill Passport" actions={<button className="no-print" onClick={() => window.print()}>Download report (PDF)</button>}>
      <Loading data={data} error={error}>{() => (
        <div className="stack">
          {data.public ? (
            <div className="card row">
              {share.qr && <img src={share.qr} alt="QR code for your passport" />}
              <div>
                <p><a href={share.url} target="_blank">{share.url}</a></p>
                <button className="ghost no-print" onClick={() => navigator.clipboard.writeText(share.url)}>Copy link</button>
              </div>
            </div>
          ) : (
            <p className="notice bad">Your passport is private. <Link href="/candidate/profile">Turn on public visibility</Link> to share it.</p>
          )}
          <Passport p={data.passport} />
        </div>
      )}</Loading>
    </Page>
  );
}
