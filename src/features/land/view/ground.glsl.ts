export const GROUND_VERTEX = /* glsl */ `
in vec3 aGrid;
in vec4 aNode;
out vec3 vP;
void main() {
  float q = aNode.z / float(QUADS);
  vec2 xz = aNode.xy + aGrid.xy * q;
  float near = landHeight(xz);
  // Close to where the next coarser size takes over, every second corner slides onto its neighbour.
  float d = distance(vec3(xz.x, near, xz.y), uEye), swap = aNode.z * REACH;
  float slide = smoothstep(swap * 0.7, swap * 0.97, d);
  vec2 odd = mod(aGrid.xy, 2.0);
  xz -= odd * q * slide;
  vP = vec3(xz.x, landHeight(xz) - aGrid.z * aNode.z * 0.02, xz.y);
  gl_Position = projectionMatrix * viewMatrix * vec4(vP, 1.0);
}
`;
