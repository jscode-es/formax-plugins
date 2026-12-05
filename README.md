# Plugins de ForMax

Catálogo oficial de plugins de [ForMax](https://github.com/jscode-es/formax). La app lo lee desde **Ajustes › Plugins › Catálogo de plugins** y desde ahí se instalan, actualizan o desinstalan.

## Cómo funciona
- `catalog.json` lista cada plugin con sus archivos, el tamaño y el SHA-256 de cada uno.
- ForMax descarga los archivos solo desde `raw.githubusercontent.com` y comprueba tamaño y huella. Después valida el manifiesto contra la entrada del catálogo (id, versión y permisos) y la firma, si la hay. Solo entonces escribe la carpeta del plugin.
- Los plugins se ejecutan aislados, en un Web Worker sin red, y solo con los permisos que declaran. Guía de la API: [docs/plugins.md](https://github.com/jscode-es/formax/blob/main/docs/plugins.md).

## Añadir o actualizar un plugin
1. Crea `plugins/<id>/` con `plugin.json` y su script. La carpeta se llama igual que el `id`.
2. Si cambias el código, sube la `version` en `plugin.json`.
3. Opcional: firma el plugin con `scripts/sign-plugin.mjs` del repositorio de ForMax (genera `plugin.sig`).
4. Regenera el catálogo: `node scripts/build-catalog.mjs`.
5. Haz commit de todo junto: archivos y `catalog.json`, para que las huellas coincidan.

## Plugins
| Plugin | Qué hace |
|---|---|
| Ruido orgánico (`formax.organic-noise`) | Rugosidad natural para rocas, troncos o terreno, y suavizado; las costuras no se abren |

## Licencia
MIT
