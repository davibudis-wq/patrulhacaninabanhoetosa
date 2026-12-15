module.exports = {
  // ⚠️ SERVIÇOS, PREÇOS E DURAÇÃO (em minutos)
  servicos: [
    // 🛁 Banhos
    { id: 'banho-porte-pequeno', nome: 'Banho Porte Pequeno (A partir de R$ 60)', duracao: 60, preco: 60.00 },
    { id: 'banho-porte-medio', nome: 'Banho Porte Médio (A partir de R$ 120)', duracao: 90, preco: 120.00 },
    { id: 'banho-porte-grande', nome: 'Banho Porte Grande (A partir de R$ 180)', duracao: 120, preco: 180.00 },
    { id: 'banho-gato', nome: 'Banho Gato (A partir de R$ 130)', duracao: 90, preco: 130.00 },


    // ✂️ Banho e Tosa
    { id: 'banho-tosa-higienica-pequeno', nome: 'Banho e Tosa Higiênica Pequeno Porte (A partir de R$ 60)', duracao: 60, preco: 60.00 },
    { id: 'banho-tosa-pequeno', nome: 'Banho e Tosa Pequeno Porte (A partir de R$ 100)', duracao: 90, preco: 100.00 },
    { id: 'banho-tosa-medio', nome: 'Banho e Tosa Porte Médio (A partir de R$ 150)', duracao: 120, preco: 170.00 },
    { id: 'banho-tosa-grande', nome: 'Banho e Tosa Porte Grande (A partir de R$ 180)', duracao: 120, preco: 230.00 },

    // ✨ Hidratação, Unhas & Cuidados (TODOS A partir de)
    { id: 'escovacao-dentaria', nome: 'Escovação Dentária (A partir de R$ 10)', duracao: 20, preco: 10.00 },
    { id: 'corte-unhas-pequeno', nome: 'Corte de Unhas Pequeno Porte (A partir de R$ 10)', duracao: 20, preco: 10.00 },
    { id: 'corte-unhas-medio', nome: 'Corte de Unhas Médio Porte (A partir de R$ 20)', duracao: 20, preco: 20.00 },
    { id: 'corte-unhas-grande', nome: 'Corte de Unha Grande Porte (A partir de R$ 25)', duracao: 30, preco: 25.00 },
  ],

  // ⚠️ HORÁRIO DE FUNCIONAMENTO
  horarioFuncionamento: { 
    inicio: '09:00', 
    fim: '17:00', 
    intervaloMin: 60 // De 1 em 1 hora
  },

  // ⚠️ DIAS QUE ABRE (0 = Domingo, 1 = Segunda ... 6 = Sábado)
  diasFuncionamento: [1, 2, 3, 4, 5, 6] 
};
