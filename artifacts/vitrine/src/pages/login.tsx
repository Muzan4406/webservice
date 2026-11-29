import { useState } from "react";
import { Link, useLocation } from "wouter";
import { motion } from "framer-motion";
import { ArrowRight, Eye, EyeOff, LockKeyhole, Phone, ShieldCheck } from "lucide-react";
import { useLogin } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/lib/toast";
import { SocialAuthButtons } from "@/components/auth/SocialAuthButtons";

function BrandMark() {
  return (
    <div className="flex items-center gap-3">
      <div className="relative flex h-11 w-11 items-center justify-center rounded-[15px] bg-[#1748C8] shadow-[0_8px_18px_rgba(23,72,200,0.2)]">
        <span className="text-[19px] font-extrabold tracking-[-0.08em] text-white">M</span>
        <span className="absolute right-2 top-2 h-[5px] w-[5px] rounded-full bg-[#F6B947]" />
      </div>
      <div className="leading-tight">
        <div className="text-[13px] font-extrabold tracking-[0.14em] text-[#14264A]">MUZAN</div>
        <div className="mt-1 text-[9px] font-bold tracking-[0.22em] text-[#7A89A4]">SERVICE</div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [, setLocation] = useLocation();
  const { login: authLogin } = useAuth();
  const loginMutation = useLogin();

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    loginMutation.mutate(
      { data: { identifier: identifier.trim(), password } },
      {
        onSuccess: (data) => {
          authLogin(data.token, data.user);
          toast.success("Connexion réussie");
          setLocation("/");
        },
        onError: (error: any) => {
          toast.error(error?.data?.error || error?.message || "Erreur de connexion");
        },
      },
    );
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#F5F8FD] font-sans text-[#172746]">
      <div className="absolute inset-x-0 top-0 h-[285px] overflow-hidden bg-[#EAF1FF]">
        <div className="absolute -right-20 -top-28 h-[300px] w-[300px] rounded-full border border-[#D5E2FF]" />
        <div className="absolute -right-9 -top-[76px] h-[244px] w-[244px] rounded-full border border-[#D5E2FF]" />
        <div className="absolute -left-16 -top-28 h-[220px] w-[220px] rounded-full bg-[#DCE8FF]/70" />
        <div className="absolute bottom-[-74px] left-[58%] h-[170px] w-[170px] rounded-full bg-[#DCE8FF]/70" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: "easeOut" }}
        className="relative mx-auto flex min-h-screen w-full max-w-[430px] flex-col px-6 pb-7 pt-8"
      >
        <header className="flex items-center justify-between">
          <BrandMark />
          <div className="flex items-center gap-1.5 rounded-full border border-white/80 bg-white/75 px-3 py-1.5 text-[10px] font-semibold text-[#536784] shadow-sm">
            <ShieldCheck size={13} className="text-[#1748C8]" />
            Espace sécurisé
          </div>
        </header>

        <section className="mt-[55px]">
          <div className="mb-3 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.18em] text-[#1748C8]">
            <span className="h-px w-5 bg-[#1748C8]" />
            Heureux de vous revoir
          </div>
          <h1 className="max-w-[310px] text-[34px] font-extrabold leading-[1.12] tracking-[-0.055em] text-[#132545]">
            Votre compte,<br />à portée de main.
          </h1>
          <p className="mt-3 max-w-[310px] text-[13px] leading-6 text-[#657590]">
            Connectez-vous pour gérer vos dépôts, coupons et invitations.
          </p>
        </section>

        <section className="mt-7 rounded-[24px] border border-[#E8EDF5] bg-white px-5 pb-5 pt-5 shadow-[0_18px_45px_rgba(26,55,108,0.08)]">
          <form onSubmit={handleSubmit} className="space-y-[17px]">
            <div>
              <label htmlFor="identifier" className="mb-2 block text-[11px] font-bold text-[#334664]">
                Téléphone ou nom d’utilisateur
              </label>
              <div className="flex h-[50px] items-center gap-3 rounded-[13px] border border-[#DCE4F0] bg-[#FBFCFE] px-3.5 transition focus-within:border-[#3C6FE0] focus-within:ring-4 focus-within:ring-[#1748C8]/[0.08]">
                <Phone size={16} strokeWidth={1.8} className="shrink-0 text-[#7B8AA4]" />
                <input
                  id="identifier"
                  data-testid="input-identifier"
                  type="text"
                  autoComplete="username"
                  value={identifier}
                  onChange={(event) => setIdentifier(event.target.value)}
                  placeholder="Votre téléphone ou nom d’utilisateur"
                  className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-[#1D2F50] outline-none placeholder:text-[#A2AEC0]"
                  required
                />
              </div>
            </div>
            <div>
              <label htmlFor="password" className="mb-2 block text-[11px] font-bold text-[#334664]">
                Mot de passe
              </label>
              <div className="flex h-[50px] items-center gap-3 rounded-[13px] border border-[#DCE4F0] bg-[#FBFCFE] px-3.5 transition focus-within:border-[#3C6FE0] focus-within:ring-4 focus-within:ring-[#1748C8]/[0.08]">
                <LockKeyhole size={16} strokeWidth={1.8} className="shrink-0 text-[#7B8AA4]" />
                <input
                  id="password"
                  data-testid="input-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="Votre mot de passe"
                  className="h-full min-w-0 flex-1 bg-transparent text-[13px] text-[#1D2F50] outline-none placeholder:text-[#A2AEC0]"
                  required
                />
                <button
                  type="button"
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  onClick={() => setShowPassword((value) => !value)}
                  className="text-[#8492A8]"
                >
                  {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </div>
            <button
              data-testid="button-submit"
              type="submit"
              disabled={loginMutation.isPending}
              className="group flex h-[51px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#1748C8] text-[13px] font-bold text-white shadow-[0_9px_18px_rgba(23,72,200,0.2)] transition hover:bg-[#123DAE] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loginMutation.isPending ? "Connexion..." : "Se connecter"}
              {!loginMutation.isPending && <ArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />}
            </button>
          </form>

          <div className="mt-[18px]">
            <SocialAuthButtons mode="login" />
          </div>
        </section>

        <div className="mt-5 text-center text-[12px] text-[#70809A]">
          Nouveau sur Muzan ?{" "}
          <Link href="/register" className="font-bold text-[#1748C8] hover:underline">
            Créer un compte
          </Link>
        </div>
        <footer className="mt-auto flex items-center justify-center gap-1.5 pt-8 text-[10px] text-[#9AA6B8]">
          <ShieldCheck size={13} /> Vos informations restent protégées
        </footer>
      </motion.div>
    </main>
  );
}
