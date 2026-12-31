"""
Generates seamless 512x512 OpenGL tangent-space RGB normal maps (*_normal.png)
for all 11 curated PBR photo textures in public/textures/preferred/ and updates manifest.json.

Run headlessly via Blender:
  blender --background --python scripts/blender/generate_normal_maps.py
"""

import json
import os
import bpy
import numpy as np

ROOT_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
PREF_DIR = os.path.join(ROOT_DIR, "public", "textures", "preferred")
MANIFEST_PATH = os.path.join(PREF_DIR, "manifest.json")

# Material-specific relief strength & multi-scale detail balance:
# (fine_strength, medium_strength, invert_height)
MATERIAL_NORMAL_PARAMS = {
    "spruce_wood.jpg": (2.2, 1.4, False),
    "impregnated_wood.jpg": (2.4, 1.6, False),
    "oak_parquet.jpg": (2.0, 1.5, False),
    "subfloor_osb.jpg": (2.8, 1.8, False),
    "gravel_pukk.jpg": (4.2, 3.4, False),
    "radon_membrane.jpg": (1.8, 1.6, False),
    "mineral_wool.jpg": (3.2, 2.2, False),
    "cladding.jpg": (2.6, 2.4, False),
    "concrete.jpg": (2.6, 1.8, False),
    "rooftile.jpg": (4.0, 3.8, False),
    "bathtile.jpg": (2.4, 2.2, False),
}


def box_blur_periodic(arr: np.ndarray, radius: int) -> np.ndarray:
    """Fast separable periodic wrap-around box blur so tile edges remain 100% seamless."""
    if radius <= 0:
        return arr
    out = arr.copy()
    k = 2 * radius + 1
    # Horizontal periodic sum
    acc = np.zeros_like(out)
    for dx in range(-radius, radius + 1):
        acc += np.roll(out, dx, axis=1)
    out = acc / k
    # Vertical periodic sum
    acc = np.zeros_like(out)
    for dy in range(-radius, radius + 1):
        acc += np.roll(out, dy, axis=0)
    return acc / k


def scharr_gradients_periodic(h: np.ndarray):
    """
    Computes periodic 3x3 Scharr gradients (superior rotational isotropy over Sobel)
    on Blender bottom-to-top height array h[y, x] in [0..1].
    """
    h_ul = np.roll(np.roll(h, -1, axis=0), 1, axis=1)
    h_u  = np.roll(h, -1, axis=0)
    h_ur = np.roll(np.roll(h, -1, axis=0), -1, axis=1)

    h_l  = np.roll(h, 1, axis=1)
    h_r  = np.roll(h, -1, axis=1)

    h_dl = np.roll(np.roll(h, 1, axis=0), 1, axis=1)
    h_d  = np.roll(h, 1, axis=0)
    h_dr = np.roll(np.roll(h, 1, axis=0), -1, axis=1)

    # Note: np.roll(h, -1, axis=1) shifts index x+1 into x -> positive d/dx (right)
    # Note: np.roll(h, -1, axis=0) shifts index y+1 into y -> positive d/dy_up (top in Blender bottom-to-top space!)
    gx = (3.0 * h_ur + 10.0 * h_r + 3.0 * h_dr - (3.0 * h_ul + 10.0 * h_l + 3.0 * h_dl)) / 32.0
    gy = (3.0 * h_ul + 10.0 * h_u + 3.0 * h_ur - (3.0 * h_dl + 10.0 * h_d + 3.0 * h_dr)) / 32.0
    return gx, gy


def generate_normal_map(src_path: str, dst_path: str, fine_str: float, med_str: float, invert: bool):
    img = bpy.data.images.load(src_path)
    target_size = 512
    if img.size[0] != target_size or img.size[1] != target_size:
        img.scale(target_size, target_size)

    w, h = img.size[0], img.size[1]
    pixels = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(pixels)
    bpy.data.images.remove(img)

    rgba = pixels.reshape((h, w, 4))
    # Perceptual luminance heightfield in [0..1]
    lum = 0.299 * rgba[:, :, 0] + 0.587 * rgba[:, :, 1] + 0.114 * rgba[:, :, 2]
    if invert:
        lum = 1.0 - lum

    # Remove low-frequency illumination drift (>24 px) while preserving crisp micro-grain + medium bevels/stones
    low_freq = box_blur_periodic(lum, 16)
    high_pass = lum - low_freq
    med_field = box_blur_periodic(high_pass, 2)

    gx_fine, gy_fine = scharr_gradients_periodic(high_pass)
    gx_med, gy_med = scharr_gradients_periodic(med_field)

    # OpenGL tangent-space normal convention (+X right, +Y up):
    nx = -(gx_fine * fine_str + gx_med * med_str) * 4.5
    ny = -(gy_fine * fine_str + gy_med * med_str) * 4.5
    nz = np.ones_like(nx)

    norm = np.sqrt(nx * nx + ny * ny + nz * nz)
    nx /= norm
    ny /= norm
    nz /= norm

    out_rgba = np.empty((h, w, 4), dtype=np.float32)
    out_rgba[:, :, 0] = np.clip(nx * 0.5 + 0.5, 0.0, 1.0)
    out_rgba[:, :, 1] = np.clip(ny * 0.5 + 0.5, 0.0, 1.0)
    out_rgba[:, :, 2] = np.clip(nz * 0.5 + 0.5, 0.5, 1.0)
    out_rgba[:, :, 3] = 1.0

    out_img = bpy.data.images.new("NormalOut", width=w, height=h, alpha=False, float_buffer=False)
    out_img.colorspace_settings.name = "Non-Color"
    out_img.pixels.foreach_set(out_rgba.ravel())
    out_img.filepath_raw = dst_path
    out_img.file_format = "PNG"
    out_img.save()
    bpy.data.images.remove(out_img)


def main():
    with open(MANIFEST_PATH, "r", encoding="utf-8") as f:
        manifest = json.load(f)

    generated = 0
    for entry in manifest.get("textures", []):
        src_name = entry["file"]
        base_stem = os.path.splitext(src_name)[0]
        normal_name = f"{base_stem}_normal.png"
        src_path = os.path.join(PREF_DIR, src_name)
        dst_path = os.path.join(PREF_DIR, normal_name)

        fine_str, med_str, invert = MATERIAL_NORMAL_PARAMS.get(src_name, (2.4, 1.8, False))
        generate_normal_map(src_path, dst_path, fine_str, med_str, invert)
        entry["normalMap"] = normal_name
        generated += 1
        print(f"  [OK] Generated {normal_name} ({os.path.getsize(dst_path) // 1024} KB)")

    with open(MANIFEST_PATH, "w", encoding="utf-8") as f:
        json.dump(manifest, f, indent=2, ensure_ascii=False)
        f.write("\n")

    print(f"Done: generated {generated} OpenGL tangent-space normal maps.")


if __name__ == "__main__":
    main()
