import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  ChefHat,
  ClipboardCheck,
  Croissant,
  FileLock2,
  Landmark,
  MessageCircle,
  Plus,
  Receipt,
  ScrollText,
  ShieldCheck,
  Smartphone,
  Store,
  Truck,
  Wallet,
} from 'lucide-react';
import SEO from '@/components/SEO';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { HeroMockup } from '@/components/landing/HeroMockup';
import { CountUp, RotatingWord, useInView } from '@/components/landing/motion';
import { cn } from '@/lib/utils';

/**
 * Public landing page — marketing surface (more expressive than app screens, still disciplined).
 * Showcase network: Pidol's Bakeshop and its family of brands, shown with SAMPLE data.
 * Rules kept: no invented testimonials or client logos, no fake business stats about real brands,
 * fee language stays "estimate", billing documents are internal (not BIR ORs / Sales Invoices).
 */

const INK = 'bg-[#0A0F1E]';
const WARM = '#F5B544'; // pandesal crust — the one accent on dark surfaces

/* ------------------------------------------------------------------ nav */

const LandingNav: React.FC = () => {
  const [solid, setSolid] = useState(false);
  useEffect(() => {
    const on = () => setSolid(window.scrollY > 24);
    on();
    window.addEventListener('scroll', on, { passive: true });
    return () => window.removeEventListener('scroll', on);
  }, []);
  const links = [
    ['Product', '#product'],
    ['A day in the network', '#story'],
    ['Brands', '#brands'],
    ['FAQ', '#faq'],
  ];
  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-50 transition-colors duration-200',
        solid ? 'border-b border-black/5 bg-white/85 backdrop-blur-md' : 'bg-transparent'
      )}
    >
      <nav className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-5 sm:px-8" aria-label="Main">
        <Link to="/" className="flex items-center gap-2.5" aria-label="FranchiseHub home">
          <span className={cn('grid size-8 place-items-center rounded-lg text-sm font-bold', solid ? 'bg-[#0A0F1E] text-white' : 'bg-white text-[#0A0F1E]')}>
            F
          </span>
          <span className={cn('text-[15px] font-semibold tracking-tight', solid ? 'text-[#0A0F1E]' : 'text-white')} translate="no">
            FranchiseHub
          </span>
        </Link>
        <ul className="hidden items-center gap-7 md:flex">
          {links.map(([l, h]) => (
            <li key={h}>
              <a href={h} className={cn('text-sm transition-colors', solid ? 'text-[#4B5563] hover:text-[#0A0F1E]' : 'text-white/70 hover:text-white')}>
                {l}
              </a>
            </li>
          ))}
        </ul>
        <div className="ml-auto flex items-center gap-2">
          <Link
            to="/login"
            className={cn('hidden h-9 items-center rounded-md px-3.5 text-sm font-medium sm:inline-flex', solid ? 'text-[#0A0F1E] hover:bg-black/5' : 'text-white hover:bg-white/10')}
          >
            Sign in
          </Link>
          <Link
            to="/login"
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-md px-3.5 text-sm font-semibold transition-colors',
              solid ? 'bg-[#1E3A8A] text-white hover:bg-[#1E3A8A]/90' : 'bg-white text-[#0A0F1E] hover:bg-white/90'
            )}
          >
            Open live demo <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </div>
      </nav>
    </header>
  );
};

/* ------------------------------------------------------------------ hero */

const Hero: React.FC = () => (
  <section className={cn(INK, 'relative overflow-hidden pb-28 pt-32 text-white sm:pt-40')} aria-labelledby="hero-title">
    <div className="lp-grid-bg pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_top,black_30%,transparent_75%)]" />
    <div
      className="pointer-events-none absolute left-1/2 top-[-280px] h-[620px] w-[980px] -translate-x-1/2 rounded-full opacity-40 blur-3xl"
      style={{ background: 'radial-gradient(closest-side, rgba(37,125,224,0.55), transparent)' }}
      aria-hidden="true"
    />
    <div className="relative mx-auto max-w-7xl px-5 sm:px-8">
      <div className="mx-auto max-w-4xl text-center">
        <a
          href="#brands"
          className="group inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 py-1 pl-1 pr-3 text-xs text-white/80 transition-colors hover:border-white/30"
        >
          <span className="rounded-full px-2 py-0.5 text-[11px] font-semibold text-[#0A0F1E]" style={{ background: WARM }}>
            Showcase
          </span>
          See how the Pidol's family of brands runs on one platform
          <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </a>

        <h1 id="hero-title" className="mt-7 text-white text-[42px] font-semibold leading-[1.04] tracking-[-0.035em] sm:text-6xl lg:text-[76px]">
          Every branch's{' '}
          <RotatingWord words={['sales.', 'orders.', 'royalties.', 'reports.']} className="text-[#F5B544]" />
          <br className="hidden sm:block" /> One control tower.
        </h1>

        <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-white/65">
          FranchiseHub replaces the group chats, spreadsheets and shared drives behind your franchise. Head office sees the whole
          network before the first pandesal batch cools; branches report in one screen and get back to baking.
        </p>

        <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            to="/login"
            className="inline-flex h-12 items-center gap-2 rounded-lg bg-white px-6 text-[15px] font-semibold text-[#0A0F1E] shadow-[0_8px_30px_-6px_rgba(255,255,255,0.35)] transition-transform hover:-translate-y-px"
          >
            Explore the live demo <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
          <Link
            to="/apply"
            className="inline-flex h-12 items-center rounded-lg border border-white/20 px-6 text-[15px] font-medium text-white transition-colors hover:bg-white/10"
          >
            Apply for a franchise
          </Link>
        </div>

        <ul className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-white/50">
          {['Internal billing only — never BIR receipts', 'Built for RA 10173 data privacy', 'Every change audited'].map((t) => (
            <li key={t} className="flex items-center gap-1.5">
              <BadgeCheck className="size-3.5 text-white/60" aria-hidden="true" />
              {t}
            </li>
          ))}
        </ul>
      </div>

      <div className="relative mx-auto mt-16 max-w-5xl">
        <HeroMockup />
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ marquee */

const MARQUEE = [
  "Pidol's Bakeshop · Davao",
  "Pidol's Bakeshop · Zamboanga",
  'Krispy Papi · Silang',
  "Pidol's Bakeshop · Angeles",
  "Pidol's Bakeshop · Sto. Tomas",
  "Pidol's Bakeshop · Dasmariñas",
  'Your next branch',
];

const Marquee: React.FC = () => (
  <section className="border-b bg-white py-7" aria-label="Branches in the showcase network">
    <p className="text-center text-xs font-medium text-[#6B7280]">From Angeles to Zamboanga — one shared record for every branch</p>
    <div className="relative mt-5 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]">
      <div className="lp-marquee flex w-max gap-3">
        {[...MARQUEE, ...MARQUEE].map((b, i) => (
          <span
            key={i}
            aria-hidden={i >= MARQUEE.length}
            className="flex items-center gap-2 whitespace-nowrap rounded-full border bg-[#F9FAFB] px-4 py-2 text-sm text-[#374151]"
          >
            <Store className="size-3.5 text-[#9CA3AF]" aria-hidden="true" />
            {b}
          </span>
        ))}
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ before / after */

const Bubble: React.FC<{ who: string; children: React.ReactNode; me?: boolean; delay?: number }> = ({ who, children, me }) => (
  <div className={cn('flex flex-col', me ? 'items-end' : 'items-start')}>
    <span className="mb-0.5 px-1 text-[10px] text-[#9CA3AF]">{who}</span>
    <span className={cn('max-w-[85%] rounded-2xl px-3 py-2 text-[13px] leading-snug', me ? 'rounded-br-md bg-[#2563EB] text-white' : 'rounded-bl-md bg-[#F3F4F6] text-[#111827]')}>
      {children}
    </span>
  </div>
);

const BeforeAfter: React.FC = () => (
  <section id="product" className="scroll-mt-20 bg-white py-24 sm:py-32" aria-labelledby="ba-title">
    <div className="mx-auto max-w-7xl px-5 sm:px-8">
      <div className="max-w-2xl">
        <p className="text-sm font-semibold" style={{ color: '#B7791F' }}>
          The problem
        </p>
        <h2 id="ba-title" className="mt-3 text-4xl font-semibold tracking-[-0.03em] text-[#0A0F1E] sm:text-5xl">
          Your franchise already runs on group chats.
        </h2>
        <p className="mt-4 text-lg text-[#4B5563]">
          Sales photos at 10 PM, royalty math in a spreadsheet only one person understands, supply orders lost between threads.
          It works — until you open your fifth branch.
        </p>
      </div>

      <div className="mt-14 grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border bg-[#FAFAF9] p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#6B7280]">
            <MessageCircle className="size-4" aria-hidden="true" /> Today: the branch group chat
          </div>
          <div className="mt-5 space-y-3">
            <Bubble who="Branch · Davao">Boss, sales kahapon po ₱18,420 🙏 picture ng Z-reading sa baba</Bubble>
            <Bubble who="Branch · Angeles">Ubos na po monggo at harina. Pa-order po ulit 😅</Bubble>
            <Bubble who="Head office" me>
              Sino may latest na sales file? Yung sa Sto. Tomas wala pa
            </Bubble>
            <Bubble who="Branch · Sto. Tomas">Sorry po sir, bukas ko na send lahat ng week</Bubble>
            <Bubble who="Head office" me>
              Magkano royalty ng Zamboanga last month? 🤔
            </Bubble>
          </div>
        </div>

        <div className="rounded-2xl border border-[#1E3A8A]/15 bg-[#F5F8FF] p-6">
          <div className="flex items-center gap-2 text-sm font-semibold text-[#1E3A8A]">
            <BadgeCheck className="size-4" aria-hidden="true" /> With FranchiseHub
          </div>
          <ul className="mt-5 space-y-3">
            {[
              [Receipt, 'Daily sales report per branch', 'Submitted in one screen, with proof attached, reviewed by head office.'],
              [Truck, 'Supply orders with approval', 'From the approved catalog, approved by head office, tracked to delivery.'],
              [Landmark, 'Royalty with its basis', 'Sales basis → rate → fee, per branch. No mystery totals, no disputes.'],
              [ScrollText, 'One record, full history', 'Who submitted, who approved, when and why — kept for every change.'],
            ].map(([Icon, t, d]) => {
              const I = Icon as React.ElementType;
              return (
                <li key={t as string} className="flex gap-3 rounded-xl border border-[#1E3A8A]/10 bg-white p-3.5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#1E3A8A]/[0.07] text-[#1E3A8A]">
                    <I className="size-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block text-sm font-semibold text-[#0A0F1E]">{t as string}</span>
                    <span className="block text-sm text-[#4B5563]">{d as string}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ sticky story */

const STEPS = [
  {
    time: '9:12 PM',
    title: 'The branch closes and reports.',
    body: "The Davao crew enters today's gross sales and transactions, attaches the Z-reading photo, and submits. No chat thread, no spreadsheet.",
    icon: Smartphone,
    visual: { label: "Pidol's Bakeshop · Davao", head: "Today's sales report", rows: [['Gross sales', '₱18,420.00'], ['Transactions', '612'], ['Proof', 'Z-reading.jpg']], cta: 'Submitted · head office will review' },
  },
  {
    time: '9:30 PM',
    title: 'Head office reviews in one queue.',
    body: 'Every branch report lands in a single review queue. Approve with one click, or return it with a note the branch actually sees.',
    icon: ClipboardCheck,
    visual: { label: 'Head office', head: 'Sales reports needing review', rows: [['Davao · Dec 11', '₱18,420.00'], ['Angeles · Dec 11', '₱15,102.40'], ['Silang · Dec 11', '₱31,980.50']], cta: 'Approve · Return with note' },
  },
  {
    time: '1st of the month',
    title: 'Royalties explain themselves.',
    body: "Approved sales roll into an itemized estimate: sales basis, royalty rate, marketing fee — per branch. Finance confirms before anything is billed.",
    icon: Landmark,
    visual: { label: 'Finance', head: 'Royalty estimate · November', rows: [['Approved sales', '₱512,340.00'], ['Royalty at 5%', '₱25,617.00'], ['Marketing fee at 2%', '₱10,246.80']], cta: 'Estimate · pending finance review' },
  },
  {
    time: 'Next morning',
    title: 'Restock before the flour runs out.',
    body: 'Branches order from the approved catalog. Head office approves, the warehouse ships, and everyone sees the same delivery status.',
    icon: Truck,
    visual: { label: "Pidol's Bakeshop · Angeles", head: 'Supply order ORD-0142', rows: [['Bread flour, 25 kg × 4', '₱5,200.00'], ['Monggo, 5 kg × 2', '₱1,140.00'], ['Malunggay powder × 3', '₱690.00']], cta: 'Approved · out for delivery' },
  },
];

const StoryStep: React.FC<{ i: number; active: boolean; onActive: (i: number) => void }> = ({ i, active, onActive }) => {
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && onActive(i), { rootMargin: '-45% 0px -45% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [i, onActive]);
  const s = STEPS[i];
  return (
    <div ref={ref} className={cn('py-10 transition-opacity duration-300 lg:min-h-[52vh] lg:py-0 lg:pt-[18vh]', active ? 'opacity-100' : 'lg:opacity-35')}>
      <p className="num text-sm font-semibold" style={{ color: WARM }}>
        {s.time}
      </p>
      <h3 className="mt-2 text-3xl font-semibold tracking-[-0.025em] text-white">{s.title}</h3>
      <p className="mt-3 max-w-md text-lg leading-relaxed text-white/60">{s.body}</p>
      {/* On small screens the visual sits inline under each step */}
      <div className="mt-6 lg:hidden">
        <StoryCard i={i} />
      </div>
    </div>
  );
};

const StoryCard: React.FC<{ i: number }> = ({ i }) => {
  const s = STEPS[i];
  const Icon = s.icon;
  return (
    <div key={i} className="lp-feed-in w-full max-w-md rounded-2xl border border-white/10 bg-white p-5 text-[#111827] shadow-2xl">
      <div className="flex items-center gap-2 text-xs text-[#6B7280]">
        <span className="grid size-7 place-items-center rounded-md bg-[#1E3A8A]/[0.07] text-[#1E3A8A]">
          <Icon className="size-4" aria-hidden="true" />
        </span>
        {s.visual.label}
      </div>
      <p className="mt-3 text-lg font-semibold tracking-tight">{s.visual.head}</p>
      <div className="mt-3 divide-y rounded-lg border">
        {s.visual.rows.map(([k, v]) => (
          <div key={k} className="flex items-center justify-between px-3 py-2.5 text-sm">
            <span className="text-[#4B5563]">{k}</span>
            <span className="num font-medium">{v}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 rounded-md bg-[#F5F8FF] px-3 py-2 text-xs font-medium text-[#1E3A8A]">{s.visual.cta}</p>
    </div>
  );
};

const Story: React.FC = () => {
  const [active, setActive] = useState(0);
  return (
    <section id="story" className={cn(INK, 'relative scroll-mt-16 py-24 text-white sm:py-32')} aria-labelledby="story-title">
      <div className="mx-auto max-w-7xl px-5 sm:px-8">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold" style={{ color: WARM }}>
            A day in the network
          </p>
          <h2 id="story-title" className="mt-3 text-white text-4xl font-semibold tracking-[-0.03em] sm:text-5xl">
            From the last sale of the night to the first delivery of the morning.
          </h2>
        </div>
        <div className="mt-6 grid gap-12 lg:grid-cols-2">
          <div>
            {STEPS.map((_, i) => (
              <StoryStep key={i} i={i} active={active === i} onActive={setActive} />
            ))}
            <div className="hidden lg:block lg:h-[20vh]" />
          </div>
          <div className="relative hidden lg:block">
            <div className="sticky top-[22vh] flex flex-col items-center">
              <StoryCard i={active} />
              <div className="mt-6 flex gap-1.5" aria-hidden="true">
                {STEPS.map((_, i) => (
                  <span key={i} className={cn('h-1 rounded-full transition-all duration-300', i === active ? 'w-8 bg-white' : 'w-3 bg-white/25')} />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ brands */

const BRANDS = [
  {
    name: "Pidol's Bakeshop",
    kind: 'Neighbourhood bakery',
    icon: Croissant,
    story: 'Named after Dolphy, the "King of Comedy" — affordable everyday bread for the community, franchising nationwide since 2024.',
    items: ['Monggo pandesal', 'Malunggay pandesal', 'Double cheese bread', 'Spanish bread'],
    accent: '#B7791F',
    bg: 'bg-[#FFF8EB]',
  },
  {
    name: 'Krispy Papi',
    kind: 'Everyday Filipino food',
    icon: ChefHat,
    story: 'Filipino comfort food that tastes good and keeps people coming back — the kind of concept that scales branch by branch.',
    items: ['Unli sisig', 'Bagnet', 'Rice & soup', 'Halo-halo'],
    accent: '#B91C1C',
    bg: 'bg-[#FEF2F2]',
  },
];

const Brands: React.FC = () => (
  <section id="brands" className="scroll-mt-20 bg-[#FAFAF9] py-24 sm:py-32" aria-labelledby="brands-title">
    <div className="mx-auto max-w-7xl px-5 sm:px-8">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold" style={{ color: '#B7791F' }}>
            One platform, the whole family
          </p>
          <h2 id="brands-title" className="mt-3 text-4xl font-semibold tracking-[-0.03em] text-[#0A0F1E] sm:text-5xl">
            Built for a house of brands, not a single store.
          </h2>
        </div>
        <p className="max-w-md text-[#4B5563]">
          Each concept keeps its own catalog, fee rates, SOPs and branches — while head office sees all of them in one view.
        </p>
      </div>

      <div className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {BRANDS.map((b) => (
          <article key={b.name} className="group flex flex-col rounded-2xl border bg-white p-6 transition-shadow hover:shadow-lg">
            <div className="flex items-center gap-3">
              <span className={cn('grid size-12 place-items-center rounded-xl', b.bg)} style={{ color: b.accent }}>
                <b.icon className="size-6" aria-hidden="true" />
              </span>
              <div>
                <h3 className="text-lg font-semibold tracking-tight text-[#0A0F1E]" translate="no">
                  {b.name}
                </h3>
                <p className="text-sm text-[#6B7280]">{b.kind}</p>
              </div>
            </div>
            <p className="mt-5 text-[15px] leading-relaxed text-[#374151]">{b.story}</p>
            <ul className="mt-5 flex flex-wrap gap-1.5">
              {b.items.map((x) => (
                <li key={x} className="rounded-full border bg-[#F9FAFB] px-2.5 py-1 text-xs text-[#4B5563]">
                  {x}
                </li>
              ))}
            </ul>
            <dl className="mt-auto grid grid-cols-3 gap-2 border-t pt-5 text-xs">
              {[
                ['Catalog', 'Brand-only'],
                ['Fees', 'Own rates'],
                ['SOPs', 'Own library'],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-[#9CA3AF]">{k}</dt>
                  <dd className="mt-0.5 font-medium text-[#111827]">{v}</dd>
                </div>
              ))}
            </dl>
          </article>
        ))}

        <article className="flex flex-col justify-between rounded-2xl border border-dashed border-[#D1D5DB] bg-transparent p-6 md:col-span-2 lg:col-span-1">
          <div>
            <span className="grid size-12 place-items-center rounded-xl bg-white text-[#6B7280] ring-1 ring-black/5">
              <Plus className="size-6" aria-hidden="true" />
            </span>
            <h3 className="mt-4 text-lg font-semibold tracking-tight text-[#0A0F1E]">Your next concept</h3>
            <p className="mt-2 text-[15px] leading-relaxed text-[#4B5563]">
              Launching a new brand? Add it with its own packages, products and fee rates. Branches, reports and royalties follow the
              same proven playbook.
            </p>
          </div>
          <Link to="/apply" className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#1E3A8A] hover:underline">
            Explore franchise packages <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        </article>
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ two audiences */

const Audiences: React.FC = () => (
  <section className="bg-white py-24 sm:py-32" aria-labelledby="aud-title">
    <div className="mx-auto max-w-7xl px-5 sm:px-8">
      <h2 id="aud-title" className="max-w-3xl text-4xl font-semibold tracking-[-0.03em] text-[#0A0F1E] sm:text-5xl">
        Powerful for head office. <span className="text-[#9CA3AF]">Simple for every branch.</span>
      </h2>
      <div className="mt-14 grid gap-5 lg:grid-cols-5">
        <div className={cn(INK, 'relative overflow-hidden rounded-2xl p-8 text-white lg:col-span-3')}>
          <Building2 className="size-6 text-white/70" aria-hidden="true" />
          <h3 className="mt-4 text-2xl font-semibold tracking-tight text-white">Head office console</h3>
          <p className="mt-2 max-w-md text-white/60">Approvals, branch performance and fee estimates across every brand — with the basis behind every number.</p>
          <ul className="mt-6 grid gap-2 sm:grid-cols-2">
            {['Sales review queue', 'Order approvals', 'Itemized royalty estimates', 'Branch performance', 'Supplier & catalog control', 'Role-based access for 8 roles'].map((x) => (
              <li key={x} className="flex items-center gap-2 text-sm text-white/80">
                <BadgeCheck className="size-4 shrink-0" style={{ color: WARM }} aria-hidden="true" />
                {x}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-2xl border bg-[#FFF8EB] p-8 lg:col-span-2">
          <Smartphone className="size-6 text-[#B7791F]" aria-hidden="true" />
          <h3 className="mt-4 text-2xl font-semibold tracking-tight text-[#0A0F1E]">Branch workspace</h3>
          <p className="mt-2 text-[#4B5563]">Made for crews who'd rather be baking. Big buttons, plain words, nothing to learn twice.</p>
          <ol className="mt-6 space-y-2.5">
            {['Submit tonight’s sales', 'Reorder supplies', 'Check fee estimate', 'Ask head office'].map((x, i) => (
              <li key={x} className="flex items-center gap-3 rounded-lg bg-white px-3 py-2.5 text-sm font-medium text-[#111827] shadow-sm">
                <span className="num grid size-6 place-items-center rounded-full bg-[#0A0F1E] text-[11px] text-white">{i + 1}</span>
                {x}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ numbers */

const Numbers: React.FC = () => {
  const { ref, inView } = useInView<HTMLDivElement>(0.3);
  const items: [number, string, string][] = [
    [8, 'access roles', 'From Super Admin to Viewer — each sees only what they should.'],
    [5, 'itemized fee lines', 'Royalty, marketing, penalties, adjustments, previous balance. Never one opaque total.'],
    [0, 'spreadsheets to reconcile', 'Sales, approvals and fees live on one shared record.'],
    [1, 'click to approve', 'Returning a report or order always asks for a reason, and keeps it.'],
  ];
  return (
    <section className="border-y bg-white py-20" aria-label="Product facts">
      <div ref={ref} className="mx-auto grid max-w-7xl gap-10 px-5 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
        {items.map(([n, label, d]) => (
          <div key={label}>
            <p className="text-6xl font-semibold tracking-[-0.04em] text-[#0A0F1E]">{inView ? <CountUp value={n} /> : <span>0</span>}</p>
            <p className="mt-2 text-sm font-semibold text-[#0A0F1E]">{label}</p>
            <p className="mt-1 text-sm text-[#6B7280]">{d}</p>
          </div>
        ))}
      </div>
    </section>
  );
};

/* ------------------------------------------------------------------ PH rules */

const Rules: React.FC = () => (
  <section className="bg-[#FAFAF9] py-24 sm:py-32" aria-labelledby="rules-title">
    <div className="mx-auto max-w-7xl px-5 sm:px-8">
      <div className="max-w-2xl">
        <p className="text-sm font-semibold" style={{ color: '#B7791F' }}>
          Made for how franchising works here
        </p>
        <h2 id="rules-title" className="mt-3 text-4xl font-semibold tracking-[-0.03em] text-[#0A0F1E] sm:text-5xl">
          Philippine rules, built in — not bolted on.
        </h2>
      </div>
      <div className="mt-14 grid gap-px overflow-hidden rounded-2xl border bg-[#E5E7EB] sm:grid-cols-2 lg:grid-cols-4">
        {[
          [FileLock2, 'Careful with tax words', 'Billing documents are internal franchisor–franchisee records — never presented as BIR Official Receipts or Sales Invoices.'],
          [Wallet, 'GCash, Maya, bank transfer', 'Payment proof and reference numbers are captured the way franchisees actually pay.'],
          [ShieldCheck, 'Data Privacy Act ready', 'Row-level security means each franchisee only ever sees their own branches. RA 10173 from day one.'],
          [ScrollText, 'No auto-penalties', 'The system flags and routes to a person. Overrides need a reason, and every decision is kept.'],
        ].map(([Icon, t, d]) => {
          const I = Icon as React.ElementType;
          return (
            <div key={t as string} className="bg-white p-7">
              <I className="size-5 text-[#1E3A8A]" aria-hidden="true" />
              <h3 className="mt-4 font-semibold text-[#0A0F1E]">{t as string}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#4B5563]">{d as string}</p>
            </div>
          );
        })}
      </div>
    </div>
  </section>
);

/* ------------------------------------------------------------------ FAQ + CTA + footer */

const FAQ_ITEMS = [
  ['Does FranchiseHub replace our POS or accounting system?', 'No. It is the franchise control layer between head office and branches: sales reports, approvals, fee estimates, supply orders, documents and support. Your POS and BIR-accredited systems stay as they are.'],
  ['Are the royalty figures final?', 'They are estimates computed from approved sales at each brand’s contracted rates. Finance reviews and confirms before any billing document is issued.'],
  ['Our franchisees are not very techy. Will they cope?', 'The branch workspace is deliberately small: submit sales, reorder, check fees, ask for help. It works on a phone and uses plain words.'],
  ['Can each brand have its own products and rates?', 'Yes. Every brand keeps its own catalog, fee rates, packages and SOPs, while head office sees the whole family in one view.'],
];

const FAQ: React.FC = () => (
  <section id="faq" className="scroll-mt-20 bg-white py-24 sm:py-32" aria-labelledby="faq-title">
    <div className="mx-auto grid max-w-7xl gap-12 px-5 sm:px-8 lg:grid-cols-3">
      <h2 id="faq-title" className="text-4xl font-semibold tracking-[-0.03em] text-[#0A0F1E]">
        Questions head offices ask us
      </h2>
      <Accordion type="single" collapsible className="lg:col-span-2">
        {FAQ_ITEMS.map(([q, a]) => (
          <AccordionItem key={q} value={q}>
            <AccordionTrigger className="text-left text-base font-medium text-[#0A0F1E] hover:no-underline">{q}</AccordionTrigger>
            <AccordionContent className="text-[15px] leading-relaxed text-[#4B5563]">{a}</AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  </section>
);

const FinalCta: React.FC = () => (
  <section className={cn(INK, 'relative overflow-hidden py-24 text-white sm:py-28')} aria-labelledby="cta-title">
    <div className="lp-grid-bg pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_at_center,black_20%,transparent_70%)]" />
    <div className="relative mx-auto max-w-3xl px-5 text-center sm:px-8">
      <h2 id="cta-title" className="text-white text-4xl font-semibold tracking-[-0.035em] sm:text-6xl">
        Bring every branch into one view.
      </h2>
      <p className="mx-auto mt-5 max-w-xl text-lg text-white/60">
        Sign in to the demo as head office or as a franchisee and see the same moment from both sides.
      </p>
      <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
        <Link to="/login" className="inline-flex h-12 items-center gap-2 rounded-lg px-6 text-[15px] font-semibold text-[#0A0F1E]" style={{ background: WARM }}>
          Open the live demo <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
        <Link to="/contact" className="inline-flex h-12 items-center rounded-lg border border-white/20 px-6 text-[15px] font-medium hover:bg-white/10">
          Talk to us
        </Link>
      </div>
    </div>
  </section>
);

const LandingFooter: React.FC = () => (
  <footer className="border-t bg-white">
    <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-10 text-sm text-[#6B7280] sm:flex-row sm:items-center sm:justify-between sm:px-8">
      <p>
        © {new Date().getFullYear()} <span translate="no">FranchiseHub</span> · Franchise management for the Philippines
      </p>
      <nav aria-label="Footer" className="flex gap-6">
        <Link to="/blog" className="hover:text-[#0A0F1E]">Blog</Link>
        <Link to="/contact" className="hover:text-[#0A0F1E]">Contact</Link>
        <Link to="/apply" className="hover:text-[#0A0F1E]">Apply</Link>
        <Link to="/login" className="hover:text-[#0A0F1E]">Sign in</Link>
      </nav>
    </div>
    <p className="mx-auto max-w-7xl px-5 pb-8 text-xs text-[#9CA3AF] sm:px-8">
      Showcase brands are presented with sample data for demonstration. Figures shown are illustrative, not actual business results.
    </p>
  </footer>
);

const Index: React.FC = () => (
  <div className="min-h-screen bg-white font-sans text-[#111827] antialiased">
    <SEO
      title="FranchiseHub — one control tower for your franchise network"
      description="Daily sales, approvals, itemized royalty estimates and supply orders for Philippine franchise networks — head office and branches on one shared record."
    />
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:rounded-md focus:bg-white focus:px-3 focus:py-2 focus:shadow">
      Skip to content
    </a>
    <LandingNav />
    <main id="main">
      <Hero />
      <Marquee />
      <BeforeAfter />
      <Story />
      <Brands />
      <Audiences />
      <Numbers />
      <Rules />
      <FAQ />
      <FinalCta />
    </main>
    <LandingFooter />
  </div>
);

export default Index;
