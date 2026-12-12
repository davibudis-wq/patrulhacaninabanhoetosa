module.exports = {
  servicos: [
    { id: 'banho-p',    nome: 'Banho — Porte Pequeno', duracao: 45,  preco: 50 },
    { id: 'banho-m',    nome: 'Banho — Porte Médio',   duracao: 60,  preco: 70 },
    { id: 'banho-g',    nome: 'Banho — Porte Grande',  duracao: 75,  preco: 90 },
    { id: 'tosa',       nome: 'Tosa Completa',         duracao: 90,  preco: 120 },
    { id: 'banho-tosa', nome: 'Banho + Tosa',          duracao: 120, preco: 150 }
  ],
  horarioFuncionamento: { inicio: '08:00', fim: '18:00', intervaloMin: 30 },
  diasFuncionamento: [1, 2, 3, 4, 5, 6]
};