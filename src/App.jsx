import { lazy, Suspense, useMemo } from 'react';
import { Routes, Route, Navigate, useLocation, useParams } from 'react-router-dom';
import useLenis from './hooks/useLocomotiveScroll';
import { hasWebGL } from './experience/webgl';

const V2 = lazy(() => import('./v2/V2'));

/** Old addresses (/v2/..., and the first site's /projects/...) land on the same page here. */
function Moved() {
    const { pathname, search, hash } = useLocation();
    return <Navigate replace to={(pathname.replace(/^\/v2(?=\/|$)/, '') || '/') + search + hash} />;
}
function OldProject() {
    const { slug } = useParams();
    return <Navigate replace to={`/work/${slug}`} />;
}

export default function App() {
    useLenis();
    const webgl = useMemo(() => hasWebGL(), []);

    return (
        <Routes>
            <Route path="/v2/*" element={<Moved />} />
            <Route path="/projects/:slug" element={<OldProject />} />
            <Route path="/*" element={<Suspense fallback={<div style={{ position: 'fixed', inset: 0, background: '#000' }} />}><V2 webgl={webgl} /></Suspense>} />
        </Routes>
    );
}
