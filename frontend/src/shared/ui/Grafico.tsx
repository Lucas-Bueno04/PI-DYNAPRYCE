import { useComputedColorScheme } from "@mantine/core";
import ReactECharts from "echarts-for-react";

function estilo(texto: string, linha: string, fundo: string, cores: string[]) {
  return {
    color: cores,
    textStyle: { fontFamily: "'JetBrains Mono Variable', ui-monospace, monospace", fontSize: 11, color: texto },
    categoryAxis: { axisLine: { lineStyle: { color: linha } }, axisTick: { show: false }, axisLabel: { color: texto } },
    valueAxis: { axisLabel: { color: texto }, splitLine: { lineStyle: { color: linha, type: [3, 4] } } },
    legend: { textStyle: { color: texto }, icon: "circle", itemWidth: 8, itemHeight: 8 },
    tooltip: { backgroundColor: fundo, borderColor: linha, borderWidth: 1, textStyle: { color: texto, fontFamily: "'JetBrains Mono Variable', ui-monospace, monospace", fontSize: 12 } },
    bar: { itemStyle: { borderRadius: 1 } },
    line: { symbol: "none", lineStyle: { width: 2 } },
    pie: { label: { color: texto, textBorderWidth: 0 } },
  };
}

const CLARO = estilo("#566170", "#dde2e9", "#ffffff", ["#b87300", "#0e7490", "#8a6d3b", "#56606e", "#2f5fd0", "#7a8a99"]);
const ESCURO = estilo("#7d8896", "#1f2833", "#11161d", ["#f5a524", "#22b8cf", "#c9a46a", "#7d8896", "#5b8def", "#a3b1c2"]);

export function Grafico({ opcao }: { opcao: object }) {
  const esquema = useComputedColorScheme("light");
  return (
    <ReactECharts
      key={esquema}
      option={opcao}
      theme={esquema === "dark" ? ESCURO : CLARO}
      style={{ height: 280 }}
      notMerge
    />
  );
}
