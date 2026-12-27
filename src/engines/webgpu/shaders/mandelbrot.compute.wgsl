struct Parameters {
  center_re: f32,
  center_im: f32,
  vertical_span: f32,
  aspect_ratio: f32,
  width: u32,
  height: u32,
  max_iterations: u32,
  escape_radius_squared: f32,
  fractal_id: u32,
  julia_re: f32,
  julia_im: f32,
  multibrot_degree: u32,
  newton_epsilon: f32,
  newton_singularity_threshold: f32,
}

struct Pixel {
  iteration: u32,
  smooth_iteration: f32,
  status: u32,
  root_index: u32,
}

@group(0) @binding(0) var<uniform> parameters: Parameters;
@group(0) @binding(1) var<storage, read_write> pixels: array<Pixel>;

@compute @workgroup_size(8, 8)
fn main(@builtin(global_invocation_id) global_id: vec3<u32>) {
  let x = global_id.x;
  let y = global_id.y;
  if (x >= parameters.width || y >= parameters.height) {
    return;
  }

  let normalized_x = (f32(x) + 0.5 - f32(parameters.width) * 0.5) / f32(parameters.height);
  let normalized_y = (f32(parameters.height) * 0.5 - f32(y) - 0.5) / f32(parameters.height);
  let point_re = parameters.center_re + normalized_x * parameters.vertical_span;
  let point_im = parameters.center_im + normalized_y * parameters.vertical_span;
  let is_initial_point = parameters.fractal_id == 1u || parameters.fractal_id == 5u;
  var z_re = select(0.0, point_re, is_initial_point);
  var z_im = select(0.0, point_im, is_initial_point);
  var c_re = select(point_re, parameters.julia_re, parameters.fractal_id == 1u);
  var c_im = select(point_im, parameters.julia_im, parameters.fractal_id == 1u);
  var iteration = 0u;
  var smooth_iteration = 0.0;
  var status = 1u;
  var root_index = 255u;

  if (point_re != point_re || point_im != point_im
      || abs(point_re) > 3.402823466e38 || abs(point_im) > 3.402823466e38) {
    status = 5u;
  } else if (parameters.fractal_id == 5u) {
    let epsilon_squared = parameters.newton_epsilon * parameters.newton_epsilon;
    for (; iteration <= parameters.max_iterations; iteration = iteration + 1u) {
      let distance0 = (z_re - 1.0) * (z_re - 1.0) + z_im * z_im;
      let distance1 = (z_re + 0.5) * (z_re + 0.5)
        + (z_im - 0.8660254037844386) * (z_im - 0.8660254037844386);
      let distance2 = (z_re + 0.5) * (z_re + 0.5)
        + (z_im + 0.8660254037844386) * (z_im + 0.8660254037844386);
      if (distance0 <= epsilon_squared) {
        status = 2u;
        root_index = 0u;
        smooth_iteration = f32(iteration);
        break;
      }
      if (distance1 <= epsilon_squared) {
        status = 2u;
        root_index = 1u;
        smooth_iteration = f32(iteration);
        break;
      }
      if (distance2 <= epsilon_squared) {
        status = 2u;
        root_index = 2u;
        smooth_iteration = f32(iteration);
        break;
      }
      if (iteration == parameters.max_iterations) {
        status = 3u;
        break;
      }

      let z_re_squared = z_re * z_re;
      let z_im_squared = z_im * z_im;
      let z2_re = z_re_squared - z_im_squared;
      let z2_im = 2.0 * z_re * z_im;
      let f_re = z2_re * z_re - z2_im * z_im - 1.0;
      let f_im = z2_re * z_im + z2_im * z_re;
      let derivative_re = 3.0 * z2_re;
      let derivative_im = 3.0 * z2_im;
      let denominator = derivative_re * derivative_re + derivative_im * derivative_im;
      if (denominator != denominator || denominator > 3.402823466e38) {
        status = 5u;
        break;
      }
      if (denominator < parameters.newton_singularity_threshold) {
        status = 4u;
        break;
      }
      let quotient_re = (f_re * derivative_re + f_im * derivative_im) / denominator;
      let quotient_im = (f_im * derivative_re - f_re * derivative_im) / denominator;
      let next_re = z_re - quotient_re;
      let next_im = z_im - quotient_im;
      if (next_re != next_re || next_im != next_im
          || abs(next_re) > 3.402823466e38 || abs(next_im) > 3.402823466e38) {
        iteration = iteration + 1u;
        status = 5u;
        break;
      }
      z_re = next_re;
      z_im = next_im;
    }
  } else {
    var escape_radius_squared = parameters.escape_radius_squared;
    if (parameters.fractal_id == 4u) {
      var escape_radius = 2.0;
      if (parameters.multibrot_degree > 2u) {
        escape_radius = max(2.0, length(vec2<f32>(c_re, c_im)) + 1.0);
      }
      escape_radius_squared = escape_radius * escape_radius;
    }

    for (; iteration < parameters.max_iterations; iteration = iteration + 1u) {
      let z_re_squared = z_re * z_re;
      let z_im_squared = z_im * z_im;
      var next_re = z_re_squared - z_im_squared;
      var next_im = 2.0 * z_re * z_im;
      if (parameters.fractal_id == 2u) {
        let absolute_re = abs(z_re);
        let absolute_im = abs(z_im);
        next_re = absolute_re * absolute_re - absolute_im * absolute_im;
        next_im = 2.0 * absolute_re * absolute_im;
      } else if (parameters.fractal_id == 3u) {
        next_im = -next_im;
      } else if (parameters.fractal_id == 4u) {
        var power_re = z_re;
        var power_im = z_im;
        for (var exponent = 1u; exponent < parameters.multibrot_degree; exponent = exponent + 1u) {
          let product_re = power_re * z_re - power_im * z_im;
          let product_im = power_re * z_im + power_im * z_re;
          power_re = product_re;
          power_im = product_im;
        }
        next_re = power_re;
        next_im = power_im;
      }
      next_re = next_re + c_re;
      next_im = next_im + c_im;
      if (next_re != next_re || next_im != next_im
          || abs(next_re) > 3.402823466e38 || abs(next_im) > 3.402823466e38) {
        iteration = iteration + 1u;
        status = 5u;
        break;
      }
      z_re = next_re;
      z_im = next_im;
      let magnitude_squared = z_re * z_re + z_im * z_im;
      if (magnitude_squared != magnitude_squared || magnitude_squared > 3.402823466e38) {
        iteration = iteration + 1u;
        status = 5u;
        break;
      }
      if (magnitude_squared > escape_radius_squared) {
        let log_magnitude = log(sqrt(magnitude_squared));
        let log_base = select(2.0, f32(parameters.multibrot_degree),
          parameters.fractal_id == 4u);
        smooth_iteration = f32(iteration + 2u) - log2(log_magnitude) / log2(log_base);
        status = 0u;
        iteration = iteration + 1u;
        break;
      }
    }
  }

  pixels[y * parameters.width + x] = Pixel(iteration, smooth_iteration, status, root_index);
}
