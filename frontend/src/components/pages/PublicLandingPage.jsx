import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { apiFetch } from '../../api';
import { captureAttribution } from '../../utils/attribution';
import PageRenderer from './PageRenderer';

// The live landing page buyers open from an ad: /p/<store slug>/<page slug>
export default function PublicLandingPage({ storeSlug, pageSlug }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    captureAttribution(storeSlug);
    apiFetch(`/api/funnels/${encodeURIComponent(storeSlug)}/pages/${encodeURIComponent(pageSlug)}`)
      .then((d) => {
        setData(d);
        document.title = `${d.page.title} · ${d.store.name}`;
      })
      .catch(() => setError('This page is not available.'));
  }, [storeSlug, pageSlug]);

  if (error) {
    return <div className="min-h-screen flex items-center justify-center text-[14px] text-slate-600 p-6 text-center">{error}</div>;
  }
  if (!data) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500">
        <Loader2 className="w-5 h-5 animate-spin" />
      </div>
    );
  }
  return (
    <div className="min-h-screen" style={{ background: data.page.theme?.background || '#fff' }}>
      <div className="mx-auto max-w-[480px] shadow-sm">
        <PageRenderer page={data.page} products={data.products} store={data.store} />
      </div>
    </div>
  );
}
