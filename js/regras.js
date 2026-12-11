/* Regras das rotas de campo: Executivo de Chopp e Promotor */

// Perfis (coluna "perfil" da aba usuarios): Executivo de Chopp, Promotor. ADM/STM/outros veem todas as rotas.
const PERFIS = {
  EXECUTIVO: { nome: 'Executivo de Chopp', rotas: ['CHOPP', 'CONQUISTA'] },
  PROMOTOR: { nome: 'Promotor', rotas: ['PROMOTOR'] },
  VENDEDOR: { nome: 'Vendedor', rotas: [] },   // só o merchandising (catálogo, carrinho e pedidos)
  _OUTROS: { nome: 'Gestão', rotas: ['CHOPP', 'CONQUISTA', 'PROMOTOR'] }
};

// Metas de visitas por mês (0 = sem meta: o app só conta). Ex.: CHOPP: 60
const METAS = { CHOPP: 0, CONQUISTA: 0, PROMOTOR: 0 };

const ROTAS = {
  CHOPP: { nome: 'Rota rotina chopp', curto: 'Rotina chopp', icone: '🍺', lista: 'chop', desc: 'PDVs com chopeira' },
  CONQUISTA: { nome: 'PDV Conquista', curto: 'Conquista', icone: '🎯', lista: 'todos', desc: 'Novo PDV para chopp' },
  PROMOTOR: { nome: 'Rota promotor', curto: 'Promotor', icone: '🛒', lista: 'prom', desc: 'Mini, Super e Hiper' }
};

const ROTINA_CHOPP = [
  'Verificar se tem comodato em aberto', 'Verificar se o cliente bate a meta da chopeira', 'Verificar se o chopp está precificado',
  'Verificar se o cliente tem preço aderido e se está praticando na ponta', 'Verificar se o cliente não está com problema na chopeira ou se precisa se adequar',
  'Verificar se precisa de materiais de serviço', 'Verificar se o cliente está recebendo assepsia'
];
const PASSOS_PROMOTOR = [
  'Faça-se presente, identifique-se ao gerente', 'Organize a gôndola', 'Verifique outras áreas', 'Prepare o estoque',
  'Abasteça as áreas', 'Confira os preços', 'Aplique merchandising', 'Conquiste espaços'
];
// Fluxos de execução do promotor: [chave, nome, imagem de referência]
const FLUXOS = [
  ['craft', 'CRAFT', 'img/fluxos/craft.jpg'], ['premium', 'PREMIUM', 'img/fluxos/premium.jpg'], ['lono', 'LONO', 'img/fluxos/lono.jpg'],
  ['mainstream', 'MAINSTREAM', 'img/fluxos/mainstream.jpg'], ['mamba', 'MAMBA PROTEIN', 'img/fluxos/mamba.jpg']
];
const FLUXO_GELADEIRA = ['geladeira', 'Execução da geladeira', 'img/fluxos/geladeira.jpg'];

const MOTIVOS_CONQUISTA = ['Cliente já trabalha com o chopp da concorrência', 'Cliente tem intenção de começar a trabalhar com o chopp', 'Oportunidade de ter Chopp da Casa', 'Outro'];
const MARCAS_CONC = ['Brahma', 'Antarctica', 'Skol', 'Budweiser', 'Stella Artois', 'Spaten', 'Original', 'Itaipava', 'Petra', 'Colorado', 'Outra'];
const PLANOS_COMODATO = ['Renovar o comodato', 'Recolher a chopeira', 'Outro'];
// Respostas rápidas para o comentário do cliente (rota chopp): toque para inserir e ajuste se precisar
const COMENTARIOS_CHOPP = [
  ['Satisfeito', 'Cliente satisfeito com o chopp e o atendimento.'],
  ['Preço', 'Cliente acha o preço do barril alto.'],
  ['Giro baixo', 'Cliente relata giro baixo do chopp.'],
  ['Chopeira', 'Cliente pediu manutenção/ajuste na chopeira.'],
  ['Materiais', 'Cliente pediu materiais de serviço (copos, bolachas, espátula).'],
  ['Assepsia', 'Cliente pediu assepsia com mais frequência.'],
  ['Concorrência', 'Cliente recebeu proposta da concorrência.']
];
const DIAS_ALERTA_COMODATO = 60;   // vence em até 60 dias = amarelo

const NOMES_FDS = {
  'Amsln': 'Amstel Long Neck', 'Amslt': 'Amstel Lata', 'Amsret': 'Amstel Retornável', 'Bad600+Chopp': 'Baden 600ml + Chopp', 'Badlt350': 'Baden Lata 350',
  'Blue': 'Blue', 'Fys': 'FYS', 'Hnk0.0': 'Heineken 0.0', 'Hnkln330': 'Heineken Long Neck 330', 'Hnklt269': 'Heineken Lata 269', 'Hnklt350': 'Heineken Lata 350',
  'Hnkret': 'Heineken 600 Retornável', 'Hnkshot': 'Heineken Shot', 'Itub': 'Itubaína', 'Praya': 'Praya', 'Schret': 'Schin Retornável'
};

/* ---- Rota promotor: mesmas regras da Rota de Execução ---- */
const VISIBILIDADE = {
  'BAR A/B': [['Impacto – Luminoso', 15], ['Impacto – Quadro', 15], ['Serviço – Balde ou Cervejeira', 40], ['Gráfico – Estar no cardápio', 30]],
  'BAR C/D': [['Serviço – Balde ou Cervejeira', 50], ['Gráfico – Cartaz/cartop ou Faixa', 50]],
  'ENTRETENIMENTOS ESPECIAIS': [['Gráfico – Estar no cardápio', 100]],
  'RESTAURANTE A/B': [['Impacto – Luminoso ou Quadro', 30], ['Serviço – Balde ou Cervejeira', 30], ['Gráfico – Estar no cardápio', 40]],
  'RESTAURANTE C/D': [['Impacto – Quadro ou Cartaz/cartop', 30], ['Serviço – Balde ou Cervejeira', 30], ['Gráfico – Estar no cardápio ou Cartaz/cartop', 40]],
  'LANCHONETE': [['Impacto – Cartop/Cartaz', 50], ['Gráfico – Estar no cardápio ou Cartaz/Cartop', 50]],
  'ARMAZÉM/MERCEARIA': [['Gráfico – Cartaz multimarcas e Adesivo de geladeira multimarcas', 100]],
  'MINI A/B': [['Ponto natural: Wobbler, Stopper e Faixa de gôndola', 40], ['Capa pallet, Bobina, Forração e Precificador de ilha', 30], ['Display', 30]],
  'MINI C/D': [['Wobbler, Stopper e Faixa de gôndola', 40], ['Capa pallet, Bobina, Forração e Precificador de ilha', 30], ['Display', 30]],
  'SUPER A/B': [['Wobbler, Stopper e Faixa de gôndola', 40], ['Capa pallet, Bobina, Forração e Precificador de ilha', 30], ['Display', 30]],
  'SUPER C/D': [['Wobbler, Stopper e Faixa de gôndola', 40], ['Capa pallet, Bobina, Forração e Precificador de ilha', 30], ['Display', 30]],
  'ADEGA': [['Faixa ou Cartaz ilha ou Cartaz multimarcas', 100]],
  'DEMAIS': [['Gráfico – Estar no cardápio ou Adesivo de geladeira multimarcas', 100]]
};
const CANAL_PARA_VISIB = {
  'Bar A/B': 'BAR A/B', 'Bar C/D': 'BAR C/D', 'Entretenimento Espec': 'ENTRETENIMENTOS ESPECIAIS',
  'Restaurante A/B': 'RESTAURANTE A/B', 'Restaurante C/D': 'RESTAURANTE C/D', 'Lanchonete': 'LANCHONETE',
  'Armazem/Mercearia': 'ARMAZÉM/MERCEARIA', 'Mini A/B': 'MINI A/B', 'Mini C/D': 'MINI C/D',
  'Super A/B': 'SUPER A/B', 'Super C/D': 'SUPER C/D', 'Hipermercado': 'SUPER A/B', 'Cash & Carry': 'SUPER A/B',
  'Adega': 'ADEGA'
};
const MARCAS_PRECO = ['Heineken', 'Original', 'Amstel', 'M1'];
const MARCAS_M1 = ['Skol', 'Brahma', 'Antarctica', 'Budweiser', 'Itaipava', 'Petra', 'Outra'];
const SEGMENTOS_VITORIOSOS = ['Craft', 'Mainstream', 'Premium', 'Economy', 'Fys', 'Lono'];
const SKUS_LONO = ['903991', '903996', '904895', '904961', '905362', '904931', '904632', '905541', '905603',
  '419448', '634957', '905451', '905661', '905411', '905422'];
const POSIC_GELADEIRA = [['gelCia', 'Há cerveja da Cia refrigerada?', 20], ['gelAbast', 'Geladeira está com no mínimo 75% abastecida?', 20], ['gelNaoInvadida', 'Geladeira NÃO está invadida (sem concorrência)?', 60]];
const REFRIG_SEM_GEL = [['ciaRefrig', 'Há cerveja da Cia refrigerada?', 50], ['obrigRefrig', 'SKUs obrigatórios presentes estão refrigerados?', 50]];
// Imagens dos produtos: as mesmas da Rota de Execução (img/produtos/<ProdCod>.png|jpg)
// Imagens dos produtos: pasta img/produtos deste próprio site (mesmo nome = código do produto). Ficam guardadas para usar sem internet.
const IMG_PRODUTOS = 'img/produtos/';
// Passos da visita do promotor
const PASSOS_PROM = [
  { id: 'fds', nome: 'Presença' }, { id: 'visib', nome: 'Visibilidade' }, { id: 'ativos', nome: 'Ativos' }, { id: 'skus', nome: 'SKUs e preço' },
  { id: 'exec', nome: 'Execuções' }, { id: 'analise', nome: 'Análise' }, { id: 'rev', nome: 'Revisão' }
];
// Fluxo de execução -> como saber se o PDV comprou (últimos 2 meses: mês atual e anterior)
const FLUXO_SEG = { craft: s => s[3] === 'Craft', premium: s => s[3] === 'Premium', mainstream: s => s[3] === 'Mainstream',
  lono: s => s[3] === 'Lono' || SKUS_LONO.includes(String(s[0])) || /lono/i.test(s[1]), mamba: s => /mamba\s*protein/i.test(s[1]) };
const EXEMPLOS_ALAV_PROM = [
  ['Gôndola', 'Gôndola organizada: ___ (frentes/planograma), retirado produto vencido/avariado.'],
  ['Abastecimento', 'Abastecimento: repostos ___ na gôndola e ___ na geladeira; estoque preparado.'],
  ['Preço', 'Preços conferidos e etiquetas corrigidas: ___.'],
  ['Merchandising', 'Merchandising aplicado: ___ (wobbler, stopper, faixa, display).'],
  ['Espaço', 'Conquistado espaço: ___ (ponto extra, ilha, frentes a mais).'],
  ['Geladeira', 'Geladeira: organizada no planograma, retirada invasão da concorrência, abastecida acima de 75%.'],
  ['Fluxo', 'Fluxo de execução montado: ___ (Craft/Premium/Lono/Mainstream/Mamba).']
];
