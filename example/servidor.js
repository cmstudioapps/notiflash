'use strict';

const express = require('express');
const path = require('path');
const { criarNotificador } = require('../index');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Id fixo só pra esse exemplo. Num app de verdade, use o id de quem está logado.
const USUARIO_EXEMPLO = 'usuario-exemplo';

const push = criarNotificador({
  email: 'exemplo@push-flash.dev',
  arquivoChaves: path.join(__dirname, '.vapid.json'),
});

app.use(push.rotas());

app.post('/inscrever', async (req, res) => {
  await push.inscrever(USUARIO_EXEMPLO, req.body);
  res.json({ ok: true });
});

app.post('/notificar', async (req, res) => {
  const resultado = await push.notificar(
    USUARIO_EXEMPLO,
    'Olá! 👋',
    'Essa notificação veio do exemplo do pushFlash.'
  );
  res.json(resultado);
});

const porta = process.env.PORTA || 3000;
app.listen(porta, () => {
  console.log(`Exemplo pushFlash rodando em http://localhost:${porta}`);
});
