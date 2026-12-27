#version 300 es

precision highp float;

in vec2 vPosition;

uniform vec2 uCenter;
uniform float uVerticalSpan;
uniform float uAspectRatio;
uniform int uMaxIterations;
uniform float uEscapeRadius;
uniform int uFractalId;
uniform vec2 uJulia;
uniform int uMultibrotDegree;
uniform float uNewtonEpsilon;
uniform float uNewtonSingularityThreshold;

out vec4 outField;

void main() {
    vec2 point = uCenter + vec2(vPosition.x * uAspectRatio * 0.5, vPosition.y * 0.5) * uVerticalSpan;
    vec2 z = uFractalId == 1 ? point : vec2(0.0);
    vec2 constant = uFractalId == 1 ? uJulia : point;
    float escapeRadius = uEscapeRadius;
    if (uFractalId == 4 && uMultibrotDegree > 2) {
        escapeRadius = max(2.0, length(constant) + 1.0);
    }
    float escapeRadiusSquared = escapeRadius * escapeRadius;
    float smoothIteration = 0.0;
    float status = 0.0;
    float rootIndex = 0.0;
    bool escaped = false;

    if (uFractalId == 5) {
        float epsilonSquared = uNewtonEpsilon * uNewtonEpsilon;
        for (int iteration = 0; iteration <= 10000; iteration++) {
            if (iteration > uMaxIterations) break;
            float distance0 = dot(z - vec2(1.0, 0.0), z - vec2(1.0, 0.0));
            float distance1 = dot(z - vec2(-0.5, 0.8660254037844386), z - vec2(-0.5, 0.8660254037844386));
            float distance2 = dot(z - vec2(-0.5, -0.8660254037844386), z - vec2(-0.5, -0.8660254037844386));
            if (distance0 <= epsilonSquared) {
                status = 2.0;
                rootIndex = 0.0;
                smoothIteration = float(iteration);
                break;
            }
            if (distance1 <= epsilonSquared) {
                status = 2.0;
                rootIndex = 1.0;
                smoothIteration = float(iteration);
                break;
            }
            if (distance2 <= epsilonSquared) {
                status = 2.0;
                rootIndex = 2.0;
                smoothIteration = float(iteration);
                break;
            }
            if (iteration == uMaxIterations) {
                status = 3.0;
                break;
            }

            float zReSquared = z.x * z.x;
            float zImSquared = z.y * z.y;
            float z2Re = zReSquared - zImSquared;
            float z2Im = 2.0 * z.x * z.y;
            float fRe = z2Re * z.x - z2Im * z.y - 1.0;
            float fIm = z2Re * z.y + z2Im * z.x;
            float derivativeRe = 3.0 * z2Re;
            float derivativeIm = 3.0 * z2Im;
            float denominator = dot(vec2(derivativeRe, derivativeIm), vec2(derivativeRe, derivativeIm));
            if (denominator < uNewtonSingularityThreshold) {
                status = 4.0;
                break;
            }
            vec2 quotient = vec2(
                (fRe * derivativeRe + fIm * derivativeIm) / denominator,
                (fIm * derivativeRe - fRe * derivativeIm) / denominator
            );
            z -= quotient;
        }
    } else {
        for (int iteration = 0; iteration < 10000; iteration++) {
            if (iteration >= uMaxIterations) break;
            vec2 next;
            if (uFractalId == 4) {
                vec2 power = z;
                for (int exponent = 1; exponent < 6; exponent++) {
                    if (exponent >= uMultibrotDegree) break;
                    power = vec2(power.x * z.x - power.y * z.y, power.x * z.y + power.y * z.x);
                }
                next = power + constant;
            } else if (uFractalId == 2) {
                vec2 absolute = abs(z);
                next = vec2(absolute.x * absolute.x - absolute.y * absolute.y, 2.0 * absolute.x * absolute.y) + constant;
            } else if (uFractalId == 3) {
                next = vec2(z.x * z.x - z.y * z.y, -2.0 * z.x * z.y) + constant;
            } else {
                next = vec2(z.x * z.x - z.y * z.y, 2.0 * z.x * z.y) + constant;
            }
            z = next;
            float magnitudeSquared = dot(z, z);
            if (magnitudeSquared > escapeRadiusSquared) {
                float logMagnitude = log(sqrt(magnitudeSquared));
                smoothIteration = float(iteration) + 2.0 - log(logMagnitude) / log(float(uFractalId == 4 ? uMultibrotDegree : 2));
                status = 0.0;
                escaped = true;
                break;
            }
        }
        if (!escaped) status = 1.0;
    }

    outField = vec4(smoothIteration, status, rootIndex, 1.0);
}
