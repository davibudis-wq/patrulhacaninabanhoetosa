const express = require('express');
const router = express.Router();
const config = require('../services/config');

router.get('/servicos', (req, res) => res.json(config.servicos));

router.get('/config', (req, res) => res.json({
  servicos: config.servicos,
  horarioFuncionamento: config.horarioFuncionamento,
  diasFuncionamento: config.diasFuncionamento
}));

module.exports = router;