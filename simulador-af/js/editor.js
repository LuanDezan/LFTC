/*
 * editor.js — Interação com o diagrama (mouse e toque).
 *
 * Modos:
 *   mover     -> seleciona e arrasta estados; seleciona transições;
 *                arrastar o fundo move a vista; duplo clique no fundo cria um estado
 *   estado    -> toque no fundo cria um estado
 *   transicao -> arraste de um estado até outro (ou toque no estado de
 *                origem e depois no de destino; dois toques no mesmo
 *                estado criam um laço)
 *   excluir   -> toque num estado ou transição para removê-lo
 */
(function (global) {
  'use strict';
  const { Desenho } = global.SimuladorAF;
  const MARGEM = 30;

  class Editor {
    constructor(svg, app) {
      this.svg = svg;
      this.app = app;
      this.modo = 'mover';
      this.arrasto = null;  // { id, ox, oy, inicio, moveu }
      this.ligacao = null;  // { origem, inicio, moveu }
      this.pendente = null; // origem escolhida com um toque (modo transição)
      this.temp = null;     // linha provisória
      this.pan = null;      // arrastando o fundo para mover a vista

      svg.addEventListener('pointerdown', ev => this._baixo(ev));
      svg.addEventListener('pointermove', ev => this._movendo(ev));
      svg.addEventListener('pointerup', ev => this._cima(ev));
      svg.addEventListener('pointercancel', () => this._cancelar());
      svg.addEventListener('dblclick', ev => this._duploClique(ev));
    }

    get automato() { return this.app.automato; }

    definirModo(modo) {
      this.modo = modo;
      this._cancelar();
      this.app.redesenhar();
    }

    /* ---------- utilitários ---------- */

    /** Coordenadas do ponteiro no sistema do viewBox do SVG. */
    _ponto(ev) {
      const pt = this.svg.createSVGPoint();
      pt.x = ev.clientX; pt.y = ev.clientY;
      const p = pt.matrixTransform(this.svg.getScreenCTM().inverse());
      return { x: p.x, y: p.y };
    }

    /** Descobre se o elemento clicado é um estado ou uma transição. */
    _alvo(no) {
      const g = no && no.closest ? no.closest('[data-tipo]') : null;
      if (!g || !this.svg.contains(g)) return null;
      return { tipo: g.dataset.tipo, id: g.dataset.id };
    }

    _limitar(v, max) { return Math.min(max - MARGEM, Math.max(MARGEM, v)); }

    _cancelar() {
      this.arrasto = null;
      this.ligacao = null;
      this.pendente = null;
      this.temp = null;
      this.pan = null;
    }

    _criarEstado(p) {
      this.app.registrarDesfazer();
      const e = this.automato.adicionarEstado(
        this._limitar(p.x, Desenho.LARGURA), this._limitar(p.y, Desenho.ALTURA)
      );
      this.app.alterou({ tipo: 'estado', id: e.id });
    }

    _criarTransicao(origem, destino) {
      let simbolos;
      try {
        simbolos = this.app.simbolosNovaTransicao();
      } catch (erro) {
        this.app.mensagem(erro.message, 'erro');
        return;
      }
      this.app.limparMensagem();
      this.app.registrarDesfazer();
      const t = this.automato.adicionarTransicao(origem, destino, simbolos);
      this.app.alterou({ tipo: 'transicao', id: t.id });
    }

    _remover(alvo) {
      this.app.registrarDesfazer();
      if (alvo.tipo === 'estado') this.automato.removerEstado(alvo.id);
      else this.automato.removerTransicao(alvo.id);
      this.app.alterou(null);
    }

    /* ---------- eventos ---------- */

    _baixo(ev) {
      if (ev.button !== undefined && ev.button !== 0) return;
      const alvo = this._alvo(ev.target);
      const p = this._ponto(ev);

      if (this.modo === 'excluir') {
        if (alvo) this._remover(alvo);
        return;
      }

      if (this.modo === 'transicao') {
        if (alvo && alvo.tipo === 'estado') {
          this.ligacao = { origem: alvo.id, inicio: p, moveu: false };
          this.svg.setPointerCapture(ev.pointerId);
        } else if (alvo) {
          this.pendente = null;
          this.app.selecionar(alvo);
        } else {
          this.pendente = null;
          this.app.selecionar(null);
        }
        return;
      }

      // modos "mover" e "estado"
      if (alvo && alvo.tipo === 'estado') {
        const e = this.automato.estado(alvo.id);
        this.arrasto = { id: e.id, ox: p.x - e.x, oy: p.y - e.y, inicio: p, moveu: false };
        this.svg.setPointerCapture(ev.pointerId);
        this.app.selecionar(alvo);
      } else if (alvo) {
        this.app.selecionar(alvo);
      } else if (this.modo === 'estado') {
        this._criarEstado(p);
      } else {
        // Fundo no modo mover: arrastar desloca a vista.
        this.pan = { cx: ev.clientX, cy: ev.clientY, vista: { ...this.app.vista }, escala: this.svg.getScreenCTM().a, moveu: false };
        this.svg.setPointerCapture(ev.pointerId);
        this.app.selecionar(null);
      }
    }

    _movendo(ev) {
      if (this.pan) {
        const dx = ev.clientX - this.pan.cx, dy = ev.clientY - this.pan.cy;
        if (!this.pan.moveu && Math.hypot(dx, dy) < 4) return;
        this.pan.moveu = true;
        const v = this.pan.vista;
        this.app.vista = { ...v, x: v.x - dx / this.pan.escala, y: v.y - dy / this.pan.escala };
        this.app.aplicarVista();
        return;
      }
      if (!this.arrasto && !this.ligacao) return;
      const p = this._ponto(ev);

      if (this.arrasto) {
        const a = this.arrasto;
        if (!a.moveu && Math.hypot(p.x - a.inicio.x, p.y - a.inicio.y) < 4) return;
        if (!a.moveu) { this.app.registrarDesfazer(); a.moveu = true; }
        this.automato.moverEstado(
          a.id,
          this._limitar(p.x - a.ox, Desenho.LARGURA),
          this._limitar(p.y - a.oy, Desenho.ALTURA)
        );
        this.app.redesenhar();
        return;
      }

      const l = this.ligacao;
      if (!l.moveu && Math.hypot(p.x - l.inicio.x, p.y - l.inicio.y) < 8) return;
      l.moveu = true;
      const o = this.automato.estado(l.origem);
      this.temp = { x1: o.x, y1: o.y, x2: p.x, y2: p.y };
      this.app.redesenhar();
    }

    _cima(ev) {
      if (this.pan) { this.pan = null; return; }
      if (this.arrasto) {
        const moveu = this.arrasto.moveu;
        this.arrasto = null;
        if (moveu) this.app.alterou(this.app.selecionado);
        return;
      }
      if (!this.ligacao) return;

      const l = this.ligacao;
      this.ligacao = null;
      this.temp = null;

      if (l.moveu) {
        // Arrastou: cria a transição se soltou sobre um estado.
        const alvo = this._alvo(document.elementFromPoint(ev.clientX, ev.clientY));
        if (alvo && alvo.tipo === 'estado') {
          this.pendente = null;
          this._criarTransicao(l.origem, alvo.id);
        } else {
          this.app.redesenhar();
        }
        return;
      }

      // Toque sem arrastar: 1º toque escolhe a origem, 2º toque o destino.
      if (this.pendente) {
        const origem = this.pendente;
        this.pendente = null;
        this._criarTransicao(origem, l.origem);
      } else {
        this.pendente = l.origem;
        this.app.mensagem('Agora toque no estado de destino (ou no mesmo estado para um laço).');
        this.app.redesenhar();
      }
    }

    _duploClique(ev) {
      // O diagrama pode ter sido redesenhado entre os cliques, então
      // conferimos o que está de fato sob o ponteiro.
      if (this.modo !== 'mover' || this._alvo(document.elementFromPoint(ev.clientX, ev.clientY))) return;
      this._criarEstado(this._ponto(ev));
    }
  }

  Object.assign(global.SimuladorAF, { Editor });
})(typeof window !== 'undefined' ? window : globalThis);
