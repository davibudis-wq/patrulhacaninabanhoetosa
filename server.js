require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const { router: authRouter } = require('./routes/auth');
const agendamentosRouter = require('./routes/agendamentos');
const configRouter = require('./routes/config');
const avaliacoesRouter = require('./routes/avaliacoes');
const galeriaRouter = require('./routes/galeria');
const relatorioRouter = require('./routes/relatorio');

const app = express();
app.use(cors());
app.use(express.json({ limit: '4mb' }));
app.use(express.static(path.join(__dirname, 'public')));

app.use('/api/auth', authRouter);
app.use('/api/agendamentos', agendamentosRouter);
app.use('/api/avaliacoes', avaliacoesRouter);
app.use('/api/galeria', galeriaRouter);
app.use('/api/relatorio', relatorioRouter);
app.use('/api', configRouter);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ erro: 'Erro interno do servidor.' });
});

module.exports = app;

if (require.main === module) {
  const PORT = process.env.PORT || 3000;
  app.listen(PORT, () => {
    console.log(`\n🐾 Servidor rodando em http://localhost:${PORT}\n`);
  });
}
