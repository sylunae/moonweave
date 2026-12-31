// The default gameplay note material is independent of the editor's CSS.
export const NOTE_APPEARANCE = `
// A pearl face between a violet crown and a cyan lower bevel. Keep the lane
// tint dominant, even when the two palette colors are customized.
vec3 noteHead(vec3 tint, vec3 violet, vec3 cyan, vec2 uv, vec2 size) {
  float t = uv.y;
  float detail = smoothstep(7., 19., size.y);
  float side = min(uv.x, 1. - uv.x) * size.x / max(1., size.y);
  vec3 crown = mix(tint, violet, .36);
  vec3 foot = mix(tint, cyan, .38);
  // Deepen the bevel without shifting the hue of the main face.
  foot = clamp(foot + .55*(foot - max(foot.r, max(foot.g, foot.b))), 0., 1.);
  vec3 white = vec3(1.);

  // A broad, stationary silk reflection stays attached to the moving key.
  float sweep = 1. - smoothstep(.0, .32, abs(uv.x + .16*t - .45));
  vec3 face = mix(tint, white, .63 - .22*t + .14*sweep);
  float bevel = smoothstep(.0, .12, side + .045*(t-.5));
  face = mix(face, mix(tint*.91, face, bevel), detail);

  // Use a soft two-tone profile at distance. Fine highlights appear only
  // when the projected head has enough pixels to resolve them.
  vec3 top = mix(crown*.76, crown, smoothstep(.0, .11, t));
  vec3 base = mix(foot, white, .14);
  base = mix(base, foot*.72, smoothstep(.85, 1., t));
  vec3 surface = mix(top, face, smoothstep(.035, .21, t));
  surface = mix(surface, base, smoothstep(.72, .84, t));
  float thread = 1. - smoothstep(.012, .061, abs(t-.18));
  float glint = 1. - smoothstep(.0, .055, abs(t-.79));
  return mix(surface, white, detail*(.46*thread + .36*glint)*bevel);
}

float holdOpacity(float sideDistance, float endDistance, float held, bool hazard) {
  float stroke = hazard ? 1.5 : 2.0;
  float edge = min(sideDistance, endDistance);
  float interior = smoothstep(stroke - 0.5, stroke + 0.5, edge);
  if (hazard) return mix(0.50, mix(0.16, 0.45, held), interior);
  return mix(mix(.86, 1.0, held), mix(.27, .70, held), interior);
}

// A short bright tip followed by a longer, softer tail. Measuring from the
// judgment cell keeps both rails in phase as the visible stem shortens.
float holdEdgeLight(float side, float distanceToCell, float phase) {
  if (phase < 0. || side >= 3.5) return 0.;
  float wave = fract(distanceToCell / .18 + phase);
  float tip = smoothstep(.0, .065, wave);
  float tail = 1. - smoothstep(.065, .43, wave);
  float rail = 1. - smoothstep(1.5, 3.5, side);
  return tip * tail * rail;
}
`
