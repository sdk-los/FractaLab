#version 300 es

precision highp float;

in vec2 vPosition;

uniform sampler2D uFieldTexture;
uniform sampler2D uPaletteTexture;
uniform vec3 uInsideColor;
uniform float uPaletteOffset;
uniform float uSaturation;
uniform float uBrightness;
uniform bool uInvert;
uniform vec3 uRoot0;
uniform vec3 uRoot1;
uniform vec3 uRoot2;
uniform vec3 uNotConverged;
uniform vec3 uSingular;
uniform vec3 uInvalid;

out vec4 outColor;

void main() {
    vec4 field = texture(uFieldTexture, vPosition * 0.5 + 0.5);
    vec3 color;
    if (field.g > 1.5 && field.g < 2.5) {
        if (field.b < 0.5) color = uRoot0;
        else if (field.b < 1.5) color = uRoot1;
        else color = uRoot2;
    } else if (field.g > 2.5 && field.g < 3.5) {
        color = uNotConverged;
    } else if (field.g > 3.5 && field.g < 4.5) {
        color = uSingular;
    } else if (field.g > 4.5) {
        color = uInvalid;
    } else {
        color = field.g > 0.5
            ? uInsideColor
            : texture(uPaletteTexture, vec2(mod(field.r / 64.0 + uPaletteOffset, 1.0), 0.5)).rgb;
    }

    float luminance = dot(color, vec3(0.2126, 0.7152, 0.0722));
    color = mix(vec3(luminance), color, uSaturation) * uBrightness;
    color = uInvert ? 1.0 - color : color;
    outColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
