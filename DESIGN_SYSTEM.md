# Design system

## Direção visual

Escuro, automotivo e financeiro, com base verde profunda. A tela deve priorizar números legíveis, hierarquia clara e superfícies discretas. A transparência é localizada e nunca reduz o contraste do texto.

## Tokens

Tokens centralizados em `src/theme/index.ts`:

- Background `#071A12`; secundário `#0B241A`; superfície `#103D2D`.
- Primário `#15966A`; destaque `#B9F3CE`.
- Texto `#F2F8F4`; secundário `#8FA99B`.
- Alerta `#F0BD69`; erro `#EF6464`.
- Espaçamento em escala de 4 pontos; raios 12, 18, 24, 30 e cápsula.

## Componentes

`Label`, `Surface`, `Button`, `SectionTitle`, `Photo` e `Backdrop` em `src/components/ui.tsx`. Preferir gestos com Pressable acessível e fornecer rótulos aos controles só de ícone.

## Regras

- Ícones Lucide consistentes; nunca emoji.
- Toda oferta patrocinada possui rótulo visível.
- Conteúdo fictício recebe indicação perto do dado ou no contexto da tela.
- Raio, espaçamento e cores reutilizados vêm dos tokens; novos valores recorrentes devem ser promovidos.
- Preservar safe area e espaço da navegação inferior ao final de listas roláveis.
