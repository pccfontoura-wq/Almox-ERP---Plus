import React, { useState } from 'react';
import {
  Card, CardContent, Typography, Button, Box, Alert, CircularProgress,
  TextField, InputAdornment, IconButton, Divider
} from '@mui/material';
import {
  ShieldCheck, Lock, Mail, ArrowRight, Eye, EyeOff, KeyRound, UserPlus, ArrowLeft
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

type AuthMode = 'LOGIN' | 'FIRST_ACCESS' | 'RESET_PASSWORD';

export const Login: React.FC = () => {
  const {
    loginWithEmailPassword,
    registerFirstAccess,
    sendPasswordReset,
    resendVerificationEmail,
    loginWithGoogle,
    isSigningIn,
    authError,
    needsEmailVerification,
    clearAuthError
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>('LOGIN');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const displayedError = localError || authError;

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setLocalError(null);
    setSuccessMessage(null);
    setPassword('');
    setConfirmPassword('');
    clearAuthError();
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMessage(null);
    clearAuthError();

    const res = await loginWithEmailPassword(email, password);
    if (!res.success && res.error) {
      setLocalError(res.error);
    }
  };

  const handleFirstAccessSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMessage(null);
    clearAuthError();

    if (password.length < 6) {
      setLocalError('A senha deve ter pelo menos 6 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setLocalError('As senhas digitadas não coincidem.');
      return;
    }

    const res = await registerFirstAccess(email, password);
    if (res.success) {
      setPassword('');
      setConfirmPassword('');
      setMode('LOGIN');
      setSuccessMessage(
        `Senha configurada para ${email.trim().toLowerCase()}! Enviamos um link de confirmação para o seu e-mail. Clique no link recebido e faça login normalmente.`
      );
    } else if (res.error) {
      setLocalError(res.error);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setSuccessMessage(null);
    clearAuthError();

    const res = await sendPasswordReset(email);
    if (res.success) {
      setMode('LOGIN');
      setSuccessMessage(
        `Se o e-mail ${email.trim().toLowerCase()} estiver cadastrado no sistema, você receberá um link para criar ou redefinir sua senha.`
      );
    } else if (res.error) {
      setLocalError(res.error);
    }
  };

  const handleResendVerification = async () => {
    setLocalError(null);
    setSuccessMessage(null);
    const res = await resendVerificationEmail(email, password);
    if (res.success) {
      clearAuthError();
      setSuccessMessage(
        `Novo link de verificação enviado para ${email.trim().toLowerCase()}. Confirme na sua caixa de entrada e clique em Entrar.`
      );
    } else if (res.error) {
      setLocalError(res.error);
    }
  };

  const handleGoogleLogin = async () => {
    setLocalError(null);
    setSuccessMessage(null);
    clearAuthError();
    const res = await loginWithGoogle();
    if (!res.success && res.error) {
      setLocalError(res.error);
    }
  };

  return (
    <Box className="min-h-screen bg-slate-900 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Background Decorative Gradients */}
      <div className="absolute top-0 left-1/4 w-96 h-96 bg-blue-600/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-1/4 w-96 h-96 bg-indigo-600/10 rounded-full blur-3xl pointer-events-none" />

      <Card className="w-full max-w-md bg-white dark:bg-slate-900 shadow-2xl border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden z-10">
        {/* Brand Header */}
        <Box className="bg-slate-950 p-7 text-center border-b border-slate-800">
          <Box className="w-16 h-16 mx-auto mb-3 p-1.5 rounded-2xl bg-white flex items-center justify-center shadow-lg border border-slate-200">
            <img
              src="/assets/aistudio/Gemini_Generated_Image_27fd2f11722f258e_cb516ac3.png"
              alt="AlmoxPlus ERP"
              className="w-full h-full object-contain"
            />
          </Box>
          <Typography variant="h5" className="font-extrabold text-white tracking-tight">
            Almox<span className="text-blue-500">Plus</span> ERP
          </Typography>
          <Typography variant="caption" className="text-slate-400 font-medium block mt-1">
            Gestão Empresarial de Almoxarifado, Compras & Patrimônio
          </Typography>
        </Box>

        <CardContent className="p-7 space-y-4">
          <Box className="p-3 rounded-xl bg-blue-50 dark:bg-blue-950/30 border border-blue-200 dark:border-blue-900/60 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <div className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
              <strong className="block text-slate-900 dark:text-white mb-0.5">
                {mode === 'LOGIN' && 'Acesso Corporativo (Sessão Temporária)'}
                {mode === 'FIRST_ACCESS' && 'Primeiro Acesso — Criar Senha'}
                {mode === 'RESET_PASSWORD' && 'Criar ou Redefinir Senha'}
              </strong>
              {mode === 'LOGIN' &&
                'Entre com seu e-mail corporativo e senha. Nenhuma sessão fica salva após fechar a aba.'}
              {mode === 'FIRST_ACCESS' &&
                'Use o mesmo e-mail autorizado pelo Administrador Master para cadastrar sua senha individual.'}
              {mode === 'RESET_PASSWORD' &&
                'Informe seu e-mail para receber o link seguro de criação ou redefinição de senha.'}
            </div>
          </Box>

          {successMessage && (
            <Alert
              severity="success"
              className="rounded-xl font-medium shadow-sm text-xs"
              onClose={() => setSuccessMessage(null)}
            >
              {successMessage}
            </Alert>
          )}

          {displayedError && (
            <Alert
              severity="error"
              className="rounded-xl font-medium shadow-sm text-xs"
              onClose={() => {
                setLocalError(null);
                clearAuthError();
              }}
            >
              <div className="space-y-2">
                <div>{displayedError}</div>
                {needsEmailVerification && mode === 'LOGIN' && email.trim() && password && (
                  <Button
                    size="small"
                    variant="outlined"
                    color="inherit"
                    disabled={isSigningIn}
                    onClick={handleResendVerification}
                    className="text-[11px] font-bold normal-case py-0.5 px-2.5"
                  >
                    Reenviar e-mail de confirmação
                  </Button>
                )}
              </div>
            </Alert>
          )}

          {mode === 'LOGIN' && (
            <form onSubmit={handleLoginSubmit} autoComplete="off" className="space-y-3.5">
              <TextField
                fullWidth
                size="small"
                type="email"
                name="erp_login_email"
                label="E-mail Corporativo"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isSigningIn}
                autoComplete="off"
                placeholder="colaborador@empresa.com.br"
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <Mail className="w-4 h-4 text-slate-400" />
                      </InputAdornment>
                    )
                  }
                }}
              />

              <TextField
                fullWidth
                size="small"
                type={showPassword ? 'text' : 'password'}
                name="erp_login_password"
                label="Senha"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={isSigningIn}
                autoComplete="new-password"
                placeholder="Digite sua senha"
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <Lock className="w-4 h-4 text-slate-400" />
                      </InputAdornment>
                    ),
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton
                          size="small"
                          onClick={() => setShowPassword(v => !v)}
                          edge="end"
                          aria-label="Mostrar ou ocultar senha"
                        >
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </IconButton>
                      </InputAdornment>
                    )
                  }
                }}
              />

              <Button
                type="submit"
                fullWidth
                variant="contained"
                size="large"
                disabled={isSigningIn}
                endIcon={isSigningIn ? <CircularProgress size={16} color="inherit" /> : <ArrowRight className="w-4 h-4" />}
                sx={{ color: '#ffffff !important' }}
                className="bg-slate-900 hover:bg-slate-800 dark:bg-blue-600 dark:hover:bg-blue-700 text-white font-bold py-3 rounded-xl shadow-md normal-case text-sm"
              >
                {isSigningIn ? 'Autenticando...' : 'Entrar com E-mail e Senha'}
              </Button>

              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => switchMode('FIRST_ACCESS')}
                  disabled={isSigningIn}
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700 dark:text-blue-400 flex items-center gap-1 cursor-pointer"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  Primeiro Acesso / Criar Senha
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('RESET_PASSWORD')}
                  disabled={isSigningIn}
                  className="text-xs font-semibold text-slate-600 hover:text-slate-800 dark:text-slate-400 flex items-center gap-1 cursor-pointer"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Esqueci minha senha
                </button>
              </div>

              <Divider className="my-2 text-[11px] text-slate-400">ou</Divider>

              <Button
                type="button"
                fullWidth
                variant="outlined"
                disabled={isSigningIn}
                onClick={handleGoogleLogin}
                className="border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold py-2.5 rounded-xl normal-case text-xs"
              >
                Entrar com Conta Google (Opcional)
              </Button>
            </form>
          )}

          {mode === 'FIRST_ACCESS' && (
            <form onSubmit={handleFirstAccessSubmit} autoComplete="off" className="space-y-3.5">
              <TextField
                fullWidth
                size="small"
                type="email"
                label="E-mail Corporativo Autorizado"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isSigningIn}
                autoComplete="off"
                placeholder="colaborador@empresa.com.br"
              />
              <TextField
                fullWidth
                size="small"
                type={showPassword ? 'text' : 'password'}
                label="Criar Senha (mínimo 6 caracteres)"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={isSigningIn}
                autoComplete="new-password"
                slotProps={{
                  input: {
                    endAdornment: (
                      <InputAdornment position="end">
                        <IconButton size="small" onClick={() => setShowPassword(v => !v)} edge="end">
                          {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </IconButton>
                      </InputAdornment>
                    )
                  }
                }}
              />
              <TextField
                fullWidth
                size="small"
                type={showPassword ? 'text' : 'password'}
                label="Confirmar Nova Senha"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                disabled={isSigningIn}
                autoComplete="new-password"
              />

              <Button
                type="submit"
                fullWidth
                variant="contained"
                size="large"
                disabled={isSigningIn}
                sx={{ color: '#ffffff !important' }}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl shadow-md normal-case text-sm"
              >
                {isSigningIn ? 'Criando acesso...' : 'Cadastrar Minha Senha'}
              </Button>

              <Button
                type="button"
                fullWidth
                variant="text"
                size="small"
                startIcon={<ArrowLeft className="w-3.5 h-3.5" />}
                onClick={() => switchMode('LOGIN')}
                className="text-xs font-semibold text-slate-600 dark:text-slate-400 normal-case"
              >
                Voltar para o Login
              </Button>
            </form>
          )}

          {mode === 'RESET_PASSWORD' && (
            <form onSubmit={handleResetSubmit} autoComplete="off" className="space-y-3.5">
              <TextField
                fullWidth
                size="small"
                type="email"
                label="E-mail Corporativo"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                disabled={isSigningIn}
                autoComplete="off"
                placeholder="colaborador@empresa.com.br"
              />

              <Button
                type="submit"
                fullWidth
                variant="contained"
                size="large"
                disabled={isSigningIn}
                sx={{ color: '#ffffff !important' }}
                className="bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 rounded-xl shadow-md normal-case text-sm"
              >
                {isSigningIn ? 'Enviando link...' : 'Enviar Link para Criar/Redefinir Senha'}
              </Button>

              <Button
                type="button"
                fullWidth
                variant="text"
                size="small"
                startIcon={<ArrowLeft className="w-3.5 h-3.5" />}
                onClick={() => switchMode('LOGIN')}
                className="text-xs font-semibold text-slate-600 dark:text-slate-400 normal-case"
              >
                Voltar para o Login
              </Button>
            </form>
          )}

          <Box className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-1.5 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-2">
              <Lock className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>Ideal para máquinas compartilhadas: sessão temporária sem salvar login no navegador.</span>
            </div>
            <div className="flex items-center gap-2">
              <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>Sem acesso? Peça ao Administrador Master para liberar seu e-mail no módulo Administração.</span>
            </div>
          </Box>
        </CardContent>
      </Card>
    </Box>
  );
};
