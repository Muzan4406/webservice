import "./_group.css";
import { motion } from "framer-motion";

export function CurrentLogin() {
  return (
    <div className="min-h-screen bg-[#060D1A] flex flex-col items-center justify-center p-6 text-white">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md space-y-8"
      >
        <div className="text-center space-y-4">
          <img src="/__mockup/images/logo.png" alt="MUZAN SERVICE" className="h-28 w-28 mx-auto rounded-2xl shadow-lg" />
          <h1 className="text-3xl font-bold">Connexion</h1>
          <p className="text-white/60">Connectez-vous à votre compte</p>
        </div>
        <form className="space-y-6">
          <div className="space-y-2">
            <label htmlFor="identifier" className="text-white/80">Téléphone ou nom d'utilisateur</label>
            <input id="identifier" placeholder="Votre téléphone ou nom d'utilisateur" className="w-full h-12 rounded-md border border-white/10 bg-white/5 px-3 text-white placeholder:text-white/40" />
          </div>
          <div className="space-y-2">
            <label htmlFor="password" className="text-white/80">Mot de passe</label>
            <input id="password" type="password" placeholder="Votre mot de passe" className="w-full h-12 rounded-md border border-white/10 bg-white/5 px-3 text-white placeholder:text-white/40" />
          </div>
          <button type="button" className="w-full h-12 rounded-md bg-[#22C55E] font-bold text-white">Connexion</button>
          <div className="text-center">
            <span className="text-sm text-blue-400">Pas encore de compte ? Inscrivez-vous</span>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
