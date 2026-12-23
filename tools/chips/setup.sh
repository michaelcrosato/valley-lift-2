#!/bin/bash
# Builds stand-ins for the graphics chips of ordinary laptops, for `npm run browser:chips`. The open-source driver takes
# them for real, and then compiles the game's shaders for a chip that is not there. Needs Linux with the Mesa drivers.
# Once, about two minutes and 45 MB, into ~/.cache/valley-lift/chips.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
to="$HOME/.cache/valley-lift/chips"
version=25.2.8
sum=097842f3e49d996868b38688db87b006f7d4541e93ce86d2f341d8b3e7be7c93

if [ ! -f "$to/intel.so" ]; then
  missing=()
  for p in meson flex bison ninja-build python3-venv python3-mako python3-yaml python3-packaging libdrm-dev libexpat1-dev \
    zlib1g-dev libelf-dev glslang-tools libegl-dev libgles-dev libgbm-dev libgl1-mesa-dri libegl-mesa0; do
    dpkg -s "$p" > /dev/null 2>&1 || missing+=("$p")
  done
  if [ ${#missing[@]} -gt 0 ]; then
    echo "installing ${missing[*]}"
    apt-get update -qq
    DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends "${missing[@]}" > /dev/null
  fi
  mkdir -p "$to/work" && cd "$to/work"
  echo "fetching Mesa $version, about 45 MB"
  curl -fsSL -o mesa.tar.xz "https://archive.mesa3d.org/mesa-$version.tar.xz"
  echo "$sum  mesa.tar.xz" | sha256sum -c --quiet
  mkdir -p source && tar -xf mesa.tar.xz -C source --strip-components=1
  # Mesa wants a newer meson than Ubuntu has, and a Python that has mako.
  /usr/bin/python3 -m venv --system-site-packages python
  ./python/bin/pip install -q --disable-pip-version-check 'meson==1.8.5'
  echo 'building'
  ./python/bin/meson setup build source -Dbuildtype=release -Dtools=drm-shim,intel -Dgallium-drivers=r300 \
    -Dvulkan-drivers= -Dplatforms= -Dglx=disabled -Dllvm=disabled -Dvalgrind=disabled -Dlibunwind=disabled \
    -Dzstd=disabled -Dvideo-codecs= -Dshader-cache=disabled > setup.log
  ninja -C build src/intel/tools/libintel_noop_drm_shim.so > build.log
  cp build/src/intel/tools/libintel_noop_drm_shim.so "$to/intel.so"
  cd "$to" && rm -r "$to/work"
fi
if [ ! -f "$to/compile" ] || [ "$here/compile.c" -nt "$to/compile" ]; then
  gcc -O1 -o "$to/compile" "$here/compile.c" -lEGL -lGLESv2 -lgbm
fi
echo "$to"
