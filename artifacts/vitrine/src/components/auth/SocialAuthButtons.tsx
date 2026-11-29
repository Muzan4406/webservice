import { useEffect, useRef, useState } from "react";
import { Apple } from "lucide-react";
import { useAppleAuth, useGoogleAuth } from "@workspace/api-client-react";
import { useAuth } from "@/contexts/AuthContext";
import { toast } from "@/lib/toast";
import { useLocation } from "wouter";

type AuthMode = "login" | "register";
type Provider = "google" | "apple";

type GoogleCredentialResponse = { credential?: string };
type AppleAuthResponse = {
  authorization?: { id_token?: string; state?: string };
  user?: { name?: { firstName?: string; lastName?: string } };
};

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
    AppleID?: {
      auth: {
        init: (options: {
          clientId: string;
          scope: string;
          redirectURI: string;
          state: string;
          usePopup: boolean;
        }) => void;
        signIn: () => Promise<AppleAuthResponse>;
      };
    };
  }
}

let googleScriptPromise: Promise<void> | null = null;
let appleScriptPromise: Promise<void> | null = null;

function loadScript(id: string, src: string, current: Promise<void> | null): Promise<void> {
  if (current) return current;
  if (document.getElementById(id)?.dataset.loaded === "true") return Promise.resolve();

  const promise = new Promise<void>((resolve, reject) => {
    const existing = document.getElementById(id) as HTMLScriptElement | null;
    const script = existing ?? document.createElement("script");
    const onLoad = () => {
      script.dataset.loaded = "true";
      resolve();
    };
    const onError = () => reject(new Error("Le service de connexion n'a pas pu être chargé."));

    script.addEventListener("load", onLoad, { once: true });
    script.addEventListener("error", onError, { once: true });
    if (!existing) {
      script.id = id;
      script.src = src;
      script.async = true;
      script.defer = true;
      document.head.appendChild(script);
    }
  });
  return promise;
}

function ensureGoogleScript(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!googleScriptPromise) {
    googleScriptPromise = loadScript(
      "google-identity-services",
      "https://accounts.google.com/gsi/client",
      null,
    ).catch((error) => {
      googleScriptPromise = null;
      throw error;
    });
  }
  return googleScriptPromise;
}

function ensureAppleScript(): Promise<void> {
  if (window.AppleID?.auth) return Promise.resolve();
  if (!appleScriptPromise) {
    appleScriptPromise = loadScript(
      "apple-sign-in-js",
      "https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/en_US/appleid.auth.js",
      null,
    ).catch((error) => {
      appleScriptPromise = null;
      throw error;
    });
  }
  return appleScriptPromise;
}

function makeOAuthState(): string {
  const bytes = new Uint8Array(24);
  window.crypto.getRandomValues(bytes);
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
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
  const appleClientId = import.meta.env.VITE_APPLE_CLIENT_ID?.trim() ?? "";
  const googleButtonRef = useRef<HTMLDivElement>(null);
  const [googleRendered, setGoogleRendered] = useState(false);
  const [googleLoadFailed, setGoogleLoadFailed] = useState(false);
  const [busyProvider, setBusyProvider] = useState<Provider | null>(null);
  const { login } = useAuth();
  const [, setLocation] = useLocation();
  const googleAuth = useGoogleAuth();
  const appleAuth = useAppleAuth();

  const authenticateRef = useRef<(provider: Provider, credentials: Record<string, string>) => Promise<void>>(async () => {});
  authenticateRef.current = async (provider, credentials) => {
    setBusyProvider(provider);
    try {
      const common = {
        country: country || undefined,
        referralCode: referralCode || undefined,
      };
      const data = provider === "google"
        ? await googleAuth.mutateAsync({
            data: { ...common, credential: credentials.credential },
          })
        : await appleAuth.mutateAsync({
            data: {
              ...common,
              identityToken: credentials.identityToken!,
              ...(credentials.userName ? { userName: credentials.userName } : {}),
            },
          });
      if (!data.token || !data.user) {
        throw new Error("Le serveur n'a pas confirmé la connexion.");
      }

      login(data.token, data.user);
      toast.success(mode === "register" ? "Compte créé avec succès" : "Connexion réussie");
      setLocation("/");
    } catch (error) {
      const apiError = (error as { data?: { error?: string }; message?: string })?.data?.error;
      toast.error(apiError || getErrorMessage(error, "La connexion a échoué. Réessayez."));
    } finally {
      setBusyProvider(null);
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
          void authenticateRef.current("google", { credential: response.credential });
        },
      });
      identity.renderButton(googleButtonRef.current, {
        theme: "outline",
        size: "large",
        shape: "rectangular",
        text: mode === "register" ? "signup_with" : "signin_with",
        width: Math.max(140, Math.min(220, googleButtonRef.current.clientWidth)),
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

  const handleApple = async () => {
    if (!appleClientId) {
      toast.error("La connexion Apple n'est pas encore configurée.");
      return;
    }

    setBusyProvider("apple");
    try {
      await ensureAppleScript();
      if (!window.AppleID?.auth) {
        throw new Error("Apple ne peut pas démarrer la connexion pour le moment.");
      }

      const state = makeOAuthState();
      window.AppleID.auth.init({
        clientId: appleClientId,
        scope: "name email",
        redirectURI: window.location.origin,
        state,
        usePopup: true,
      });
      const result = await window.AppleID.auth.signIn();
      if (!result.authorization?.id_token || result.authorization.state !== state) {
        throw new Error("La vérification de la connexion Apple a échoué.");
      }

      const name = [result.user?.name?.firstName, result.user?.name?.lastName]
        .filter(Boolean)
        .join(" ");
      await authenticateRef.current("apple", {
        identityToken: result.authorization.id_token,
        ...(name ? { userName: name } : {}),
      });
    } catch (error) {
      toast.error(getErrorMessage(error, "La connexion Apple a échoué. Réessayez."));
      setBusyProvider(null);
    }
  };

  const googleUnavailable = !googleClientId || googleLoadFailed || !googleRendered;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-[#E9EDF4]" />
        <span className="whitespace-nowrap text-[10px] font-medium text-[#98A4B7]">ou continuer avec</span>
        <span className="h-px flex-1 bg-[#E9EDF4]" />
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="relative flex h-12 items-center justify-center overflow-hidden rounded-[14px]">
          <div
            ref={googleButtonRef}
            className={`absolute inset-0 flex items-center justify-center ${googleRendered ? "z-10" : "hidden"}`}
            aria-label="Continuer avec Google"
          />
          {googleUnavailable && (
            <button
              type="button"
              onClick={() => toast.error(!googleClientId
                ? "La connexion Google n'est pas encore configurée."
                : googleLoadFailed
                  ? "Google ne peut pas être chargé. Vérifiez votre connexion puis réessayez."
                  : "Google se charge encore. Réessayez dans un instant.")}
              disabled={busyProvider !== null}
              className="flex h-full w-full items-center justify-center gap-2 rounded-[14px] border border-[#DCE4F0] bg-white text-[12px] font-semibold text-[#263753] transition hover:bg-[#F7F9FC] disabled:opacity-60"
            >
              <span className="text-[17px] font-extrabold text-[#4285F4]">G</span>
              Google
            </button>
          )}
          {busyProvider === "google" && <span className="absolute inset-0 z-20 flex items-center justify-center bg-white/90 text-xs text-[#536784]">Connexion...</span>}
        </div>
        <button
          type="button"
          onClick={() => void handleApple()}
          disabled={busyProvider !== null}
          className="flex h-12 items-center justify-center gap-2 rounded-[14px] border border-[#DCE4F0] bg-white text-[12px] font-semibold text-[#263753] transition hover:bg-[#F7F9FC] disabled:opacity-60"
        >
          <Apple size={16} fill="currentColor" strokeWidth={1.5} />
          {busyProvider === "apple" ? "Connexion..." : "Apple"}
        </button>
      </div>
      <p className="text-center text-[10px] leading-4 text-[#98A4B7]">
        Votre connexion est vérifiée de façon sécurisée par le fournisseur.
      </p>
    </div>
  );
}
