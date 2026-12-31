import type { Config } from "tailwindcss";

// The older analysis screens are written in stock Tailwind colors. Remapping
// the scales here puts them in the same room as the coach without editing each.
const cloth = {
  50: "#FBF5EA", 100: "#F3EADB", 200: "#E6D5C7", 300: "#D2B7AE", 400: "#B9958F", 500: "#A17A76",
  600: "#7C4E50", 700: "#5C2A33", 800: "#451722", 900: "#370F1A", 950: "#260810",
};
const blue = {
  50: "#EEF5FB", 100: "#D9E8F5", 200: "#BBD5EC", 300: "#96BEE0", 400: "#77ABD8", 500: "#5E9BD0",
  600: "#3F7DB3", 700: "#30618D", 800: "#254B6D", 900: "#1B3750", 950: "#122536",
};
const orange = {
  50: "#FCF1E7", 100: "#F8DFC8", 200: "#F1C49B", 300: "#E8A76C", 400: "#DB8E48", 500: "#CF7A2E",
  600: "#AC6022", 700: "#85491A", 800: "#633613", 900: "#47270E", 950: "#2E1909",
};

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        gray: cloth, slate: cloth,
        emerald: blue, sky: blue, blue,
        amber: orange, yellow: orange, red: orange, rose: orange,
        card: { red: "#C2182B", black: "#1B1719" },
      },
      fontFamily: { sans: ["Archivo Variable", "system-ui", "sans-serif"] },
    },
  },
  plugins: [],
};

export default config;
