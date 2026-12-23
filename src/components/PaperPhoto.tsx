import { useRef, useState } from 'react';
import { Camera, Trash2 } from 'lucide-react';
import { compressImage } from '../lib/image';

type Props = { value: string | null; onChange: (dataUrl: string | null) => void; onError: (m: string) => void; label?: string };

/** Optional photo of the paper slip. */
export default function PaperPhoto({ value, onChange, onError, label = 'Add a photo of your paper (optional)' }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  const pick = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try { onChange(await compressImage(file)); }
    catch (e) { onError(e instanceof Error ? e.message : 'Could not use that image.'); }
    finally { setBusy(false); if (input.current) input.current.value = ''; }
  };

  return (
    <div className="paper-photo" style={{ display: 'grid', gap: 8, margin: '10px 0' }}>
      <input ref={input} type="file" accept="image/*" hidden onChange={e => pick(e.target.files?.[0])} />
      {value && <img src={value} alt="Paper slip" style={{ maxWidth: '100%', maxHeight: 220, borderRadius: 12, objectFit: 'contain' }} />}
      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="small-action" disabled={busy} onClick={() => input.current?.click()}>
          <Camera size={14} /> {busy ? 'Processing…' : value ? 'Change photo' : label}
        </button>
        {value && <button type="button" className="small-action" onClick={() => onChange(null)}><Trash2 size={14} /> Remove</button>}
      </div>
    </div>
  );
}
