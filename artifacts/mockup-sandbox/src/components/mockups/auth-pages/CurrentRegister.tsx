import "./_group.css";
import { motion } from "framer-motion";

const countries = ["Togo", "Bénin", "Côte d'Ivoire", "Burkina Faso", "Cameroun", "Congo démocratique", "Congo Brazzaville"];

export function CurrentRegister() {
  return (
    <div className="min-h-screen bg-[#060D1A] flex flex-col items-center justify-center p-6 text-white">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md space-y-8">
        <div className="text-center space-y-4">
          <img src="/__mockup/images/logo.png" alt="MUZAN SERVICE" className="h-28 w-28 mx-auto rounded-2xl shadow-lg" />
          <h1 className="text-3xl font-bold">Inscription</h1>
          <p className="text-white/60">Créez votre compte</p>
        </div>
        <form className="space-y-4">
          <Field label="Nom d'utilisateur" placeholder="Votre nom d'utilisateur" />
          <Field label="Téléphone" placeholder="Votre numéro de téléphone" />
          <div className="space-y-2">
            <label className="text-white/80">Pays</label>
            <select className="w-full h-12 rounded-md border border-white/10 bg-[#101827] px-3 text-white">
              <option value="">Sélectionnez votre pays</option>
              {countries.map((country) => <option key={country}>{country}</option>)}
            </select>
          </div>
          <Field label="Mot de passe" placeholder="Votre mot de passe" type="password" />
          <Field label="Confirmer le mot de passe" placeholder="Confirmez votre mot de passe" type="password" />
          <Field label="Code de parrainage (optionnel)" placeholder="Code de parrainage" />
          <button type="button" className="w-full h-12 rounded-md bg-[#22C55E] font-bold text-white">S'inscrire</button>
          <div className="text-center text-sm text-blue-400">Déjà un compte ? Connectez-vous</div>
        </form>
      </motion.div>
    </div>
  );
}

function Field({ label, placeholder, type = "text" }: { label: string; placeholder: string; type?: string }) {
  return (
    <div className="space-y-2">
      <label className="text-white/80">{label}</label>
      <input type={type} placeholder={placeholder} className="w-full h-12 rounded-md border border-white/10 bg-white/5 px-3 text-white placeholder:text-white/40" />
    </div>
  );
}
