# Roadmap

## Incremento 1 — Base e protótipo

- [x] Expo Router, TypeScript strict e tokens iniciais.
- [x] Onboarding e navegação de autenticação Firebase.
- [x] Abas Início, Garagem, Serviços, Ferramentas e Perfil.
- [x] Remoção de dados fictícios das telas principais e comparação local de combustível.
- [x] Esqueleto de configuração Firebase por ambiente.

## Incremento 2 — Dados pessoais e garagem

- [x] Definir projeto Firebase e autenticação por e-mail/senha.
- [x] Formulário de cadastro de conta com nome, telefone, e-mail e senha, seguido pelo primeiro veículo.
- [x] Integração Firebase Auth e persistência inicial no Firestore por UID.
- [x] Integração de consulta de placa no app e Firebase Function, aguardando a API Key Simples API para publicação.
- [x] Publicar regras Firestore que restringem os documentos ao UID autenticado.
- [ ] Configurar App Check antes de produção.
- [ ] Edição, seleção e remoção de veículos.
- [ ] Documentos e despesas por veículo, com validação, cache e estados offline.
- [ ] Revisar marcas, modelos e FIPE com fontes e licenças permitidas.

## Incremento 3 — Manutenção e custos

- [x] Estrutura de lembretes de manutenção por veículo, sincronizada com Firestore.
- [x] Integração server-side planejada para consulta do plano Carpedia com chave secreta, controle de idempotência e confirmação explícita de cobrança.
- [ ] Configurar chave/escopo Carpedia, validar resposta de manutenção real e transformar os itens retornados em lembretes estruturados.
- [ ] Validar permissões/licença e cobertura dos planos por marca/modelo/ano.
- [ ] Agendar notificações locais por data; lembretes por km dependem de atualizar a quilometragem do veículo.
- [ ] Registrar abastecimentos completos/parciais e calcular consumo.
- [ ] Histórico e custo de propriedade, com regras compartilháveis.
- [ ] Testes de unidade para calculadoras e regras de negócio.

## Incremento 4 — Serviços e benefícios

- [x] Busca próxima por categoria e raio com Google Places (a ativar com chave restrita e rebuild nativo).
- [ ] Validar restrições, faturamento e resultados reais no iOS e Android.
- [ ] Detalhes, pedido de orçamento e agendamento.
- [ ] Cupons validados no servidor, limites e proteção contra repetição.
- [x] Endpoint de campanhas patrocinadas com filtro por região/categoria, verificação server-side da mensalidade e revisão editorial.
- [x] Formulário de parceiros e checkout recorrente Pagar.me via Firebase Functions.
- [ ] Definir mensalidade, configurar Firebase/Pagar.me, validar webhooks em sandbox e publicar backend.
- [x] Prévia do painel de parceiro com clientes, orçamentos, vendas e início de cobrança.
- [ ] Autenticação de parceiro, persistência segura por empresa, envio/aprovação de orçamento e cobranças Pagar.me de Pix/cartão com webhook idempotente.
- [x] Firebase Auth com e-mail/senha e persistência de sessão; Google OAuth aguardando Client IDs nativos.
- [x] Persistência inicial no Firestore para perfil, veículos, despesas, clientes, orçamentos, registros de venda e tokens push sob regras por UID.
- [ ] Testar login/cadastro e gravação em dispositivo; completar OAuth nativo quando os Client IDs iOS/Android estiverem disponíveis.
- [x] Ingestão agendada dos CSVs semanais da ANP e consulta de preços pesquisados por posto/cidade.
- [ ] Implantar Functions e confirmar a importação com amostras atuais da ANP antes de disponibilizar a consulta em produção.

## Incremento 5 — Preparação de publicação

- [x] Instalação/configuração de expo-notifications, registro de token push com consentimento e vínculo EAS.
- [ ] Configurar credenciais APNs/FCM, instalar development build e validar entrega push em iOS/Android.
- [ ] Integrações Google/Apple, Analytics, Crashlytics e App Check.
- [ ] App Check, privacidade/LGPD, acessibilidade e política de retenção.
- [ ] Testes em iOS/Android, revisão visual e builds internos EAS.
- [ ] Documentar suporte e publicação nas lojas.
