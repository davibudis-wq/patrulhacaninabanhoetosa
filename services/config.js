module.exports = {
  // ⚠️ ALTERE AQUI OS SERVIÇOS, PREÇOS E DURAÇÃO (em minutos)
  servicos: [
    // 🛁 Banhos
    { id: 'banho-porte-pequeno', nome: 'Banho Porte Pequeno', duracao: 60, preco: 60.00 },
    { id: 'banho-porte-medio', nome: 'Banho Porte Médio', duracao: 90, preco: 120.00 },
    { id: 'banho-porte-grande', nome: 'Banho Porte Grande', duracao: 120, preco: 180.00 },
    { id: 'banho-taxi-dog', nome: 'Banho + Táxi Dog', duracao: 90, preco: 60.00 },
    { id: 'banho-spitz', nome: 'Banho Spitz', duracao: 90, preco: 70.00 },
    { id: 'banho-rottweiler', nome: 'Banho Rottweiler', duracao: 90, preco: 120.00 },
    { id: 'banho-geral', nome: 'Banho (Geral)', duracao: 60, preco: 123.75 },
    { id: 'banho-gato', nome: 'Banho Gato', duracao: 90, preco: 130.00 },

    // 🌟 Banhos Temáticos
    { id: 'banho-estrela-guia', nome: 'Banho Estrela Guia', duracao: 90, preco: 85.00 },
    { id: 'banho-noite-feliz', nome: 'Banho Noite Feliz', duracao: 90, preco: 110.00 },

    // ✂️ Banho e Tosa
    { id: 'banho-tosa-pequeno-bravos', nome: 'Banho e Tosa Porte Pequeno (Cães Bravos)', duracao: 120, preco: 100.00 },
    { id: 'banho-tosa-pequeno-trabalhosos', nome: 'Banho e Tosa Porte Pequeno (Mais Trabalhosos)', duracao: 120, preco: 115.00 },
    { id: 'banho-tosa-bebe', nome: 'Banho e Tosa Bebê', duracao: 120, preco: 120.00 },
    { id: 'banho-tosa-higienica', nome: 'Banho + Tosa Higiênica', duracao: 90, preco: 137.00 },
    { id: 'banho-tosa-reativo-pequeno', nome: 'Banho e Tosa Reativo Pequeno Porte', duracao: 120, preco: 150.00 },
    { id: 'banho-tosa-geral', nome: 'Banho e Tosa Geral', duracao: 120, preco: 168.00 },
    { id: 'banho-tosa-domicilio-bairro', nome: 'Banho e Tosa a Domicílio (Bairro)', duracao: 120, preco: 130.14 },
    { id: 'banho-tosa-domicilio-fiusa', nome: 'Banho e Tosa a Domicílio (Fiúsa)', duracao: 150, preco: 220.00 },

    // 🪒 Tosas Avulsas
    { id: 'tosa-higienica-pequeno', nome: 'Tosa Higiênica (Pequeno Porte)', duracao: 40, preco: 10.00 },
    { id: 'tosa-patinha-poodle', nome: 'Tosa Patinha Poodle', duracao: 30, preco: 10.00 },
    { id: 'tosa-higienica-2', nome: 'Tosa Higiênica 2', duracao: 45, preco: 15.00 },

    // ✨ Hidratação, Unhas & Cuidados
    { id: 'escovacao-dentaria', nome: 'Escovação Dentária', duracao: 20, preco: 10.00 },
    { id: 'corte-unhas-pequeno', nome: 'Corte de Unhas (Pequeno Porte)', duracao: 20, preco: 10.00 },
    { id: 'corte-unhas-medio', nome: 'Corte de Unhas (Médio Porte)', duracao: 20, preco: 20.00 },
    { id: 'corte-unhas-grande', nome: 'Corte de Unha (Grande Porte)', duracao: 30, preco: 25.00 },
    { id: 'hidratacao-promocao', nome: 'Hidratação Promoção', duracao: 40, preco: 25.00 },
    { id: 'hidratacao-premium', nome: 'Hidratação Premium', duracao: 45, preco: 50.00 },
    { id: 'retirada-pelo-morto', nome: 'Retirada de Pelo Morto', duracao: 60, preco: 50.00 },
    { id: 'tratamento-smooth', nome: 'Tratamento Premium Smooth', duracao: 60, preco: 80.00 },

    // 🏨 Hotelzinho
    { id: 'hotel', nome: 'Hotel (Diária)', duracao: 60, preco: 70.00 },

    // 🌟 Adicional de Ozônio (Para o backend conseguir calcular se for separado)
    { id: 'ozonio-pequeno', nome: 'Adicional Banho Ozônio (Pequeno Porte)', duracao: 0, preco: 15.00 },
    { id: 'ozonio-pp', nome: 'Adicional Banho Ozônio (Porte PP)', duracao: 0, preco: 20.00 },
    { id: 'ozonio-medio', nome: 'Adicional Banho Ozônio (Médio Porte)', duracao: 0, preco: 25.00 },
    { id: 'ozonio-grande', nome: 'Adicional Banho Ozônio (Grande Porte)', duracao: 0, preco: 50.00 }
  ],

  // ⚠️ ALTERE AQUI O HORÁRIO DE FUNCIONAMENTO (Baseado no seu HTML: 09:00 às 16:00)
  horarioFuncionamento: { 
    inicio: '09:00', 
    fim: '18:00', 
    intervaloMin: 60 // De 1 em 1 hora, como no seu HTML
  },

  // ⚠️ ALTERE AQUI OS DIAS QUE ABRE (0 = Domingo, 1 = Segunda ... 6 = Sábado)
  diasFuncionamento: [1, 2, 3, 4, 5, 6] 
};
