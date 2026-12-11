# Carro de Bolso

Aplicativo mobile multiplataforma para organizar a relação com o carro, com autenticação Firebase e dados do usuário no Firestore.

## Requisitos

- Node.js 22.21.1 (`.nvmrc`; mínimo 22.13 para Expo SDK 58)
- npm
- Development build Expo para recursos nativos, incluindo OAuth e push remoto

Com NVM instalado, abra um terminal na pasta do projeto e selecione a versão: `nvm use`. Se for a primeira vez neste computador, instale-a antes com `nvm install`.

## Executar

```bash
npm install
npx expo install --fix
npm run start
```

Use `npm run android`, `npm run ios` ou `npm run web` para abrir um destino específico. Recursos nativos exigem rebuild após instalar módulos; push remoto não funciona no Expo Go. Para depurar tipos, use `npm run typecheck`.

O comando `npm run ios` usa `scripts/run-ios.sh`, que ajusta o `PATH` para localizar Homebrew e CocoaPods em instalações comuns do macOS, priorizando o shim do rbenv. Para que outros comandos Expo em um terminal novo também encontrem essas ferramentas, o `~/.zshrc` deve incluir os shims do rbenv e os diretórios do Homebrew no `PATH`; feche e reabra o terminal após alterar essa configuração.

## O que está no protótipo

- Onboarding e autenticação Firebase por e-mail/senha.
- Cadastro em duas etapas: nome, telefone, e-mail e senha; depois, dados do primeiro veículo.
- Abas Início, Garagem, Serviços, Ferramentas e Perfil.
- Busca de estabelecimentos próximos no Google Places, com localização, categorias e raio configurável (requer chave Google restrita).
- Busca manual de serviços automotivos por cidade, bairro ou CEP quando o GPS estiver indisponível (requer Places API habilitada na mesma chave).
- Espaço de hero para campanhas de parceiros, exibido somente quando um backend retornar uma campanha ativa.
- Prévia de área administrativa para parceiros: clientes, orçamentos, vendas e formas de cobrança.
- Consulta semanal de preços coletados pela ANP (requer Functions implantadas e importação agendada).
- Calculadora local editável de comparação gasolina/etanol.
- Programação de manutenção por veículo, com plano pesquisado por IA, referências salvas no Firestore e reutilização sem nova geração.
- Cadastro, garagem, despesas e área administrativa persistidos por usuário no Firestore.
- Registro de token Expo Push após o usuário conceder permissão em Perfil > Notificações.

O app já autentica e salva dados no Firestore. O login Google nativo depende dos Client IDs OAuth iOS/Android. A busca por placa usa a Simples API, via Firebase Function para manter a chave fora do app; falta criar a chave no painel do provedor, configurá-la como secret e publicar a Function. A consulta avulsa está publicada pelo provedor a R$ 0,10 por placa; erros de placa inválida ou serviço indisponível não são cobrados. A busca de estabelecimentos usa Places API após configurar uma chave restrita. O preço mensal do destaque parceiro continua indefinido.

## Configurar a busca de serviços

1. Habilite Places API (New) e faturamento no projeto Google Cloud.
2. Crie uma chave restrita à Places API (New) e aos identificadores nativos definidos em `app.json`; no Android, configure também o SHA-1 do certificado.
3. Copie `.env.example` para `.env` e preencha `EXPO_PUBLIC_GOOGLE_PLACES_API_KEY` e, para Android, `EXPO_PUBLIC_ANDROID_CERT_SHA1`.
4. Reinicie o Expo. Como `expo-location` é um módulo nativo, sincronize/recompile o development build iOS/Android após instalar a dependência.

As variáveis `EXPO_PUBLIC_` são incorporadas ao app. Use apenas uma chave com restrições de aplicativo e API, configure cotas/alertas no Google Cloud e não reutilize uma chave irrestrita.

O Firebase Client SDK já está instalado. O `.env` local contém os valores do app web do Firebase; reinicie o Expo após alterá-lo. A configuração inicializa App, Auth, Firestore e Storage; no iOS/Android, o estado do Auth é persistido com AsyncStorage. O Analytics é carregado somente na versão web. As regras Firestore de proprietário foram publicadas no projeto; republique com `firebase deploy --only firestore:rules --project carro-de-bolso-bdc68` após alterações. O Google OAuth Client ID Web está configurado; iOS/Android ainda precisam dos respectivos OAuth Client IDs.

O app salva perfil em `users/{uid}`, veículos em `users/{uid}/vehicles`, despesas em `users/{uid}/expenses` e dados administrativos em subcoleções `partnerCustomers`, `partnerQuotes` e `partnerSales`, sempre sob o UID autenticado. O antigo estado local demonstrativo não é reutilizado.

## Plano e lembretes de manutenção

Ao salvar um veículo, o backend consulta o Google Gemini com busca na web, priorizando fontes oficiais para marca/modelo/ano e sem enviar a placa. A resposta, referências, limitações e etapas estruturadas ficam em `users/{uid}/vehicles/{vehicleId}` e `maintenanceSchedule`; o backend devolve o resultado em cache para aquele veículo e não faz nova geração quando a pessoa reabre o plano. Configure `GEMINI_API_KEY` como secret no Firebase Functions e publique `lookupMaintenancePlan`. A busca e a geração podem gerar cobrança conforme a conta e o uso; consulte os [preços atuais do Gemini API](https://ai.google.dev/gemini-api/docs/pricing). A linha do tempo só cria etapas com intervalos explícitos; confira as fontes e o manual do fabricante. Se não houver manual oficial confirmado, a IA deve retornar a limitação em vez de completar lacunas. A data da última manutenção ainda é necessária para calcular vencimentos por tempo. Notificações locais de data podem ser agendadas após definir uma base; alertas por km dependem de atualização confiável do odômetro. Rastreamento automático por conexão genérica ao som Bluetooth não está implementado.

Para configurar e publicar a geração do plano:

```bash
firebase functions:secrets:set GEMINI_API_KEY --project carro-de-bolso-bdc68
firebase deploy --only functions:lookupMaintenancePlan --project carro-de-bolso-bdc68
```

Crie a chave no [Google AI Studio](https://aistudio.google.com/app/apikey); não a coloque em `.env` nem em uma variável `EXPO_PUBLIC_`.

## Consulta de veículo pela placa

O formulário de cadastro do veículo oferece consulta da placa e preenche marca, modelo, ano e cor; os dados são editáveis e o usuário confirma antes de salvar. A integração está no backend em `lookupVehicleByPlate` e usa a [Simples API](https://simplesapi.com.br/consulta-placa/), cujo endpoint retorna dados do veículo e custa R$ 0,10 no uso avulso. Para habilitar:

1. Crie uma conta e uma API Key no painel da Simples API.
2. Configure a chave no Secret Manager do Firebase: `firebase functions:secrets:set SIMPLES_API_KEY --project carro-de-bolso-bdc68`.
3. Publique as Functions: `firebase deploy --only functions --project carro-de-bolso-bdc68`.

A chave fica no servidor e nunca deve ser adicionada a uma variável `EXPO_PUBLIC_`.

## Notificações push

O app está vinculado ao projeto EAS `fd687478-2ac1-465e-ac5e-0c82437e77f1`. Em Perfil > Notificações, o usuário pode permitir push; o token Expo é salvo em `users/{uid}/pushTokens`. Push remoto exige development build, credenciais APNs para iOS e FCM V1 para Android. Após configurar essas credenciais no EAS, gere e instale uma nova build. No iOS, `pod install` precisa concluir com acesso à rede; no Android, o projeto nativo foi gerado pelo prebuild.

## Configurar parceiros e cobrança Pagar.me

1. Configure um projeto Firebase com Firestore e Functions, instale Firebase CLI e execute `firebase use <project-id>`.
2. Configure `PAGARME_SECRET_KEY` como secret das Functions. Use a chave de teste primeiro; a chave nunca deve começar com `EXPO_PUBLIC_` nem entrar no app.
3. Defina `PARTNER_MONTHLY_PRICE_CENTS` no ambiente de Functions quando o preço for decidido (por exemplo, `4990` representa R$ 49,90). O padrão `0` mantém checkout desabilitado.
4. Publique as Functions e configure a URL `pagarmeWebhook` como webhook na conta Pagar.me. Inscreva os eventos de assinatura/cobrança e valide o formato da assinatura com eventos de teste antes de produção.
5. Preencha `EXPO_PUBLIC_PARTNER_CHECKOUT_URL` com a URL HTTPS de `createPartnerCheckout` e `EXPO_PUBLIC_PARTNER_SPOTLIGHT_URL` com a URL HTTPS de `partnerSpotlight`.
6. Aprove campanhas editorialmente no Firestore após revisar o cadastro. A vitrine filtra assinaturas ativas e, quando disponível, a cidade/estado do usuário.

Instale dependências do backend com `npm install --prefix functions`; valide com `npm --prefix functions run typecheck`. As funções usam APIs v5 do Pagar.me e checkout recorrente por cartão. Antes de cobrar em produção, faça uma assinatura e cancelamento completos no sandbox e confirme os webhooks recebidos.

O painel administrativo em Perfil > Área do parceiro é uma prévia local. Clientes, orçamentos e vendas mostrados ainda são dados demonstrativos, e os formulários não persistem nem enviam cobranças. Para habilitar uso real por vários parceiros, falta autenticação e verificação de contas de parceiro, regras Firestore por `partnerId`, armazenamento dos clientes/orçamentos/vendas, fluxo de aprovação de orçamento e endpoints Pagar.me separados para Pix dinâmico e cartão, com confirmação de pagamento por webhook e idempotência. Dados de cartão não devem ser coletados pelo app.

## Preços de combustível da ANP

As Functions baixam diariamente os arquivos CSV oficiais das quatro semanas mais recentes para gasolina/etanol e diesel/GNV, normalizam os preços por posto e os disponibilizam por `anpFuelPrices`. Configure `EXPO_PUBLIC_ANP_FUEL_PRICES_URL` com a URL HTTPS dessa Function e publique o índice `fuelPrices` do Firestore. O app mostra até 30 postos, a média da amostra e a data mais recente de coleta para a cidade/UF detectadas. Os preços são semanais e podem estar ausentes em municípios que não fizeram parte da pesquisa; não são preço em tempo real.

## Próximas etapas

Veja [ROADMAP.md](ROADMAP.md) para a sequência proposta e [ARCHITECTURE.md](ARCHITECTURE.md) para limites de cada camada.
