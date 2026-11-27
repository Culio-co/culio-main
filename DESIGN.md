# Culio design decisions

## Primary buttons

Use the shared `Button` with its default variant for primary actions and `buttonVariants()` for links styled as primary buttons. The surface fades from a lighter orange to Culio’s primary color, with an inset top highlight and orange drop shadows. Labels use white sentence-case sans-serif text.

The button brightens on hover, shows a ring on keyboard focus, and moves down 1px as the shadows soften when pressed. With reduced motion enabled, the pressed state uses the shadow alone.
