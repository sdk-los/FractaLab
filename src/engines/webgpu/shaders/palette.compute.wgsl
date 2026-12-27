struct PaletteUniform {
  special: array<vec4<f32>, 5>,
}

@group(0) @binding(0) var field_texture: texture_2d<f32>;
@group(0) @binding(1) var palette_texture: texture_2d<f32>;
@group(0) @binding(2) var<uniform> palette: PaletteUniform;
@group(0) @binding(3) var<storage, read_write> output: array<u32>;

fn pack_color(color: vec4<f32>) -> u32 {
  let rgba = vec4<u32>(color * 255.0 + 0.5);
  return rgba.r | (rgba.g << 8u) | (rgba.b << 16u) | (rgba.a << 24u);
}

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) global_id: vec3<u32>) {
  let dimensions = textureDimensions(field_texture);
  if (global_id.x >= dimensions.x || global_id.y >= dimensions.y) {
    return;
  }
  let field = textureLoad(field_texture, vec2<u32>(global_id.x, global_id.y), 0);
  let status = u32(field.b);
  var color = vec4<f32>(0.0, 0.0, 0.0, 1.0);
  if (status == 0u) {
    var value = field.g;
    if (value != value) {
      value = field.r;
    }
    let phase = fract(value / 64.0);
    let palette_index = u32(phase * 256.0) % 256u;
    color = textureLoad(palette_texture, vec2<u32>(palette_index, 0u), 0);
  } else if (status >= 1u && status <= 5u) {
    color = palette.special[status - 1u];
  }
  output[global_id.y * dimensions.x + global_id.x] = pack_color(color);
}
