# Arquitetura

```text
src/
  app/                 Rotas Expo Router
  components/          Primitivos compartilhados
  config/              Inicialização condicional de serviços externos
  mocks/               Conteúdo fictício de demonstração
  stores/              Estado local persistido e pequeno
  theme/               Tokens de design
  features/            Regras por domínio (a adicionar ao crescer)
    services/          Busca próxima via Places API; conteúdo Google não é persistido
    advertising/       Contrato de campanhas patrocinadas vigentes do backend
    fuel/              Consulta de preços semanais da ANP
    notifications/     Permissão, token Expo Push e registro por usuário
    data/              Acesso ao Firestore e consulta de placa via Function
    maintenance/       Programação de manutenção por veículo e lembretes próprios
packages/              Futuro código compartilhado com web
    functions/             Firebase Functions: checkout, webhook e campanhas
```

## Limites

- Rotas cuidam de composição e navegação; componentes cuidam de apresentação; regras de negócio não dependem de componentes nativos.
- `useAppStore` mantém apenas estado leve de onboarding e espelha a sessão de Firebase Auth; os dados pessoais são guardados em coleções Firestore sob `users/{uid}`.
- Dados de demonstração foram removidos dos fluxos principais. Fontes, licenças e verificação serão metadados obrigatórios para catálogos técnicos.
- `src/config/firebase.ts` só inicializa quando as variáveis públicas mínimas estão presentes. Credenciais administrativas jamais pertencem ao app.
- Serviços próximos usam Places API (New), pedem permissão em primeiro plano e mostram resultados apenas durante a sessão. A chave do app precisa estar restringida à Places API e ao identificador nativo; no Android, também configure o SHA-1 do certificado.
- O hero só exibe uma campanha retornada pelo endpoint de anúncios. Firebase Functions filtra assinatura ativa, aprovação editorial, categoria e cidade/estado quando disponíveis; anúncios ficam separados do ranking orgânico do Google Places.
- O cadastro de parceiros cria um link de checkout recorrente hospedado pelo Pagar.me. A chave secreta fica no servidor e o preço é `PARTNER_MONTHLY_PRICE_CENTS`; zero desabilita o checkout até definir o valor. O webhook valida HMAC-SHA1 antes de atualizar o estado, mas o formato de assinatura e os eventos precisam ser confirmados com testes sandbox na conta Pagar.me antes de produção.
- A área do parceiro é somente uma prévia local: os clientes, orçamentos e vendas são dados demonstrativos. Ativar operação real requer autenticação e autorização por parceiro, Firestore Rules/Functions, operações idempotentes e cobrança Pagar.me de Pix/cartão confirmada por webhook. Dados de cartão não são capturados no app.
- Preços de combustíveis são importados diariamente dos CSVs oficiais das quatro últimas semanas publicados pela ANP. A pesquisa de campo é semanal e amostral; resultados precisam mostrar data da coleta, quantidade pesquisada e fonte, e nunca podem ser rotulados como preço em tempo real.
- Firebase Auth é a fonte da sessão. Perfis, veículos, despesas, clientes de parceiro, orçamentos e registros de venda são sincronizados no Firestore sob o UID do usuário, com regras de proprietário em `firestore.rules`. Cadastro de cobrança só registra intenção/status; até integrar Pagar.me, nenhum Pix/cartão é enviado.
- Cadastro de conta exige nome, telefone, e-mail e senha. Após criar a credencial Firebase, o fluxo pede o primeiro veículo; a consulta de placa chama uma Firebase Function autenticada, que guarda a chave da Simples API no Secret Manager e devolve apenas os dados do veículo.
- Ao salvar um veículo, o backend envia marca/modelo/ano ao Google Gemini (sem placa), usa busca na web priorizando fontes oficiais e guarda resposta, evidências, limitações e etapas estruturadas no Firestore. A Function bloqueia solicitações paralelas e retorna a geração salva para esse veículo, sem consumir outra consulta quando o plano for reaberto. A linha do tempo não inventa itens quando a resposta não contém intervalos explícitos. A IA pode errar; confirme o manual e a versão. O usuário pode marcar etapas concluídas; lembretes por tempo dependem de uma data de manutenção conhecida e usam notificações locais. Alertas por quilometragem dependem de uma fonte confiável para atualizar o odômetro.
- Push remoto usa `expo-notifications`: a pessoa concede permissão em Perfil, e o token Expo fica em `users/{uid}/pushTokens`. A entrega requer credenciais APNs/FCM configuradas no EAS e uma development build instalada. Notificações locais podem lembrar vencimentos de manutenção depois que a data-base é conhecida; não são push remoto.
- O Firebase JS SDK dá um ponto de partida; capacidades nativas específicas (FCM, Crashlytics e App Check) exigem integração compatível e development build.
- Funções financeiras rodam no dispositivo; no futuro serão isoladas em `packages/calculators` sem dependência de React Native.

## Sessão atual

Firebase Auth controla a sessão e Firestore armazena dados sob o UID. A consulta de placa está preparada na UI e no backend, aguardando a API Key do provedor para publicar a Function. Tokens push são registrados após consentimento; credenciais de entrega e nova build ainda são necessárias para receber push no dispositivo.
