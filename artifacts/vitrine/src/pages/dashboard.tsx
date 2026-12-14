import { useEffect } from 'react';
import { Link } from 'wouter';
import { motion } from 'framer-motion';
import {
  ArrowDownLeft,
  ArrowRight,
  ArrowUpRight,
  Bell,
  Crown,
  ShieldCheck,
  TicketCheck,
  UserRound,
  UsersRound,
  ReceiptText,
  MessagesSquare,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useGetProfile } from '@workspace/api-client-react';
import { BottomNav } from '@/components/BottomNav';

export default function DashboardPage() {
  const { user, updateUser } = useAuth();
  const isVip = !!user?.isVip;
  const profileQuery = useGetProfile();

  // Refresh the profile each time the dashboard is visited and keep auth context in sync.
  useEffect(() => {
    const fresh = profileQuery.data;
    if (fresh && user && (
      fresh.isVip !== user.isVip ||
      fresh.vipExpiresAt !== user.vipExpiresAt ||
      fresh.username !== user.username ||
      fresh.referralCount !== user.referralCount
    )) {
      updateUser({
        isVip: fresh.isVip,
        vipExpiresAt: fresh.vipExpiresAt ?? null,
        username: fresh.username,
        referralCount: fresh.referralCount,
      });
    }
  }, [profileQuery.data]);

  const vipPath = isVip ? '/coupons' : '/vip-purchase';

  return (
    <div className="min-h-[100dvh] overflow-x-hidden bg-[#f3f5f8] text-[#1d2636]">
      <div className="mx-auto flex min-h-[100dvh] w-full max-w-[520px] flex-col pb-28 md:pb-8">
        <header className="flex items-center justify-between border-b border-[#e5e8ed] bg-[#fbfcfd] px-5 py-4">
          <Link href="/" className="flex min-w-0 items-center gap-3" aria-label="Muzan Service, accueil">
            <img
              src="/logo.png"
              alt="Muzan Service"
              className="h-10 w-10 shrink-0 rounded-full object-contain"
              onError={(event) => { event.currentTarget.style.display = 'none'; }}
            />
            <span className="text-[17px] font-extrabold tracking-[-0.04em] text-[#202b40]">Muzan Service</span>
          </Link>
          <div className="flex items-center gap-2">
            {(user as any)?.isAdmin && (
              <Link href="/admin" className="rounded-full border border-[#e8d6a3] bg-[#fcf6e7] px-3 py-2 text-[11px] font-bold text-[#83611b]">
                Admin
              </Link>
            )}
            <Link
              href="/notifications"
              className="flex h-10 w-10 items-center justify-center rounded-full text-[#465266] transition-colors hover:bg-[#eef1f5]"
              aria-label="Notifications"
            >
              <Bell size={20} strokeWidth={1.8} />
            </Link>
            <Link href="/profile" className="flex h-10 w-10 items-center justify-center rounded-full bg-[#20365f] text-sm font-bold text-white" aria-label="Mon profil">
              {(user?.username?.[0] ?? 'M').toUpperCase()}
            </Link>
          </div>
        </header>

        <main className="flex flex-1 flex-col px-5 pt-6">
          <motion.section
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
            className="relative overflow-hidden rounded-[26px] bg-[#202a3d] px-6 py-6 text-white shadow-[0_14px_30px_rgba(27,39,59,0.16)]"
          >
            <div className="absolute -right-12 -top-16 h-48 w-48 rounded-full border border-white/[0.08]" aria-hidden="true" />
            <div className="absolute -right-2 -top-7 h-32 w-32 rounded-full border border-white/[0.07]" aria-hidden="true" />
            <div className="relative flex items-start justify-between gap-4">
              <div className="min-w-0">
                <span className="inline-flex rounded-full border border-white/15 bg-white/[0.07] px-3 py-1 text-[11px] font-semibold tracking-wide text-[#c8d4ea]">
                  ESPACE MEMBRE
                </span>
                <p className="mt-5 text-sm font-medium text-[#aeb9ca]">Bonjour,</p>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-[30px] font-extrabold leading-tight tracking-[-0.05em]">
                    {user?.username || 'Membre'}
                  </h1>
                  {isVip && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#e2bd72] px-2 py-1 text-[10px] font-extrabold uppercase tracking-wide text-[#3f3217]">
                      <Crown size={12} /> VIP
                    </span>
                  )}
                </div>
                <p className="mt-2 max-w-[270px] text-sm leading-6 text-[#c0c8d5]">
                  Gérez vos dépôts, retraits et pronostics en quelques clics.
                </p>
                {user?.userId && (
                  <p className="mt-4 font-mono text-[11px] tracking-[0.16em] text-[#8795aa]">ID · {user.userId}</p>
                )}
              </div>
              <Link
                href="/profile"
                aria-label="Accéder à mon profil"
                className="mt-12 flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-[#f8fafc] text-[#263854] transition-transform hover:-translate-y-0.5"
              >
                <UserRound size={21} strokeWidth={1.8} />
              </Link>
            </div>
            {isVip && (
              <div className="relative mt-5 flex items-center gap-2 border-t border-white/10 pt-4 text-xs font-medium text-[#e2c985]">
                <ShieldCheck size={15} />
                Accès VIP actif · vos sélections premium vous attendent
              </div>
            )}
          </motion.section>

          <section className="mt-7" aria-label="Actions rapides">
            <div className="grid grid-cols-2 gap-4">
              <Link href="/deposit" className="group flex flex-col items-center gap-2.5 rounded-2xl py-1 text-center">
                <motion.span whileTap={{ scale: 0.94 }} className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-[#c9eee3] text-[#1f8b71] shadow-[0_6px_14px_rgba(41,119,100,0.12)] transition-transform group-hover:-translate-y-1">
                  <ArrowDownLeft size={32} strokeWidth={2.4} />
                </motion.span>
                <span className="text-[15px] font-bold">Dépôt</span>
                <span className="-mt-2 text-xs text-[#8992a0]">Ajouter des fonds</span>
              </Link>
              <Link href="/withdrawal" className="group flex flex-col items-center gap-2.5 rounded-2xl py-1 text-center">
                <motion.span whileTap={{ scale: 0.94 }} className="flex h-[76px] w-[76px] items-center justify-center rounded-full bg-[#f4d6dc] text-[#bc5365] shadow-[0_6px_14px_rgba(154,69,86,0.11)] transition-transform group-hover:-translate-y-1">
                  <ArrowUpRight size={32} strokeWidth={2.4} />
                </motion.span>
                <span className="text-[15px] font-bold">Retrait</span>
                <span className="-mt-2 text-xs text-[#8992a0]">Retirer vos gains</span>
              </Link>
            </div>
          </section>

          <section className="mt-8">
            <div className="mb-4">
              <h2 className="text-[21px] font-extrabold tracking-[-0.04em]">Pronostics</h2>
              <p className="mt-0.5 text-sm text-[#8a93a1]">Nos sélections du moment</p>
            </div>
            <div className="grid grid-cols-2 gap-3.5">
              <Link href="/coupons" className="group min-h-[184px] rounded-[22px] border border-[#e4e8f0] bg-[#f8f9fe] p-4 shadow-[0_5px_16px_rgba(34,48,73,0.04)] transition-transform hover:-translate-y-1">
                <div className="flex items-center justify-between">
                  <span className="flex h-12 w-12 items-center justify-center rounded-[15px] bg-[#20365f] text-white">
                    <TicketCheck size={23} strokeWidth={1.8} />
                  </span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#e9edf3] bg-white text-[#30415d] transition-transform group-hover:translate-x-1">
                    <ArrowRight size={18} />
                  </span>
                </div>
                <h3 className="mt-4 text-[16px] font-extrabold leading-tight tracking-[-0.03em]">Coupons du jour</h3>
                <p className="mt-2 text-[13px] leading-[1.55] text-[#858e9c]">Découvre nos sélections de matchs préparées pour aujourd’hui.</p>
              </Link>
              <Link href={vipPath} className="group min-h-[184px] rounded-[22px] border border-[#eadfca] bg-[#fffaf0] p-4 shadow-[0_5px_16px_rgba(83,64,28,0.04)] transition-transform hover:-translate-y-1">
                <div className="flex items-center justify-between">
                  <span className="flex h-12 w-12 items-center justify-center rounded-[15px] bg-[#c69336] text-white">
                    <Crown size={23} strokeWidth={1.8} />
                  </span>
                  <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[#efe7d9] bg-white text-[#6c542c] transition-transform group-hover:translate-x-1">
                    <ArrowRight size={18} />
                  </span>
                </div>
                <h3 className="mt-4 text-[16px] font-extrabold leading-tight tracking-[-0.03em]">Espace VIP</h3>
                <p className="mt-2 text-[13px] leading-[1.55] text-[#918777]">
                  {isVip ? 'Retrouve ici tes pronostics premium.' : 'Accède à nos sélections premium.'}
                </p>
                {!isVip && <span className="mt-2 inline-block text-[10px] font-extrabold uppercase tracking-[0.12em] text-[#a97822]">Accès premium</span>}
              </Link>
            </div>
          </section>

          <section className="mt-7">
            <div className="mb-3"><h2 className="text-[19px] font-extrabold tracking-[-0.04em]">Votre espace</h2><p className="mt-0.5 text-sm text-[#8a93a1]">Accès rapides à vos services</p></div>
            <div className="grid grid-cols-3 gap-2.5">
              <Link href="/referral" className="rounded-2xl border border-[#e4e8f0] bg-white p-3.5 transition hover:-translate-y-0.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#edf2fa] text-[#263c68]"><UsersRound size={20} /></span>
                <span className="mt-3 block text-[13px] font-extrabold leading-4">Équipe</span><span className="mt-1 block text-[11px] leading-4 text-[#8992a0]">Parrainage</span>
              </Link>
              <Link href="/transactions" className="rounded-2xl border border-[#e4e8f0] bg-white p-3.5 transition hover:-translate-y-0.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#f3eee2] text-[#8a6728]"><ReceiptText size={20} /></span>
                <span className="mt-3 block text-[13px] font-extrabold leading-4">Historique</span><span className="mt-1 block text-[11px] leading-4 text-[#8992a0]">Opérations</span>
              </Link>
              <Link href="/community" className="rounded-2xl border border-[#e4e8f0] bg-white p-3.5 transition hover:-translate-y-0.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e6f1ec] text-[#39745d]"><MessagesSquare size={20} /></span>
                <span className="mt-3 block text-[13px] font-extrabold leading-4">Communauté</span><span className="mt-1 block text-[11px] leading-4 text-[#8992a0]">Canaux & aide</span>
              </Link>
            </div>
          </section>

        </main>
      </div>
      <BottomNav />
    </div>
  );
}
