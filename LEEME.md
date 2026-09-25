# Prototipo web Starbucks Perú

Copia local del prototipo publicado en Lovable, con las mismas secciones,
colecciones, filtros y carrito, y con el logotipo visual incorporado en la
cabecera y el pie. Es un prototipo académico no afiliado a Starbucks.

## Vista previa local

Desde esta carpeta, ejecutar:

```bash
python3 -m http.server 4173 --bind 127.0.0.1
```

Abrir `http://localhost:4173/`. No abrir `index.html` directamente con `file://`:
los recursos se sirven desde `/assets/`.

## Publicación en Vercel

Este repositorio contiene un sitio estático listo para importar desde GitHub.
Seleccionar el preset `Other`, la raíz `./`, omitir el comando de compilación
y servir `.` como directorio de salida. No requiere variables de entorno ni
claves de API. La publicación inicial de prueba está disponible en
https://starbucks-green-glow-prototipo.vercel.app/; el despliegue definitivo
desde este repositorio se hará en el equipo Hobby del proyecto.

El número de WhatsApp de demostración (`51999999999`) se mantuvo por decisión
del equipo. Antes de usar el sitio con público real, verificar ese número, la
dirección y el horario, y definir qué harán los
botones de membresía, cuenta y checkout; en el prototipo de origen no completan
una compra real. El mapa requiere conexión a Google Maps.

Los archivos `assets/index-*.js`, `assets/routes-*.js` y
`assets/styles-*.css` son la compilación pública del prototipo de origen.
Los recursos de tipografía e imágenes están guardados localmente. Los cambios
de identidad se concentran en `assets/brand.css`.
