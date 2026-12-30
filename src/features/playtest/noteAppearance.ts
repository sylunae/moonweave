// The default gameplay note material is independent of the editor's CSS.
export const NOTE_APPEARANCE = `
float holdOpacity(float sideDistance, float endDistance, float held) {
  float stroke = 1.5;
  float edge = min(sideDistance, endDistance);
  float interior = smoothstep(stroke - 0.5, stroke + 0.5, edge);
  return mix(0.50, mix(0.16, 0.45, held), interior);
}
`
