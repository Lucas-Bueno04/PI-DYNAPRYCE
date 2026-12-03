import { createTheme, type MantineColorsTuple } from "@mantine/core";

const ambar: MantineColorsTuple = [
  "#fff7e6", "#ffecc2", "#ffd88a", "#ffc24d", "#ffb020", "#f5a524", "#e08f0a", "#b87300", "#935b00", "#6e4400",
];
const alta: MantineColorsTuple = [
  "#e8f9ef", "#c9f0d9", "#95e2b5", "#5cd28e", "#34c472", "#22b863", "#17a556", "#0d8a46", "#077038", "#03562a",
];
const baixa: MantineColorsTuple = [
  "#fdecec", "#f9cfd0", "#f19ea1", "#ea6c71", "#e4464c", "#e02f36", "#d1222a", "#b0181f", "#8f1218", "#700b11",
];
const terminal: MantineColorsTuple = [
  "#d9dee6", "#aab3c0", "#7d8896", "#566170", "#2a3442", "#1c2430", "#131921", "#0d1117", "#090c11", "#05070a",
];

export const tema = createTheme({
  colors: { ambar, alta, baixa, dark: terminal },
  primaryColor: "ambar",
  primaryShade: { light: 8, dark: 5 },
  autoContrast: true,
  defaultRadius: "xs",
  fontFamily: "'IBM Plex Sans Variable', system-ui, sans-serif",
  fontFamilyMonospace: "'JetBrains Mono Variable', ui-monospace, monospace",
  headings: { fontFamily: "'IBM Plex Sans Variable', system-ui, sans-serif", fontWeight: "600" },
  components: {
    Card: { defaultProps: { withBorder: true, radius: "sm", padding: "lg" } },
    Table: { defaultProps: { highlightOnHover: true, verticalSpacing: "sm" } },
    Badge: { defaultProps: { radius: "xs" }, styles: { root: { fontFamily: "var(--mantine-font-family-monospace)", fontWeight: 600 } } },
    Button: { styles: { root: { fontWeight: 600 } } },
  },
});
