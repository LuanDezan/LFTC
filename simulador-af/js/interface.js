/*
 * interface.js — Monta a tela do simulador e liga tudo:
 * barra de ferramentas, painel de propriedades, análise do autômato,
 * simulação (entrada única, passo a passo e múltiplas entradas).
 *
 * Uso:  SimuladorAF.montar(document.getElementById('meu-container'))
 * ou simplesmente: <div data-simulador-af></div>  (montado automaticamente)
 */
(function (global) {
  'use strict';
  const { Automato, Simulacao, testarVarias, lerSimbolos, Desenho, Editor, EPS } = global.SimuladorAF;

  const CHAVE_STORAGE = 'simulador-af:automato';
  const LIMITE_DESFAZER = 60;

  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ---------- Exemplos prontos ---------- */
  // estados: [nome, x, y, inicial, final]   transições: [origem, destino, símbolos]
  const EXEMPLOS = {
    'termina-ab': {
      titulo: 'AFD — termina em "ab"',
      estados: [['q0', 160, 320, 1, 0], ['q1', 450, 170, 0, 0], ['q2', 740, 320, 0, 1]],
      transicoes: [['q0', 'q1', 'a'], ['q0', 'q0', 'b'], ['q1', 'q1', 'a'], ['q1', 'q2', 'b'], ['q2', 'q1', 'a'], ['q2', 'q0', 'b']],
      testes: 'ab\naab\nbab\nabab\nba\naba\nε'
    },
    'par-zeros': {
      titulo: 'AFD — número par de 0s',
      estados: [['par', 280, 280, 1, 1], ['impar', 620, 280, 0, 0]],
      transicoes: [['par', 'impar', '0'], ['impar', 'par', '0'], ['par', 'par', '1'], ['impar', 'impar', '1']],
      testes: 'ε\n00\n1010\n0\n111\n10001'
    },
    'afnd-ab': {
      titulo: 'AFND — termina em "ab"',
      estados: [['q0', 180, 290, 1, 0], ['q1', 450, 290, 0, 0], ['q2', 720, 290, 0, 1]],
      transicoes: [['q0', 'q0', 'a, b'], ['q0', 'q1', 'a'], ['q1', 'q2', 'b']],
      testes: 'ab\nbbab\naab\naba\nb\nε'
    },
    'afnd-eps': {
      titulo: 'AFND-ε — a*b*',
      estados: [['q0', 280, 290, 1, 0], ['q1', 620, 290, 0, 1]],
      transicoes: [['q0', 'q0', 'a'], ['q0', 'q1', 'ε'], ['q1', 'q1', 'b']],
      testes: 'ε\naaa\nbb\naabbb\nba\naba'
    }
  };

  function automatoDeExemplo(ex) {
    const a = new Automato();
    const ids = {};
    for (const [nome, x, y, ini, fin] of ex.estados) {
      const e = a.adicionarEstado(x, y, nome);
      e.inicial = !!ini;
      e.final = !!fin;
      ids[nome] = e.id;
    }
    for (const [o, d, s] of ex.transicoes) a.adicionarTransicao(ids[o], ids[d], lerSimbolos(s));
    return a;
  }

  const MODELO = `
    <div class="af-topo">
      <h2 class="af-titulo">Simulador de Autômatos Finitos</h2>
      <div class="af-info">
        <span class="af-tipo" data-ref="tipo">AFD</span>
        <span class="af-alfabeto" data-ref="alfabeto"></span>
      </div>
    </div>

    <div class="af-barra">
      <div class="af-grupo af-modos" role="group" aria-label="Modo de edição">
        <button type="button" data-modo="mover" title="Selecionar e arrastar estados. Duplo clique no fundo cria um estado.">✋ Mover</button>
        <button type="button" data-modo="estado" title="Toque no fundo para criar um estado">◯ Estado</button>
        <button type="button" data-modo="transicao" title="Arraste de um estado a outro, ou toque na origem e depois no destino">→ Transição</button>
        <button type="button" data-modo="excluir" title="Toque num estado ou transição para remover">✕ Excluir</button>
      </div>
      <div class="af-grupo">
        <button type="button" data-acao="desfazer" title="Desfazer (Ctrl+Z)">↶ Desfazer</button>
        <select data-ref="exemplos" aria-label="Carregar exemplo">
          <option value="">Exemplos…</option>
          ${Object.entries(EXEMPLOS).map(([k, ex]) => `<option value="${k}">${esc(ex.titulo)}</option>`).join('')}
        </select>
        <button type="button" data-acao="novo">Novo</button>
        <button type="button" data-acao="salvar" title="Baixar o autômato em JSON">Salvar</button>
        <button type="button" data-acao="abrir" title="Abrir um autômato salvo (JSON)">Abrir</button>
        <button type="button" data-acao="converter" title="Construção de subconjuntos">AFND → AFD</button>
        <input type="file" accept=".json,application/json" hidden data-ref="arquivo">
      </div>
    </div>

    <div class="af-novo-simbolo" data-ref="caixaNovoSimbolo" hidden>
      <label>Símbolo(s) da nova transição
        <input data-ref="novoSimbolo" value="a" autocomplete="off" spellcheck="false">
      </label>
      <button type="button" class="af-btn-eps" data-eps="novoSimbolo" title="Inserir ε">ε</button>
      <span class="af-ajuda">Separe por vírgula (a, b). Arraste de um estado a outro, ou toque na origem e depois no destino.</span>
    </div>

    <div class="af-corpo">
      <div class="af-quadro">
        <svg class="af-svg" data-ref="svg" role="img" aria-label="Diagrama de estados"></svg>
        <div class="af-mensagem" data-ref="mensagem" role="status" aria-live="polite"></div>
        <div class="af-zoom" role="group" aria-label="Zoom">
          <button type="button" data-acao="zoomMais" title="Aproximar">+</button>
          <button type="button" data-acao="zoomMenos" title="Afastar">−</button>
          <button type="button" data-acao="ajustar" title="Ajustar o diagrama à tela">⤢</button>
        </div>
      </div>
      <aside class="af-lateral">
        <section class="af-cartao">
          <h3>Propriedades</h3>
          <div data-ref="propriedades"></div>
        </section>
        <section class="af-cartao">
          <h3>Análise</h3>
          <div data-ref="analise"></div>
        </section>
      </aside>
    </div>

    <div class="af-area-simulacao">
      <section class="af-cartao">
        <h3>Simular uma entrada</h3>
        <div class="af-linha-entrada">
          <input data-ref="entrada" placeholder="ex.: aab (vazio = ε)" autocomplete="off" spellcheck="false" aria-label="Cadeia de entrada">
          <button type="button" class="af-primario" data-acao="executar">Executar</button>
          <button type="button" data-acao="passo">Passo a passo</button>
        </div>
        <div data-ref="painelSimulacao" hidden>
          <div class="af-fita" data-ref="fita"></div>
          <div class="af-controles" data-ref="controles">
            <button type="button" data-acao="inicio" title="Voltar ao início">⏮</button>
            <button type="button" data-acao="voltar" title="Passo anterior">◀</button>
            <button type="button" data-acao="tocar" class="af-primario" title="Reproduzir / pausar">▶ Reproduzir</button>
            <button type="button" data-acao="avancar" title="Próximo passo">▶|</button>
            <button type="button" data-acao="fim" title="Ir para o fim">⏭</button>
            <select data-ref="velocidade" aria-label="Velocidade">
              <option value="1400">Lento</option>
              <option value="800" selected>Normal</option>
              <option value="350">Rápido</option>
            </select>
          </div>
          <div class="af-status" data-ref="status"></div>
        </div>
      </section>

      <section class="af-cartao">
        <h3>Múltiplas entradas</h3>
        <textarea data-ref="lote" rows="6" spellcheck="false" placeholder="Uma cadeia por linha (ε = cadeia vazia)"></textarea>
        <div class="af-linha-botoes">
          <button type="button" class="af-primario" data-acao="lote">Testar todas</button>
          <span class="af-ajuda">Toque num resultado para vê-lo passo a passo.</span>
        </div>
        <div data-ref="resultadoLote"></div>
      </section>
    </div>
  `;

  let contadorUid = 0;

  class App {
    constructor(raiz) {
      this.raiz = raiz;
      raiz.classList.add('af-sim');
      raiz.innerHTML = MODELO;

      this.ref = {};
      raiz.querySelectorAll('[data-ref]').forEach(n => { this.ref[n.dataset.ref] = n; });

      this.automato = new Automato();
      this.selecionado = null;
      this.pilhaDesfazer = [];
      this.simulacao = null;
      this.timer = null;
      this._timerMensagem = null;
      this.vista = { x: 0, y: 0, w: Desenho.LARGURA, h: Desenho.ALTURA }; // área visível (viewBox)

      this.ref.svg.dataset.afUid = String(++contadorUid);
      Desenho.prepararSvg(this.ref.svg);
      this.editor = new Editor(this.ref.svg, this);

      this._ligarEventos();
      this._carregarInicial();
      this.definirModo('mover');
      this._ajustarSeTelaPequena();
    }

    /* =========================================================
     *  Zoom e vista
     * ========================================================= */

    aplicarVista() {
      const v = this.vista;
      this.ref.svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.w} ${v.h}`);
    }

    zoom(fator) {
      const v = this.vista;
      const w = Math.min(1800, Math.max(240, v.w * fator));
      const h = w * (v.h / v.w);
      const cx = v.x + v.w / 2, cy = v.y + v.h / 2;
      this.vista = { x: cx - w / 2, y: cy - h / 2, w, h };
      this.aplicarVista();
    }

    /** Enquadra todos os estados, mantendo a proporção do quadro. */
    ajustar() {
      const estados = this.automato.estados;
      const svg = this.ref.svg;
      const proporcao = (svg.clientHeight || Desenho.ALTURA) / (svg.clientWidth || Desenho.LARGURA);
      if (estados.length === 0) {
        this.vista = { x: 0, y: 0, w: Desenho.LARGURA, h: Desenho.LARGURA * proporcao };
      } else {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const e of estados) {
          const r = Desenho.raio(e);
          x0 = Math.min(x0, e.x - r - 45); x1 = Math.max(x1, e.x + r + 20); // espaço para a seta inicial
          y0 = Math.min(y0, e.y - r - 65); y1 = Math.max(y1, e.y + r + 25); // espaço para laços
        }
        let w = Math.max(x1 - x0, 320), h = Math.max(y1 - y0, 200);
        if (h / w > proporcao) w = h / proporcao; else h = w * proporcao;
        const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
        this.vista = { x: cx - w / 2, y: cy - h / 2, w, h };
      }
      this.aplicarVista();
    }

    /** No celular o quadro é estreito: aproxima o diagrama automaticamente. */
    _ajustarSeTelaPequena() {
      if (this.ref.svg.clientWidth && this.ref.svg.clientWidth < 640) this.ajustar();
    }

    /* =========================================================
     *  Ciclo de alteração
     * ========================================================= */

    /** Guarda uma cópia do autômato para o botão Desfazer. */
    registrarDesfazer() {
      this.pilhaDesfazer.push(JSON.stringify(this.automato.paraJSON()));
      if (this.pilhaDesfazer.length > LIMITE_DESFAZER) this.pilhaDesfazer.shift();
    }

    /** Chamado depois de qualquer mudança no autômato. */
    alterou(selecao = null) {
      this.pararSimulacao();
      this.ref.resultadoLote.innerHTML = '';
      this.selecionado = selecao && this._existe(selecao) ? selecao : null;
      this._salvarLocal();
      this.atualizarTudo();
    }

    _existe(sel) {
      return sel.tipo === 'estado' ? !!this.automato.estado(sel.id) : !!this.automato.transicao(sel.id);
    }

    selecionar(sel) {
      this.selecionado = sel;
      this.redesenhar();
      this._painelPropriedades();
    }

    atualizarTudo() {
      this.redesenhar();
      this._painelPropriedades();
      this._painelAnalise();
      this.raiz.querySelector('[data-acao="desfazer"]').disabled = this.pilhaDesfazer.length === 0;
    }

    redesenhar() {
      const sim = this.simulacao;
      const passo = sim ? sim.passo : null;
      Desenho.desenhar(this.ref.svg, this.automato, {
        selecionado: this.selecionado,
        ativos: passo ? passo.ativos : null,
        usadas: passo ? passo.usadas : null,
        resultado: sim && sim.noFim ? sim.aceita : null,
        pendente: this.editor.pendente,
        temp: this.editor.temp
      });
    }

    definirModo(modo) {
      this.raiz.querySelectorAll('[data-modo]').forEach(b => {
        b.classList.toggle('af-modo-ativo', b.dataset.modo === modo);
        b.setAttribute('aria-pressed', b.dataset.modo === modo);
      });
      this.ref.caixaNovoSimbolo.hidden = modo !== 'transicao';
      this.ref.svg.dataset.modo = modo;
      this.editor.definirModo(modo);
    }

    simbolosNovaTransicao() { return lerSimbolos(this.ref.novoSimbolo.value); }

    mensagem(texto, tipo = 'info') {
      const m = this.ref.mensagem;
      m.textContent = texto;
      m.className = 'af-mensagem af-visivel af-' + tipo;
      clearTimeout(this._timerMensagem);
      this._timerMensagem = setTimeout(() => { m.className = 'af-mensagem'; }, tipo === 'erro' ? 6000 : 3500);
    }

    limparMensagem() {
      clearTimeout(this._timerMensagem);
      this.ref.mensagem.className = 'af-mensagem';
    }

    /* =========================================================
     *  Painéis
     * ========================================================= */

    _painelPropriedades() {
      const caixa = this.ref.propriedades;
      const sel = this.selecionado;

      if (!sel) {
        caixa.innerHTML = `
          <p class="af-ajuda">Selecione um estado ou uma transição no diagrama para editar.</p>
          <ul class="af-ajuda af-lista-ajuda">
            <li><b>Estado:</b> toque no fundo para criar.</li>
            <li><b>Transição:</b> arraste de um estado a outro.</li>
            <li><b>Mover:</b> arraste estados ou o fundo (move a vista); duplo clique no fundo cria um estado.</li>
            <li><b>Excluir:</b> toque no que quer remover (ou tecla Delete).</li>
          </ul>`;
        return;
      }

      if (sel.tipo === 'estado') {
        const e = this.automato.estado(sel.id);
        caixa.innerHTML = `
          <label class="af-campo">Nome
            <input data-campo="nome" value="${esc(e.nome)}" autocomplete="off" spellcheck="false">
          </label>
          <label class="af-check"><input type="checkbox" data-campo="inicial" ${e.inicial ? 'checked' : ''}> Estado inicial</label>
          <label class="af-check"><input type="checkbox" data-campo="final" ${e.final ? 'checked' : ''}> Estado final (aceitação)</label>
          <button type="button" class="af-perigo" data-campo="remover">Remover estado</button>`;

        const nome = caixa.querySelector('[data-campo="nome"]');
        nome.addEventListener('change', () => {
          try {
            this.registrarDesfazer();
            this.automato.renomearEstado(e.id, nome.value);
            this.alterou(sel);
          } catch (erro) {
            this.pilhaDesfazer.pop();
            this.mensagem(erro.message, 'erro');
            nome.value = e.nome;
          }
        });
        nome.addEventListener('keydown', ev => { if (ev.key === 'Enter') nome.blur(); });
        caixa.querySelector('[data-campo="inicial"]').addEventListener('change', ev => {
          this.registrarDesfazer();
          this.automato.definirInicial(e.id, ev.target.checked);
          this.alterou(sel);
        });
        caixa.querySelector('[data-campo="final"]').addEventListener('change', ev => {
          this.registrarDesfazer();
          this.automato.definirFinal(e.id, ev.target.checked);
          this.alterou(sel);
        });
        caixa.querySelector('[data-campo="remover"]').addEventListener('click', () => this._removerSelecionado());
        return;
      }

      const t = this.automato.transicao(sel.id);
      caixa.innerHTML = `
        <p class="af-aresta">${esc(this.automato.nomeDe(t.origem))} → ${esc(this.automato.nomeDe(t.destino))}</p>
        <label class="af-campo">Símbolos
          <span class="af-com-botao">
            <input data-campo="simbolos" value="${esc(t.simbolos.join(', '))}" autocomplete="off" spellcheck="false">
            <button type="button" class="af-btn-eps" data-campo="eps" title="Inserir ε">ε</button>
          </span>
        </label>
        <p class="af-ajuda">Separe por vírgula. Use ε (ou deixe vazio) para transição vazia.</p>
        <button type="button" class="af-perigo" data-campo="remover">Remover transição</button>`;

      const campo = caixa.querySelector('[data-campo="simbolos"]');
      const aplicar = () => {
        try {
          const simbolos = lerSimbolos(campo.value);
          this.registrarDesfazer();
          this.automato.definirSimbolos(t.id, simbolos);
          this.alterou(sel);
        } catch (erro) {
          this.mensagem(erro.message, 'erro');
          campo.value = t.simbolos.join(', ');
        }
      };
      campo.addEventListener('change', aplicar);
      campo.addEventListener('keydown', ev => { if (ev.key === 'Enter') campo.blur(); });
      caixa.querySelector('[data-campo="eps"]').addEventListener('click', () => {
        campo.value = campo.value.trim() ? campo.value.trim() + ', ' + EPS : EPS;
        aplicar();
      });
      caixa.querySelector('[data-campo="remover"]').addEventListener('click', () => this._removerSelecionado());
    }

    _painelAnalise() {
      const a = this.automato;
      const sigma = a.alfabeto();
      const motivos = a.motivosNaoDeterminismo();
      const afd = motivos.length === 0;

      this.ref.tipo.textContent = afd ? 'AFD' : (a.temEpsilon() ? 'AFND-ε' : 'AFND');
      this.ref.tipo.classList.toggle('af-tipo-afnd', !afd);
      this.ref.alfabeto.textContent = `Σ = {${sigma.join(', ')}}`;

      const ini = a.estadoInicial();
      const finais = a.estados.filter(e => e.final).map(e => e.nome);
      const avisos = a.avisos();

      this.ref.analise.innerHTML = `
        <dl class="af-dados">
          <dt>Tipo</dt><dd>${afd ? 'Determinístico (AFD)' : 'Não determinístico (' + esc(this.ref.tipo.textContent) + ')'}</dd>
          <dt>Q</dt><dd>{${esc(a.estados.map(e => e.nome).join(', '))}}</dd>
          <dt>Σ</dt><dd>{${esc(sigma.join(', '))}}</dd>
          <dt>q₀</dt><dd>${ini ? esc(ini.nome) : '—'}</dd>
          <dt>F</dt><dd>{${esc(finais.join(', '))}}</dd>
        </dl>
        ${!afd ? `<p class="af-subtitulo">Por que é AFND:</p><ul class="af-lista">${motivos.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}
        ${avisos.length ? `<p class="af-subtitulo">Avisos:</p><ul class="af-lista af-avisos">${avisos.map(m => `<li>${esc(m)}</li>`).join('')}</ul>` : ''}
      `;
    }

    /* =========================================================
     *  Simulação
     * ========================================================= */

    _iniciarSimulacao(entrada, irParaFim) {
      this.pararReproducao();
      try {
        this.simulacao = new Simulacao(this.automato, entrada);
      } catch (erro) {
        this.simulacao = null;
        this.mensagem(erro.message, 'erro');
        return;
      }
      if (irParaFim) this.simulacao.irParaFim();
      this.ref.painelSimulacao.hidden = false;
      this._painelSimulacao();
      this.redesenhar();
    }

    pararReproducao() {
      clearInterval(this.timer);
      this.timer = null;
      const b = this.raiz.querySelector('[data-acao="tocar"]');
      if (b) b.textContent = '▶ Reproduzir';
    }

    /** Descarta a simulação atual (ex.: o autômato foi editado). */
    pararSimulacao() {
      this.pararReproducao();
      if (this.simulacao) {
        this.simulacao = null;
        this.ref.painelSimulacao.hidden = true;
      }
    }

    _tocar() {
      const sim = this.simulacao;
      if (!sim) return;
      if (this.timer) { this.pararReproducao(); return; }
      if (sim.noFim) sim.reiniciar();
      this.raiz.querySelector('[data-acao="tocar"]').textContent = '⏸ Pausar';
      const passo = () => {
        if (!sim.avancar()) { this.pararReproducao(); }
        this._painelSimulacao();
        this.redesenhar();
        if (sim.noFim) this.pararReproducao();
      };
      this._painelSimulacao();
      this.redesenhar();
      this.timer = setInterval(passo, Number(this.ref.velocidade.value));
    }

    _painelSimulacao() {
      const sim = this.simulacao;
      if (!sim) return;
      const a = this.automato;
      const passo = sim.passo;

      // Fita
      if (sim.entrada.length === 0) {
        this.ref.fita.innerHTML = `<span class="af-celula af-atual">ε</span>`;
      } else {
        this.ref.fita.innerHTML = sim.entrada.map((c, i) => {
          let cls = 'af-celula';
          if (i < passo.pos) cls += ' af-lida';
          if (i === passo.pos && !(sim.noFim && sim.travou)) cls += ' af-atual';
          if (sim.noFim && sim.travou && i === passo.pos - 1) cls += ' af-erro';
          return `<span class="${cls}">${esc(c)}</span>`;
        }).join('');
      }

      // Botões
      const ctrl = this.ref.controles;
      ctrl.querySelector('[data-acao="inicio"]').disabled = sim.noInicio;
      ctrl.querySelector('[data-acao="voltar"]').disabled = sim.noInicio;
      ctrl.querySelector('[data-acao="avancar"]').disabled = sim.noFim;
      ctrl.querySelector('[data-acao="fim"]').disabled = sim.noFim;

      // Texto
      const total = sim.entrada.length;
      const leitura = passo.simbolo === null
        ? 'Início — fecho-ε do estado inicial'
        : `Leu "${esc(passo.simbolo)}" (posição ${passo.pos})`;
      let html = `
        <div><b>Passo ${passo.pos} de ${total}</b> · ${leitura}</div>
        <div>Estados ativos: <b>${esc(a.nomeConjunto(passo.ativos))}</b></div>
        <div class="af-caminho">Caminho: ${esc(sim.caminho(sim.indice))}</div>`;
      if (sim.noFim) {
        html += `<div class="af-resultado ${sim.aceita ? 'af-ok' : 'af-falha'}">
          ${sim.aceita ? '✓ ACEITA' : '✗ REJEITADA'}<span>${esc(sim.motivo())}</span></div>`;
      }
      this.ref.status.innerHTML = html;
    }

    _testarLote() {
      const texto = this.ref.lote.value;
      if (!texto.trim()) { this.mensagem('Digite pelo menos uma cadeia (uma por linha).', 'erro'); return; }
      let resultados;
      try {
        resultados = testarVarias(this.automato, texto);
      } catch (erro) {
        this.mensagem(erro.message, 'erro');
        return;
      }
      const aceitas = resultados.filter(r => r.aceita).length;
      this.ref.resultadoLote.innerHTML = `
        <p class="af-resumo">${aceitas} aceita(s) · ${resultados.length - aceitas} rejeitada(s)</p>
        <table class="af-tabela">
          <thead><tr><th>#</th><th>Entrada</th><th>Resultado</th><th>Detalhe</th></tr></thead>
          <tbody>
            ${resultados.map((r, i) => `
              <tr data-entrada="${esc(r.entrada)}" tabindex="0">
                <td>${i + 1}</td>
                <td class="af-mono">${r.entrada === '' ? 'ε' : esc(r.entrada)}</td>
                <td><span class="af-selo ${r.aceita ? 'af-ok' : 'af-falha'}">${r.aceita ? '✓ Aceita' : '✗ Rejeitada'}</span></td>
                <td class="af-detalhe">${esc(r.motivo)}</td>
              </tr>`).join('')}
          </tbody>
        </table>`;
    }

    /* =========================================================
     *  Ações da barra
     * ========================================================= */

    _removerSelecionado() {
      const sel = this.selecionado;
      if (!sel) return;
      this.registrarDesfazer();
      if (sel.tipo === 'estado') this.automato.removerEstado(sel.id);
      else this.automato.removerTransicao(sel.id);
      this.alterou(null);
    }

    desfazer() {
      const json = this.pilhaDesfazer.pop();
      if (!json) return;
      this.automato = Automato.deJSON(JSON.parse(json));
      this.alterou(this.selecionado);
    }

    carregarExemplo(chave) {
      const ex = EXEMPLOS[chave];
      if (!ex) return;
      this.registrarDesfazer();
      this.automato = automatoDeExemplo(ex);
      this.ref.lote.value = ex.testes;
      this.alterou(null);
      this._ajustarSeTelaPequena();
      this.mensagem(`Exemplo carregado: ${ex.titulo}`);
    }

    _salvarArquivo() {
      const blob = new Blob([JSON.stringify(this.automato.paraJSON(), null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'automato.json';
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    _abrirArquivo(arquivo) {
      const leitor = new FileReader();
      leitor.onload = () => {
        try {
          const novo = Automato.deJSON(JSON.parse(leitor.result));
          this.registrarDesfazer();
          this.automato = novo;
          this.alterou(null);
          this._ajustarSeTelaPequena();
          this.mensagem(`Autômato "${arquivo.name}" carregado.`);
        } catch (erro) {
          this.mensagem(erro instanceof SyntaxError ? 'O arquivo não é um JSON válido.' : erro.message, 'erro');
        }
      };
      leitor.readAsText(arquivo);
    }

    _converter() {
      if (this.automato.estados.length === 0) { this.mensagem('Crie um autômato antes de converter.', 'erro'); return; }
      try {
        const eraAFD = this.automato.ehDeterministico();
        const novo = this.automato.converterParaAFD();
        this.registrarDesfazer();
        this.automato = novo;
        this.alterou(null);
        this._ajustarSeTelaPequena();
        this.mensagem(
          (eraAFD ? 'O autômato já era um AFD; ' : 'Convertido por construção de subconjuntos: ') +
          `${novo.estados.length} estado(s). Use "Desfazer" para voltar ao original.`
        );
      } catch (erro) {
        this.mensagem(erro.message, 'erro');
      }
    }

    /* =========================================================
     *  Persistência local (o autômato continua lá ao recarregar)
     * ========================================================= */

    _salvarLocal() {
      try { localStorage.setItem(CHAVE_STORAGE, JSON.stringify(this.automato.paraJSON())); } catch (_) { /* sem storage */ }
    }

    _carregarInicial() {
      try {
        const salvo = localStorage.getItem(CHAVE_STORAGE);
        if (salvo) {
          this.automato = Automato.deJSON(JSON.parse(salvo));
          this.atualizarTudo();
          return;
        }
      } catch (_) { /* ignora dado corrompido ou storage indisponível */ }
      this.automato = automatoDeExemplo(EXEMPLOS['termina-ab']);
      this.ref.lote.value = EXEMPLOS['termina-ab'].testes;
      this.atualizarTudo();
    }

    /* =========================================================
     *  Eventos
     * ========================================================= */

    _ligarEventos() {
      const r = this.raiz;

      r.querySelectorAll('[data-modo]').forEach(b =>
        b.addEventListener('click', () => this.definirModo(b.dataset.modo)));

      const acoes = {
        desfazer: () => this.desfazer(),
        novo: () => {
          this.registrarDesfazer();
          this.automato = new Automato();
          this.alterou(null);
          this.ajustar();
          this.definirModo('estado');
        },
        salvar: () => this._salvarArquivo(),
        abrir: () => this.ref.arquivo.click(),
        converter: () => this._converter(),
        executar: () => this._iniciarSimulacao(this.ref.entrada.value.trim(), true),
        passo: () => this._iniciarSimulacao(this.ref.entrada.value.trim(), false),
        inicio: () => { this.pararReproducao(); this.simulacao.reiniciar(); this._painelSimulacao(); this.redesenhar(); },
        voltar: () => { this.pararReproducao(); this.simulacao.voltar(); this._painelSimulacao(); this.redesenhar(); },
        avancar: () => { this.pararReproducao(); this.simulacao.avancar(); this._painelSimulacao(); this.redesenhar(); },
        fim: () => { this.pararReproducao(); this.simulacao.irParaFim(); this._painelSimulacao(); this.redesenhar(); },
        tocar: () => this._tocar(),
        zoomMais: () => this.zoom(1 / 1.25),
        zoomMenos: () => this.zoom(1.25),
        ajustar: () => this.ajustar(),
        lote: () => this._testarLote()
      };
      r.querySelectorAll('[data-acao]').forEach(b => {
        const f = acoes[b.dataset.acao];
        if (f) b.addEventListener('click', f);
      });

      this.ref.entrada.addEventListener('keydown', ev => {
        if (ev.key === 'Enter') this._iniciarSimulacao(this.ref.entrada.value.trim(), true);
      });

      this.ref.exemplos.addEventListener('change', ev => {
        this.carregarExemplo(ev.target.value);
        ev.target.value = '';
      });

      this.ref.arquivo.addEventListener('change', ev => {
        const f = ev.target.files[0];
        if (f) this._abrirArquivo(f);
        ev.target.value = '';
      });

      this.ref.velocidade.addEventListener('change', () => {
        if (this.timer) { this.pararReproducao(); this._tocar(); }
      });

      // Botão ε da caixa "nova transição".
      r.querySelectorAll('[data-eps]').forEach(b => b.addEventListener('click', () => {
        const campo = this.ref[b.dataset.eps];
        campo.value = campo.value.trim() ? campo.value.trim() + ', ' + EPS : EPS;
        campo.focus();
      }));

      // Clicar numa linha do resultado em lote abre a simulação passo a passo.
      this.ref.resultadoLote.addEventListener('click', ev => {
        const tr = ev.target.closest('tr[data-entrada]');
        if (!tr) return;
        this.ref.entrada.value = tr.dataset.entrada;
        this._iniciarSimulacao(tr.dataset.entrada, false);
        this.ref.painelSimulacao.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      });

      // Teclado: Delete remove a seleção, Ctrl+Z desfaz, Esc cancela.
      document.addEventListener('keydown', ev => {
        if (!this.raiz.isConnected || this.raiz.offsetParent === null) return;
        const tag = (ev.target.tagName || '').toLowerCase();
        if (['input', 'textarea', 'select'].includes(tag) || ev.target.isContentEditable) return;
        if ((ev.key === 'Delete' || ev.key === 'Backspace') && this.selecionado) {
          ev.preventDefault();
          this._removerSelecionado();
        } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
          ev.preventDefault();
          this.desfazer();
        } else if (ev.key === 'Escape') {
          this.editor.pendente = null;
          this.selecionar(null);
        }
      });
    }
  }

  function montar(elemento) {
    if (!elemento) throw new Error('SimuladorAF.montar: elemento não encontrado.');
    if (elemento._simuladorAF) return elemento._simuladorAF;
    const app = new App(elemento);
    elemento._simuladorAF = app;
    return app;
  }

  function montarAutomaticamente() {
    document.querySelectorAll('[data-simulador-af]').forEach(montar);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', montarAutomaticamente);
  else montarAutomaticamente();

  Object.assign(global.SimuladorAF, { montar, EXEMPLOS });
})(window);
