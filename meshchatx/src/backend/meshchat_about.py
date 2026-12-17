# SPDX-License-Identifier: 0BSD AND MIT

import importlib
import importlib.metadata
import os
import sys

from meshchatx.src.version import __version__ as app_version


class ReticulumMeshChatAboutMixin:
    @staticmethod
    def get_app_version() -> str:
        return app_version

    @staticmethod
    def get_build_meta() -> dict:
        """Baked git commit / channel from meshchatx.src.build_meta."""
        try:
            from meshchatx.src import build_meta as _build_meta

            return dict(_build_meta.as_dict(app_version))
        except Exception:
            return {
                "git_commit": "",
                "git_commit_short": "",
                "build_channel": "local",
                "is_dev_build": False,
                "display_version": app_version,
            }

    def _api_reticulum_config_path(self) -> str | None:
        r = getattr(self, "reticulum", None)
        if r is not None:
            p = getattr(r, "configpath", None)
            if p:
                return str(p)
        rd = self._normalize_reticulum_config_dir(
            getattr(self, "reticulum_config_dir", None),
        )
        if rd:
            return os.path.join(rd, "config")
        return None

    @staticmethod
    def get_package_version(package_name: str, default: str = "unknown") -> str:
        """Resolve an installed distribution version for About /app/info.

        cx_Freeze and similar bundles often omit .dist-info. Fall back to module
        attributes and known submodule layouts (e.g. websockets.version).
        """
        try:
            from packaging.utils import canonicalize_name as _canonicalize_name
        except Exception:

            def _canonicalize_name(name: str) -> str:
                return str(name).strip().lower().replace("_", "-")

        def _from_metadata(dist_name: str) -> str | None:
            for candidate in dict.fromkeys((dist_name, _canonicalize_name(dist_name))):
                try:
                    v = importlib.metadata.version(candidate)
                    if v:
                        return str(v)
                except Exception:
                    pass
                try:
                    v = importlib.metadata.distribution(candidate).version
                    if v:
                        return str(v)
                except Exception:
                    pass
            return None

        resolved = _from_metadata(package_name)
        if resolved:
            return resolved

        module_name = package_name.replace("-", "_")
        top_level = module_name.split(".")[0]

        try:
            for dist_name in importlib.metadata.packages_distributions().get(
                top_level,
                (),
            ):
                resolved = _from_metadata(dist_name)
                if resolved:
                    return resolved
        except Exception:
            pass

        try:
            module = importlib.import_module(module_name)
            ver = getattr(module, "__version__", None)
            if ver:
                return str(ver)
        except Exception:
            pass

        if top_level == "websockets":
            try:
                from websockets.version import version as websockets_semver

                if websockets_semver:
                    return str(websockets_semver)
            except Exception:
                pass

        if top_level == "lxmfy":
            try:
                vmod = importlib.import_module("lxmfy.__version__")
                ver = getattr(vmod, "__version__", None)
                if ver:
                    return str(ver)
            except Exception:
                pass

        if top_level == "rns_filesync":
            try:
                module = importlib.import_module("rns_filesync")
                ver = getattr(module, "__version__", None)
                if ver:
                    return str(ver)
            except Exception:
                pass

        embedded_specs: dict[str, tuple[str, str]] = {
            "aiohttp": ("aiohttp", "__version__"),
            "aiohttp-session": ("aiohttp_session", "__version__"),
            "cryptography": ("cryptography", "__version__"),
            "psutil": ("psutil", "__version__"),
            "websockets": ("websockets", "__version__"),
            "bcrypt": ("bcrypt", "__version__"),
            "lxmfy": ("lxmfy", "__version__"),
            "rns-filesync": ("rns_filesync", "__version__"),
            "rns_filesync": ("rns_filesync", "__version__"),
        }
        if package_name in embedded_specs:
            mod_name, attr = embedded_specs[package_name]
            try:
                module = importlib.import_module(mod_name)
                ver = getattr(module, attr, None)
                if ver:
                    return str(ver)
            except Exception:
                pass

        return default

    def get_lxst_version(self) -> str:
        try:
            lxst = sys.modules[__name__].LXST
            lxst_version = getattr(lxst, "__version__", "unknown")
        except Exception:
            lxst_version = "unknown"
        return self.get_package_version("lxst", lxst_version)
