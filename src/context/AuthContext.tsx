import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import {
  GoogleAuthProvider,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  User as FirebaseUser
} from 'firebase/auth';
import { auth } from '../lib/firebase';
import { User } from '../types';
import { dataService } from '../services/dataService';

interface AuthActionResult {
  success: boolean;
  error?: string;
  needsVerification?: boolean;
}

interface AuthContextType {
  currentUser: User | null;
  firebaseUser: FirebaseUser | null;
  authReady: boolean;
  isSigningIn: boolean;
  isAuthenticated: boolean;
  authError: string | null;
  needsEmailVerification: boolean;
  clearAuthError: () => void;
  loginWithEmailPassword: (email: string, password: string) => Promise<AuthActionResult>;
  registerFirstAccess: (email: string, password: string) => Promise<AuthActionResult>;
  sendPasswordReset: (email: string) => Promise<AuthActionResult>;
  resendVerificationEmail: (email: string, password: string) => Promise<AuthActionResult>;
  loginWithGoogle: () => Promise<AuthActionResult>;
  logout: () => Promise<void>;
  isFirstAccess: boolean;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser utilizado dentro de um AuthProvider');
  }
  return context;
};

function mapFirebaseAuthError(code: string, fallback: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorretos. Se for seu primeiro acesso, clique em "Primeiro Acesso / Criar Senha".';
    case 'auth/invalid-email':
      return 'O endereço de e-mail informado é inválido.';
    case 'auth/user-disabled':
      return 'Esta conta foi desativada no Firebase Auth.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns instantes e tente novamente.';
    case 'auth/operation-not-allowed':
      return 'O provedor E-mail/Senha ainda não foi ativado no Firebase Console (Authentication > Sign-in method).';
    case 'auth/weak-password':
      return 'A senha deve conter pelo menos 6 caracteres.';
    case 'auth/email-already-in-use':
      return 'Este e-mail já possui uma conta cadastrada. Entre com sua senha ou clique em "Esqueci minha senha" para definir uma nova senha.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'O login com Google foi cancelado antes da conclusão.';
    case 'auth/popup-blocked':
      return 'O navegador bloqueou a janela de login do Google. Permita pop-ups para este site e tente novamente.';
    case 'auth/network-request-failed':
      return 'Erro de rede ao conectar com o Firebase. Verifique sua conexão.';
    default:
      return fallback;
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  try {
    localStorage.removeItem('almoxplus_auth_user');
    localStorage.removeItem('almoxplus_failed_attempts');
    sessionStorage.removeItem('almoxplus_auth_user');
  } catch {
    // ignore
  }

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [needsEmailVerification, setNeedsEmailVerification] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(() => {
    try {
      const msg = sessionStorage.getItem('almoxplus_session_expired');
      if (msg) {
        sessionStorage.removeItem('almoxplus_session_expired');
        return msg;
      }
    } catch {
      // ignore
    }
    return null;
  });

  const explicitLoginRef = useRef(false);
  const suppressAutoAuthCheckRef = useRef(false);

  const clearAuthError = () => {
    setAuthError(null);
    setNeedsEmailVerification(false);
  };

  useEffect(() => {
    let unsubscribe = () => {};
    let cancelled = false;

    const initAuth = async () => {
      try {
        await setPersistence(auth, browserSessionPersistence);
      } catch (err) {
        console.warn('Falha ao configurar persistência de sessão:', err);
      }

      if (cancelled) return;

      unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
        if (suppressAutoAuthCheckRef.current) {
          return;
        }

        if (!fbUser) {
          dataService.stopCloudSync();
          setFirebaseUser(null);
          setCurrentUser(null);
          setAuthReady(true);
          return;
        }

        if (!fbUser.email || !fbUser.emailVerified) {
          setNeedsEmailVerification(Boolean(fbUser.email && !fbUser.emailVerified));
          setAuthError(
            'Seu e-mail ainda não foi verificado. Abra a caixa de entrada do seu e-mail corporativo e clique no link de confirmação enviado pelo sistema.'
          );
          dataService.stopCloudSync();
          setFirebaseUser(null);
          setCurrentUser(null);
          try {
            await signOut(auth);
          } catch {
            // ignore
          }
          setAuthReady(true);
          return;
        }

        try {
          const authorizedUser = await dataService.resolveAuthorizedGoogleUser(
            fbUser.email,
            fbUser.displayName,
            fbUser.photoURL
          );

          if (!authorizedUser) {
            setNeedsEmailVerification(false);
            setAuthError(
              `Acesso não autorizado: o e-mail "${fbUser.email}" não está cadastrado ou encontra-se inativo no AlmoxPlus ERP. Solicite a liberação ao Administrador Master.`
            );
            dataService.stopCloudSync();
            setFirebaseUser(null);
            setCurrentUser(null);
            try {
              await signOut(auth);
            } catch {
              // ignore
            }
            setAuthReady(true);
            return;
          }

          setAuthError(null);
          setNeedsEmailVerification(false);
          setFirebaseUser(fbUser);
          await dataService.startAuthenticatedSync(authorizedUser);

          const refreshed = dataService.findUserByEmail(authorizedUser.email) || authorizedUser;
          const finalUser: User = {
            ...refreshed,
            role: authorizedUser.role,
            branch: authorizedUser.branch || refreshed.branch,
            active: true
          };
          dataService.setActiveSessionUser(finalUser);
          setCurrentUser(finalUser);

          if (explicitLoginRef.current && finalUser.role !== 'Visitante') {
            explicitLoginRef.current = false;
            const providerId = fbUser.providerData?.[0]?.providerId === 'google.com'
              ? 'Google (Firebase Auth)'
              : 'E-mail e Senha (Firebase Auth)';
            dataService.logAudit(
              finalUser,
              'LOGIN',
              'Autenticação',
              `Usuário ${finalUser.name} (${finalUser.email}) autenticado via ${providerId}.`,
              null,
              null,
              finalUser.branch
            );
          }
        } catch (err: any) {
          console.error('Erro ao validar autorização no Firestore:', err);
          setAuthError(
            'Não foi possível validar sua autorização no servidor neste momento. Verifique sua conexão e tente novamente.'
          );
          dataService.stopCloudSync();
          setFirebaseUser(null);
          setCurrentUser(null);
        } finally {
          setAuthReady(true);
        }
      });
    };

    void initAuth();

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, []);

  // 15-Minute Inactivity Session Expiration Listener
  useEffect(() => {
    if (!currentUser || !firebaseUser) return;

    let timeoutId: ReturnType<typeof setTimeout>;
    const INACTIVITY_LIMIT_MS = 15 * 60 * 1000;

    const resetTimer = () => {
      clearTimeout(timeoutId);
      timeoutId = setTimeout(async () => {
        if (currentUser.role !== 'Visitante') {
          dataService.logAudit(
            currentUser,
            'LOGIN',
            'Segurança',
            'Sessão expirada por inatividade (15 min sem interação).',
            null,
            null,
            currentUser.branch
          );
        }
        try {
          sessionStorage.setItem(
            'almoxplus_session_expired',
            'Sua sessão expirou por inatividade (15 minutos). Por razões de segurança, faça login novamente.'
          );
        } catch {
          // ignore
        }
        await logout();
      }, INACTIVITY_LIMIT_MS);
    };

    const events = ['mousemove', 'keydown', 'scroll', 'click', 'touchstart'];
    events.forEach(evt => window.addEventListener(evt, resetTimer));
    resetTimer();

    return () => {
      clearTimeout(timeoutId);
      events.forEach(evt => window.removeEventListener(evt, resetTimer));
    };
  }, [currentUser, firebaseUser]);

  const loginWithEmailPassword = async (email: string, password: string): Promise<AuthActionResult> => {
    clearAuthError();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      const msg = 'Informe seu e-mail corporativo e sua senha.';
      setAuthError(msg);
      return { success: false, error: msg };
    }

    setIsSigningIn(true);
    explicitLoginRef.current = true;
    try {
      await setPersistence(auth, browserSessionPersistence);
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      if (!cred.user.email || !cred.user.emailVerified) {
        const msg =
          'Seu e-mail ainda não foi verificado. Abra a caixa de entrada e clique no link de confirmação antes de entrar.';
        setNeedsEmailVerification(true);
        setAuthError(msg);
        await signOut(auth);
        return { success: false, error: msg, needsVerification: true };
      }
      return { success: true };
    } catch (err: any) {
      explicitLoginRef.current = false;
      const msg = mapFirebaseAuthError(err?.code || '', 'Não foi possível entrar com e-mail e senha. Tente novamente.');
      setAuthError(msg);
      return { success: false, error: msg };
    } finally {
      setIsSigningIn(false);
    }
  };

  const registerFirstAccess = async (email: string, password: string): Promise<AuthActionResult> => {
    clearAuthError();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      const msg = 'Informe um e-mail corporativo válido.';
      setAuthError(msg);
      return { success: false, error: msg };
    }
    if (password.length < 6) {
      const msg = 'A senha deve conter pelo menos 6 caracteres.';
      setAuthError(msg);
      return { success: false, error: msg };
    }

    setIsSigningIn(true);
    suppressAutoAuthCheckRef.current = true;
    try {
      await setPersistence(auth, browserSessionPersistence);
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      await sendEmailVerification(cred.user);
      await signOut(auth);
      return { success: true, needsVerification: true };
    } catch (err: any) {
      try {
        await signOut(auth);
      } catch {
        // ignore
      }
      const msg = mapFirebaseAuthError(
        err?.code || '',
        'Não foi possível ativar sua senha neste momento. Tente novamente.'
      );
      setAuthError(msg);
      return { success: false, error: msg };
    } finally {
      suppressAutoAuthCheckRef.current = false;
      setIsSigningIn(false);
    }
  };

  const resendVerificationEmail = async (email: string, password: string): Promise<AuthActionResult> => {
    clearAuthError();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      const msg = 'Preencha seu e-mail e senha acima para reenviar o link de confirmação.';
      setAuthError(msg);
      return { success: false, error: msg };
    }

    setIsSigningIn(true);
    suppressAutoAuthCheckRef.current = true;
    try {
      await setPersistence(auth, browserSessionPersistence);
      const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
      if (cred.user.emailVerified) {
        suppressAutoAuthCheckRef.current = false;
        return { success: true };
      }
      await sendEmailVerification(cred.user);
      await signOut(auth);
      return { success: true, needsVerification: true };
    } catch (err: any) {
      try {
        await signOut(auth);
      } catch {
        // ignore
      }
      const msg = mapFirebaseAuthError(err?.code || '', 'Não foi possível reenviar o e-mail de verificação.');
      setAuthError(msg);
      return { success: false, error: msg };
    } finally {
      suppressAutoAuthCheckRef.current = false;
      setIsSigningIn(false);
    }
  };

  const sendPasswordReset = async (email: string): Promise<AuthActionResult> => {
    clearAuthError();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      const msg = 'Informe um e-mail corporativo válido.';
      setAuthError(msg);
      return { success: false, error: msg };
    }

    setIsSigningIn(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      return { success: true };
    } catch (err: any) {
      const msg = mapFirebaseAuthError(err?.code || '', 'Não foi possível enviar o e-mail de redefinição de senha.');
      setAuthError(msg);
      return { success: false, error: msg };
    } finally {
      setIsSigningIn(false);
    }
  };

  const loginWithGoogle = async (): Promise<AuthActionResult> => {
    clearAuthError();
    setIsSigningIn(true);
    explicitLoginRef.current = true;
    try {
      await setPersistence(auth, browserSessionPersistence);
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({ prompt: 'select_account' });
      const cred = await signInWithPopup(auth, provider);
      if (!cred.user.email || !cred.user.emailVerified) {
        await signOut(auth);
        const msg = 'A conta Google selecionada não possui e-mail verificado.';
        setAuthError(msg);
        return { success: false, error: msg };
      }
      return { success: true };
    } catch (err: any) {
      explicitLoginRef.current = false;
      const msg = mapFirebaseAuthError(err?.code || '', 'Falha ao autenticar com o Google. Tente novamente.');
      setAuthError(msg);
      return { success: false, error: msg };
    } finally {
      setIsSigningIn(false);
    }
  };

  const logout = async (): Promise<void> => {
    const userSnapshot = currentUser;
    if (userSnapshot && userSnapshot.role !== 'Visitante') {
      dataService.logAudit(
        userSnapshot,
        'LOGIN',
        'Autenticação',
        `Usuário ${userSnapshot.name} encerrou a sessão.`,
        null,
        null,
        userSnapshot.branch
      );
    }
    dataService.stopCloudSync();
    setCurrentUser(null);
    setFirebaseUser(null);
    try {
      await signOut(auth);
    } catch (err) {
      console.warn('Erro ao encerrar sessão do Firebase Auth:', err);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        firebaseUser,
        authReady,
        isSigningIn,
        isAuthenticated: Boolean(currentUser && firebaseUser),
        authError,
        needsEmailVerification,
        clearAuthError,
        loginWithEmailPassword,
        registerFirstAccess,
        sendPasswordReset,
        resendVerificationEmail,
        loginWithGoogle,
        logout,
        isFirstAccess: false
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};
