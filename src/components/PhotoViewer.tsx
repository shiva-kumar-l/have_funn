export default function PhotoViewer({ src, onClose }: { src: string; onClose: () => void }) {
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.8)', display: 'grid', placeItems: 'center', zIndex: 50, padding: 16 }}>
      <img src={src} alt="Paper slip" style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 12 }} />
    </div>
  );
}
