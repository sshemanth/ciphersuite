import { ArrowRight, BarChart3, Bot, Briefcase, Building2, Check, ChevronRight, FolderKanban, HardHat, Headphones, Layers, Menu, Package, Receipt, ShieldCheck, Sparkles, Users, UserCheck, Workflow, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { LandingPage as DetailedLandingPage } from './LandingPage';
import type { LandingPageProps } from './LandingPage';
import { CipherLogo } from './CipherLogo';

const departments = [
  { icon: Briefcase, name: 'Sales & CRM', description: 'Build relationships, manage contacts and move every opportunity forward.', color: 'coral' },
  { icon: Receipt, name: 'Finance', description: 'Keep invoices, payments and business finances in one clear view.', color: 'teal' },
  { icon: Users, name: 'Human resources', description: 'Give your people, attendance and leave a connected home.', color: 'purple' },
  { icon: Package, name: 'Inventory', description: 'Track products, stock levels and purchasing across your business.', color: 'blue' },
  { icon: FolderKanban, name: 'Projects', description: 'Bring tasks, milestones and your team together around the work.', color: 'amber' },
  { icon: Headphones, name: 'Customer support', description: 'Organize requests and help your customers with shared context.', color: 'teal' },
  { icon: UserCheck, name: 'Recruitment', description: 'Manage candidates and keep your hiring pipeline moving.', color: 'purple' },
];

export function ProductLandingPage(props: LandingPageProps) {
  const [pageHash, setPageHash] = useState(window.location.hash);
  useEffect(() => {
    const update = () => setPageHash(window.location.hash);
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  const [menuOpen, setMenuOpen] = useState(false);
  const [preview, setPreview] = useState<'Overview' | 'Sales pipeline' | 'Departments'>('Overview');
  const start = props.isAuthenticated ? props.onOpenWorkspace : props.onEnterSignup;
  if (pageHash === '#pricing' || pageHash === '#about') return <DetailedLandingPage {...props} />;
  return <div className="product-site">
    <div className="site-announcement"><Sparkles size={14} /> A connected workspace for every part of your business <a href="#intelligence">Meet your AI workspace <ArrowRight size={13} /></a></div>
    <header className="site-header">
      <a className="site-brand" href="#home" aria-label="CipherSuite home"><CipherLogo className="w-9 h-9" />Cipher<span>Suite</span></a>
      <button className="site-mobile-toggle" aria-label={menuOpen ? 'Close menu' : 'Open menu'} aria-expanded={menuOpen} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X /> : <Menu />}</button>
      <nav className={menuOpen ? 'site-nav open' : 'site-nav'} aria-label="Main navigation">
        <a href="#platform" onClick={() => setMenuOpen(false)}>Platform</a><a href="#departments" onClick={() => setMenuOpen(false)}>Departments</a><a href="#industries" onClick={() => setMenuOpen(false)}>Industries</a><a href="#intelligence" onClick={() => setMenuOpen(false)}>AI workspace</a><a href="#pricing" onClick={() => setMenuOpen(false)}>Pricing</a><a href="/security">Security</a>
      </nav>
      <div className="site-account"><button onClick={props.isAuthenticated ? props.onOpenWorkspace : props.onEnterLogin}>{props.isAuthenticated ? 'My workspace' : 'Log in'}</button><button className="cs-button primary" onClick={start}>Get started <ArrowRight size={15} /></button></div>
    </header>
    <main>
      <section className="site-hero" id="home">
        <div className="hero-eyebrow"><span /> ONE BUSINESS. ONE CONNECTED WORKSPACE.</div>
        <h1>Less busywork.<br />More <span>business.</span></h1>
        <p>Your customers, people, projects and finances. Finally together in one beautifully simple business suite.</p>
        <div className="hero-actions"><button className="cs-button primary" onClick={start}>{props.isAuthenticated ? `Open ${props.companyName || 'your workspace'}` : 'Build your workspace'}<ArrowRight size={17} /></button><button className="cs-button secondary" onClick={props.onLaunchDemo} disabled={props.demoLoading}>{props.demoLoading ? 'Opening demo…' : 'Explore the live demo'}<ChevronRight size={17} /></button></div>
        <div className="hero-assurances"><span><Check size={14} /> Seven connected departments</span><span><Check size={14} /> Built for your industry</span><span><Check size={14} /> AI in your workflow</span></div>
        <div className="product-preview" id="platform">
          <aside className="preview-sidebar"><div className="preview-wordmark"><Layers size={19} /> Your workspace</div>{(['Overview', 'Sales pipeline', 'Departments'] as const).map((label, i) => <button key={label} className={preview === label ? 'selected' : ''} onClick={() => setPreview(label)}>{i === 0 ? <BarChart3 size={16} /> : i === 1 ? <Briefcase size={16} /> : <Layers size={16} />}{label}</button>)}<div className="preview-ai"><Sparkles size={17} /><strong>A little help. A lot of progress.</strong><span>Your AI workspace is one click away.</span></div></aside>
          <div className="preview-main"><div className="preview-topline"><span>Workspace / {preview}</span><span className="preview-demo-label">Illustrative preview</span></div><div className="preview-heading"><div><h2>{preview === 'Overview' ? 'A clear view of your business' : preview === 'Sales pipeline' ? 'Every opportunity, moving forward' : 'Better together, by design'}</h2><p>Everything you need to focus on what comes next.</p></div><span className="preview-avatar">CS</span></div>
          {preview === 'Overview' ? <><div className="preview-metrics">{[['Revenue', '$48,250', 'Finance'], ['Open deals', '24', 'Sales & CRM'], ['Active projects', '12', 'Projects'], ['Team members', '18', 'People']].map(([label, value, sub]) => <div key={label}><span>{label}</span><strong>{value}</strong><small>{sub}</small></div>)}</div><div className="preview-panels"><div className="preview-chart"><div className="preview-panel-title">Revenue overview <span>Last 6 months</span></div><div className="chart-bars">{[35, 48, 42, 66, 58, 84].map((height, i) => <div key={i}><span style={{ height: `${height}%` }} /><small>{['Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'][i]}</small></div>)}</div></div><div className="preview-activity"><div className="preview-panel-title">Your next steps</div>{['Follow up on a proposal', 'Review outstanding invoices', 'Plan your next milestone'].map((task, i) => <div className="preview-task" key={task}><span>{i + 1}</span><div><strong>{task}</strong><small>{['Sales & CRM', 'Finance', 'Projects'][i]}</small></div><ChevronRight size={14} /></div>)}</div></div></> : preview === 'Sales pipeline' ? <div className="preview-kanban">{['Qualified', 'Proposal', 'Negotiation'].map((stage, i) => <div key={stage}><h3>{stage}<span>2</span></h3>{['Workspace rollout', 'Service agreement'].map((deal, j) => <article key={deal}><small>OPPORTUNITY {i * 2 + j + 1}</small><strong>{deal}</strong><p>{['$12,000', '$8,500'][j]}</p><span className="pipeline-tag">{stage}</span></article>)}</div>)}</div> : <div className="preview-departments">{departments.map(({ icon: Icon, name, color }) => <div key={name}><span className={`department-icon ${color}`}><Icon size={19} /></span><strong>{name}</strong><Check size={15} /></div>)}</div>}
          </div>
        </div>
      </section>
      <section className="site-section departments-section" id="departments"><div className="section-heading"><span className="section-eyebrow">A SUITE THAT WORKS AS ONE</span><h2>Every team. On the same page.</h2><p>Start with the tools you need. Bring the rest together as you grow.</p></div><div className="department-grid">{departments.map(({ icon: Icon, name, description, color }) => <article className="department-card" key={name}><span className={`department-icon ${color}`}><Icon size={22} /></span><h3>{name}</h3><p>{description}</p><button onClick={props.onLaunchDemo} disabled={props.demoLoading}>Explore workspace <ArrowRight size={15} /></button></article>)}<article className="department-card connected-card"><Workflow size={25} /><h3>The connection is the difference.</h3><p>Shared records, analytics and automation bring your departments together.</p><a href="#intelligence">Discover the AI workspace <ArrowRight size={15} /></a></article></div></section>
      <section className="site-section intelligence-section" id="intelligence"><div><span className="section-eyebrow">MEET YOUR NEW WORK PARTNER</span><h2>Your business context.<br />Your next best move.</h2><p>Work with your assistant to create records, find information and move through business tasks. Review execution receipts and return to the records behind the work.</p><button className="cs-button primary" onClick={props.onLaunchDemo} disabled={props.demoLoading}>Explore the AI workspace <ArrowRight size={16} /></button></div><div className="ai-conversation"><div><span className="department-icon purple"><Bot size={22} /></span><strong>CipherSuite AI</strong><span className="preview-demo-label">Example workflow</span></div><p className="ai-message user">Help me add a new product to inventory.</p><p className="ai-message">Let’s get the details together. What is the product name, SKU and unit price?</p><div className="ai-context"><ShieldCheck size={17} /> Connected to your permitted business records</div></div></section>
      <section className="site-section" id="industries"><div className="section-heading"><span className="section-eyebrow">BUILT AROUND YOUR BUSINESS</span><h2>Your industry has its own way of working.</h2><p>Your software should understand it.</p></div><div className="industry-grid">{[{ icon: Building2, name: 'Real estate', category: 'real_estate' as const, text: 'Connect property inventory, broker leads, buyers and payment schedules.' }, { icon: HardHat, name: 'Construction', category: 'construction' as const, text: 'Bring site progress, contractors, purchasing and project delivery together.' }, { icon: Briefcase, name: 'Everyday business', category: 'general' as const, text: 'A connected foundation for customer relationships and daily operations.' }].map(({ icon: Icon, name, category, text }) => <article key={category}><Icon size={29} /><h3>{name}</h3><p>{text}</p><button onClick={() => props.onEnterSignupWithCategory ? props.onEnterSignupWithCategory(category) : start()}>Build your workspace <ArrowRight size={16} /></button></article>)}</div></section>
      <section className="site-cta"><span className="section-eyebrow">MAKE ROOM FOR WHAT’S NEXT</span><h2>One workspace. A better workday.</h2><p>Give your team a simpler way to move the business forward.</p><button className="cs-button primary" onClick={start}>Get started with CipherSuite <ArrowRight size={16} /></button>{props.onOpenContact && <button className="contact-link" onClick={props.onOpenContact}>Talk to us</button>}</section>
    </main>
    <footer className="site-footer"><a className="site-brand" href="#home"><CipherLogo className="w-7 h-7" />Cipher<span>Suite</span></a><p>Connected teams. Clearer work.</p><a href="/security">Security & trust</a><span>© {new Date().getFullYear()} CipherSuite</span></footer>
  </div>;
}
