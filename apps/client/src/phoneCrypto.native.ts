// A phone's JavaScript has no `crypto`, which a browser has. Signing in needs two parts of it:
// random numbers nobody can guess, for the secret the sign-in is checked against (PKCE), and
// SHA-256, so only a hash of that secret leaves the phone. Without them supabase falls back to
// Math.random and sends the secret as it is ("plain"). expo-crypto (in Expo Go and in the store
// apps) has both: they go where supabase looks for them. Installed first, from index.ts. On the
// web the browser's own is used: phoneCrypto.ts.
import { CryptoDigestAlgorithm, digest, getRandomValues } from 'expo-crypto';

type PhoneCrypto = {
  getRandomValues?: typeof getRandomValues;
  subtle?: { digest: (algorithm: string, data: BufferSource) => Promise<ArrayBuffer> };
};
const g = globalThis as { crypto?: PhoneCrypto };
const own = g.crypto ?? {};
g.crypto = {
  ...own,
  getRandomValues: own.getRandomValues ?? getRandomValues,
  subtle: own.subtle ?? {
    digest: (algorithm, data) => {
      if (algorithm !== CryptoDigestAlgorithm.SHA256) throw new Error(`No ${algorithm} on this phone`);
      return digest(CryptoDigestAlgorithm.SHA256, data);
    },
  },
};
