# Instruções para agentes

## Escopo e tecnologia

- Aplicativo mobile iOS/Android em React Native, Expo e TypeScript `strict`.
- Expo Router controla as rotas; `src/app` contém somente arquivos de rota.
- Componentes reutilizáveis ficam em `src/components`; tokens em `src/theme`; cada feature mantém suas telas e regras próximas.
- Não introduza outro sistema de estilos sem uma decisão explícita de arquitetura.

## Produto e visual

- Interface escura, verde esmeralda, superfícies translúcidas, contraste legível, bordas discretas e cantos arredondados.
- Reutilize os tokens em `src/theme` e os componentes de `src/components`.
- Use Lucide para ícones. Nunca substitua ícones por emojis.
- Respeite áreas seguras, acessibilidade, teclado, contraste e texto dinâmico.
- Qualquer dado inventado deve ser rotulado como exemplo ou demonstração.
- Recomendações técnicas exigem fonte verificável; jamais invente especificações ou apresente lembretes como diagnóstico.
- Identifique patrocínio de forma clara e não condicione aconselhamento técnico a receita.

## Regras de implementação

- Integrações externas precisam de credenciais e serviços reais configurados. Não simule uma consulta como se tivesse ocorrido.
- Mantenha dados pessoais privados; publicidade não recebe dados pessoais ou financeiros sem autorização apropriada.
- Prefira cálculos locais e compartilháveis, sem leituras Firebase desnecessárias.
- Use `npx expo install` para dependências nativas, de modo que a versão corresponda ao SDK.
- Formulários com validação confiável devem usar React Hook Form e Zod.
- Verifique navegação, estados sem resultados/erros e comportamento com teclado ao alterar fluxos.
- Evite mudanças que removam ou reinicializem dados locais do usuário.

## Referências

Consulte README.md, ROADMAP.md, ARCHITECTURE.md, DESIGN_SYSTEM.md e DATABASE_SCHEMA.md para continuidade.
