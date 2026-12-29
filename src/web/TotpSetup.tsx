import qrcode from 'qrcode-generator';
import { useState } from 'react';

/** Drawn in the browser, so the secret is never sent anywhere else. */
function QrCode({ text }: { text: string }) {
  const qr = qrcode(0, 'M');
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let path = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) path += `M${x} ${y}h1v1h-1z`;
  return (
    <svg className="qr" viewBox={`-4 -4 ${n + 8} ${n + 8}`} role="img" aria-label="QR code for your authenticator app">
      <rect x="-4" y="-4" width={n + 8} height={n + 8} fill="#fff" />
      <path d={path} fill="#000" />
    </svg>
  );
}

export function TotpSetup({ secret, uri }: { secret: string; uri: string }) {
  const [copied, setCopied] = useState('');
  const copy = () => navigator.clipboard.writeText(secret).then(() => setCopied('Copied'), () => setCopied('Press and hold the key to copy it'));
  return (
    <div>
      <p className="sub">Scan this with your authenticator app, then enter the code it shows.</p>
      <QrCode text={uri} />
      <p className="sub">Can’t scan it? <a href={uri}>Open it in an authenticator app on this device</a>, or copy the key.</p>
      <button type="button" onClick={copy}>Copy key</button> <span role="status" className="sub">{copied}</span>
      <p><code style={{ wordBreak: 'break-all', userSelect: 'all' }}>{secret}</code></p>
    </div>
  );
}
