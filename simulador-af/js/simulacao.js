/*
 * simulacao.js — Simulação de AFD e AFND.
 *
 * Um único algoritmo serve para os dois tipos: a simulação guarda o
 * CONJUNTO de estados ativos. Num AFD esse conjunto tem sempre um estado
 * só; num AFND pode ter vários (e o fecho-ε é aplicado a cada passo).
 *
 * Todos os passos são calculados no início, então avançar e voltar
 * é só mudar o índice do passo atual.
 */
(function (global) {
  'use strict';
  const { EPS } = global.SimuladorAF;

  class Simulacao {
    constructor(automato, entrada) {
      const ini = automato.estadoInicial();
      if (!ini) throw new Error('Defina um estado inicial antes de simular.');

      this.automato = automato;
      this.entrada = entrada === EPS ? [] : [...entrada];
      this.passos = [];
      this.indice = 0;

      let ativos = automato.fechoEpsilon(new Set([ini.id]));
      this.passos.push({ pos: 0, simbolo: null, ativos, usadas: new Set() });

      for (let i = 0; i < this.entrada.length; i++) {
        const simbolo = this.entrada[i];
        // Arestas percorridas neste passo (para destacar no diagrama).
        const usadas = new Set(
          automato.transicoes
            .filter(t => ativos.has(t.origem) && t.simbolos.includes(simbolo))
            .map(t => t.id)
        );
        const proximos = automato.fechoEpsilon(automato.mover(ativos, simbolo));
        this.passos.push({ pos: i + 1, simbolo, ativos: proximos, usadas });
        ativos = proximos;
        if (proximos.size === 0) break; // travou: nenhum estado ativo
      }

      const ultimo = this.passos[this.passos.length - 1];
      this.travou = ultimo.ativos.size === 0;
      this.aceita = !this.travou &&
        ultimo.pos === this.entrada.length &&
        [...ultimo.ativos].some(id => automato.estado(id).final);
    }

    get passo() { return this.passos[this.indice]; }
    get noFim() { return this.indice === this.passos.length - 1; }
    get noInicio() { return this.indice === 0; }

    avancar() { if (!this.noFim) { this.indice++; return true; } return false; }
    voltar() { if (!this.noInicio) { this.indice--; return true; } return false; }
    reiniciar() { this.indice = 0; }
    irParaFim() { this.indice = this.passos.length - 1; }

    /** Texto explicando por que a cadeia foi aceita ou rejeitada. */
    motivo() {
      const a = this.automato;
      const ultimo = this.passos[this.passos.length - 1];
      if (this.travou) {
        const anterior = this.passos[this.passos.length - 2];
        const sim = ultimo.simbolo;
        const fora = !a.alfabeto().includes(sim);
        return `Rejeitada: não há transição de ${a.nomeConjunto(anterior.ativos)} com "${sim}" ` +
          `(posição ${ultimo.pos})` + (fora ? ` — "${sim}" não pertence a Σ.` : '.');
      }
      const finais = [...ultimo.ativos].filter(id => a.estado(id).final);
      if (finais.length) {
        return `Aceita: terminou em ${a.nomeConjunto(ultimo.ativos)}, que contém o estado final ` +
          finais.map(id => a.nomeDe(id)).join(', ') + '.';
      }
      return `Rejeitada: terminou em ${a.nomeConjunto(ultimo.ativos)}, sem nenhum estado final.`;
    }

    /** Caminho percorrido: {q0} —a→ {q0, q1} —b→ {q2} */
    caminho(ate = this.passos.length - 1) {
      const a = this.automato;
      let texto = a.nomeConjunto(this.passos[0].ativos);
      for (let i = 1; i <= ate; i++) {
        texto += ` —${this.passos[i].simbolo}→ ${a.nomeConjunto(this.passos[i].ativos)}`;
      }
      return texto;
    }
  }

  /**
   * Testa várias cadeias de uma vez. Uma por linha; linha com "ε"
   * representa a cadeia vazia; linhas em branco são ignoradas.
   */
  function testarVarias(automato, texto) {
    return String(texto)
      .split(/\r?\n/)
      .map(l => l.trim())
      .filter(l => l !== '')
      .map(linha => {
        const entrada = linha === EPS ? '' : linha;
        const sim = new Simulacao(automato, entrada);
        return { entrada, aceita: sim.aceita, motivo: sim.motivo() };
      });
  }

  Object.assign(global.SimuladorAF, { Simulacao, testarVarias });
})(typeof window !== 'undefined' ? window : globalThis);
