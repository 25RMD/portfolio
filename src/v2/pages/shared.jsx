import { useEffect, useState } from 'react';
import { getLenis } from '../../hooks/useLocomotiveScroll';
import { EMAIL } from '../data';
import { director } from '../engine/director';
import { lagosTime, lagosDaylight } from '../ctx';
import { sound } from '../audio';

export function Clock() {
    const [t, setT] = useState(lagosTime);
    useEffect(() => {
        const id = setInterval(() => setT(lagosTime()), 15000);
        return () => clearInterval(id);
    }, []);
    return <time>{t}</time>;
}


export function MailLink() {
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        try { await navigator.clipboard.writeText(EMAIL); setCopied(true); sound.chime(); setTimeout(() => setCopied(false), 1800); } catch { /* no clipboard */ }
    };
    return (
        <div className="v2-mail">
            <a className="v2-mail-link" href={`mailto:${EMAIL}`} data-cursor="Write">
                <span>{EMAIL}</span>
            </a>
            <button className="v2-link v2-copy" onClick={copy}>{copied ? 'Copied to clipboard' : 'Copy address'}</button>
        </div>
    );
}

export function ContactForm() {
    const [data, setData] = useState({ name: '', email: '', message: '' });
    const [sent, setSent] = useState(false);
    const on = e => setData(d => ({ ...d, [e.target.name]: e.target.value }));
    const submit = e => {
        e.preventDefault();
        const subject = `Message from ${data.name}, via your portfolio`;
        const body = `Name: ${data.name}
Email: ${data.email}

${data.message}`;
        window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        setSent(true);
        setTimeout(() => setSent(false), 2500);
    };
    return (
        <form className="v2-form" onSubmit={submit}>
            <label><span>Your name</span><input name="name" required value={data.name} onChange={on} autoComplete="name" /></label>
            <label><span>Your email</span><input name="email" type="email" required value={data.email} onChange={on} autoComplete="email" /></label>
            <label className="wide"><span>What&rsquo;s the role or project?</span><input name="message" required value={data.message} onChange={on} /></label>
            <button type="submit" className="v2-btn" data-magnetic>{sent ? 'Opening your mail app' : 'Send message'} <span className="v2-arrow">&rarr;</span></button>
        </form>
    );
}

function Particles() {
    const [day, setDay] = useState(() => lagosDaylight());
    useEffect(() => {
        const id = setInterval(() => setDay(lagosDaylight()), 60000);
        return () => clearInterval(id);
    }, []);
    const N = director.engine?.N ?? 65536;
    if (day > 0.5) return <p className="v2-dim">Made of {N.toLocaleString('en-US')} particles, give or take</p>;
    return <p className="v2-dim">Made of {N.toLocaleString('en-US')} particles. It&rsquo;s night in Nigeria, so some are asleep</p>;
}

export function Footer() {
    const top = () => getLenis()?.scrollTo(0, { duration: 2.6, easing: t => 1 - Math.pow(1 - t, 4) });
    return (
        <footer className="v2-foot">
            <div className="v2-foot-row">
                <p>&copy; {new Date().getFullYear()} Daniel Utho <span className="v2-dim">/ 25RMD</span></p>
                <Particles />
                <button className="v2-link" onClick={top} data-magnetic>Back to top &uarr;</button>
            </div>
            <p className="v2-wordmark" data-wordmark aria-hidden="true">Daniel Utho</p>
        </footer>
    );
}
