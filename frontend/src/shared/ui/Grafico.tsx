import { useComputedColorScheme } from "@mantine/core";
import ReactECharts from "echarts-for-react";

function estilo(texto: string, linha: string, cores: string[]) {
  return {
    color: cores,
    textStyle: { fontFamily: "'Instrument Sans Variable', system-ui, sans-serif", color: texto },
    categoryAxis: { axisLine: { lineStyle: { color: linha } }, axisTick: { show: false }, axisLabel: { color: texto } },
    valueAxis: { axisLabel: { color: texto }, splitLine: { lineStyle: { color: linha, type: [3, 4] } } },
    legend: { textStyle: { color: texto }, icon: "circle", itemWidth: 8, itemHeight: 8 },
    tooltip: { borderWidth: 0, textStyle: { fontFamily: "'Instrument Sans Variable', system-ui, sans-serif" } },
    bar: { itemStyle: { borderRadius: [3, 3, 0, 0] } },
    line: { symbolSize: 5, lineStyle: { width: 2.4 } },
    pie: { label: { color: texto, textBorderWidth: 0 } },
  };
}

const PAPEL = estilo("#6b6558", "#e2d9c6", ["#284b86", "#c4572c", "#6b8a3e", "#c99a2e", "#7a8597", "#7d5a7a"]);
const NOITE = estilo("#9e998d", "#2e3036", ["#87a0c9", "#e19374", "#a7ba88", "#e0bd62", "#a3abb8", "#b597b2"]);

export function Grafico({ opcao }: { opcao: object }) {
  const esquema = useComputedColorScheme("light");
  return (
    <ReactECharts
      key={esquema}
      option={opcao}
      theme={esquema === "dark" ? NOITE : PAPEL}
      style={{ height: 280 }}
      notMerge
    />
  );
}
