const config = {
  plugins: {
    // Keep Tailwind's output unoptimized in production too (as in dev). Its
    // Lightning CSS pass rewrites `calc(infinity * 1px)` to `3.40282e38px`,
    // which pxtorem then mangles (`38px` -> `2.375rem`), turning every
    // `rounded-full` into a leaf-shaped `340.282px .375rem`. Next minifies the
    // final CSS after pxtorem anyway.
    "@tailwindcss/postcss": { optimize: false },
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
