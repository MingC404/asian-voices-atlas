let loading;
function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  return loading ??= new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src =
      "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    const timer = setTimeout(
      () =>
        reject(
          new Error("Verification could not load. Please reopen the form."),
        ),
      15000,
    );
    script.onload = () => {
      clearTimeout(timer);
      window.turnstile
        ? resolve(window.turnstile)
        : reject(new Error("Verification unavailable."));
    };
    script.onerror = () => {
      clearTimeout(timer);
      reject(new Error("Verification could not load."));
    };
    document.head.append(script);
  }).catch((error) => {
    loading = null;
    throw error;
  });
}
export async function mountChallenge(container, kind) {
  const api = await loadTurnstile();
  let token = "";
  const id = api.render(container, {
    sitekey: import.meta.env.VITE_TURNSTILE_SITE_KEY,
    action: `ava_${kind}`,
    callback: (value) => {
      token = value;
    },
    "expired-callback": () => {
      token = "";
    },
    "error-callback": () => {
      token = "";
    },
  });
  return {
    getToken: () => token,
    reset: () => {
      token = "";
      api.reset(id);
    },
    destroy: () => {
      api.remove(id);
      token = "";
    },
  };
}
