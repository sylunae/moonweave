export type GLProgram = {
  program: WebGLProgram
  uniforms: Record<string, WebGLUniformLocation | null>
}

export function compileProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string, uniforms: string[]): GLProgram {
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)
    if (!shader) throw new Error('无法创建 WebGL shader')
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) || 'Shader 编译失败')
    return shader
  }
  const program = gl.createProgram()
  if (!program) throw new Error('无法创建 WebGL program')
  const vertexShader = compile(gl.VERTEX_SHADER, vertex)
  const fragmentShader = compile(gl.FRAGMENT_SHADER, fragment)
  gl.attachShader(program, vertexShader)
  gl.attachShader(program, fragmentShader)
  gl.linkProgram(program)
  gl.deleteShader(vertexShader)
  gl.deleteShader(fragmentShader)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) || 'Shader 链接失败')
  return { program, uniforms: Object.fromEntries(uniforms.map((name) => [name, gl.getUniformLocation(program, name)])) }
}

