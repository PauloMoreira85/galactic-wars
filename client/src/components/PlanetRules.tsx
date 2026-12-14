import "./planet-rules.css";

export function SabotageHelp() {
  return <details className="gw-rules">
    <summary>Como funciona a sabotagem?</summary>
    <p>Envie um Agente Padrão (AP) para descobrir a moral e a prontidão do alvo. Em Ferramentas, simule a missão com esse relatório.</p>
    <p><b>Furtividade</b> começa em 100 e recupera 2 pontos por tick até 100. Vale o saldo anterior ao envio. Cancelar devolve plutônio proporcional ao tempo restante. A furtividade só volta com o tempo.</p>
    <p><b>Prontidão</b> soma 30 de base, 30% da moral arredondados, 6 por nível de construções de Inteligência e 2 por pesquisa dessa área. Após uma sabotagem bem-sucedida, o alerta volta a +15 e perde 3 por tick. O total fica limitado a 100.</p>
    <p><b>Chance final</b> usa a moral de ambos e a prontidão na conclusão. A cada 10 pontos de vantagem em moral você ganha 2 pontos percentuais. A cada 10 de furtividade acima de 75, ganha 3. A cada 10 de prontidão acima de 50, perde 5. Abaixo dessas referências o efeito se inverte.</p>
    <p>Os bônus raciais de ataque e defesa incidem sobre a chance-base. Vale o maior de cada lado. A chance final fica entre 5% e 90%.</p>
    <p>Exemplo sem bônus raciais. Com moral igual, furtividade 75 e prontidão 50, Forjar Ordem tem 45% de chance. Se a prontidão subir para 70, cai para 35%.</p>
  </details>;
}
