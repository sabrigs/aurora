// Convite pendente: quem abre um link de convite sem estar logado passa pelo login (e, na primeira vez, pelo
// onboarding) antes de entrar na lista. O código fica guardado neste navegador para a pessoa continuar de onde parou.
import { parseInviteCode } from './shared-rules';

const KEY = 'aurora:pending-invite';

export const rememberInvite = (code: string) => {
  try {
    localStorage.setItem(KEY, code);
  } catch {
    // Armazenamento indisponível (modo privado, bloqueio): a pessoa só precisa abrir o link de novo depois do login.
  }
};

export const pendingInvite = (): string | null => {
  try {
    return parseInviteCode(localStorage.getItem(KEY));
  } catch {
    return null;
  }
};

export const clearInvite = () => {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Ver rememberInvite.
  }
};

// Para onde ir depois do login/onboarding: o convite pendente, se houver; senão o destino de sempre.
export const afterLoginPath = (fallback = '/'): string => {
  const code = pendingInvite();
  return code ? `/join/${code}` : fallback;
};
