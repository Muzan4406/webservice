import { useEffect, useState } from "react";
import { Link, useLocation, useParams } from "wouter";
import { motion } from "framer-motion";
import { ArrowRight, Check, ChevronDown, Eye, EyeOff, Gift, LockKeyhole, Phone, UserRound } from "lucide-react";
import { useRegister } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/lib/toast";
import { SocialAuthButtons } from "@/components/auth/SocialAuthButtons";

const COUNTRIES = [
  "Togo",
  "Bénin",
  "Côte d'Ivoire",
  "Burkina Faso",
  "Cameroun",
  "Congo démocratique",
  "Congo Brazzaville",
];

function BrandMark() {
  return (
    <div className="flex items-center gap-3">
      <div className="relative flex h-10 w-10 items-center justify-center rounded-[14px] bg-[#1748C8] shadow-[0_7px_16px_rgba(23,72,200,0.2)]">
        <span className="text-[18px] font-extrabold tracking-[-0.08em] text-white">M</span>
        <span className="absolute right-[7px] top-[7px] h-[5px] w-[5px] rounded-full bg-[#F6B947]" />
      </div>
      <div className="leading-tight">
        <div className="text-[12px] font-extrabold tracking-[0.14em] text-[#14264A]">MUZAN</div>
        <div className="mt-1 text-[8px] font-bold tracking-[0.22em] text-[#7A89A4]">SERVICE</div>
      </div>
    </div>
  );
}

function Field({
  id,
  label,
  placeholder,
  type = "text",
  icon: Icon,
  trailing,
  value,
  onChange,
  autoComplete,
  required = true,
}: {
  id: string;
  label: string;
  placeholder: string;
  type?: string;
  icon: typeof UserRound;
  trailing?: React.ReactNode;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  required?: boolean;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[10px] font-bold text-[#334664]">{label}</label>
      <div className="flex h-[44px] items-center gap-2.5 rounded-[12px] border border-[#DCE4F0] bg-[#FBFCFE] px-3 transition focus-within:border-[#3C6FE0] focus-within:ring-4 focus-within:ring-[#1748C8]/[0.08]">
        <Icon size={15} strokeWidth={1.8} className="shrink-0 text-[#8290A6]" />
        <input
          id={id}
          type={type}
          autoComplete={autoComplete}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          placeholder={placeholder}
          className="h-full min-w-0 flex-1 bg-transparent text-[12px] text-[#1D2F50] outline-none placeholder:text-[#A2AEC0]"
          required={required}
        />
        {trailing}
      </div>
    </div>
  );
}

export default function RegisterPage() {
  const [username, setUsername] = useState("");
  const [phone, setPhone] = useState("");
  const [country, setCountry] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [referralCode, setReferralCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [, setLocation] = useLocation();
  const { login: authLogin } = useAuth();
  const registerMutation = useRegister();
  const params = useParams<{ code?: string }>();

  useEffect(() => {
    if (params.code) setReferralCode(params.code.toUpperCase());
  }, [params.code]);

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password !== confirmPassword) {
      toast.error("Les mots de passe ne correspondent pas");
      return;
    }

    registerMutation.mutate(
      {
        data: {
          username: username.trim(),
          phone: phone.trim(),
          country,
          password,
          confirmPassword,
          referralCode: referralCode.trim() || undefined,
        },
      },
      {
        onSuccess: (data) => {
          authLogin(data.token, data.user);
          toast.success("Inscription réussie");
          setLocation("/");
        },
        onError: (error: any) => {
          toast.error(error?.data?.error || error?.message || "Erreur d'inscription");
        },
      },
    );
  };

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#F5F8FD] font-sans text-[#172746]">
      <div className="absolute inset-x-0 top-0 h-[204px] overflow-hidden bg-[#EAF1FF]">
        <div className="absolute -right-16 -top-28 h-[260px] w-[260px] rounded-full border border-[#D5E2FF]" />
        <div className="absolute -right-4 -top-[80px] h-[205px] w-[205px] rounded-full border border-[#D5E2FF]" />
        <div className="absolute -left-20 -top-20 h-[190px] w-[190px] rounded-full bg-[#DCE8FF]/75" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.42, ease: "easeOut" }}
        className="relative mx-auto min-h-screen w-full max-w-[430px] px-5 pb-7 pt-6"
      >
        <header className="flex items-center justify-between">
          <BrandMark />
          <div className="flex items-center gap-1.5 rounded-full border border-white/80 bg-white/75 px-2.5 py-1.5 text-[9px] font-semibold text-[#536784] shadow-sm">
            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-[#E5EEFF] text-[#1748C8]">
              <Check size={10} strokeWidth={3} />
            </span>
            Inscription gratuite
          </div>
        </header>

        <section className="mt-7">
          <div className="mb-2 flex items-center gap-2 text-[9px] font-bold uppercase tracking-[0.18em] text-[#1748C8]">
            <span className="h-px w-5 bg-[#1748C8]" /> Rejoignez Muzan
          </div>
          <h1 className="text-[29px] font-extrabold leading-[1.1] tracking-[-0.05em] text-[#132545]">
            Tout commence<br />avec votre compte.
          </h1>
          <p className="mt-2 text-[12px] leading-5 text-[#657590]">
            Créez votre espace pour gérer vos services en toute simplicité.
          </p>
        </section>

        <section className="mt-5 rounded-[22px] border border-[#E8EDF5] bg-white px-4 pb-4 pt-4 shadow-[0_18px_45px_rgba(26,55,108,0.08)]">
          <form onSubmit={handleSubmit} className="space-y-[10px]">
            <Field
              id="username"
              label="Nom d’utilisateur"
              placeholder="Choisissez un nom"
              icon={UserRound}
              value={username}
              onChange={setUsername}
              autoComplete="username"
            />
            <Field
              id="phone"
              label="Téléphone"
              placeholder="Votre numéro de téléphone"
              type="tel"
              icon={Phone}
              value={phone}
              onChange={setPhone}
              autoComplete="tel"
            />
            <div>
              <label htmlFor="country" className="mb-1.5 block text-[10px] font-bold text-[#334664]">Pays</label>
              <div className="relative flex h-[44px] items-center rounded-[12px] border border-[#DCE4F0] bg-[#FBFCFE] px-3 transition focus-within:border-[#3C6FE0] focus-within:ring-4 focus-within:ring-[#1748C8]/[0.08]">
                <select
                  id="country"
                  data-testid="select-country"
                  value={country}
                  onChange={(event) => setCountry(event.target.value)}
                  required
                  className="h-full w-full appearance-none bg-transparent pr-8 text-[12px] text-[#334664] outline-none"
                >
                  <option value="" disabled>Sélectionnez votre pays</option>
                  {COUNTRIES.map((item) => <option key={item} value={item}>{item}</option>)}
                </select>
                <ChevronDown size={15} className="pointer-events-none absolute right-3 text-[#8290A6]" />
              </div>
            </div>
            <Field
              id="password"
              label="Mot de passe"
              placeholder="Créez un mot de passe"
              type={showPassword ? "text" : "password"}
              icon={LockKeyhole}
              value={password}
              onChange={setPassword}
              autoComplete="new-password"
              trailing={
                <button
                  type="button"
                  aria-label={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                  onClick={() => setShowPassword((value) => !value)}
                  className="text-[#8492A8]"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              }
            />
            <Field
              id="confirmPassword"
              label="Confirmer le mot de passe"
              placeholder="Saisissez-le à nouveau"
              type={showConfirmation ? "text" : "password"}
              icon={LockKeyhole}
              value={confirmPassword}
              onChange={setConfirmPassword}
              autoComplete="new-password"
              trailing={
                <button
                  type="button"
                  aria-label={showConfirmation ? "Masquer la confirmation" : "Afficher la confirmation"}
                  onClick={() => setShowConfirmation((value) => !value)}
                  className="text-[#8492A8]"
                >
                  {showConfirmation ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              }
            />
            <div>
              <label htmlFor="referralCode" className="mb-1.5 flex items-center gap-1.5 text-[10px] font-bold text-[#334664]">
                Code de parrainage{" "}
                {params.code ? (
                  <span className="font-medium text-[#2F7A57]">(appliqué automatiquement)</span>
                ) : (
                  <span className="font-medium text-[#98A4B7]">(optionnel)</span>
                )}
              </label>
              <div className="flex h-[44px] items-center gap-2.5 rounded-[12px] border border-[#DCE4F0] bg-[#FBFCFE] px-3 transition focus-within:border-[#3C6FE0] focus-within:ring-4 focus-within:ring-[#1748C8]/[0.08]">
                <Gift size={15} strokeWidth={1.8} className="shrink-0 text-[#8290A6]" />
                <input
                  id="referralCode"
                  data-testid="input-referral-code"
                  type="text"
                  value={referralCode}
                  onChange={(event) => setReferralCode(event.target.value.toUpperCase())}
                  placeholder="Entrez un code si vous en avez un"
                  className="h-full min-w-0 flex-1 bg-transparent text-[12px] text-[#1D2F50] outline-none placeholder:text-[#A2AEC0]"
                />
              </div>
            </div>
            <button
              data-testid="button-submit"
              type="submit"
              disabled={registerMutation.isPending}
              className="group mt-1 flex h-[47px] w-full items-center justify-center gap-2 rounded-[13px] bg-[#1748C8] text-[12px] font-bold text-white shadow-[0_8px_17px_rgba(23,72,200,0.2)] transition hover:bg-[#123DAE] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {registerMutation.isPending ? "Création du compte..." : "Créer mon compte"}
              {!registerMutation.isPending && <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />}
            </button>
          </form>

          <div className="mt-3">
            <SocialAuthButtons mode="register" country={country} referralCode={referralCode} />
          </div>
        </section>

        <div className="mt-4 text-center text-[11px] text-[#70809A]">
          Déjà membre ?{" "}
          <Link href="/login" className="font-bold text-[#1748C8] hover:underline">Connectez-vous</Link>
        </div>
        <p className="mt-3 text-center text-[9px] leading-4 text-[#98A4B7]">
          En créant un compte, vous acceptez nos conditions d’utilisation.
        </p>
      </motion.div>
    </main>
  );
}
