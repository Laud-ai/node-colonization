# 0.35.0 — Nomad Hordes

- **Rules toggle `nomadHordes` (Crises & Relays, default `true`, legacy `false`)**: Isolated PRNG stream so turning it off reproduces `0.34.0` bit-for-bit.
- **Hidden frontier gathering**: Nomadic bands form quietly in empty uncolonised regions of active bodies, growing faster with empty room, strained neighbours, and nomad camps. They stay hidden until rumours appear, then emerge visibly as stirring threats.
- **Mostly harmless, sometimes dangerous**: Most hordes raid lightly or disperse; a minority (driven by seed temperament, world state, and Unique History's nomad lever) grow into a **Major Horde** with a generated foreign name, foreign culture, and extremist 12-axis ideology.
- **Single-colony conquest**: Major Hordes prefer colonies weakened by war or strain (while strong armed colonies can repel them). A victory takes that one colony and founds a new Solar Nation when the `solarNations` rule is on.
- **Not in this release (planned)**: breaking up the defeated nation's other colonies, a migrant domino effect, and nomad-founded colonies returning as hordes.
- **Visible threat markers**: Stirring and Major Hordes appear as crimson diamond threat markers on the 3D globe and in `#hordeBadge`, with full chronicle logging.
