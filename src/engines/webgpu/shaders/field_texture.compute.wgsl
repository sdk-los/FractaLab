struct Pixel {
  iteration: u32,
  smooth_iteration: f32,
  status: u32,
  root_index: u32,
}

@group(0) @binding(0) var<storage, read> pixels: array<Pixel>;
@group(0) @binding(1) var field_texture: texture_storage_2d<rgba32float, write>;

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) global_id: vec3<u32>) {
  let dimensions = textureDimensions(field_texture);
  if (global_id.x >= dimensions.x || global_id.y >= dimensions.y) {
    return;
  }
  let pixel = pixels[global_id.y * dimensions.x + global_id.x];
  textureStore(
    field_texture,
    vec2<u32>(global_id.x, global_id.y),
    vec4<f32>(f32(pixel.iteration), pixel.smooth_iteration, f32(pixel.status), 0.0),
  );
}
