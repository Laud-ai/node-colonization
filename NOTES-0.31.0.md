# 0.31.0 — Tier 1 Quick Fixes & Rules Polish

Ships 8 focused usability, visual, and simulation fixes (all new sim/UI rules gated behind Rules toggles; off reproduces exact `0.30.0` behaviour):

1. **Per-turn Undo button (`#btnUndo`)**: Deep-snapshots state before each player action (develop, trade, pass, auto-act, found) so you can step backward within a turn; automatically clears on turn advance.
2. **Atmosphere-only terraforming (`atmosphereTerraforming`, def `true`)**: Restricts terraforming strictly to Mars, Venus, and Mercury; airless bodies (Moon, Belt, outer icy moons) raise living standards purely through colony development.
3. **Colony icon & Independent color fixes (`colonyIconFix`, def `true`)**: Strong colonies in the top half of RP no longer show failing/collapse pin icons, and Independent colonies render with deterministic non-white colors instead of turning white.
4. **Custom 3-way planet split (`#splitPickers`)**: Pick any 3 bodies in any left-center-right arrangement in the 3-way split globe view (defaults to Moon + Mars + Belt).
5. **Equal-start Random mode (`equalStartMode`, def `false`)**: Lobby `Equal-Start` option & Rules toggle where all 14 Earth blocs start simultaneously with equal tech, equal cap, and Neutral allegiance (no East/West blocs).
6. **Needs tree clarity & multi-level state (`needsTreeVisuals`, def `true`)**: Grey icons only for strain-free developable nodes (e.g. Resources at T1; Food stays locked until Infrastructure is present), unmistakable gold `REQ` outline & edges on Requires, and red state whenever a satisfied node is also required at a higher level (green only when fully satisfied).
7. **Smart Placement emptiness & nomad avoidance (`smartPlacementRoom`, def `true`)**: Weights open room/emptiness highest, followed by ally clustering, rival spacing, and staying very far from nomad/raider camps.
8. **Independent conquest → Solar Nation (`indepConquestNation`, def `true`)**: Conquering/annexing an Independent colony elevates the conqueror into a named Solar Nation with chronicle logging and zero dangling lineage refs.
