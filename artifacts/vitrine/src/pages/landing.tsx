import { useState } from 'react';
import { Link } from 'wouter';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  BarChart3,
  Crown,
  Check,
  ChevronDown,
  Globe,
  Gift,
  Headphones,
  Menu,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Ticket,
  Trophy,
  Users,
  WalletCards,
  X,
  Zap,
} from 'lucide-react';

const BASE_URL = import.meta.env.BASE_URL;

const features = [
  {
    icon: Globe,
    title: 'Dépôts nationaux & internationaux',
    description:
      'Alimente ton compte depuis le Togo ou plusieurs pays d’Afrique avec un parcours adapté à ton opération.',
    accent: 'from-blue-100 to-blue-50',
    iconColor: 'text-[#1d5fd2]',
  },
  {
    icon: Smartphone,
    title: 'Paiement par Mobile Money',
    description:
      'T-Money, Moov Money et les opérateurs disponibles dans ton pays : paie simplement depuis ton mobile.',
    accent: 'from-blue-100 to-blue-50',
    iconColor: 'text-[#2874df]',
  },
  {
    icon: Ticket,
    title: 'Coupons gratuits & coupons VIP',
    description:
      'Découvre les coupons du jour, les coupons validés et débloque les sélections VIP réservées aux membres premium.',
    accent: 'from-blue-100 to-blue-50',
    iconColor: 'text-[#1748c8]',
  },
  {
    icon: Crown,
    title: 'Montante pour les membres VIP',
    description:
      'Accède à une rubrique dédiée avec des sélections Montante et profite pleinement de ton espace VIP.',
    accent: 'from-blue-100 to-blue-50',
    iconColor: 'text-[#2874df]',
  },
  {
    icon: BarChart3,
    title: 'Retrait 1xBet accompagné',
    description:
      'Suis les étapes pour générer ta demande de retrait 1xBet et récupère ton code en toute clarté.',
    accent: 'from-blue-100 to-blue-50',
    iconColor: 'text-[#1748c8]',
  },
  {
    icon: Users,
    title: 'Scores en direct & parrainage',
    description:
      'Suis les rencontres de football et invite tes proches avec ton lien de parrainage.',
    accent: 'from-blue-100 to-blue-50',
    iconColor: 'text-[#2874df]',
  },
];

const steps = [
  {
    number: '01',
    title: 'Crée ton compte',
    description: 'Inscris-toi en quelques secondes avec ton téléphone ou ton adresse e-mail.',
  },
  {
    number: '02',
    title: 'Dépose avec Mobile Money',
    description: 'Choisis un dépôt national ou international et suis les instructions selon ton opérateur.',
  },
  {
    number: '03',
    title: 'Profite de tous les services',
    description: 'Coupons gratuits, VIP, Montante, retrait 1xBet, scores en direct, promotions et parrainage.',
  },
];

export default function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);

  return (
    <main className="min-h-screen overflow-hidden bg-[#f5f8fd] text-[#14264a] selection:bg-[#1d5fd2] selection:text-white">
      <section
        className="relative isolate"
        style={{
          background:
            'radial-gradient(circle at 78% 12%, rgba(52, 125, 230, 0.12), transparent 24%), radial-gradient(circle at 8% 26%, rgba(42, 94, 180, 0.09), transparent 30%), #f5f8fd',
        }}
      >
        <div className="pointer-events-none absolute inset-0 -z-10 opacity-40 [background-image:linear-gradient(rgba(25,76,160,0.055)_1px,transparent_1px),linear-gradient(90deg,rgba(25,76,160,0.055)_1px,transparent_1px)] [background-size:72px_72px] [mask-image:linear-gradient(to_bottom,black,transparent_78%)]" />

        <header className="mx-auto flex max-w-7xl items-center justify-between px-5 py-5 sm:px-8 lg:px-10">
          <Link href="/" className="flex items-center gap-3" onClick={closeMenu}>
            <img
              src={`${BASE_URL}logo.png`}
              alt="Muzan Service"
              className="h-11 w-11 rounded-xl object-cover shadow-[0_8px_22px_rgba(29,95,210,0.18)]"
            />
            <div className="leading-none">
              <p className="text-[15px] font-extrabold tracking-[0.16em] text-[#14264a]">MUZAN</p>
              <p className="mt-1 text-[9px] font-bold tracking-[0.32em] text-[#1d5fd2]">SERVICE</p>
            </div>
          </Link>

          <nav className="hidden items-center gap-8 text-sm font-medium text-[#647894] lg:flex">
            <a href="#fonctionnalites" className="transition hover:text-[#1748c8]">Fonctionnalités</a>
            <a href="#parcours" className="transition hover:text-[#1748c8]">Comment ça marche</a>
            <a href="#confiance" className="transition hover:text-[#1748c8]">Pourquoi Muzan</a>
          </nav>

          <div className="hidden items-center gap-3 sm:flex">
            <Link
              href="/login"
              className="rounded-full px-4 py-2.5 text-sm font-semibold text-[#536985] transition hover:bg-[#e8f0fc] hover:text-[#1748c8]"
            >
              Se connecter
            </Link>
            <Link
              href="/register"
              className="inline-flex items-center gap-2 rounded-full bg-[#1748c8] px-5 py-2.5 text-sm font-extrabold text-white shadow-[0_10px_30px_rgba(23,72,200,0.18)] transition hover:-translate-y-0.5 hover:bg-[#123da8]"
            >
              Commencer
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>

          <button
            type="button"
            aria-label={menuOpen ? 'Fermer le menu' : 'Ouvrir le menu'}
            className="rounded-xl border border-[#d8e3f2] bg-white p-2.5 text-[#1748c8] shadow-sm sm:hidden"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </header>

        {menuOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            className="mx-5 rounded-2xl border border-[#dce6f5] bg-white/95 p-3 text-[#14264a] shadow-xl backdrop-blur-xl sm:hidden"
          >
            <div className="flex flex-col gap-1 text-sm font-semibold text-[#536985]">
              <a href="#fonctionnalites" onClick={closeMenu} className="rounded-xl px-4 py-3 hover:bg-[#f0f5fd]">Fonctionnalités</a>
              <a href="#parcours" onClick={closeMenu} className="rounded-xl px-4 py-3 hover:bg-[#f0f5fd]">Comment ça marche</a>
              <a href="#confiance" onClick={closeMenu} className="rounded-xl px-4 py-3 hover:bg-[#f0f5fd]">Pourquoi Muzan</a>
              <div className="mt-2 grid grid-cols-2 gap-2 border-t border-[#e8eef7] pt-3">
                <Link href="/login" onClick={closeMenu} className="rounded-xl px-4 py-3 text-center hover:bg-[#f0f5fd]">Connexion</Link>
                <Link href="/register" onClick={closeMenu} className="rounded-xl bg-[#1748c8] px-4 py-3 text-center font-extrabold text-white">Créer un compte</Link>
              </div>
            </div>
          </motion.div>
        )}

        <div className="mx-auto grid max-w-7xl items-center gap-14 px-5 pb-20 pt-14 sm:px-8 sm:pt-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:px-10 lg:pb-28 lg:pt-24">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="max-w-2xl"
          >
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-[#c9dbfa] bg-white px-3.5 py-2 text-xs font-bold text-[#245cb4] shadow-sm">
              <Sparkles className="h-3.5 w-3.5" />
              Dépôt • Retrait 1xBet • Coupons • Mobile Money
            </div>
            <h1 className="text-5xl font-extrabold leading-[1.04] tracking-[-0.05em] text-[#14264a] sm:text-6xl lg:text-7xl">
              Tout pour
              <span className="block bg-gradient-to-r from-[#2874df] via-[#1748c8] to-[#63a8f6] bg-clip-text text-transparent">
                ton expérience.
              </span>
              <span className="block">Au même endroit.</span>
            </h1>
            <p className="mt-7 max-w-xl text-base leading-7 text-[#607592] sm:text-lg">
              Dépose au niveau national ou international, retire via 1xBet et accède à tes coupons gratuits, VIP et Montante avec un paiement Mobile Money simple.
            </p>
            <div className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link
                href="/register"
                className="group inline-flex items-center justify-center gap-2 rounded-full bg-[#1748c8] px-6 py-3.5 text-sm font-extrabold text-white shadow-[0_14px_40px_rgba(23,72,200,0.2)] transition hover:-translate-y-0.5 hover:bg-[#123da8]"
              >
                Rejoindre Muzan Service
                <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
              </Link>
              <a
                href="#fonctionnalites"
                className="inline-flex items-center justify-center gap-2 rounded-full border border-[#cbd8eb] bg-white px-6 py-3.5 text-sm font-bold text-[#365678] transition hover:border-[#8fb3e9] hover:bg-[#f0f5fd] hover:text-[#1748c8]"
              >
                Découvrir Muzan
                <ChevronDown className="h-4 w-4" />
              </a>
            </div>
            <div className="mt-9 flex flex-wrap items-center gap-x-6 gap-y-3 text-xs font-semibold text-[#71829a]">
              <span className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-[#1d66d5]" />Inscription rapide</span>
              <span className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-[#1d66d5]" />Support réactif</span>
              <span className="inline-flex items-center gap-2"><Check className="h-4 w-4 text-[#1d66d5]" />Espace sécurisé</span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.12 }}
            className="relative mx-auto w-full max-w-[510px]"
          >
            <div className="absolute -inset-12 rounded-full bg-[#4c8ee8]/10 blur-3xl" />
            <div className="relative rounded-[2rem] border border-[#d5e1f2] bg-white/80 p-3 shadow-[0_24px_70px_rgba(27,65,120,.15)] backdrop-blur-sm">
              <div className="overflow-hidden rounded-[1.55rem] border border-[#dce6f5] bg-[#102849]">
                <div className="flex items-center justify-between border-b border-white/10 px-5 py-4">
                  <div className="flex items-center gap-2.5">
                    <img src={`${BASE_URL}logo.png`} alt="" className="h-8 w-8 rounded-lg object-cover" />
                    <div>
                      <p className="text-[10px] font-extrabold tracking-[0.16em] text-white">MUZAN SERVICE</p>
                      <p className="mt-1 text-[9px] text-white/40">TON ESPACE, TES RÈGLES</p>
                    </div>
                  </div>
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#76b6ff]/15">
                      <Zap className="h-4 w-4 text-[#8bc3ff]" />
                  </div>
                </div>
                <div className="p-5 sm:p-7">
                  <div className="flex items-end justify-between">
                    <div>
                      <p className="text-xs font-medium text-white/45">Bonjour, champion</p>
                      <p className="mt-1 text-xl font-extrabold text-white">Prêt à jouer ?</p>
                    </div>
                    <span className="rounded-full border border-[#8bc3ff]/25 bg-[#8bc3ff]/10 px-2.5 py-1 text-[10px] font-extrabold text-[#a6d3ff]">ACTIF</span>
                  </div>
                  <div className="mt-6 rounded-2xl bg-gradient-to-br from-[#183561] to-[#10253c] p-5">
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-[11px] text-white/55">Solde disponible</p>
                        <p className="mt-2 text-3xl font-extrabold tracking-tight text-white">24 850 <span className="text-base text-white/50">FCFA</span></p>
                      </div>
                      <div className="rounded-xl bg-[#4d91e8] p-2.5 text-white">
                        <WalletCards className="h-5 w-5" />
                      </div>
                    </div>
                    <div className="mt-6 flex items-center gap-2 text-[10px] font-bold text-[#a6d3ff]">
                      <span className="h-1.5 w-1.5 rounded-full bg-[#67adff]" />
                      Paiement Mobile Money confirmé
                    </div>
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-3">
                    <div className="rounded-2xl border border-white/10 bg-white/[0.045] p-4">
                      <div className="flex items-center gap-2 text-[#8bc3ff]"><Ticket className="h-4 w-4" /><span className="text-[10px] font-bold">COUPONS</span></div>
                      <p className="mt-3 text-sm font-bold text-white">Gratuit & VIP</p>
                      <p className="mt-1 text-[10px] text-white/40">Du jour et Montante</p>
                    </div>
                    <div className="rounded-2xl border border-white/10 bg-white/[0.045] p-4">
                    <div className="flex items-center gap-2 text-[#8bc3ff]"><Globe className="h-4 w-4" /><span className="text-[10px] font-bold">SERVICES</span></div>
                      <p className="mt-3 text-sm font-bold text-white">Dépôt & retrait</p>
                      <p className="mt-1 text-[10px] text-white/40">National, international, 1xBet</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-5 -left-5 hidden items-center gap-3 rounded-2xl border border-[#dce6f5] bg-white px-4 py-3 shadow-xl sm:flex">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#eaf2ff] text-[#1d5fd2]"><Trophy className="h-4 w-4" /></div>
              <div><p className="text-[10px] font-extrabold text-[#183454]">Retrait 1xBet guidé</p><p className="mt-1 text-[10px] text-[#7c8da5]">Avec code de retrait</p></div>
            </div>
          </motion.div>
        </div>

        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-px border-y border-[#dce6f5] bg-[#dce6f5] sm:grid-cols-3">
          {[
            ['01', 'Dépôt national & international', 'Avec Mobile Money'],
            ['02', 'Retrait 1xBet', 'Parcours accompagné'],
            ['03', 'Coupons gratuits, VIP & Montante', 'Des sélections chaque jour'],
          ].map(([number, title, subtitle]) => (
            <div key={number} className="bg-white px-6 py-5 sm:px-8">
              <div className="flex items-center gap-4">
                <span className="text-xs font-extrabold text-[#1d5fd2]">{number}</span>
                <div>
                  <p className="text-sm font-bold text-[#183454]">{title}</p>
                  <p className="mt-1 text-xs text-[#7b8da5]">{subtitle}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="fonctionnalites" className="bg-[#f5f8fd] px-5 py-24 text-[#14264a] sm:px-8 lg:px-10 lg:py-28">
        <div className="mx-auto max-w-7xl">
          <div className="max-w-2xl">
            <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-[#1d5fd2]">Les services Muzan Service</p>
            <h2 className="mt-4 text-4xl font-extrabold tracking-[-0.04em] sm:text-5xl">Tout ce qu’il te faut, dans une seule plateforme.</h2>
            <p className="mt-5 text-base leading-7 text-[#607592]">Du dépôt au retrait, des coupons gratuits au VIP : retrouve chaque fonctionnalité dans ton espace personnel.</p>
          </div>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {features.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <motion.article
                  key={feature.title}
                  initial={{ opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.25 }}
                  transition={{ delay: index * 0.08 }}
                  className="group rounded-3xl border border-[#dce6f5] bg-white p-7 shadow-[0_16px_45px_rgba(20,55,105,0.06)] transition hover:-translate-y-1 hover:shadow-[0_20px_50px_rgba(20,55,105,0.11)]"
                >
                  <div className={`flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br ${feature.accent}`}>
                    <Icon className={`h-6 w-6 ${feature.iconColor}`} />
                  </div>
                  <h3 className="mt-7 text-xl font-extrabold tracking-tight">{feature.title}</h3>
                  <p className="mt-3 text-sm leading-6 text-[#6d7f98]">{feature.description}</p>
                  <div className="mt-7 flex items-center gap-2 text-xs font-extrabold text-[#1d5fd2]">
                    En savoir plus <ArrowRight className="h-3.5 w-3.5 transition group-hover:translate-x-1" />
                  </div>
                </motion.article>
              );
            })}
          </div>
        </div>
      </section>

      <section id="parcours" className="bg-[#eaf2fd] px-5 py-24 sm:px-8 lg:px-10 lg:py-28">
        <div className="mx-auto grid max-w-7xl gap-14 lg:grid-cols-[0.8fr_1.2fr] lg:items-center">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-[#1d5fd2]">Une expérience simple</p>
            <h2 className="mt-4 text-4xl font-extrabold tracking-[-0.04em] text-[#14264a] sm:text-5xl">De l’inscription à tes premiers services.</h2>
            <p className="mt-5 max-w-md text-base leading-7 text-[#647894]">Crée ton compte, choisis ton opération et retrouve tout ce dont tu as besoin sans changer de plateforme.</p>
            <Link href="/register" className="mt-8 inline-flex items-center gap-2 text-sm font-extrabold text-[#1748c8] transition hover:text-[#2874df]">
              Rejoindre Muzan Service <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="grid gap-4">
            {steps.map((step, index) => (
              <motion.div
                key={step.number}
                initial={{ opacity: 0, x: 16 }}
                whileInView={{ opacity: 1, x: 0 }}
                viewport={{ once: true, amount: 0.3 }}
                transition={{ delay: index * 0.1 }}
                className="flex gap-5 rounded-2xl border border-[#dce6f5] bg-white p-5 shadow-sm sm:p-6"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1748c8] text-xs font-extrabold text-white">{step.number}</span>
                <div><h3 className="font-extrabold text-[#183454]">{step.title}</h3><p className="mt-1.5 text-sm leading-6 text-[#75869d]">{step.description}</p></div>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      <section id="confiance" className="bg-white px-5 py-24 text-[#14264a] sm:px-8 lg:px-10 lg:py-28">
        <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[1fr_0.9fr] lg:items-center">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.24em] text-[#1d5fd2]">Un espace complet</p>
            <h2 className="mt-4 max-w-xl text-4xl font-extrabold tracking-[-0.04em] sm:text-5xl">Tout gérer depuis ton téléphone.</h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {[
                ['Mobile Money', 'Dépose avec l’opérateur disponible dans ton pays.'],
                ['Retrait 1xBet', 'Un parcours clair jusqu’à ton code de retrait.'],
                ['Coupons & Montante', 'Gratuit, validé, VIP et Montante au même endroit.'],
                ['Promos & parrainage', 'Partage ton lien et profite des offres actives.'],
              ].map(([title, description]) => (
                <div key={title} className="flex gap-3">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#2874df]" />
                  <div><p className="text-sm font-extrabold">{title}</p><p className="mt-1 text-xs leading-5 text-[#6d7f98]">{description}</p></div>
                </div>
              ))}
            </div>
          </div>
          <div className="relative overflow-hidden rounded-[2rem] border border-[#dce6f5] bg-[#eaf2ff] p-8 text-[#14264a] shadow-[0_18px_48px_rgba(24,71,143,.08)] sm:p-10">
            <div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-[#7db5ff]/25 blur-3xl" />
            <Headphones className="relative h-8 w-8 text-[#1d5fd2]" />
            <p className="relative mt-10 text-2xl font-extrabold leading-tight">Une question sur un dépôt ?<br />Notre support est là.</p>
            <p className="relative mt-4 text-sm leading-6 text-[#607592]">Besoin d’aide pour un paiement Mobile Money, un coupon ou un retrait 1xBet ? Contacte directement notre équipe.</p>
            <Link href="/register" className="relative mt-8 inline-flex items-center gap-2 rounded-full bg-[#1748c8] px-5 py-3 text-sm font-extrabold text-white transition hover:bg-[#123da8]">
              Créer mon compte <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <section className="bg-[#f5f8fd] px-5 py-20 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-4xl rounded-[2rem] border border-[#1748c8] bg-gradient-to-br from-[#1748c8] to-[#3179e8] px-6 py-12 text-center text-white shadow-[0_24px_70px_rgba(23,72,200,.2)] sm:px-12">
          <Sparkles className="mx-auto h-7 w-7 text-[#c9e2ff]" />
          <h2 className="mt-5 text-3xl font-extrabold tracking-[-0.04em] text-white sm:text-4xl">Tes dépôts, tes coupons, tes retraits.</h2>
          <p className="mx-auto mt-4 max-w-lg text-sm leading-6 text-blue-50/85">Rejoins Muzan Service et retrouve tous tes services sportifs dans un espace unique, pratique et accessible.</p>
          <Link href="/register" className="mt-8 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-sm font-extrabold text-[#1748c8] transition hover:bg-[#eaf2ff]">
            Commencer maintenant <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>

      <footer className="border-t border-[#dce6f5] bg-white px-5 py-8 sm:px-8 lg:px-10">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 text-center sm:flex-row sm:text-left">
          <div className="flex items-center gap-3">
            <img src={`${BASE_URL}logo.png`} alt="" className="h-8 w-8 rounded-lg object-cover" />
            <p className="text-xs font-bold text-[#74869e]">© {new Date().getFullYear()} Muzan Service. Tous droits réservés.</p>
          </div>
          <div className="flex items-center gap-5 text-xs font-semibold text-[#74869e]">
            <Link href="/login" className="transition hover:text-[#1748c8]">Connexion</Link>
            <Link href="/register" className="transition hover:text-[#1748c8]">Inscription</Link>
            <span className="inline-flex items-center gap-1.5"><ShieldCheck className="h-3.5 w-3.5 text-[#2874df]" />Sécurisé</span>
          </div>
        </div>
      </footer>
    </main>
  );
}