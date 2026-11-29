import { useEffect, useRef, useState } from "react";
import { useGoogleAuth } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/lib/toast";
import { useLocation } from "wouter";

type AuthMode = "login" | "register";
type GoogleCredentialResponse = { credential?: string };

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (options: {
            client_id: string;
            callback: (response: GoogleCredentialResponse) => void;
            context?: "signin" | "signup";
            auto_select?: boolean;
          }) => void;
          renderButton: (element: HTMLElement, options: Record<string, string | number | boolean>) => void;
        };
      };
    };
  }
}

let googleScriptPromise: Promise<void> | null = null;

function ensureGoogleScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (googleScriptPromise) return googleScriptPromise;

  googleScriptPromise = new Promise<void>((resolve, reject) => {
    const id = "google-identity-services";
    const existing = document.getElementById(id) as HTMLScriptElement | null;
    const script = existing ?? document.createElement("script");
    script.addEventListener("load", () => {
      script.dataset.loaded = "true";
      resolve();
    }, { once: true });
    script.addEventListener("error", () => reject(new Error("Google n'a pas pu être chargé.")), { once: true });
    if (!existing) {
      script.id = id;
      script.src = "https://accounts.google.com/gsi/client";
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    } else if (existing.dataset.loaded === "true") {
      reject(new Error("Google n'a pas pu démarrer."));
    }
  }).catch((error) => {
    googleScriptPromise = null;
    throw error;
  });

  return googleScriptPromise;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}

export function SocialAuthButtons({
  mode,
  country,
  referralCode,
}: {
  mode: AuthMode;
  country?: string;
  referralCode?: string;
}) {
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? "";
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const [googleRendered, setGoogleRendered] = useState(false);
  const [googleLoadFailed, setGoogleLoadFailed] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const { login } = useAuth();
  const [, setLocation] = useLocation();
  const googleAuth = useGoogleAuth();

  const authenticateRef = useRef<(credential: string) => Promise<void>>(async () => {});
  authenticateRef.current = async (credential) => {
    setGoogleBusy(true);
    try {
      const data = await googleAuth.mutateAsync({
        data: {
          credential,
          country: country || undefined,
          referralCode: referralCode || undefined,
        },
      });
      if (!data.token || !data.user) {
        throw new Error("Le serveur n'a pas confirmé la connexion.");
      }

      login(data.token, data.user);
      toast.success(mode === "register" ? "Compte créé avec succès" : "Connexion réussie");
      setLocation("/");
    } catch (error) {
      const apiError = (error as { data?: { error?: string } })?.data?.error;
      toast.error(apiError || getErrorMessage(error, "La connexion Google a échoué. Réessayez."));
    } finally {
      setGoogleBusy(false);
    }
  };

  useEffect(() => {
    if (!googleClientId || !googleButtonRef.current) return;
    let cancelled = false;
    setGoogleRendered(false);
    setGoogleLoadFailed(false);

    ensureGoogleScript().then(() => {
      const identity = window.google?.accounts?.id;
      if (cancelled || !identity || !googleButtonRef.current) return;
      googleButtonRef.current.replaceChildren();
      identity.initialize({
        client_id: googleClientId,
        context: mode === "register" ? "signup" : "signin",
        auto_select: false,
        callback: (response) => {
          if (!response.credential) {
            toast.error("Google n'a pas renvoyé de justificatif de connexion.");
            return;
          }
          void authenticateRef.current(response.credential);
        },
      });
      identity.renderButton(googleButtonRef.current, {
        theme: "outline",
        size: "large",
        shape: "rectangular",
        text: mode === "register" ? "signup_with" : "signin_with",
        width: Math.max(180, Math.min(400, googleButtonRef.current.clientWidth)),
        logo_alignment: "left",
      });
      setGoogleRendered(true);
    }).catch(() => {
      if (!cancelled) setGoogleLoadFailed(true);
    });

    return () => {
      cancelled = true;
      googleButtonRef.current?.replaceChildren();
    };
  }, [googleClientId, mode]);

  const showFallback = !googleClientId || googleLoadFailed || !googleRendered;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-[#E9EDF4]" />
        <span className="whitespace-nowrap text-[10px] font-medium text-[#98A4B7]">ou continuer avec</span>
        <span className="h-px flex-1 bg-[#E9EDF4]" />
      </div>
      <div className="relative h-12 w-full overflow-hidden rounded-[14px]">
        <div
          ref={googleButtonRef}
          className={`absolute inset-0 flex items-center justify-center ${googleRendered ? "z-10" : "hidden"}`}
          aria-label="Continuer avec Google"
        />
        {showFallback && (
          <button
            type="button"
            onClick={() => toast.error(!googleClientId
              ? "La connexion Google n'est pas encore configurée."
              : googleLoadFailed
                ? "Google ne peut pas être chargé. Vérifiez votre connexion puis réessayez."
                : "Google se charge encore. Réessayez dans un instant.")}
            disabled={googleBusy}
            className="flex h-full w-full items-center justify-center gap-2 rounded-[14px] border border-[#DCE4F0] bg-white text-[12px] font-semibold text-[#263753] transition hover:bg-[#F7F9FC] disabled:opacity-60"
          >
            <span className="text-[17px] font-extrabold text-[#4285F4]">G</span>
            Continuer avec Google
          </button>
        )}
        {googleBusy && (
          <span className="absolute inset-0 z-20 flex items-center justify-center bg-white/90 text-xs text-[#536784]">
            Connexion...
          </span>
        )}
      </div>
      <p className="text-center text-[10px] leading-4 text-[#98A4B7]">
        Votre compte Google est vérifié de manière sécurisée.
      </p>
    </div>
  );
}
