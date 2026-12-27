'use client';
import { use, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { useApi } from '@/lib/api';
import { Loading, Passport } from '@/components/ui';

export default function PublicPassport({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  const { data, error } = useApi(`/passport/${encodeURIComponent(slug)}`);
  const [qr, setQr] = useState('');
  useEffect(() => {
    QRCode.toDataURL(window.location.href, { width: 140, margin: 1 }).then(setQr);
  }, []);
  return (
    <Loading data={data} error={error && 'This Skill Passport is private or does not exist.'}>{() => (
      <>
        <Passport p={data.passport} />
        <div className="row" style={{ marginTop: '1.5rem' }}>
          {qr && <img src={qr} alt="QR code for this passport" />}
          <button className="no-print" onClick={() => window.print()}>Download report (PDF)</button>
        </div>
      </>
    )}</Loading>
  );
}
