# Vai de Circular — UEFY
Ferramenta independente de consulta de horários e trajetos do Circular da UFRN. Sem instalação e sem localização de veículos em tempo real.

**Site:** https://uefyerryeni.github.io/vai-de-circular/

## Navegação
- **Consultar:** origem e destino, melhor opção estimada (ou conexão estimada via Terminal RU quando não há linha direta), percurso, link direto do trajeto e próximos horários na parada de origem
- **Tabela:** horários de referência por linha e terminal, incluindo informação histórica de sábado
- **Mais ferramentas:** página complementar (`extras.html`) para consulta de horários em outro dia (com recálculo automático), favoritos de paradas, consulta por parada e compartilhamento de trajetos

## Identidade visual
A versão 1.4 mantém o sistema **Swiss Transit Design** em **`swiss.css`** como folha única de estilos nas duas páginas, com tipografia **Inter**, cor UEFY `#f4dd19`, superfícies sólidas, cabeçalho levemente translúcido e contraste reforçado no modo claro e escuro.

## Dados, cálculo e confiabilidade
- `app-data.js`: tabelas, linhas, paradas, apelidos (`aliases`) e mapa de exceções/recessos configuráveis (`exceptions`). Direto e Inverso conferidos em tabelas do Terminal RU em outubro de 2026. Expressos têm estimativas.
- `vdc-core.js`: núcleo único de cálculos de horário por origem/destino, conexões em 2 trechos pelo Terminal RU, passagens por parada, rotulagem com apelidos e identificação de feriados.
- `app.js`: interação da consulta principal, preservando a gaveta de alternativas entre atualizações automáticas.
- `vdc-modules.js`, `vdc-future.js`: ferramentas da segunda página (`extras.html`).
- **Feriados nacionais, datas especiais de Natal/RN e exceções configuradas**, sábados e domingos: não há recomendação automática de ônibus sem operação confirmada.
- **Horários de sábado são históricos**, sem confirmação de operação.
- Não há GPS de veículos. As passagens intermediárias, durações, conexões no Terminal RU, chegadas e retornos dos Expressos são aproximações. A confirmação em campo continua indispensável.

## Compartilhamento e PWA offline
- Os links gerados em **Consultar** e **Mais ferramentas** usam os parâmetros `?origem=ID&destino=ID`.
- O site conta com `manifest.webmanifest`, ícones otimizados em `assets/` e `sw.js` para funcionar como atalho instalável e manter tabelas disponíveis mesmo offline no campus.

## Validação
Execute a suíte de validação em Node antes de publicar:

```bash
node tests/validate.js
```

Projeto independente da UFRN e STTU.
