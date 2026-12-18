import React from 'react';
import {
  Box, Typography, Card, TextField, Alert, Avatar, Chip
} from '@mui/material';
import { ShieldCheck } from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import { Breadcrumb } from '../components/Breadcrumb';
import { getUserInitials } from '../utils/userUtils';

export const MeuPerfil: React.FC = () => {
  const { currentUser } = useAuth();

  return (
    <Box className="space-y-6">
      <Breadcrumb items={[{ label: 'Meu Perfil de Usuário' }]} />

      <Card className="rounded-xl border-slate-200 dark:border-slate-800 p-6">
        <Box className="flex items-center gap-4 mb-6">
          <Avatar className="w-16 h-16 bg-blue-600 text-xl font-bold">
            {getUserInitials(currentUser?.name)}
          </Avatar>
          <div>
            <Typography variant="h6" className="font-bold text-slate-900 dark:text-slate-100">
              {currentUser?.name}
            </Typography>
            <Typography variant="body2" className="text-slate-500 text-xs">
              {currentUser?.email}
            </Typography>
            <Box className="flex items-center gap-2 mt-2 flex-wrap">
              <Chip label={`Perfil: ${currentUser?.role}`} color="primary" size="small" className="font-bold text-[10px] h-5" />
              <Chip label={`Unidade: ${currentUser?.branch}`} variant="outlined" size="small" className="font-bold text-[10px] h-5" />
              <Chip label="Autenticação Firebase Verificada" color="success" variant="outlined" size="small" className="font-bold text-[10px] h-5" />
            </Box>
          </div>
        </Box>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <TextField
            fullWidth
            label="Nome Completo"
            value={currentUser?.name || ''}
            disabled
          />
          <TextField
            fullWidth
            label="E-mail Corporativo"
            value={currentUser?.email || ''}
            disabled
          />
        </div>
      </Card>

      <Card className="rounded-xl border-slate-200 dark:border-slate-800 p-6 space-y-3">
        <Typography variant="h6" className="font-bold text-slate-900 dark:text-slate-100 text-base flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-emerald-600" />
          Segurança & Autenticação da Conta
        </Typography>
        <Alert severity="info" className="rounded-xl text-xs">
          Sua sessão no AlmoxPlus ERP é protegida pelo <strong>Firebase Auth (E-mail/Senha e Login Google opcional)</strong> em modo temporário — ao fechar a aba ou sair, o login não fica salvo na máquina. Nenhuma senha é armazenada no banco de dados da aplicação.
        </Alert>
      </Card>
    </Box>
  );
};
