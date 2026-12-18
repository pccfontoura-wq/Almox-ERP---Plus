import React from 'react';
import { Box, Card, Typography, Button, Alert } from '@mui/material';
import { ShieldAlert, RefreshCw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Ocorreu uma falha inesperada na aplicação.'
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('ErrorBoundary capturou erro:', error, info);
  }

  private getFriendlyMessage(raw: string): string {
    if (
      raw.includes('Missing or insufficient permissions') ||
      raw.includes('permission-denied')
    ) {
      return 'Permissão insuficiente no Firestore para concluir esta operação. Verifique seu perfil de acesso ou entre novamente com sua conta Google autorizada.';
    }
    return 'Não foi possível concluir a operação devido a um erro inesperado. Tente recarregar a página.';
  }

  render() {
    if (this.state.hasError) {
      return (
        <Box className="min-h-screen bg-slate-100 dark:bg-slate-950 flex items-center justify-center p-4">
          <Card className="max-w-md w-full p-6 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-lg space-y-4">
            <div className="flex items-center gap-3 text-rose-600 dark:text-rose-400">
              <ShieldAlert className="w-7 h-7 shrink-0" />
              <Typography variant="h6" className="font-extrabold text-slate-900 dark:text-white">
                Proteção de Sessão & Integridade
              </Typography>
            </div>
            <Alert severity="error" className="rounded-xl text-xs">
              {this.getFriendlyMessage(this.state.message)}
            </Alert>
            <Button
              fullWidth
              variant="contained"
              startIcon={<RefreshCw className="w-4 h-4" />}
              onClick={() => window.location.reload()}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl"
            >
              Recarregar Aplicação
            </Button>
          </Card>
        </Box>
      );
    }
    return this.props.children;
  }
}
