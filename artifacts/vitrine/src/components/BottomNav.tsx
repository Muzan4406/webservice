import { Link, useLocation } from 'wouter';
import { Home, Wallet, Banknote, ContactRound, MessageCircle } from 'lucide-react';
import { motion } from 'framer-motion';
import { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';

const navItems = [
  { path: '/',           icon: Home,          label: 'Accueil' },
  { path: '/deposit',    icon: Wallet,        label: 'Dépôt' },
  { path: '/chat',       icon: MessageCircle, label: 'Support', prominent: true },
  { path: '/withdrawal', icon: Banknote,      label: 'Retrait' },
  { path: '/ids',        icon: ContactRound,  label: 'Mes IDs' },
];

export function BottomNav() {
  const { token } = useAuth() as any;
  const [location] = useLocation();
  const [unreadChat, setUnreadChat] = useState(0);

  useEffect(() => {
    if (!token) return;
    const fetch_ = () =>
      fetch('/api/chat/unread', { headers: { Authorization: `Bearer ${token}` } })
        .then((r) => r.json())
        .then((d) => setUnreadChat(d.count ?? 0))
        .catch(() => {});
    fetch_();
    const id = setInterval(fetch_, 15000);
    return () => clearInterval(id);
  }, [token]);

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 z-50 md:hidden"
      style={{ boxShadow: '0 -4px 20px rgba(0,0,0,0.08)' }}>
       <div className="flex items-stretch h-[70px]">
        {navItems.map((item) => {
          const isProminent = 'prominent' in item;
          const isActive = item.path === '/'
            ? location === '/'
            : location.startsWith(item.path);
          const Icon = item.icon;
          const badge = item.path === '/chat' ? unreadChat : 0;

          return (
            <Link
              key={item.path}
              href={item.path}
              className={`flex-1 flex flex-col items-center justify-center relative ${isProminent ? 'overflow-visible' : 'overflow-hidden'}`}
            >
              {/* Active top bar */}
              {isActive && !isProminent && (
                <motion.div
                  layoutId="nav-bar"
                   className="absolute top-0 left-1/2 -translate-x-1/2 w-10 h-[3px] bg-[#1b315f] rounded-b-full"
                  transition={{ type: 'spring', stiffness: 500, damping: 35 }}
                />
              )}

              <motion.div
                whileTap={{ scale: 0.82 }}
                className="flex flex-col items-center gap-1 relative"
              >
                {/* Icon container */}
                <div className={`relative flex items-center justify-center transition-colors duration-200 ${
                  isProminent
                     ? '-mt-7 mb-1 h-14 w-14 rounded-full bg-[#1b315f] text-white shadow-[0_5px_16px_rgba(27,49,95,0.25)] ring-4 ring-[#f5f7fa]'
                     : `w-10 h-6 rounded-full ${isActive ? 'text-[#1b315f]' : 'text-[#8893a4]'}`
                }`}>
                  <Icon className={isProminent ? 'h-6 w-6' : 'h-5 w-5'} />
                  {badge > 0 && (
                    <span className="absolute -top-1 -right-1 min-w-[16px] h-4 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center px-0.5 leading-none">
                      {badge > 9 ? '9+' : badge}
                    </span>
                  )}
                </div>

                 <span className={`text-[10px] font-semibold transition-colors duration-200 ${isActive ? 'text-[#1b315f]' : 'text-[#8893a4]'}`}>
                  {item.label}
                </span>
              </motion.div>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
