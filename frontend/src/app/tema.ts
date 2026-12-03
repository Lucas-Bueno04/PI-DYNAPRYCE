import { createTheme, type MantineColorsTuple } from "@mantine/core";

const tinta: MantineColorsTuple = [
  "#eef2f8", "#d9e1ee", "#b1c1dc", "#87a0c9", "#6383b9", "#4c70af", "#3f66ab", "#315596", "#284b86", "#1f3a5f",
];
const carimbo: MantineColorsTuple = [
  "#fcefe9", "#f5ddd2", "#ebb9a4", "#e19374", "#d8724b", "#d35e33", "#d05326", "#b8441b", "#a43b16", "#8f3010",
];
const musgo: MantineColorsTuple = [
  "#f1f5ec", "#e3e9da", "#c6d2b2", "#a7ba88", "#8da665", "#7c9a4f", "#739443", "#608035", "#54722c", "#46631f",
];
const noite: MantineColorsTuple = [
  "#e8e2d4", "#c9c3b5", "#9e998d", "#7a766c", "#4a4740", "#35332f", "#26262a", "#1d1f24", "#16181d", "#101114",
];

const SERIFADA = "'Fraunces Variable', Georgia, serif";

export const tema = createTheme({
  colors: { tinta, carimbo, musgo, dark: noite },
  primaryColor: "tinta",
  primaryShade: { light: 8, dark: 4 },
  defaultRadius: "sm",
  fontFamily: "'Instrument Sans Variable', system-ui, sans-serif",
  fontFamilyMonospace: "ui-monospace, 'SFMono-Regular', Menlo, monospace",
  headings: { fontFamily: SERIFADA, fontWeight: "560" },
  components: {
    Card: { defaultProps: { withBorder: true, radius: "md", padding: "lg" } },
    Table: { defaultProps: { highlightOnHover: true, verticalSpacing: "sm" } },
    Badge: { defaultProps: { radius: "sm" }, styles: { root: { textTransform: "none", fontWeight: 600 } } },
    Button: { styles: { root: { fontWeight: 600 } } },
  },
});
