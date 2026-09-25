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

Publicado en producción como proyecto independiente
`starbucks-green-glow-prototipo` del equipo `proyecto-starbucks-gestion`:

https://starbucks-green-glow-prototipo.vercel.app/

La carpeta es un sitio estático, sin comando de compilación. Para publicar
cambios posteriores desde esta carpeta:

```bash
npx --yes vercel@latest deploy --prod --yes --project starbucks-green-glow-prototipo --scope proyecto-starbucks-gestion
```

El número de WhatsApp de demostración (`51999999999`) se mantuvo por decisión
del equipo. Antes de usar el sitio con público real, verificar ese número, la
dirección y el horario, y definir qué harán los
botones de membresía, cuenta y checkout; en el prototipo de origen no completan
una compra real. El mapa requiere conexión a Google Maps.

Los archivos `assets/index-*.js`, `assets/routes-*.js` y
`assets/styles-*.css` son la compilación pública del prototipo de origen.
Los recursos de tipografía e imágenes están guardados localmente. Los cambios
de identidad se concentran en `assets/brand.css`.
