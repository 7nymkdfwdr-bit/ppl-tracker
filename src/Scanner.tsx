import { useEffect, useRef, useState } from 'react';
import { validBarcode } from './food';

/** Full-screen camera barcode reader (EAN/UPC), with manual entry as a fallback. */
export default function Scanner({ onCode, onClose }: { onCode: (code: string) => void; onClose: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [err, setErr] = useState('');
  const [typed, setTyped] = useState('');

  useEffect(() => {
    let stop: (() => void) | null = null, dead = false;
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('Camera not available in this browser.');
        const [{ BrowserMultiFormatReader }, { DecodeHintType, BarcodeFormat }] = await Promise.all([import('@zxing/browser'), import('@zxing/library')]);
        const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]]]);
        const reader = new BrowserMultiFormatReader(hints);
        const v = video.current!;
        v.setAttribute('playsinline', ''); v.muted = true;
        // The callback can fire before decodeFromConstraints resolves, so use the controls it is handed.
        const controls = await reader.decodeFromConstraints({ video: { facingMode: { ideal: 'environment' } } }, v, (res, _err, ctl) => {
          if (res && !dead) { dead = true; ctl.stop(); try { navigator.vibrate?.(80); } catch { /* */ } onCode(res.getText()); }
        });
        stop = () => controls.stop();
        if (dead) controls.stop();
      } catch (e) {
        const name = (e as Error).name;
        setErr(name === 'NotAllowedError' ? 'Camera permission was denied. Allow it in Settings → Safari → Camera, or type the barcode below.'
          : (e as Error).message || 'Could not start the camera. Type the barcode below.');
      }
    })();
    return () => { dead = true; stop?.(); };
  }, [onCode]);

  const submit = () => { const c = typed.replace(/\D/g, ''); if (validBarcode(c)) onCode(c); else setErr('Barcodes are 8–14 digits.'); };

  return (
    <div className="scanner" role="dialog" aria-label="Scan barcode">
      <div className="scan-view">
        <video ref={video} muted playsInline />
        <span className="scan-frame" aria-hidden />
      </div>
      <p className="muted small center">{err || 'Point the camera at the barcode. It reads on its own.'}</p>
      <div className="inline">
        <input inputMode="numeric" placeholder="Or type the barcode number" value={typed} onChange={e => setTyped(e.target.value)} aria-label="Barcode number" onKeyDown={e => e.key === 'Enter' && submit()} />
        <button className="btn" onClick={submit}>Look up</button>
      </div>
      <button className="btn ghost" onClick={onClose}>Cancel</button>
    </div>
  );
}
