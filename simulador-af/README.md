# Simulador de Autômatos Finitos (AFD / AFND)

Trabalho de LFTC. É um simulador baseado em diagrama de estados, feito em HTML, CSS e JavaScript puro, sem bibliotecas.

## Funcionalidades

- **AFD e AFND**, incluindo transições ε. O tipo é detectado automaticamente e o painel "Análise" explica por que o autômato é não determinístico.
- **Editor visual:** criar, mover, renomear e remover estados; marcar o estado inicial e os finais; criar, editar e remover transições (laços e arestas de ida e volta são desenhados com curvas).
- **Simulação:**
  - *Entrada única:* mostra aceita/rejeita, o motivo e o caminho percorrido.
  - *Passo a passo:* fita com o símbolo atual, estados ativos destacados no diagrama, botões de avançar, voltar, início, fim e reprodução automática.
  - *Múltiplas entradas:* uma cadeia por linha, com uma tabela de resultados. Tocar numa linha abre aquela cadeia no passo a passo.
- **Extras:** conversão AFND → AFD (construção de subconjuntos), desfazer (Ctrl+Z), salvar e abrir em JSON, exemplos prontos, zoom, e o autômato fica salvo no navegador quando a página é recarregada.

## Estrutura

```
simulador-af/
├── simulador-af.css    estilos (todos dentro de .af-sim)
└── js/
    ├── automato.js     modelo: estados, transições, Σ, fecho-ε, mover, AFND→AFD, JSON
    ├── simulacao.js    simulação (conjunto de estados ativos) e teste em lote
    ├── desenho.js      desenho do diagrama em SVG
    ├── editor.js       interação com mouse e toque (modos Mover/Estado/Transição/Excluir)
    └── interface.js    tela, painéis e ligação entre as partes
```

## Como colocar na sua aplicação

1. Copie a pasta `simulador-af/` para dentro do projeto.
2. Na página do trabalho, inclua o CSS e os scripts **nesta ordem**:

```html
<link rel="stylesheet" href="simulador-af/simulador-af.css">

<div data-simulador-af></div>

<script src="simulador-af/js/automato.js"></script>
<script src="simulador-af/js/simulacao.js"></script>
<script src="simulador-af/js/desenho.js"></script>
<script src="simulador-af/js/editor.js"></script>
<script src="simulador-af/js/interface.js"></script>
```

A `div` com `data-simulador-af` é montada automaticamente. Se a sua aplicação cria a página por JavaScript (por exemplo, trocando de aba sem recarregar), monte o simulador manualmente depois que o elemento existir:

```js
SimuladorAF.montar(document.getElementById('area-do-simulador'));
```

Neste repositório, a página do simulador é `simuladorAF.html`, acessada pelo botão "Simulador de AF" na página inicial. Não precisa de servidor: funciona abrindo o arquivo direto no navegador.

### Cores

Todos os estilos ficam dentro de `.af-sim`, então não afetam o resto do site. Para usar as cores da sua aplicação, sobrescreva as variáveis:

```css
.af-sim {
  --af-primaria: #8e44ad;
  --af-ativo: #ffe08a;
}
```

## Como usar

| Modo | O que faz |
|---|---|
| ✋ Mover | Arrasta estados, seleciona estados ou transições para editar no painel; arrastar o fundo move a vista; duplo clique no fundo cria um estado |
| ◯ Estado | Toque no fundo para criar um estado (o primeiro já é o inicial) |
| → Transição | Arraste de um estado até outro, ou toque na origem e depois no destino. Dois toques no mesmo estado criam um laço. Os símbolos vêm do campo "Símbolo(s) da nova transição" |
| ✕ Excluir | Toque num estado ou numa transição para removê-lo |

- Símbolos são separados por vírgula (`a, b`). Para ε, use o botão **ε**, digite `ε`, `eps`, `λ` ou `&`, ou deixe o campo vazio.
- Na entrada, deixar o campo vazio testa a cadeia vazia. Nas múltiplas entradas, escreva `ε` numa linha.
- A tecla **Delete** remove o item selecionado e **Esc** cancela a seleção.

## Como a simulação funciona

O mesmo algoritmo atende AFD e AFND: a simulação guarda o **conjunto** de estados ativos.

1. Começa com `fecho-ε({q0})`.
2. Para cada símbolo `a` da entrada: `ativos = fecho-ε(mover(ativos, a))`.
3. Se o conjunto ficar vazio, a cadeia é rejeitada (não há transição).
4. Ao fim, a cadeia é **aceita** se algum estado ativo for final.

Num AFD o conjunto tem sempre um único estado, então a simulação é exatamente a do AFD.
