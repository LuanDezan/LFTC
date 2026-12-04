/*
 * desenho.js — Desenha o diagrama de estados em SVG.
 *
 * Não guarda estado próprio: recebe o autômato e o que deve ser
 * destacado (seleção, estados ativos da simulação, etc.) e redesenha.
 */
(function (global) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';
  const LARGURA = 900;
  const ALTURA = 520;

  function el(tag, attrs, pai) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v);
    if (pai) pai.appendChild(n);
    return n;
  }

  /** Raio do círculo cresce com o nome (ex.: {q0,q1,q2} após conversão). */
  function raio(estado) {
    return Math.max(24, 9 + [...estado.nome].length * 4.2);
  }

  /** Cria as pontas de seta (uma por cor) dentro do <svg>. */
  function prepararSvg(svg) {
    svg.setAttribute('viewBox', `0 0 ${LARGURA} ${ALTURA}`);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    const defs = el('defs', {}, svg);
    for (const tipo of ['normal', 'usada', 'temp']) {
      const m = el('marker', {
        id: `af-seta-${tipo}-${svg.dataset.afUid}`,
        viewBox: '0 0 10 10', refX: '10', refY: '5',
        markerWidth: '11', markerHeight: '11',
        markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse'
      }, defs);
      el('path', { d: 'M0,0 L10,5 L0,10 z', class: `af-ponta af-ponta-${tipo}` }, m);
    }
    el('g', { class: 'af-camada' }, svg);
  }

  /**
   * Geometria de uma aresta.
   * - laço (origem = destino): curva acima do estado
   * - par com aresta de volta: curva para um lado (a volta curva para o outro)
   * - caso comum: linha reta
   */
  function geometria(automato, t) {
    const A = automato.estado(t.origem);
    const B = automato.estado(t.destino);
    const rA = raio(A), rB = raio(B);

    if (A.id === B.id) {
      const a1 = -115 * Math.PI / 180, a2 = -65 * Math.PI / 180;
      const x1 = A.x + rA * Math.cos(a1), y1 = A.y + rA * Math.sin(a1);
      const x2 = A.x + rA * Math.cos(a2), y2 = A.y + rA * Math.sin(a2);
      const alto = A.y - rA - 52;
      return {
        d: `M${x1},${y1} C${A.x - rA - 6},${alto} ${A.x + rA + 6},${alto} ${x2},${y2}`,
        rx: A.x, ry: alto + 6
      };
    }

    const dx = B.x - A.x, dy = B.y - A.y;
    const dist = Math.hypot(dx, dy) || 1;
    const ux = dx / dist, uy = dy / dist;
    const nx = uy, ny = -ux; // normal (aponta "para cima" em arestas da esquerda para a direita)
    const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
    const temVolta = automato.transicoes.some(o => o.origem === t.destino && o.destino === t.origem);

    if (temVolta) {
      const k = 30;
      const cx = mx + nx * 2 * k, cy = my + ny * 2 * k; // controle da curva quadrática
      const da = Math.hypot(cx - A.x, cy - A.y), db = Math.hypot(cx - B.x, cy - B.y);
      const x1 = A.x + (cx - A.x) / da * rA, y1 = A.y + (cy - A.y) / da * rA;
      const x2 = B.x + (cx - B.x) / db * rB, y2 = B.y + (cy - B.y) / db * rB;
      return { d: `M${x1},${y1} Q${cx},${cy} ${x2},${y2}`, rx: mx + nx * (k + 13), ry: my + ny * (k + 13) };
    }

    const x1 = A.x + ux * rA, y1 = A.y + uy * rA;
    const x2 = B.x - ux * rB, y2 = B.y - uy * rB;
    return { d: `M${x1},${y1} L${x2},${y2}`, rx: mx + nx * 14, ry: my + ny * 14 };
  }

  /**
   * Redesenha tudo.
   * destaque = { selecionado: {tipo,id}|null, ativos: Set, usadas: Set,
   *              resultado: true|false|null, pendente: id|null, temp: {x1,y1,x2,y2}|null }
   */
  function desenhar(svg, automato, destaque = {}) {
    const uid = svg.dataset.afUid;
    const camada = svg.querySelector('.af-camada');
    camada.textContent = '';
    const sel = destaque.selecionado || null;
    const ativos = destaque.ativos || new Set();
    const usadas = destaque.usadas || new Set();

    if (automato.estados.length === 0) {
      el('text', { x: LARGURA / 2, y: ALTURA / 2, class: 'af-vazio' }, camada)
        .textContent = 'Escolha o modo "Estado" e toque aqui para criar estados';
    }

    // Arestas primeiro (ficam por baixo dos estados).
    for (const t of automato.transicoes) {
      const g = geometria(automato, t);
      const usada = usadas.has(t.id);
      const selecionada = sel && sel.tipo === 'transicao' && sel.id === t.id;
      const grupo = el('g', {
        class: 'af-transicao' + (usada ? ' af-usada' : '') + (selecionada ? ' af-selecionado' : ''),
        'data-tipo': 'transicao', 'data-id': t.id
      }, camada);
      el('path', {
        d: g.d, class: 'af-linha',
        'marker-end': `url(#af-seta-${usada ? 'usada' : 'normal'}-${uid})`
      }, grupo);
      el('path', { d: g.d, class: 'af-alvo-clique' }, grupo); // área de toque mais larga
      el('text', { x: g.rx, y: g.ry, class: 'af-rotulo' }, grupo).textContent = t.simbolos.join(', ');
    }

    // Estados.
    for (const e of automato.estados) {
      const r = raio(e);
      const ativo = ativos.has(e.id);
      let classe = 'af-estado';
      if (ativo) classe += ' af-ativo';
      if (ativo && destaque.resultado === true) classe += ' af-aceito';
      if (ativo && destaque.resultado === false) classe += ' af-rejeitado';
      if (sel && sel.tipo === 'estado' && sel.id === e.id) classe += ' af-selecionado';
      if (destaque.pendente === e.id) classe += ' af-pendente';

      const grupo = el('g', { class: classe, 'data-tipo': 'estado', 'data-id': e.id }, camada);
      if (e.inicial) {
        el('line', {
          x1: e.x - r - 34, y1: e.y, x2: e.x - r, y2: e.y,
          class: 'af-seta-inicial', 'marker-end': `url(#af-seta-normal-${uid})`
        }, grupo);
      }
      el('circle', { cx: e.x, cy: e.y, r, class: 'af-circulo' }, grupo);
      if (e.final) el('circle', { cx: e.x, cy: e.y, r: r - 5, class: 'af-circulo-final' }, grupo);
      el('text', { x: e.x, y: e.y, class: 'af-nome' }, grupo).textContent = e.nome;
    }

    // Linha provisória enquanto o usuário arrasta para criar uma transição.
    if (destaque.temp) {
      const { x1, y1, x2, y2 } = destaque.temp;
      el('line', { x1, y1, x2, y2, class: 'af-temp', 'marker-end': `url(#af-seta-temp-${uid})` }, camada);
    }
  }

  Object.assign(global.SimuladorAF, {
    Desenho: { prepararSvg, desenhar, raio, LARGURA, ALTURA }
  });
})(typeof window !== 'undefined' ? window : globalThis);
