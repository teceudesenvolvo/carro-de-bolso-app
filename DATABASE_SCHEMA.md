# Esquema de dados (proposto)

Este contrato descreve os dados implementados e as próximas coleções planejadas. Publique as regras de `firestore.rules` para permitir acesso apenas ao usuário autenticado dono do UID.

| Coleção | Acesso | Chave/índices iniciais | Observações |
|---|---|---|---|
| `users/{uid}` | dono; backend administrativo | `createdAt` | Perfil mínimo: nome, telefone, e-mail; sem senha/credencial |
| `users/{uid}/pushTokens/{tokenId}` | dono | `updatedAt` | Token Expo Push e plataforma do dispositivo, salvo somente após consentimento |
| `users/{uid}/vehicles/{vehicleId}` | dono | `updatedAt` | Veículo pessoal; dados podem ser digitados ou sugeridos pela consulta à placa e confirmados pelo usuário |
| `users/{uid}/vehicles/{vehicleId}/maintenanceSchedule/{itemId}` | dono | `dueOdometer`, `status` | Plano previsto e histórico: itens concluídos armazenam data, km e metadados do anexo privado |
| `users/{uid}/vehicles/{vehicleId}/maintenanceReceipts/{itemId}/{fileName}` (Storage) | dono do UID | caminho do item e nome do arquivo | Nota fiscal em PDF ou imagem, até 20 MB; regras em `storage.rules` |
| `users/{uid}/vehicles/{vehicleId}/refuelings/{recordId}` | dono | `date`, `odometer` | Completo/parcial, volume e total |
| `users/{uid}/vehicles/{vehicleId}/expenses/{expenseId}` | dono | `date`, `category` | Custos privados; autorização explícita antes de qualquer compartilhamento |
| `users/{uid}/financings/{financingId}` | dono | `updatedAt` | Informação financeira sensível |
| `brands`, `vehicleModels`, `vehicleVersions` | leitura pública filtrada | `brandId + modelYear` | Fonte/licença/atualização/verificação obrigatórias |
| `maintenancePlans`, `technicalSpecs`, `lubricants` | leitura pública filtrada | `vehicleVersionId` | Não publicar informação sem procedência verificada |
| `companies`, `services`, `coupons` | leitura pública limitada | `category + region + active` | Dados empresariais públicos; paginação. Locais retornados pelo Google Places não são copiados para essas coleções. |
| `couponRedemptions` | usuário + função de servidor | `uid + couponId + status` | Validação e idempotência no backend |
| `advertisements` | leitura pública apenas via endpoint de servidor | `region + category + startsAt` | Cada campanha referencia `partnerId`, `subscriptionId`, `startsAt`, `endsAt`, região, categoria, criativo aprovado e destino HTTPS. Só publicar enquanto a assinatura estiver paga e vigente. Exibir sempre “Patrocinado”. |
| `partners/{partnerId}` | parceiro dono; backend administrativo | `ownerUid + status` | Perfil comercial verificado; não inclui dados pessoais do motorista. |
| `partnerSubscriptions/{subscriptionId}` | backend administrativo; dono lê o próprio | `partnerId + status + currentPeriodEnd` | Guardar IDs do provedor de cobrança, plano, status, período pago e datas. Webhook assinado do provedor é a única fonte de verdade para ativar/suspender campanhas; nunca aceitar status de pagamento enviado pelo app. |
| `partnerApplications/{applicationId}` | backend administrativo; vitrine via endpoint público | `subscriptionStatus + reviewStatus` | A solicitação nasce pendente. Só a assinatura confirmada pelo webhook e a aprovação editorial liberam a campanha; nunca confiar no app para marcar pagamento ou aprovação. |
| `users/{uid}/expenses/{expenseId}` | dono | `date` | Despesas lançadas pelo usuário, valores em centavos, categoria, data e observação. |
| `users/{uid}/partnerCustomers/{customerId}` | dono | `name` | Cadastro local de clientes do parceiro autenticado. |
| `users/{uid}/partnerQuotes/{quoteId}` | dono | `createdAt` | Orçamento com valor em centavos, cliente, serviço, descrição e status. |
| `users/{uid}/partnerSales/{saleId}` | dono | `createdAt` | Registro de venda/cobrança pretendida; status não comprova pagamento do provedor. |
| `fuelPrices/{cnpjHash_product}` | Escrita por importação ANP; leitura somente via HTTPS Function | `cityKey + uf + product` | Preço observado no posto, endereço, bandeira, combustível e data de coleta. Fonte pública ANP; atualizar a partir dos CSVs oficiais e não apresentar como tempo real. |

Regras Firestore, índices compostos e limites devem acompanhar as primeiras consultas de produção. Por padrão, negar acesso e usar Functions para contagem de cupons, leads, permissões administrativas e ações idempotentes. Nunca disponibilizar credenciais privilegiadas no cliente.
