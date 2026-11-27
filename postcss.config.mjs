const config = {
  plugins: {
    "@tailwindcss/postcss": {},
    // Let fixed UI dimensions follow the root font size too. Keep hairlines in
    // device-independent pixels and viewport breakpoints aligned with matchMedia.
    "postcss-pxtorem": {
      rootValue: 16,
      propList: ["*", "!initial-value"],
      minPixelValue: 2,
      mediaQuery: false,
      exclude: "node_modules",
    },
  },
};

export default config;
