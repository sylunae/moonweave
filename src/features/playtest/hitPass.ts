import { HitEffects, hitVertex, hitFragment } from './hitEffects'
import { compileProgram } from './glProgram'

export function createHitPass(gl: WebGL2RenderingContext, tilt: number, mobile: boolean, cyan: number[], purple: number[]) {
  try {
    const hits = new HitEffects(tilt, mobile)
    const shader = compileProgram(gl, hitVertex, hitFragment, ['geometry', 'cyan', 'violet'])
    const vao = gl.createVertexArray()
    const buffer = gl.createBuffer()
    if (!vao || !buffer) {
      gl.deleteVertexArray(vao)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(shader.program)
      throw new Error('Hit effect buffer allocation failed')
    }
    gl.bindVertexArray(vao)
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, hits.data.byteLength, gl.DYNAMIC_DRAW)
    for (let i = 0; i < 2; i++) {
      gl.enableVertexAttribArray(i)
      gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, i * 16)
      gl.vertexAttribDivisor(i, 1)
    }
    gl.bindVertexArray(null)
    gl.useProgram(shader.program)
    gl.uniform3f(shader.uniforms.cyan, cyan[0], cyan[1], cyan[2])
    gl.uniform3f(shader.uniforms.violet, purple[0], purple[1], purple[2])
    let count = 0
    function drawRange(start: number, length: number) {
      if (!length) return false
      gl.useProgram(shader.program)
      gl.bindVertexArray(vao)
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      for (let i = 0; i < 2; i++) {
        gl.vertexAttribPointer(i, 4, gl.FLOAT, false, 32, start * 32 + i * 16)
      }
      // Add light without overwriting the alpha of video-backed tracks.
      gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ONE, gl.ONE_MINUS_SRC_ALPHA)
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, length)
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA)
      return true
    }
    return {
      hits,
      draw(now: number, laneWidth: number, ratio: number, offset = 0, pressedMask = 0, split = false) {
        count = hits.build(now, ratio, pressedMask)
        if (!count) return false
        gl.useProgram(shader.program)
        gl.uniform4f(shader.uniforms.geometry, 2 * laneWidth, ratio, tilt, offset)
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, hits.data, 0, count * 8)
        return drawRange(0, split ? hits.backgroundCount : count)
      },
      drawForeground() {
        return drawRange(hits.backgroundCount, count - hits.backgroundCount)
      },
      destroy() {
        gl.deleteVertexArray(vao)
        gl.deleteBuffer(buffer)
        gl.deleteProgram(shader.program)
      },
    }
  } catch (error) {
    console.warn('Using sprite atlas for hit effects', error)
    return undefined
  }
}
