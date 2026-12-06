import { lazy, Suspense, useMemo } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import Home from './overlay/Home';
import ProjectDetailPage from './components/ProjectDetail';
import useLenis from './hooks/useLocomotiveScroll';
import { hasWebGL } from './experience/webgl';

const V2 = lazy(() => import('./v2/V2'));

export default function App() {
    const location = useLocation();
    useLenis();
    const webgl = useMemo(() => hasWebGL(), []);

    return (
        <Routes location={location}>
            <Route path="/" element={<Home webgl={webgl} />} />
            <Route path="/projects/:slug" element={<ProjectDetailPage />} />
            <Route path="/v2/*" element={<Suspense fallback={<div style={{ position: 'fixed', inset: 0, background: '#000' }} />}><V2 webgl={webgl} /></Suspense>} />
        </Routes>
    );
}
