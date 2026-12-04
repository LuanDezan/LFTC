/*
 * automato.js — Modelo de Autômato Finito (AFD e AFND, com transições ε).
 *
 * Um autômato M = (Q, Σ, δ, q0, F):
 *   - estados    -> Q (cada estado guarda também sua posição no diagrama)
 *   - transicoes -> δ (uma aresta por par origem→destino, com 1+ símbolos)
 *   - alfabeto() -> Σ (deduzido dos símbolos usados, sem ε)
 *   - estado com inicial=true -> q0
 *   - estados com final=true  -> F
 */
(function (global) {
  'use strict';

  const EPS = 'ε';
  const APELIDOS_EPS = ['ε', 'eps', 'λ', '&'];

  const ordemNatural = (a, b) => a.localeCompare(b, 'pt-BR', { numeric: true });

  /**
   * Converte o texto digitado ("a, b, ε") numa lista de símbolos.
   * Texto vazio vira ε. Cada símbolo deve ter um único caractere.
   */
  function lerSimbolos(texto) {
    const bruto = String(texto ?? '').trim();
    if (bruto === '') return [EPS];
    const saida = [];
    for (const parte of bruto.split(',')) {
      const p = parte.trim();
      if (p === '') continue;
      const simbolo = APELIDOS_EPS.includes(p.toLowerCase()) ? EPS : p;
      if (simbolo !== EPS && [...simbolo].length !== 1) {
        throw new Error(`Símbolo inválido "${p}": use um caractere por símbolo e separe com vírgula (ex.: a, b).`);
      }
      if (!saida.includes(simbolo)) saida.push(simbolo);
    }
    if (saida.length === 0) return [EPS];
    return saida;
  }

  class Automato {
    constructor() {
      this.estados = [];      // { id, nome, x, y, inicial, final }
      this.transicoes = [];   // { id, origem, destino, simbolos: [] }
      this._proxEstado = 0;
      this._proxTransicao = 0;
    }

    /* ---------- Consultas básicas ---------- */

    estado(id) { return this.estados.find(e => e.id === id) || null; }
    transicao(id) { return this.transicoes.find(t => t.id === id) || null; }
    estadoInicial() { return this.estados.find(e => e.inicial) || null; }
    nomeDe(id) { const e = this.estado(id); return e ? e.nome : '?'; }

    /** Σ: símbolos usados nas transições, sem ε, em ordem. */
    alfabeto() {
      const s = new Set();
      for (const t of this.transicoes) for (const a of t.simbolos) if (a !== EPS) s.add(a);
      return [...s].sort(ordemNatural);
    }

    temEpsilon() { return this.transicoes.some(t => t.simbolos.includes(EPS)); }

    /** Destinos de δ(estado, símbolo). */
    destinos(estadoId, simbolo) {
      return this.transicoes
        .filter(t => t.origem === estadoId && t.simbolos.includes(simbolo))
        .map(t => t.destino);
    }

    /**
     * Motivos que tornam o autômato não determinístico.
     * Lista vazia => é um AFD.
     */
    motivosNaoDeterminismo() {
      const motivos = [];
      for (const t of this.transicoes) {
        if (t.simbolos.includes(EPS)) {
          motivos.push(`Transição ε de ${this.nomeDe(t.origem)} para ${this.nomeDe(t.destino)}`);
        }
      }
      for (const e of this.estados) {
        for (const a of this.alfabeto()) {
          const d = this.destinos(e.id, a);
          if (d.length > 1) {
            motivos.push(`${e.nome} tem ${d.length} transições com "${a}" (${d.map(id => this.nomeDe(id)).join(', ')})`);
          }
        }
      }
      return motivos;
    }

    ehDeterministico() { return this.motivosNaoDeterminismo().length === 0; }

    /** Transições ausentes (só faz sentido em AFD: AFD parcial). */
    transicoesAusentes() {
      const ausentes = [];
      const sigma = this.alfabeto();
      for (const e of this.estados) {
        for (const a of sigma) {
          if (this.destinos(e.id, a).length === 0) ausentes.push(`δ(${e.nome}, ${a})`);
        }
      }
      return ausentes;
    }

    /* ---------- Operações da simulação ---------- */

    /** Fecho-ε: todos os estados alcançáveis só com transições ε. */
    fechoEpsilon(conjunto) {
      const fecho = new Set(conjunto);
      const pilha = [...conjunto];
      while (pilha.length) {
        const q = pilha.pop();
        for (const d of this.destinos(q, EPS)) {
          if (!fecho.has(d)) { fecho.add(d); pilha.push(d); }
        }
      }
      return fecho;
    }

    /** mover(S, a): estados alcançáveis a partir de S lendo o símbolo a. */
    mover(conjunto, simbolo) {
      const resultado = new Set();
      if (simbolo === EPS) return resultado;
      for (const q of conjunto) for (const d of this.destinos(q, simbolo)) resultado.add(d);
      return resultado;
    }

    /** Nome legível de um conjunto de estados, ex.: {q0, q2} */
    nomeConjunto(conjunto) {
      if (conjunto.size === 0) return '∅';
      return '{' + [...conjunto].map(id => this.nomeDe(id)).sort(ordemNatural).join(', ') + '}';
    }

    /* ---------- Edição ---------- */

    adicionarEstado(x, y, nome) {
      let nomeFinal = nome;
      if (!nomeFinal) {
        let i = 0;
        while (this.estados.some(e => e.nome === 'q' + i)) i++;
        nomeFinal = 'q' + i;
      }
      const estado = {
        id: 's' + (this._proxEstado++),
        nome: nomeFinal,
        x: Math.round(x),
        y: Math.round(y),
        inicial: this.estados.length === 0, // o primeiro estado criado já é o inicial
        final: false
      };
      this.estados.push(estado);
      return estado;
    }

    renomearEstado(id, nome) {
      const novo = String(nome ?? '').trim();
      if (!novo) throw new Error('O nome do estado não pode ficar vazio.');
      if (novo.includes(',')) throw new Error('O nome do estado não pode conter vírgula.');
      if (this.estados.some(e => e.id !== id && e.nome === novo)) {
        throw new Error(`Já existe um estado chamado "${novo}".`);
      }
      this.estado(id).nome = novo;
    }

    /** Só pode haver um estado inicial. */
    definirInicial(id, valor = true) {
      if (valor) for (const e of this.estados) e.inicial = (e.id === id);
      else this.estado(id).inicial = false;
    }

    definirFinal(id, valor) { this.estado(id).final = !!valor; }

    moverEstado(id, x, y) {
      const e = this.estado(id);
      e.x = Math.round(x);
      e.y = Math.round(y);
    }

    /** Remove o estado e todas as transições ligadas a ele. */
    removerEstado(id) {
      this.estados = this.estados.filter(e => e.id !== id);
      this.transicoes = this.transicoes.filter(t => t.origem !== id && t.destino !== id);
    }

    /**
     * Cria uma transição origem→destino. Se a aresta já existir,
     * os símbolos novos são somados a ela (ex.: "a" + "b" vira "a, b").
     */
    adicionarTransicao(origem, destino, simbolos) {
      const existente = this.transicoes.find(t => t.origem === origem && t.destino === destino);
      if (existente) {
        for (const s of simbolos) if (!existente.simbolos.includes(s)) existente.simbolos.push(s);
        return existente;
      }
      const t = { id: 't' + (this._proxTransicao++), origem, destino, simbolos: [...simbolos] };
      this.transicoes.push(t);
      return t;
    }

    definirSimbolos(id, simbolos) {
      if (!simbolos.length) throw new Error('A transição precisa de pelo menos um símbolo.');
      this.transicao(id).simbolos = [...simbolos];
    }

    removerTransicao(id) {
      this.transicoes = this.transicoes.filter(t => t.id !== id);
    }

    /* ---------- Validação ---------- */

    /** Avisos para o usuário (não impedem a simulação). */
    avisos() {
      const lista = [];
      if (this.estados.length === 0) return ['O autômato ainda não tem estados.'];
      const ini = this.estadoInicial();
      if (!ini) lista.push('Nenhum estado inicial definido.');
      if (!this.estados.some(e => e.final)) lista.push('Nenhum estado final: toda cadeia será rejeitada.');

      if (ini) {
        const alcancaveis = new Set([ini.id]);
        const pilha = [ini.id];
        while (pilha.length) {
          const q = pilha.pop();
          for (const t of this.transicoes) {
            if (t.origem === q && !alcancaveis.has(t.destino)) { alcancaveis.add(t.destino); pilha.push(t.destino); }
          }
        }
        const inal = this.estados.filter(e => !alcancaveis.has(e.id)).map(e => e.nome);
        if (inal.length) lista.push(`Estados inalcançáveis a partir do inicial: ${inal.join(', ')}.`);
      }

      if (this.ehDeterministico() && this.transicoes.length) {
        const aus = this.transicoesAusentes();
        if (aus.length) {
          const mostrar = aus.slice(0, 4).join(', ') + (aus.length > 4 ? ` e mais ${aus.length - 4}` : '');
          lista.push(`AFD parcial — faltam ${mostrar}. Ler um símbolo sem transição rejeita a cadeia.`);
        }
      }
      return lista;
    }

    /* ---------- Conversão AFND → AFD (construção de subconjuntos) ---------- */

    converterParaAFD() {
      const ini = this.estadoInicial();
      if (!ini) throw new Error('Defina um estado inicial antes de converter.');
      const sigma = this.alfabeto();
      const chave = conj => [...conj].sort().join('|');

      const inicial = this.fechoEpsilon(new Set([ini.id]));
      const descobertos = new Map([[chave(inicial), inicial]]);
      const fila = [inicial];
      const arestas = [];

      while (fila.length) {
        const S = fila.shift();
        for (const a of sigma) {
          const T = this.fechoEpsilon(this.mover(S, a));
          const k = chave(T);
          if (!descobertos.has(k)) { descobertos.set(k, T); fila.push(T); }
          arestas.push([chave(S), a, k]);
        }
      }

      // Distribui os novos estados num círculo dentro da área do desenho.
      const novo = new Automato();
      const ids = new Map();
      const n = descobertos.size;
      const raio = n === 1 ? 0 : Math.min(190, 70 + n * 22);
      let i = 0;
      for (const [k, S] of descobertos) {
        const ang = Math.PI + (2 * Math.PI * i) / n; // o inicial fica à esquerda
        const x = 450 + raio * Math.cos(ang);
        const y = 260 + raio * Math.sin(ang) * 0.9;
        const nome = S.size ? '{' + [...S].map(id => this.nomeDe(id)).sort(ordemNatural).join(',') + '}' : '∅';
        const e = novo.adicionarEstado(x, y, nome);
        e.inicial = (i === 0);
        e.final = [...S].some(id => this.estado(id).final);
        ids.set(k, e.id);
        i++;
      }
      for (const [o, a, d] of arestas) novo.adicionarTransicao(ids.get(o), ids.get(d), [a]);
      return novo;
    }

    /* ---------- Salvar / carregar ---------- */

    paraJSON() {
      return {
        formato: 'simulador-af',
        versao: 1,
        estados: this.estados.map(e => ({ ...e })),
        transicoes: this.transicoes.map(t => ({ ...t, simbolos: [...t.simbolos] }))
      };
    }

    static deJSON(obj) {
      if (!obj || !Array.isArray(obj.estados) || !Array.isArray(obj.transicoes)) {
        throw new Error('Arquivo inválido: não parece um autômato salvo por este simulador.');
      }
      const a = new Automato();
      const ids = new Set();
      for (const e of obj.estados) {
        if (typeof e.id !== 'string' || ids.has(e.id)) throw new Error('Arquivo inválido: estados com id repetido.');
        ids.add(e.id);
        a.estados.push({
          id: e.id, nome: String(e.nome), x: Number(e.x) || 0, y: Number(e.y) || 0,
          inicial: !!e.inicial, final: !!e.final
        });
      }
      for (const t of obj.transicoes) {
        if (!ids.has(t.origem) || !ids.has(t.destino)) throw new Error('Arquivo inválido: transição ligada a estado inexistente.');
        a.transicoes.push({ id: String(t.id), origem: t.origem, destino: t.destino, simbolos: (t.simbolos || []).map(String) });
      }
      // Garante que os próximos ids não colidam com os carregados.
      const maior = (lista, prefixo) => lista.reduce((m, x) => {
        const n = parseInt(String(x.id).replace(prefixo, ''), 10);
        return Number.isFinite(n) ? Math.max(m, n + 1) : m;
      }, 0);
      a._proxEstado = maior(a.estados, 's');
      a._proxTransicao = maior(a.transicoes, 't');
      // Garante um único inicial.
      let achou = false;
      for (const e of a.estados) { if (e.inicial && achou) e.inicial = false; if (e.inicial) achou = true; }
      return a;
    }

    clonar() { return Automato.deJSON(this.paraJSON()); }
  }

  global.SimuladorAF = global.SimuladorAF || {};
  Object.assign(global.SimuladorAF, { Automato, EPS, lerSimbolos, ordemNatural });
})(typeof window !== 'undefined' ? window : globalThis);
