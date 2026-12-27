# 0.34.0 — Individual NASA Moon Globes, 30% Water Terraforming & Full-System Balance

1. **Individual NASA-textured globes for Jupiter's & Saturn's 8 top moons**: Added NASA/JPL equirectangular maps for Europa, Ganymede, Callisto, Io, Titan, Enceladus, Rhea, and Iapetus (`public/textures/`). Clicking any moon pill in `#outerMoonBar` switches the 3D globe directly to that moon's NASA texture (hiding Saturn's rings until returning to `Overview`).
2. **Re-baked Mars, Venus & Mercury terraformed textures (~10% / ~20% / ~30% water)**: Percentile-calibrated ocean flooding so `tf1` ≈ 10% water, `tf2` ≈ 20% water, and `tf3` ≈ 30% ocean / 70% recognizable continents with green lowlands, tan highlands, polar ice, and subtle cloud wisps.
3. **Outer system reach rebalance (`outerReachRebalance`, def `true`)**: Tunes Jupiter (Thrust ≥ 1) and Saturn (Thrust ≥ 2) staging reach and founding priority so colonies reliably reach Jupiter and Saturn by T140.
4. **Inner body balance (`innerBodyBalance`, def `true`)**: Tones down Moon late-game snowballing and grants planetary frontier development bonuses to Mars, Venus, and Mercury so full planets rival or surpass Moon in level and RP.
