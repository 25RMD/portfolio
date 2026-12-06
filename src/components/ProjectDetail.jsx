import { useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { getProjectBySlug } from '../data/projects';
import { getLenis } from '../hooks/useLocomotiveScroll';

export default function ProjectDetailPage() {
    const { slug } = useParams();
    const navigate = useNavigate();
    const project = getProjectBySlug(slug);

    const close = () => navigate('/');

    useEffect(() => {
        window.scrollTo(0, 0);
        getLenis()?.scrollTo(0, { immediate: true });
        document.title = project ? `${project.title} — Daniel Utho` : 'Daniel Utho';
        return () => { document.title = 'Daniel Utho — Software developer'; };
    }, [slug, project]);

    if (!project) {
        return (
            <main className="case">
                <h1>Project not found</h1>
                <button className="btn" onClick={close}>Back to the walk</button>
            </main>
        );
    }

    const apps = project.appImage ? (Array.isArray(project.appImage) ? project.appImage : [project.appImage]) : [];

    return (
        <main className="case">
            <button className="case-close text-link" onClick={close}>Back to the walk</button>
            <header className="case-head">
                <h1>{project.title}</h1>
                <div className="case-facts">
                    <p className="lead">{project.description}</p>
                    <dl>
                        <div><dt>Role</dt><dd>{project.role}</dd></div>
                        <div><dt>Year</dt><dd>{project.year}</dd></div>
                        <div><dt>Kind</dt><dd>{project.tags.join(' · ')}</dd></div>
                    </dl>
                    {project.link && <a className="btn" href={project.link} target="_blank" rel="noopener noreferrer">Visit site</a>}
                </div>
            </header>

            {project.websiteImage && (
                <section className="case-shot" aria-labelledby="web-title">
                    <h2 id="web-title">Web platform</h2>
                    <img src={project.websiteImage} alt={`${project.title} website`} width="1600" height="1000" />
                </section>
            )}

            {apps.length > 0 && (
                <section className="case-apps" aria-labelledby="app-title">
                    <h2 id="app-title">Mobile application</h2>
                    <div className="case-phones">
                        {apps.map((src, i) => <img key={src} src={src} alt={`${project.title} app screen ${i + 1}`} width="390" height="845" loading="lazy" />)}
                    </div>
                </section>
            )}
        </main>
    );
}
